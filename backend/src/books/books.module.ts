import { Module } from '@nestjs/common';
import { BooksController } from './books.controller';
import { BooksImportService } from './books-import.service';
import { BooksService } from './books.service';

@Module({
  controllers: [BooksController],
  providers: [BooksImportService, BooksService],
})
export class BooksModule {}