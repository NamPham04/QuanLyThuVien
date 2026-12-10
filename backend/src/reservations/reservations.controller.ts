import {
  Body,
  Controller,
  Get,
  Param,
  ParseIntPipe,
  Patch,
  Post,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import { AuthGuard } from '../common/auth/auth.guard';
import { Roles, STAFF } from '../common/auth/roles.decorator';
import { ReservationsService } from './reservations.service';

@UseGuards(AuthGuard)
@Controller('reservations')
export class ReservationsController {
  constructor(private readonly svc: ReservationsService) {}

  // Độc giả gửi yêu cầu mượn một cuốn sách.
  @Post()
  @Roles('reader')
  create(@Body() body: any, @Req() req: any) {
    return this.svc.create(req.user.id, body);
  }

  // Độc giả chỉ xem được yêu cầu của chính mình.
  @Get('my')
  @Roles('reader')
  listMine(@Query() q: any, @Req() req: any) {
    return this.svc.listMine(req.user.id, q);
  }

  // Admin/thủ thư xem tất cả yêu cầu.
  @Get()
  @Roles(...STAFF)
  listAll(@Query() q: any) {
    return this.svc.listAll(q);
  }

  @Patch(':id/cancel')
  @Roles('reader')
  cancel(@Param('id', ParseIntPipe) id: number, @Req() req: any) {
    return this.svc.cancel(id, req.user.id);
  }

  @Patch(':id/approve')
  @Roles(...STAFF)
  approve(@Param('id', ParseIntPipe) id: number, @Body() body: any, @Req() req: any) {
    return this.svc.approve(id, req.user.id, body);
  }

  @Patch(':id/reject')
  @Roles(...STAFF)
  reject(@Param('id', ParseIntPipe) id: number, @Body() body: any) {
    return this.svc.reject(id, body);
  }
}
