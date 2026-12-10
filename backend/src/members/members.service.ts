import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import { escapeLike, mapDbError, pageParams } from '../common/db-errors';

const COLS = `reader_id, user_id, card_number, full_name, date_of_birth, email, phone, address,
  card_issued_date, card_expiry_date, status`;

/** Độc giả (bảng readers). API trả { items, total, page, pageSize } cho trang tạo phiếu mượn. */
@Injectable()
export class MembersService {
  constructor(@InjectDataSource() private readonly db: DataSource) {}

  async list(q: any) {
    const { page, limit, offset } = pageParams(q);
    const where: string[] = [];
    const params: any[] = [];
    if (q.q) {
      params.push(`%${escapeLike(String(q.q))}%`);
      where.push(`(full_name LIKE @0 ESCAPE '\\' OR card_number LIKE @0 ESCAPE '\\')`);
    }
    if (q.status) { params.push(String(q.status)); where.push(`status = @${params.length - 1}`); }
    const w = where.length ? `WHERE ${where.join(' AND ')}` : '';
    const [{ total }] = await this.db.query(`SELECT COUNT(*) AS total FROM dbo.readers ${w}`, params);
    const items = await this.db.query(
      `SELECT ${COLS} FROM dbo.readers ${w} ORDER BY full_name OFFSET ${offset} ROWS FETCH NEXT ${limit} ROWS ONLY`, params);
    return { items, total, page, pageSize: limit };
  }

  async get(id: number) {
    const r = await this.db.query(`SELECT ${COLS} FROM dbo.readers WHERE reader_id=@0`, [id]);
    if (!r[0]) throw new NotFoundException('Không tìm thấy độc giả');
    return r[0];
  }

  private parse(b: any, partial: boolean) {
    const out: Record<string, any> = {};
    const str = (k: string, max: number) => {
      if (b[k] === undefined) return;
      const v = String(b[k] ?? '').trim();
      if (v.length > max) throw new BadRequestException(`${k} quá dài`);
      out[k] = v || null;
    };
    str('card_number', 20); str('full_name', 100); str('email', 100); str('phone', 20); str('address', 255);
    for (const k of ['date_of_birth', 'card_issued_date', 'card_expiry_date']) if (b[k] !== undefined) out[k] = b[k] || null;
    if (b.status !== undefined) {
      if (!['active', 'suspended', 'expired'].includes(b.status)) throw new BadRequestException('Trạng thái thẻ không hợp lệ');
      out.status = b.status;
    }
    if (!partial) for (const k of ['card_number', 'full_name', 'card_expiry_date'])
      if (!out[k]) throw new BadRequestException('Cần số thẻ, họ tên và ngày hết hạn thẻ');
    return out;
  }

  async create(body: any) {
    const v = this.parse(body, false);
    const keys = Object.keys(v);
    try {
      const r = await this.db.query(
        `INSERT INTO dbo.readers (${keys.join(',')}) OUTPUT inserted.reader_id AS id VALUES (${keys.map((_, i) => '@' + i).join(',')})`,
        keys.map((k) => v[k]));
      return this.get(r[0].id);
    } catch (e) { mapDbError(e); }
  }

  async update(id: number, body: any) {
    const v = this.parse(body, true);
    const keys = Object.keys(v);
    if (!keys.length) throw new BadRequestException('Cần ít nhất 1 trường để cập nhật');
    await this.get(id);
    try {
      await this.db.query(
        `UPDATE dbo.readers SET ${keys.map((k, i) => `${k}=@${i}`).join(',')}, updated_at=SYSDATETIME() WHERE reader_id=@${keys.length}`,
        [...keys.map((k) => v[k]), id]);
    } catch (e) { mapDbError(e); }
    return this.get(id);
  }

  async remove(id: number) {
    await this.get(id);
    const [{ n }] = await this.db.query(`SELECT COUNT(*) AS n FROM dbo.borrow_slips WHERE reader_id=@0`, [id]);
    if (n > 0) throw new ConflictException('Không thể xóa: độc giả đã có phiếu mượn (hãy đổi trạng thái thẻ)');
    await this.db.query(`DELETE FROM dbo.readers WHERE reader_id=@0`, [id]);
    return {};
  }
}
