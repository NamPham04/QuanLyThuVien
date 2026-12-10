import { Module } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { CrudService } from '../common/crud.service';
import { PublishersController } from './publishers.controller';

@Module({
  controllers: [PublishersController],
  providers: [
    {
      provide: CrudService,
      inject: [DataSource],
      useFactory: (db: DataSource) =>
        new CrudService(db, {
          table: 'publishers', pk: 'publisher_id', label: 'nhà xuất bản',
          fields: { name: 'name', address: 'address', phone: 'phone' },
          usageSql: "SELECT COUNT(*) AS n FROM dbo.books WHERE publisher_id = @0 AND is_deleted = 0",
        }),
    },
  ],
})
export class PublishersModule {}
