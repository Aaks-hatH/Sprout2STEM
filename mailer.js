'use strict';
/* Email + date helpers used by server.js. Sends through Brevo (https://www.brevo.com).
   Environment: BREVO_API_KEY, MAIL_FROM (for example  Sprout2STEM <hello@yourdomain.org>), ADMIN_EMAIL (comma-separated).
   If Brevo is not configured nothing is sent and nothing crashes: send() returns { ok:false, skipped:true }. */

const TZ = 'America/New_York'; /* event times typed in the admin are US Eastern wall-clock times */
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

/* "2026-12-04T16:30" -> { y, mo, d, h, mi } or null */
function parseLocal(s) {
  const m = /^(\d{4})-(\d\d)-(\d\d)T(\d\d):(\d\d)$/.exec(String(s || '').trim());
  if (!m) return null;
  const p = { y: +m[1], mo: +m[2], d: +m[3], h: +m[4], mi: +m[5] };
  return p.mo >= 1 && p.mo <= 12 && p.d >= 1 && p.d <= 31 && p.h < 24 && p.mi < 60 ? p : null;
}

/* Treat the wall-clock string as US Eastern time and return the matching real instant (a Date), or null. */
function zonedToUtc(s) {
  const p = parseLocal(s); if (!p) return null;
  const guess = Date.UTC(p.y, p.mo - 1, p.d, p.h, p.mi);
  const offsetAt = (t) => {
    const parts = Object.fromEntries(new Intl.DateTimeFormat('en-US', { timeZone: TZ, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit' }).formatToParts(new Date(t)).map((x) => [x.type, x.value]));
    return Date.UTC(+parts.year, +parts.month - 1, +parts.day, +parts.hour, +parts.minute, +parts.second) - t;
  };
  let t = guess - offsetAt(guess);
  t = guess - offsetAt(t); /* second pass settles the daylight-saving edge */
  return new Date(t);
}

function fmtDate(s) { const p = parseLocal(s); if (!p) return ''; const dow = new Date(Date.UTC(p.y, p.mo - 1, p.d)).getUTCDay(); return `${DAYS[dow]}, ${MONTHS[p.mo - 1]} ${p.d}, ${p.y}`; }
function fmtTime(s) { const p = parseLocal(s); if (!p) return ''; const h12 = p.h % 12 || 12; return `${h12}:${String(p.mi).padStart(2, '0')} ${p.h < 12 ? 'AM' : 'PM'}`; }

const adminRecipients = () => String(process.env.ADMIN_EMAIL || '').split(/[,;]/).map((x) => x.trim()).filter((x) => /^\S+@\S+\.\S+$/.test(x));
const configured = () => !!(process.env.BREVO_API_KEY && parseFrom(process.env.MAIL_FROM));
const status = () => ({ configured: configured(), adminRecipients: adminRecipients() });

/* "Name <a@b.com>" or "a@b.com" -> { name, email } */
function parseFrom(v) {
  const t = String(v || '').trim(); if (!t) return null;
  const m = /^(.*?)\s*<([^<>\s]+@[^<>\s]+)>$/.exec(t);
  if (m) return { name: m[1].replace(/^"|"$/g, '') || 'Sprout2STEM', email: m[2] };
  return /^\S+@\S+\.\S+$/.test(t) ? { name: 'Sprout2STEM', email: t } : null;
}

/* Never throws. Resolves { ok:true } | { ok:false, skipped:true } | { ok:false, error }. */
async function send({ to, subject, html, text, replyTo }) {
  if (!configured()) return { ok: false, skipped: true, error: 'Email is not configured.' };
  const recipients = (to || []).filter((r) => r && r.email);
  if (!recipients.length) return { ok: false, error: 'No recipients.' };
  try {
    const body = { sender: parseFrom(process.env.MAIL_FROM), to: recipients.map((r) => (r.name ? { email: r.email, name: String(r.name).slice(0, 100) } : { email: r.email })), subject: String(subject || '').slice(0, 200), htmlContent: html, textContent: text };
    if (replyTo) body.replyTo = { email: replyTo };
    const ctl = new AbortController(), timer = setTimeout(() => ctl.abort(), 15000);
    const r = await fetch('https://api.brevo.com/v3/smtp/email', { method: 'POST', signal: ctl.signal, headers: { 'api-key': process.env.BREVO_API_KEY, 'Content-Type': 'application/json', Accept: 'application/json' }, body: JSON.stringify(body) });
    clearTimeout(timer);
    if (!r.ok) { const d = await r.json().catch(() => ({})); console.error('Brevo error', r.status, d.message || ''); return { ok: false, error: d.message || `Brevo returned ${r.status}` }; }
    return { ok: true };
  } catch (e) { console.error('Brevo request failed:', e.message); return { ok: false, error: e.name === 'AbortError' ? 'Email service timed out.' : e.message }; }
}

/* ---------- Templates: each returns { subject, html, text } ---------- */
const wrap = (title, inner) => `<!doctype html><html><body style="margin:0;background:#0b0a09;padding:24px;font:16px/1.6 system-ui,Segoe UI,Arial,sans-serif;color:#f7f4ed"><div style="max-width:520px;margin:0 auto;background:#14110e;border:1px solid #3a3020;border-radius:12px;padding:26px"><p style="margin:0 0 4px;color:#e5b83f;font-size:12px;letter-spacing:.15em;text-transform:uppercase;font-weight:700">Sprout2STEM</p><h1 style="margin:0 0 14px;font-size:21px;color:#ffd84d">${esc(title)}</h1>${inner}</div></body></html>`;
const when = (ev) => [ev.date || fmtDate(ev.startsAt), ev.time || fmtTime(ev.startsAt)].filter(Boolean).join(' at ');
const evBlock = (ev) => `<p style="margin:0 0 14px"><b>${esc(ev.title)}</b><br><span style="color:#b8b0a0">${esc(when(ev))}${ev.location ? '<br>' + esc(ev.location) : ''}</span></p>`;
const evText = (ev) => [ev.title, when(ev), ev.location].filter(Boolean).join('\n');
const btn = (href, label) => `<p style="margin:18px 0 0"><a href="${esc(href)}" style="color:#e5b83f">${esc(label)}</a></p>`;
const guestsLine = (r) => (r.guests ? ` (+${r.guests} guest${r.guests > 1 ? 's' : ''})` : '');

const tpl = {
  rsvpConfirmation({ ev, rsvp, cancelUrl, waitlisted }) {
    const title = waitlisted ? 'You are on the waitlist' : 'You are going!';
    const lead = waitlisted ? 'This event is full, so we added you to the waitlist. We will email you if a spot opens.' : `Thanks ${rsvp.name}, your spot is saved${guestsLine(rsvp)}.`;
    return { subject: `${waitlisted ? 'Waitlist' : 'RSVP confirmed'}: ${ev.title}`, html: wrap(title, `<p>${esc(lead)}</p>${evBlock(ev)}${btn(cancelUrl, 'Need to cancel? Click here')}`), text: `${lead}\n\n${evText(ev)}\n\nCancel: ${cancelUrl}` };
  },
  waitlistPromoted({ ev, rsvp, cancelUrl }) {
    const lead = `Good news ${rsvp.name}, a spot opened up and you are now confirmed${guestsLine(rsvp)}.`;
    return { subject: `You are in: ${ev.title}`, html: wrap('A spot opened up', `<p>${esc(lead)}</p>${evBlock(ev)}${btn(cancelUrl, 'Cannot make it? Cancel here')}`), text: `${lead}\n\n${evText(ev)}\n\nCancel: ${cancelUrl}` };
  },
  adminNewRsvp({ ev, rsvp, waitlisted, taken, adminUrl }) {
    const cap = ev.capacity ? ` (${taken}/${ev.capacity} seats)` : '';
    const line = `${rsvp.name} <${rsvp.email}>${guestsLine(rsvp)} ${waitlisted ? 'joined the waitlist for' : 'RSVPed to'} ${ev.title}${cap}.`;
    return { subject: `${waitlisted ? 'Waitlist' : 'New RSVP'}: ${rsvp.name} for ${ev.title}`, html: wrap('New RSVP', `<p>${esc(line)}</p>${rsvp.note ? `<p style="color:#b8b0a0">Note: ${esc(rsvp.note)}</p>` : ''}${btn(adminUrl, 'Open admin')}`), text: `${line}${rsvp.note ? '\nNote: ' + rsvp.note : ''}\n\n${adminUrl}` };
  },
  adminCancelled({ ev, rsvp }) {
    const line = `${rsvp.name} <${rsvp.email}> cancelled their RSVP for ${ev.title}.`;
    return { subject: `RSVP cancelled: ${rsvp.name} for ${ev.title}`, html: wrap('RSVP cancelled', `<p>${esc(line)}</p>`), text: line };
  },
  interestReceipt({ doc, ticketId }) {
    const lead = `Thanks ${doc.name}, we got your ${String(doc.track || 'application').toLowerCase()}. Your reference number is ${ticketId}. A chapter leader will be in touch.`;
    return { subject: `We got your application (${ticketId})`, html: wrap('Thanks for applying', `<p>${esc(lead)}</p>`), text: lead };
  },
  adminInterest({ doc, ticketId, adminUrl }) {
    const deps = (doc.departments || []).join(', ');
    const line = `${doc.name} <${doc.email}> submitted: ${doc.track || 'application'}${deps ? ' (' + deps + ')' : ''}. Ticket ${ticketId}.`;
    return { subject: `New application: ${doc.name} (${ticketId})`, html: wrap('New application', `<p>${esc(line)}</p>${doc.message ? `<p style="color:#b8b0a0">${esc(doc.message)}</p>` : ''}${btn(adminUrl, 'Open admin')}`), text: `${line}\n\n${adminUrl}` };
  },
  broadcast({ ev, subject, message, name }) {
    const paras = String(message).split(/\n{2,}/).map((p) => `<p>${esc(p).replace(/\n/g, '<br>')}</p>`).join('');
    return { subject, html: wrap(subject, `<p>Hi ${esc(name || 'there')},</p>${paras}${evBlock(ev)}`), text: `Hi ${name || 'there'},\n\n${message}\n\n${evText(ev)}` };
  },
  testEmail() {
    return { subject: 'Sprout2STEM test email', html: wrap('It works', '<p>Your email setup is working. RSVP and application emails will be sent from this address.</p>'), text: 'Your email setup is working.' };
  },
};

module.exports = { esc, zonedToUtc, fmtDate, fmtTime, adminRecipients, configured, status, send, tpl };
