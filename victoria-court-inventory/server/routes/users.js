const express = require('express');
const bcrypt = require('bcryptjs');
const db = require('../db/database');
const { logAction } = require('../db/audit');
const { requireAuth, requireRole } = require('../middleware/auth');

const router = express.Router();
router.use(requireAuth, requireRole('admin'));

router.get('/', (req, res) => {
  const users = db.prepare('SELECT id, username, full_name, role, active, created_at, last_login FROM users ORDER BY created_at').all();
  res.json({ users });
});

router.post('/', (req, res) => {
  const { username, password, full_name, role = 'staff' } = req.body || {};
  if (!username || !password || !full_name) {
    return res.status(400).json({ error: 'Username, password, and full name are required.' });
  }
  if (password.length < 8) return res.status(400).json({ error: 'Password must be at least 8 characters.' });
  if (!['admin', 'manager', 'staff'].includes(role)) return res.status(400).json({ error: 'Invalid role.' });

  const existing = db.prepare('SELECT id FROM users WHERE username = ?').get(username);
  if (existing) return res.status(409).json({ error: 'That username is already taken.' });

  const hash = bcrypt.hashSync(password, 12);
  const info = db.prepare('INSERT INTO users (username, password_hash, full_name, role) VALUES (?, ?, ?, ?)')
    .run(username, hash, full_name, role);

  logAction(req, 'CREATE', 'user', info.lastInsertRowid, { username, role });
  res.status(201).json({ id: info.lastInsertRowid });
});

router.put('/:id', (req, res) => {
  const { full_name, role, active } = req.body || {};
  const updates = {};
  if (full_name !== undefined) updates.full_name = full_name;
  if (role !== undefined) {
    if (!['admin', 'manager', 'staff'].includes(role)) return res.status(400).json({ error: 'Invalid role.' });
    updates.role = role;
  }
  if (active !== undefined) updates.active = active ? 1 : 0;
  if (Object.keys(updates).length === 0) return res.status(400).json({ error: 'No fields to update.' });

  const setClause = Object.keys(updates).map(f => `${f} = @${f}`).join(', ');
  db.prepare(`UPDATE users SET ${setClause} WHERE id = @id`).run({ ...updates, id: req.params.id });
  logAction(req, 'UPDATE', 'user', req.params.id, updates);
  res.json({ success: true });
});

router.post('/:id/reset-password', (req, res) => {
  const { new_password } = req.body || {};
  if (!new_password || new_password.length < 8) return res.status(400).json({ error: 'Password must be at least 8 characters.' });
  const hash = bcrypt.hashSync(new_password, 12);
  db.prepare('UPDATE users SET password_hash = ? WHERE id = ?').run(hash, req.params.id);
  logAction(req, 'RESET_PASSWORD', 'user', req.params.id, null);
  res.json({ success: true });
});

module.exports = router;
