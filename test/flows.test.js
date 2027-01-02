'use strict';
/* End-to-end with a real MongoDB and a stand-in Discord server.
   Run: MONGODB_TEST_URI=mongodb://127.0.0.1:27017 npm test   (uses and drops the database "s2s_test") */
const test = require('node:test');
const assert = require('node:assert');
const express = require('express');
const { MongoClient } = require('mongodb');
const { PermissionFlagsBits: Perm, ChannelType, Collection } = require('discord.js');
const URI = process.env.MONGODB_TEST_URI;

const coll = () => new Collection();
let nextId = 1000;
function world() {
  const sent = [], members = coll(), roles = coll(), channels = coll();
  const role = (id, position) => { const r = { id, name: id, position, permissions: { bitfield: 0n } }; roles.set(id, r); return r; };
  roles.cache = roles; roles.create = async ({ name }) => Object.assign(role('role-' + name, 1), { name });
  roles.fetch = async () => roles;
  function channel(id) {
    const messages = new Map(), overwrites = coll();
    const ch = { id, type: ChannelType.GuildText, permissionOverwrites: { cache: overwrites, edit: async (who, p) => {
      const o = { allow: { has: (f) => (f === Perm.SendMessages && p.SendMessages === true) }, deny: { has: (f) => (f === Perm.SendMessages && p.SendMessages === false) }, value: p };
      overwrites.set(who, o); } },
    messages: { fetch: async (q) => { const m = messages.get(q?.message || q); if (!m) throw new Error('gone'); return m; }, delete: async (x) => { messages.delete(x); } },
    send: async (payload) => { const m = { id: String(++nextId), channelId: id, ...payload, edit: async (p) => Object.assign(m, p) }; messages.set(m.id, m); sent.push(m); return m; } };
    channels.set(id, ch); return ch;
  }
  function member(id, username, { perms = [], position = 0 } = {}) {
    const has = coll(), user = { id, username, bot: false, createdTimestamp: Date.now() - 400 * 86400000, avatar: 'a', displayAvatarURL: () => 'https://cdn.discordapp.com/a.png', dms: [], send: async (p) => { user.dms.push(p); } };
    const m = { id, user, joinedTimestamp: Date.now() - 60000, guild: { id: 'g' }, moderatable: true, kickable: true, bannable: true, timeouts: [],
      permissions: { has: (p) => perms.includes(p) }, send: user.send,
      roles: { cache: has, add: async (r) => { has.set(r.id || r, true); }, remove: async (r) => { has.delete(r.id || r); }, highest: { position, comparePositionTo: (o) => position - o.position } },
      timeout: async (ms) => { m.timeouts.push(ms); } };
    members.set(id, m); return m;
  }
  const g = { id: 'g', name: 'Test', ownerId: 'owner', roles: Object.assign(roles, { everyone: { id: 'everyone' } }),
    channels: { fetch: async (id) => (id ? channels.get(id) || null : channels) },
    members: { fetch: async (q) => { if (!q) return members; const id = q.user || q; const m = members.get(id); if (!m) throw Object.assign(new Error('unknown'), { code: 10007 }); return m; }, cache: members, ban: async () => {} } };
  return { g, sent, members, member, channel };
}

function press(w, m, customId, { perms = [], message, reason } = {}) {
  const log = [], out = (k) => async (p) => { log.push([k, p]); };
  const modal = customId.startsWith('vf:whym') || customId === 'vf:name';
  return { log, i: { guildId: 'g', guild: w.g, customId, user: m.user, message, channelId: 'general',
    memberPermissions: { has: (p) => perms.includes(p) }, fields: { getTextInputValue: () => reason },
    isAutocomplete: () => false, isChatInputCommand: () => false, isMessageContextMenuCommand: () => false, isButton: () => !modal, isModalSubmit: () => modal,
    reply: out('reply'), editReply: out('editReply'), followUp: out('followUp'), deferReply: out('deferReply'), deferUpdate: out('deferUpdate'), showModal: out('showModal') } };
}
const title = (m) => m.embeds?.[0]?.data?.title ?? m.embeds?.[0]?.title;
const button = (m, prefix) => m.components.flatMap((r) => r.components).map((c) => c.data.custom_id).find((id) => id.startsWith(prefix));

