import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import { mapDbError, pageParams } from '../common/db-errors';

/** Yêu cầu mượn: độc giả gửi yêu cầu, nhân viên duyệt và tạo phiếu mượn. */
@Injectable()
export class ReservationsService {
  constructor(@InjectDataSource() private readonly db: DataSource) {}

  async create(userId: number, body: any) {
    const bookId = Number(body.book_id);
    if (!Number.isInteger(bookId) || bookId < 1) {
      throw new BadRequestException('Sách không hợp lệ');
    }

    try {
      const requestId = await this.db.transaction(async (manager) => {
        // Tài khoản đăng ký mới chưa chắc đã có thẻ độc giả; tự tạo thẻ liên kết.
        const users = await manager.query(
          `SELECT user_id, full_name, email FROM dbo.users WHERE user_id=@0 AND is_active=1`,
          [userId],
        );
        if (!users[0]) throw new NotFoundException('Không tìm thấy tài khoản độc giả');

        await manager.query(
          `IF NOT EXISTS (SELECT 1 FROM dbo.readers WHERE user_id=@0)
           BEGIN
             INSERT INTO dbo.readers
               (user_id, card_number, full_name, email, card_issued_date, card_expiry_date, status)
             VALUES
               (@0, CONCAT(N'AUTO-', @0), @1, @2, CAST(GETDATE() AS DATE),
                       DATEADD(YEAR, 5, CAST(GETDATE() AS DATE)), 'active');
           END`,
          [userId, users[0].full_name, users[0].email],
        );

        const readers = await manager.query(
          `SELECT reader_id, status, card_expiry_date FROM dbo.readers WHERE user_id=@0`,
          [userId],
        );
        const reader = readers[0];
        if (!reader || reader.status !== 'active' || new Date(reader.card_expiry_date) < new Date()) {
          throw new BadRequestException('Thẻ độc giả không hoạt động hoặc đã hết hạn');
        }

        const books = await manager.query(
          `SELECT book_id, available_copies FROM dbo.books WHERE book_id=@0 AND is_deleted=0`,
          [bookId],
        );
        if (!books[0]) throw new NotFoundException('Không tìm thấy sách');
        if (Number(books[0].available_copies) < 1) {
          throw new BadRequestException('Sách hiện đã hết, không thể gửi yêu cầu');
        }

        const pending = await manager.query(
          `SELECT request_id FROM dbo.borrow_requests
            WHERE user_id=@0 AND book_id=@1 AND status='pending'`,
          [userId, bookId],
        );
        if (pending[0]) throw new ConflictException('Bạn đã gửi yêu cầu mượn sách này và đang chờ duyệt');

        const inserted = await manager.query(
          `INSERT INTO dbo.borrow_requests (user_id, reader_id, book_id, note)
           OUTPUT inserted.request_id AS request_id
           VALUES (@0, @1, @2, @3)`,
          [userId, reader.reader_id, bookId, body.note ? String(body.note).slice(0, 255) : null],
        );
        return Number(inserted[0].request_id);
      });
      return this.getOne(requestId);
    } catch (e) {
      mapDbError(e);
    }
  }

  async listMine(userId: number, q: any = {}) {
    return this.list({ ...q, user_id: userId });
  }

  async listAll(q: any = {}) {
    return this.list(q);
  }

  private async list(q: any) {
    const { page, limit, offset } = pageParams(q);
    const where: string[] = [];
    const params: any[] = [];
    if (q.user_id) {
      params.push(Number(q.user_id));
      where.push(`br.user_id=@${params.length - 1}`);
    }
    if (q.status) {
      params.push(String(q.status));
      where.push(`br.status=@${params.length - 1}`);
    }
    const w = where.length ? `WHERE ${where.join(' AND ')}` : '';
    const [{ total }] = await this.db.query(
      `SELECT COUNT(*) AS total FROM dbo.borrow_requests br ${w}`,
      params,
    );
    const items = await this.db.query(
      `SELECT br.request_id, br.user_id, br.reader_id, br.book_id, b.title,
              b.cover_image, r.full_name AS reader_name, u.email,
              br.request_date, br.status, br.note, br.slip_id,
              br.processed_at
         FROM dbo.borrow_requests br
         JOIN dbo.books b ON b.book_id=br.book_id
         JOIN dbo.readers r ON r.reader_id=br.reader_id
         JOIN dbo.users u ON u.user_id=br.user_id
         ${w}
        ORDER BY br.request_id DESC
        OFFSET ${offset} ROWS FETCH NEXT ${limit} ROWS ONLY`,
      params,
    );
    return { items, total: Number(total), page, pageSize: limit };
  }

