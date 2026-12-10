import { BadRequestException, ConflictException, NotFoundException } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { escapeLike, mapDbError, pageParams } from './db-errors';

export interface CrudConfig {
  table: string;
  pk: string;
  label: string;
  /** field API → cột DB (cột đầu tiên là "name", bắt buộc) */
  fields: Record<string, string>;
  /** SQL đếm số bản ghi đang dùng mục này (tham số @0 = id) */
  usageSql: string;
}

/** CRUD dùng chung cho tác giả / thể loại / NXB. API trả { id, name, ... } theo hợp đồng của frontend. */
export class CrudService {
  constructor(private readonly db: DataSource, private readonly cfg: CrudConfig) {}

  private get select() {
    const cols = Object.entries(this.cfg.fields).map(([k, c]) => `${c} AS ${k}`).join(', ');
    return `${this.cfg.pk} AS id, ${cols}`;
  }

  async list(q: any) {
    const { page, limit, offset } = pageParams(q, 100);
    const nameCol = this.cfg.fields.name;
    const where = q.search ? `WHERE ${nameCol} LIKE @0 ESCAPE '\\'` : '';
    const params = q.search ? [`%${escapeLike(String(q.search))}%`] : [];
    const [{ total }] = await this.db.query(`SELECT COUNT(*) AS total FROM dbo.${this.cfg.table} ${where}`, params);
    const data = await this.db.query(
      `SELECT ${this.select} FROM dbo.${this.cfg.table} ${where}
       ORDER BY ${nameCol} OFFSET ${offset} ROWS FETCH NEXT ${limit} ROWS ONLY`,
      params,
    );
    return { data, total, page, limit };
  }

  async get(id: number) {
    const rows = await this.db.query(`SELECT ${this.select} FROM dbo.${this.cfg.table} WHERE ${this.cfg.pk} = @0`, [id]);
    if (!rows[0]) throw new NotFoundException(`Không tìm thấy ${this.cfg.label}`);
    return rows[0];
  }

  private values(body: any, requireName: boolean) {
    const out: [string, any][] = [];
    for (const [k, col] of Object.entries(this.cfg.fields)) {
      if (body[k] === undefined) continue;
      const v = String(body[k] ?? '').trim();
      if (k === 'name' && !v) throw new BadRequestException('Tên không được để trống');
      out.push([col, v === '' ? null : v]);
    }
    if (requireName && !out.some(([c]) => c === this.cfg.fields.name)) throw new BadRequestException('Tên không được để trống');
    return out;
  }

  async create(body: any) {
    const vals = this.values(body, true);
    try {
      const r = await this.db.query(
        `INSERT INTO dbo.${this.cfg.table} (${vals.map(([c]) => c).join(',')})
         OUTPUT inserted.${this.cfg.pk} AS id VALUES (${vals.map((_, i) => '@' + i).join(',')})`,
        vals.map(([, v]) => v),
      );
      return this.get(r[0].id);
    } catch (e) {
      mapDbError(e);
    }
  }

  async update(id: number, body: any) {
    const vals = this.values(body, false);
    if (!vals.length) throw new BadRequestException('Cần ít nhất 1 trường để cập nhật');
    await this.get(id);
    try {
      await this.db.query(
        `UPDATE dbo.${this.cfg.table} SET ${vals.map(([c], i) => `${c} = @${i}`).join(',')} WHERE ${this.cfg.pk} = @${vals.length}`,
        [...vals.map(([, v]) => v), id],
      );
    } catch (e) {
      mapDbError(e);
    }
    return this.get(id);
  }

  async remove(id: number) {
    await this.get(id);
    const [{ n }] = await this.db.query(this.cfg.usageSql, [id]);
    if (n > 0) throw new ConflictException(`Không thể xóa: ${this.cfg.label} đang được sử dụng`);
    await this.db.query(`DELETE FROM dbo.${this.cfg.table} WHERE ${this.cfg.pk} = @0`, [id]);
    return {};
  }
}
