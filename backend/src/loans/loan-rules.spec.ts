import { calcFines, validateBorrow, validateRenew, FINE_RATE_PER_DAY } from './loan-rules';

// TDD: file test này được viết TRƯỚC loan-rules.ts (bước RED), sau đó mới cài đặt để chạy PASS (GREEN).
// Các hằng số và quy tắc phản chiếu sp_return_book / sp_borrow_books / sp_renew_slip trong database/library.sql.

describe('calcFines — tiền phạt khi trả sách', () => {
  const due = '2026-11-10';

  it('trả đúng hạn, sách tốt: không phạt', () => {
    expect(calcFines({ dueDate: due, returnedDate: '2026-11-10', condition: 'good', price: 100000 })).toEqual([]);
  });

  it('trả sớm hơn hạn: không phạt', () => {
    expect(calcFines({ dueDate: due, returnedDate: '2026-11-05', condition: 'good', price: 100000 })).toEqual([]);
  });

  it('trả trễ 3 ngày: phạt 3 x 5.000đ, lý do overdue', () => {
    expect(calcFines({ dueDate: due, returnedDate: '2026-11-13', condition: 'good', price: 100000 })).toEqual([
      { reason: 'overdue', overdueDays: 3, amount: 3 * FINE_RATE_PER_DAY },
    ]);
  });

  it('sách hỏng, đúng hạn: phạt 50% giá sách', () => {
    expect(calcFines({ dueDate: due, returnedDate: due, condition: 'damaged', price: 120000 })).toEqual([
      { reason: 'damaged', overdueDays: 0, amount: 60000 },
    ]);
  });

  it('sách mất, đúng hạn: phạt 100% giá sách', () => {
    expect(calcFines({ dueDate: due, returnedDate: due, condition: 'lost', price: 80000 })).toEqual([
      { reason: 'lost', overdueDays: 0, amount: 80000 },
    ]);
  });

  it('vừa trễ vừa hỏng: tạo hai khoản phạt riêng (mỗi lý do một lần)', () => {
    const fines = calcFines({ dueDate: due, returnedDate: '2026-11-12', condition: 'damaged', price: 100000 });
    expect(fines).toHaveLength(2);
    expect(fines.map((f) => f.reason).sort()).toEqual(['damaged', 'overdue']);
    expect(fines.reduce((s: number, f: { amount: number }) => s + f.amount, 0)).toBe(2 * 5000 + 50000);
  });

  it('từ chối tình trạng sách không hợp lệ', () => {
    expect(() => calcFines({ dueDate: due, returnedDate: due, condition: 'torn' as any, price: 1 })).toThrow(
      'Tình trạng sách phải là good, damaged hoặc lost',
    );
  });

  it('từ chối ngày không đúng định dạng YYYY-MM-DD', () => {
    expect(() => calcFines({ dueDate: '10/11/2026', returnedDate: due, condition: 'good', price: 1 })).toThrow('Ngày không hợp lệ');
  });
});

describe('validateBorrow — lập phiếu mượn', () => {
  it('chấp nhận 1–5 cuốn và 1–30 ngày', () => {
    expect(() => validateBorrow({ bookCount: 1, days: 1 })).not.toThrow();
    expect(() => validateBorrow({ bookCount: 5, days: 30 })).not.toThrow();
  });
  it('từ chối 0 cuốn', () => {
    expect(() => validateBorrow({ bookCount: 0, days: 7 })).toThrow('Phải chọn ít nhất 1 cuốn sách');
  });
  it('từ chối 6 cuốn', () => {
    expect(() => validateBorrow({ bookCount: 6, days: 7 })).toThrow('Mỗi phiếu mượn tối đa 5 cuốn');
  });
  it('từ chối số ngày ngoài khoảng 1–30', () => {
    expect(() => validateBorrow({ bookCount: 2, days: 0 })).toThrow('Số ngày mượn phải từ 1 đến 30');
    expect(() => validateBorrow({ bookCount: 2, days: 31 })).toThrow('Số ngày mượn phải từ 1 đến 30');
  });
});

describe('validateRenew — gia hạn', () => {
  it('cho gia hạn lần 1 và lần 2 với 1–14 ngày', () => {
    expect(() => validateRenew({ renewCount: 0, extraDays: 7 })).not.toThrow();
    expect(() => validateRenew({ renewCount: 1, extraDays: 14 })).not.toThrow();
  });
  it('từ chối lần thứ 3', () => {
    expect(() => validateRenew({ renewCount: 2, extraDays: 7 })).toThrow('Đã gia hạn tối đa 2 lần');
  });
  it('từ chối số ngày ngoài 1–14', () => {
    expect(() => validateRenew({ renewCount: 0, extraDays: 0 })).toThrow('Số ngày gia hạn phải từ 1 đến 14');
    expect(() => validateRenew({ renewCount: 0, extraDays: 15 })).toThrow('Số ngày gia hạn phải từ 1 đến 14');
  });
});
