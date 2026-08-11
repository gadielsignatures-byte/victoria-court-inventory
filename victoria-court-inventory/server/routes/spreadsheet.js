const express = require('express');
const ExcelJS = require('exceljs');
const multer = require('multer');
const db = require('../db/database');
const { logAction } = require('../db/audit');
const { requireAuth, requireRole } = require('../middleware/auth');

const router = express.Router();
router.use(requireAuth);

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024 } // 5MB
});

router.get('/export', async (req, res) => {
  const rows = db.prepare(`
    SELECT i.sn, i.name, c.name AS category_name, i.opening_stock, i.new_stock, i.total_stock,
           i.rate, i.qty_sold, i.amount, i.balance
    FROM items i LEFT JOIN categories c ON c.id = i.category_id
    WHERE i.active = 1
    ORDER BY c.sort_order, i.sn
  `).all();

  const wb = new ExcelJS.Workbook();
  wb.creator = 'Victoria Court Inventory';
  const ws = wb.addWorksheet('Inventory');
  ws.columns = [
    { header: 'S/N', key: 'sn', width: 6 },
    { header: 'Item', key: 'name', width: 26 },
    { header: 'Category', key: 'category_name', width: 20 },
    { header: 'Opening Stock', key: 'opening_stock', width: 13 },
    { header: 'New Stock', key: 'new_stock', width: 11 },
    { header: 'Total Stock', key: 'total_stock', width: 11 },
    { header: 'Rate', key: 'rate', width: 10 },
    { header: 'Qty Sold', key: 'qty_sold', width: 10 },
    { header: 'Amount', key: 'amount', width: 12 },
    { header: 'Balance', key: 'balance', width: 10 }
  ];
  ws.getRow(1).font = { bold: true };
  rows.forEach(r => ws.addRow(r));

  logAction(req, 'EXPORT', 'items', null, { format: 'xlsx', count: rows.length });
  res.setHeader('Content-Disposition', `attachment; filename="victoria-court-inventory-${new Date().toISOString().slice(0,10)}.xlsx"`);
  res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
  await wb.xlsx.write(res);
  res.end();
});

router.get('/export-history', async (req, res) => {
  const rows = db.prepare(`SELECT * FROM stock_history ORDER BY closed_at DESC, item_id`).all();
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet('History');
  ws.columns = [
    { header: 'Period', key: 'period_label', width: 14 },
    { header: 'Item', key: 'item_name', width: 26 },
    { header: 'Opening Stock', key: 'opening_stock', width: 13 },
    { header: 'New Stock', key: 'new_stock', width: 11 },
    { header: 'Total Stock', key: 'total_stock', width: 11 },
    { header: 'Rate', key: 'rate', width: 10 },
    { header: 'Qty Sold', key: 'qty_sold', width: 10 },
    { header: 'Amount', key: 'amount', width: 12 },
    { header: 'Balance', key: 'balance', width: 10 },
    { header: 'Closed At', key: 'closed_at', width: 20 }
  ];
  ws.getRow(1).font = { bold: true };
  rows.forEach(r => ws.addRow(r));

  res.setHeader('Content-Disposition', `attachment; filename="victoria-court-stock-history.xlsx"`);
  res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
  await wb.xlsx.write(res);
  res.end();
});

// Bulk update New Stock / Rate / Qty Sold from an uploaded spreadsheet.
// Matches rows by item name (case-insensitive). Admin/manager only.
router.post('/import', requireRole('admin', 'manager'), upload.single('file'), async (req, res) => {
  if (!req.file) return res.status(400).json({ error: 'No file uploaded.' });

  const wb = new ExcelJS.Workbook();
  try {
    await wb.xlsx.load(req.file.buffer);
  } catch (err) {
    return res.status(400).json({ error: 'Could not read spreadsheet. Please upload a valid .xlsx file exported from this system.' });
  }

  const ws = wb.worksheets[0];
  if (!ws) return res.status(400).json({ error: 'The uploaded file has no worksheet.' });

  const headerRow = ws.getRow(1).values; // 1-indexed; index 0 is unused
  const colIndex = {};
  headerRow.forEach((val, idx) => {
    if (!val) return;
    colIndex[String(val).trim().toLowerCase()] = idx;
  });
  const nameCol = colIndex['item'] || colIndex['name'];
  if (!nameCol) return res.status(400).json({ error: 'The spreadsheet must have an "Item" column.' });

  const findByName = db.prepare('SELECT id FROM items WHERE lower(name) = lower(?) AND active = 1');
  const update = db.prepare(`
    UPDATE items SET new_stock = COALESCE(?, new_stock), rate = COALESCE(?, rate), qty_sold = COALESCE(?, qty_sold),
    updated_by = ?, updated_at = datetime('now') WHERE id = ?
  `);

  let updated = 0;
  const skipped = [];

  const tx = db.transaction(() => {
    for (let r = 2; r <= ws.rowCount; r++) {
      const row = ws.getRow(r);
      const name = row.getCell(nameCol).value;
      if (!name) continue;
      const match = findByName.get(String(name).trim());
      if (!match) { skipped.push(String(name)); continue; }

      const readNum = (colKey) => {
        if (!colIndex[colKey]) return null;
        const v = row.getCell(colIndex[colKey]).value;
        return (v === null || v === undefined || v === '') ? null : Number(v);
      };
      const newStock = readNum('new stock');
      const rate = readNum('rate');
      const qtySold = readNum('qty sold');

      update.run(newStock, rate, qtySold, req.user.id, match.id);
      updated++;
    }
  });
  tx();

  logAction(req, 'IMPORT', 'items', null, { updated, skipped_count: skipped.length });
  res.json({ success: true, updated, skipped });
});

module.exports = router;
