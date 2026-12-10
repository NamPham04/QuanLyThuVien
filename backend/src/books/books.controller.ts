import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseIntPipe,
  Post,
  Put,
  Query,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { AuthGuard } from '../common/auth/auth.guard';
import { ADMIN, Roles, STAFF } from '../common/auth/roles.decorator';
import { BooksService } from './books.service';
import { FileInterceptor } from '@nestjs/platform-express';
import { diskStorage, memoryStorage } from 'multer';
import { existsSync, mkdirSync } from 'fs';
import { extname, join } from 'path';
import { randomUUID } from 'crypto';
import { BooksImportService } from './books-import.service';

const uploadDirectory = join(process.cwd(), 'uploads', 'covers');

if (!existsSync(uploadDirectory)) {
  mkdirSync(uploadDirectory, { recursive: true });
}

@UseGuards(AuthGuard)
@Controller('books')
export class BooksController {
  constructor(
    private readonly booksImportService: BooksImportService,
    private readonly books: BooksService,
  ) {}

  @Get() list(@Query() q: any) { return this.books.list(q); }
  @Get(':id') get(@Param('id', ParseIntPipe) id: number) { return this.books.get(id); }
  @Roles(...STAFF) @Post('import-rows') importRows(@Body() b: any) { return this.books.importRows(b?.rows); }
  @Roles(...STAFF) @Post() create(@Body() b: any) { return this.books.create(b); }
  @Roles(...STAFF) @Put(':id') update(@Param('id', ParseIntPipe) id: number, @Body() b: any) { return this.books.update(id, b); }
  @Roles(...ADMIN) @Delete(':id') remove(@Param('id', ParseIntPipe) id: number) { return this.books.remove(id); }

  // Upload ảnh bìa sách
  @Roles(...STAFF)
  @Post('cover')
  @UseInterceptors(
    FileInterceptor('file', {
      storage: diskStorage({
        destination: uploadDirectory,
        filename: (_request, file, callback) => {
          const extension = extname(file.originalname).toLowerCase();
          callback(null, `${randomUUID()}${extension}`);
        },
      }),
      limits: {
        fileSize: 5 * 1024 * 1024,
      },
      fileFilter: (_request, file, callback) => {
        const allowedTypes = [
          'image/jpeg',
          'image/png',
          'image/webp',
        ];

        if (!allowedTypes.includes(file.mimetype)) {
          return callback(
            new BadRequestException(
              'Chỉ chấp nhận ảnh JPG, PNG hoặc WEBP',
            ),
            false,
          );
        }

        callback(null, true);
      },
    }),
  )
  uploadCover(@UploadedFile() file: Express.Multer.File) {
    if (!file) {
      throw new BadRequestException('Bạn chưa chọn ảnh bìa');
    }

    return {
      success: true,
      message: 'Upload ảnh bìa thành công',
      data: {
        filename: file.filename,
        url: `/uploads/covers/${file.filename}`,
      },
    };
  }

  // Import sách từ Excel hoặc CSV
  @Roles(...STAFF)
  @Post('import')
  @UseInterceptors(
    FileInterceptor('file', {
      storage: memoryStorage(),
      limits: {
        fileSize: 10 * 1024 * 1024,
      },
    }),
  )
  importBooks(@UploadedFile() file: Express.Multer.File) {
    return this.booksImportService.importFile(file);
  }
}