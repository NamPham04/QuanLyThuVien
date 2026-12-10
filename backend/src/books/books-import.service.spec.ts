
import { Test, TestingModule } from '@nestjs/testing';
import { BooksImportService } from './books-import.service';
import { DataSource } from 'typeorm';

describe('BooksImportService', () => {
  let service: BooksImportService;
  let mockDataSource: {
    query: jest.Mock;
  };

  beforeEach(async () => {
    mockDataSource = {
      query: jest.fn().mockResolvedValue([]),
    };

    const module: TestingModule =
      await Test.createTestingModule({
        providers: [
          BooksImportService,
          {
            provide: DataSource,
            useValue: mockDataSource,
          },
        ],
      }).compile();

    service = module.get<BooksImportService>(
      BooksImportService,
    );
  });

  it('phải được khởi tạo', () => {
    expect(service).toBeDefined();
  });

  it('báo lỗi nếu không có file', async () => {
    await expect(
      service.importFile(undefined as any),
    ).rejects.toThrow('Bạn chưa chọn file');
  });

  it('báo lỗi nếu file không đúng định dạng', async () => {
    const file = {
      originalname: 'test.txt',
      buffer: Buffer.from('test'),
    } as Express.Multer.File;

    await expect(
      service.importFile(file),
    ).rejects.toThrow(
      'Chỉ chấp nhận file XLSX, XLS hoặc CSV',
    );
  });

  it('báo lỗi nếu file Excel không có dữ liệu', async () => {
    const XLSX = require('xlsx');

    const workbook = XLSX.utils.book_new();
    const worksheet = XLSX.utils.aoa_to_sheet([]);
    XLSX.utils.book_append_sheet(
      workbook,
      worksheet,
      'Sheet1',
    );

    const buffer = XLSX.write(workbook, {
      type: 'buffer',
      bookType: 'xlsx',
    });

    const file = {
      originalname: 'empty.xlsx',
      buffer,
    } as Express.Multer.File;

    await expect(
      service.importFile(file),
    ).rejects.toThrow('File không có dữ liệu');
  });

  it('import CSV hợp lệ và lưu dữ liệu vào database', async () => {
    const csvContent =
      'Tên sách,ISBN,Tác giả,Số lượng\n' +
      'Lap trinh NestJS,123456,Nguyen Van A,10';

    const file = {
      originalname: 'books.csv',
      buffer: Buffer.from(csvContent, 'utf8'),
    } as Express.Multer.File;

    const result = await service.importFile(file);

    expect(result.success).toBe(true);
    expect(result.totalRows).toBe(1);
    expect(result.imported).toBe(1);
    expect(result.skipped).toBe(0);

    expect(mockDataSource.query).toHaveBeenCalledTimes(1);

    expect(mockDataSource.query).toHaveBeenCalledWith(
      expect.stringContaining('INSERT INTO dbo.books_import_temp'),
      expect.arrayContaining([
        'Lap trinh NestJS',
        '123456',
        'Nguyen Van A',
      ]),
    );
  });

});
