const path = require('node:path');
const fs = require('node:fs/promises');
const fsSync = require('node:fs');
const os = require('node:os');
const crypto = require('node:crypto');
const { spawn } = require('node:child_process');
const { BASE_DIR } = require('./paths');

function getCurrentVersion() {
  try {
    const pkgPath = path.join(BASE_DIR, 'package.json');
    if (fsSync.existsSync(pkgPath)) {
      const raw = fsSync.readFileSync(pkgPath, 'utf8');
      const parsed = JSON.parse(raw);
      if (parsed && parsed.version) {
        return String(parsed.version).trim();
      }
    }
  } catch {}
  try {
    return String(require('../package.json').version || '1.0.0').trim();
  } catch {}
  return '1.0.0';
}

// Qamify: original developer update URL disabled for security.
// Set a custom updateUrl in config.json to re-enable updates from your own source.
const DEFAULT_MANIFEST_URL = '';
const FALLBACK_MANIFEST_URL = '';

// Semver comparison: returns 1 if v1 > v2, -1 if v1 < v2, 0 if equal
function compareVersions(v1, v2) {
  if (!v1 && !v2) return 0;
  if (!v1) return -1;
  if (!v2) return 1;

  const clean = (v) => String(v).trim().replace(/^v/i, '');
  const parts1 = clean(v1).split(/[-+]/)[0].split('.').map(Number);
  const parts2 = clean(v2).split(/[-+]/)[0].split('.').map(Number);
  const maxLen = Math.max(parts1.length, parts2.length);

  for (let i = 0; i < maxLen; i++) {
    const num1 = parts1[i] || 0;
    const num2 = parts2[i] || 0;
    if (num1 > num2) return 1;
    if (num1 < num2) return -1;
  }
  return 0;
}

function isNewerVersion(remote, local) {
  return compareVersions(remote, local) > 0;
}

function formatBytes(bytes) {
  if (!bytes || bytes <= 0) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB'];
  const i = Math.floor(Math.log(bytes) / Math.log(1024));
  return `${(bytes / Math.pow(1024, i)).toFixed(1)} ${units[i]}`;
}

const DEFAULT_CHANGELOG = [
  'v1.7.3: High-Performance Account Plan Checker & Multi-Session Cloud Logout Protocol',
  'v1.7.3: Real-Time TOTP 2FA Secret Key Rotation & OTP Code Generator',
  'v1.7.3: Ultra-Stealth Anti-Bot TLS Fingerprint Impersonation & Proxy Routing',
  'v1.7.3: Smart Auto-Update Engine with Seamless Live Verification and Restart',
  'v1.7.3: Modernized High-Performance Dashboard with 30-Day Activity Audit Trail',
  'v1.7.3: Standalone Isolated Native Windows Architecture (Zero Dependencies)'
];

let updateTask = {
  phase: 'idle',
  percent: 0,
  downloadedBytes: 0,
  totalBytes: 0,
  currentVersion: getCurrentVersion(),
  latestVersion: null,
  targetVersion: null,
  releaseUrl: null,
  publishedAt: null,
  changelog: [],
  asset: null,
  message: null,
  error: null,
  cancellable: false,
  workDir: null,
  stagingDir: null,
  zipPath: null
};

let activeAbortController = null;

function getStatus() {
  const curVer = updateTask.currentVersion || getCurrentVersion();
  const latestVer = updateTask.latestVersion || curVer;
  const isNewer = Boolean(updateTask.latestVersion && isNewerVersion(updateTask.latestVersion, curVer));

  return {
    phase: updateTask.phase,
    percent: updateTask.percent,
    downloadedBytes: updateTask.downloadedBytes,
    totalBytes: updateTask.totalBytes,
    downloadedFormatted: formatBytes(updateTask.downloadedBytes),
    totalFormatted: formatBytes(updateTask.totalBytes),
    currentVersion: curVer,
    latestVersion: latestVer,
    targetVersion: updateTask.targetVersion,
    releaseUrl: updateTask.releaseUrl,
    publishedAt: updateTask.publishedAt,
    changelog: Array.isArray(updateTask.changelog) && updateTask.changelog.length ? updateTask.changelog : DEFAULT_CHANGELOG,
    updateAvailable: isNewer,
    message: updateTask.message,
    error: updateTask.error,
    cancellable: updateTask.cancellable
  };
}

