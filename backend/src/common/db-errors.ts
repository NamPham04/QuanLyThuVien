import { BadRequestException, ConflictException } from '@nestjs/common';

/**
 * Lỗi nghiệp vụ từ trigger/procedure (THROW 5xxxx) → trả nguyên message tiếng Việt cho UI.
 * Lỗi ràng buộc UNIQUE/FK (2627, 2601, 547) → 409. Lỗi khác ném lại để filter trả 500.
 */
export function mapDbError(e: any): never {
  const inner = e?.driverError ?? e?.originalError ?? e;
  const num: number | undefined = inner?.number ?? e?.number;
  const msg: string = inner?.message ?? e?.message ?? '';
  if (num && num >= 50000) throw new BadRequestException(msg);
  if (num === 2627 || num === 2601) throw new ConflictException('Dữ liệu đã tồn tại (trùng giá trị duy nhất)');
  if (num === 547) throw new ConflictException('Dữ liệu vi phạm ràng buộc hoặc đang được sử dụng');
  throw e;
}

export function pageParams(q: any, defLimit = 10) {
  const page = Math.max(1, parseInt(q.page) || 1);
  const limit = Math.min(100, Math.max(1, parseInt(q.limit ?? q.pageSize) || defLimit));
  return { page, limit, offset: (page - 1) * limit };
}

export const escapeLike = (s: string) => s.replace(/[\\%_\[]/g, (c) => `\\${c}`);
