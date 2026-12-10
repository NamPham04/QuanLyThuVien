import test from 'node:test';
import assert from 'node:assert/strict';
import { validateImage, validateBook, validateCredentials, validateImportRows } from '../js/validation.js';

test('validateImage accepts JPEG, PNG and WebP under 2MB', () => {
  assert.equal(validateImage({ type: 'image/jpeg', size: 1024 }), null);
  assert.equal(validateImage({ type: 'image/png', size: 1024 }), null);
  assert.equal(validateImage({ type: 'image/webp', size: 1024 }), null);
});

test('validateImage rejects unsupported type and oversized file', () => {
  assert.match(validateImage({ type: 'image/svg+xml', size: 100 }), /Chỉ nhận ảnh/);
  assert.match(validateImage({ type: 'image/png', size: 3 * 1024 * 1024 }), /2MB/);
});

test('validateBook reports required fields and invalid numbers', () => {
  const errors = validateBook({ title: '', author_id: '', category_id: '', year: 3000, quantity: -1, isbn: 'bad' }, { currentYear: 2026 });
  assert.ok(errors.title && errors.author_id && errors.category_id && errors.year && errors.quantity && errors.isbn);
});

test('validateBook accepts a valid book record', () => {
  assert.deepEqual(validateBook({ title: 'Clean Code', author_id: 1, category_id: 2, year: 2008, quantity: 3, isbn: '978-604-123456' }, { currentYear: 2026 }), {});
});

test('validateCredentials checks registration name, email and password', () => {
  const errors = validateCredentials({ name: '', email: 'not-an-email', password: '123' }, 'register');
  assert.ok(errors.name && errors.email && errors.password);
  assert.deepEqual(validateCredentials({ email: 'reader@example.com', password: 'secret1' }), {});
});

test('validateImportRows reports missing fields and duplicate ISBN', () => {
  const errors = validateImportRows([
    { title: 'Book A', author: 'Author', category: 'Novel', isbn: '978-1' },
    { title: '', author: '', category: '', isbn: '978-1' },
  ]);
  assert.ok(errors.some((x) => x.includes('Dòng 3: thiếu tên sách')));
  assert.ok(errors.some((x) => x.includes('ISBN bị trùng')));
});