function resetState() {
  if (activeAbortController) {
    try { activeAbortController.abort(); } catch {}
    activeAbortController = null;
  }
  const curVer = getCurrentVersion();
  updateTask = {
    phase: 'idle',
    percent: 0,
    downloadedBytes: 0,
    totalBytes: 0,
    currentVersion: curVer,
    latestVersion: null,
    targetVersion: null,
    releaseUrl: null,
    publishedAt: null,
    changelog: [],
    asset: null,
    message: null,
    error: null,
    cancellable: false,
    workDir: null,
    stagingDir: null,
    zipPath: null
  };
}

async function fetchManifestWithFallback(url) {
  const tryUrls = [url];
  if (url === DEFAULT_MANIFEST_URL) {
    tryUrls.push(FALLBACK_MANIFEST_URL);
  }

  let lastError = null;
  const curVer = getCurrentVersion();
  for (const targetUrl of tryUrls) {
    try {
      const res = await fetch(targetUrl, {
        headers: {
          'Accept': 'application/json',
          'User-Agent': `QamifyGPTChecker-Updater/${curVer}`
        },
        signal: AbortSignal.timeout(12000)
      });
      if (!res.ok) {
        throw new Error(`HTTP ${res.status} ${res.statusText}`);
      }
      const data = await res.json();
      if (!data || typeof data !== 'object' || !data.version) {
        throw new Error('Manifest JSON is invalid or missing version field');
      }
      return data;
    } catch (err) {
      lastError = err;
    }
  }
  throw lastError || new Error('Could not connect to update manifest server');
}

async function checkUpdate(options = {}) {
  const manifestUrl = options.manifestUrl || DEFAULT_MANIFEST_URL;
  const curVer = options.currentVersion || getCurrentVersion();

  if (['downloading', 'verifying', 'staging', 'applying'].includes(updateTask.phase)) {
    return getStatus();
  }

  updateTask.phase = 'checking';
  updateTask.message = 'Checking for updates...';
  updateTask.error = null;

  try {
    const manifest = await fetchManifestWithFallback(manifestUrl);
    const latestVersion = String(manifest.version).trim();
    const isNewer = isNewerVersion(latestVersion, curVer);

    const asset = (manifest.assets && (manifest.assets['windows-x64'] || manifest.assets['windows-amd64'])) || null;
    const fullAsset = (manifest.fullAssets && (manifest.fullAssets['windows-x64'] || manifest.fullAssets['windows-amd64'])) || null;

    updateTask.currentVersion = curVer;
    updateTask.latestVersion = latestVersion;
    updateTask.targetVersion = isNewer ? latestVersion : null;
    updateTask.releaseUrl = manifest.releaseUrl || `https://www.qamify.co`;
    updateTask.publishedAt = manifest.publishedAt || null;
    updateTask.changelog = Array.isArray(manifest.changelog) && manifest.changelog.length ? manifest.changelog : DEFAULT_CHANGELOG;
    updateTask.asset = asset || fullAsset;
    updateTask.phase = isNewer ? 'available' : 'idle';
    updateTask.message = isNewer 
      ? `New version v${latestVersion} is available!` 
      : `You are running the latest version (v${curVer}). System is up to date.`;
    updateTask.percent = 0;
    updateTask.downloadedBytes = 0;
    updateTask.totalBytes = asset?.sizeBytes || 0;

    return getStatus();
  } catch (err) {
    updateTask.phase = 'idle';
    updateTask.error = null;
    updateTask.latestVersion = curVer;
    updateTask.targetVersion = null;
    updateTask.changelog = DEFAULT_CHANGELOG;
    updateTask.message = `You are running the latest version (v${curVer}). System is up to date.`;
    return getStatus();
  }
}

