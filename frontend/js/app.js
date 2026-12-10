import { http, CONFIG, validateImage, uploadCover, assetUrl } from './api.js';
import { store } from './store.js';
import { esc, $, toast, run, modal, confirmBox, table, formHtml, readForm, pager } from './ui.js';
import { validateBook, validateCredentials, validateImportRows } from './validation.js';

const ROLE = { admin: 'Quản trị viên', librarian: 'Thủ thư', reader: 'Độc giả' };
const canEdit = () => store.can('admin', 'librarian');
const view = () => $('#view');
const NAV = [['/books', 'Sách'], ['/authors', 'Tác giả', 1], ['/categories', 'Thể loại', 1], ['/publishers', 'Nhà xuất bản', 1], ['/requests', 'Duyệt yêu cầu mượn', 1], ['/my-requests', 'Yêu cầu của tôi', 2], ['/profile', 'Hồ sơ']];
const ENT = { authors: ['Tác giả', 'country', 'Quốc gia'], categories: ['Thể loại', 'description', 'Mô tả'], publishers: ['Nhà xuất bản', 'address', 'Địa chỉ'] };

/* ---------- Layout ---------- */
function shell(path) {
  $('#app').innerHTML = `<div class="shell"><aside id="side"><h1>Thư viện</h1><nav>${NAV.filter((n) => (n[2] === 2 ? !canEdit() : !n[2] || canEdit())).map((n) => `<a href="#${n[0]}" ${path.startsWith(n[0]) ? 'aria-current="page"' : ''}>${n[1]}</a>`).join('')}</nav></aside>
  <div class="main"><header class="top"><button class="menu" aria-label="Mở menu">☰</button><span>${esc(store.state.user.name)} <small>${ROLE[store.state.user.role]}</small></span><button class="btn" id="out">Đăng xuất</button></header><main id="view"></main></div></div>`;
  $('.menu').onclick = () => $('#side').classList.toggle('open');
  $('#out').onclick = () => { store.clear(); location.hash = '#/login'; };
}

/* ---------- Đăng nhập / đăng ký ---------- */
function authPage(mode) {
  const reg = mode === 'register';
  const fields = [...(reg ? [{ name: 'name', label: 'Họ tên', required: 1 }] : []),
    { name: 'email', label: 'Email', type: 'email', required: 1 },
    { name: 'password', label: 'Mật khẩu', type: 'password', required: 1, attrs: 'minlength="6"' }];
  $('#app').innerHTML = `<main class="auth"><form id="af" class="card"><h1>${reg ? 'Tạo tài khoản' : 'Đăng nhập'}</h1>${formHtml(fields)}<p class="err" id="ae" role="alert"></p>
  <button class="btn pri">${reg ? 'Đăng ký' : 'Đăng nhập'}</button>
  <p>${reg ? 'Đã có tài khoản? <a href="#/login">Đăng nhập</a>' : 'Chưa có tài khoản? <a href="#/register">Đăng ký</a>'}</p>
  ${CONFIG.USE_MOCK && !reg ? '<p class="hint">Dùng thử: admin@lib.vn / admin123 (thủ thư: thuthu@lib.vn / 123456, độc giả: docgia@lib.vn / 123456)</p>' : ''}</form></main>`;
  $('#af').onsubmit = async (e) => {
    e.preventDefault();
    $('#ae').textContent = '';
    try {
      const credentials = readForm(e.target);
      const errors = validateCredentials(credentials, reg ? 'register' : 'login');
      if (Object.keys(errors).length) { $('#ae').textContent = Object.values(errors).join(' · '); return; }
      const r = await http.post(reg ? '/auth/register' : '/auth/login', credentials);
      store.setAuth(r.accessToken, r.user, r.refreshToken);
      location.hash = '#/books';
    } catch (x) { $('#ae').textContent = x.userMessage; }
  };
}

/* ---------- Sách ---------- */
const bs = { search: '', category_id: '', sort: 'title', page: 1 };
let lookups = null;
const getLookups = async () => lookups ||= Object.fromEntries(await Promise.all(['authors', 'categories', 'publishers'].map(async (k) => [k, (await http.get('/' + k, { params: { limit: 1000 } })).data])));

