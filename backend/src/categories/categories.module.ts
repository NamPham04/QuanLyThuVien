import { Module } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { CrudService } from '../common/crud.service';
import { CategoriesController } from './categories.controller';

@Module({
  controllers: [CategoriesController],
  providers: [
    {
      provide: CrudService,
      inject: [DataSource],
      useFactory: (db: DataSource) =>
        new CrudService(db, {
          table: 'categories', pk: 'category_id', label: 'thể loại',
          fields: { name: 'name', description: 'description' },
          usageSql: "SELECT COUNT(*) AS n FROM dbo.books WHERE category_id = @0 AND is_deleted = 0",
        }),
    },
  ],
})
export class CategoriesModule {}
