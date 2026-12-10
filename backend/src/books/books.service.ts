import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import { escapeLike, mapDbError, pageParams } from '../common/db-errors';

/** Cột trả về theo hợp đồng của frontend: id, year, quantity, author_id (tác giả đầu tiên)... */
const SELECT = `
  b.book_id AS id, b.title, b.isbn, b.publish_year AS year, b.price, b.description,
  b.total_copies AS quantity, b.available_copies, ISNULL(b.cover_image, '') AS cover,
  b.category_id, c.name AS category_name, b.publisher_id, p.name AS publisher_name,
  a.author_id, a.full_name AS author_name`;
const FROM = `
  FROM dbo.books b
  JOIN dbo.categories c ON c.category_id = b.category_id
  JOIN dbo.publishers p ON p.publisher_id = b.publisher_id
  OUTER APPLY (SELECT TOP 1 x.author_id, x.full_name FROM dbo.book_authors ba
               JOIN dbo.authors x ON x.author_id = ba.author_id
               WHERE ba.book_id = b.book_id ORDER BY ba.author_id) a`;

const SORTABLE: Record<string, string> = {
  title: 'b.title', year: 'b.publish_year', quantity: 'b.total_copies',
  available_copies: 'b.available_copies', id: 'b.book_id', created_at: 'b.created_at',
};

@Injectable()
export class BooksService {
  constructor(@InjectDataSource() private readonly db: DataSource) {}

  async list(q: any) {
    const { page, limit, offset } = pageParams(q);
    const where = ['b.is_deleted = 0'];
    const params: any[] = [];
    if (q.search) {
      params.push(`%${escapeLike(String(q.search))}%`);
      where.push(`(b.title LIKE @${params.length - 1} ESCAPE '\\' OR b.isbn LIKE @${params.length - 1} ESCAPE '\\'
        OR EXISTS (SELECT 1 FROM dbo.book_authors ba JOIN dbo.authors x ON x.author_id = ba.author_id
                   WHERE ba.book_id = b.book_id AND x.full_name LIKE @${params.length - 1} ESCAPE '\\'))`);
    }
    for (const [key, col] of [['category_id', 'b.category_id'], ['publisher_id', 'b.publisher_id']] as const) {
      if (q[key]) { params.push(Number(q[key])); where.push(`${col} = @${params.length - 1}`); }
    }
    const sortKey = String(q.sort || 'title');
    const desc = sortKey.startsWith('-');
    const col = SORTABLE[desc ? sortKey.slice(1) : sortKey] ?? 'b.title'; // whitelist, chống SQL injection
    const w = `WHERE ${where.join(' AND ')}`;
    const [{ total }] = await this.db.query(`SELECT COUNT(*) AS total ${FROM} ${w}`, params);
    const data = await this.db.query(
      `SELECT ${SELECT} ${FROM} ${w} ORDER BY ${col} ${desc ? 'DESC' : 'ASC'}, b.book_id
       OFFSET ${offset} ROWS FETCH NEXT ${limit} ROWS ONLY`, params);
    return { data, total, page, limit };
  }

  async get(id: number) {
    const rows = await this.db.query(`SELECT ${SELECT} ${FROM} WHERE b.book_id = @0 AND b.is_deleted = 0`, [id]);
    if (!rows[0]) throw new NotFoundException('Không tìm thấy sách');
    return rows[0];
  }

  private parse(b: any) {
    const title = String(b.title ?? '').trim();
    const quantity = Number(b.quantity);
    if (!title) throw new BadRequestException('Tên sách không được để trống');
    if (!b.author_id || !b.category_id || !b.publisher_id) throw new BadRequestException('Cần chọn tác giả, thể loại và nhà xuất bản');
    if (!Number.isInteger(quantity) || quantity < 0) throw new BadRequestException('Số lượng phải là số nguyên không âm');
    const year = b.year ? Number(b.year) : null;
    if (year !== null && (!Number.isInteger(year) || year < 1000 || year > 2100)) throw new BadRequestException('Năm xuất bản không hợp lệ');
    return {
      title, quantity, year,
      isbn: String(b.isbn ?? '').trim() || null,
      price: Number(b.price) || 0,
      description: b.description ?? null,
      cover: String(b.cover ?? '').trim() || null,
      authorId: Number(b.author_id), categoryId: Number(b.category_id), publisherId: Number(b.publisher_id),
    };
  }

  async create(body: any) {
    const v = this.parse(body);
    try {
      const id = await this.db.transaction(async (m) => {
        const r = await m.query(
          `INSERT INTO dbo.books (isbn, title, category_id, publisher_id, publish_year, price, total_copies, available_copies, cover_image, description)
           OUTPUT inserted.book_id AS id VALUES (@0,@1,@2,@3,@4,@5,@6,@6,@7,@8)`,
          [v.isbn, v.title, v.categoryId, v.publisherId, v.year, v.price, v.quantity, v.cover, v.description]);
        await m.query(`INSERT INTO dbo.book_authors (book_id, author_id) VALUES (@0,@1)`, [r[0].id, v.authorId]);
        return r[0].id;
      });
      return this.get(id);
    } catch (e) { mapDbError(e); }
  }

