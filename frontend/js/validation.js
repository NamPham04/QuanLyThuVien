export const IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp'];

export function validateImage(file) {
  if (!file) return 'Vui lòng chọn ảnh bìa';
  if (!IMAGE_TYPES.includes(file.type)) return 'Chỉ nhận ảnh JPG, PNG hoặc WebP';
  if (file.size > 2 * 1024 * 1024) return 'Ảnh tối đa 2MB';
  return null;
}

export function validateBook(data, { currentYear = new Date().getFullYear() } = {}) {
  const errors = {};
  if (!String(data.title || '').trim()) errors.title = 'Tên sách không được để trống';
  if (!data.author_id) errors.author_id = 'Vui lòng chọn tác giả';
  if (!data.category_id) errors.category_id = 'Vui lòng chọn thể loại';
  if (data.year !== '' && data.year != null) {
    const year = Number(data.year);
    if (!Number.isInteger(year) || year < 0 || year > currentYear) errors.year = `Năm xuất bản phải từ 0 đến ${currentYear}`;
  }
  if (data.quantity === '' || data.quantity == null || !Number.isInteger(Number(data.quantity)) || Number(data.quantity) < 0) {
    errors.quantity = 'Số lượng phải là số nguyên không âm';
  }
  if (data.isbn && !/^[0-9Xx-]{8,20}$/.test(String(data.isbn).trim())) errors.isbn = 'ISBN không hợp lệ';
  return errors;
}

export function validateCredentials(data, mode = 'login') {
  const errors = {};
  if (mode === 'register' && !String(data.name || '').trim()) errors.name = 'Vui lòng nhập họ tên';
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(data.email || ''))) errors.email = 'Email không hợp lệ';
  const pw = String(data.password || '');
  if (mode === 'register') {
    // Khớp luật của backend (AuthService): 8–72 ký tự, có cả chữ và số
    if (pw.length < 8 || pw.length > 72 || !/[A-Za-z]/.test(pw) || !/\d/.test(pw)) errors.password = 'Mật khẩu tối thiểu 8 ký tự, gồm cả chữ và số';
  } else if (!pw) errors.password = 'Vui lòng nhập mật khẩu';
  return errors;
}

export function validateImportRows(rows) {
  const errors = [];
  const seen = new Set();
  rows.forEach((row, index) => {
    const line = index + 2;
    if (!String(row.title || '').trim()) errors.push(`Dòng ${line}: thiếu tên sách`);
    if (!String(row.author || '').trim()) errors.push(`Dòng ${line}: thiếu tác giả`);
    if (!String(row.category || '').trim()) errors.push(`Dòng ${line}: thiếu thể loại`);
    const isbn = String(row.isbn || '').trim();
    if (isbn && seen.has(isbn)) errors.push(`Dòng ${line}: ISBN bị trùng trong file (${isbn})`);
    if (isbn) seen.add(isbn);
    if (row.year !== '' && row.year != null && (!Number.isInteger(Number(row.year)) || Number(row.year) < 0 || Number(row.year) > new Date().getFullYear())) errors.push(`Dòng ${line}: năm xuất bản không hợp lệ`);
    if (row.quantity === '' || row.quantity == null || !Number.isInteger(Number(row.quantity)) || Number(row.quantity) < 0) errors.push(`Dòng ${line}: số lượng phải là số nguyên không âm`);
    if (isbn && !/^[0-9Xx-]{8,20}$/.test(isbn)) errors.push(`Dòng ${line}: ISBN không đúng định dạng`);
  });
  return errors;
}
