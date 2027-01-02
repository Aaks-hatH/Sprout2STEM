'use strict';
/* The Discord half of roster sync: hands out department roles, posts removal requests, carries out the answers. */
const { MessageFlags, PermissionFlagsBits: Perm } = require('discord.js');
const cards = require('./cards');
const DEPARTMENTS = require('../application').DEPARTMENTS;
const PRIVATE = { flags: MessageFlags.Ephemeral };

module.exports = function makeRoleSync({ client, roster, sync, guild, channel, allMembers, revoke }) {
  const review = async () => channel((await roster.settings()).adminChannelId);
  async function post(request) {
    const ch = await review();
    if (ch) await ch.send(cards.removal(request)).catch((e) => console.error('Discord:', e.message));
  }

  /* Department roles have no permissions. They are labels only. */
  async function ensureDeptRoles(g) {
    const s = await roster.settings(), ids = { ...s.deptRoles };
    await g.roles.fetch();
    let changed = false;
    for (const name of Object.keys(DEPARTMENTS)) {
      if (ids[name] && g.roles.cache.has(ids[name])) continue;
      /* Only adopt a same-named role if it grants nothing and isn't managed by an integration. */
      const found = g.roles.cache.find((r) => r.name === name && !r.managed && !r.permissions?.bitfield);
      ids[name] = (found || await g.roles.create({ name, permissions: [], mentionable: false, reason: 'Department sync' })).id;
      changed = true;
    }
    if (changed) await roster.saveSettings({ deptRoles: ids });
    return ids;
  }

  /* Adding is automatic. Taking away becomes a request. */
  async function departments(member, person, ids) {
    const want = person.departments.map((d) => ids[d]).filter(Boolean);
    const add = want.filter((id) => !member.roles.cache.has(id));
    for (const id of add) await member.roles.add(id, 'Listed in this department on the website').catch((e) => console.error('Discord:', e.message));
    const extra = Object.entries(ids).filter(([, id]) => member.roles.cache.has(id) && !want.includes(id));
    if (!extra.length) { await sync.withdraw({ userId: member.id, kind: 'dept' }); return sync.forget(member.id, 'dept'); }
    const depts = extra.map(([d]) => d), roleIds = extra.map(([, id]) => id);
    const made = await sync.propose('dept', member.id, { name: person.name, depts, roleIds, sig: roleIds.join() });
    if (made) await post(made);
  }

  async function memberLeft(userId) {
    const rec = await roster.byUser(userId);
    const person = rec && (await roster.team()).get(rec._id);
    if (!person) return;
    const made = await sync.propose('left', userId, { key: rec._id, name: person.name, sig: rec._id });
    if (made) await post(made);
  }
  async function memberBack(userId) { await sync.withdraw({ userId, kind: 'left' }); await sync.forget(userId, 'left'); }

  /* One run at a time; a change that arrives mid-run queues exactly one more. */
  let running = null, again = false, warnedEmpty = false;
  function run() {
    if (running) { again = true; return running; }
    running = (async () => { do { again = false; await once(); } while (again); })().finally(() => { running = null; });
    return running;
  }
  async function once() {
    if (!client.isReady()) return;
    const s = await roster.settings();
    if (!s.roleId) return;
    const { empty, created } = await sync.plan();
    const ch = await review();
    if (empty) { if (!warnedEmpty) await ch?.send({ content: 'The website Team list is empty, so I skipped roster sync and removed nothing.', ...cards.NO_PINGS }); warnedEmpty = true; return; }
    warnedEmpty = false;
    for (const r of created) await post(r);
    const g = await guild(), members = await allMembers(g), team = await roster.team();
    const ids = s.deptSync ? await ensureDeptRoles(g) : null;
    for (const key of team.keys()) {
      const userId = await roster.userFor(key);
      if (!userId) continue;
      const member = members.get(userId);
      if (!member) await memberLeft(userId);
      else if (ids) await departments(member, team.get(key), ids);
    }
    for (const w of await roster.nowListed()) {
      const m = members.get(w.userId);
      if (m && s.verifyChannelId) await m.send(cards.dm(cards.COLOR.gold, "You're on the list now", `**${cards.md(w.name)}** was added to the website. Go to <#${s.verifyChannelId}> and press **Verify**.`)).catch(() => {});
    }
  }

  async function afterVerify(member) {
    const s = await roster.settings(), rec = s.deptSync && await roster.byUser(member.id);
    const person = rec && (await roster.team()).get(rec._id);
    if (person) await departments(member, person, await ensureDeptRoles(await guild()));
  }

  async function stripDepartments(userId) {
    const ids = Object.values((await roster.settings()).deptRoles);
    if (!ids.length) return;
    const m = await (await guild()).members.fetch(userId).catch(() => null);
    for (const id of ids) if (m?.roles.cache.has(id)) await m.roles.remove(id, 'No longer verified');
  }

  /** Carry out an admin's answer. Used by the Discord buttons and the website. */
  async function resolve(id, yes, by) {
    const pending = await sync.get(id);
    if (!pending || pending.status !== 'open') return { ok: false, message: 'This request was already answered or withdrawn.' };
    if (!client.isReady()) return { ok: false, message: 'The bot is offline, so roles cannot be changed. Try again shortly.' };
    /* The card may be old: check the facts again before doing anything. */
    const listed = (await roster.team()).has(pending.key);
    /* Only Discord saying "unknown member" counts as gone. A network error must not look like someone left. */
    const gone = (e) => { if (e.code === 10007 || e.code === 10013) return null; throw e; };
    const here = pending.kind === 'left' && await (await guild()).members.fetch({ user: pending.userId, force: true }).catch(gone);
    if (((pending.kind === 'member' || pending.kind === 'rename') && listed) || here) {
      await sync.withdraw({ _id: pending._id });
      return { ok: false, message: 'No longer needed: things changed since this was posted.' };
    }
    const r = await sync.take(id, yes ? 'yes' : 'no', by);
    if (!r) return { ok: false, message: 'Someone else answered first.' };
    try {
      const release = async () => { await roster.unlink(r.key); if (!(await revoke(r.userId))) throw new Error('role'); };
      if (r.kind === 'member') {
        if (yes) await release();
        else {
          await roster.allow(r.userId, `Kept after roster removal: ${r.name}`).catch((e) => { if (e.status !== 400) throw e; });
          await roster.unlink(r.key);
        }
      } else if (r.kind === 'rename') {
        if (!yes) await release();
        else if (!(await sync.rename(r.key, r.newKey, r.newName))) { await sync.reopen(id); return { ok: false, message: 'The new name is already linked to someone. Unlink it first.' }; }
      } else if (r.kind === 'dept' && yes) {
        const m = await (await guild()).members.fetch(r.userId);
        const ids = (await roster.settings()).deptRoles, want = ((await roster.team()).get((await roster.byUser(r.userId))?._id)?.departments || []).map((d) => ids[d]);
        for (const roleId of r.roleIds) if (!want.includes(roleId)) await m.roles.remove(roleId, 'Department changed on the website'); /* it may have been re-added since */
      } else if (r.kind === 'left' && yes) {
        await sync.removeFromSite(r);
        await roster.unlink(r.key);
      }
    } catch (e) {
      await sync.reopen(id);
      console.error('Discord: roster request failed:', e.message);
      return { ok: false, message: 'I could not finish that. Check that my role is above the roles I manage, then try again.' };
    }
    return { ok: true, message: cards.REQUEST[r.kind].done[yes ? 0 : 1] };
  }

  async function onButton(i) {
    if (!i.memberPermissions?.has(Perm.ManageGuild)) return i.reply({ content: 'Only admins can do that.', ...PRIVATE });
    const [, answer, id] = i.customId.split(':');
    await i.deferUpdate();
    const out = await resolve(id, answer === 'y', i.user.username);
    if (!out.ok) return i.followUp({ content: out.message, ...PRIVATE });
    return i.editReply(cards.decided(i.message, { color: cards.COLOR.mute, note: `${out.message} (by <@${i.user.id}>)` }));
  }

  return { run, resolve, onButton, memberLeft, memberBack, afterVerify, stripDepartments, ensureDeptRoles };
};
