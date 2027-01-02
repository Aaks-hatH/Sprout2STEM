'use strict';
/* Moderation commands, AutoMod, message reports, raid alerts and lockdown.
   Every action is checked twice: Discord's command permissions, then again here with role order. */
const { SlashCommandBuilder, ContextMenuCommandBuilder, ApplicationCommandType, PermissionFlagsBits: Perm, ChannelType, MessageFlags, EmbedBuilder, ButtonStyle } = require('discord.js');
const guard = require('./guard');
const { ladder } = require('./cases');
const { COLOR, NO_PINGS, md, cut, button, row, stamp, dm } = require('./cards');

const PRIVATE = { flags: MessageFlags.Ephemeral };
const DAY = 86400000;
const DURATIONS = { '1 minute': 60000, '10 minutes': 600000, '1 hour': 3600000, '1 day': DAY, '1 week': 7 * DAY };
const NEEDED = ['ViewChannel', 'SendMessages', 'EmbedLinks', 'ReadMessageHistory', 'SendMessagesInThreads', 'ManageRoles', 'ManageChannels', 'ManageMessages', 'ModerateMembers', 'KickMembers', 'BanMembers'];
const human = (ms) => Object.keys(DURATIONS).find((k) => DURATIONS[k] === ms) || `${Math.round(ms / 60000)} minutes`;

function commands() {
  const cmd = (name, description, perm) => new SlashCommandBuilder().setName(name).setDescription(description).setDefaultMemberPermissions(perm);
  const who = (c) => c.addUserOption((o) => o.setName('user').setDescription('Member').setRequired(true));
  const reason = (c, required = true) => c.addStringOption((o) => o.setName('reason').setDescription('Why (saved on the case)').setMaxLength(400).setRequired(required));
  return [
    cmd('modsetup', 'Create the mod log and turn on AutoMod', Perm.ManageGuild),
    reason(who(cmd('warn', 'Warn a member', Perm.ModerateMembers))),
    reason(who(cmd('timeout', 'Time a member out', Perm.ModerateMembers))
      .addStringOption((o) => o.setName('duration').setDescription('How long').setRequired(true).addChoices(...Object.keys(DURATIONS).map((k) => ({ name: k, value: k }))))),
    reason(who(cmd('untimeout', 'End a timeout', Perm.ModerateMembers)), false),
    reason(who(cmd('kick', 'Kick a member', Perm.KickMembers))),
    reason(who(cmd('ban', 'Ban an account', Perm.BanMembers))).addIntegerOption((o) => o.setName('delete_days').setDescription('Delete their messages from the last N days').setMinValue(0).setMaxValue(7)),
    reason(cmd('unban', 'Lift a ban', Perm.BanMembers).addStringOption((o) => o.setName('user_id').setDescription('Account ID').setRequired(true))),
    cmd('purge', 'Delete recent messages here', Perm.ManageMessages).addIntegerOption((o) => o.setName('count').setDescription('How many to look through').setMinValue(1).setMaxValue(100).setRequired(true))
      .addUserOption((o) => o.setName('user').setDescription('Only this member')),
    who(cmd('history', "A member's moderation record", Perm.ModerateMembers)),
    cmd('case', 'View, correct or void a case', Perm.ModerateMembers).addIntegerOption((o) => o.setName('number').setDescription('Case number').setMinValue(1).setRequired(true))
      .addStringOption((o) => o.setName('reason').setDescription('New reason').setMaxLength(400)).addBooleanOption((o) => o.setName('void').setDescription('Mark as a mistake')),
    who(cmd('note', 'Private staff note', Perm.ModerateMembers)).addStringOption((o) => o.setName('text').setDescription('Note').setMaxLength(400).setRequired(true)),
    cmd('slowmode', 'Set slowmode here', Perm.ManageChannels).addIntegerOption((o) => o.setName('seconds').setDescription('0 turns it off').setMinValue(0).setMaxValue(21600).setRequired(true)),
    cmd('lockdown', 'Stop members from posting, or undo it', Perm.ManageChannels).addBooleanOption((o) => o.setName('on').setDescription('true = lock').setRequired(true))
      .addBooleanOption((o) => o.setName('server').setDescription('Every channel, not just this one')),
    cmd('automod', 'View or change scam protection', Perm.ManageGuild)
      .addStringOption((o) => o.setName('mode').setDescription('What to do with bad messages').addChoices({ name: 'enforce: delete and time out', value: 'enforce' }, { name: 'monitor: only report', value: 'monitor' }, { name: 'off', value: 'off' }))
      .addStringOption((o) => o.setName('allow').setDescription('Trust a domain')).addStringOption((o) => o.setName('block').setDescription('Block a domain'))
      .addStringOption((o) => o.setName('forget').setDescription('Take a domain off both lists')).addBooleanOption((o) => o.setName('block_invites').setDescription('Delete invites to other servers')),
  ].map((c) => c.toJSON()).concat(new ContextMenuCommandBuilder().setName('Report to moderators').setType(ApplicationCommandType.Message).toJSON());
}
const NAMES = new Set(['modsetup', 'warn', 'timeout', 'untimeout', 'kick', 'ban', 'unban', 'purge', 'history', 'case', 'note', 'slowmode', 'lockdown', 'automod', 'Report to moderators']);
const NEEDS = { modsetup: Perm.ManageGuild, warn: Perm.ModerateMembers, timeout: Perm.ModerateMembers, untimeout: Perm.ModerateMembers, kick: Perm.KickMembers, ban: Perm.BanMembers, unban: Perm.BanMembers,
  purge: Perm.ManageMessages, history: Perm.ModerateMembers, case: Perm.ModerateMembers, note: Perm.ModerateMembers, slowmode: Perm.ManageChannels, lockdown: Perm.ManageChannels, automod: Perm.ManageGuild };