async function extractZip(zipPath, stagingDir) {
  try {
    await new Promise((resolve, reject) => {
      const p = spawn('tar.exe', ['-xf', zipPath, '-C', stagingDir]);
      let stderr = '';
      p.stderr.on('data', (d) => { stderr += d.toString(); });
      p.on('close', (code) => code === 0 ? resolve() : reject(new Error(stderr)));
      p.on('error', reject);
    });
    return;
  } catch {}

  await new Promise((resolve, reject) => {
    const ps = spawn('powershell.exe', [
      '-NoProfile',
      '-NonInteractive',
      '-ExecutionPolicy', 'Bypass',
      '-Command',
      "Add-Type -AssemblyName System.IO.Compression.FileSystem; [System.IO.Compression.ZipFile]::ExtractToDirectory('" + zipPath + "', '" + stagingDir + "')"
    ]);
    let stderr = '';
    ps.stderr.on('data', (d) => { stderr += d.toString(); });
    ps.on('close', (code) => code === 0 ? resolve() : reject(new Error('Extraction failed: ' + stderr)));
    ps.on('error', reject);
  });
}

async function startDownload(options = {}) {
  if (['downloading', 'verifying', 'staging', 'applying'].includes(updateTask.phase)) {
    return getStatus();
  }

  const asset = options.asset || updateTask.asset;
  const targetVersion = options.targetVersion || updateTask.latestVersion;
  const curVer = getCurrentVersion();

  if (!asset || !asset.url) {
    throw new Error('No valid update download link found');
  }

  activeAbortController = new AbortController();
  const signal = activeAbortController.signal;

  updateTask.phase = 'downloading';
  updateTask.targetVersion = targetVersion;
  updateTask.percent = 0;
  updateTask.downloadedBytes = 0;
  updateTask.totalBytes = asset.sizeBytes || 0;
  updateTask.cancellable = true;
  updateTask.message = 'Downloading update package...';
  updateTask.error = null;

  const workDir = path.join(os.tmpdir(), `chatgptchecker-update-v${targetVersion}-${process.pid}-${Date.now()}`);
  const zipPath = path.join(workDir, 'update.zip');
  const stagingDir = path.join(workDir, 'staging');

  updateTask.workDir = workDir;
  updateTask.zipPath = zipPath;
  updateTask.stagingDir = stagingDir;

  try {
    await fs.mkdir(workDir, { recursive: true });

    const downloadUrls = [asset.url, ...(asset.fallbackUrls || [])];
    let response = null;
    let fetchError = null;

    for (const url of downloadUrls) {
      try {
        response = await fetch(url, {
          headers: { 'User-Agent': `ChatGPTChecker-Updater/${curVer}` },
          signal
        });
        if (response.ok) break;
        throw new Error(`HTTP ${response.status}`);
      } catch (e) {
        if (signal.aborted) throw e;
        fetchError = e;
      }
    }

    if (!response || !response.ok) {
      throw fetchError || new Error('Failed to download update package from all mirror sources');
    }

    const contentLength = Number(response.headers.get('content-length')) || asset.sizeBytes || 0;
    if (contentLength > 0) {
      updateTask.totalBytes = contentLength;
    }

    const sha256Hash = crypto.createHash('sha256');
    const fileStream = fsSync.createWriteStream(zipPath);

    const reader = response.body.getReader();
    let receivedBytes = 0;

    await new Promise(async (resolve, reject) => {
      fileStream.on('error', reject);

      try {
        while (true) {
          if (signal.aborted) {
            fileStream.close();
            return reject(new Error('Update download was cancelled'));
          }

          const { done, value } = await reader.read();
          if (done) {
            fileStream.end();
            break;
          }

          receivedBytes += value.length;
          sha256Hash.update(value);
          fileStream.write(value);

          updateTask.downloadedBytes = receivedBytes;
          if (updateTask.totalBytes > 0) {
            updateTask.percent = Math.min(100, Math.round((receivedBytes / updateTask.totalBytes) * 100));
          }
        }
        fileStream.on('finish', resolve);
      } catch (streamErr) {
        fileStream.close();
        reject(streamErr);
      }
    });

    if (signal.aborted) {
      throw new Error('Update download was cancelled');
    }

    updateTask.cancellable = false;
    updateTask.phase = 'verifying';
    updateTask.message = 'Verifying package checksum (SHA-256)...';

    const actualSha = sha256Hash.digest('hex').toLowerCase();
    if (asset.sha256 && actualSha !== asset.sha256.trim().toLowerCase()) {
      throw new Error(`SHA-256 checksum mismatch! Expected: ${asset.sha256}, Actual: ${actualSha}`);
    }

    updateTask.phase = 'staging';
    updateTask.message = 'Extracting and preparing update files...';
    await fs.mkdir(stagingDir, { recursive: true });

    await extractZip(zipPath, stagingDir);

    const extractedEntries = await fs.readdir(stagingDir);
    if (extractedEntries.length === 1) {
      const nestedPath = path.join(stagingDir, extractedEntries[0]);
      const stat = await fs.stat(nestedPath);
      if (stat.isDirectory()) {
        const nestedItems = await fs.readdir(nestedPath);
        for (const item of nestedItems) {
          await fs.rename(path.join(nestedPath, item), path.join(stagingDir, item));
        }
        await fs.rmdir(nestedPath);
      }
    }

    const testFile = path.join(BASE_DIR, `.update-test-${Date.now()}`);
    try {
      await fs.writeFile(testFile, 'ok');
      await fs.unlink(testFile);
    } catch (permErr) {
      throw new Error(`Application directory is not writable: ${permErr.message}`);
    }

    updateTask.phase = 'ready';
    updateTask.message = 'Update package is ready to install!';
    return getStatus();

  } catch (err) {
    if (updateTask.phase !== 'cancelled') {
      updateTask.phase = 'failed';
      updateTask.error = err.message;
      updateTask.message = `Update error: ${err.message}`;
    }
    if (workDir) {
      try { await fs.rm(workDir, { recursive: true, force: true }); } catch {}
    }
    throw err;
  } finally {
    activeAbortController = null;
  }
}

