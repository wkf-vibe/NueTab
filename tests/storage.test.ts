import test from 'node:test';
import assert from 'node:assert/strict';
import { addShortcutToData, cloneDefaultData, normalizeData, validateImportedJson } from '../src/storage';

test('normalizeData sanitizes invalid settings types safely', () => {
  const res = normalizeData({
    settings: {
      gridCols: 'not-a-number',
      bgValue: 12345,
      bgType: 'invalid-type',
      layoutOrder: 'broken',
      weather: null,
      showWeather: 'yes',
    },
    shortcuts: [],
  });

  assert.ok(res);
  assert.equal(res.settings.gridCols, 6);
  assert.equal(res.settings.bgValue, '');
  assert.equal(res.settings.bgType, 'bing');
  assert.deepEqual(res.settings.layoutOrder, ['widget-header', 'widget-search', 'widget-grid']);
  assert.equal(res.settings.weather.city, 'Beijing');
  assert.equal(res.settings.showWeather, true);
});

test('normalizeData deduplicates and completes partial layoutOrder', () => {
  const res = normalizeData({
    settings: {
      layoutOrder: ['widget-grid', 'widget-grid', 'unknown-widget'],
    },
    shortcuts: [],
  });
  assert.ok(res);
  assert.deepEqual(res.settings.layoutOrder, ['widget-grid', 'widget-header', 'widget-search']);
});

test('validateImportedJson rejects empty objects and malformed structures', () => {
  assert.equal(validateImportedJson({}), null);
  assert.equal(validateImportedJson({ shortcuts: [] }), null);
  assert.equal(validateImportedJson({ settings: {} }), null);
  assert.equal(validateImportedJson([]), null);

  const valid = validateImportedJson({
    settings: { gridCols: 8 },
    shortcuts: [{ name: 'GitHub', url: 'https://github.com', loc: 'main' }],
  });
  assert.ok(valid);
  assert.equal(valid.settings.gridCols, 8);
  assert.equal(valid.shortcuts.length, 1);
});

test('addShortcutToData maps missing category to existing category and deduplicates by URL', () => {
  const data = cloneDefaultData();
  data.categories = [{ id: 'c_custom', name: '自定义', icon: '<svg viewBox="0 0 24 24"></svg>' }];

  const first = addShortcutToData(data, {
    name: 'Mozilla',
    url: 'https://www.mozilla.org',
    cat: 'c_sys',
    loc: 'extended',
  });
  assert.ok(first);
  assert.equal(first.duplicate, false);
  assert.equal(first.item.cat, 'c_custom');

  const second = addShortcutToData(data, {
    name: 'Mozilla Dup',
    url: 'https://www.mozilla.org',
    cat: 'c_sys',
    loc: 'main',
  });
  assert.ok(second);
  assert.equal(second.duplicate, true);
});

test('normalizeData strips unsafe URLs and CSS injection in color settings', () => {
  const res = normalizeData({
    settings: {
      bgType: 'color',
      bgValue: 'url(https://evil.test/leak.png)',
      timeColor: '#fff; background: url(https://evil.test)',
    },
    engines: [
      { id: 'bad', name: 'Bad', url: 'javascript:alert(1)', icon: '' },
      { id: 'ok', name: 'Duck', url: 'https://duckduckgo.com/?q=%s', icon: '' },
    ],
    shortcuts: [
      { name: 'XSS', url: 'javascript:alert(1)', loc: 'main' },
      { name: 'Good', url: 'https://mozilla.org', loc: 'main' },
    ],
  });
  assert.ok(res);
  assert.equal(res.settings.bgValue, '');
  assert.equal(res.settings.timeColor, 'linear-gradient(to bottom, #fff, #ccc)');
  assert.equal(res.engines.length, 1);
  assert.equal(res.engines[0].id, 'ok');
  assert.equal(res.shortcuts.length, 1);
  assert.equal(res.shortcuts[0].url, 'https://mozilla.org');
});
