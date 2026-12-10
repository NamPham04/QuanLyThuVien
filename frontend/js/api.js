import { store } from './store.js';
import { validateImage as checkImage, validateImportRows } from './validation.js';

// USE_MOCK = true: chạy độc lập bằng dữ liệu giả (lưu trong localStorage).
// USE_MOCK = false: gọi backend NestJS thật (mặc định trong bản gộp). Chỉnh BASE_URL nếu đổi cổng.
export const CONFIG = { USE_MOCK: false, BASE_URL: 'http://localhost:3000/api' };

export const http = axios.create({
  baseURL: CONFIG.USE_MOCK ? '' : CONFIG.BASE_URL,
  ...(CONFIG.USE_MOCK && { adapter: mockAdapter }),
});

http.interceptors.request.use((c) => {
  const t = store.state.token;
  if (t) c.headers.Authorization = 'Bearer ' + t;
  return c;
});

// Access token sống 15 phút: khi gặp 401, thử đổi refresh token một lần rồi gửi lại request.
let refreshing = null;
async function refreshSession() {
  const refreshToken = store.getRefreshToken();
  if (!refreshToken) throw new Error('no refresh token');
  // Dùng axios trần (không qua interceptor) để tránh vòng lặp
  const r = (await axios.post(CONFIG.BASE_URL + '/auth/refresh', { refreshToken })).data;
  store.setAuth(r.accessToken, r.user, r.refreshToken);
}

http.interceptors.response.use((r) => r.data, async (err) => {
  const s = err.response?.status;
  err.userMessage = err.response?.data?.message || (err.response ? 'Đã có lỗi xảy ra, vui lòng thử lại' : 'Không kết nối được máy chủ');
  const isAuthCall = /auth\/(login|register|refresh)/.test(err.config?.url || '');
  if (s === 401 && !isAuthCall && !CONFIG.USE_MOCK) {
    if (!err.config._retried) {
      try {
        refreshing ||= refreshSession().finally(() => { refreshing = null; });
        await refreshing;
        err.config._retried = true;
        err.config.headers.Authorization = 'Bearer ' + store.state.token;
        return http.request(err.config);
      } catch { /* hết phiên: rơi xuống đăng xuất bên dưới */ }
    }
  }
  if (s === 401 && !isAuthCall) {
    store.clear();
    location.hash = '#/login';
  }
  return Promise.reject(err);
});

/** Ảnh bìa lưu dạng đường dẫn tương đối (/uploads/...) → ghép với origin của backend khi hiển thị. */
export const assetUrl = (u) => (u && u.startsWith('/uploads/') ? new URL(CONFIG.BASE_URL).origin + u : u);

export const validateImage = checkImage;

export async function uploadCover(file) {
  if (!CONFIG.USE_MOCK) {
    const fd = new FormData();
    fd.append('file', file); // Nest: FileInterceptor('file')
    return (await http.post('/books/cover', fd)).data.url; // BE trả { success, message, data: { filename, url } }
  }
  // Mock: thu nhỏ ảnh để vừa localStorage
  const img = new Image();
  img.src = URL.createObjectURL(file);
  await img.decode();
  const c = document.createElement('canvas');
  c.width = 300; c.height = Math.round(300 * img.height / img.width);
  c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
  return c.toDataURL('image/jpeg', 0.8);
}

/* ---------------- Mock backend ---------------- */
const loadDb = () => {
  let d;
  try { d = JSON.parse(localStorage.getItem('mockdb') || 'null'); } catch { d = null; }
  if (!d) { d = seed(); saveDb(d); }
  // Gắn ảnh bìa cho dữ liệu demo, đồng thời bổ sung cho mockdb cũ đã lưu trong trình duyệt.
  const sampleCovers = {
    'Dế Mèn phiêu lưu ký': 'Anh_truyen/1_DemenPhuluyky.webp',
    'Số đỏ': 'Anh_truyen/2.sodo.jpg',
    'Nhà giả kim': 'Anh_truyen/NhaGiaKim.webp',
    Sapiens: 'Anh_truyen/Sapiens_LuocsuveloaiNguoi.webp',
    'Clean Code': 'Anh_truyen/Clean_code.webp',
    'Đắc nhân tâm': 'Anh_truyen/DacNhanTam.jpg',
    'Lão Hạc': 'Anh_truyen/5.LaoHac.jpg',
    'Introduction to Algorithms': 'Anh_truyen/Introduction_to_Algorithms.jpg',
  };
  let coversUpdated = false;
  for (const book of d.books || []) {
    if (!book.cover && sampleCovers[book.title]) {
      book.cover = sampleCovers[book.title];
      coversUpdated = true;
    }
  }
  if (coversUpdated) saveDb(d);
  return d;
};
const saveDb = (d) => { localStorage.setItem('mockdb', JSON.stringify(d)); return d; };

