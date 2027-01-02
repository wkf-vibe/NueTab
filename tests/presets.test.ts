import test from 'node:test';
import assert from 'node:assert/strict';
import { THEME_PRESETS } from '../src/presets';
import { normalizeData } from '../src/storage';

test('THEME_PRESETS have unique IDs and valid settings', () => {
  assert.ok(THEME_PRESETS.length >= 3);
  const ids = new Set<string>();
  for (const preset of THEME_PRESETS) {
    assert.ok(preset.id && !ids.has(preset.id), `duplicate preset id: ${preset.id}`);
    ids.add(preset.id);
    assert.ok(preset.name.trim().length > 0);
    const normalized = normalizeData({ settings: preset.settings, shortcuts: [] });
    assert.ok(normalized);
    if (preset.settings.searchStyle) {
      assert.equal(normalized.settings.searchStyle, preset.settings.searchStyle);
    }
    if (preset.settings.accentColor) {
      assert.equal(normalized.settings.accentColor, preset.settings.accentColor);
    }
  }
});
