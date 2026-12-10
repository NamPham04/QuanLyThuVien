import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import jwt from 'jsonwebtoken';
import type { Role } from './roles.decorator';

export interface AuthUser {
  id: number;
  role: Role;
}

/** Không có giá trị mặc định: thiếu JWT_SECRET thì từ chối chạy, tránh ký token bằng khóa đoán được. */
export const jwtSecret = (): string => {
  const s = process.env.JWT_SECRET;
  if (!s || s === 'change-me') throw new Error('Chưa cấu hình JWT_SECRET trong .env');
  return s;
};

/** Xác thực Bearer token (401) rồi kiểm tra role theo @Roles (403). */
@Injectable()
export class AuthGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const req = context.switchToHttp().getRequest();
    const header: string = req.headers['authorization'] || '';
    const token = header.startsWith('Bearer ') ? header.slice(7) : '';
    if (!token) throw new UnauthorizedException('Phiên đăng nhập đã hết hạn');

    let payload: jwt.JwtPayload;
    try {
      payload = jwt.verify(token, jwtSecret()) as jwt.JwtPayload;
    } catch {
      throw new UnauthorizedException('Phiên đăng nhập đã hết hạn');
    }
    const user: AuthUser = { id: Number(payload.sub), role: payload.role as Role };
    req.user = user;

    const roles = this.reflector.getAllAndOverride<Role[]>('roles', [
      context.getHandler(),
      context.getClass(),
    ]);
    if (roles?.length && !roles.includes(user.role)) {
      throw new ForbiddenException('Bạn không có quyền thực hiện thao tác này');
    }
    return true;
  }
}
