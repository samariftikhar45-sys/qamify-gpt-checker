const { spawn } = require('node:child_process');
const { resolve } = require('node:path');
const fsSync = require('node:fs');
const { BASE_DIR, DEFAULT_PYTHON } = require('./paths');

const CORE_DIR = resolve(BASE_DIR, 'core');

// Per-script timeout in ms (default 60 s); override via PYTHON_TIMEOUT env var.
const SCRIPT_TIMEOUT_MS = Math.max(10000, parseInt(process.env.PYTHON_TIMEOUT, 10) || 60000);

// Spawn one of the core/*.py scripts and parse its last `__RESULT__{json}` stdout line -- same
// contract every script in core/ uses. Returns the parsed object, or {ok:false, error} if the
// process failed to produce one.
// `proxy` (optional) is handed to the script via the PROXY env var -- login_service._make_session
// routes every request through it. Empty/undefined -> direct connection.
function runPython(script, args, proxy) {
  return new Promise((resolvePromise) => {
    const pythonExe = process.env.PYTHON_BIN || DEFAULT_PYTHON;
    const env = { ...process.env };
    if (proxy && typeof proxy === 'string' && proxy.trim()) {
      env.PROXY = proxy.trim();
    } else {
      delete env.PROXY;
    }
    let scriptPath = resolve(CORE_DIR, script);
    if (!fsSync.existsSync(scriptPath) && fsSync.existsSync(scriptPath + 'c')) {
      scriptPath = scriptPath + 'c';
    }
    const py = spawn(pythonExe, [scriptPath, ...args], { env });
    let out = '';
    let errTail = '';
    let settled = false;

    function settle(result) {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      resolvePromise(result);
    }

    // Kill the subprocess if it exceeds the timeout
    const timer = setTimeout(() => {
      try { py.kill('SIGKILL'); } catch {}
      console.error(`[runPython] ${script} timed out after ${SCRIPT_TIMEOUT_MS}ms`);
      settle({ ok: false, error: `script timed out after ${SCRIPT_TIMEOUT_MS}ms` });
    }, SCRIPT_TIMEOUT_MS);

    py.stdout.on('data', (d) => (out += d));
    py.stderr.on('data', (d) => (errTail = String(d).slice(-500)));
    py.on('error', (e) => settle({ ok: false, error: 'spawn failed: ' + e.message }));
    py.on('close', () => {
      const line = out
        .split(/\r?\n/)
        .reverse()
        .find((l) => l.startsWith('__RESULT__'));
      if (!line) {
        console.error(`[runPython] ${script} produced no result. stderr tail:\n${errTail}`);
        settle({ ok: false, error: errTail || 'no result from script' });
        return;
      }
      try {
        const parsed = JSON.parse(line.slice('__RESULT__'.length));
        if (!parsed.ok) console.error(`[runPython] ${script} failed (${parsed.error}). stderr tail:\n${errTail}`);
        settle(parsed);
      } catch (e) {
        settle({ ok: false, error: 'bad script json: ' + e.message });
      }
    });
  });
}

module.exports = { runPython };