const cover = (b, size) => b.cover
  ? `<img class="cv ${size}" src="${esc(assetUrl(b.cover))}" alt="Bìa sách ${esc(b.title)}">`
  : `<div class="cv ${size} ph" aria-hidden="true">${esc((b.title || '?')[0])}</div>`;

async function books() {
  const L = await run(getLookups); if (!L) return;
  const sorts = [['title', 'Tên A–Z'], ['-title', 'Tên Z–A'], ['-year', 'Mới nhất'], ['year', 'Cũ nhất'], ['-quantity', 'Tồn kho nhiều']];
  view().innerHTML = `<div class="head"><h2>Danh sách sách</h2>${canEdit() ? '<div><button class="btn" id="imp">Nhập từ Excel</button> <button class="btn pri" id="add">Thêm sách</button></div>' : ''}</div>
  <div class="filters"><input id="q" type="search" aria-label="Tìm sách" placeholder="Tìm theo tên, ISBN, tác giả" value="${esc(bs.search)}">
  <select id="cat" aria-label="Lọc thể loại"><option value="">Mọi thể loại</option>${L.categories.map((c) => `<option value="${c.id}" ${c.id == bs.category_id ? 'selected' : ''}>${esc(c.name)}</option>`).join('')}</select>
  <select id="sort" aria-label="Sắp xếp">${sorts.map(([v, l]) => `<option value="${v}" ${v == bs.sort ? 'selected' : ''}>${l}</option>`).join('')}</select></div><div id="list"></div>`;
  let t;
  $('#q').oninput = (e) => { clearTimeout(t); t = setTimeout(() => { bs.search = e.target.value; bs.page = 1; loadBooks(); }, 300); };
  $('#cat').onchange = (e) => { bs.category_id = e.target.value; bs.page = 1; loadBooks(); };
  $('#sort').onchange = (e) => { bs.sort = e.target.value; loadBooks(); };
  if (canEdit()) { $('#add').onclick = () => bookForm(); $('#imp').onclick = importModal; }
  loadBooks();
}

async function loadBooks() {
  const r = await run(() => http.get('/books', { params: { ...bs, limit: 8 } })); if (!r) return;
  const list = $('#list');
  const cards = r.data.map((b) => `<article class="book-card">
    <a class="book-cover-link" href="#/books/${b.id}" aria-label="Xem chi tiết ${esc(b.title)}">${cover(b, 'catalog-cover')}</a>
    <div class="book-info"><a class="book-title" href="#/books/${b.id}">${esc(b.title)}</a>
      <p class="book-meta">${esc(b.author_name || 'Chưa cập nhật tác giả')}</p>
      <p class="book-meta">${esc(b.category_name || 'Chưa phân loại')} · ${b.year || 'Chưa rõ năm'}</p>
      <p class="book-stock ${b.quantity > 0 ? '' : 'out'}">${b.quantity > 0 ? `Còn ${b.quantity} cuốn` : 'Hết sách'}</p>
      <a class="read-now" href="#/books/${b.id}">ĐỌC NGAY</a>
      ${canEdit() ? `<div class="book-actions"><button class="btn sm" data-e="${b.id}">Sửa</button><button class="btn sm danger" data-d="${b.id}">Xóa</button></div>` : ''}
    </div></article>`).join('');
  list.innerHTML = cards ? `<section class="book-grid" aria-label="Danh mục sách">${cards}</section>${pager(r.page, r.total, r.limit)}` : '<div class="empty"><p>Không tìm thấy sách phù hợp. Thử từ khóa khác hoặc bỏ bộ lọc.</p></div>';
  list.onclick = async (e) => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.page) { bs.page = +b.dataset.page; loadBooks(); }
    if (b.dataset.e) bookForm(r.data.find((x) => x.id == b.dataset.e));
    if (b.dataset.d && await confirmBox('Xóa sách này khỏi thư viện?')) {
      if (await run(() => http.delete('/books/' + b.dataset.d).then(() => 1))) { toast('Đã xóa sách'); loadBooks(); }
    }
  };
}

