
import { Injectable } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import * as ExcelJS from 'exceljs';
import PDFDocument from 'pdfkit';
import { PassThrough } from 'stream';
import { join } from 'path';

@Injectable()
export class ReportsService {
  constructor(
    @InjectDataSource()
    private readonly dataSource: DataSource,
  ) {}

  // Xuất danh sách sách ra Excel
  async exportBooksToExcel(): Promise<Buffer> {
    const rows = await this.dataSource.query(`
      SELECT
        id,
        title,
        isbn,
        author,
        publisher,
        publication_year,
        quantity,
        price,
        description,
        created_at
      FROM dbo.books_import_temp
      ORDER BY id ASC
    `);

    const workbook = new ExcelJS.Workbook();
    const worksheet = workbook.addWorksheet('Danh sach sach');

    worksheet.columns = [
      { header: 'ID', key: 'id', width: 8 },
      { header: 'Tên sách', key: 'title', width: 30 },
      { header: 'ISBN', key: 'isbn', width: 20 },
      { header: 'Tác giả', key: 'author', width: 25 },
      { header: 'Nhà xuất bản', key: 'publisher', width: 25 },
      { header: 'Năm xuất bản', key: 'publication_year', width: 15 },
      { header: 'Số lượng', key: 'quantity', width: 12 },
      { header: 'Giá', key: 'price', width: 15 },
      { header: 'Mô tả', key: 'description', width: 35 },
      { header: 'Ngày tạo', key: 'created_at', width: 22 },
    ];

    worksheet.addRows(rows);
    worksheet.getRow(1).font = { bold: true };
    worksheet.views = [{ state: 'frozen', ySplit: 1 }];

    const buffer = await workbook.xlsx.writeBuffer();
    return Buffer.from(buffer);
  }

  // Xuất danh sách sách ra PDF
  async exportBooksToPdf(): Promise<Buffer> {
    const rows = await this.dataSource.query(`
      SELECT
        id,
        title,
        isbn,
        author,
        publisher,
        publication_year,
        quantity,
        price
      FROM dbo.books_import_temp
      ORDER BY id ASC
    `);

    return new Promise((resolve, reject) => {
      const doc = new PDFDocument({
        size: 'A4',
        layout: 'landscape',
        margin: 40,
      });

      const stream = new PassThrough();
      const chunks: Buffer[] = [];

      stream.on('data', (chunk: Buffer) => {
        chunks.push(chunk);
      });

      stream.on('end', () => {
        resolve(Buffer.concat(chunks));
      });

      stream.on('error', reject);
      doc.on('error', reject);

      doc.pipe(stream);

        doc.registerFont(
        'Arial',
        join(process.env.WINDIR || 'C:\\Windows', 'Fonts', 'arial.ttf'),
        );

        doc.font('Arial');

      doc.fontSize(18).text('BÁO CÁO DANH SÁCH SÁCH', {
        align: 'center',
      });

      doc.moveDown();
      doc.fontSize(9);

        const columns = [
        { label: 'ID', x: 40, width: 30 },
        { label: 'Tên sách', x: 75, width: 150 },
        { label: 'ISBN', x: 230, width: 105 },
        { label: 'Tác giả', x: 340, width: 105 },
        { label: 'Nhà xuất bản', x: 450, width: 110 },
        { label: 'Năm XB', x: 565, width: 55 },
        { label: 'Số lượng', x: 625, width: 55 },
        { label: 'Giá', x: 685, width: 65 },
        ];

      let y = 100;

      for (const column of columns) {
        doc.text(column.label, column.x, y, {
          width: column.width,
        });
      }

      y += 25;

      for (const row of rows) {
        if (y > 520) {
          doc.addPage();
          y = 50;
        }

        const values = [
          row.id,
          row.title,
          row.isbn || '',
          row.author || '',
          row.publisher || '',
          row.publication_year || '',
          row.quantity,
          row.price ?? '',
        ];

        columns.forEach((column, index) => {
          doc.text(String(values[index]), column.x, y, {
            width: column.width,
            height: 35,
            ellipsis: true,
          });
        });

        y += 35;
      }

      doc.end();
    });
  }
}
