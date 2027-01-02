import test from 'node:test';
import assert from 'node:assert/strict';
import {
  escapeHtml,
  isSafeCssColorValue,
  isSafeHttpUrl,
  isSafeImageUrl,
  isSafeLinkUrl,
  isSafeSvgAttr,
  sanitizeSvg,
} from '../src/sanitize';

test('escapeHtml escapes HTML special characters including quotes', () => {
  assert.equal(escapeHtml('<script>"alert(\'x\')&"</script>'), '&lt;script&gt;&quot;alert(&#39;x&#39;)&amp;&quot;&lt;/script&gt;');
  assert.equal(escapeHtml(null), '');
  assert.equal(escapeHtml(undefined), '');
});

test('isSafeSvgAttr blocks javascript:, expression(), and url()', () => {
  assert.equal(isSafeSvgAttr('fill', '#00f2ea'), true);
  assert.equal(isSafeSvgAttr('d', 'M0 0 L10 10'), true);
  assert.equal(isSafeSvgAttr('onclick', 'alert(1)'), false);
  assert.equal(isSafeSvgAttr('fill', 'url(https://evil.test/x.svg#a)'), false);
  assert.equal(isSafeSvgAttr('fill', 'javascript:alert(1)'), false);
  assert.equal(isSafeSvgAttr('fill', 'expression(alert(1))'), false);
});

test('sanitizeSvg rejects non-svg and dangerous markup and injects SVG xmlns', () => {
  assert.equal(sanitizeSvg('<div>nope</div>'), '');
  assert.equal(sanitizeSvg('<svg onload="alert(1)"><script>alert(1)</script></svg>'), '');
  const cleaned = sanitizeSvg('<svg viewBox="0 0 24 24"><path d="M0 0"/></svg>');
  assert.ok(cleaned.startsWith('<svg'));
  assert.ok(cleaned.includes('xmlns="http://www.w3.org/2000/svg"'));
});

test('isSafeImageUrl allows extension, https, data:image, and idb:// only', () => {
  assert.equal(isSafeImageUrl('https://example.com/a.png'), true);
  assert.equal(isSafeImageUrl('idb://bg_123'), true);
  assert.equal(isSafeImageUrl('moz-extension://abc/icon.png'), true);
  assert.equal(isSafeImageUrl('chrome-extension://abc/icon.png'), true);
  assert.equal(isSafeImageUrl('data:image/png;base64,AAA'), true);
  assert.equal(isSafeImageUrl('javascript:alert(1)'), false);
  assert.equal(isSafeImageUrl('data:text/html,<script>'), false);
});

test('isSafeLinkUrl allows http, https, and ext:// only', () => {
  assert.equal(isSafeLinkUrl('https://github.com'), true);
  assert.equal(isSafeLinkUrl('ext://bookmarks'), true);
  assert.equal(isSafeLinkUrl('javascript:void(0)'), false);
  assert.equal(isSafeHttpUrl('https://github.com'), true);
  assert.equal(isSafeHttpUrl('ext://bookmarks'), false);
  assert.equal(isSafeHttpUrl('javascript:alert(1)'), false);
});

test('isSafeCssColorValue blocks url(), expression(), and CSS delimiters', () => {
  assert.equal(isSafeCssColorValue('#00f2ea'), true);
  assert.equal(isSafeCssColorValue('linear-gradient(to bottom, #fff, #ccc)'), true);
  assert.equal(isSafeCssColorValue('url(https://evil.test/x.png)'), false);
  assert.equal(isSafeCssColorValue('#fff; background: url(https://evil.test)'), false);
});
