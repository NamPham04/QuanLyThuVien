import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication } from '@nestjs/common';
import { getDataSourceToken } from '@nestjs/typeorm';
import request from 'supertest';
import { existsSync, unlinkSync } from 'fs';
import { join } from 'path';
import { AppModule } from '../src/app.module';

describe('Books Cover Upload API (Integration)', () => {
  let app: INestApplication;
  const uploadedFiles: string[] = [];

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

  afterAll(async () => {
    for (const filename of uploadedFiles) {
      const filePath = join(process.cwd(), 'uploads', 'covers', filename);
      if (existsSync(filePath)) {
        unlinkSync(filePath);
      }
    }
    await app.close();
  });

  it('POST /api/books/cover - upload PNG success', async () => {
    const response = await request(app.getHttpServer())
      .post('/api/books/cover')
      .attach('file', Buffer.from('fake-png-content'), {
        filename: 'cover.png',
        contentType: 'image/png',
      })
      .expect(201);

    expect(response.body.success).toBe(true);
    expect(response.body.data.filename).toMatch(/\.png$/);
    expect(response.body.data.url).toBe(
      `/uploads/covers/${response.body.data.filename}`,
    );

    uploadedFiles.push(response.body.data.filename);

    const savedPath = join(
      process.cwd(),
      'uploads',
      'covers',
      response.body.data.filename,
    );
    expect(existsSync(savedPath)).toBe(true);
  });

  it('POST /api/books/cover - reject wrong file type', async () => {
    const response = await request(app.getHttpServer())
      .post('/api/books/cover')
      .attach('file', Buffer.from('not-an-image'), {
        filename: 'cover.txt',
        contentType: 'text/plain',
      })
      .expect(400);

    expect(response.body.statusCode).toBe(400);
    expect(response.body.message).toContain('JPG, PNG');
  });

  it('POST /api/books/cover - reject file larger than 5 MB', async () => {
    const bigBuffer = Buffer.alloc(5 * 1024 * 1024 + 1);

    const response = await request(app.getHttpServer())
      .post('/api/books/cover')
      .attach('file', bigBuffer, {
        filename: 'big.png',
        contentType: 'image/png',
      })
      .expect(413);

    expect(response.body.statusCode).toBe(413);
  });

  it('POST /api/books/cover - error when no file sent', async () => {
    const response = await request(app.getHttpServer())
      .post('/api/books/cover')
      .expect(400);

    expect(response.body.statusCode).toBe(400);
  });
});
