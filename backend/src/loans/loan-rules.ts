/**
 * Quy tắc nghiệp vụ mượn/trả/phạt dưới dạng hàm thuần (không phụ thuộc cơ sở dữ liệu) để kiểm thử đơn vị.
 * Các hằng số khớp với database/library.sql: sp_borrow_books, sp_return_book, sp_renew_slip.
 * Cơ sở dữ liệu vẫn là nơi thực thi cuối cùng; module này dùng để kiểm tra sớm và để test.
 */
export type BookCondition = 'good' | 'damaged' | 'lost';
export type FineReason = 'overdue' | 'damaged' | 'lost';

export interface Fine {
  reason: FineReason;
  overdueDays: number;
  amount: number;
}

export const FINE_RATE_PER_DAY = 5000;
export const DAMAGED_RATIO = 0.5;
export const MAX_BOOKS_PER_SLIP = 5;
export const MIN_BORROW_DAYS = 1;
export const MAX_BORROW_DAYS = 30;
export const MAX_RENEWALS = 2;
export const MAX_RENEW_DAYS = 14;

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const CONDITIONS: BookCondition[] = ['good', 'damaged', 'lost'];

function toDay(s: string): number {
  if (!DATE_RE.test(s)) throw new Error('Ngày không hợp lệ');
  const [y, m, d] = s.split('-').map(Number);
  return Date.UTC(y, m - 1, d) / 86400000;
}

export function calcFines(input: { dueDate: string; returnedDate: string; condition: BookCondition; price: number }): Fine[] {
  if (!CONDITIONS.includes(input.condition)) throw new Error('Tình trạng sách phải là good, damaged hoặc lost');
  const days = toDay(input.returnedDate) - toDay(input.dueDate);
  const fines: Fine[] = [];
  if (days > 0) fines.push({ reason: 'overdue', overdueDays: days, amount: days * FINE_RATE_PER_DAY });
  if (input.condition === 'lost') fines.push({ reason: 'lost', overdueDays: 0, amount: input.price });
  else if (input.condition === 'damaged') fines.push({ reason: 'damaged', overdueDays: 0, amount: input.price * DAMAGED_RATIO });
  return fines;
}

export function validateBorrow(input: { bookCount: number; days: number }): void {
  if (input.bookCount < 1) throw new Error('Phải chọn ít nhất 1 cuốn sách');
  if (input.bookCount > MAX_BOOKS_PER_SLIP) throw new Error('Mỗi phiếu mượn tối đa 5 cuốn');
  if (!Number.isInteger(input.days) || input.days < MIN_BORROW_DAYS || input.days > MAX_BORROW_DAYS)
    throw new Error('Số ngày mượn phải từ 1 đến 30');
}

export function validateRenew(input: { renewCount: number; extraDays: number }): void {
  if (!Number.isInteger(input.extraDays) || input.extraDays < 1 || input.extraDays > MAX_RENEW_DAYS)
    throw new Error('Số ngày gia hạn phải từ 1 đến 14');
  if (input.renewCount >= MAX_RENEWALS) throw new Error('Đã gia hạn tối đa 2 lần');
}
