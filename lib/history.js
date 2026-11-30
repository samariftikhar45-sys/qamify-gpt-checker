const fs = require('node:fs/promises');
const path = require('node:path');
const { BASE_DIR } = require('./paths');

const HISTORY_PATH = path.join(BASE_DIR, 'history.json');
const MAX_ENTRIES = 1000;
const PRUNE_TO    = 800;

// In-memory write lock — prevents concurrent file corruption
let writing = false;
const writeQueue = [];

async function flushQueue() {
  if (writing || writeQueue.length === 0) return;
  writing = true;
  const task = writeQueue.shift();
  try { await task(); } finally {
    writing = false;
    flushQueue();
  }
}

async function readHistory() {
  try {
    const raw = await fs.readFile(HISTORY_PATH, 'utf8');
    const arr = JSON.parse(raw);
    return Array.isArray(arr) ? arr : [];
  } catch {
    return [];
  }
}

// Append one or many result objects from check-plan.
// Stores only: ts, email, plan, ok, daysLeft, error (truncated).
function appendHistory(results) {
  const entries = (Array.isArray(results) ? results : [results])
    .filter(r => r && r.email)
    .map(r => ({
      ts: Date.now(),
      email: r.email,
      plan:  r.ok ? (r.plan || 'free') : null,
      ok:    Boolean(r.ok),
      daysLeft: r.ok && r.daysLeft != null ? r.daysLeft : null,
      err: !r.ok ? String(r.error || r.status || 'fail').slice(0, 60) : null,
    }));

  if (entries.length === 0) return;

  writeQueue.push(async () => {
    const existing = await readHistory();
    const combined = existing.concat(entries);
    const pruned   = combined.length > MAX_ENTRIES ? combined.slice(combined.length - PRUNE_TO) : combined;
    await fs.writeFile(HISTORY_PATH, JSON.stringify(pruned), 'utf8');
  });
  flushQueue();
}

async function clearHistory() {
  await fs.writeFile(HISTORY_PATH, '[]', 'utf8');
}

module.exports = { readHistory, appendHistory, clearHistory };
