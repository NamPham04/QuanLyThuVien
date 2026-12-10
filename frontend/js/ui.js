// Component dùng chung: Toast, Loading, Modal, Table, Form, Pager
export const $ = (s, r = document) => r.querySelector(s);
export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

export function toast(msg, type = 'ok') {
  const t = document.createElement('div');
  t.className = 'toast ' + (type === 'err' ? 'err' : '');
  t.textContent = msg;
  $('#toasts').append(t);
  setTimeout(() => t.remove(), 3500);
}

export const loading = (on) => { $('#loader').hidden = !on; };

// Chạy tác vụ async: bật loading, báo lỗi bằng toast, trả undefined nếu lỗi
export async function run(fn) {
  loading(true);
  try { return await fn(); }
  catch (e) { toast(e.userMessage || e.message, 'err'); }
  finally { loading(false); }
}

export function modal(title, body) {
  const d = document.createElement('dialog');
  d.className = 'modal';
  d.innerHTML = `<header><h2>${esc(title)}</h2><button class="x" aria-label="Đóng">×</button></header><div class="mb">${body}</div>`;
  document.body.append(d);
  d.showModal();
  const close = () => { d.close(); d.remove(); };
  $('.x', d).onclick = close;
  d.addEventListener('cancel', (e) => { e.preventDefault(); close(); });
  return { el: d, close };
}

export const confirmBox = (msg, ok = 'Xóa') => new Promise((res) => {
  const m = modal('Xác nhận', `<p>${esc(msg)}</p><div class="actions"><button class="btn" data-v="0">Hủy</button><button class="btn danger" data-v="1">${esc(ok)}</button></div>`);
  m.el.addEventListener('click', (e) => {
    const v = e.target.dataset?.v;
    if (v != null) { res(v === '1'); m.close(); }
  });
  m.el.addEventListener('close', () => res(false));
});

export function table(cols, rows, emptyMsg) {
  if (!rows.length) return `<div class="empty"><p>${esc(emptyMsg)}</p></div>`;
  return `<div class="tw"><table><thead><tr>${cols.map((c) => `<th>${c.label}</th>`).join('')}</tr></thead><tbody>${rows.map((r) => `<tr>${cols.map((c) => `<td>${c.render(r)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
}

export function formHtml(fields, v = {}) {
  return fields.map((f) => {
    const val = v?.[f.name] ?? '';
    const req = f.required ? 'required' : '';
    const inp = f.type === 'select'
      ? `<select name="${f.name}" ${req}><option value="">Chọn...</option>${f.options.map((o) => `<option value="${o.value}" ${o.value == val ? 'selected' : ''}>${esc(o.label)}</option>`).join('')}</select>`
      : `<input name="${f.name}" type="${f.type || 'text'}" value="${esc(val)}" ${req} ${f.attrs || ''}>`;
    return `<label class="f"><span>${esc(f.label)}${f.required ? ' *' : ''}</span>${inp}</label>`;
  }).join('');
}

export const readForm = (form) => Object.fromEntries(new FormData(form));

export function pager(page, total, limit) {
  if (!total) return '';
  const n = Math.max(1, Math.ceil(total / limit));
  return `<div class="pager"><span>${total} kết quả · Trang ${page}/${n}</span><div><button class="btn sm" data-page="${page - 1}" ${page <= 1 ? 'disabled' : ''}>Trước</button> <button class="btn sm" data-page="${page + 1}" ${page >= n ? 'disabled' : ''}>Sau</button></div></div>`;
}
