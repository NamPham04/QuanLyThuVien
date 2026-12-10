const load = (key) => {
  try { return JSON.parse(localStorage.getItem(key)); }
  catch { return null; }
};

const initialToken = load('token');
const initialUser = load('user');

export const store = {
  state: initialToken && initialUser?.id && initialUser?.role
    ? { token: initialToken, user: initialUser }
    : { token: null, user: null },
  setAuth(token, user, refreshToken) {
    if (!token || !user?.id || !user?.role) throw new Error('Thông tin phiên đăng nhập không hợp lệ');
    this.state = { token, user };
    if (refreshToken) localStorage.setItem('refreshToken', JSON.stringify(refreshToken));
    localStorage.setItem('token', JSON.stringify(token));
    localStorage.setItem('user', JSON.stringify(user));
  },
  clear() {
    this.state = { token: null, user: null };
    localStorage.removeItem('token');
    localStorage.removeItem('user');
    localStorage.removeItem('refreshToken');
  },
  getRefreshToken() { return load('refreshToken'); },
  isAuthenticated() { return Boolean(this.state.token && this.state.user); },
  can(...roles) { return Boolean(this.state.user && roles.includes(this.state.user.role)); },
};

if (!initialToken || !initialUser?.id || !initialUser?.role) {
  localStorage.removeItem('token');
  localStorage.removeItem('user');
}
