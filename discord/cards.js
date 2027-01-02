'use strict';
/* Every embed staff see, in one place. */
const { EmbedBuilder, ActionRowBuilder, ButtonBuilder, ButtonStyle, ModalBuilder, LabelBuilder, TextInputBuilder, TextInputStyle } = require('discord.js');
const { nameKey } = require('./roster');

const COLOR = { gold: 0xe5b83f, ok: 0x57b894, warn: 0xffa94d, bad: 0xe5484d, mute: 0x6b6b70 };
const md = (s) => String(s ?? '').replace(/[\\*_~`|>\[\]#@<:]/g, '\\$&').slice(0, 1000);
const cut = (s, n = 1024) => (s.length > n ? s.slice(0, n - 3) + '...' : s);
const button = (id, label, style = ButtonStyle.Primary) => new ButtonBuilder().setCustomId(id).setLabel(label).setStyle(style);
const row = (...items) => new ActionRowBuilder().addComponents(...items);
const NO_PINGS = { allowedMentions: { parse: [] } };
const stamp = (d, style = 'R') => `<t:${Math.floor(new Date(d) / 1000)}:${style}>`;
const DAY = 86400000;

/* Warning signs for a reviewer. None of them blocks anyone; a person still decides. */
function riskFlags({ user, member, name, past, rivals, warnings }) {
  const flags = [], age = Date.now() - (user.createdTimestamp || 0);
  if (user.createdTimestamp && age < 7 * DAY) flags.push([2, 'Account is less than a week old']);
  else if (user.createdTimestamp && age < 30 * DAY) flags.push([1, 'Account is less than a month old']);
  if (rivals.length) flags.push([2, `Someone else is claiming this name: ${rivals.map((u) => '@' + md(u)).join(', ')}`]);
  const denied = past.filter((p) => p.decision === 'denied').length;
  if (denied) flags.push([2, `Denied ${denied} time(s) before`]);
  if (warnings) flags.push([1, `${warnings} active warning(s)`]);
  const handle = nameKey(user.username).replace(/ /g, '');
  if (!nameKey(name).split(' ').some((p) => p.length >= 3 && handle.includes(p))) flags.push([0, "Username doesn't resemble the name"]);
  if (member && !member.avatar && !user.avatar) flags.push([0, 'No profile picture']);
  return flags;
}

function verification({ rid, user, member, person, name, past = [], rivals = [], warnings = 0 }) {
  const flags = riskFlags({ user, member, name, past, rivals, warnings });
  const level = flags.reduce((n, [w]) => n + w, 0);
  const [color, label] = level >= 3 ? [COLOR.bad, 'High: check carefully'] : level >= 1 ? [COLOR.warn, 'Some caution'] : [COLOR.ok, 'Nothing unusual'];
  const listing = person ? [person.isPresident ? 'Chapter President' : '', person.roles.join(', '), person.departments.join(', ')].filter(Boolean).join(' · ') || 'Chapter member' : 'Listed';
  const embed = new EmbedBuilder().setColor(color).setTitle('Verification request')
    .setDescription(`<@${user.id}> (@${md(user.username)}) says they are **${md(name)}**.\nApprove only if you **know** this is their account.`)
    .addFields(
      { name: 'On the website as', value: cut(md(listing)), inline: false },
      { name: 'Account created', value: user.createdTimestamp ? stamp(user.createdTimestamp) : 'Unknown', inline: true },
      { name: 'Joined server', value: member?.joinedTimestamp ? stamp(member.joinedTimestamp) : 'Unknown', inline: true },
      { name: 'Risk', value: label, inline: true },
      ...(flags.length ? [{ name: 'Signals', value: cut(flags.map(([w, t]) => `${w >= 2 ? '🔴' : w ? '🟠' : '⚪'} ${t}`).join('\n')) }] : []),
    )
    .setFooter({ text: `User ID ${user.id}` }).setTimestamp();
  const url = user.displayAvatarURL?.({ size: 128 });
  if (url) embed.setThumbnail(url);
  return { embeds: [embed], components: [row(button('vf:ok:' + rid, 'Approve', ButtonStyle.Success), button('vf:no:' + rid, 'Deny', ButtonStyle.Danger),
    button('vf:why:' + rid, 'Deny with reason', ButtonStyle.Secondary), button('vf:hist:' + user.id, 'History', ButtonStyle.Secondary))], ...NO_PINGS };
}

/* The same card after a decision: recoloured, buttons gone, and who did it. */
function decided(card, { color, note }) {
  const data = card?.embeds?.[0];
  const embed = (data ? EmbedBuilder.from(data) : new EmbedBuilder().setTitle('Verification request')).setColor(color);
  embed.addFields({ name: 'Decision', value: cut(note) });
  return { content: '', embeds: [embed], components: [], ...NO_PINGS };
}

const reasonModal = (rid) => new ModalBuilder().setCustomId('vf:whym:' + rid).setTitle('Deny verification').addLabelComponents(
  new LabelBuilder().setLabel('Reason (the person will see this)').setTextInputComponent(new TextInputBuilder().setCustomId('reason').setStyle(TextInputStyle.Paragraph).setMaxLength(300).setRequired(true)));

const dm = (color, title, body) => ({ embeds: [new EmbedBuilder().setColor(color).setTitle(title).setDescription(cut(body, 4000))], ...NO_PINGS });

/* A roster change waiting for an admin */
const REQUEST = {
  member: { title: 'Removed from the website', text: (r, who) => `**${md(r.name)}** is no longer on the Team list, but ${who} still has access.`, yes: 'Remove access', no: 'Keep access', done: ['Access removed', 'Access kept (added to the allowlist)'] },
  rename: { title: 'Name changed on the website', text: (r, who) => `**${md(r.name)}** is now listed as **${md(r.newName)}**. Is ${who} still that person?`, yes: 'Same person', no: 'No: remove access', done: ['Link moved to the new name', 'Access removed'] },
  dept: { title: 'Department changed on the website', text: (r, who) => `${who} (**${md(r.name)}**) still has **${md(r.depts.join(', '))}**, which the site no longer lists.`, yes: 'Remove role', no: 'Keep role', done: ['Department role removed', 'Department role kept'] },
  left: { title: 'Verified member left the server', text: (r, who) => `**${md(r.name)}** (${who}) left. Remove them from the **public website** too?`, yes: 'Remove from website', no: 'Keep on website', done: ['Removed from the website', 'Kept on the website'] },
};
function removal(r) {
  const t = REQUEST[r.kind], id = String(r._id);
  return { embeds: [new EmbedBuilder().setColor(COLOR.warn).setTitle(t.title).setDescription(t.text(r, `<@${r.userId}>`)).setFooter({ text: 'Nothing changes until an admin answers' }).setTimestamp(r.createdAt)],
    components: [row(button('rs:y:' + id, t.yes, ButtonStyle.Danger), button('rs:n:' + id, t.no, ButtonStyle.Secondary))], ...NO_PINGS };
}

module.exports = { COLOR, REQUEST, NO_PINGS, md, cut, button, row, stamp, dm, verification, decided, reasonModal, removal, riskFlags };