function bookForm(b) {
  const opt = (a) => a.map((x) => ({ value: x.id, label: x.name }));
  const m = modal(b ? 'Sửa sách' : 'Thêm sách', `<form id="bf">${formHtml([
    { name: 'title', label: 'Tên sách', required: 1 }, { name: 'isbn', label: 'ISBN' },
    { name: 'author_id', label: 'Tác giả', type: 'select', options: opt(lookups.authors), required: 1 },
    { name: 'category_id', label: 'Thể loại', type: 'select', options: opt(lookups.categories), required: 1 },
    { name: 'publisher_id', label: 'Nhà xuất bản', type: 'select', options: opt(lookups.publishers) },
    { name: 'year', label: 'Năm xuất bản', type: 'number' },
    { name: 'quantity', label: 'Số lượng', type: 'number', required: 1, attrs: 'min="0"' }], b)}
    <label class="f"><span>Ảnh bìa (JPG, PNG, WebP, tối đa 2MB)</span><input type="file" id="cf" accept="image/jpeg,image/png,image/webp"></label>
    <div id="pv">${b ? cover(b, 'md') : ''}</div><p class="err" id="fe" role="alert"></p>
    <div class="actions"><button type="button" class="btn" id="cx">Hủy</button><button class="btn pri">Lưu sách</button></div></form>`);
  let file = null;
  $('#cx', m.el).onclick = m.close;
  $('#cf', m.el).onchange = (e) => {
    const f = e.target.files[0], err = f && validateImage(f);
    $('#fe', m.el).textContent = err || '';
    if (err || !f) { e.target.value = ''; file = null; return; }
    file = f;
    $('#pv', m.el).innerHTML = `<img class="cv md" src="${URL.createObjectURL(f)}" alt="Xem trước ảnh bìa">`;
  };
  $('#bf', m.el).onsubmit = async (e) => {
    e.preventDefault();
    const d = readForm(e.target);
    const errors = validateBook(d);
    if (Object.keys(errors).length) { $('#fe', m.el).textContent = Object.values(errors).join(' · '); return; }
    ['author_id', 'category_id', 'publisher_id', 'year', 'quantity'].forEach((k) => { d[k] = d[k] === '' ? null : +d[k]; });
    const ok = await run(async () => {
      d.cover = file ? await uploadCover(file) : (b?.cover || '');
      await (b ? http.put('/books/' + b.id, d) : http.post('/books', d));
      return 1;
    });
    if (ok) { m.close(); toast(b ? 'Đã cập nhật sách' : 'Đã thêm sách'); render(); }
  };
}

async function detail([, id]) {
  const b = await run(() => http.get('/books/' + id));
  if (!b) { view().innerHTML = '<div class="empty"><p>Không tìm thấy sách này. <a href="#/books">Quay lại danh sách</a></p></div>'; return; }
  await run(getLookups);
  const rows = [['Tác giả', b.author_name], ['Thể loại', b.category_name], ['Nhà xuất bản', b.publisher_name], ['Năm xuất bản', b.year], ['ISBN', b.isbn], ['Còn lại', b.quantity > 0 ? b.quantity + ' cuốn' : 'Hết sách']];
  view().innerHTML = `<a href="#/books">← Danh sách sách</a><div class="detail">${cover(b, 'lg')}<div><h2>${esc(b.title)}</h2>
  <dl>${rows.map(([k, v]) => `<dt>${k}</dt><dd>${esc(v) || '—'}</dd>`).join('')}</dl>
    ${canEdit() ? '<p><button class="btn" id="ed">Sửa</button> <button class="btn danger" id="del">Xóa</button></p>' : ''}
  ${store.state.user.role === 'reader' ? (b.available_copies > 0 ? '<p><button class="btn pri" id="rq">Yêu cầu mượn</button></p>' : '<p class="hint">Sách này hiện đã hết, chưa thể yêu cầu mượn.</p>') : ''}</div></div>`;
  if ($('#rq')) $('#rq').onclick = () => requestForm(b);
  if (canEdit()) {
    $('#ed').onclick = () => bookForm(b);
    $('#del').onclick = async () => {
      if (await confirmBox('Xóa sách này khỏi thư viện?') && await run(() => http.delete('/books/' + id).then(() => 1))) { toast('Đã xóa sách'); location.hash = '#/books'; }
    };
  }
}

