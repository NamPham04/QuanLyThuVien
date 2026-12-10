import { Module } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { CrudService } from '../common/crud.service';
import { AuthorsController } from './authors.controller';

@Module({
  controllers: [AuthorsController],
  providers: [
    {
      provide: CrudService,
      inject: [DataSource],
      useFactory: (db: DataSource) =>
        new CrudService(db, {
          table: 'authors', pk: 'author_id', label: 'tác giả',
          fields: { name: 'full_name', bio: 'bio' },
          usageSql: "SELECT COUNT(*) AS n FROM dbo.book_authors WHERE author_id = @0",
        }),
    },
  ],
})
export class AuthorsModule {}
