const express = require('express');
const db = require('../db/database');
const { requireAuth, requireRole } = require('../middleware/auth');

const router = express.Router();
router.use(requireAuth);

router.get('/summary', (req, res) => {
  const totals = db.prepare(`
    SELECT COUNT(*) AS item_count, SUM(amount) AS total_sales_amount,
           SUM(qty_sold) AS total_units_sold, SUM(total_stock) AS total_units_in_stock
    FROM items WHERE active = 1
  `).get();
  const lowStock = db.prepare(`SELECT * FROM items WHERE active = 1 AND balance <= low_stock_threshold ORDER BY balance ASC`).all();
  res.json({ totals, low_stock: lowStock });
});

router.get('/top-selling', (req, res) => {
  const limit = Math.min(parseInt(req.query.limit) || 10, 50);
  const rows = db.prepare(`
    SELECT name, qty_sold, amount FROM items WHERE active = 1 ORDER BY qty_sold DESC LIMIT ?
  `).all(limit);
  res.json({ items: rows });
});

// Query historical periods, optionally filtered by item name or date range.
router.get('/history', (req, res) => {
  const { item, from, to, period_label } = req.query;
  let sql = 'SELECT * FROM stock_history WHERE 1=1';
  const params = [];
  if (item) { sql += ' AND item_name LIKE ?'; params.push(`%${item}%`); }
  if (period_label) { sql += ' AND period_label = ?'; params.push(period_label); }
  if (from) { sql += ' AND closed_at >= ?'; params.push(from); }
  if (to) { sql += ' AND closed_at <= ?'; params.push(to); }
  sql += ' ORDER BY closed_at DESC LIMIT 1000';
  res.json({ history: db.prepare(sql).all(...params) });
});

router.get('/audit-log', requireRole('admin'), (req, res) => {
  const limit = Math.min(parseInt(req.query.limit) || 200, 1000);
  const rows = db.prepare('SELECT * FROM audit_log ORDER BY created_at DESC LIMIT ?').all(limit);
  res.json({ log: rows });
});

module.exports = router;