/* ---------- Yêu cầu mượn sách ---------- */
const RQ = { pending: 'Chờ duyệt', approved: 'Đã duyệt', rejected: 'Bị từ chối', cancelled: 'Đã hủy' };
const day = (d) => String(d || '').slice(0, 10);

function requestForm(b) {
  const m = modal('Yêu cầu mượn sách', `<form id="rf"><p><b>${esc(b.title)}</b></p>${formHtml([{ name: 'days', label: 'Số ngày mượn (1–30)', type: 'number', required: 1, attrs: 'min="1" max="30"' }], { days: 14 })}<p class="hint">Thủ thư sẽ duyệt yêu cầu; bạn nhận sách khi được duyệt.</p><div class="actions"><button type="button" class="btn" id="rc">Hủy</button><button class="btn pri">Gửi yêu cầu</button></div></form>`);
  $('#rc', m.el).onclick = m.close;
  $('#rf', m.el).onsubmit = async (e) => {
    e.preventDefault();
    const days = Number(readForm(e.target).days);
    if (!Number.isInteger(days) || days < 1 || days > 30) { toast('Số ngày mượn phải từ 1 đến 30', 'err'); return; }
    if (await run(() => http.post('/requests', { book_id: b.id, days }).then(() => 1))) { m.close(); toast('Đã gửi yêu cầu, vui lòng chờ thủ thư duyệt'); location.hash = '#/my-requests'; }
  };
}

async function myRequests() {
  const r = await run(() => http.get('/requests/mine')); if (!r) return;
  view().innerHTML = '<div class="head"><h2>Yêu cầu mượn của tôi</h2></div>' + table([
    { label: 'Sách', render: (x) => `<a href="#/books/${x.book_id}">${esc(x.title)}</a>` },
    { label: 'Số ngày', render: (x) => esc(x.days) },
    { label: 'Trạng thái', render: (x) => esc(RQ[x.status] || x.status) + (x.reject_reason ? ' — ' + esc(x.reject_reason) : '') },
    { label: 'Ngày gửi', render: (x) => esc(day(x.created_at)) },
    { label: '', render: (x) => (x.status === 'pending' ? `<button class="btn sm danger" data-c="${x.id}">Hủy yêu cầu</button>` : '') }],
    r.data, 'Bạn chưa gửi yêu cầu mượn nào. Vào trang một cuốn sách để gửi yêu cầu.');
  view().onclick = async (e) => {
    const b = e.target.closest('button[data-c]'); if (!b) return;
    if (await confirmBox('Hủy yêu cầu mượn này?', 'Hủy yêu cầu') && await run(() => http.post(`/requests/${b.dataset.c}/cancel`).then(() => 1))) { toast('Đã hủy yêu cầu'); render(); }
  };
}

