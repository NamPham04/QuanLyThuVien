
import {
  Injectable,
  BadRequestException,
} from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import * as XLSX from 'xlsx';
import csv from 'csv-parser';
import { Readable } from 'stream';

@Injectable()
export class BooksImportService {
  constructor(
    @InjectDataSource()
    private readonly dataSource: DataSource,
  ) {}

  async importFile(file: Express.Multer.File) {
    if (!file) {
      throw new BadRequestException('Bạn chưa chọn file');
    }

    const extension = file.originalname
      .split('.')
      .pop()
      ?.toLowerCase();

    let rows: any[] = [];

    // Chuẩn hóa tên cột tiếng Việt và tiếng Anh
    const normalizeHeader = (header: string) => {
      const name = header
        .replace(/^\uFEFF/, '')
        .trim()
        .toLowerCase();

      const aliases: Record<string, string> = {
        'id': 'id',
        'title': 'title',
        'tên sách': 'title',
        'ten sach': 'title',
        'isbn': 'isbn',
        'author': 'author',
        'tác giả': 'author',
        'tac gia': 'author',
        'publisher': 'publisher',
        'nhà xuất bản': 'publisher',
        'nha xuat ban': 'publisher',
        'publication_year': 'publication_year',
        'năm xuất bản': 'publication_year',
        'nam xuat ban': 'publication_year',
        'quantity': 'quantity',
        'số lượng': 'quantity',
        'so luong': 'quantity',
        'price': 'price',
        'giá': 'price',
        'gia': 'price',
        'description': 'description',
        'mô tả': 'description',
        'mo ta': 'description',
        'created_at': 'created_at',
        'ngày tạo': 'created_at',
        'ngay tao': 'created_at',
      };

      return aliases[name] || name;
    };

    if (extension === 'xlsx' || extension === 'xls') {
      const workbook = XLSX.read(file.buffer, {
        type: 'buffer',
      });

      const sheet = workbook.Sheets[workbook.SheetNames[0]];

      rows = XLSX.utils.sheet_to_json(sheet);

      // Chuẩn hóa tên cột Excel
      rows = rows.map((row: any) => {
        const normalized: any = {};

        for (const key of Object.keys(row)) {
          normalized[normalizeHeader(key)] = row[key];
        }

        return normalized;
      });
    } else if (extension === 'csv') {
      rows = await new Promise<any[]>((resolve, reject) => {
        const results: any[] = [];

        Readable.from([file.buffer])
          .pipe(
            csv({
              mapHeaders: ({ header }) =>
                normalizeHeader(header),
            }),
          )
          .on('data', (row: any) => results.push(row))
          .on('end', () => resolve(results))
          .on('error', reject);
      });
    } else {
      throw new BadRequestException(
        'Chỉ chấp nhận file XLSX, XLS hoặc CSV',
      );
    }

    if (rows.length === 0) {
      throw new BadRequestException('File không có dữ liệu');
    }

    const validRows = rows.filter(
      (row) => row.title && String(row.title).trim(),
    );

    if (validRows.length === 0) {
      throw new BadRequestException(
        'Không tìm thấy sách hợp lệ. Cần cột title hoặc Tên sách',
      );
    }

    let imported = 0;

    for (const row of validRows) {
      await this.dataSource.query(
        `INSERT INTO dbo.books_import_temp
        (title, isbn, author, publisher, publication_year,
         quantity, price, description)
        VALUES (@0, @1, @2, @3, @4, @5, @6, @7)`,
        [
          String(row.title).trim(),
          row.isbn || null,
          row.author || null,
          row.publisher || null,
          row.publication_year
            ? Number(row.publication_year)
            : null,
          Number(row.quantity || 0),
          row.price ? Number(row.price) : null,
          row.description || null,
        ],
      );

      imported++;
    }

    return {
      success: true,
      message: 'Import sách thành công',
      totalRows: rows.length,
      imported,
      skipped: rows.length - imported,
    };
  }
}
