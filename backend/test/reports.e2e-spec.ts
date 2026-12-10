import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication } from '@nestjs/common';
import { getDataSourceToken } from '@nestjs/typeorm';
import request from 'supertest';
import * as ExcelJS from 'exceljs';
import { AppModule } from '../src/app.module';

describe('Reports API (Integration)', () => {
  let app: INestApplication;

  const sampleRows = [
    {
      id: 1,
      title: 'Lap trinh NestJS',
      isbn: '123456',
      author: 'Nguyen Van A',
      publisher: 'NXB Test',
      publication_year: 2024,
      quantity: 10,
      price: 50000,
      description: 'Sach test',
      created_at: new Date('2026-01-01T00:00:00Z'),
    },
  ];

  const mockDataSource = {
    query: jest.fn().mockResolvedValue(sampleRows),
  };

  // Nhan du lieu nhi phan (xlsx, pdf) thanh Buffer
  const binaryParser = (res: any, callback: any) => {
    const chunks: Buffer[] = [];
    res.on('data', (chunk: Buffer) => chunks.push(chunk));
    res.on('end', () => callback(null, Buffer.concat(chunks)));
  };

  beforeAll(async () => {
    const moduleFixture: TestingModule =
      await Test.createTestingModule({
        imports: [AppModule],
      })
        .overrideProvider(getDataSourceToken())
        .useValue(mockDataSource)
        .compile();

    app = moduleFixture.createNestApplication();
    app.setGlobalPrefix('api');
    await app.init();
  });

  beforeEach(() => {
    mockDataSource.query.mockClear();
    mockDataSource.query.mockResolvedValue(sampleRows);
  });

  afterAll(async () => {
    await app.close();
  });

  it('GET /api/reports/books/excel - xuat Excel thanh cong', async () => {
    const response = await request(app.getHttpServer())
      .get('/api/reports/books/excel')
      .buffer(true)
      .parse(binaryParser)
      .expect(200);

    expect(response.headers['content-type']).toContain(
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    );
    expect(response.headers['content-disposition']).toContain(
      'books-report.xlsx',
    );
    expect(Buffer.isBuffer(response.body)).toBe(true);

    // Mo lai file xlsx de kiem tra noi dung
    const workbook = new ExcelJS.Workbook();
    await workbook.xlsx.load(response.body as never);
    const worksheet = workbook.getWorksheet('Danh sach sach');

    expect(worksheet).toBeDefined();
    expect(worksheet!.rowCount).toBe(2); // 1 dong tieu de + 1 dong du lieu
    expect(worksheet!.getRow(2).getCell(2).value).toBe(
      'Lap trinh NestJS',
    );

    expect(mockDataSource.query).toHaveBeenCalledTimes(1);
    expect(mockDataSource.query.mock.calls[0][0]).toContain(
      'books_import_temp',
    );
  });

  it('GET /api/reports/books/pdf - xuat PDF thanh cong', async () => {
    const response = await request(app.getHttpServer())
      .get('/api/reports/books/pdf')
      .buffer(true)
      .parse(binaryParser)
      .expect(200);

    expect(response.headers['content-type']).toContain(
      'application/pdf',
    );
    expect(response.headers['content-disposition']).toContain(
      'books-report.pdf',
    );
    expect(Buffer.isBuffer(response.body)).toBe(true);
    expect(response.body.length).toBeGreaterThan(500);
    expect(response.body.subarray(0, 5).toString()).toBe('%PDF-');

    expect(mockDataSource.query).toHaveBeenCalledTimes(1);
  });

  it('GET /api/reports/books/excel - van xuat duoc khi bang rong', async () => {
    mockDataSource.query.mockResolvedValue([]);

    const response = await request(app.getHttpServer())
      .get('/api/reports/books/excel')
      .buffer(true)
      .parse(binaryParser)
      .expect(200);

    const workbook = new ExcelJS.Workbook();
    await workbook.xlsx.load(response.body as never);
    expect(workbook.getWorksheet('Danh sach sach')!.rowCount).toBe(1);
  });
});