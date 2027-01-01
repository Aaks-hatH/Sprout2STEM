'use strict';
/* Discord staff notifications for applications and interest forms. The webhook URL is set in Admin > Settings.
   A pasted webhook can only send link buttons, so each button opens the admin page on that submission. Never throws to callers. */
const fs = require('fs');
const path = require('path');

const HOOK = /^https:\/\/(?:(?:canary|ptb)\.)?discord(?:app)?\.com\/api\/webhooks\/\d+\/[\w-]+$/;
const STATUS = { new: ['Received', 0xe5b83f], contacted: ['Contacted', 0x57b894], archived: ['Archived', 0x6b6b70] };
const md = (s, max = 1024) => { const t = String(s ?? '').replace(/[\\*_~`|>\[\]#]/g, '\\$&'); return t.length > max ? t.slice(0, max - 3) + '...' : t; };
const idOf = (url) => url.split('/').slice(-2)[0];

function card(s, base) {
  const st = STATUS[s.status] ? s.status : 'new', join = s.path === 'join', banner = join ? 'join.png' : 'other.png';
  const link = (label, act) => ({ type: 2, style: 5, label, url: `${base}/admin/?app=${s._id}&do=${act}` });
  const field = (name, value, inline = true) => ({ name, value: value || 'Not provided', inline });
  const fields = [field('Reference', md(s.ticketId)), field('Type', md(s.track)), field('Status', STATUS[st][0]),
    field('Departments', md((s.departments || []).join(', '))), field('Grade', md(s.grade)), field('Submitted', `<t:${Math.floor(new Date(s.createdAt) / 1000)}:f>`)];
  if (s.message) fields.push(field('Message', md(s.message, 600), false));
  if (s.notes) fields.push(field('Staff notes', md(s.notes), false));
  return {
    embeds: [{ color: STATUS[st][1], title: md(s.name, 200), description: ['Received', 'Contacted', 'Archived'].map((x) => (x === STATUS[st][0] ? `**${x}**` : x)).join('  \u203a  '), fields, image: { url: 'attachment://' + banner }, footer: { text: 'Sprout2STEM staff review' } }],
    components: [{ type: 1, components: [link('Review', 'review'), link('Reply', 'reply'), ...(st === 'new' ? [link('Mark contacted', 'contacted')] : [])] }],
    allowed_mentions: { parse: [] },
  };
}

/* Full answers plus staff notes, split to stay inside Discord's embed limits. */
function review(s) {
  const items = (s.answers && s.answers.length ? s.answers.map((a) => [`${a.section}: ${a.label}`, a.value]) : [['Message', s.message]]).concat([['Staff notes', s.notes || 'No notes yet.']]);
  const pages = [[]]; let size = 0;
  for (const [k, v] of items) {
    const text = md(v || 'Not provided', 4000);
    for (let i = 0; i < text.length; i += 1024) {
      const f = { name: (i ? k + ' (continued)' : k).slice(0, 256), value: text.slice(i, i + 1024) }, n = f.name.length + f.value.length;
      if (size + n > 5500 || pages[pages.length - 1].length === 25) { pages.push([]); size = 0; }
      pages[pages.length - 1].push(f); size += n;
    }
  }
  return pages.map((fields, i) => ({ allowed_mentions: { parse: [] }, embeds: [{ color: 0xe5b83f, title: `Review: ${md(s.name, 180)} (${s.ticketId})${pages.length > 1 ? ` ${i + 1}/${pages.length}` : ''}`, fields }] }));
}

module.exports = function makeNotify({ db }) {
  const cfg = db.collection('settings'), subs = db.collection('submissions');
  const getUrl = async () => (await cfg.findOne({ _id: 'discord' }))?.url || '';

  async function call(url, method, body, file, retry = true) {
    const opts = { method, signal: AbortSignal.timeout(15000) };
    if (body && file) {
      const form = new FormData();
      form.append('payload_json', JSON.stringify(body));
      form.append('files[0]', new Blob([fs.readFileSync(path.join(__dirname, 'banners', file))], { type: 'image/png' }), file);
      opts.body = form;
    } else if (body) { opts.body = JSON.stringify(body); opts.headers = { 'Content-Type': 'application/json' }; }
    const r = await fetch(url, opts);
    if (r.status === 429 && retry) { const d = await r.json().catch(() => ({})); await new Promise((ok) => setTimeout(ok, Math.min(30, d.retry_after || 2) * 1000)); return call(url, method, body, file, false); }
    if (!r.ok && !(method === 'DELETE' && r.status === 404)) throw new Error(`Discord returned ${r.status}`);
    return r.status === 204 ? {} : r.json().catch(() => ({}));
  }
  const safe = async (fn) => { try { return { ok: true, ...(await fn()) }; } catch (e) { console.error('Discord:', e.message); return { ok: false, error: e.message }; } };
  const post = (url, body, file) => call(url + '?wait=true&with_components=true', 'POST', body, file);

  /* Post a new card, or edit the existing one so status and notes stay current. */
  const sync = (id, base) => safe(async () => {
    const url = await getUrl(), s = await subs.findOne({ _id: id });
    if (!url || !s) return { skipped: true };
    if (s.discord?.hook === idOf(url)) await call(`${url}/messages/${s.discord.messageId}?with_components=true`, 'PATCH', card(s, base));
    else { const m = await post(url, card(s, base), s.path === 'join' ? 'join.png' : 'other.png'); await subs.updateOne({ _id: id }, { $set: { discord: { hook: idOf(url), messageId: m.id, reviews: [] } } }); }
  });
  const shareReview = (id, base) => safe(async () => {
    const url = await getUrl(); if (!url) throw new Error('Set a Discord webhook in Settings first.');
    const made = await sync(id, base); if (!made.ok) throw new Error(made.error);
    for (const body of review(await subs.findOne({ _id: id }))) { const m = await post(url, body); await subs.updateOne({ _id: id }, { $push: { 'discord.reviews': m.id } }); }
  });
  /* Deleting an application also removes what was posted about it. */
  const remove = (s) => safe(async () => {
    const url = await getUrl(); if (!url || s?.discord?.hook !== idOf(url)) return {};
    for (const m of [s.discord.messageId, ...(s.discord.reviews || [])]) await call(`${url}/messages/${m}`, 'DELETE');
  });

  const status = async () => { const u = await getUrl(); return { configured: !!u, hint: u ? '...' + u.slice(-4) : '' }; };
  async function setUrl(url) {
    if (url && !HOOK.test(url)) return false;
    await cfg.updateOne({ _id: 'discord' }, { $set: { url } }, { upsert: true }); return true;
  }
  const test = () => safe(async () => { const u = await getUrl(); if (!u) throw new Error('Save a webhook first.'); await post(u, { allowed_mentions: { parse: [] }, embeds: [{ color: 0xe5b83f, title: 'Connection confirmed', description: 'Applications and interest forms will be posted to this channel.', image: { url: 'attachment://join.png' } }] }, 'join.png'); });

  return { sync, shareReview, remove, status, setUrl, test };
};
