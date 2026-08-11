let CURRENT_USER = null;
let ITEMS = [];
let CATEGORIES = [];

/* ---------- helpers ---------- */
function $(sel, root = document) { return root.querySelector(sel); }
function $all(sel, root = document) { return [...root.querySelectorAll(sel)]; }
function money(n) { return Number(n || 0).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 }); }
function num(n) { return Number(n || 0).toLocaleString(); }

function toast(msg, isError = false) {
  const t = $('#toast');
  t.textContent = msg;
  t.classList.toggle('error', isError);
  t.classList.remove('hidden');
  clearTimeout(toast._t);
  toast._t = setTimeout(() => t.classList.add('hidden'), 3200);
}

function canEdit() { return CURRENT_USER && ['admin', 'manager', 'staff'].includes(CURRENT_USER.role); }
function canManage() { return CURRENT_USER && ['admin', 'manager'].includes(CURRENT_USER.role); }
function isAdmin() { return CURRENT_USER && CURRENT_USER.role === 'admin'; }

async function downloadAuthed(url, filename) {
  const res = await fetch(url, { headers: { Authorization: `Bearer ${API.token()}` } });
  if (!res.ok) { toast('Export failed.', true); return; }
  const blob = await res.blob();
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
}

/* ---------- auth / boot ---------- */
async function boot() {
  const token = API.token();
  if (!token) return showLogin();
  try {
    const { user } = await API.me();
    CURRENT_USER = user;
    startApp();
  } catch (e) {
    showLogin();
  }
}

function showLogin() {
  $('#loginScreen').classList.remove('hidden');
  $('#app').classList.add('hidden');
}

$('#loginForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const btn = $('#loginBtn');
  const username = $('#username').value.trim();
  const password = $('#password').value;
  $('#loginError').textContent = '';
  btn.disabled = true; btn.textContent = 'Signing in…';
  try {
    const { token, user } = await API.login(username, password);
    localStorage.setItem('vc_token', token);
    CURRENT_USER = user;
    startApp();
  } catch (err) {
    $('#loginError').textContent = err.message;
  } finally {
    btn.disabled = false; btn.textContent = 'Sign in';
  }
});

function startApp() {
  $('#loginScreen').classList.add('hidden');
  $('#app').classList.remove('hidden');
  $('#userName').textContent = CURRENT_USER.full_name;
  $('#userRole').textContent = CURRENT_USER.role;
  $all('.admin-only').forEach(el => el.classList.toggle('hidden', !isAdmin()));
  $all('.tab[data-view="inventory"]').forEach(() => {}); // no-op placeholder
  loadInventory();
}

$('#logoutBtn').addEventListener('click', () => {
  localStorage.removeItem('vc_token');
  location.reload();
});

$('#userChip').addEventListener('click', () => $('#userMenu').classList.toggle('open'));
document.addEventListener('click', (e) => {
  if (!e.target.closest('.topbar-user')) $('#userMenu').classList.remove('open');
});
$('#menuToggle').addEventListener('click', () => $('#mobileTabs').classList.toggle('hidden'));

/* ---------- tab navigation ---------- */
function switchView(view) {
  $all('.tab').forEach(t => t.classList.toggle('active', t.dataset.view === view));
  $all('.view').forEach(v => v.classList.toggle('active', v.id === `view-${view}`));
  if (view === 'reports') loadReports();
  if (view === 'history') loadHistory();
  if (view === 'users') loadUsers();
  if (view === 'audit') loadAudit();
}
$all('#tabs .tab, #mobileTabs .tab').forEach(btn => {
  btn.addEventListener('click', () => switchView(btn.dataset.view));
});

/* ---------- INVENTORY ---------- */
async function loadInventory() {
  const [itemsRes, catsRes] = await Promise.all([API.getItems(), API.getCategories()]);
  ITEMS = itemsRes.items;
  CATEGORIES = catsRes.categories;
  const sel = $('#categoryFilter');
  sel.innerHTML = '<option value="">All categories</option>' + CATEGORIES.map(c => `<option value="${c.id}">${c.name}</option>`).join('');
  renderItems();
}

function filteredItems() {
  const q = $('#searchInput').value.trim().toLowerCase();
  const cat = $('#categoryFilter').value;
  return ITEMS.filter(it => {
    if (cat && String(it.category_id) !== cat) return false;
    if (q && !it.name.toLowerCase().includes(q)) return false;
    return true;
  });
}

$('#searchInput').addEventListener('input', renderItems);
$('#categoryFilter').addEventListener('change', renderItems);

