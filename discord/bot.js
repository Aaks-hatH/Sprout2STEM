'use strict';
/* The Discord side: join -> Verify button -> type full name -> role, approval request, or the site's application form.
   The rules about who may claim a name are in roster.js. */
const {
  Client, GatewayIntentBits, Events, MessageFlags, PermissionFlagsBits: Perm, ChannelType, SlashCommandBuilder,
  ActionRowBuilder, ButtonBuilder, ButtonStyle, ModalBuilder, LabelBuilder, TextInputBuilder, TextInputStyle, EmbedBuilder,
} = require('discord.js');
const application = require('../application');

const GOLD = 0xe5b83f, PRIVATE = { flags: MessageFlags.Ephemeral };
/* Roles that /review-access lets into the review channel. Change the IDs here. */
const REVIEWER_ROLES = ['1577530462270791801', '1577481610897395783', '1577508296225726614', '1577521396614172863', '1577118292638830654', '1577525409388564480'];
const MAX_TRIES = 5, WINDOW = 60 * 60 * 1000;
const md = (s) => String(s).replace(/[\\*_~`|>\[\]#@<:]/g, '\\$&').slice(0, 100);
const cut = (s, n = 1024) => (s.length > n ? s.slice(0, n - 3) + '...' : s);
const button = (id, label, style = ButtonStyle.Primary) => new ButtonBuilder().setCustomId(id).setLabel(label).setStyle(style);
const row = (...items) => new ActionRowBuilder().addComponents(...items);
const NO_PINGS = { allowedMentions: { parse: [] } };

/* Built from application.js, so it always matches the form on the site. */
function applyMessage(siteUrl) {
  const { about, commitment, departments, paths } = application.PUBLIC_CONFIG;
  const labels = (fields) => fields.map((f) => `• ${f.label}${f.required ? '' : ' *(optional)*'}`).join('\n');
  const embed = new EmbedBuilder().setColor(GOLD).setTitle("We couldn't find that name")
    .setDescription('If you are already a member, check the spelling and use your full name, then try again or ask an admin.\n\n**New here?** Apply on our website. This is what the form asks:')
    .addFields(
      { name: '1. About you', value: cut(labels(about)) },
      { name: `2. Departments (pick up to ${paths.join.maxDepartments})`, value: cut(Object.entries(departments).map(([n, d]) => `• **${n}**: ${d.blurb}`).join('\n') + '\nEach has a few questions of its own and a list of requirements.') },
      { name: '3. Commitment', value: cut(labels(commitment)) },
      { name: 'Not applying to join?', value: cut(`The same form also covers: ${paths.events.label.toLowerCase()}, or ${paths.newChapter.label.toLowerCase()}.`) },
    )
    .setFooter({ text: 'Once the chapter adds you to the member list, come back and press Verify.' });
  const buttons = [button('vf:start', 'Try again', ButtonStyle.Secondary)];
  if (/^https?:\/\//.test(siteUrl)) buttons.unshift(new ButtonBuilder().setStyle(ButtonStyle.Link).setLabel('Open the application').setURL(siteUrl + '/#contact'));
  return { embeds: [embed], components: [row(...buttons)] };
}

const commands = () => {
  const admin = (name, description) => new SlashCommandBuilder().setName(name).setDescription(description).setDefaultMemberPermissions(Perm.ManageGuild);
  const person = (o) => o.setName('person').setDescription('Name on the site').setRequired(true).setAutocomplete(true);
  return [
    admin('setup', 'Create the Verified role, #verify and the admin review channel')
      .addBooleanOption((o) => o.setName('lock').setDescription('Hide the server from everyone who has not verified, including current members')),
    admin('review-access', 'Let the reviewer roles see the verification review channel'),
    admin('remind', 'Ask members who have not verified to do it'),
    admin('link', 'Reserve a person on the site for one Discord username').addStringOption(person)
      .addStringOption((o) => o.setName('username').setDescription('Their Discord username, not display name').setRequired(true)),
    admin('unlink', 'Free a name and remove the role from whoever held it').addStringOption(person),
    admin('whois', 'See which site member an account verified as').addUserOption((o) => o.setName('user').setDescription('Account').setRequired(true)),
    admin('approval', 'Choose whether unlinked names need an admin to approve them')
      .addBooleanOption((o) => o.setName('required').setDescription('true = safest').setRequired(true)),
  ].map((c) => c.toJSON());
};

module.exports = function makeBot({ roster, token, guildId, siteUrl = '', dmDelay = 1500 }) {
  siteUrl = siteUrl.replace(/\/$/, '');
  const client = new Client({ intents: [GatewayIntentBits.Guilds, GatewayIntentBits.GuildMembers] });
  const tries = new Map(); /* userId -> timestamps, to stop someone guessing names */
  const recent = (id) => (tries.get(id) || []).filter((t) => Date.now() - t < WINDOW);

  const guild = () => client.guilds.fetch(guildId);
  const channel = async (id) => (id ? (await guild()).channels.fetch(id).catch(() => null) : null);
  async function tellAdmins(content, components = []) {
    const ch = await channel((await roster.settings()).adminChannelId);
    if (!ch) return false;
    await ch.send({ content, components, ...NO_PINGS });
    return true;
  }

  async function grant(member) {
    const { roleId } = await roster.settings();
    if (!roleId) return false;
    try { await member.roles.add(roleId, 'Passed name verification'); return true; } catch (e) { console.error('Discord: could not add role:', e.message); return false; }
  }
  async function revoke(userId) {
    const { roleId } = await roster.settings();
    if (!roleId || !userId || !client.isReady()) return false;
    try { const m = await (await guild()).members.fetch(userId); await m.roles.remove(roleId, 'Unlinked by an admin'); return true; } catch (e) { return e.code === 10007; /* already left */ }
  }

  /* An admin added an account to the allowlist: if it is already here by ID or username, let it in now. */
  async function admit(account) {
    if (!client.isReady()) return;
    const g = await guild();
    const m = [...(await allMembers(g)).values()].find((x) => x.id === account || (!x.user.bot && x.user.username.toLowerCase() === account));
    if (m && (await roster.allowed(m.user))) await grant(m);
  }
  /* Removed from the allowlist: take the role away unless they also verified by name. */
  async function dismiss(userId) { return !userId || !!(await roster.verified(userId)) || revoke(userId); }

  async function botJoined(member) {
    if (member.id === member.client?.user?.id) return;
    if (await roster.allowed(member.user)) return void (await grant(member)); /* so it can see a locked server */
    if (!(await roster.settings()).blockBots) return;
    const who = `**${md(member.user.username)}** (ID \`${member.id}\`)`;
    try {
      await member.kick('Bot is not on the allowlist');
      await tellAdmins(`Removed the bot ${who} because it isn't on the allowlist. If it's safe, add its ID on the admin page, then invite it again.`);
    } catch { await tellAdmins(`The bot ${who} isn't on the allowlist and **I could not remove it**. Remove it by hand, or move my role above its role.`); }
  }

  /* Bots that were already here, or joined while we were offline. Removed only when an admin presses the button. */
  async function unlistedBots(g) {
    const self = (await g.members.fetchMe()).id, out = [];
    for (const m of (await allMembers(g)).values()) if (m.user.bot && m.id !== self && !(await roster.allowed(m.user))) out.push(m);
    return out;
  }
  async function removeBots(i) {
    if (!i.memberPermissions?.has(Perm.ManageGuild)) return i.reply({ content: 'Only admins can do that.', ...PRIVATE });
    await i.deferUpdate();
    const gone = [], stuck = [];
    for (const m of await unlistedBots(i.guild)) { /* checked again: the list may have changed since /setup */
      try { await m.kick('Bot is not on the allowlist'); gone.push(md(m.user.username)); } catch { stuck.push(md(m.user.username)); }
    }
    const lines = [gone.length ? `Removed: ${cut(gone.join(', '), 900)}` : 'No bots were removed.'];
    if (stuck.length) lines.push(`Could not remove (move my role above theirs, or remove by hand): ${cut(stuck.join(', '), 900)}`);
    return i.editReply({ content: lines.join('\n'), components: [] });
  }

  /* Discord limits full member-list requests (about one per 30s), so ask once and then use the cache,
     which the Server Members Intent keeps up to date. */
  let fetchedAt = 0, fetching = null;
  async function allMembers(g) {
    if (Date.now() - fetchedAt < 10 * 60 * 1000) return g.members.cache;
    fetching ||= g.members.fetch().then((all) => { fetchedAt = Date.now(); return all; }).finally(() => { fetching = null; });
    return fetching;
  }

  /* ---------- Member flow ---------- */
  const nameModal = () => new ModalBuilder().setCustomId('vf:name').setTitle('Verify your membership').addLabelComponents(
    new LabelBuilder().setLabel('Your full name').setDescription('First and last, as the chapter has it')
      .setTextInputComponent(new TextInputBuilder().setCustomId('name').setStyle(TextInputStyle.Short).setMinLength(2).setMaxLength(100).setRequired(true)));

  async function submitName(i) {
    await i.deferReply(PRIVATE);
    const { roleId } = await roster.settings();
    if (!roleId) return i.editReply('Verification is not set up yet. Please tell an admin.');
    if (await roster.allowed(i.user)) return i.editReply((await grant(await i.guild.members.fetch(i.user.id))) ? 'You now have access.' : 'You are approved, but I could not give you the role. Please tell an admin.');
    const past = recent(i.user.id);
    if (past.length >= MAX_TRIES) return i.editReply('Too many tries. Wait an hour, or ask an admin for help.');
    const typed = i.fields.getTextInputValue('name'), who = `<@${i.user.id}> (@${md(i.user.username)})`;
    const out = await roster.claim(typed, i.user);
    if (out.result !== 'verified') tries.set(i.user.id, [...past, Date.now()]);

    if (out.result === 'verified') {
      const ok = await grant(await i.guild.members.fetch(i.user.id));
      if (!ok) await tellAdmins(`${who} verified as **${md(out.name)}** but I could not give them the role. Put my role above Verified.`);
      return i.editReply(ok ? `Welcome, **${md(out.name)}**. You now have access.` : 'Your name checked out, but I could not give you the role. An admin needs to fix my permissions.');
    }
    if (out.result === 'pending') {
      const sent = await tellAdmins(`${who} says they are **${md(out.name)}**. Approve only if you know this is their account.`,
        [row(button('vf:ok:' + out.rid, 'Approve', ButtonStyle.Success), button('vf:no:' + out.rid, 'Deny', ButtonStyle.Danger))]);
      return i.editReply(sent ? `Found you, **${md(out.name)}**. An admin needs to confirm this is your account. You'll get access once they do.` : 'I found your name, but there is no admin review channel. Please tell an admin.');
    }
    if (out.result === 'not_found') return i.editReply(applyMessage(siteUrl));
    const why = { taken: `tried to verify as **${md(out.name)}**, which is already linked to another account`, mismatch: `tried to verify as "${md(typed)}" but their username is linked to someone else`, removed: 'tried to verify, but the person they were verified as is no longer on the roster' }[out.result];
    await tellAdmins(`${who} ${why}.`);
    return i.editReply("I can't verify that name for this account. An admin has been told. If this is a mistake, message them.");
  }

  async function review(i, action, rid) {
    if (!i.memberPermissions?.has(Perm.ManageGuild)) return i.reply({ content: 'Only admins can do that.', ...PRIVATE });
    await i.deferUpdate();
    const out = await roster.decide(rid, action === 'ok');
    if (out.result === 'closed') return i.editReply({ content: 'This request is no longer open (already answered, or replaced by a newer one).', components: [] });
    const member = await i.guild.members.fetch(out.userId).catch(() => null);
    let note = { denied: 'Denied', removed: 'Not approved: no longer on the roster', taken: 'Not approved: the name or account is already linked' }[out.result];
    if (out.result === 'verified') note = !member ? 'Approved. They left the server; they get the role if they rejoin.' : (await grant(member)) ? 'Approved' : 'Approved, but I could not add the role. Put my role above Verified.';
    await i.editReply({ content: `<@${out.userId}> as **${md(out.name)}**: ${note} (by <@${i.user.id}>)`, components: [], ...NO_PINGS });
    if (member && (out.result === 'verified' || out.result === 'denied')) await member.send(out.result === 'verified' ? `You're verified in **${md(i.guild.name)}**. Welcome!` : `Your verification in **${md(i.guild.name)}** wasn't approved. Message an admin if that's a mistake.`).catch(() => {});
  }

  /* ---------- Members who were here before the bot ---------- */
  async function unverified(g) {
    const members = [...(await allMembers(g)).values()].filter((m) => !m.user.bot); /* staff verify like everyone else */
    for (const m of members) await roster.allowed(m.user); /* ties allowlisted usernames to accounts already here */
    const done = await roster.verifiedIds();
    return members.filter((m) => !done.has(m.id));
  }

  /* One ping in #verify reaches people with DMs closed; the DMs reach people who don't look. DMs are spaced out so Discord doesn't treat it as spam. */
  let asking = false;
  async function askExisting(g, verify) {
    const waiting = await unverified(g);
    if (!waiting.length) return 'Everyone here has already verified.';
    if (asking) return `${waiting.length} members still need to verify. Messages are already being sent.`;
    await verify.send({ content: '@everyone Everyone needs to verify, including current members. Press **Verify** in this channel and enter your full name. Already done? You can ignore this.', allowedMentions: { parse: ['everyone'] } });
    asking = true;
    (async () => {
      let closed = 0;
      for (const m of waiting) {
        await m.send(`**${md(g.name)}** now checks every member, including people already in it. Go to <#${verify.id}>, press **Verify** and enter your full name.`).catch(() => { closed++; });
        await new Promise((r) => setTimeout(r, dmDelay));
      }
      await tellAdmins(`Asked ${waiting.length} current members to verify. ${closed} have DMs closed, so they only got the ping.`);
    })().catch((e) => console.error('Discord:', e.message)).finally(() => { asking = false; });
    return `Asking ${waiting.length} current members to verify.`;
  }

  /* ---------- Admin commands ---------- */
  async function setup(i) {
    const g = i.guild, lock = i.options.getBoolean('lock') === true, s = await roster.settings();
    /* Without Administrator, locking before you verify would shut you out of your own server. */
    if (lock && !i.memberPermissions.has(Perm.Administrator) && !(await roster.allowed(i.user)) && !(await roster.verified(i.user.id))) return i.editReply('Verify yourself first (press **Verify** in #verify and get approved), then run `/setup lock:True`.');
    await g.roles.fetch();
    const role = (s.roleId && g.roles.cache.get(s.roleId)) || g.roles.cache.find((r) => r.name === 'Verified' && !r.managed) || await g.roles.create({ name: 'Verified', permissions: [], reason: 'Verification setup' });
    const me = await g.members.fetchMe();
    if (role.position >= me.roles.highest.position) return i.editReply("Move my role above **Verified** in Server Settings > Roles, then run /setup again.");
    const botSees = { id: me.id, allow: [Perm.ViewChannel, Perm.SendMessages, Perm.ReadMessageHistory] };
    let verify = await channel(s.verifyChannelId);
    if (!verify) verify = await g.channels.create({ name: 'verify', type: ChannelType.GuildText, permissionOverwrites: [{ id: g.roles.everyone.id, allow: [Perm.ViewChannel, Perm.ReadMessageHistory], deny: [Perm.SendMessages] }, botSees] });
    let review_ = await channel(s.adminChannelId);
    if (!review_) review_ = await g.channels.create({ name: 'verify-review', type: ChannelType.GuildText, permissionOverwrites: [{ id: g.roles.everyone.id, deny: [Perm.ViewChannel] }, botSees] });
    await roster.saveSettings({ roleId: role.id, verifyChannelId: verify.id, adminChannelId: review_.id });
    /* Saved settings can outlive the message (deleted or purged), so check that it still exists. */
    const old = s.postedIn === verify.id && s.postMessageId ? await verify.messages.fetch({ message: s.postMessageId, force: true }).catch(() => null) : null;
    if (!old) {
      const post = await verify.send({ embeds: [new EmbedBuilder().setColor(GOLD).setTitle('Verify to get in').setDescription('Press **Verify** and enter your full name. Not a member yet? The bot will show you how to apply.')], components: [row(button('vf:start', 'Verify'))] });
      await roster.saveSettings({ postedIn: verify.id, postMessageId: post.id });
    }
    const lines = [`Done. Members verify in <#${verify.id}>; requests for you appear in <#${review_.id}>.`];

    if (lock) {
      /* Everyone, staff included, needs a verification on record (or an allowlist entry), even if they already held the role. */
      for (const m of (await allMembers(g)).values()) if (!m.user.bot) await roster.allowed(m.user);
      const done = await roster.verifiedIds();
      let failed = 0, removed = 0;
      for (const m of (await allMembers(g)).values()) {
        if (m.user.bot) { if ((await roster.allowed(m.user)) && !m.roles.cache.has(role.id)) await m.roles.add(role, 'Allowlisted').catch(() => { failed++; }); continue; }
        const should = done.has(m.id), has = m.roles.cache.has(role.id);
        try {
          if (should && !has) await m.roles.add(role, 'Already verified');
          if (!should && has) { await m.roles.remove(role, 'Has not verified'); removed++; }
        } catch { failed++; }
      }
      if (failed) lines.push(`**Not locked:** I could not update the role for ${failed} members. Fix my permissions and run /setup lock:True again.`);
      else {
        await role.setPermissions(role.permissions.add(Perm.ViewChannel));
        await g.roles.everyone.setPermissions(g.roles.everyone.permissions.remove(Perm.ViewChannel));
        lines.push(`Server locked. Members now need to verify to see it.${removed ? ` Removed Verified from ${removed} who never verified.` : ''}`);
        /* Verified is the only role that grants View Channels. Bots' own integration roles are left alone so bots keep working. */
        const roles = [...(await g.roles.fetch()).values()].filter((r) => r.id !== role.id && r.id !== g.roles.everyone.id && !r.tags?.botId);
        const stuck = [];
        for (const r of roles.filter((x) => x.permissions.has(Perm.ViewChannel, false))) {
          await r.setPermissions(r.permissions.remove(Perm.ViewChannel), 'Only Verified can view channels').catch(() => { stuck.push(r); });
        }
        const names = (list) => list.map((r) => md(r.name)).join(', ').slice(0, 400);
        if (stuck.length) lines.push(`**Fix by hand:** I could not change these roles (move my role above them and rerun): ${names(stuck)}`);
        const admins = roles.filter((r) => r.permissions.has(Perm.Administrator));
        if (admins.length) lines.push(`**Still see everything:** Discord does not let Administrator roles be hidden from channels: ${names(admins)}`);
        const open = (await g.channels.fetch()).filter((c) => c && c.id !== verify.id && c.permissionOverwrites?.cache.get(g.roles.everyone.id)?.allow.has(Perm.ViewChannel));
        if (open.size) lines.push(`These channels still explicitly allow @everyone to view them, so check them: ${[...open.values()].map((c) => `<#${c.id}>`).join(' ').slice(0, 600)}`);
        const ids = new Set(roles.map((r) => r.id));
        const roleOpen = (await g.channels.fetch()).filter((c) => c && c.id !== verify.id && c.permissionOverwrites?.cache.some((o) => ids.has(o.id) && o.allow.has(Perm.ViewChannel)));
        if (roleOpen.size) lines.push(`These channels let other roles in without Verified: ${[...roleOpen.values()].map((c) => `<#${c.id}>`).join(' ').slice(0, 400)}`);
      }
    } else lines.push('The server is **not locked yet**. Give people time to verify, then run `/setup lock:True`.');
    lines.push(await askExisting(g, verify));
    const bots = (await roster.settings()).blockBots ? await unlistedBots(g) : [];
    if (!bots.length) return i.editReply(lines.join('\n'));
    lines.push(`**${bots.length} bots here are not on the allowlist:** ${cut(bots.map((m) => `${md(m.user.username)} (\`${m.id}\`)`).join(', '), 700)}\nAdd any you trust on the admin page **first**, then press the button to remove the rest.`);
    return i.editReply({ content: cut(lines.join('\n'), 2000), components: [row(button('vf:bots', 'Remove unlisted bots', ButtonStyle.Danger))] });
  }

  async function reviewAccess(i) {
    const ch = await channel((await roster.settings()).adminChannelId);
    if (!ch) return i.editReply('Run /setup first.');
    await i.guild.roles.fetch();
    const added = [], missing = [];
    for (const id of REVIEWER_ROLES) {
      const role = i.guild.roles.cache.get(id);
      if (!role) { missing.push(id); continue; }
      await ch.permissionOverwrites.edit(role, { ViewChannel: true, ReadMessageHistory: true });
      added.push(md(role.name));
    }
    const lines = [added.length ? `These roles can now see <#${ch.id}>: ${added.join(', ')}` : 'No roles were added.'];
    if (missing.length) lines.push(`No role in this server has these IDs: ${missing.join(', ')}`);
    return i.editReply(lines.join('\n'));
  }

  /* /link and /unlink take a name typed or picked from the list */
  async function command(i) {
    if (!i.memberPermissions?.has(Perm.ManageGuild)) return i.reply({ content: 'Only admins can use this.', ...PRIVATE });
    await i.deferReply(PRIVATE);
    const { nameKey } = require('./roster');
    try {
      if (i.commandName === 'setup') return await setup(i);
      if (i.commandName === 'review-access') return await reviewAccess(i);
      if (i.commandName === 'remind') {
        const verify = await channel((await roster.settings()).verifyChannelId);
        return await i.editReply(verify ? await askExisting(i.guild, verify) : 'Run /setup first.');
      }
      if (i.commandName === 'link') { const r = await roster.link(nameKey(i.options.getString('person')), i.options.getString('username')); return await i.editReply(`Linked **${md(r.name)}** to @${md(r.username)}. Only that account can verify with this name.`); }
      if (i.commandName === 'unlink') {
        const userId = await roster.unlink(nameKey(i.options.getString('person')));
        const removed = userId ? await revoke(userId) : true;
        return await i.editReply(removed ? 'Unlinked.' : `Unlinked, but I could not remove the role from <@${userId}>. Please remove it by hand.`);
      }
      if (i.commandName === 'whois') { const u = i.options.getUser('user'), rec = await roster.byUser(u.id); return await i.editReply(rec ? `<@${u.id}> verified as **${md(rec.name)}**.` : `<@${u.id}> has not verified through me.`); }
      if (i.commandName === 'approval') { const on = i.options.getBoolean('required'); await roster.saveSettings({ requireApproval: on }); return await i.editReply(on ? 'Unlinked names now need an admin to approve them.' : 'Anyone who types an unclaimed name on the roster now gets in. Names on the site are public, so link people with /link to protect them.'); }
    } catch (e) {
      if (e.status) return i.editReply(e.message);
      if (e.code === 50013 || e.code === 50001) return i.editReply('Discord refused that: I am missing a permission. Check my role (see DISCORD.md), then try again.');
      throw e;
    }
  }

  async function onInteraction(i) {
    if (i.guildId !== guildId) return;
    if (i.isAutocomplete()) {
      if (!i.memberPermissions?.has(Perm.ManageGuild)) return i.respond([]);
      const q = i.options.getFocused().toLowerCase();
      return i.respond([...(await roster.people()).values()].filter((n) => n.toLowerCase().includes(q)).sort().slice(0, 25).map((n) => ({ name: n.slice(0, 100), value: n.slice(0, 100) })));
    }
    if (i.isChatInputCommand()) return command(i);
    if (i.isButton() && i.customId === 'vf:bots') return removeBots(i);
    if (i.isButton() && i.customId === 'vf:start') return i.showModal(nameModal());
    if (i.isButton() && /^vf:(ok|no):/.test(i.customId)) { const [, action, rid] = i.customId.split(':'); return review(i, action, rid); }
    if (i.isModalSubmit() && i.customId === 'vf:name') return submitName(i);
  }

  async function onJoin(member) {
    if (member.guild.id !== guildId) return;
    if (member.user.bot) return botJoined(member);
    if ((await roster.allowed(member.user)) || (await roster.verified(member.id))) return void (await grant(member)); /* allowlisted, or rejoining */
    const { verifyChannelId } = await roster.settings();
    if (verifyChannelId) await member.send(`Welcome to **${md(member.guild.name)}**! To get access, go to <#${verifyChannelId}> and press **Verify**.`).catch(() => {}); /* DMs may be closed; #verify still works */
  }

  /* A Discord problem must never take the website down. */
  const safe = (fn) => async (x) => {
    try { await fn(x); } catch (e) {
      console.error('Discord:', e);
      if (x.isRepliable?.()) await (x.deferred || x.replied ? x.followUp({ content: 'Something went wrong. Please try again.', ...PRIVATE }) : x.reply({ content: 'Something went wrong. Please try again.', ...PRIVATE })).catch(() => {});
    }
  };
  client.on(Events.InteractionCreate, safe(onInteraction));
  client.on(Events.GuildMemberAdd, safe(onJoin));
  client.on(Events.Error, (e) => console.error('Discord:', e.message));
  client.once(Events.ClientReady, safe(async () => { 
    if (!client.guilds.cache.has(guildId)) {
      const mine = client.guilds.cache.map((g) => `${g.name} (${g.id})`).join(', ') || 'none';
      console.error(`Discord: logged in as ${client.user.tag} (application ID ${client.user.id}), but I am not in server ${guildId}. Servers I am in: ${mine}. Invite me to your server or fix DISCORD_GUILD_ID, then restart.`);
      return;
    }
    await (await guild()).commands.set(commands()); console.log(`Discord bot online as ${client.user.tag}`); }));

  const start = () => client.login(token).catch((e) => console.error('Discord bot did not start:', e.message, '(check DISCORD_BOT_TOKEN and that Server Members Intent is on)'));
  return { start, revoke, admit, dismiss, online: () => client.isReady(), _test: { onInteraction, onJoin, client } };
};
Object.assign(module.exports, { applyMessage, commands });