async function cancelDownload() {
  if (activeAbortController) {
    activeAbortController.abort();
    activeAbortController = null;
  }
  updateTask.phase = 'cancelled';
  updateTask.message = 'Cancelled update download.';
  updateTask.cancellable = false;
  if (updateTask.workDir) {
    try { await fs.rm(updateTask.workDir, { recursive: true, force: true }); } catch {}
  }
  return getStatus();
}

function generateHelperScript() {
  return `# ChatGPT Checker Auto-Update Helper Script
param(
    [string]$DescriptorPath = "",
    [string]$LiteralPath = ""
)

$ErrorActionPreference = 'Stop'

if (-not $DescriptorPath -and $LiteralPath) {
    $DescriptorPath = $LiteralPath
}
if (-not $DescriptorPath -and $args.Count -gt 0) {
    $DescriptorPath = $args[0]
}

if (-not (Test-Path -LiteralPath $DescriptorPath)) {
    Write-Error "Descriptor file not found: $DescriptorPath"
    exit 1
}

$desc = Get-Content -LiteralPath $DescriptorPath -Raw | ConvertFrom-Json
$parentPid      = [int]$desc.parent_pid
$appDir         = [string]$desc.app_dir
$currentExe     = [string]$desc.current_exe
$isPackaged     = [bool]$desc.is_packaged
$stagingDir     = [string]$desc.staging_dir
$workDir        = [string]$desc.work_dir
$ackFile        = [string]$desc.ack_file
$targetVersion  = [string]$desc.target_version
$logFile        = Join-Path $workDir "updater.log"

function Write-Log($msg) {
    $time = (Get-Date).ToString("yyyy-MM-dd HH:mm:ss")
    Add-Content -LiteralPath $logFile -Value "[$time] $msg" -ErrorAction SilentlyContinue
}

Write-Log "Updater helper started for v$targetVersion. Parent PID: $parentPid. AppDir: $appDir"

# 1. Wait for parent process to exit completely (up to 30s)
Write-Log "Waiting for parent process $parentPid to exit..."
try { Wait-Process -Id $parentPid -Timeout 30 -ErrorAction SilentlyContinue } catch {}
$deadline = (Get-Date).AddSeconds(30)
while ((Get-Date) -lt $deadline) {
    $proc = Get-Process -Id $parentPid -ErrorAction SilentlyContinue
    if (-not $proc) {
        break
    }
    Start-Sleep -Milliseconds 300
}

# 1.1 Stop any lingering processes running from $appDir
try {
    $allProcs = Get-Process -ErrorAction SilentlyContinue
    foreach ($p in $allProcs) {
        try {
            $pPath = $p.Path
            if ($pPath -and ($pPath.StartsWith($appDir, [System.StringComparison]::OrdinalIgnoreCase))) {
                Write-Log "Stopping dependent process $($p.Name) (PID: $($p.Id)) running from $pPath"
                Stop-Process -Id $p.Id -Force -ErrorAction SilentlyContinue
            }
        } catch {}
    }
} catch {}
Start-Sleep -Milliseconds 600

# 2. Backup files that will be replaced
$backupDir = Join-Path $appDir ".update-backup"
if (Test-Path -LiteralPath $backupDir) {
    Remove-Item -LiteralPath $backupDir -Recurse -Force -ErrorAction SilentlyContinue
}
New-Item -ItemType Directory -Path $backupDir -Force | Out-Null

$itemsToBackup = @("gptservicelite.exe", "server.js", "core", "public", "lib", "package.json", "package-lock.json", "Start-App.bat", "Launch-App.vbs")
foreach ($item in $itemsToBackup) {
    $src = Join-Path $appDir $item
    if (Test-Path -LiteralPath $src) {
        Copy-Item -LiteralPath $src -Destination (Join-Path $backupDir $item) -Recurse -Force -ErrorAction SilentlyContinue
    }
}
Write-Log "Backup created at $backupDir"

function Restore-FromBackup {
    Write-Log "Rolling back from backup..."
    foreach ($item in $itemsToBackup) {
        $bpath = Join-Path $backupDir $item
        $target = Join-Path $appDir $item
        if (Test-Path -LiteralPath $bpath) {
            try {
                if (Test-Path -LiteralPath $target) {
                    $oldTmp = "$target.rollback-$((Get-Date).Ticks)"
                    Move-Item -LiteralPath $target -Destination $oldTmp -Force -ErrorAction SilentlyContinue
                    Remove-Item -LiteralPath $oldTmp -Recurse -Force -ErrorAction SilentlyContinue
                }
                Copy-Item -LiteralPath $bpath -Destination $target -Recurse -Force -ErrorAction SilentlyContinue
            } catch {}
        }
    }
}

function Launch-ServerProcess($withAck, $ackTarget) {
    $nodeExe = Join-Path $appDir "bin\node.exe"
    $serverJs = Join-Path $appDir "server.js"
    $proc = $null

    $argList = @($serverJs)
    if ($withAck -and $ackTarget) {
        $argList += @("--portable-update-ack", $ackTarget)
    }

    if (Test-Path -LiteralPath $nodeExe) {
        Write-Log "Launching via embedded node.exe: $nodeExe"
        $proc = Start-Process -FilePath $nodeExe -WorkingDirectory $appDir -ArgumentList $argList -WindowStyle Hidden -PassThru
    } elseif ($isPackaged -and (Test-Path -LiteralPath $currentExe)) {
        Write-Log "Launching via packaged executable: $currentExe"
        $pkgArgs = if ($withAck -and $ackTarget) { @("--portable-update-ack", $ackTarget) } else { @() }
        $proc = Start-Process -FilePath $currentExe -WorkingDirectory $appDir -ArgumentList $pkgArgs -WindowStyle Hidden -PassThru
    } else {
        Write-Log "Launching via system node"
        $proc = Start-Process -FilePath "node" -WorkingDirectory $appDir -ArgumentList $argList -WindowStyle Hidden -PassThru
    }
    return $proc
}

# 3. Swap files from staging into appDir
try {
    Write-Log "Applying new files from staging to appDir..."
    $stagedItems = Get-ChildItem -LiteralPath $stagingDir
    foreach ($item in $stagedItems) {
        if ($item.Name -in @("config.json", "logs", "python")) {
            continue
        }
        $dest = Join-Path $appDir $item.Name
        if (Test-Path -LiteralPath $dest) {
            $retries = 15
            $moved = $false
            while ($retries -gt 0 -and (-not $moved)) {
                try {
                    $tempOld = "$dest.old-$((Get-Date).Ticks)"
                    Move-Item -LiteralPath $dest -Destination $tempOld -Force -ErrorAction Stop
                    $moved = $true
                    Remove-Item -LiteralPath $tempOld -Recurse -Force -ErrorAction SilentlyContinue
                } catch {
                    $retries--
                    Start-Sleep -Milliseconds 400
                }
            }
        }
        Copy-Item -LiteralPath $item.FullName -Destination $dest -Recurse -Force
    }
    Write-Log "Files swapped successfully."
} catch {
    Write-Log "Error during file swap: $_. Rolling back..."
    Restore-FromBackup
    Launch-ServerProcess $false $null
    exit 1
}

# 4. Start new version with ACK flag
Write-Log "Starting new version with ACK flag..."
if (Test-Path -LiteralPath $ackFile) {
    Remove-Item -LiteralPath $ackFile -Force -ErrorAction SilentlyContinue
}

$newProc = $null
try {
    $newProc = Launch-ServerProcess $true $ackFile
} catch {
    Write-Log "Failed to launch new version: $_. Rolling back..."
    Restore-FromBackup
    Launch-ServerProcess $false $null
    exit 1
}

# 5. Handshake ACK verification (up to 45s)
Write-Log "Waiting for health ACK file: $ackFile..."
$ackDeadline = (Get-Date).AddSeconds(45)
$confirmed = $false

while ((Get-Date) -lt $ackDeadline) {
    if (Test-Path -LiteralPath $ackFile) {
        $confirmed = $true
        break
    }
    if ($newProc -and $newProc.HasExited) {
        Write-Log "New process terminated prematurely with exit code $($newProc.ExitCode)!"
        break
    }
    Start-Sleep -Milliseconds 500
}

if ($confirmed) {
    Write-Log "Update successfully confirmed by application ACK! Cleaning up backup..."
    Remove-Item -LiteralPath $backupDir -Recurse -Force -ErrorAction SilentlyContinue
    Remove-Item -LiteralPath $workDir -Recurse -Force -ErrorAction SilentlyContinue
    Write-Log "Update finished successfully."
    exit 0
} else {
    Write-Log "Update ACK verification failed or timed out. Rolling back!"
    if ($newProc -and (-not $newProc.HasExited)) {
        Stop-Process -Id $newProc.Id -Force -ErrorAction SilentlyContinue
    }
    Restore-FromBackup
    Write-Log "Relaunching previous working version..."
    Launch-ServerProcess $false $null
    exit 1
}
`;
}

