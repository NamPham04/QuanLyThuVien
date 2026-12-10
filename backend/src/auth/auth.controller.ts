import { Body, Controller, Get, Param, ParseIntPipe, Patch, Post, Put, Req, UseGuards } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { AuthService } from './auth.service';
import { AuthGuard } from '../common/auth/auth.guard';
import { ADMIN, Roles } from '../common/auth/roles.decorator';

@Controller('auth')
export class AuthController {
  constructor(private readonly auth: AuthService) {}

  @Post('register') register(@Body() b: any) { return this.auth.register(b); }

  @Throttle({ default: { limit: 5, ttl: 15 * 60 * 1000 } }) // đăng nhập sai quá 5 lần/15 phút/IP
  @Post('login') login(@Body() b: any) { return this.auth.login(b); }

  @Post('refresh') refresh(@Body() b: any) { return this.auth.refresh(b?.refreshToken); }
  @Post('logout') logout(@Body() b: any) { return this.auth.logout(b?.refreshToken); }

  @UseGuards(AuthGuard) @Get('me') me(@Req() req: any) { return this.auth.me(req.user.id); }
  @UseGuards(AuthGuard) @Put('me') updateMe(@Req() req: any, @Body() b: any) { return this.auth.updateMe(req.user.id, b); }

  @UseGuards(AuthGuard) @Roles(...ADMIN)
  @Patch('users/:id/role')
  setRole(@Param('id', ParseIntPipe) id: number, @Body() b: any) { return this.auth.setRole(id, b?.role); }
}
