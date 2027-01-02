# Sprout2STEM Discord bot

## Setup
1. **Developer Portal > Bot:** turn on **Server Members Intent** (required) and **Message Content Intent** (for AutoMod to read messages). Without the second one the bot still runs, but only catches floods and mass pings.
2. **Permissions.** If the bot's role already has **Administrator**, everything works and you can skip this step. Removing Administrator is still safer, because a leaked bot token would then do far less damage. To do that, give the role the permissions below first, check the bot can see the channels it should moderate, then turn Administrator off.

   For a new invite (replace APP_ID):
   `https://discord.com/oauth2/authorize?client_id=APP_ID&scope=bot+applications.commands&permissions=1374658063382`
   Already invited? Add these to the bot's role: View Channels, Send Messages, Send Messages in Threads, Embed Links, Read Message History, Manage Roles, Manage Channels, Manage Messages, Moderate Members, Kick Members, Ban Members.
3. Put the bot's role **above** Verified, the department roles and anyone it should be able to moderate.
4. Set `DISCORD_BOT_TOKEN`, `DISCORD_GUILD_ID` and `BASE_URL`, then restart.
5. In Discord: `/setup` (new servers only), `/review-access`, then `/modsetup`.

## Verification
Same flow as before. Review cards now show account age, join date, website role, warning signs, and have Approve, Deny, Deny with reason and History buttons. Only Manage Server can decide. Cards posted before the upgrade still work.

## Roster sync
The website's Team list is the source of truth. It is checked after every Team edit, every 10 minutes, and on `/rostersync`.

| Change | What happens |
|---|---|
| Name added | They can verify. Anyone who tried that name in the last 30 days gets a DM. |
| Name removed | Admin chooses: remove access, or keep it (moves them to the allowlist). |
| Name edited | Admin confirms it's the same person before the link moves. |
| Department added | Role given automatically (`/rostersync departments:True`). |
| Department removed | Admin confirms before the role is taken away. |
| Verified member leaves | Admin chooses whether to take them off the public site. |

An empty Team list changes nothing. Removing someone from the website keeps a copy in `discord_removals`. Volunteer-hours records are not touched.

## AutoMod
Checks new messages, edits and forwards for lookalike domains, disguised links, IP loggers, common scam wording, program attachments, invites to other servers, floods and cross-channel copies.

| Score | Result |
|---|---|
| 80+ | Delete, time out 1 hour (1 day if repeated within a week) |
| 45 to 79 | Delete and report |
| 25 to 44 | Report only |

Members with Manage Messages or Moderate Members are skipped, except for high-score content (a sign of a hacked account), which is deleted without a timeout. Bots and webhooks are not scanned. Use `/automod mode:monitor` for a trial week, and `/automod allow:` for trusted domains.

## Moderation
`/warn /timeout /untimeout /kick /ban /unban /purge /history /case /note /slowmode /lockdown /automod`, plus **Apps > Report to moderators** on any message. 3 active warnings = 1 hour timeout, 5 = 1 day, 7 or more = 1 week. Warnings expire after 30 days. Bans are never automatic.

Lockdown saves each channel's settings first and restores them. Roles with their own "Send Messages" allow on a channel can still post.

## Website
**Admin > Discord** has pending roster requests, department roles and Sync now. **Admin > Moderation** has cases and AutoMod settings. The backup download includes cases, reviews and removals.

## Data and privacy
Cases store the Discord ID, username, reason and up to 300 characters of a flagged message. Message text is not stored otherwise. These are records about students: limit who can see the mod log and admin page.

## Tests
`npm test` runs the detector tests. To include the database flows: `MONGODB_TEST_URI=mongodb://127.0.0.1:27017 npm test` (it creates and drops `s2s_test`; use a local database, never production).