function renderItems() {
  const rows = filteredItems();
  const editable = canEdit();

  // Desktop table
  $('#itemsBody').innerHTML = rows.map(it => {
    const low = it.balance <= it.low_stock_threshold;
    return `
    <tr class="${low ? 'low-stock' : ''}" data-id="${it.id}">
      <td class="sn-cell">${it.sn}</td>
      <td class="name-cell">${escapeHtml(it.name)}</td>
      <td><span class="badge-cat">${escapeHtml(it.category_name || '—')}</span></td>
      <td>${num(it.opening_stock)}</td>
      <td>${editable ? `<input class="cell-input" type="number" step="any" data-field="new_stock" value="${it.new_stock}">` : num(it.new_stock)}</td>
      <td>${num(it.total_stock)}</td>
      <td>${editable ? `<input class="cell-input" type="number" step="any" data-field="rate" value="${it.rate}">` : money(it.rate)}</td>
      <td>${editable ? `<input class="cell-input" type="number" step="any" data-field="qty_sold" value="${it.qty_sold}">` : num(it.qty_sold)}</td>
      <td>${money(it.amount)}</td>
      <td class="${low ? 'balance-low' : 'balance-good'}">${num(it.balance)}</td>
      <td class="row-actions">
        ${canManage() ? `<button data-action="delete" title="Remove item">✕</button>` : ''}
      </td>
    </tr>`;
  }).join('');

  // Mobile cards
  $('#cardsWrap').innerHTML = rows.map(it => {
    const low = it.balance <= it.low_stock_threshold;
    return `
    <div class="item-card ${low ? 'low-stock' : ''}" data-id="${it.id}">
      <div class="item-card-head">
        <span class="name">${escapeHtml(it.name)}</span>
        <span class="sn">#${it.sn} · ${escapeHtml(it.category_name || '—')}</span>
      </div>
      <div class="item-card-grid">
        <div><span>Opening</span>${num(it.opening_stock)}</div>
        <div><span>New</span>${editable ? `<input data-field="new_stock" type="number" step="any" value="${it.new_stock}">` : num(it.new_stock)}</div>
        <div><span>Total</span>${num(it.total_stock)}</div>
        <div><span>Rate</span>${editable ? `<input data-field="rate" type="number" step="any" value="${it.rate}">` : money(it.rate)}</div>
        <div><span>Sold</span>${editable ? `<input data-field="qty_sold" type="number" step="any" value="${it.qty_sold}">` : num(it.qty_sold)}</div>
        <div><span>Balance</span><b class="${low ? 'balance-low' : 'balance-good'}">${num(it.balance)}</b></div>
      </div>
      ${canManage() ? `<div class="item-card-actions"><button data-action="delete">Remove</button></div>` : ''}
    </div>`;
  }).join('');

  bindRowEvents();
}

