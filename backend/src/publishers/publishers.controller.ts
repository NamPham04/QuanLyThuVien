import { Body, Controller, Delete, Get, Param, ParseIntPipe, Post, Put, Query, UseGuards } from '@nestjs/common';
import { AuthGuard } from '../common/auth/auth.guard';
import { ADMIN, Roles, STAFF } from '../common/auth/roles.decorator';
import { CrudService } from '../common/crud.service';

@UseGuards(AuthGuard)
@Controller('publishers')
export class PublishersController {
  constructor(private readonly svc: CrudService) {}

  @Get() list(@Query() q: any) { return this.svc.list(q); }
  @Get(':id') get(@Param('id', ParseIntPipe) id: number) { return this.svc.get(id); }
  @Roles(...STAFF) @Post() create(@Body() b: any) { return this.svc.create(b); }
  @Roles(...STAFF) @Put(':id') put(@Param('id', ParseIntPipe) id: number, @Body() b: any) { return this.svc.update(id, b); }
  @Roles(...ADMIN) @Delete(':id') remove(@Param('id', ParseIntPipe) id: number) { return this.svc.remove(id); }
}