function seed() {
  const named = (a) => a.map((name, i) => ({ id: i + 1, name }));
  return {
    users: [
      { id: 1, name: 'Quản trị viên', email: 'admin@lib.vn', password: 'admin123', role: 'admin' },
      { id: 2, name: 'Thủ thư', email: 'thuthu@lib.vn', password: '123456', role: 'librarian' },
      { id: 3, name: 'Độc giả', email: 'docgia@lib.vn', password: '123456', role: 'reader' },
    ],
    authors: named(['Tô Hoài', 'Vũ Trọng Phụng', 'Nguyễn Du', 'Paulo Coelho', 'Yuval Noah Harari', 'Robert C. Martin', 'Dale Carnegie', 'Nguyễn Nhật Ánh', 'Nam Cao', 'Thomas H. Cormen']),
    categories: named(['Văn học', 'Kỹ thuật', 'Kỹ năng sống', 'Lịch sử - Khoa học']),
    publishers: named(['NXB Trẻ', 'NXB Kim Đồng', 'NXB Tổng hợp TP.HCM']),
    books: [
      ['Dế Mèn phiêu lưu ký', 1, 1, 2, 1941, 5], ['Số đỏ', 2, 1, 3, 1936, 3], ['Truyện Kiều', 3, 1, 3, 1820, 4],
      ['Nhà giả kim', 4, 1, 1, 1988, 6], ['Sapiens', 5, 4, 1, 2011, 2], ['Clean Code', 6, 2, 3, 2008, 3],
      ['Đắc nhân tâm', 7, 3, 1, 1936, 8], ['Tôi thấy hoa vàng trên cỏ xanh', 8, 1, 1, 2010, 7],
      ['Lão Hạc', 9, 1, 3, 1943, 0], ['Introduction to Algorithms', 10, 2, 3, 1990, 2],
    ].map(([title, author_id, category_id, publisher_id, year, quantity], i) =>
      ({ id: i + 1, title, isbn: '978-604-' + (1000 + i), author_id, category_id, publisher_id, year, quantity, cover: '' })),
  };
}

const FK = { authors: 'author_id', categories: 'category_id', publishers: 'publisher_id' };
const nextId = (a) => Math.max(0, ...a.map((x) => x.id)) + 1;
const validBookRecord = (b) => String(b.title || '').trim() && b.author_id && b.category_id && Number.isInteger(Number(b.quantity)) && Number(b.quantity) >= 0 && (b.year == null || b.year === '' || (Number.isInteger(Number(b.year)) && Number(b.year) >= 0 && Number(b.year) <= new Date().getFullYear())) && (!b.isbn || /^[0-9Xx-]{8,20}$/.test(String(b.isbn).trim()));

function mockAdapter(config) {
  return new Promise((resolve, reject) => setTimeout(() => {
    try { resolve({ data: route(config), status: 200, statusText: 'OK', headers: {}, config }); }
    catch (e) { reject(Object.assign(new Error(e.message), { config, response: { status: e.status || 500, data: { message: e.message }, config } })); }
  }, 250));
}

