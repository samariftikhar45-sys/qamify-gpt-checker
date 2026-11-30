const path = require('node:path');

// When bundled by pkg, __dirname points inside the read-only snapshot -- but core/*.py (spawned by
// an external python) and public/ (served from disk) live as REAL files next to the .exe. So the
// app base is the exe's folder when packaged, otherwise the repo root (this file sits in lib/).
const BASE_DIR = process.pkg ? path.dirname(process.execPath) : path.join(__dirname, '..');

const fsSync = require('node:fs');

// Packaged builds ship an embedded Python at <base>/python/python.exe.
// If present on disk, always prefer embedded python; otherwise fallback to system python.
const embeddedPython = path.join(BASE_DIR, 'python', 'python.exe');
const DEFAULT_PYTHON = fsSync.existsSync(embeddedPython)
  ? embeddedPython
  : (process.platform === 'win32' ? 'python' : 'python3');

module.exports = { BASE_DIR, DEFAULT_PYTHON };
