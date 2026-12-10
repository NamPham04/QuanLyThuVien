import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication } from '@nestjs/common';
import { getDataSourceToken } from '@nestjs/typeorm';
import request from 'supertest';
import { AppModule } from '../src/app.module';

describe('Health API (Integration)', () => {
  let app: INestApplication;

  const mockDataSource = {
    query: jest.fn(),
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
    mockDataSource.query.mockReset();
  });

  afterAll(async () => {
    await app.close();
  });

  it('GET /api/health - database connected', async () => {
    mockDataSource.query.mockResolvedValue([
      { databaseName: 'LibraryManagement' },
    ]);

    const response = await request(app.getHttpServer())
      .get('/api/health')
      .expect(200);

    expect(response.body.status).toBe('success');
    expect(response.body.database).toBe('LibraryManagement');
    expect(mockDataSource.query).toHaveBeenCalledTimes(1);
  });

  it('GET /api/health - database connection failed', async () => {
    mockDataSource.query.mockRejectedValue(new Error('connection lost'));

    const response = await request(app.getHttpServer())
      .get('/api/health')
      .expect(200);

    expect(response.body.status).toBe('error');
    expect(response.body.message).toBe('Database connection failed');
  });
});