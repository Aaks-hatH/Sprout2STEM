'use strict';
/* Mounted by server.js: starts the bot (if configured) and serves the admin page's Discord tab. */
const makeRoster = require('./roster');
const makeCases = require('./cases');
const makeSync = require('./sync');
const { cleanDomain } = require('./guard');

module.exports = function makeDiscord({ db, express, wrap, env = process.env }) {
  const roster = makeRoster({ db }), cases = makeCases({ db }), sync = makeSync({ db, roster });
  const configured = !!(env.DISCORD_BOT_TOKEN && env.DISCORD_GUILD_ID);
  let bot = null;

  async function init() {
    await Promise.all([roster.init(), cases.init(), sync.init()]);
    if (!configured) return;
    bot = require('./bot')({ roster, cases, sync, token: env.DISCORD_BOT_TOKEN, guildId: env.DISCORD_GUILD_ID, siteUrl: env.BASE_URL || env.RENDER_EXTERNAL_URL || '' });
    bot.start(); /* not awaited */
  }

  /* server.js has already checked the admin cookie and X-Admin header */
  const admin = express.Router();
  admin.get('/', wrap(async (req, res) => {
    const s = await roster.settings();
    res.json({ configured, online: !!bot?.online(), requireApproval: s.requireApproval, blockBots: s.blockBots, deptSync: s.deptSync, people: await roster.overview(), allowed: await roster.allowList(),
      removals: (await sync.open()).map(({ _id, snapshot, ...r }) => ({ id: String(_id), ...r })) });
  }));
  /* Same code path as the Discord buttons, so both behave the same. */
  admin.post('/removals/:id', wrap(async (req, res) => {
    if (typeof req.body?.yes !== 'boolean') return res.status(400).json({ error: 'Answer yes or no.' });
    if (!bot) return res.status(503).json({ error: 'The bot is not configured.' });
    const out = await bot.resolveRemoval(req.params.id, req.body.yes, 'website admin');
    res.status(out.ok ? 200 : 409).json(out.ok ? out : { error: out.message });
  }));
  admin.post('/sync', wrap(async (req, res) => { bot?.rosterChanged(); res.json({ ok: !!bot }); }));
  admin.get('/moderation', wrap(async (req, res) => {
    const s = await roster.settings();
    res.json({ configured, online: !!bot?.online(), ready: !!s.modLogChannelId, automod: s.automod, cases: (await cases.recent(200)).map(({ _id, ...c }) => c) });
  }));
  admin.put('/automod', wrap(async (req, res) => {
    const b = req.body || {}, a = (await roster.settings()).automod;
    if (['enforce', 'monitor', 'off'].includes(b.mode)) a.mode = b.mode;
    if (typeof b.blockInvites === 'boolean') a.blockInvites = b.blockInvites;
    for (const k of ['allow', 'block']) if (Array.isArray(b[k])) a[k] = [...new Set(b[k].map((d) => cleanDomain(String(d))).filter(Boolean))].slice(0, 200);
    await roster.saveSettings({ automod: a });
    res.json({ ok: true });
  }));
  admin.post('/cases/:n/void', wrap(async (req, res) => {
    if (!(await cases.voidCase(Number(req.params.n), 'website admin'))) return res.status(404).json({ error: 'No open case with that number.' });
    res.json({ ok: true });
  }));
  admin.put('/link', wrap(async (req, res) => res.json(await roster.link(String(req.body?.key || ''), req.body?.username))));
  admin.post('/unlink', wrap(async (req, res) => {
    const userId = await roster.unlink(String(req.body?.key || ''));
    res.json({ ok: true, roleRemoved: !userId || !!(await bot?.revoke(userId)) });
  }));
  admin.put('/settings', wrap(async (req, res) => {
    const set = {};
    for (const k of ['requireApproval', 'blockBots', 'deptSync']) if (typeof req.body?.[k] === 'boolean') set[k] = req.body[k];
    if (Object.keys(set).length) await roster.saveSettings(set);
    if (set.deptSync) bot?.rosterChanged();
    res.json({ ok: true });
  }));
  admin.post('/allow', wrap(async (req, res) => {
    const out = await roster.allow(req.body?.account, req.body?.note);
    await bot?.admit(out.id).catch((e) => console.error('Discord:', e.message)); /* saved even if Discord is unreachable */
    res.status(201).json(out);
  }));
  admin.post('/disallow', wrap(async (req, res) => {
    const userId = await roster.disallow(String(req.body?.id || ''));
    res.json({ ok: true, roleRemoved: !userId || !!(await bot?.dismiss(userId)) });
  }));

  const backup = async () => ({ ...(await roster.backup()), ...(await cases.backup()), ...(await sync.backup()) });
  return { init, admin, backup, teamChanged: () => bot?.rosterChanged() };
};
