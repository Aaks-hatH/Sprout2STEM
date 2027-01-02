'use strict';
/* Scam, phishing and spam detection. No Discord code in here, so every rule can be read and tested on its own.
   Each rule adds points and a plain-English reason, so a moderator can always see why something was flagged. */
const { domainToUnicode } = require('url');

const OFFICIAL = new Set(['discord.com', 'discord.gg', 'discord.gift', 'discord.new', 'discord.dev', 'discord.media', 'discordapp.com', 'discordapp.net', 'discordstatus.com', 'discordjs.guide', 'discordjs.dev', 'discord.js.org',
  'steamcommunity.com', 'steampowered.com', 'roblox.com', 'github.com', 'google.com', 'youtube.com', 'youtu.be', 'paypal.com', 'paypal.me', 'microsoft.com', 'epicgames.com', 'instagram.com', 'minecraft.net', 'forms.gle', 'zoom.us', 'nitrotype.com']);
const BRANDS = ['discord', 'discordapp', 'steamcommunity', 'steampowered', 'roblox', 'paypal', 'epicgames', 'microsoft', 'instagram', 'github', 'google', 'youtube'];
const STRICT_TLD = new Set(['discord', 'discordapp', 'steamcommunity', 'roblox', 'paypal']); /* the same name on another ending is suspicious */
const GRABBERS = new Set(['grabify.link', 'iplogger.org', 'iplogger.com', 'iplogger.ru', '2no.co', 'yip.su', 'blasze.com', 'ipgrabber.ru', 'iplis.ru']);
const SHORTENERS = new Set(['bit.ly', 'tinyurl.com', 'goo.gl', 'is.gd', 'cutt.ly', 'rb.gy', 'shorturl.at', 't.ly', 'rebrand.ly']);
const RISKY_TLD = /\.(xyz|top|click|icu|cfd|sbs|zip|mov|tk|ml|ga|cf|gq|rest|quest)$/;
const EXECUTABLE = /\.(exe|scr|bat|cmd|com|msi|vbs|vbe|js|jse|jar|ps1|apk|lnk|hta|iso|img|reg|dll|wsf)$/i;
const DOUBLE_EXT = /\.(png|jpe?g|gif|pdf|docx?|txt|mp4|mp3)\s*\.(exe|scr|bat|cmd|com|msi|vbs|js|jar|ps1|lnk|hta)$/i;
const INVISIBLE = /[\u00AD\u180E\u200B\u200C\u200E\u200F\u202A-\u202E\u2060-\u2064\u2066-\u2069\uFEFF]/g; /* U+200D stays: emoji use it */
/* Letters from other alphabets that look like Latin ones */
const LOOKS = { а: 'a', е: 'e', о: 'o', р: 'p', с: 'c', х: 'x', у: 'y', і: 'i', ѕ: 's', ј: 'j', ԁ: 'd', ӏ: 'l', һ: 'h', ո: 'n', ο: 'o', α: 'a', ν: 'v', ι: 'i', κ: 'k', ɡ: 'g', ı: 'i' };
const unlook = (s) => s.replace(/[^\x00-\x7f]/g, (c) => LOOKS[c] || c);
const skeleton = (s) => unlook(s.normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase()).replace(/rn/g, 'm').replace(/vv/g, 'w').replace(/0/g, 'o').replace(/1/g, 'l').replace(/3/g, 'e').replace(/5/g, 's').replace(/-/g, '');

function distance(a, b) {
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i), before = [];
  for (let i = 1; i <= a.length; i++) {
    const row = [i];
    for (let j = 1; j <= b.length; j++) {
      row[j] = Math.min(prev[j] + 1, row[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) row[j] = Math.min(row[j], before[j - 2] + 1);
    }
    before = prev; prev = row;
  }
  return prev[b.length];
}

/* "www.a.b.example.co.uk" -> "example.co.uk" */
function registrable(host) {
  const p = host.split('.');
  const n = p.length > 2 && p[p.length - 1].length === 2 && /^(co|com|org|net|ac|gov|edu)$/.test(p[p.length - 2]) ? 3 : 2;
  return p.slice(-n).join('.');
}
/* A domain on a list also covers its subdomains */
const onList = (host, list) => [...list].some((d) => host === d || host.endsWith('.' + d));

