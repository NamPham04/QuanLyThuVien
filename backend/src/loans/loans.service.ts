import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import { mapDbError, pageParams } from '../common/db-errors';

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

/** Phiếu mượn / trả / gia hạn / phạt. Toàn bộ quy tắc nghiệp vụ nằm ở trigger + stored procedure của library.sql. */
@Injectable()
export class LoansService {
  constructor(@InjectDataSource() private readonly db: DataSource) {}

  /** Frontend gửi due_date (YYYY-MM-DD); sp_borrow_books nhận số ngày (1–30) tính từ hôm nay. */
  private daysUntil(due: string): number {
    if (!DATE_RE.test(due)) throw new BadRequestException('Hạn trả không hợp lệ (định dạng YYYY-MM-DD)');
    const today = new Date(); today.setHours(0, 0, 0, 0);
    const [y, m, d] = due.split('-').map(Number);
    return Math.round((new Date(y, m - 1, d).getTime() - today.getTime()) / 86400000);
  }

  async create(body: any, staffId: number) {
    const readerId = Number(body.reader_id);
    const bookIds: number[] = Array.isArray(body.book_ids) ? [...new Set(body.book_ids.map(Number))] as number[] : [];
    if (!Number.isInteger(readerId) || readerId < 1) throw new BadRequestException('Chưa chọn độc giả');
    if (!bookIds.length || bookIds.some((n) => !Number.isInteger(n) || n < 1)) throw new BadRequestException('Phải chọn ít nhất 1 cuốn sách');
    const days = this.daysUntil(String(body.due_date ?? ''));
    try {
      const r = await this.db.query(
        `DECLARE @s INT; EXEC dbo.sp_borrow_books @reader_id=@0, @staff_id=@1, @days=@2, @book_ids=@3, @slip_id=@s OUTPUT; SELECT @s AS slip_id;`,
        [readerId, staffId, days, JSON.stringify(bookIds)]);
      const slipId = r[0].slip_id; // recordset duy nhất của batch là câu SELECT @s
      return this.get(slipId);
    } catch (e) { mapDbError(e); }
  }

  async list(q: any) {
    const { page, limit, offset } = pageParams(q);
    const where: string[] = [];
    const params: any[] = [];
    if (q.status) { params.push(String(q.status)); where.push(`s.status = @${params.length - 1}`); }
    if (q.reader_id) { params.push(Number(q.reader_id)); where.push(`s.reader_id = @${params.length - 1}`); }
    if (q.overdue === 'true') where.push(`s.status='borrowing' AND s.due_date < CAST(GETDATE() AS DATE)`);
    const w = where.length ? `WHERE ${where.join(' AND ')}` : '';
    const [{ total }] = await this.db.query(`SELECT COUNT(*) AS total FROM dbo.borrow_slips s ${w}`, params);
    const items = await this.db.query(
      `SELECT s.slip_id, s.reader_id, r.full_name AS reader_name, r.card_number, s.borrow_date, s.due_date, s.renew_count, s.status,
              (SELECT COUNT(*) FROM dbo.borrow_details d WHERE d.slip_id = s.slip_id) AS book_count
         FROM dbo.borrow_slips s JOIN dbo.readers r ON r.reader_id = s.reader_id ${w}
        ORDER BY s.slip_id DESC OFFSET ${offset} ROWS FETCH NEXT ${limit} ROWS ONLY`, params);
    return { items, total, page, pageSize: limit };
  }

  async get(slipId: number) {
    const s = await this.db.query(
      `SELECT s.slip_id, s.reader_id, r.full_name AS reader_name, r.card_number, s.staff_id, s.borrow_date, s.due_date,
              s.renew_count, s.status, s.note
         FROM dbo.borrow_slips s JOIN dbo.readers r ON r.reader_id = s.reader_id WHERE s.slip_id=@0`, [slipId]);
    if (!s[0]) throw new NotFoundException('Không tìm thấy phiếu mượn');
    const details = await this.db.query(
      `SELECT d.detail_id, d.book_id, b.title, d.returned_date, d.book_condition
         FROM dbo.borrow_details d JOIN dbo.books b ON b.book_id = d.book_id WHERE d.slip_id=@0 ORDER BY d.detail_id`, [slipId]);
    return { ...s[0], details };
  }

  async returnBook(detailId: number, condition: string) {
    try {
      await this.db.query(`EXEC dbo.sp_return_book @detail_id=@0, @condition=@1`, [detailId, condition]);
    } catch (e) { mapDbError(e); }
    const r = await this.db.query(`SELECT slip_id FROM dbo.borrow_details WHERE detail_id=@0`, [detailId]);
    return this.get(r[0].slip_id);
  }

  async renew(slipId: number, extraDays: number) {
    try {
      await this.db.query(`EXEC dbo.sp_renew_slip @slip_id=@0, @extra_days=@1`, [slipId, Number(extraDays)]);
    } catch (e) { mapDbError(e); }
    return this.get(slipId);
  }

  async listFines(q: any) {
    const { page, limit, offset } = pageParams(q);
    const params: any[] = [];
    let w = '';
    if (q.status) { params.push(String(q.status)); w = 'WHERE f.status = @0'; }
    if (q.reader_id) { params.push(Number(q.reader_id)); w += `${w ? ' AND' : 'WHERE'} f.reader_id = @${params.length - 1}`; }
    const [{ total }] = await this.db.query(`SELECT COUNT(*) AS total FROM dbo.fines f ${w}`, params);
    const items = await this.db.query(
      `SELECT f.fine_id, f.reader_id, r.full_name AS reader_name, f.detail_id, f.reason, f.overdue_days, f.amount, f.status, f.created_at, f.paid_at
         FROM dbo.fines f JOIN dbo.readers r ON r.reader_id = f.reader_id ${w}
        ORDER BY f.fine_id DESC OFFSET ${offset} ROWS FETCH NEXT ${limit} ROWS ONLY`, params);
    return { items, total, page, pageSize: limit };
  }

  async payFine(fineId: number) {
    try {
      await this.db.query(`EXEC dbo.sp_pay_fine @fine_id=@0`, [fineId]);
    } catch (e) { mapDbError(e); }
    return {};
  }
}
