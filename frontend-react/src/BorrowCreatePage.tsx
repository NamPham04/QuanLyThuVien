// Trang tạo phiếu mượn - phần khó nhất của Người 5.
// Component Button/Toast/Modal... hãy thay bằng của Người 4.
import { useState } from 'react';
import { borrowsApi, booksApi, readersApi, getErrorMessage } from './api';
import type { Book, Reader } from './domain';

// sp_borrow_books chỉ nhận 1–30 ngày kể từ hôm nay → giới hạn ô chọn ngày cho khớp
const isoLocal = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const plusDays = (n: number) => { const d = new Date(); d.setDate(d.getDate() + n); return isoLocal(d); };

export default function BorrowCreatePage() {
  const [keyword, setKeyword] = useState('');
  const [readerOptions, setReaderOptions] = useState<Reader[]>([]);
  const [reader, setReader] = useState<Reader | null>(null);
  const [bookKeyword, setBookKeyword] = useState('');
  const [bookOptions, setBookOptions] = useState<Book[]>([]);
  const [books, setBooks] = useState<Book[]>([]); // sách đã chọn
  const bookIds = books.map(b => b.id);
  const [dueDate, setDueDate] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const searchReader = async () => {
    const res = await readersApi.list({ q: keyword, pageSize: 5, status: 'active' });
    setReaderOptions(res.items);
  };

  const searchBook = async () => {
    try {
      const res = await booksApi.list({ search: bookKeyword, limit: 8 });
      setBookOptions(res.data);
    } catch (e) { setError(getErrorMessage(e)); }
  };

  const addBook = (b: Book) =>
    setBooks(prev => (prev.some(x => x.id === b.id) || b.available_copies < 1 ? prev : [...prev, b]));

  const canSubmit = !!reader && bookIds.length > 0 && !!dueDate && !submitting;

  const submit = async () => {
    if (!reader || submitting) return; // chống bấm đúp
    setSubmitting(true);
    setError(null);
    try {
      await borrowsApi.create({ reader_id: reader.reader_id, book_ids: bookIds, due_date: dueDate });
      // toast.success('Tạo phiếu mượn thành công'); navigate('/borrows');
    } catch (e) {
      // Hiện nguyên lỗi nghiệp vụ từ trigger/BE: hết sách, đang nợ phạt, thẻ hết hạn...
      setError(getErrorMessage(e));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div data-testid="borrow-create-page">
      <h1>Tạo phiếu mượn</h1>

      <section>
        <h2>1. Chọn độc giả</h2>
        <input data-testid="reader-search" value={keyword} onChange={e => setKeyword(e.target.value)}
               placeholder="Tên hoặc số thẻ" />
        <button onClick={searchReader}>Tìm</button>
        <ul>
          {readerOptions.map(r => (
            <li key={r.reader_id}>
              <button data-testid={`pick-reader-${r.reader_id}`} onClick={() => setReader(r)}>
                {r.card_number} – {r.full_name}
              </button>
            </li>
          ))}
        </ul>
        {reader && <p data-testid="picked-reader">Đã chọn: {reader.full_name}</p>}
      </section>

      <section>
        <h2>2. Chọn sách</h2>
        <input data-testid="book-search" value={bookKeyword} onChange={e => setBookKeyword(e.target.value)}
               placeholder="Tên sách hoặc ISBN" />
        <button onClick={searchBook}>Tìm</button>
        <ul>
          {bookOptions.map(b => (
            <li key={b.id}>
              {/* Chặn chọn sách đã hết hoặc đã được chọn */}
              <button data-testid={`pick-book-${b.id}`} disabled={b.available_copies < 1 || bookIds.includes(b.id)}
                      onClick={() => addBook(b)}>
                {b.title} – còn {b.available_copies}/{b.quantity}
              </button>
            </li>
          ))}
        </ul>
        <p>Đã chọn {bookIds.length} cuốn</p>
        <ul>
          {books.map(b => (
            <li key={b.id}>
              {b.title}{' '}
              <button data-testid={`remove-book-${b.id}`} onClick={() => setBooks(prev => prev.filter(x => x.id !== b.id))}>Bỏ</button>
            </li>
          ))}
        </ul>
      </section>

      <section>
        <h2>3. Hạn trả</h2>
        <input data-testid="due-date" type="date" min={plusDays(1)} max={plusDays(30)} value={dueDate}
               onChange={e => setDueDate(e.target.value)} />
      </section>

      {error && <div role="alert" data-testid="borrow-error">{error}</div>}

      <button data-testid="submit-borrow" disabled={!canSubmit} onClick={submit}>
        {submitting ? 'Đang xử lý…' : 'Tạo phiếu mượn'}
      </button>
    </div>
  );
}
