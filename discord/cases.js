'use strict';
/* Moderation records. Nothing is ever deleted: a mistake is "voided", so the history stays honest. */
const DAY = 86400000, WARN_DAYS = 30;
/* Active warnings -> automatic timeout. Bans are always a human decision. */
const ladder = (points) => (points >= 7 ? 7 * DAY : points === 5 ? DAY : points === 3 ? 3600000 : 0);

module.exports = function makeCases({ db }) {
  const C = db.collection('discord_cases'), N = db.collection('discord_counters'), K = db.collection('discord_lockdown');

  const init = () => Promise.all([C.createIndex({ n: 1 }, { unique: true }), C.createIndex({ userId: 1, n: -1 })]);

  async function add({ type, userId, username = '', modId = '', modName = 'AutoMod', reason = '', source = 'manual', durationMs, evidence }) {
    const { seq } = await N.findOneAndUpdate({ _id: 'case' }, { $inc: { seq: 1 } }, { upsert: true, returnDocument: 'after' });
    const createdAt = new Date();
    const doc = { n: seq, type, userId, username, modId, modName, reason: String(reason).slice(0, 500), source, createdAt, voided: false,
      ...(durationMs ? { durationMs } : {}), ...(evidence ? { evidence: String(evidence).slice(0, 300) } : {}),
      ...(type === 'warn' ? { expiresAt: new Date(+createdAt + WARN_DAYS * DAY) } : {}) };
    await C.insertOne(doc);
    return doc;
  }
  const get = (n) => C.findOne({ n });
  const forUser = (userId, limit = 10) => C.find({ userId }).sort({ n: -1 }).limit(limit).toArray();
  const recent = (limit = 100) => C.find().sort({ n: -1 }).limit(limit).toArray();
  const points = (userId) => C.countDocuments({ userId, type: 'warn', voided: false, expiresAt: { $gt: new Date() } });
  const recentAutoTimeouts = (userId) => C.countDocuments({ userId, type: 'timeout', source: 'automod', voided: false, createdAt: { $gt: new Date(Date.now() - 7 * DAY) } });
  const setReason = async (n, reason) => (await C.updateOne({ n }, { $set: { reason: String(reason).slice(0, 500) } })).matchedCount === 1;
  const voidCase = async (n, by) => (await C.updateOne({ n, voided: false }, { $set: { voided: true, voidedBy: by, voidedAt: new Date() } })).modifiedCount === 1;

  /* What a channel's @everyone settings were before a lockdown, so unlocking puts them back exactly. */
  const saveLock = (id, prev) => K.updateOne({ _id: id }, { $setOnInsert: { prev, at: new Date() } }, { upsert: true });
  const locks = () => K.find().toArray();
  const dropLock = (id) => K.deleteOne({ _id: id });

  const backup = async () => ({ discord_cases: (await C.find().sort({ n: 1 }).toArray()).map(({ _id, ...r }) => r) });

  return { init, add, get, forUser, recent, points, recentAutoTimeouts, setReason, voidCase, saveLock, locks, dropLock, backup };
};
Object.assign(module.exports, { ladder, WARN_DAYS });
