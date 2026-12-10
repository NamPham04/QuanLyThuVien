
import {
  Controller,
  Get,
  Res,
} from '@nestjs/common';
import type { Response } from 'express';
import { ReportsService } from './reports.service';

@Controller('reports')
export class ReportsController {
  constructor(
    private readonly reportsService: ReportsService,
  ) {}

  // Xuất Excel
  @Get('books/excel')
  async exportBooksToExcel(
    @Res() response: Response,
  ) {
    const buffer =
      await this.reportsService.exportBooksToExcel();

    response.setHeader(
      'Content-Type',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    );

    response.setHeader(
      'Content-Disposition',
      'attachment; filename="books-report.xlsx"',
    );

    response.send(buffer);
  }

  // Xuất PDF
  @Get('books/pdf')
  async exportBooksToPdf(
    @Res() response: Response,
  ) {
    const buffer =
      await this.reportsService.exportBooksToPdf();

    response.setHeader(
      'Content-Type',
      'application/pdf',
    );

    response.setHeader(
      'Content-Disposition',
      'attachment; filename="books-report.pdf"',
    );

    response.send(buffer);
  }
}
