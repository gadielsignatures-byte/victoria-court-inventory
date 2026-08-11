const express = require('express');
const db = require('../db/database');
const { logAction } = require('../db/audit');
const { requireAuth, requireRole } = require('../middleware/auth');

const router = express.Router();
router.use(requireAuth);

// All designated personnel (admin, manager, staff) can view.
router.get('/', (req, res) => {
  const rows = db.prepare(`
    SELECT i.*, c.name AS category_name
    FROM items i
    LEFT JOIN categories c ON c.id = i.category_id
    WHERE i.active = 1
    ORDER BY c.sort_order, i.sn
  `).all();
  res.json({ items: rows });
});

router.get('/categories', (req, res) => {
  res.json({ categories: db.prepare('SELECT * FROM categories ORDER BY sort_order').all() });
});

router.get('/:id', (req, res) => {
  const item = db.prepare('SELECT * FROM items WHERE id = ?').get(req.params.id);
  if (!item) return res.status(404).json({ error: 'Item not found.' });
  res.json({ item });
});

// Only admin/manager/staff (i.e. anyone authenticated) may edit stock figures —
// adjust the roles below if you want to restrict editing further.
const EDIT_ROLES = ['admin', 'manager', 'staff'];

router.post('/', requireRole('admin', 'manager'), (req, res) => {
  const { name, category_id, opening_stock = 0, new_stock = 0, rate = 0, qty_sold = 0, low_stock_threshold = 5 } = req.body || {};
  if (!name || !name.trim()) return res.status(400).json({ error: 'Item name is required.' });

  const maxSn = db.prepare('SELECT MAX(sn) AS m FROM items').get().m || 0;
  const info = db.prepare(`
    INSERT INTO items (sn, name, category_id, opening_stock, new_stock, rate, qty_sold, low_stock_threshold, updated_by)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(maxSn + 1, name.trim(), category_id || null, opening_stock, new_stock, rate, qty_sold, low_stock_threshold, req.user.id);

  logAction(req, 'CREATE', 'item', info.lastInsertRowid, { name });
  const item = db.prepare('SELECT * FROM items WHERE id = ?').get(info.lastInsertRowid);
  res.status(201).json({ item });
});

router.put('/:id', requireRole(...EDIT_ROLES), (req, res) => {
  const existing = db.prepare('SELECT * FROM items WHERE id = ?').get(req.params.id);
  if (!existing) return res.status(404).json({ error: 'Item not found.' });

  const fields = ['name', 'category_id', 'opening_stock', 'new_stock', 'rate', 'qty_sold', 'low_stock_threshold'];
  const updates = {};
  fields.forEach(f => { if (req.body[f] !== undefined) updates[f] = req.body[f]; });

  if (Object.keys(updates).length === 0) {
    return res.status(400).json({ error: 'No valid fields to update.' });
  }

  const setClause = Object.keys(updates).map(f => `${f} = @${f}`).join(', ');
  db.prepare(`UPDATE items SET ${setClause}, updated_by = @updated_by, updated_at = datetime('now') WHERE id = @id`)
    .run({ ...updates, updated_by: req.user.id, id: req.params.id });

  logAction(req, 'UPDATE', 'item', req.params.id, updates);
  const item = db.prepare('SELECT * FROM items WHERE id = ?').get(req.params.id);
  res.json({ item });
});

router.delete('/:id', requireRole('admin'), (req, res) => {
  const existing = db.prepare('SELECT * FROM items WHERE id = ?').get(req.params.id);
  if (!existing) return res.status(404).json({ error: 'Item not found.' });
  db.prepare('UPDATE items SET active = 0 WHERE id = ?').run(req.params.id);
  logAction(req, 'DELETE', 'item', req.params.id, { name: existing.name });
  res.json({ success: true });
});

// Close out the current period: archive every item's current figures into
// stock_history, then roll balance forward as tomorrow's opening stock and
// zero out new_stock / qty_sold for the next count.
router.post('/close-period', requireRole('admin', 'manager'), (req, res) => {
  const { period_label } = req.body || {};
  const label = (period_label && period_label.trim()) || new Date().toISOString().slice(0, 10);

  const items = db.prepare('SELECT * FROM items WHERE active = 1').all();
  const insertHistory = db.prepare(`
    INSERT INTO stock_history (item_id, item_name, period_label, opening_stock, new_stock, total_stock, rate, qty_sold, amount, balance, closed_by)
    VALUES (@item_id, @item_name, @period_label, @opening_stock, @new_stock, @total_stock, @rate, @qty_sold, @amount, @balance, @closed_by)
  `);
  const rollForward = db.prepare(`
    UPDATE items SET opening_stock = ?, new_stock = 0, qty_sold = 0, updated_by = ?, updated_at = datetime('now')
    WHERE id = ?
  `);

  const tx = db.transaction((rows) => {
    rows.forEach(it => {
      insertHistory.run({
        item_id: it.id,
        item_name: it.name,
        period_label: label,
        opening_stock: it.opening_stock,
        new_stock: it.new_stock,
        total_stock: it.total_stock,
        rate: it.rate,
        qty_sold: it.qty_sold,
        amount: it.amount,
        balance: it.balance,
        closed_by: req.user.id
      });
      rollForward.run(it.balance, req.user.id, it.id);
    });
  });
  tx(items);

  logAction(req, 'CLOSE_PERIOD', 'items', null, { period_label: label, count: items.length });
  res.json({ success: true, period_label: label, items_archived: items.length });
});

module.exports = router;
