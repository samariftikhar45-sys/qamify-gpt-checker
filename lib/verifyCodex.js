const { parseCombo } = require('./validate');

const MAX_BATCH = 20;

async function verifyCodexBatch(rawText, onResult) {
  const lines = String(rawText || '').split(/\r?\n/).map((l) => l.trim()).filter(Boolean).slice(0, MAX_BATCH);
  const results = [];
  for (const line of lines) {
    const combo = parseCombo(line);
    const r = {
      email: combo ? combo.email : line,
      ok: false,
      combo: combo ? combo.combo : line,
      status: 'unavailable',
      error: 'Verify Codex (5SIM) module is not included in this build'
    };
    results.push(r);
    if (onResult) await onResult(r);
  }
  return results;
}

module.exports = { verifyCodexBatch, MAX_BATCH };
