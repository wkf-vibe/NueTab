import test from 'node:test';
import assert from 'node:assert/strict';
import { resolveSearchInput } from '../src/search';
import { DEFAULT_DATA } from '../src/storage';

const engines = DEFAULT_DATA.engines;

test('resolveSearchInput opens full http/https URLs directly', () => {
  const res = resolveSearchInput('https://addons.mozilla.org/zh-CN/firefox/', engines, 'baidu');
  assert.deepEqual(res, { type: 'url', targetUrl: 'https://addons.mozilla.org/zh-CN/firefox/' });
});

test('resolveSearchInput resolves bare domains and localhost directly', () => {
  assert.deepEqual(resolveSearchInput('github.com/wkf-vibe/NueTab', engines, 'baidu'), {
    type: 'url',
    targetUrl: 'https://github.com/wkf-vibe/NueTab',
  });
  assert.deepEqual(resolveSearchInput('localhost:3000/test', engines, 'baidu'), {
    type: 'url',
    targetUrl: 'http://localhost:3000/test',
  });
});

test('resolveSearchInput switches engine temporarily via prefix', () => {
  const g = resolveSearchInput('g firefox mv3', engines, 'baidu');
  assert.ok(g && g.type === 'search');
  assert.equal(g.engine.id, 'google');
  assert.equal(g.query, 'firefox mv3');

  const b = resolveSearchInput('b weather', engines, 'google');
  assert.ok(b && b.type === 'search');
  assert.equal(b.engine.id, 'bing');
  assert.equal(b.query, 'weather');

  const bd = resolveSearchInput('bd 北京天气', engines, 'google');
  assert.ok(bd && bd.type === 'search');
  assert.equal(bd.engine.id, 'baidu');
  assert.equal(bd.query, '北京天气');
});

test('resolveSearchInput falls back to current search engine for normal queries', () => {
  const res = resolveSearchInput('hello world', engines, 'bing');
  assert.ok(res && res.type === 'search');
  assert.equal(res.engine.id, 'bing');
  assert.equal(res.query, 'hello world');
});

test('resolveSearchInput treats javascript: scheme as plain search text, not direct URL', () => {
  const res = resolveSearchInput('javascript:alert(1)', engines, 'google');
  assert.ok(res && res.type === 'search');
  assert.equal(res.engine.id, 'google');
});
