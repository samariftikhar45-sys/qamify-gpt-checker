const https = require('node:https');
const http = require('node:http');

// ISPs in Pakistan block api.telegram.org via DPI on TLS SNI.
// Solution: route through a Cloudflare Worker relay (free, globally available).
// If no relay is configured, falls back to direct connection attempts.

let _relayBaseUrl = ''; // e.g. https://your-worker.workers.dev

function setTelegramRelay(url) {
  _relayBaseUrl = (url || '').replace(/\/+$/, '');
}

function getTelegramRelay() {
  return _relayBaseUrl;
}

async function resolveTelegramIP() {
  try {
    const { Resolver } = require('node:dns').promises;
    const resolver = new Resolver();
    resolver.setServers(['1.1.1.1', '8.8.8.8']);
    const addrs = await resolver.resolve4('api.telegram.org');
    return addrs[0] || null;
  } catch {
    return null;
  }
}

function httpPost(urlStr, body, timeoutMs) {
  return new Promise((resolve, reject) => {
    const parsed = new URL(urlStr);
    const lib = parsed.protocol === 'https:' ? https : http;
    const bodyStr = typeof body === 'string' ? body : JSON.stringify(body);

    const req = lib.request({
      hostname: parsed.hostname,
      port: parsed.port || (parsed.protocol === 'https:' ? 443 : 80),
      path: parsed.pathname + parsed.search,
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Content-Length': Buffer.byteLength(bodyStr)
      },
      timeout: timeoutMs
    }, res => {
      let d = '';
      res.on('data', c => { d += c; });
      res.on('end', () => {
        try { resolve(JSON.parse(d)); }
        catch { resolve({ ok: false, error: 'invalid response' }); }
      });
    });
    req.on('error', reject);
    req.on('timeout', () => { req.destroy(); reject(new Error('Request timed out')); });
    req.write(bodyStr);
    req.end();
  });
}

function httpPostDirect(ip, path, body, timeoutMs) {
  return new Promise((resolve, reject) => {
    const bodyStr = typeof body === 'string' ? body : JSON.stringify(body);
    const req = https.request({
      host: ip,
      port: 443,
      path,
      method: 'POST',
      servername: 'api.telegram.org',
      headers: {
        'Host': 'api.telegram.org',
        'Content-Type': 'application/json',
        'Content-Length': Buffer.byteLength(bodyStr)
      },
      timeout: timeoutMs
    }, res => {
      let d = '';
      res.on('data', c => { d += c; });
      res.on('end', () => {
        try { resolve(JSON.parse(d)); }
        catch { resolve({ ok: false, error: 'invalid response' }); }
      });
    });
    req.on('error', reject);
    req.on('timeout', () => { req.destroy(); reject(new Error('Request timed out')); });
    req.write(bodyStr);
    req.end();
  });
}

async function telegramPost(botToken, method, body, timeoutMs = 12000) {
  // 1. Try relay URL first (bypasses all ISP blocking)
  if (_relayBaseUrl) {
    try {
      const relayUrl = `${_relayBaseUrl}/bot${botToken}/${method}`;
      return await httpPost(relayUrl, body, timeoutMs);
    } catch {}
  }

  // 2. Try direct connection (works when Telegram is not blocked)
  try {
    const directUrl = `https://api.telegram.org/bot${botToken}/${method}`;
    return await httpPost(directUrl, body, timeoutMs);
  } catch {}

  // 3. Try via DNS bypass: resolve via Cloudflare DNS, connect to IP
  const ip = await resolveTelegramIP();
  if (ip) {
    return httpPostDirect(ip, `/bot${botToken}/${method}`, body, timeoutMs);
  }

  throw new Error('All Telegram connection methods failed');
}

module.exports = { telegramPost, setTelegramRelay, getTelegramRelay };
