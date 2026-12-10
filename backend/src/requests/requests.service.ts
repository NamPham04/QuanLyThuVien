import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import { mapDbError } from '../common/db-errors';
import { LoansService } from '../loans/loans.service';

const pad = (n: number) => String(n).padStart(2, '0');
/** Hôm nay + days ngày, dạng YYYY-MM-DD (LoansService.create nhận hạn trả theo định dạng này). */
export function dueDateFromDays(days: number, from = new Date()): string {
  const d = new Date(from.getFullYear(), from.getMonth(), from.getDate() + days);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/** Yêu cầu mượn sách: độc giả gửi, thủ thư duyệt (duyệt = lập phiếu qua LoansService/sp_borrow_books). */
@Injectable()
export class RequestsService {
  constructor(
    @InjectDataSource() private readonly db: DataSource,
    private readonly loans: LoansService,
  ) {}

  /** Tìm thẻ của tài khoản; nếu chưa nối thì thử nối theo email (thẻ do thủ thư cấp bằng đúng email đăng ký). */
  private async readerOf(userId: number): Promise<number> {
    let r = await this.db.query(`SELECT reader_id FROM dbo.readers WHERE user_id=@0`, [userId]);
    if (!r[0]) {
      await this.db.query(
        `UPDATE rd SET rd.user_id = u.user_id
           FROM dbo.readers rd JOIN dbo.users u ON LOWER(u.email) = LOWER(rd.email)
          WHERE u.user_id=@0 AND rd.user_id IS NULL
            AND NOT EXISTS (SELECT 1 FROM dbo.readers x WHERE x.user_id = u.user_id)`, [userId]);
      r = await this.db.query(`SELECT reader_id FROM dbo.readers WHERE user_id=@0`, [userId]);
    }
    if (!r[0]) throw new BadRequestException('Tài khoản chưa có thẻ thư viện. Hãy nhờ thủ thư cấp thẻ bằng đúng email bạn đã đăng ký.');
    return r[0].reader_id;
  }

  async create(userId: number, body: any) {
    const bookId = Number(body?.book_id);
    const days = Number(body?.days);
    if (!Number.isInteger(bookId) || bookId < 1) throw new BadRequestException('Thiếu mã sách');
    if (!Number.isInteger(days) || days < 1 || days > 30) throw new BadRequestException('Số ngày mượn phải từ 1 đến 30');
    const readerId = await this.readerOf(userId);
    const b = await this.db.query(`SELECT title, available_copies, is_deleted FROM dbo.books WHERE book_id=@0`, [bookId]);
    if (!b[0] || b[0].is_deleted) throw new NotFoundException('Không tìm thấy sách');
    if (b[0].available_copies < 1) throw new BadRequestException('Sách này hiện đã hết, chưa thể gửi yêu cầu mượn');
    try {
      const r = await this.db.query(
        `INSERT INTO dbo.borrow_requests (reader_id, book_id, days) OUTPUT inserted.request_id AS id VALUES (@0,@1,@2)`,
        [readerId, bookId, days]);
      return { id: r[0].id, status: 'pending' };
    } catch (e: any) {
      const n = (e?.driverError ?? e?.originalError ?? e)?.number ?? e?.number;
      if (n === 2601 || n === 2627) throw new ConflictException('Bạn đã có yêu cầu đang chờ duyệt cho cuốn này');
      mapDbError(e);
    }
  }

  async listMine(userId: number) {
    const data = await this.db.query(
      `SELECT q.request_id AS id, q.book_id, b.title, q.days, q.status, q.reject_reason, q.slip_id, q.created_at
         FROM dbo.borrow_requests q
         JOIN dbo.books b ON b.book_id = q.book_id
         JOIN dbo.readers r ON r.reader_id = q.reader_id
        WHERE r.user_id=@0 ORDER BY q.request_id DESC`, [userId]);
    return { data };
  }

  async cancel(userId: number, id: number) {
    const r = await this.db.query(
      `UPDATE q SET q.status='cancelled'
         FROM dbo.borrow_requests q JOIN dbo.readers r ON r.reader_id = q.reader_id
        WHERE q.request_id=@0 AND r.user_id=@1 AND q.status='pending'; SELECT @@ROWCOUNT AS n;`, [id, userId]);
    if (!r[0]?.n) throw new NotFoundException('Không tìm thấy yêu cầu đang chờ của bạn');
    return { id, status: 'cancelled' };
  }

  async listAll(status?: string) {
    const st = ['pending', 'approved', 'rejected', 'cancelled'].includes(String(status)) ? String(status) : null;
    const data = await this.db.query(
      `SELECT q.request_id AS id, q.book_id, b.title, b.available_copies, q.days, q.status, q.reject_reason, q.slip_id, q.created_at,
              r.reader_id, r.card_number, r.full_name AS reader_name
         FROM dbo.borrow_requests q
         JOIN dbo.books b ON b.book_id = q.book_id
         JOIN dbo.readers r ON r.reader_id = q.reader_id
        WHERE (@0 IS NULL OR q.status=@0) ORDER BY q.request_id DESC`, [st]);
    return { data };
  }

  /** Duyệt = giành quyền xử lý (pending→approved) rồi lập phiếu; nếu lập phiếu lỗi thì trả về pending. */
  async approve(id: number, staffId: number) {
    const c = await this.db.query(
      `UPDATE dbo.borrow_requests SET status='approved', handled_by=@1, handled_at=SYSDATETIME()
        WHERE request_id=@0 AND status='pending'; SELECT @@ROWCOUNT AS n;`, [id, staffId]);
    if (!c[0]?.n) throw new ConflictException('Yêu cầu không còn ở trạng thái chờ duyệt');
    const q = (await this.db.query(`SELECT reader_id, book_id, days FROM dbo.borrow_requests WHERE request_id=@0`, [id]))[0];
    try {
      const slip = await this.loans.create({ reader_id: q.reader_id, book_ids: [q.book_id], due_date: dueDateFromDays(q.days) }, staffId);
      await this.db.query(`UPDATE dbo.borrow_requests SET slip_id=@1 WHERE request_id=@0`, [id, slip.slip_id]);
      return { id, status: 'approved', slip_id: slip.slip_id };
    } catch (e) {
      await this.db.query(`UPDATE dbo.borrow_requests SET status='pending', handled_by=NULL, handled_at=NULL WHERE request_id=@0`, [id]);
      throw e; // thông báo tiếng Việt của trigger/procedure (hết sách, nợ phạt, thẻ hết hạn...) được trả nguyên văn
    }
  }

  async reject(id: number, staffId: number, reason?: string) {
    const text = String(reason ?? '').trim().slice(0, 255) || null;
    const r = await this.db.query(
      `UPDATE dbo.borrow_requests SET status='rejected', reject_reason=@1, handled_by=@2, handled_at=SYSDATETIME()
        WHERE request_id=@0 AND status='pending'; SELECT @@ROWCOUNT AS n;`, [id, text, staffId]);
    if (!r[0]?.n) throw new ConflictException('Yêu cầu không còn ở trạng thái chờ duyệt');
    return { id, status: 'rejected' };
  }
}