function makeModeration({ client, roster, cases, guildId, channel, siteUrl = '' }) {
  const tracker = guard.makeSpamTracker(), alerted = new Map(), reports = new Map();
  let joins = [], raidAt = 0;
  const site = guard.cleanDomain(siteUrl);

  async function log(payload) {
    const ch = await channel((await roster.settings()).modLogChannelId);
    if (!ch) return false;
    await ch.send({ ...payload, ...NO_PINGS });
    return true;
  }
  const caseCard = (c, extra = '') => new EmbedBuilder().setColor(c.type === 'ban' ? COLOR.bad : c.type.startsWith('un') || c.type === 'note' ? COLOR.mute : COLOR.warn)
    .setTitle(`Case #${c.n} · ${c.type}${c.voided ? ' (voided)' : ''}`)
    .setDescription(cut(`<@${c.userId}> ${c.username ? `(@${md(c.username)})` : ''}\n**Reason:** ${md(c.reason || 'None given')}${c.durationMs ? `\n**Length:** ${human(c.durationMs)}` : ''}${c.evidence ? `\n**Message:** ${md(c.evidence)}` : ''}${extra ? `\n${extra}` : ''}`, 4000))
    .setFooter({ text: `By ${c.modName} · ${c.source}` }).setTimestamp(c.createdAt);
  async function record(data, extra) { const c = await cases.add(data); await log({ embeds: [caseCard(c, extra)] }); return c; }

  const notify = (user, title, body) => user?.send?.(dm(COLOR.warn, title, body)).catch(() => {});
  const fetchMember = (g, id) => g.members.fetch(id).catch(() => null);

  /* Why this moderator may not act on this person, or '' if they may */
  async function refusal(i, user, member) {
    if (user.id === i.user.id) return "You can't use that on yourself.";
    if (user.id === client.user?.id) return "I won't do that to myself.";
    if (user.id === i.guild.ownerId) return "That's the server owner.";
    if (member && i.user.id !== i.guild.ownerId) {
      const actor = await fetchMember(i.guild, i.user.id);
      if (!actor || member.roles.highest.comparePositionTo(actor.roles.highest) >= 0) return 'Their highest role is equal to or above yours.';
    }
    return '';
  }

  async function timeout(member, ms, reason, by) {
    if (!member?.moderatable) return false;
    await member.timeout(ms, cut(`${by}: ${reason}`, 400));
    return true;
  }

  async function warn(i, user, member, reason) {
    const c = await record({ type: 'warn', userId: user.id, username: user.username, modId: i.user.id, modName: i.user.username, reason });
    const points = await cases.points(user.id), ms = ladder(points);
    await notify(user, `Warning in ${i.guild.name}`, `${md(reason)}\nActive warnings: **${points}**`);
    let more = '';
    if (ms && await timeout(member, ms, `${points} active warnings`, 'AutoMod')) {
      await record({ type: 'timeout', userId: user.id, username: user.username, reason: `${points} active warnings`, source: 'escalation', durationMs: ms });
      more = ` They reached ${points} warnings, so they are timed out for ${human(ms)}.`;
    }
    return i.editReply(`Warned <@${user.id}> (case #${c.n}). Active warnings: ${points}.${more}`);
  }

  async function act(i, name) {
    const user = i.options.getUser('user'), reason = i.options.getString('reason') || 'No reason given';
    const member = await fetchMember(i.guild, user.id);
    const no = await refusal(i, user, member);
    if (no) return i.editReply(no);
    const base = { userId: user.id, username: user.username, modId: i.user.id, modName: i.user.username, reason };
    const audit = cut(`${i.user.username}: ${reason}`, 400);
    if (name === 'warn') return member ? warn(i, user, member, reason) : i.editReply('They are not in the server.');
    if (name === 'note') { const c = await record({ ...base, type: 'note', reason: i.options.getString('text') }); return i.editReply(`Saved note (case #${c.n}).`); }
    if (name === 'ban') {
      if (member && !member.bannable) return i.editReply('I cannot ban them. My role needs to be above theirs.');
      await notify(user, `Banned from ${i.guild.name}`, md(reason));
      await i.guild.members.ban(user.id, { reason: audit, deleteMessageSeconds: (i.options.getInteger('delete_days') || 0) * 86400 });
    } else {
      if (!member) return i.editReply('They are not in the server.');
      if (name === 'kick') {
        if (!member.kickable) return i.editReply('I cannot kick them. My role needs to be above theirs.');
        await notify(user, `Removed from ${i.guild.name}`, md(reason));
        await member.kick(audit);
      } else {
        const ms = name === 'timeout' ? DURATIONS[i.options.getString('duration')] : null;
        if (!member.moderatable) return i.editReply('I cannot time them out. Admins cannot be timed out, and my role must be above theirs.');
        await member.timeout(ms, audit);
        if (ms) base.durationMs = ms;
        await notify(user, ms ? `Timed out in ${i.guild.name}` : `Your timeout in ${i.guild.name} ended`, md(reason));
      }
    }
    const c = await record({ ...base, type: name });
    return i.editReply(`Done: **${name}** <@${user.id}> (case #${c.n}).`);
  }

  async function historyText(userId) {
    const [rows, points] = await Promise.all([cases.forUser(userId), cases.points(userId)]);
    if (!rows.length) return `<@${userId}> has no moderation history.`;
    return cut(`<@${userId}> · active warnings: **${points}**\n` + rows.map((c) => `${c.voided ? '~~' : ''}#${c.n} ${c.type} ${stamp(c.createdAt)}: ${md(c.reason).slice(0, 80)}${c.voided ? '~~' : ''}`).join('\n'), 2000);
  }

  /* ---------- Lockdown ---------- */
  async function lockdown(g, on, only, by) {
    const s = await roster.settings(), everyone = g.roles.everyone.id, skip = new Set([s.verifyChannelId, s.adminChannelId, s.modLogChannelId]);
    let done = 0, failed = 0;
    if (on) {
      const all = only ? [only] : [...(await g.channels.fetch()).values()];
      for (const ch of all) {
        if (!ch || skip.has(ch.id) || !ch.permissionOverwrites || ![ChannelType.GuildText, ChannelType.GuildAnnouncement, ChannelType.GuildForum].includes(ch.type)) continue;
        const o = ch.permissionOverwrites.cache.get(everyone);
        const state = (p) => (o?.allow.has(p) ? true : o?.deny.has(p) ? false : null);
        const prev = { SendMessages: state(Perm.SendMessages), SendMessagesInThreads: state(Perm.SendMessagesInThreads) };
        if (prev.SendMessages === false) continue; /* already read-only: leave it, and don't "unlock" it later */
        try {
          await cases.saveLock(ch.id, prev); /* saved first, so a restart can still undo it */
          await ch.permissionOverwrites.edit(everyone, { SendMessages: false, SendMessagesInThreads: false }, { reason: `Lockdown by ${by}` });
          done++;
        } catch { failed++; await cases.dropLock(ch.id); }
      }
    } else {
      for (const l of await cases.locks()) {
        if (only && l._id !== only.id) continue;
        const ch = await g.channels.fetch(l._id).catch(() => null);
        try { if (ch) { await ch.permissionOverwrites.edit(everyone, l.prev, { reason: `Lockdown lifted by ${by}` }); done++; } await cases.dropLock(l._id); } catch { failed++; }
      }
    }
    return `${on ? 'Locked' : 'Unlocked'} ${done} channel(s).${failed ? ` Could not change ${failed}; check my permissions.` : ''}`;
  }

  /* ---------- Setup and settings ---------- */
  async function setup(i) {
    const g = i.guild, s = await roster.settings(), me = await g.members.fetchMe();
    let ch = await channel(s.modLogChannelId);
    if (!ch) ch = await g.channels.create({ name: 'mod-log', type: ChannelType.GuildText, permissionOverwrites: [{ id: g.roles.everyone.id, deny: [Perm.ViewChannel] }, { id: me.id, allow: [Perm.ViewChannel, Perm.SendMessages, Perm.EmbedLinks, Perm.ReadMessageHistory] }] });
    await roster.saveSettings({ modLogChannelId: ch.id });
    const missing = NEEDED.filter((p) => !me.permissions.has(Perm[p]));
    const lines = [`Mod log: <#${ch.id}>. AutoMod mode: **${s.automod.mode}**.`];
    if (missing.length) lines.push(`**Missing permissions:** ${missing.join(', ')}. Add them to my role.`);
    if (me.permissions.has(Perm.Administrator)) lines.push('My role has **Administrator**. I do not need it; removing it is safer.');
    if (!hasContent()) lines.push('**Scam scanning is limited:** turn on **Message Content Intent** in the Developer Portal, then restart me.');
    return i.editReply(lines.join('\n'));
  }
  const hasContent = () => !!client.options.intents.has('MessageContent');

  async function configure(i) {
    const s = await roster.settings(), a = { ...s.automod }, mode = i.options.getString('mode'), invites = i.options.getBoolean('block_invites');
    if (mode) a.mode = mode;
    if (invites !== null && invites !== undefined) a.blockInvites = invites;
    for (const list of ['allow', 'block', 'forget']) {
      const raw = i.options.getString(list);
      if (!raw) continue;
      const d = guard.cleanDomain(raw);
      if (!d) return i.editReply('That is not a domain. Use something like `example.com`.');
      a.allow = a.allow.filter((x) => x !== d); a.block = a.block.filter((x) => x !== d);
      if (list !== 'forget') a[list].push(d);
    }
    await roster.saveSettings({ automod: a });
    return i.editReply(cut([`**AutoMod:** ${a.mode}${s.modLogChannelId ? '' : ' (run /modsetup to start it)'}`, `Other-server invites: ${a.blockInvites ? 'deleted' : 'allowed'}`,
      `Message text scanning: ${hasContent() ? 'on' : 'off (Message Content Intent is not enabled)'}`, `Trusted domains: ${a.allow.map(md).join(', ') || 'none'}`, `Blocked domains: ${a.block.map(md).join(', ') || 'none'}`].join('\n'), 2000));
  }

  async function command(i) {
    const name = i.commandName;
    if (name === 'Report to moderators') return report(i);
    if (!i.memberPermissions?.has(NEEDS[name])) return i.reply({ content: "You don't have permission for that.", ...PRIVATE });
    await i.deferReply(PRIVATE);
    try {
      if (name === 'modsetup') return await setup(i);
      if (name === 'automod') return await configure(i);
      if (['warn', 'timeout', 'untimeout', 'kick', 'ban', 'note'].includes(name)) return await act(i, name);
      if (name === 'unban') {
        const id = i.options.getString('user_id').trim();
        if (!/^\d{17,20}$/.test(id)) return await i.editReply('That is not a user ID.');
        await i.guild.bans.remove(id, cut(i.options.getString('reason'), 400));
        const c = await record({ type: 'unban', userId: id, modId: i.user.id, modName: i.user.username, reason: i.options.getString('reason') });
        return await i.editReply(`Unbanned (case #${c.n}).`);
      }
      if (name === 'purge') {
        const count = i.options.getInteger('count'), user = i.options.getUser('user');
        const recent = await i.channel.messages.fetch({ limit: count });
        const gone = await i.channel.bulkDelete(user ? recent.filter((m) => m.author.id === user.id) : recent, true);
        await log({ content: `<@${i.user.id}> purged ${gone.size} message(s) in <#${i.channelId}>${user ? ` from <@${user.id}>` : ''}.` });
        return await i.editReply(`Deleted ${gone.size} message(s). Messages older than 14 days can't be bulk deleted.`);
      }
      if (name === 'history') return await i.editReply({ content: await historyText(i.options.getUser('user').id), ...NO_PINGS });
      if (name === 'case') {
        const n = i.options.getInteger('number'), reason = i.options.getString('reason');
        if (!(await cases.get(n))) return await i.editReply('No case with that number.');
        if (reason) await cases.setReason(n, reason);
        if (i.options.getBoolean('void')) await cases.voidCase(n, i.user.username);
        const c = await cases.get(n);
        if (reason || i.options.getBoolean('void')) await log({ embeds: [caseCard(c, `Edited by <@${i.user.id}>`)] });
        return await i.editReply({ embeds: [caseCard(c)] });
      }
      if (name === 'slowmode') { const sec = i.options.getInteger('seconds'); await i.channel.setRateLimitPerUser(sec, `By ${i.user.username}`); return await i.editReply(sec ? `Slowmode: ${sec}s.` : 'Slowmode is off.'); }
      if (name === 'lockdown') {
        const everywhere = i.options.getBoolean('server') === true;
        if (everywhere && !i.memberPermissions.has(Perm.ManageGuild)) return await i.editReply('A server-wide lockdown needs Manage Server.');
        const text = await lockdown(i.guild, i.options.getBoolean('on'), everywhere ? null : i.channel, i.user.username);
        await log({ content: `<@${i.user.id}>: ${text}` });
        return await i.editReply(text);
      }
    } catch (e) {
      if (e.code === 50013 || e.code === 50001) return i.editReply('Discord refused that: I am missing a permission, or my role is too low.');
      if (e.code === 10026) return i.editReply('That account is not banned.');
      throw e;
    }
  }

  /* ---------- Member reports ---------- */
  async function report(i) {
    const m = i.targetMessage, mine = (reports.get(i.user.id) || []).filter((t) => Date.now() - t < 600000);
    if (mine.length >= 3) return i.reply({ content: 'You have sent several reports. Please wait a few minutes.', ...PRIVATE });
    reports.set(i.user.id, [...mine, Date.now()]);
    await i.deferReply(PRIVATE);
    const sent = await log({ embeds: [new EmbedBuilder().setColor(COLOR.gold).setTitle('Message reported')
      .setDescription(cut(`**Author:** <@${m.author.id}>\n**Reporter:** <@${i.user.id}>\n**Where:** <#${m.channelId}> · [jump](https://discord.com/channels/${guildId}/${m.channelId}/${m.id})\n\n${md(guard.defang(m.content || '(no text)'))}`, 4000)).setTimestamp()],
    components: [row(button(`md:del:${m.channelId}:${m.id}`, 'Delete message', ButtonStyle.Danger), button('md:hist:' + m.author.id, 'History', ButtonStyle.Secondary), button('md:done', 'Dismiss', ButtonStyle.Secondary))] });
    return i.editReply(sent ? 'Thanks. The moderators can see it now.' : 'Reporting is not set up yet. Please message a moderator.');
  }

  /* ---------- Buttons on mod-log cards ---------- */
  async function onButton(i) {
    const [, action, a, b] = i.customId.split(':');
    const need = { del: Perm.ManageMessages, ban: Perm.BanMembers, lock: Perm.ManageGuild }[action] || Perm.ModerateMembers;
    if (!i.memberPermissions?.has(need)) return i.reply({ content: "You don't have permission for that.", ...PRIVATE });
    if (action === 'hist') return i.reply({ content: await historyText(a), ...PRIVATE, ...NO_PINGS });
    await i.deferUpdate();
    const close = (note) => i.editReply({ embeds: [EmbedBuilder.from(i.message.embeds[0]).setColor(COLOR.mute).addFields({ name: 'Handled', value: `${note} by <@${i.user.id}>` })], components: [] });
    if (action === 'done') return close('Dismissed');
    if (action === 'lock') { const text = await lockdown(i.guild, true, null, i.user.username); return close(`${text} Use /lockdown on:False server:True to undo.`); }
    if (action === 'del') {
      const ch = await channel(a);
      /* The button sits in the mod log, so also check the moderator's rights where the message is. */
      if (ch && !ch.permissionsFor(i.member)?.has(Perm.ManageMessages)) return i.followUp({ content: "You can't manage messages in that channel.", ...PRIVATE });
      const m = await ch?.messages.fetch(b).catch(() => null);
      if (m) await m.delete();
      return close(m ? 'Deleted' : 'Already gone');
    }
    const c = await cases.get(Number(a));
    if (!c) return close('Case not found');
    const member = await fetchMember(i.guild, c.userId);
    if (action === 'fp') { /* false positive: undo the timeout and void the records */
      await cases.voidCase(c.n, i.user.username);
      if (b) { await cases.voidCase(Number(b), i.user.username); if (member?.moderatable) await member.timeout(null, 'False positive'); }
      tracker.reset(c.userId);
      await notify(member, 'That was a mistake', 'A moderator reviewed the automatic action and cleared it. Sorry!');
      return close('Marked as a false positive');
    }
    if (action === 'ban') {
      const user = member?.user || { id: c.userId, username: c.username };
      const no = await refusal(i, user, member) || (member && !member.bannable ? 'My role is not high enough to ban them.' : '');
      if (no) return i.followUp({ content: no, ...PRIVATE });
      await i.guild.members.ban(c.userId, { reason: `${i.user.username}: AutoMod case #${c.n}`, deleteMessageSeconds: 86400 });
      await record({ type: 'ban', userId: c.userId, username: c.username, modId: i.user.id, modName: i.user.username, reason: `From AutoMod case #${c.n}` });
      return close('Banned');
    }
  }

  /* ---------- AutoMod ---------- */
  async function onMessage(msg, edited = false) {
    if (msg.guildId !== guildId || !msg.author || msg.author.bot || msg.webhookId || msg.system) return;
    const s = await roster.settings(), a = s.automod;
    if (!s.modLogChannelId || a.mode === 'off') return;
    const staff = !!msg.member?.permissions.has(Perm.ManageMessages) || !!msg.member?.permissions.has(Perm.ModerateMembers);
    const parts = [msg, ...(msg.messageSnapshots?.values() || [])]; /* forwarded messages count too */
    const content = parts.map((p) => p.content || '').join('\n'), attachments = parts.flatMap((p) => [...(p.attachments?.values() || [])]);
    const result = guard.analyze({ content, attachments }, { allow: [...a.allow, ...(site ? [site] : [])], block: a.block });
    const signals = [...result.signals];
    if (a.blockInvites && !staff) {
      for (const code of result.invites.slice(0, 3)) {
        const invite = await client.fetchInvite(code).catch(() => null);
        if (invite?.guild?.id !== guildId) { signals.push({ code: 'invite', points: 45, label: 'Invite to another server' }); break; }
      }
    }
    let burst = [];
    if (!staff && !edited) {
      const fingerprint = content.trim().toLowerCase() || attachments.map((x) => `file:${x.size}`).join();
      const spam = tracker.check(msg.author.id, { channelId: msg.channelId, messageId: msg.id, fingerprint, mentions: (msg.mentions?.users?.size || 0) + (msg.mentions?.roles?.size || 0) });
      signals.push(...spam.signals); burst = spam.burst;
    }
    const { score, verdict } = guard.finish(signals);
    if (verdict === 'clean' || (staff && verdict !== 'high')) return;

    const enforce = a.mode === 'enforce' && verdict !== 'low';
    /* Set before any waiting, so a burst produces one card and one case, not ten. */
    const quiet = Date.now() - (alerted.get(msg.author.id) || 0) < 10000;
    if (enforce) alerted.set(msg.author.id, Date.now());
    let deleted = false;
    if (enforce) {
      deleted = await msg.delete().then(() => true, () => false);
      for (const m of burst) { const ch = await channel(m.channelId); await ch?.messages.delete(m.messageId).catch(() => {}); }
    }
    if (quiet && enforce) return;

    const reason = signals.map((x) => x.label).join('; ');
    const base = { userId: msg.author.id, username: msg.author.username, source: 'automod', reason };
    const c = await cases.add({ ...base, type: 'automod', evidence: guard.defang(content || attachments.map((x) => x.name).join(', ')) });
    let t = null;
    if (enforce && verdict === 'high' && !staff && msg.member?.moderatable) {
      const ms = (await cases.recentAutoTimeouts(msg.author.id)) ? DAY : 3600000;
      if (await timeout(msg.member, ms, `AutoMod case #${c.n}`, 'AutoMod').catch(() => false)) t = await cases.add({ ...base, type: 'timeout', durationMs: ms });
    }
    const did = [deleted ? 'message deleted' : enforce ? '**could not delete the message**' : 'reported only', t ? `timed out ${human(t.durationMs)}` : ''].filter(Boolean).join(', ');
    await log({ embeds: [caseCard(c, `**Where:** <#${msg.channelId}>\n**Score:** ${score}/100 (${verdict})\n**Action:** ${did}${staff ? '\n⚠️ **This is a staff account. It may be compromised.**' : ''}`).setColor(verdict === 'high' ? COLOR.bad : COLOR.warn)],
      components: [row(button(`md:fp:${c.n}${t ? `:${t.n}` : ''}`, 'False positive', ButtonStyle.Success), ...(staff ? [] : [button('md:ban:' + c.n, 'Ban', ButtonStyle.Danger)]), button('md:hist:' + msg.author.id, 'History', ButtonStyle.Secondary))] });
    if (deleted) await notify(msg.author, 'A message was removed', `It looked unsafe: ${md(reason)}.\nIf you did not send it, change your Discord password now and turn on two-factor authentication. Think this is wrong? Tell a moderator (case #${c.n}).`);
  }

  /* ---------- Raids and impostors ---------- */
  async function onJoin(member) {
    const now = Date.now();
    joins = [...joins.filter((t) => now - t < 60000), now];
    if (joins.length >= 8 && now - raidAt > 600000) {
      raidAt = now;
      await log({ embeds: [new EmbedBuilder().setColor(COLOR.bad).setTitle('Possible raid').setDescription(`${joins.length} accounts joined within a minute.`).setTimestamp()],
        components: [row(button('md:lock', 'Lock the server', ButtonStyle.Danger), button('md:done', 'Dismiss', ButtonStyle.Secondary))] });
    }
    const name = `${member.user.username} ${member.user.globalName || ''}`;
    if (/discord\W*(staff|support|mod|admin|team)|hypesquad|nitro/i.test(name)) await log({ content: `⚠️ <@${member.id}> joined with a name often used by impostors: **${md(name)}**. Keep an eye on them.` });
  }

  return { onMessage, onButton, onJoin, command, handles: (name) => NAMES.has(name), lockdown };
}

module.exports = Object.assign(makeModeration, { commands, NEEDED });
