import { SetMetadata } from '@nestjs/common';

export type Role = 'admin' | 'librarian' | 'reader';

/** Gắn danh sách role được phép vào route. Không gắn = mọi user đã đăng nhập đều vào được. */
export const Roles = (...roles: Role[]) => SetMetadata('roles', roles);

export const STAFF: Role[] = ['admin', 'librarian'];
export const ADMIN: Role[] = ['admin'];
