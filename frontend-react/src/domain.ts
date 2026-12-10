// Kiểu dữ liệu khớp với API của backend Nest (xem backend/src/members, books, loans)

export interface Reader {
  reader_id: number;
  card_number: string;
  full_name: string;
  email: string | null;
  phone: string | null;
  card_expiry_date: string;
  status: 'active' | 'suspended' | 'expired';
}

export interface Book {
  id: number;
  title: string;
  isbn: string | null;
  author_name: string | null;
  quantity: number;          // tổng số bản
  available_copies: number;  // số bản đang còn trên kệ
}

export interface Paged<T> {
  items: T[];
  total: number;
  page: number;
  pageSize: number;
}

export interface BorrowSlip {
  slip_id: number;
  reader_id: number;
  reader_name: string;
  borrow_date: string;
  due_date: string;
  status: 'borrowing' | 'returned';
  details: { detail_id: number; book_id: number; title: string; returned_date: string | null }[];
}
