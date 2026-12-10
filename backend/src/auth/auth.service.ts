import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { createHash, randomBytes } from 'crypto';
import { jwtSecret } from '../common/auth/auth.guard';
import { mapDbError } from '../common/db-errors';

const ACCESS_TTL = '15m';
const REFRESH_DAYS = 7;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const sha256 = (s: string) => createHash('sha256').update(s).digest('hex');

@Injectable()
export class AuthService {
  constructor(@InjectDataSource() private readonly db: DataSource) {}

  private publicUser(u: any) {
    return { id: u.user_id, name: u.full_name, email: u.email, role: u.role_name };
  }

  private async findUser(where: string, param: any) {
    const rows = await this.db.query(
      `SELECT u.user_id, u.full_name, u.email, u.password_hash, u.is_active, r.role_name
         FROM dbo.users u JOIN dbo.roles r ON r.role_id = u.role_id WHERE ${where}`,
      [param],
    );
    return rows[0];
  }

  private async issueTokens(u: any) {
    const accessToken = jwt.sign({ role: u.role_name }, jwtSecret(), {
      subject: String(u.user_id),
      expiresIn: ACCESS_TTL,
    });
    const refreshToken = randomBytes(48).toString('hex');
    await this.db.query(
      `INSERT INTO dbo.refresh_tokens (user_id, token_hash, expires_at)
       VALUES (@0, @1, DATEADD(DAY, ${REFRESH_DAYS}, SYSDATETIME()))`,
      [u.user_id, sha256(refreshToken)],
    );
    return { accessToken, refreshToken, user: this.publicUser(u) };
  }

  /** Đăng ký luôn tạo role reader, bất kể client gửi role gì. */
  async register(body: any) {
    const name = String(body.name ?? '').trim();
    const email = String(body.email ?? '').trim().toLowerCase();
    const password = String(body.password ?? '');
    if (!name || name.length > 100) throw new BadRequestException('Họ tên không hợp lệ');
    if (!EMAIL_RE.test(email) || email.length > 50) throw new BadRequestException('Email không hợp lệ (tối đa 50 ký tự)');
    if (password.length < 8 || password.length > 72 || !/[A-Za-z]/.test(password) || !/\d/.test(password))
      throw new BadRequestException('Mật khẩu tối thiểu 8 ký tự, gồm cả chữ và số');
    if (await this.findUser('u.email = @0', email)) throw new ConflictException('Email này đã được đăng ký');

    const hash = await bcrypt.hash(password, Number(process.env.BCRYPT_ROUNDS) || 10);
    try {
      // username = email (cột username UNIQUE, tối đa 50 ký tự)
      await this.db.query(
        `INSERT INTO dbo.users (role_id, username, email, password_hash, full_name)
         VALUES ((SELECT role_id FROM dbo.roles WHERE role_name = N'reader'), @0, @0, @1, @2)`,
        [email, hash, name],
      );
    } catch (e) {
      mapDbError(e);
    }
    return this.issueTokens(await this.findUser('u.email = @0', email));
  }

  async login(body: any) {
    const email = String(body.email ?? '').trim().toLowerCase();
    const u = await this.findUser('u.email = @0', email);
    const ok = u && (await bcrypt.compare(String(body.password ?? ''), u.password_hash));
    if (!ok) throw new UnauthorizedException('Email hoặc mật khẩu không đúng');
    if (!u.is_active) throw new ForbiddenException('Tài khoản đã bị khóa');
    return this.issueTokens(u);
  }

  /** Xoay vòng refresh token; dùng lại token đã thu hồi → thu hồi mọi phiên của user. */
  async refresh(token: string) {
    const rows = await this.db.query(
      `SELECT token_id, user_id, revoked_at, CASE WHEN expires_at < SYSDATETIME() THEN 1 ELSE 0 END AS expired
         FROM dbo.refresh_tokens WHERE token_hash = @0`,
      [sha256(String(token ?? ''))],
    );
    const t = rows[0];
    if (!t) throw new UnauthorizedException('Phiên đăng nhập đã hết hạn');
    if (t.revoked_at) {
      await this.db.query(`UPDATE dbo.refresh_tokens SET revoked_at = SYSDATETIME() WHERE user_id = @0 AND revoked_at IS NULL`, [t.user_id]);
      throw new UnauthorizedException('Phiên đăng nhập đã hết hạn');
    }
    if (t.expired) throw new UnauthorizedException('Phiên đăng nhập đã hết hạn');
    await this.db.query(`UPDATE dbo.refresh_tokens SET revoked_at = SYSDATETIME() WHERE token_id = @0`, [t.token_id]);
    const u = await this.findUser('u.user_id = @0', t.user_id);
    if (!u?.is_active) throw new ForbiddenException('Tài khoản đã bị khóa');
    return this.issueTokens(u);
  }

  async logout(token: string) {
    await this.db.query(
      `UPDATE dbo.refresh_tokens SET revoked_at = SYSDATETIME() WHERE token_hash = @0 AND revoked_at IS NULL`,
      [sha256(String(token ?? ''))],
    );
    return {};
  }

  async me(userId: number) {
    const u = await this.findUser('u.user_id = @0', userId);
    if (!u) throw new UnauthorizedException('Phiên đăng nhập đã hết hạn');
    return this.publicUser(u);
  }

  async updateMe(userId: number, body: any) {
    const name = String(body.name ?? '').trim();
    if (!name || name.length > 100) throw new BadRequestException('Họ tên không hợp lệ');
    if (body.password) {
      const p = String(body.password);
      if (p.length < 8 || p.length > 72 || !/[A-Za-z]/.test(p) || !/\d/.test(p))
        throw new BadRequestException('Mật khẩu tối thiểu 8 ký tự, gồm cả chữ và số');
      const hash = await bcrypt.hash(p, Number(process.env.BCRYPT_ROUNDS) || 10);
      await this.db.query(`UPDATE dbo.users SET full_name=@0, password_hash=@1, updated_at=SYSDATETIME() WHERE user_id=@2`, [name, hash, userId]);
    } else {
      await this.db.query(`UPDATE dbo.users SET full_name=@0, updated_at=SYSDATETIME() WHERE user_id=@1`, [name, userId]);
    }
    return this.me(userId);
  }

  /** Chỉ admin được đổi role. */
  async setRole(userId: number, role: string) {
    const r = await this.db.query(`SELECT role_id FROM dbo.roles WHERE role_name = @0`, [role]);
    if (!r[0]) throw new BadRequestException('Role không hợp lệ');
    const res = await this.db.query(`UPDATE dbo.users SET role_id=@0, updated_at=SYSDATETIME() OUTPUT inserted.user_id WHERE user_id=@1`, [r[0].role_id, userId]);
    if (!res?.[0]?.length && !res?.length) throw new NotFoundException('Không tìm thấy người dùng');
    return this.me(userId);
  }
}