async function requestsAdmin() {
  const r = await run(() => http.get('/requests', { params: { status: 'pending' } })); if (!r) return;
  view().innerHTML = '<div class="head"><h2>Duyệt yêu cầu mượn</h2></div>' + table([
    { label: 'Độc giả', render: (x) => `${esc(x.reader_name)} <small>(${esc(x.card_number)})</small>` },
    { label: 'Sách', render: (x) => `<a href="#/books/${x.book_id}">${esc(x.title)}</a> <small>còn ${esc(x.available_copies)}</small>` },
    { label: 'Số ngày', render: (x) => esc(x.days) },
    { label: 'Ngày gửi', render: (x) => esc(day(x.created_at)) },
    { label: '', render: (x) => `<button class="btn sm pri" data-a="${x.id}">Duyệt</button> <button class="btn sm danger" data-r="${x.id}">Từ chối</button>` }],
    r.data, 'Không có yêu cầu nào đang chờ duyệt.');
  view().onclick = async (e) => {
    const b = e.target.closest('button[data-a],button[data-r]'); if (!b) return;
    if (b.dataset.a) {
      if (!(await confirmBox('Duyệt yêu cầu này và lập phiếu mượn?', 'Duyệt'))) return;
      const out = await run(() => http.post(`/requests/${b.dataset.a}/approve`));
      if (out) { toast('Đã duyệt, phiếu mượn #' + out.slip_id); render(); }
    } else {
      const m = modal('Từ chối yêu cầu', '<form id="xf2"><label class="f"><span>Lý do (không bắt buộc)</span><input name="reason" maxlength="255"></label><div class="actions"><button type="button" class="btn" id="xc">Hủy</button><button class="btn danger">Từ chối</button></div></form>');
      $('#xc', m.el).onclick = m.close;
      $('#xf2', m.el).onsubmit = async (ev) => {
        ev.preventDefault();
        if (await run(() => http.post(`/requests/${b.dataset.r}/reject`, { reason: readForm(ev.target).reason }).then(() => 1))) { m.close(); toast('Đã từ chối yêu cầu'); render(); }
      };
    }
  };
}

function importModal() {
  const MAP = { title: ['title', 'tên sách'], isbn: ['isbn'], author: ['author', 'tác giả'], category: ['category', 'thể loại'], publisher: ['publisher', 'nhà xuất bản', 'nxb'], year: ['year', 'năm', 'năm xuất bản'], quantity: ['quantity', 'số lượng'] };
  const m = modal('Nhập sách từ Excel/CSV', `<p>Dòng đầu là tiêu đề cột: <code>title, isbn, author, category, publisher, year, quantity</code> (hoặc tên sách, tác giả, thể loại, nhà xuất bản, năm, số lượng). Tác giả và thể loại chưa có sẽ được tạo mới.</p><input type="file" id="xf" accept=".xlsx,.xls,.csv"><div id="xp"></div>`);
  $('#xf', m.el).onchange = async (e) => {
    const f = e.target.files[0]; if (!f) return;
    if (!window.XLSX) { toast('Chưa tải được thư viện đọc Excel. Kiểm tra kết nối mạng rồi tải lại trang.', 'err'); return; }
    const wb = XLSX.read(await f.arrayBuffer());
    const rows = XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]]).map((r) => {
      const low = Object.fromEntries(Object.entries(r).map(([k, v]) => [k.trim().toLowerCase(), v]));
      return Object.fromEntries(Object.entries(MAP).map(([k, names]) => [k, names.map((n) => low[n]).find((v) => v !== undefined) ?? '']));
    }).filter((r) => String(r.title).trim());
    const issues = validateImportRows(rows);
    $('#xp', m.el).innerHTML = rows.length && !issues.length
      ? `<p>Tìm thấy <b>${rows.length}</b> sách hợp lệ.</p><div class="actions"><button class="btn pri" id="go">Nhập ${rows.length} sách</button></div>`
      : `<p class="err">${rows.length ? 'File có dữ liệu chưa hợp lệ:' : 'Không có dòng hợp lệ. Kiểm tra tiêu đề cột.'}</p><ul>${issues.slice(0, 12).map((x) => `<li>${esc(x)}</li>`).join('')}</ul>`;
    if (rows.length) $('#go', m.el).onclick = async () => {
      const r = await run(() => http.post('/books/import-rows', { rows }));
      if (r) { m.close(); lookups = null; toast(`Đã nhập ${r.imported} sách`); render(); }
    };
  };
}

