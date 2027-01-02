'use strict';
/* Keeps Discord links in step with the website's Team list. Anything that takes access away (or removes a
   person from the website) becomes a request that an admin answers. No Discord code in here. */
const { ObjectId } = require('mongodb');

module.exports = function makeSync({ db, roster }) {
  const L = db.collection('discord_links'), R = db.collection('discord_removals'), T = db.collection('team');

  const init = () => Promise.all([
    R.createIndex({ userId: 1, kind: 1 }, { unique: true, partialFilterExpression: { status: 'open' } }),
    R.createIndex({ status: 1, createdAt: -1 }),
  ]);

  /* One open request per account and kind. Returns it only if it is new (so only one card gets posted). */
  async function propose(kind, userId, data) {
    const doc = { kind, userId, ...data, status: 'open', createdAt: new Date() };
    if (await R.findOne({ userId, kind, status: 'open' })) return null;
    if (kind !== 'member' && await R.findOne({ userId, kind, status: 'no', sig: doc.sig })) return null; /* already answered "keep" */
    try { await R.insertOne(doc); return doc; } catch (e) { if (e.code === 11000) return null; throw e; }
  }
  const withdraw = (filter) => R.updateMany({ ...filter, status: 'open' }, { $set: { status: 'withdrawn', resolvedAt: new Date() } });
  const forget = (userId, kind) => R.deleteMany({ userId, kind, status: 'no' });

  /* Move a link to a person's new spelling. Only ever run after an admin says it is the same person. */
  async function rename(oldKey, newKey, name) {
    const cur = await L.findOne({ _id: oldKey });
    if (!cur || await L.findOne({ _id: newKey })) return false;
    await L.deleteOne({ _id: oldKey }); /* first, because userId and username are unique */
    try { await L.insertOne({ ...cur, _id: newKey, name }); } catch (e) { await L.insertOne(cur); throw e; }
    return true;
  }

  /** Compare every link with the Team list. Returns the new requests. */
  async function plan() {
    const team = await roster.team();
    if (!team.size) return { empty: true, created: [] }; /* an empty list is far more likely a fault than a real purge */
    const byId = new Map([...team].map(([key, p]) => [p.teamId, key]));
    const created = [];
    for (const link of await L.find().toArray()) {
      const here = team.get(link._id);
      if (here) {
        if (link.teamId !== here.teamId) await L.updateOne({ _id: link._id }, { $set: { teamId: here.teamId } });
        if (link.userId) await withdraw({ userId: link.userId, kind: { $in: ['member', 'rename'] } });
        continue;
      }
      if (!link.userId) continue; /* a reservation for someone no longer listed can't be claimed anyway */
      const newKey = link.teamId && byId.get(link.teamId);
      const made = newKey && !(await L.findOne({ _id: newKey }))
        ? await propose('rename', link.userId, { key: link._id, name: link.name, newKey, newName: team.get(newKey).name, sig: newKey })
        : await propose('member', link.userId, { key: link._id, name: link.name });
      if (made) created.push(made);
    }
    return { empty: false, created };
  }

  const oid = (id) => (ObjectId.isValid(id) ? new ObjectId(String(id)) : null);
  const get = (id) => R.findOne({ _id: oid(id) });
  /* Claims a request, so two admins pressing at once can't both run it. */
  const take = (id, answer, by) => R.findOneAndUpdate({ _id: oid(id), status: 'open' }, { $set: { status: answer, resolvedBy: by, resolvedAt: new Date() } }, { returnDocument: 'after' });
  const reopen = (id) => R.updateOne({ _id: oid(id) }, { $set: { status: 'open' }, $unset: { resolvedBy: '', resolvedAt: '' } });
  const open = () => R.find({ status: 'open' }).sort({ createdAt: 1 }).limit(100).toArray();

  /* Removes the person from the public site, keeping a copy on the request so it can be restored by hand. */
  async function removeFromSite(request) {
    const team = await roster.team(), p = team.get(request.key);
    if (!p) return false;
    const _id = new ObjectId(p.teamId), snapshot = await T.findOne({ _id });
    await R.updateOne({ _id: request._id }, { $set: { snapshot } });
    return (await T.deleteOne({ _id })).deletedCount === 1;
  }

  const backup = async () => ({ discord_removals: (await R.find().toArray()).map(({ _id, ...r }) => ({ id: String(_id), ...r })) });

  return { init, plan, propose, withdraw, forget, rename, get, take, reopen, open, removeFromSite, backup };
};
