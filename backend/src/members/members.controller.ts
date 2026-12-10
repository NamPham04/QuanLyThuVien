import { Body, Controller, Delete, Get, Param, ParseIntPipe, Patch, Post, Query, UseGuards } from '@nestjs/common';
import { AuthGuard } from '../common/auth/auth.guard';
import { ADMIN, Roles, STAFF } from '../common/auth/roles.decorator';
import { MembersService } from './members.service';

@UseGuards(AuthGuard)
@Roles(...STAFF)
@Controller('readers')
export class MembersController {
  constructor(private readonly svc: MembersService) {}

  @Get() list(@Query() q: any) { return this.svc.list(q); }
  @Get(':id') get(@Param('id', ParseIntPipe) id: number) { return this.svc.get(id); }
  @Post() create(@Body() b: any) { return this.svc.create(b); }
  @Patch(':id') update(@Param('id', ParseIntPipe) id: number, @Body() b: any) { return this.svc.update(id, b); }
  @Roles(...ADMIN) @Delete(':id') remove(@Param('id', ParseIntPipe) id: number) { return this.svc.remove(id); }
}
