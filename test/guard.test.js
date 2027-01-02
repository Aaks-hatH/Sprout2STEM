'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { analyze, makeSpamTracker, cleanDomain } = require('../discord/guard');
const level = (content, attachments, lists) => analyze({ content, attachments }, lists).verdict;

test('catches common scams', () => {
  for (const s of [
    'free nitro https://dlscord-gift.com/claim', '@everyone free nitro for all https://discocrd.xyz/x', '[discord.com/gift](https://evil.example/gift)',
    'https://discord.com.login-check.ru/verify', 'hxxps://grabify[.]link/abc', 'https://stearncommunity.com/gift/free claim it', 'https://dіscord.com/nitro',
    'https://discord.com@evil.xyz/free claim now',
  ]) assert.ok(['high', 'medium'].includes(level(s)), `${s} -> ${level(s)}`);
  assert.equal(level('', [{ name: 'homework.png.exe' }]), 'high');
});

test('leaves normal messages alone', () => {
  for (const s of [
    'check https://github.com/discordjs/discord.js', 'docs: https://discordjs.guide and https://discord.js.org', 'run main.py then e.g. test it', 'is nitro worth it?',
    'https://www.youtube.com/watch?v=abc', 'join us https://discord.gg/abc123', 'the crypto unit in math was fun', 'https://docs.google.com/document/d/1', 'meet at 3.30 @everyone',
    'race me on https://www.nitrotype.com/race', 'I got a steam gift card for my birthday', '@everyone sign up https://forms.gle/abc free pizza',
  ]) assert.ok(['clean', 'low'].includes(level(s)), `${s} -> ${level(s)} ${JSON.stringify(analyze({ content: s }).signals)}`);
});

test('domain lists', () => {
  assert.equal(level('https://dlscord.com/x', [], { allow: ['dlscord.com'] }), 'clean');
  assert.equal(level('https://a.bad.example/x', [], { block: ['bad.example'] }), 'high');
  assert.equal(cleanDomain('https://www.Example.com/path'), 'example.com');
  assert.equal(cleanDomain('not a domain'), '');
});

test('spam tracker', () => {
  let t = 0;
  const s = makeSpamTracker({ now: () => t });
  const send = (channelId, fingerprint) => s.check('u', { channelId, messageId: String(++t), fingerprint }).signals.map((x) => x.code);
  assert.deepEqual(send('a', 'check this out please'), []);
  send('b', 'check this out please');
  assert.deepEqual(send('c', 'check this out please'), ['crosspost']);
  t += 100000;
  for (let i = 0; i < 6; i++) assert.deepEqual(send('a', 'lol'), []);
  assert.deepEqual(send('a', 'lol'), ['flood']);
});