function escapeHtml(s) {
  return String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

function bindRowEvents() {
  $all('#itemsBody input.cell-input, #cardsWrap .item-card-grid input').forEach(inp => {
    inp.addEventListener('change', async () => {
      const row = inp.closest('[data-id]');
      const id = row.dataset.id;
      const field = inp.dataset.field;
      const value = Number(inp.value);
      if (Number.isNaN(value) || value < 0) { toast('Please enter a valid non-negative number.', true); return; }
      try {
        const { item } = await API.updateItem(id, { [field]: value });
        const idx = ITEMS.findIndex(x => String(x.id) === String(id));
        ITEMS[idx] = { ...ITEMS[idx], ...item };
        renderItems();
        toast('Saved.');
      } catch (err) {
        toast(err.message, true);
      }
    });
  });

  $all('[data-action="delete"]').forEach(btn => {
    btn.addEventListener('click', async () => {
      const id = btn.closest('[data-id]').dataset.id;
      const item = ITEMS.find(x => String(x.id) === String(id));
      if (!confirm(`Remove "${item.name}" from the active inventory list?`)) return;
      try {
        await API.deleteItem(id);
        ITEMS = ITEMS.filter(x => String(x.id) !== String(id));
        renderItems();
        toast('Item removed.');
      } catch (err) {
        toast(err.message, true);
      }
    });
  });
}

$('#exportBtn').addEventListener('click', () => downloadAuthed(API.exportUrl(), `victoria-court-inventory-${new Date().toISOString().slice(0,10)}.xlsx`));

$('#addItemBtn').addEventListener('click', () => openItemModal());

$('#importInput').addEventListener('change', async (e) => {
  const file = e.target.files[0];
  if (!file) return;
  try {
    const result = await API.importFile(file);
    const box = $('#importResult');
    box.classList.remove('hidden');
    box.textContent = `Updated ${result.updated} item(s).` + (result.skipped.length ? ` Could not match: ${result.skipped.join(', ')}.` : '');
    await loadInventory();
  } catch (err) {
    toast(err.message, true);
  } finally {
    e.target.value = '';
  }
});

$('#closePeriodBtn').addEventListener('click', () => {
  const label = prompt('Label this period (e.g. today\'s date). Leave blank to use today\'s date:', new Date().toISOString().slice(0, 10));
  if (label === null) return;
  if (!confirm('This will archive all current figures to History and roll balances forward as the new Opening Stock. Continue?')) return;
  API.closePeriod(label).then(res => {
    toast(`Period "${res.period_label}" closed — ${res.items_archived} items archived.`);
    loadInventory();
  }).catch(err => toast(err.message, true));
});

/* ---------- Item modal (add) ---------- */
function openItemModal() {
  const html = `
    <h3>Add item</h3>
    <label>Name</label><input id="m_name" type="text">
    <label>Category</label>
    <select id="m_category"><option value="">— None —</option>${CATEGORIES.map(c => `<option value="${c.id}">${c.name}</option>`).join('')}</select>
    <label>Opening stock</label><input id="m_opening" type="number" step="any" value="0">
    <label>Rate</label><input id="m_rate" type="number" step="any" value="0">
    <label>Low stock alert threshold</label><input id="m_threshold" type="number" step="any" value="5">
    <div class="modal-actions">
      <button class="btn btn-ghost" id="m_cancel">Cancel</button>
      <button class="btn btn-gold" id="m_save">Add item</button>
    </div>`;
  openModal(html);
  $('#m_cancel').addEventListener('click', closeModal);
  $('#m_save').addEventListener('click', async () => {
    const name = $('#m_name').value.trim();
    if (!name) return toast('Name is required.', true);
    try {
      await API.createItem({
        name,
        category_id: $('#m_category').value || null,
        opening_stock: Number($('#m_opening').value) || 0,
        rate: Number($('#m_rate').value) || 0,
        low_stock_threshold: Number($('#m_threshold').value) || 5
      });
      closeModal();
      toast('Item added.');
      loadInventory();
    } catch (err) { toast(err.message, true); }
  });
}

/* ---------- REPORTS ---------- */
async function loadReports() {
  const [{ totals, low_stock }, { items: top }] = await Promise.all([API.getSummary(), API.getTopSelling()]);
  $('#statGrid').innerHTML = `
    <div class="stat-card"><div class="label">Active items</div><div class="value">${num(totals.item_count)}</div></div>
    <div class="stat-card"><div class="label">Units in stock</div><div class="value">${num(totals.total_units_in_stock)}</div></div>
    <div class="stat-card"><div class="label">Units sold</div><div class="value">${num(totals.total_units_sold)}</div></div>
    <div class="stat-card"><div class="label">Sales amount</div><div class="value">₦${money(totals.total_sales_amount)}</div></div>
  `;
  $('#lowStockList').innerHTML = low_stock.length
    ? low_stock.map(it => `<div class="mini-row danger"><span>${escapeHtml(it.name)}</span><span class="qty">${num(it.balance)} left</span></div>`).join('')
    : `<div class="mini-row">Nothing is low on stock right now.</div>`;
  $('#topSellingList').innerHTML = top.length
    ? top.map(it => `<div class="mini-row"><span>${escapeHtml(it.name)}</span><span class="qty">${num(it.qty_sold)} sold</span></div>`).join('')
    : `<div class="mini-row">No sales recorded yet.</div>`;
}

/* ---------- HISTORY ---------- */
async function loadHistory() {
  const item = $('#historyItemFilter').value.trim();
  const from = $('#historyFrom').value;
  const to = $('#historyTo').value;
  const { history } = await API.getHistory({ item, from, to });
  $('#historyBody').innerHTML = history.length ? history.map(h => `
    <tr>
      <td>${escapeHtml(h.period_label)}</td><td class="name-cell">${escapeHtml(h.item_name)}</td>
      <td>${num(h.opening_stock)}</td><td>${num(h.new_stock)}</td><td>${num(h.total_stock)}</td>
      <td>${money(h.rate)}</td><td>${num(h.qty_sold)}</td><td>${money(h.amount)}</td><td>${num(h.balance)}</td>
      <td>${new Date(h.closed_at).toLocaleString()}</td>
    </tr>`).join('') : `<tr><td colspan="10" style="text-align:center; padding:24px; font-family: var(--font-body);">No history yet — closed periods will appear here.</td></tr>`;
}
$('#historySearchBtn').addEventListener('click', loadHistory);
$('#exportHistoryBtn').addEventListener('click', () => downloadAuthed(API.exportHistoryUrl(), 'victoria-court-stock-history.xlsx'));

/* ---------- USERS (admin) ---------- */
async function loadUsers() {
  const { users } = await API.getUsers();
  $('#usersBody').innerHTML = users.map(u => `
    <tr data-id="${u.id}">
      <td class="name-cell">${escapeHtml(u.full_name)}</td>
      <td>${escapeHtml(u.username)}</td>
      <td><span class="badge-cat">${u.role}</span></td>
      <td>${u.active ? 'Active' : 'Disabled'}</td>
      <td>${u.last_login ? new Date(u.last_login).toLocaleString() : 'Never'}</td>
      <td class="row-actions">
        <button data-action="toggle" title="${u.active ? 'Disable' : 'Enable'}">${u.active ? '⏸' : '▶'}</button>
        <button data-action="reset" title="Reset password">🔑</button>
      </td>
    </tr>`).join('');

  $all('#usersBody [data-action="toggle"]').forEach(btn => {
    btn.addEventListener('click', async () => {
      const row = btn.closest('[data-id]');
      const u = users.find(x => String(x.id) === row.dataset.id);
      await API.updateUser(u.id, { active: u.active ? 0 : 1 });
      toast('Updated.');
      loadUsers();
    });
  });
  $all('#usersBody [data-action="reset"]').forEach(btn => {
    btn.addEventListener('click', async () => {
      const row = btn.closest('[data-id]');
      const pw = prompt('Enter a new password for this user (min 8 characters):');
      if (!pw) return;
      try {
        await API.resetUserPassword(row.dataset.id, pw);
        toast('Password reset.');
      } catch (err) { toast(err.message, true); }
    });
  });
}

$('#addUserBtn').addEventListener('click', () => {
  const html = `
    <h3>Add designated personnel</h3>
    <label>Full name</label><input id="u_name" type="text">
    <label>Username</label><input id="u_username" type="text">
    <label>Temporary password</label><input id="u_password" type="text">
    <label>Role</label>
    <select id="u_role">
      <option value="staff">Staff — can edit stock figures</option>
      <option value="manager">Manager — can also add items &amp; close periods</option>
      <option value="admin">Admin — full access incl. personnel</option>
    </select>
    <div class="modal-actions">
      <button class="btn btn-ghost" id="u_cancel">Cancel</button>
      <button class="btn btn-gold" id="u_save">Add</button>
    </div>`;
  openModal(html);
  $('#u_cancel').addEventListener('click', closeModal);
  $('#u_save').addEventListener('click', async () => {
    try {
      await API.createUser({
        full_name: $('#u_name').value.trim(),
        username: $('#u_username').value.trim(),
        password: $('#u_password').value,
        role: $('#u_role').value
      });
      closeModal();
      toast('Personnel added.');
      loadUsers();
    } catch (err) { toast(err.message, true); }
  });
});

/* ---------- AUDIT (admin) ---------- */
async function loadAudit() {
  const { log } = await API.getAuditLog();
  $('#auditBody').innerHTML = log.map(l => `
    <tr>
      <td>${new Date(l.created_at).toLocaleString()}</td>
      <td>${escapeHtml(l.username || '—')}</td>
      <td><span class="badge-cat">${l.action}</span></td>
      <td>${escapeHtml(l.entity)}${l.entity_id ? ' #' + l.entity_id : ''}</td>
      <td>${escapeHtml(l.details || '')}</td>
    </tr>`).join('');
}

/* ---------- change password modal ---------- */
$('#changePassBtn').addEventListener('click', () => {
  const html = `
    <h3>Change password</h3>
    <label>Current password</label><input id="cp_current" type="password">
    <label>New password (min 8 characters)</label><input id="cp_new" type="password">
    <div class="modal-actions">
      <button class="btn btn-ghost" id="cp_cancel">Cancel</button>
      <button class="btn btn-gold" id="cp_save">Update</button>
    </div>`;
  openModal(html);
  $('#cp_cancel').addEventListener('click', closeModal);
  $('#cp_save').addEventListener('click', async () => {
    try {
      await API.changePassword($('#cp_current').value, $('#cp_new').value);
      closeModal();
      toast('Password updated.');
    } catch (err) { toast(err.message, true); }
  });
});

/* ---------- modal helpers ---------- */
function openModal(html) {
  $('#modal').innerHTML = html;
  $('#modalBackdrop').classList.remove('hidden');
}
function closeModal() { $('#modalBackdrop').classList.add('hidden'); }
$('#modalBackdrop').addEventListener('click', (e) => { if (e.target === $('#modalBackdrop')) closeModal(); });

/* ---------- PWA ---------- */
if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => navigator.serviceWorker.register('/sw.js').catch(() => {}));
}

boot();
