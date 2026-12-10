import { Body, Controller, Get, Param, ParseIntPipe, Post, Query, Req, UseGuards } from '@nestjs/common';
import { AuthGuard } from '../common/auth/auth.guard';
import { Roles, STAFF } from '../common/auth/roles.decorator';
import { LoansService } from './loans.service';

@UseGuards(AuthGuard)
@Roles(...STAFF)
@Controller()
export class LoansController {
  constructor(private readonly svc: LoansService) {}

  @Post('borrows') create(@Body() b: any, @Req() req: any) { return this.svc.create(b, req.user.id); }
  @Get('borrows') list(@Query() q: any) { return this.svc.list(q); }
  @Get('borrows/:id') get(@Param('id', ParseIntPipe) id: number) { return this.svc.get(id); }
  @Post('borrows/details/:detailId/return')
  returnBook(@Param('detailId', ParseIntPipe) id: number, @Body() b: any) { return this.svc.returnBook(id, b?.condition); }
  @Post('borrows/:id/renew')
  renew(@Param('id', ParseIntPipe) id: number, @Body() b: any) { return this.svc.renew(id, b?.extra_days); }

  @Get('fines') fines(@Query() q: any) { return this.svc.listFines(q); }
  @Post('fines/:id/pay') pay(@Param('id', ParseIntPipe) id: number) { return this.svc.payFine(id); }
}
