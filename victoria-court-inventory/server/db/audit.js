const db = require('./database');

const insertLog = db.prepare(`
  INSERT INTO audit_log (user_id, username, action, entity, entity_id, details, ip)
  VALUES (?, ?, ?, ?, ?, ?, ?)
`);

function logAction(req, action, entity, entityId, details) {
  const user = req.user || {};
  insertLog.run(
    user.id || null,
    user.username || 'unknown',
    action,
    entity,
    entityId || null,
    details ? JSON.stringify(details) : null,
    req.ip || null
  );
}

module.exports = { logAction };
