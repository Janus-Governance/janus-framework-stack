const fs = require("fs");

function readJsonArray(filePath) {
  const raw = fs.readFileSync(filePath, "utf8");
  const parsed = JSON.parse(raw);
  if (!Array.isArray(parsed)) {
    throw new Error(`Expected JSON array in ${filePath}`);
  }
  return parsed;
}

function writeJsonArray(filePath, value) {
  fs.writeFileSync(filePath, JSON.stringify(value, null, 2) + "\n", "utf8");
}

function writeAuditEvents(auditLogPath, auditEvents) {
  // The array-based writer serves only the illustrative omission history.
  if (!Array.isArray(auditEvents) || auditEvents.some((event) =>
    event?.type !== "OMISSION_DETECTED" || Object.hasOwn(event, "event_type")
  )) {
    throw new Error("ILLUSTRATIVE_OMISSIONS_ONLY");
  }
  if (auditEvents.length === 0) return auditEvents;
  const existing = readJsonArray(auditLogPath);
  for (const e of auditEvents) {
    existing.push(e);
  }
  writeJsonArray(auditLogPath, existing);
  return auditEvents;
}

module.exports = {
  writeAuditEvents,
};
