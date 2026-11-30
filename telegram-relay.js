/**
 * Cloudflare Worker — Telegram Bot API Relay
 *
 * Deploy this to Cloudflare Workers (free tier: 100,000 req/day):
 *
 * 1. Go to https://dash.cloudflare.com → Workers & Pages → Create
 * 2. Choose "Create Worker", click Deploy
 * 3. Click "Edit code", paste this entire file, click Deploy
 * 4. Copy your worker URL (e.g. https://your-worker.workers.dev)
 * 5. In ChatGPT Checker → Settings → Telegram → paste the URL in "Relay URL"
 * 6. Click Save, then Send Test Message
 *
 * This worker proxies all Telegram Bot API requests through Cloudflare's
 * global network, bypassing ISP-level Telegram blocks.
 */

export default {
  async fetch(request, env, ctx) {
    // Only allow POST
    if (request.method !== 'POST') {
      return new Response('Method not allowed', { status: 405 });
    }

    // Build target URL: forward the path to api.telegram.org
    const url = new URL(request.url);
    const targetUrl = 'https://api.telegram.org' + url.pathname + url.search;

    // Forward the request to Telegram
    const response = await fetch(targetUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: request.body,
    });

    const data = await response.json();

    return new Response(JSON.stringify(data), {
      status: response.status,
      headers: {
        'Content-Type': 'application/json',
        'Access-Control-Allow-Origin': '*',
      },
    });
  },
};