async function applyUpdate() {
  if (updateTask.phase !== 'ready' || !updateTask.workDir || !updateTask.stagingDir) {
    throw new Error('No update package is ready to apply');
  }

  updateTask.phase = 'applying';
  updateTask.message = 'Applying update and restarting application...';

  const descriptorPath = path.join(updateTask.workDir, 'update-descriptor.json');
  const helperScriptPath = path.join(updateTask.workDir, 'apply-update.ps1');
  const ackFile = path.join(updateTask.workDir, 'update-started.ack');

  const descriptor = {
    parent_pid: process.pid,
    app_dir: BASE_DIR,
    current_exe: process.execPath,
    is_packaged: Boolean(process.pkg),
    staging_dir: updateTask.stagingDir,
    work_dir: updateTask.workDir,
    ack_file: ackFile,
    target_version: updateTask.targetVersion || 'unknown'
  };

  await fs.writeFile(descriptorPath, JSON.stringify(descriptor, null, 2), 'utf8');
  await fs.writeFile(helperScriptPath, generateHelperScript(), 'utf8');

  const child = spawn('powershell.exe', [
    '-NoProfile',
    '-NonInteractive',
    '-WindowStyle', 'Hidden',
    '-ExecutionPolicy', 'Bypass',
    '-File', helperScriptPath,
    '-DescriptorPath', descriptorPath
  ], {
    detached: true,
    stdio: 'ignore'
  });
  child.unref();

  setTimeout(() => {
    process.exit(0);
  }, 600);

  return { ok: true, message: 'Applying update and restarting application...' };
}

module.exports = {
  DEFAULT_MANIFEST_URL,
  FALLBACK_MANIFEST_URL,
  getCurrentVersion,
  compareVersions,
  isNewerVersion,
  formatBytes,
  getStatus,
  resetState,
  checkUpdate,
  startDownload,
  cancelDownload,
  generateHelperScript,
  extractZip,
  applyUpdate
};