  /** Đổi số lượng tổng → available_copies đổi theo cùng mức; không cho thấp hơn số đang cho mượn. */
  async update(id: number, body: any) {
    const v = this.parse(body);
    const cur = await this.get(id);
    const borrowed = cur.quantity - cur.available_copies;
    if (v.quantity < borrowed) throw new ConflictException(`Không thể đặt số lượng thấp hơn số sách đang cho mượn (${borrowed})`);
    try {
      await this.db.transaction(async (m) => {
        await m.query(
          `UPDATE dbo.books SET isbn=@0, title=@1, category_id=@2, publisher_id=@3, publish_year=@4, price=@5,
             total_copies=@6, available_copies=@6-@7, cover_image=@8, description=@9, updated_at=SYSDATETIME()
           WHERE book_id=@10`,
          [v.isbn, v.title, v.categoryId, v.publisherId, v.year, v.price, v.quantity, borrowed, v.cover, v.description, id]);
        await m.query(`DELETE FROM dbo.book_authors WHERE book_id=@0`, [id]);
        await m.query(`INSERT INTO dbo.book_authors (book_id, author_id) VALUES (@0,@1)`, [id, v.authorId]);
      });
    } catch (e) { mapDbError(e); }
    return this.get(id);
  }

  /** Xóa mềm; chặn nếu còn bản đang cho mượn. */
  async remove(id: number) {
    await this.get(id);
    const [{ n }] = await this.db.query(`SELECT COUNT(*) AS n FROM dbo.borrow_details WHERE book_id=@0 AND returned_date IS NULL`, [id]);
    if (n > 0) throw new ConflictException('Không thể xóa: sách đang được mượn');
    await this.db.query(`UPDATE dbo.books SET is_deleted=1, updated_at=SYSDATETIME() WHERE book_id=@0`, [id]);
    return {};
  }

  /**
   * Nhập hàng loạt từ JSON (frontend đã đọc + kiểm tra file). Tạo sách thật trong bảng books,
   * tự tạo tác giả/thể loại/NXB nếu chưa có. Toàn bộ trong 1 transaction: lỗi 1 dòng → không dòng nào được lưu.
   * (Khác với POST /books/import của Người 1: endpoint đó chỉ ghi vào bảng tạm books_import_temp để xuất báo cáo.)
   */
  async importRows(rows: any[]) {
    if (!Array.isArray(rows) || !rows.length) throw new BadRequestException('File không có sách hợp lệ');
    if (rows.length > 1000) throw new BadRequestException('Tối đa 1000 dòng mỗi lần nhập');
    try {
      await this.db.transaction(async (m) => {
        const findOrCreate = async (table: string, pk: string, col: string, name: unknown) => {
          const v = String(name ?? '').trim();
          if (!v) return null;
          const f = await m.query(`SELECT ${pk} AS id FROM dbo.${table} WHERE ${col} = @0`, [v]);
          if (f[0]) return f[0].id as number;
          const c = await m.query(`INSERT INTO dbo.${table} (${col}) OUTPUT inserted.${pk} AS id VALUES (@0)`, [v]);
          return c[0].id as number;
        };
        for (const [i, r] of rows.entries()) {
          const title = String(r.title ?? '').trim();
          const quantity = Number(r.quantity ?? 0);
          if (!title || !Number.isInteger(quantity) || quantity < 0) throw new BadRequestException(`Dòng ${i + 1}: tên sách hoặc số lượng không hợp lệ`);
          const isbn = String(r.isbn ?? '').trim() || null;
          if (isbn) {
            const d = await m.query(`SELECT 1 AS x FROM dbo.books WHERE isbn = @0 AND is_deleted = 0`, [isbn]);
            if (d[0]) throw new ConflictException(`ISBN ${isbn} đã tồn tại trong thư viện`);
          }
          const authorId = await findOrCreate('authors', 'author_id', 'full_name', r.author);
          const categoryId = await findOrCreate('categories', 'category_id', 'name', r.category);
          const publisherId = await findOrCreate('publishers', 'publisher_id', 'name', r.publisher);
          if (!authorId || !categoryId || !publisherId) throw new BadRequestException(`Dòng ${i + 1}: thiếu tác giả, thể loại hoặc nhà xuất bản`);
          const year = r.year ? Number(r.year) : null;
          const ins = await m.query(
            `INSERT INTO dbo.books (isbn, title, category_id, publisher_id, publish_year, total_copies, available_copies)
             OUTPUT inserted.book_id AS id VALUES (@0,@1,@2,@3,@4,@5,@5)`,
            [isbn, title, categoryId, publisherId, year, quantity]);
          await m.query(`INSERT INTO dbo.book_authors (book_id, author_id) VALUES (@0,@1)`, [ins[0].id, authorId]);
        }
      });
    } catch (e) { mapDbError(e); }
    return { imported: rows.length };
  }
}
