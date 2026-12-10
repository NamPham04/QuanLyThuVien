  import { Controller, Get } from '@nestjs/common';
  import { InjectDataSource } from '@nestjs/typeorm';
  import { DataSource } from 'typeorm';

  @Controller('health')
  export class HealthController {
    constructor(
      @InjectDataSource()
      private readonly dataSource: DataSource,
    ) {}

    @Get()
    async checkDatabase() {
      try {
        const result = await this.dataSource.query(
          'SELECT DB_NAME() AS databaseName',
        );

        return {
          status: 'success',
          message: 'Backend connected to SQL Server',
          database: result[0].databaseName,
        };
      } catch {
        return {
          status: 'error',
          message: 'Database connection failed',
        };
      }
    }
  }