function route(c) {
  const d = loadDb(), m = c.method.toUpperCase(), [, res, id] = c.url.split('?')[0].split('/');
  const body = typeof c.data === 'string' ? JSON.parse(c.data) : (c.data || {});
  const p = c.params || {};
  const fail = (s, msg) => { throw Object.assign(new Error(msg), { status: s }); };
  const pub = ({ password, ...u }) => u;

  if (res === 'auth' && id === 'login') {
    const u = d.users.find((u) => u.email === body.email && u.password === body.password);
    if (!u) fail(401, 'Email hoặc mật khẩu không đúng');
    return { accessToken: 'mock-' + u.id, user: pub(u) };
  }
  if (res === 'auth' && id === 'register') {
    if (!String(body.name || '').trim() || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(body.email || '')) || String(body.password || '').length < 6) fail(400, 'Thông tin đăng ký không hợp lệ');
    if (d.users.some((u) => u.email.toLowerCase() === String(body.email).toLowerCase())) fail(409, 'Email này đã được đăng ký');
    const u = { id: nextId(d.users), name: body.name, email: body.email, password: body.password, role: 'reader' };
    d.users.push(u); saveDb(d);
    return { accessToken: 'mock-' + u.id, user: pub(u) };
  }

  const me = d.users.find((u) => u.id == (c.headers.Authorization || '').replace('Bearer mock-', ''));
  if (!me) fail(401, 'Phiên đăng nhập đã hết hạn');
  if (res === 'auth' && id === 'me') {
    if (m === 'PUT') { me.name = body.name; if (body.password) me.password = body.password; saveDb(d); }
    return pub(me);
  }
  if (m !== 'GET' && !['admin', 'librarian'].includes(me.role) && !(res === 'auth' && id === 'me')) fail(403, 'Bạn không có quyền thực hiện thao tác này');

  if (res === 'books' && id === 'import') {
    if (!Array.isArray(body.rows) || !body.rows.length) fail(400, 'File không có sách hợp lệ');
    const rowErrors = validateImportRows(body.rows);
    if (rowErrors.length) fail(400, rowErrors.slice(0, 5).join(' · '));
    const existingIsbns = new Set(d.books.map((b) => String(b.isbn || '').trim()).filter(Boolean));
    const duplicate = body.rows.find((r) => r.isbn && existingIsbns.has(String(r.isbn).trim()));
    if (duplicate) fail(409, `ISBN ${duplicate.isbn} đã tồn tại trong thư viện`);
    const find = (arr, name) => {
      name = String(name || '').trim(); if (!name) return null;
      let x = arr.find((a) => a.name.toLowerCase() === name.toLowerCase());
      if (!x) { x = { id: nextId(arr), name }; arr.push(x); }
      return x.id;
    };
    body.rows.forEach((r) => d.books.push({
      id: nextId(d.books), title: r.title, isbn: r.isbn || '', author_id: find(d.authors, r.author),
      category_id: find(d.categories, r.category), publisher_id: find(d.publishers, r.publisher),
      year: +r.year || null, quantity: +r.quantity || 0, cover: '',
    }));
    saveDb(d);
    return { imported: body.rows.length };
  }

  const list = d[res];
  if (!list) fail(404, 'Không tìm thấy dữ liệu');
  const join = (b) => ({ ...b,
    author_name: d.authors.find((a) => a.id == b.author_id)?.name || '',
    category_name: d.categories.find((a) => a.id == b.category_id)?.name || '',
    publisher_name: d.publishers.find((a) => a.id == b.publisher_id)?.name || '' });

  if (m === 'GET' && !id) {
    if (res !== 'books') return { data: list, total: list.length };
    const q = (p.search || '').toLowerCase();
    const rows = list.map(join).filter((b) => (!q || (b.title + b.isbn + b.author_name).toLowerCase().includes(q)) && (!p.category_id || b.category_id == p.category_id));
    const s = p.sort || 'title', desc = s[0] === '-', k = desc ? s.slice(1) : s;
    rows.sort((a, b) => (typeof a[k] === 'string' ? a[k].localeCompare(b[k], 'vi') : (a[k] || 0) - (b[k] || 0)) * (desc ? -1 : 1));
    const limit = +p.limit || 10, page = +p.page || 1;
    return { data: rows.slice((page - 1) * limit, page * limit), total: rows.length, page, limit };
  }
  if (m === 'POST') {
    if (res === 'books') {
      if (!validBookRecord(body)) fail(400, 'Thông tin sách không hợp lệ');
      if (body.isbn && d.books.some((b) => String(b.isbn).trim() === String(body.isbn).trim())) fail(409, 'ISBN đã tồn tại');
    }
    if (['authors', 'categories', 'publishers'].includes(res) && !String(body.name || '').trim()) fail(400, 'Tên không được để trống');
    const n = { ...body, id: nextId(list) }; list.push(n); saveDb(d); return n;
  }
  const item = list.find((x) => x.id == id);
  if (!item) fail(404, 'Không tìm thấy dữ liệu');
  if (m === 'GET') return res === 'books' ? join(item) : item;
  if (m === 'PUT') {
    if (res === 'books') {
      if (!validBookRecord(body)) fail(400, 'Thông tin sách không hợp lệ');
      if (body.isbn && d.books.some((b) => b.id != id && String(b.isbn).trim() === String(body.isbn).trim())) fail(409, 'ISBN đã tồn tại');
    }
    Object.assign(item, body, { id: item.id }); saveDb(d); return item;
  }
  if (m === 'DELETE') {
    if (FK[res] && d.books.some((b) => b[FK[res]] == id)) fail(409, 'Không thể xóa: vẫn còn sách thuộc mục này');
    d[res] = list.filter((x) => x.id != id); saveDb(d);
    return {};
  }
}
