import { Body, Controller, Get, Param, ParseIntPipe, Post, Query, Req, UseGuards } from '@nestjs/common';
import { AuthGuard } from '../common/auth/auth.guard';
import { Roles, STAFF } from '../common/auth/roles.decorator';
import { RequestsService } from './requests.service';

/** Mọi route cần đăng nhập. Độc giả: gửi / xem / hủy. Nhân viên (admin, thủ thư): xem tất cả, duyệt, từ chối. */
@UseGuards(AuthGuard)
@Controller('requests')
export class RequestsController {
  constructor(private readonly svc: RequestsService) {}

  @Post() create(@Body() b: any, @Req() req: any) { return this.svc.create(req.user.id, b); }
  @Get('mine') mine(@Req() req: any) { return this.svc.listMine(req.user.id); }
  @Post(':id/cancel') cancel(@Param('id', ParseIntPipe) id: number, @Req() req: any) { return this.svc.cancel(req.user.id, id); }

  @Roles(...STAFF) @Get() all(@Query('status') status?: string) { return this.svc.listAll(status); }
  @Roles(...STAFF) @Post(':id/approve') approve(@Param('id', ParseIntPipe) id: number, @Req() req: any) { return this.svc.approve(id, req.user.id); }
  @Roles(...STAFF) @Post(':id/reject') reject(@Param('id', ParseIntPipe) id: number, @Body() b: any, @Req() req: any) { return this.svc.reject(id, req.user.id, b?.reason); }
}
