'use strict';
/* Who may claim which name. No Discord code in here, so the rules are easy to read and test.
   Roster = the Team list, which is what the public Team section shows. One name <-> one Discord account.
   The allowlist is separate: accounts an admin lets in without a name. It is never sent to the public site. */
const crypto = require('crypto');

/* "  José   O’Brien-Smith " and "jose obrien smith" are the same person. Full name must match; no fuzzy guessing.
   NFKD + removing marks handles accents; letters of any alphabet are kept. */
const nameKey = (s) => String(s || '').normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase()
  .replace(/['’‘.]/g, '').replace(/[-‐-―_]/g, ' ').replace(/[^\p{L}\p{N} ]/gu, '').replace(/\s+/g, ' ').trim();
/* Discord usernames: 2-32 of a-z 0-9 _ .  (a leading @ and an old #1234 tag are tolerated) */
const cleanUsername = (s) => { const u = String(s || '').trim().replace(/^@/, '').replace(/#\d{4}$/, '').toLowerCase(); return /^[a-z0-9_.]{2,32}$/.test(u) ? u : ''; };
const userError = (message) => Object.assign(new Error(message), { status: 400 });

module.exports = function makeRoster({ db }) {
  const T = db.collection('team'), W = db.collection('discord_allow'); /* { _id: id or username, userId?, username?, note } */
  /* links: { _id: nameKey, name, username (admin reservation, until first verify), userId, boundUsername } */
  const L = db.collection('discord_links'), P = db.collection('discord_pending'), S = db.collection('discord_settings');
  const H = db.collection('discord_reviews'); /* every approve / deny, for the next reviewer */
  const Y = db.collection('discord_tries'), Q = db.collection('discord_waiting'); /* both expire on their own */

  async function init() {
    await Promise.all([
      L.createIndex({ userId: 1 }, { unique: true, partialFilterExpression: { userId: { $type: 'string' } } }),
      L.createIndex({ username: 1 }, { unique: true, partialFilterExpression: { username: { $type: 'string' } } }),
      P.createIndex({ rid: 1 }),
      W.createIndex({ userId: 1 }),
      H.createIndex({ userId: 1, at: -1 }),
      Y.createIndex({ at: 1 }, { expireAfterSeconds: 3600 }), Y.createIndex({ userId: 1 }),
      Q.createIndex({ at: 1 }, { expireAfterSeconds: 30 * 86400 }),
    ]);
  }

  async function people() {
    const out = new Map();
    for (const p of await T.find().toArray()) { const k = nameKey(p.name); if (k) out.set(k, p.name); }
    return out;
  }

  /* The same list with what the site knows about each person */
  async function team() {
    const out = new Map();
    for (const p of await T.find().toArray()) { const k = nameKey(p.name); if (k) out.set(k, { teamId: String(p._id), name: p.name, roles: p.roles || [], departments: p.departments || [], isPresident: !!p.isPresident }); }
    return out;
  }

  /* Approval is ON unless an admin turns it off: every roster name is visible on the public site. */
  const settings = async () => {
    const saved = await S.findOne({ _id: 'config' });
    return { requireApproval: true, blockBots: true, deptSync: false, deptRoles: {}, ...saved, automod: { mode: 'enforce', blockInvites: true, allow: [], block: [], ...saved?.automod } };
  };
  const saveSettings = (set) => S.updateOne({ _id: 'config' }, { $set: set }, { upsert: true });

  /* Bind a name to an account. The unique _id and userId index make this safe if two people submit at once. */
  async function bind(key, name, user) {
    const teamId = (await team()).get(key)?.teamId;
    const set = { name, userId: user.id, boundUsername: user.username.toLowerCase(), verifiedAt: new Date(), ...(teamId ? { teamId } : {}) };
    const free = { _id: key, userId: { $exists: false } };
    try {
      await L.updateOne(free, { $set: set, $unset: { username: '' } }, { upsert: true });
    } catch (e) { if (e.code === 11000) return false; throw e; }
    await Promise.all([P.deleteOne({ _id: user.id }), Q.deleteOne({ _id: user.id })]);
    return true;
  }

  /** The account's current verified record, only if that person is still on the roster. */
  async function verified(userId) {
    const rec = await L.findOne({ userId });
    return rec && (await people()).has(rec._id) ? rec : null;
  }

  /** Someone typed a name. Returns { result, name? }: verified | pending | not_found | taken | mismatch | removed */
  async function claim(typed, user) {
    const key = nameKey(typed), username = user.username.toLowerCase(), list = await people();
    const mine = await L.findOne({ userId: user.id });
    if (mine) return list.has(mine._id) ? { result: 'verified', name: mine.name } : { result: 'removed' };

    const reserved = await L.findOne({ username, userId: { $exists: false } });
    if (reserved && reserved._id !== key) return { result: 'mismatch' }; /* linked people can only be who they were linked to */
    if (!list.has(key)) return { result: 'not_found' };
    const name = list.get(key), link = await L.findOne({ _id: key });
    if (link && (link.userId || link.username !== username)) return { result: 'taken', name };

    if (!link && (await settings()).requireApproval) {
      const rid = crypto.randomBytes(8).toString('hex');
      const previous = (await P.findOne({ _id: user.id }))?.card; /* so the old review card can be closed */
      await P.updateOne({ _id: user.id }, { $set: { rid, key, name, username, createdAt: new Date() }, $unset: { card: '' } }, { upsert: true });
      return { result: 'pending', name, rid, key, previous };
    }
    return (await bind(key, name, user)) ? { result: 'verified', name } : { result: 'taken', name };
  }

  /** An admin pressed Approve or Deny. Each request can only be answered once. */
  async function decide(rid, approve, by = {}, reason = '') {
    const req = await P.findOne({ rid });
    if (!req || !(await P.deleteOne({ _id: req._id, rid })).deletedCount) return { result: 'closed' };
    const out = await answer(req, approve);
    await H.insertOne({ userId: req._id, username: req.username, key: req.key, name: req.name, decision: out.result, by: by.id || '', byName: by.username || '', reason: String(reason).slice(0, 300), at: new Date() });
    return out;
  }
  async function answer(req, approve) {
    const base = { userId: req._id, name: req.name };
    if (!approve) return { ...base, result: 'denied' };
    const list = await people(), link = await L.findOne({ _id: req.key });
    if (!list.has(req.key)) return { ...base, result: 'removed' };
    if (link && (link.userId || link.username !== req.username)) return { ...base, result: 'taken' };
    if (await L.findOne({ userId: req._id })) return { ...base, result: 'taken' };
    return { ...base, result: (await bind(req.key, req.name, { id: req._id, username: req.username })) ? 'verified' : 'taken' };
  }

  /* ---------- Review helpers ---------- */
  const request = (rid) => P.findOne({ rid });
  const saveCard = (rid, card) => P.updateOne({ rid }, { $set: { card } });
  /* What a reviewer should know before pressing a button */
  async function context(userId, key) {
    const [past, rivals] = await Promise.all([H.find({ userId }).sort({ at: -1 }).limit(5).toArray(), P.find({ key, _id: { $ne: userId } }).toArray()]);
    return { past, rivals: rivals.map((r) => r.username) };
  }
  /* Wrong-name attempts, kept in the database so a restart doesn't reset the limit */
  const tries = (userId) => Y.countDocuments({ userId, at: { $gt: new Date(Date.now() - 3600000) } });
  const addTry = (userId) => Y.insertOne({ userId, at: new Date() });
  /* Typed a name that isn't listed yet: tell them when the site adds it */
  const wait = (userId, key) => Q.updateOne({ _id: userId }, { $set: { key, at: new Date() } }, { upsert: true });
  async function nowListed() {
    const list = await people(), ready = (await Q.find().toArray()).filter((w) => list.has(w.key));
    const out = [];
    for (const w of ready) if ((await Q.deleteOne({ _id: w._id })).deletedCount) out.push({ userId: w._id, name: list.get(w.key) });
    return out;
  }

  /** Admin: reserve a person for a Discord username (they can be linked before they ever join). */
  async function link(key, rawUsername) {
    const list = await people(), username = cleanUsername(rawUsername);
    if (!list.has(key)) throw userError('That person is not on the roster.');
    if (!username) throw userError('That is not a Discord username. Use the handle (like alex.kim), not the display name.');
    const cur = await L.findOne({ _id: key });
    if (cur && cur.userId) throw userError(`${list.get(key)} is already verified by @${cur.boundUsername}. Unlink them first.`);
    const other = await L.findOne({ _id: { $ne: key }, $or: [{ username }, { boundUsername: username, userId: { $exists: true } }] });
    if (other) throw userError(`@${username} is already linked to ${other.name}. Unlink that first.`);
    await L.updateOne({ _id: key }, { $set: { name: list.get(key), username, linkedAt: new Date() } }, { upsert: true });
    return { name: list.get(key), username };
  }

  /** Admin: free a name. Returns the account that held it (so its role can be removed). */
  async function unlink(key) {
    const cur = await L.findOne({ _id: key });
    await L.deleteOne({ _id: key });
    await P.deleteMany({ key });
    return cur ? cur.userId || null : null;
  }

  async function overview() {
    const [list, links, pending] = await Promise.all([people(), L.find().toArray(), P.find().toArray()]);
    const by = new Map(links.map((l) => [l._id, l]));
    const keys = [...new Set([...list.keys(), ...by.keys()])];
    return keys.map((key) => {
      const l = by.get(key), waiting = pending.filter((p) => p.key === key).map((p) => p.username);
      return { key, name: list.get(key) || l.name, onRoster: list.has(key), status: l?.userId ? 'verified' : l ? 'linked' : 'open', username: (l && (l.boundUsername || l.username)) || '', waiting };
    }).sort((a, b) => b.onRoster - a.onRoster || a.name.localeCompare(b.name));
  }

  const byUser = (userId) => L.findOne({ userId });
  const userFor = async (key) => (await L.findOne({ _id: key }))?.userId || null;

  /* ---------- Allowlist ---------- */
  const isId = (s) => /^\d{17,20}$/.test(s);
  /** Entry is a user ID or a username. A username is tied to the first account that matches it. Bots match by ID only,
      because bot names are not unique and could be copied. */
  async function allowed(user) {
    if (await W.findOne({ userId: user.id })) return true;
    if (user.bot) return false;
    const r = await W.updateOne({ username: user.username.toLowerCase(), userId: { $exists: false } }, { $set: { userId: user.id } });
    return r.modifiedCount === 1;
  }
  async function allow(account, note) {
    const raw = String(account || '').trim(), id = isId(raw), value = id ? raw : cleanUsername(raw);
    if (!value) throw userError('Enter a Discord username or a user ID. For bots and apps, use the ID.');
    if (await W.findOne({ $or: [{ _id: value }, { userId: value }] })) throw userError('That account is already on the list.');
    await W.insertOne({ _id: value, ...(id ? { userId: value } : { username: value }), note: String(note || '').trim().slice(0, 100), addedAt: new Date() });
    return { id: value };
  }
  /** Returns the account's user ID if known, so its role can be removed. */
  async function disallow(id) { const r = await W.findOne({ _id: id }); await W.deleteOne({ _id: id }); return r?.userId || null; }
  const allowList = async () => (await W.find().sort({ addedAt: 1 }).toArray()).map((r) => ({ id: r._id, account: r.username ? '@' + r.username : r.userId, note: r.note }));
  /* Accounts that have proven a name that is still on the roster */
  const verifiedIds = async () => { const list = await people(); return new Set([...(await L.find({ userId: { $type: 'string' } }).toArray()).filter((l) => list.has(l._id)).map((l) => l.userId), ...(await W.find({ userId: { $type: 'string' } }).toArray()).map((w) => w.userId)]); };
  const backup = async () => ({ discord_reviews: (await H.find().toArray()).map(({ _id, ...r }) => r), discord_links: (await L.find().toArray()).map(({ _id, ...r }) => ({ id: _id, ...r })), discord_allow: (await W.find().toArray()).map(({ _id, ...r }) => ({ id: _id, ...r })) });

  return { init, people, team, request, saveCard, context, tries, addTry, wait, nowListed, settings, saveSettings, userFor, claim, decide, link, unlink, verified, verifiedIds, byUser, allowed, allow, disallow, allowList, overview, backup };
};
Object.assign(module.exports, { nameKey, cleanUsername });