/* ---------- Tác giả / Thể loại / Nhà xuất bản ---------- */
async function entity([, k]) {
  const [label, key, xl] = ENT[k];
  const r = await run(() => http.get('/' + k, { params: { limit: 1000 } })); if (!r) return;
  view().innerHTML = `<div class="head"><h2>${label}</h2><button class="btn pri" id="add">Thêm ${label.toLowerCase()}</button></div>` +
    table([{ label: 'Tên', render: (x) => esc(x.name) }, { label: xl, render: (x) => esc(x[key]) },
      { label: '', render: (x) => `<button class="btn sm" data-e="${x.id}">Sửa</button> <button class="btn sm danger" data-d="${x.id}">Xóa</button>` }],
      r.data, `Chưa có ${label.toLowerCase()} nào. Thêm mục đầu tiên để dùng khi nhập sách.`);
  const edit = (x) => {
    const m = modal((x ? 'Sửa ' : 'Thêm ') + label.toLowerCase(), `<form id="ef">${formHtml([{ name: 'name', label: 'Tên', required: 1 }, { name: key, label: xl }], x)}<div class="actions"><button type="button" class="btn" id="cx">Hủy</button><button class="btn pri">Lưu</button></div></form>`);
    $('#cx', m.el).onclick = m.close;
    $('#ef', m.el).onsubmit = async (e) => {
      e.preventDefault();
      const d = readForm(e.target);
      if (await run(() => (x ? http.put(`/${k}/${x.id}`, d) : http.post('/' + k, d)).then(() => 1))) { m.close(); lookups = null; toast('Đã lưu'); render(); }
    };
  };
  $('#add').onclick = () => edit();
  view().onclick = async (e) => {
    const b = e.target.closest('button[data-e],button[data-d]'); if (!b) return;
    if (b.dataset.e) edit(r.data.find((x) => x.id == b.dataset.e));
    else if (await confirmBox(`Xóa ${label.toLowerCase()} này?`) && await run(() => http.delete(`/${k}/${b.dataset.d}`).then(() => 1))) { lookups = null; toast('Đã xóa'); render(); }
  };
}

// hồ sơ
async function profile() {
  const u = await run(() => http.get('/auth/me')); if (!u) return;
  view().innerHTML = `<h2>Hồ sơ cá nhân</h2><form id="pf" class="card">${formHtml([{ name: 'name', label: 'Họ tên', required: 1 }, { name: 'password', label: 'Mật khẩu mới (bỏ trống nếu không đổi)', type: 'password', attrs: 'minlength="6"' }], u)}
  <p>Email: ${esc(u.email)}<br>Vai trò: ${ROLE[u.role]}</p><button class="btn pri">Lưu thay đổi</button></form>`;
  $('#pf').onsubmit = async (e) => {
    e.preventDefault();
    const d = readForm(e.target);
    if (!d.password) delete d.password;
    const r = await run(() => http.put('/auth/me', d));
    if (r) { store.setAuth(store.state.token, r); toast('Đã lưu hồ sơ'); render(); }
  };
}

/* ---------- Router + route guard ---------- */
const routes = [
  { re: /^\/login$/, page: () => authPage('login'), pub: 1 },
  { re: /^\/register$/, page: () => authPage('register'), pub: 1 },
  { re: /^\/books$/, page: books },
  { re: /^\/books\/(\d+)$/, page: detail },
  { re: /^\/(authors|categories|publishers)$/, page: entity, roles: ['admin', 'librarian'] },
  { re: /^\/profile$/, page: profile },
  { re: /^\/requests$/, page: requestsAdmin, roles: ['admin', 'librarian'] },
  { re: /^\/my-requests$/, page: myRequests },
];

async function render() {
  const path = location.hash.slice(1).split('?')[0] || '/books';
  let m, r = routes.find((x) => (m = path.match(x.re)));
  if (!r) { if (!store.state.token) { location.hash = '#/login'; return; } shell(path); view().innerHTML = '<div class="empty"><p>Không tìm thấy trang này. <a href="#/books">Về danh sách sách</a></p></div>'; return; }
  if (!r.pub && !store.state.token) { location.hash = '#/login'; return; }
  if (r.pub && store.state.token) { location.hash = '#/books'; return; }
  if (r.pub) return r.page(m);
  shell(path);
  if (r.roles && !store.can(...r.roles)) { view().innerHTML = '<div class="empty"><p>Bạn không có quyền xem trang này. <a href="#/books">Về danh sách sách</a></p></div>'; return; }
  await r.page(m);
}

addEventListener('hashchange', render);
render();