/** "https://www.Example.com/x", "example.com" -> "example.com". Returns '' if it is not a domain. */
function cleanDomain(s) {
  try {
    const h = new URL(/^https?:\/\//i.test(s) ? s.trim() : 'http://' + String(s).trim()).hostname.replace(/^www\./, '').replace(/\.$/, '');
    return /^[a-z0-9-]+(\.[a-z0-9-]+)+$/.test(h) ? h : '';
  } catch { return ''; }
}

const deobfuscate = (s) => s.replace(/h(xx|\*\*)p(s?):/gi, 'http$2:').replace(/\s?[[({]\s?(\.|dot)\s?[\])}]\s?/gi, '.');
const BARE_TLD = 'com|net|org|gg|gift|new|xyz|ru|top|click|link|info|io|app|site|online|shop|live|fun|icu|cfd|sbs|zip|mov|tk|ml|ga|cf|gq|me|co|us|dev|ly|to|su|rest|quest';
const URL_RE = new RegExp(`https?://[^\\s<>"'\`|]+|(?<![\\p{L}\\p{N}@._-])(?:[\\p{L}\\p{N}-]+\\.)+(?:${BARE_TLD})(?![\\p{L}\\p{N}_-])(?:/[^\\s<>"'\`|]*)?`, 'giu');

function urls(text) {
  const out = [];
  for (const raw of text.match(URL_RE) || []) {
    const s = raw.replace(/[)\].,!?:;*_~]+$/, '');
    try { const u = new URL(/^https?:\/\//i.test(s) ? s : 'http://' + s); out.push({ raw: s, host: u.hostname.replace(/^www\./, '').replace(/\.$/, ''), path: u.pathname, userinfo: !!u.username }); } catch { /* not a URL */ }
  }
  return out;
}

const INVITE_RE = /(?:discord\.gg|discord(?:app)?\.com\/invite|(?<![\w.])dsc\.gg)\/([a-z0-9-]{2,64})/gi;

/* What is wrong with one link. Returns [code, points, reason] rows. */
function checkHost({ host, userinfo }) {
  const found = [], add = (code, points, why) => found.push([code, points, why]);
  const reg = registrable(host), shown = domainToUnicode(host) || host;
  if (userinfo) add('userinfo', 60, 'Link hides its real destination behind an "@"');
  if (GRABBERS.has(reg)) add('grabber', 90, `IP-logging link (${host})`);
  if (/^(\d{1,3}\.){3}\d{1,3}$/.test(host)) add('ip', 45, 'Link goes to a raw IP address');
  if (OFFICIAL.has(reg) || OFFICIAL.has(host)) return found;
  if (SHORTENERS.has(reg)) add('shortener', 20, `Shortened link (${host})`);
  const inside = [...OFFICIAL].find((d) => host.startsWith(d + '.') || host.includes('.' + d + '.'));
  if (inside) add('disguise', 90, `"${inside}" is used as a disguise inside ${host}`);
  const label = (domainToUnicode(reg) || reg).split('.')[0], sk = skeleton(label);
  if (/[a-z]/i.test(label) && /[\u0370-\u03ff\u0400-\u04ff]/.test(label)) add('mixed', 70, `Mixes alphabets to imitate letters (${shown})`);
  for (const brand of BRANDS) {
    const b = skeleton(brand);
    if (sk === b && label !== brand) { add('homoglyph', 80, `${shown} imitates ${brand}`); break; }
    if (label === brand) { if (STRICT_TLD.has(brand)) add('tld', 50, `${shown} is not an official ${brand} domain`); break; }
    const d = distance(sk, b);
    if (b.length >= 6 && d > 0 && d <= (b.length >= 10 ? 2 : 1)) { add('typosquat', 60, `${shown} looks like a misspelling of ${brand}`); break; }
  }
  const words = skeleton(shown);
  if ((/(discord|dlscord|steam|roblox)/.test(words) && /(nitro|gift|free|login|verify|claim|airdrop|promo)/.test(words)) || (/nitro/.test(words) && /(gift|free|claim|airdrop|promo)/.test(words))) add('bait-domain', 60, `Bait words in the domain (${shown})`);
  if (RISKY_TLD.test(host)) add('tld-risk', 15, 'Domain ending often used by scams');
  return found;
}

const BAIT = [
  ['nitro', 35, 'Free Nitro / gift bait', /\b(free|claim( your)?)\s+(discord\s+)?(nitro|robux|v-?bucks)\b|\b(nitro|steam)\s+(gift|giveaway)\b/],
  ['giveaway', 55, '"Giving away my MacBook/PS5" style scam', /\bgiving (away|out)\b[^.!?]{0,60}\b(macbook|laptop|ps5|playstation|iphone|ipad|camera|gpu)\b/],
  ['money', 50, 'Get-rich or crypto bait', /\b(guaranteed|easy|daily) (profits?|income|returns)\b|\b(crypto|bitcoin|forex|usdt|nft)\b[^]{0,60}\b(profit|giveaway|airdrop|invest\w*)\b|\bearn(ing)? \$?\d+[\d,]*k?\b[^]{0,40}\b(hours?|day|week)/],
  ['firstx', 55, '"I will help the first N people" scam', /\b(i will|i'll|i’ll|let me) (teach|help|show)\b[^]{0,40}\bfirst \d+\b/],
  ['account', 50, 'Account-theft wording', /\baccidentally reported (you|your)\b|\bscan (this |the )?qr\b|\bverify your (discord )?account (here|now|or)\b/],
  ['dm', 15, 'Asks people to move to DMs', /\b(dm|message|text) me\b[^.!?]{0,30}\b(if|for|now)\b|\bif (you('re| are) )?interested\b[^]{0,30}\b(dm|whatsapp|telegram)\b/],
];

const verdict = (score) => (score >= 80 ? 'high' : score >= 45 ? 'medium' : score >= 25 ? 'low' : 'clean');
const finish = (signals) => { const score = Math.min(100, signals.reduce((n, s) => n + s.points, 0)); return { score, verdict: verdict(score), signals }; };

function analyze({ content = '', attachments = [] }, { allow = [], block = [] } = {}) {
  const signals = [], seen = new Set();
  const add = (code, points, label) => { if (!seen.has(code)) { seen.add(code); signals.push({ code, points, label }); } };
  const hidden = (content.match(INVISIBLE) || []).length;
  const text = deobfuscate(content.normalize('NFKC').replace(INVISIBLE, ''));
  const lower = unlook(text.toLowerCase());
  const links = urls(text), domains = [...new Set(links.map((l) => l.host))];
  const risky = links.filter((l) => !onList(l.host, allow));

  for (const l of links) if (onList(l.host, block)) add('blocked', 100, `Blocked domain (${l.host})`);
  for (const l of risky) for (const [code, points, why] of checkHost(l)) add(code, points, why);
  /* [discord.com/gift](https://evil.example) */
  for (const [, shown, target] of text.matchAll(/\[([^\]]+)\]\(\s*<?(https?:\/\/[^\s)>]+)/gi)) {
    const a = urls(shown)[0], b = urls(target)[0];
    if (a && b && registrable(a.host) !== registrable(b.host) && !onList(b.host, allow)) add('masked', 80, `Link text says ${a.host} but goes to ${b.host}`);
  }
  for (const [code, points, label, re] of BAIT) if (re.test(lower)) add(code, points, label);
  if (risky.some((l) => !OFFICIAL.has(registrable(l.host)))) {
    if (/@(everyone|here)\b/.test(lower)) add('everyone', 35, '@everyone with a link');
    if (/\b(claim|hurry|limited time|expires?|first \d+|free)\b/.test(lower)) add('urgency', 20, 'Urgent or "free" wording with a link');
  }
  if (hidden >= 3) add('hidden', 25, 'Hidden characters used to dodge filters');
  for (const a of attachments) {
    const name = String(a.name || '').replace(INVISIBLE, '');
    if (DOUBLE_EXT.test(name)) add('double-ext', 90, 'File disguised with a double extension');
    else if (EXECUTABLE.test(name)) add('executable', 80, 'Program or script attachment');
  }
  const invites = [...new Set([...text.matchAll(INVITE_RE)].map((m) => m[1]))];
  return { ...finish(signals), domains, invites };
}

/* Behaviour over time. Kept in memory on purpose: it only matters for a few seconds, and message text is never stored. */
function makeSpamTracker({ now = Date.now } = {}) {
  const users = new Map();
  function check(userId, { channelId, messageId, fingerprint = '', mentions = 0 }) {
    const t = now(), list = (users.get(userId) || []).filter((m) => t - m.t < 60000);
    list.push({ t, channelId, messageId, fingerprint });
    users.set(userId, list.slice(-30));
    if (users.size > 2000) for (const [id, l] of users) if (t - l[l.length - 1].t > 60000) users.delete(id);

    const signals = [], burst = new Set();
    const add = (code, points, label, msgs = []) => { signals.push({ code, points, label }); msgs.forEach((m) => burst.add(m)); };
    const fast = list.filter((m) => t - m.t < 8000);
    if (fast.length >= 7) add('flood', 50, `${fast.length} messages in 8 seconds`, fast);
    if (fingerprint.length >= 8) {
      const same = list.filter((m) => m.fingerprint === fingerprint), channels = new Set(same.map((m) => m.channelId)).size;
      if (channels >= 3) add('crosspost', 85, `Same message in ${channels} channels (typical of a hacked account)`, same);
      else if (same.length >= 3) add('repeat', 50, `Same message ${same.length} times`, same);
    }
    if (mentions >= 12) add('mentions', 85, `${mentions} people or roles pinged at once`);
    else if (mentions >= 6) add('mentions', 50, `${mentions} people or roles pinged at once`);
    return { signals, burst: [...burst].filter((m) => m.messageId !== messageId) };
  }
  return { check, reset: (id) => users.delete(id) };
}

/* Makes a link unclickable before it is shown to moderators */
const defang = (s) => String(s).replace(/http/gi, 'hxxp').replace(/(?<=[\p{L}\p{N}])\.(?=\p{L}{2})/gu, '[.]');

module.exports = { analyze, makeSpamTracker, cleanDomain, defang, finish };
