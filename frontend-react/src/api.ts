// Client API tối giản cho trang mượn sách (fetch thuần, không cần thêm thư viện).
// Token do frontend chính lưu trong localStorage ('token'); BASE đổi qua biến VITE_API_URL.
import type { Book, BorrowSlip, Paged, Reader } from './domain';

const BASE: string = (import.meta as any).env?.VITE_API_URL ?? 'http://localhost:3000/api';

export class ApiError extends Error {
  constructor(message: string, public status: number) { super(message); }
}

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  let token: string | null = null;
  try { token = JSON.parse(localStorage.getItem('token') ?? 'null'); } catch { /* token hỏng → coi như chưa đăng nhập */ }
  const res = await fetch(BASE + path, {
    ...init,
    headers: {
      'Content-Type': 'application/json',
      ...(token && { Authorization: `Bearer ${token}` }),
      ...init.headers,
    },
  });
  const body = await res.json().catch(() => null);
  // Backend luôn trả { message: string } khi lỗi (HttpExceptionFilter) — gồm cả lỗi nghiệp vụ từ trigger/procedure
  if (!res.ok) throw new ApiError(body?.message ?? 'Đã có lỗi xảy ra, vui lòng thử lại', res.status);
  return body as T;
}

const qs = (p: Record<string, string | number | undefined>) =>
  new URLSearchParams(Object.entries(p).filter(([, v]) => v !== undefined && v !== '').map(([k, v]) => [k, String(v)])).toString();

export const readersApi = {
  list: (p: { q?: string; pageSize?: number; status?: string }) =>
    request<Paged<Reader>>(`/readers?${qs(p)}`),
};

export const booksApi = {
  list: (p: { search?: string; limit?: number }) =>
    request<{ data: Book[]; total: number }>(`/books?${qs(p)}`),
};

export const borrowsApi = {
  create: (b: { reader_id: number; book_ids: number[]; due_date: string }) =>
    request<BorrowSlip>('/borrows', { method: 'POST', body: JSON.stringify(b) }),
};

export const getErrorMessage = (e: unknown): string =>
  e instanceof Error ? e.message : 'Đã có lỗi xảy ra, vui lòng thử lại';
