'use strict';
/* Mounted by server.js: starts the bot (if configured) and serves the admin page's Discord tab. */
const makeRoster = require('./roster');

module.exports = function makeDiscord({ db, express, wrap, env = process.env }) {
  const roster = makeRoster({ db });
  const configured = !!(env.DISCORD_BOT_TOKEN && env.DISCORD_GUILD_ID);
  let bot = null;

  async function init() {
    await roster.init();
    if (!configured) return;
    bot = require('./bot')({ roster, token: env.DISCORD_BOT_TOKEN, guildId: env.DISCORD_GUILD_ID, siteUrl: env.BASE_URL || env.RENDER_EXTERNAL_URL || '' });
    bot.start(); /* not awaited */
  }

  /* server.js has already checked the admin cookie and X-Admin header */
  const admin = express.Router();
  admin.get('/', wrap(async (req, res) => res.json({ configured, online: !!bot?.online(), requireApproval: (await roster.settings()).requireApproval, people: await roster.overview() })));
  admin.put('/link', wrap(async (req, res) => res.json(await roster.link(String(req.body?.key || ''), req.body?.username))));
  admin.post('/unlink', wrap(async (req, res) => {
    const userId = await roster.unlink(String(req.body?.key || ''));
    res.json({ ok: true, roleRemoved: !userId || !!(await bot?.revoke(userId)) });
  }));
  admin.put('/settings', wrap(async (req, res) => { await roster.saveSettings({ requireApproval: req.body?.requireApproval !== false }); res.json({ ok: true }); }));

  return { init, admin, backup: roster.backup };
};
