import test from 'node:test';
import assert from 'node:assert/strict';
import { esc, formHtml, pager, table } from '../js/ui.js';

test('esc encodes HTML special characters', () => {
  assert.equal(esc(`<script title="x">'&</script>`), '&lt;script title=&quot;x&quot;&gt;&#39;&amp;&lt;/script&gt;');
});

test('formHtml renders required fields and safely escapes values', () => {
  const html = formHtml([{ name: 'title', label: 'Tên sách', required: true }], { title: '<b>test</b>' });
  assert.match(html, /required/);
  assert.match(html, /&lt;b&gt;test&lt;\/b&gt;/);
  assert.doesNotMatch(html, /<b>test<\/b>/);
});

test('pager renders previous and next controls with correct disabled state', () => {
  const html = pager(1, 21, 10);
  assert.match(html, /Trang 1\/3/);
  assert.match(html, /data-page="0" disabled/);
  assert.match(html, /data-page="2"/);
});

test('table renders empty state when there are no rows', () => {
  assert.match(table([], [], 'Không có dữ liệu'), /Không có dữ liệu/);
});
