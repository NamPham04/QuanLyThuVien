
import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication } from '@nestjs/common';
import { getDataSourceToken } from '@nestjs/typeorm';
import request from 'supertest';
import { AppModule } from '../src/app.module';

describe('Books Import API (Integration)', () => {
  let app: INestApplication;

  const mockDataSource = {
    query: jest.fn().mockResolvedValue([]),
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
    mockDataSource.query.mockResolvedValue([]);
  });

  afterAll(async () => {
    await app.close();
  });

  it('POST /api/books/import - import CSV thành công', async () => {
    const csvContent =
      'Tên sách,ISBN,Tác giả,Số lượng\n' +
      'Lap trinh NestJS,123456,Nguyen Van A,10';

    const response = await request(app.getHttpServer())
      .post('/api/books/import')
      .attach('file', Buffer.from(csvContent, 'utf8'), {
        filename: 'books.csv',
        contentType: 'text/csv',
      })
      .expect(201);

    expect(response.body.success).toBe(true);
    expect(response.body.imported).toBe(1);
    expect(response.body.totalRows).toBe(1);

    expect(mockDataSource.query).toHaveBeenCalledTimes(1);
    expect(mockDataSource.query.mock.calls[0][1][0])
      .toBe('Lap trinh NestJS');
  });

  it('POST /api/books/import - từ chối file sai định dạng', async () => {
    const response = await request(app.getHttpServer())
      .post('/api/books/import')
      .attach('file', Buffer.from('test'), {
        filename: 'books.txt',
        contentType: 'text/plain',
      })
      .expect(400);

    expect(response.body.statusCode).toBe(400);
expect(response.body.message).toContain(
  'Chỉ chấp nhận file XLSX, XLS hoặc CSV',
);
expect(mockDataSource.query).not.toHaveBeenCalled();
  });
});
