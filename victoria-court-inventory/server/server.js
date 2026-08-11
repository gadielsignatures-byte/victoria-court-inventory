require('dotenv').config();
const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const path = require('path');
const rateLimit = require('express-rate-limit');

if (!process.env.JWT_SECRET) {
  console.error('\nFATAL: JWT_SECRET is not set. Copy .env.example to .env and set a strong random secret.\n');
  process.exit(1);
}

require('./db/seed')(); // ensures DB + admin user + items exist on first run

const app = express();
const PORT = process.env.PORT || 4000;

app.use(helmet({
  contentSecurityPolicy: false // relaxed for the bundled static frontend; tighten if serving elsewhere
}));
app.use(cors({ origin: process.env.CORS_ORIGIN || true, credentials: true }));
app.use(express.json({ limit: '2mb' }));

// General API rate limit (separate, stricter limit applied to /auth/login itself)
app.use('/api/', rateLimit({ windowMs: 60 * 1000, max: 120 }));

app.use('/api/auth', require('./routes/auth'));
app.use('/api/items', require('./routes/items'));
app.use('/api/users', require('./routes/users'));
app.use('/api/spreadsheet', require('./routes/spreadsheet'));
app.use('/api/reports', require('./routes/reports'));

app.get('/api/health', (req, res) => res.json({ status: 'ok', time: new Date().toISOString() }));

// Serve the frontend (works identically on mobile/desktop browsers — iOS, Android, PC —
// and can be installed as a PWA via the manifest in /public).
app.use(express.static(path.join(__dirname, '..', 'public')));
app.get('*', (req, res) => {
  if (req.path.startsWith('/api/')) return res.status(404).json({ error: 'Not found.' });
  res.sendFile(path.join(__dirname, '..', 'public', 'index.html'));
});

// Central error handler
app.use((err, req, res, next) => {
  console.error(err);
  res.status(500).json({ error: 'Something went wrong on the server.' });
});

app.listen(PORT, () => {
  console.log(`Victoria Court Inventory server running on port ${PORT}`);
});
