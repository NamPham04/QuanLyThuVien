import { BadRequestException, ConflictException, NotFoundException } from '@nestjs/common';
import { RequestsService, dueDateFromDays } from './requests.service';

// Dùng DataSource và LoansService giả: chạy được mà không cần SQL Server.
function setup() {
  const db = { query: jest.fn() };
  const loans = { create: jest.fn() };
  const svc = new RequestsService(db as any, loans as any);
  return { db, loans, svc };
}

describe('dueDateFromDays', () => {
  it('cộng đúng số ngày, kể cả khi sang tháng mới', () => {
    expect(dueDateFromDays(14, new Date(2026, 11, 10))).toBe('2026-12-24');
    expect(dueDateFromDays(30, new Date(2026, 11, 10))).toBe('2027-01-09');
  });
});

describe('RequestsService.create', () => {
  it('từ chối số ngày ngoài 1–30', async () => {
    const { svc } = setup();
    await expect(svc.create(1, { book_id: 5, days: 0 })).rejects.toThrow('Số ngày mượn phải từ 1 đến 30');
    await expect(svc.create(1, { book_id: 5, days: 31 })).rejects.toThrow('Số ngày mượn phải từ 1 đến 30');
  });

  it('báo rõ khi tài khoản chưa có thẻ thư viện', async () => {
    const { svc, db } = setup();
    db.query.mockResolvedValueOnce([]) // tìm thẻ theo user_id
      .mockResolvedValueOnce([])       // thử nối theo email
      .mockResolvedValueOnce([]);      // tìm lại vẫn không có
    await expect(svc.create(1, { book_id: 5, days: 7 })).rejects.toThrow('chưa có thẻ thư viện');
  });

  it('từ chối khi sách đã hết', async () => {
    const { svc, db } = setup();
    db.query.mockResolvedValueOnce([{ reader_id: 9 }]).mockResolvedValueOnce([{ title: 'A', available_copies: 0, is_deleted: false }]);
    await expect(svc.create(1, { book_id: 5, days: 7 })).rejects.toThrow(BadRequestException);
  });

  it('không tìm thấy sách đã xóa', async () => {
    const { svc, db } = setup();
    db.query.mockResolvedValueOnce([{ reader_id: 9 }]).mockResolvedValueOnce([{ title: 'A', available_copies: 3, is_deleted: true }]);
    await expect(svc.create(1, { book_id: 5, days: 7 })).rejects.toThrow(NotFoundException);
  });

  it('tạo yêu cầu thành công', async () => {
    const { svc, db } = setup();
    db.query.mockResolvedValueOnce([{ reader_id: 9 }])
      .mockResolvedValueOnce([{ title: 'A', available_copies: 3, is_deleted: false }])
      .mockResolvedValueOnce([{ id: 77 }]);
    await expect(svc.create(1, { book_id: 5, days: 7 })).resolves.toEqual({ id: 77, status: 'pending' });
    expect(db.query.mock.calls[2][1]).toEqual([9, 5, 7]);
  });

  it('báo 409 khi đã có yêu cầu đang chờ cho cuốn đó (vi phạm chỉ mục duy nhất)', async () => {
    const { svc, db } = setup();
    db.query.mockResolvedValueOnce([{ reader_id: 9 }])
      .mockResolvedValueOnce([{ title: 'A', available_copies: 3, is_deleted: false }])
      .mockRejectedValueOnce({ driverError: { number: 2601 } });
    await expect(svc.create(1, { book_id: 5, days: 7 })).rejects.toThrow(ConflictException);
  });
});

describe('RequestsService.approve', () => {
  it('lập phiếu với hạn trả đúng và ghi lại slip_id', async () => {
    const { svc, db, loans } = setup();
    db.query.mockResolvedValueOnce([{ n: 1 }])                       // giành quyền xử lý
      .mockResolvedValueOnce([{ reader_id: 9, book_id: 5, days: 7 }]) // đọc yêu cầu
      .mockResolvedValueOnce([]);                                     // ghi slip_id
    loans.create.mockResolvedValue({ slip_id: 123 });
    await expect(svc.approve(4, 2)).resolves.toEqual({ id: 4, status: 'approved', slip_id: 123 });
    const [body, staffId] = loans.create.mock.calls[0];
    expect(body.reader_id).toBe(9);
    expect(body.book_ids).toEqual([5]);
    expect(body.due_date).toBe(dueDateFromDays(7));
    expect(staffId).toBe(2);
  });

  it('khi lập phiếu lỗi (ví dụ hết sách): trả yêu cầu về pending và ném lại thông báo gốc', async () => {
    const { svc, db, loans } = setup();
    db.query.mockResolvedValueOnce([{ n: 1 }]).mockResolvedValueOnce([{ reader_id: 9, book_id: 5, days: 7 }]).mockResolvedValueOnce([]);
    loans.create.mockRejectedValue(new BadRequestException('Sách đã hết'));
    await expect(svc.approve(4, 2)).rejects.toThrow('Sách đã hết');
    expect(String(db.query.mock.calls[2][0])).toContain("status='pending'");
  });

  it('báo 409 khi yêu cầu đã được xử lý bởi người khác', async () => {
    const { svc, db, loans } = setup();
    db.query.mockResolvedValueOnce([{ n: 0 }]);
    await expect(svc.approve(4, 2)).rejects.toThrow(ConflictException);
    expect(loans.create).not.toHaveBeenCalled();
  });
});

describe('RequestsService.reject và cancel', () => {
  it('từ chối lưu lý do (cắt tối đa 255 ký tự)', async () => {
    const { svc, db } = setup();
    db.query.mockResolvedValueOnce([{ n: 1 }]);
    await svc.reject(4, 2, 'x'.repeat(300));
    expect(db.query.mock.calls[0][1][1]).toHaveLength(255);
  });
  it('từ chối yêu cầu không còn pending thì báo 409', async () => {
    const { svc, db } = setup();
    db.query.mockResolvedValueOnce([{ n: 0 }]);
    await expect(svc.reject(4, 2, 'x')).rejects.toThrow(ConflictException);
  });
  it('độc giả chỉ hủy được yêu cầu pending của chính mình', async () => {
    const { svc, db } = setup();
    db.query.mockResolvedValueOnce([{ n: 0 }]);
    await expect(svc.cancel(1, 4)).rejects.toThrow(NotFoundException);
  });
});