test('verification, roster sync, AutoMod and admin API', { skip: !URI && 'set MONGODB_TEST_URI' }, async (t) => {
  const mongo = await MongoClient.connect(URI), db = mongo.db('s2s_test');
  await db.dropDatabase();
  t.after(async () => { await db.dropDatabase(); await mongo.close(); });
  const roster = require('../discord/roster')({ db }), cases = require('../discord/cases')({ db }), sync = require('../discord/sync')({ db, roster });
  await Promise.all([roster.init(), cases.init(), sync.init()]);
  const T = db.collection('team');
  await T.insertMany(['Alex Kim', 'Bo Chen', 'Cy Diaz', 'Dee Patel'].map((name) => ({ name, roles: [], departments: ['Coding'], isPresident: false })));

  const w = world();
  for (const id of ['review', 'modlog', 'verify', 'general', 'other', 'third']) w.channel(id);
  w.g.roles.cache.set('verified', { id: 'verified', position: 1 });
  await roster.saveSettings({ roleId: 'verified', adminChannelId: 'review', modLogChannelId: 'modlog', verifyChannelId: 'verify' });
  const bot = require('../discord/bot')({ roster, cases, sync, token: 'x', guildId: 'g', siteUrl: 'https://sprout2stem.example' });
  const { client, onInteraction, moderation, rolesync } = bot._test;
  client.guilds.fetch = async () => w.g; client.isReady = () => true; client.user = { id: 'bot' };
  client.fetchInvite = async () => ({ guild: { id: 'elsewhere' } });
  const admin = w.member('admin', 'staffer', { perms: [Perm.ManageMessages], position: 9 }), ADMIN = [Perm.ManageGuild, Perm.ModerateMembers, Perm.BanMembers];
  const people = { alex: w.member('u1', 'alex.kim'), bo: w.member('u2', 'bochen'), cy: w.member('u3', 'cydiaz'), dee: w.member('u4', 'someone') };
  const verify = async (m, name) => onInteraction(press(w, m, 'vf:name', { reason: name }).i);

  await t.test('approve, and deny with a reason', async () => {
    for (const [m, n] of [[people.alex, 'Alex Kim'], [people.bo, 'Bo Chen'], [people.cy, 'Cy Diaz'], [people.dee, 'Dee Patel']]) await verify(m, n);
    const cardsSent = w.sent.filter((m) => title(m) === 'Verification request');
    assert.equal(cardsSent.length, 4);
    for (const c of cardsSent.slice(0, 3)) await onInteraction(press(w, admin, button(c, 'vf:ok:'), { perms: ADMIN, message: c }).i);
    for (const m of [people.alex, people.bo, people.cy]) assert.ok(m.roles.cache.has('verified'));
    const dee = cardsSent[3], no = press(w, admin, button(dee, 'vf:ok:'), { perms: [] });
    await onInteraction(no.i);
    assert.equal(no.log[0][1].content, 'Only admins can do that.');
    await onInteraction(press(w, admin, button(dee, 'vf:why:').replace('why', 'whym'), { perms: ADMIN, message: dee, reason: 'Not you' }).i);
    assert.ok(!people.dee.roles.cache.has('verified'));
    assert.equal((await roster.context('u4', 'dee patel')).past[0].reason, 'Not you');
  });

  await t.test('an unlisted name gets the application, and is told when the site adds it', async () => {
    const eve = w.member('u5', 'evepark'), p = press(w, eve, 'vf:name', { reason: 'Eve Park' });
    await onInteraction(p.i);
    assert.ok(p.log.some(([k, x]) => k === 'editReply' && x.embeds));
    await T.insertOne({ name: 'Eve Park', roles: [], departments: [], isPresident: false });
    await rolesync.run();
    assert.equal(eve.user.dms.length, 1);
    await T.deleteOne({ name: 'Eve Park' });
  });

  await t.test('department roles are added automatically, removed only on approval', async () => {
    await roster.saveSettings({ deptSync: true });
    await rolesync.run();
    assert.ok(people.alex.roles.cache.has('role-Coding'));
    await T.updateOne({ name: 'Alex Kim' }, { $set: { departments: ['Science'] } });
    await rolesync.run(); await rolesync.run();
    assert.ok(people.alex.roles.cache.has('role-Science') && people.alex.roles.cache.has('role-Coding'));
    const open = await sync.open();
    assert.deepEqual(open.map((r) => r.kind), ['dept']);
    assert.ok((await bot.resolveRemoval(String(open[0]._id), true, 'test')).ok);
    assert.ok(!people.alex.roles.cache.has('role-Coding'));
  });

  await t.test('removed, renamed and departed members wait for an admin', async () => {
    await T.deleteOne({ name: 'Bo Chen' });
    await T.updateOne({ name: 'Cy Diaz' }, { $set: { name: 'Cyrus Diaz' } });
    w.members.delete('u1');
    await rolesync.run(); await rolesync.run();
    const open = await sync.open();
    assert.deepEqual(open.map((r) => r.kind).sort(), ['left', 'member', 'rename']);
    assert.ok(people.bo.roles.cache.has('verified'), 'nothing is removed before an answer');
    const by = (k) => String(open.find((r) => r.kind === k)._id);
    const twice = await Promise.all([bot.resolveRemoval(by('member'), true, 'a'), bot.resolveRemoval(by('member'), true, 'b')]);
    assert.equal(twice.filter((r) => r.ok).length, 1);
    assert.ok(!people.bo.roles.cache.has('verified') && !people.bo.roles.cache.has('role-Coding'));
    assert.ok((await bot.resolveRemoval(by('rename'), true, 'a')).ok);
    assert.equal((await roster.byUser('u3')).name, 'Cyrus Diaz');
    assert.ok((await bot.resolveRemoval(by('left'), true, 'a')).ok);
    assert.equal(await T.countDocuments({ name: 'Alex Kim' }), 0);
    assert.ok((await db.collection('discord_removals').findOne({ kind: 'left' })).snapshot);
  });

  await t.test('an empty Team list removes nothing', async () => {
    const saved = await T.find().toArray();
    await T.deleteMany({});
    await rolesync.run();
    assert.equal((await sync.open()).length, 0);
    await T.insertMany(saved);
  });

  const message = (m, channelId, content, extra = {}) => {
    const msg = { id: String(++nextId), guildId: 'g', channelId, content, author: m.user, member: m, attachments: new Map(), mentions: {}, deleted: false, delete: async () => { msg.deleted = true; }, ...extra };
    return msg;
  };

  await t.test('phishing is deleted and timed out, and a false positive can be undone', async () => {
    const bad = w.member('u9', 'spammer'), msg = message(bad, 'general', '@everyone free nitro https://dlscord-gift.com/claim');
    await moderation.onMessage(msg);
    assert.ok(msg.deleted);
    assert.deepEqual(bad.timeouts, [3600000]);
    const card = w.sent.filter((m) => m.channelId === 'modlog').at(-1);
    await onInteraction(press(w, admin, button(card, 'md:fp:'), { perms: ADMIN, message: card }).i);
    assert.deepEqual(bad.timeouts, [3600000, null]);
    assert.ok((await cases.forUser('u9')).every((c) => c.voided));
  });

  await t.test('a burst across channels makes one card', async () => {
    const bad = w.member('u10', 'hacked'), before = w.sent.filter((m) => m.channelId === 'modlog').length;
    const msgs = ['general', 'other', 'third'].map((c) => message(bad, c, 'look at these amazing pictures'));
    for (const m of msgs) await moderation.onMessage(m);
    assert.ok(msgs[2].deleted);
    assert.equal(w.sent.filter((m) => m.channelId === 'modlog').length, before + 1);
  });

  await t.test('monitor mode reports only; staff and normal chat are left alone', async () => {
    const calm = message(people.dee, 'general', 'see you at 3'), staff = message(admin, 'general', 'discord.gg/partner');
    await moderation.onMessage(calm); await moderation.onMessage(staff);
    assert.ok(!calm.deleted && !staff.deleted);
    await roster.saveSettings({ automod: { mode: 'monitor' } });
    const msg = message(people.dee, 'general', 'free nitro https://dlscord-gift.com');
    await moderation.onMessage(msg);
    assert.ok(!msg.deleted);
  });

  await t.test('a report button cannot delete where the moderator has no rights', async () => {
    const ch = await w.g.channels.fetch('other'), m = await ch.send({ content: 'x' });
    ch.permissionsFor = (who) => ({ has: () => who === admin });
    const press1 = (who) => { const p = press(w, who, `md:del:other:${m.id}`, { perms: [Perm.ManageMessages], message: { embeds: [{ title: 'Message reported' }] } }); p.i.member = who; return p; };
    const denied = press1(people.dee);
    await moderation.onButton(denied.i);
    assert.ok(denied.log.some(([k]) => k === 'followUp'));
    assert.ok(await ch.messages.fetch(m.id));
  });

  await t.test('warnings escalate, and hierarchy is enforced', async () => {
    const target = w.member('u11', 'rude', { position: 1 });
    const run = async (name, user, who = admin) => {
      const out = [];
      await moderation.command({ commandName: name, guild: w.g, user: who.user, memberPermissions: { has: () => true }, deferReply: async () => {}, editReply: async (x) => out.push(x), reply: async (x) => out.push(x),
        options: { getUser: () => user.user, getString: () => 'test', getInteger: () => null } });
      return out[0];
    };
    for (let n = 0; n < 3; n++) await run('warn', target);
    assert.deepEqual(target.timeouts, [3600000]);
    assert.match(await run('warn', admin, target), /equal to or above/);
  });

  await t.test('lockdown restores what was there before', async () => {
    const ch = await w.g.channels.fetch('general');
    await moderation.lockdown(w.g, true, ch, 'test');
    assert.equal(ch.permissionOverwrites.cache.get('everyone').value.SendMessages, false);
    await moderation.lockdown(w.g, false, ch, 'test');
    assert.equal(ch.permissionOverwrites.cache.get('everyone').value.SendMessages, null);
    assert.equal((await cases.locks()).length, 0);
  });

  await t.test('admin API', async () => {
    const discord = require('../discord')({ db, express, wrap: (fn) => (req, res, next) => fn(req, res, next).catch(next), env: {} });
    await discord.init();
    const app = express(); app.use(express.json()); app.use('/v', discord.admin);
    const server = app.listen(0); t.after(() => server.close());
    const call = async (path, method = 'GET', body) => { const r = await fetch(`http://127.0.0.1:${server.address().port}/v${path}`, { method, headers: { 'Content-Type': 'application/json' }, body: body && JSON.stringify(body) }); return [r.status, await r.json()]; };
    assert.ok(Array.isArray((await call('/'))[1].removals));
    assert.equal((await call('/automod', 'PUT', { mode: 'off', block: ['https://Bad.example/x', 'junk'] }))[0], 200);
    assert.deepEqual((await call('/moderation'))[1].automod.block, ['bad.example']);
    assert.equal((await call('/removals/x', 'POST', {}))[0], 400);
    assert.ok((await discord.backup()).discord_cases.length);
    server.close();
  });
});
