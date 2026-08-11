const API = (() => {
  const BASE = '/api';

  function token() { return localStorage.getItem('vc_token'); }

  async function request(path, opts = {}) {
    const headers = opts.headers || {};
    if (!(opts.body instanceof FormData)) headers['Content-Type'] = 'application/json';
    if (token()) headers['Authorization'] = `Bearer ${token()}`;

    const res = await fetch(BASE + path, { ...opts, headers });
    let data = null;
    try { data = await res.json(); } catch (e) { /* non-json (e.g. file download handled separately) */ }

    if (res.status === 401) {
      localStorage.removeItem('vc_token');
      localStorage.removeItem('vc_user');
      if (!path.includes('/auth/login')) {
        window.location.reload();
      }
    }
    if (!res.ok) {
      const err = new Error((data && data.error) || 'Request failed.');
      err.status = res.status;
      throw err;
    }
    return data;
  }

  return {
    login: (username, password) => request('/auth/login', { method: 'POST', body: JSON.stringify({ username, password }) }),
    me: () => request('/auth/me'),
    changePassword: (current_password, new_password) => request('/auth/change-password', { method: 'POST', body: JSON.stringify({ current_password, new_password }) }),

    getItems: () => request('/items'),
    getCategories: () => request('/items/categories'),
    createItem: (item) => request('/items', { method: 'POST', body: JSON.stringify(item) }),
    updateItem: (id, fields) => request(`/items/${id}`, { method: 'PUT', body: JSON.stringify(fields) }),
    deleteItem: (id) => request(`/items/${id}`, { method: 'DELETE' }),
    closePeriod: (period_label) => request('/items/close-period', { method: 'POST', body: JSON.stringify({ period_label }) }),

    getUsers: () => request('/users'),
    createUser: (u) => request('/users', { method: 'POST', body: JSON.stringify(u) }),
    updateUser: (id, fields) => request(`/users/${id}`, { method: 'PUT', body: JSON.stringify(fields) }),
    resetUserPassword: (id, new_password) => request(`/users/${id}/reset-password`, { method: 'POST', body: JSON.stringify({ new_password }) }),

    getSummary: () => request('/reports/summary'),
    getTopSelling: () => request('/reports/top-selling'),
    getHistory: (params) => request('/reports/history?' + new URLSearchParams(params)),
    getAuditLog: () => request('/reports/audit-log'),

    exportUrl: () => BASE + '/spreadsheet/export',
    exportHistoryUrl: () => BASE + '/spreadsheet/export-history',
    importFile: (file) => {
      const fd = new FormData();
      fd.append('file', file);
      return request('/spreadsheet/import', { method: 'POST', body: fd });
    },

    token
  };
})();