  async getOne(id: number) {
    const rows = await this.db.query(
      `SELECT br.request_id, br.user_id, br.reader_id, br.book_id, b.title,
              r.full_name AS reader_name, u.email, br.request_date, br.status,
              br.note, br.slip_id, br.processed_at
         FROM dbo.borrow_requests br
         JOIN dbo.books b ON b.book_id=br.book_id
         JOIN dbo.readers r ON r.reader_id=br.reader_id
         JOIN dbo.users u ON u.user_id=br.user_id
        WHERE br.request_id=@0`,
      [id],
    );
    if (!rows[0]) throw new NotFoundException('Không tìm thấy yêu cầu mượn');
    return rows[0];
  }

  async cancel(id: number, userId: number) {
    const result = await this.db.query(
      `UPDATE dbo.borrow_requests
          SET status='cancelled', processed_at=SYSDATETIME()
        WHERE request_id=@0 AND user_id=@1 AND status='pending';
       SELECT @@ROWCOUNT AS affected;`,
      [id, userId],
    );
    if (!result?.[0]?.affected) {
      throw new BadRequestException('Không thể hủy: yêu cầu không tồn tại, không thuộc về bạn hoặc đã được xử lý');
    }
    return this.getOne(id);
  }

  async approve(id: number, staffId: number, body: any = {}) {
    const days = Number(body.days ?? 14);
    if (!Number.isInteger(days) || days < 1 || days > 30) {
      throw new BadRequestException('Số ngày mượn phải từ 1 đến 30');
    }

    try {
      await this.db.transaction(async (manager) => {
        const requests = await manager.query(
          `SELECT request_id, reader_id, book_id, status
             FROM dbo.borrow_requests WITH (UPDLOCK, ROWLOCK)
            WHERE request_id=@0`,
          [id],
        );
        const request = requests[0];
        if (!request) throw new NotFoundException('Không tìm thấy yêu cầu mượn');
        if (request.status !== 'pending') throw new ConflictException('Yêu cầu này đã được xử lý');

        // Stored procedure hiện có tự kiểm tra thẻ, nợ phạt, tồn kho và tạo phiếu.
        const result = await manager.query(
          `DECLARE @slip INT;
           EXEC dbo.sp_borrow_books
             @reader_id=@0, @staff_id=@1, @days=@2,
             @book_ids=@3, @slip_id=@slip OUTPUT;
           SELECT @slip AS slip_id;`,
          [Number(request.reader_id), staffId, days, JSON.stringify([Number(request.book_id)])],
        );
        const slipId = Number(result[0].slip_id);
        await manager.query(
          `UPDATE dbo.borrow_requests
              SET status='approved', slip_id=@0, processed_at=SYSDATETIME()
            WHERE request_id=@1 AND status='pending'`,
          [slipId, id],
        );
      });
      return { ...await this.getOne(id), message: 'Đã duyệt yêu cầu và tạo phiếu mượn' };
    } catch (e) {
      mapDbError(e);
    }
  }

  async reject(id: number, body: any = {}) {
    const note = body.reason ? String(body.reason).slice(0, 255) : null;
    const result = await this.db.query(
      `UPDATE dbo.borrow_requests
          SET status='rejected', note=COALESCE(@0, note), processed_at=SYSDATETIME()
        WHERE request_id=@1 AND status='pending';
       SELECT @@ROWCOUNT AS affected;`,
      [note, id],
    );
    if (!result?.[0]?.affected) {
      throw new BadRequestException('Không thể từ chối: yêu cầu không tồn tại hoặc đã được xử lý');
    }
    return this.getOne(id);
  }
}
