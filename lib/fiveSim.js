async function getBalance(apiKey) {
  if (!apiKey) {
    return { ok: false, error: 'Missing 5SIM API key' };
  }
  try {
    const res = await fetch('https://5sim.net/v1/user/profile', {
      headers: {
        Authorization: `Bearer ${apiKey}`,
        Accept: 'application/json'
      }
    });
    if (!res.ok) {
      const text = await res.text().catch(() => '');
      return { ok: false, error: `5SIM API error (${res.status}): ${text || res.statusText}` };
    }
    const data = await res.json();
    return {
      ok: true,
      balance: data.balance ?? 0,
      rating: data.rating ?? 0,
      email: data.email || ''
    };
  } catch (err) {
    return { ok: false, error: err.message || 'Failed to contact 5SIM' };
  }
}

async function getPrices(product = 'openai') {
  try {
    const res = await fetch(`https://5sim.net/v1/guest/prices?product=${encodeURIComponent(product)}`, {
      headers: { Accept: 'application/json' }
    });
    if (!res.ok) {
      return { ok: false, error: `5SIM prices error (${res.status})`, countries: [] };
    }
    const raw = await res.json();
    const countries = [];
    for (const [country, products] of Object.entries(raw || {})) {
      const ops = products && products[product];
      if (!ops || typeof ops !== 'object') continue;
      let minCost = Infinity;
      let totalCount = 0;
      for (const info of Object.values(ops)) {
        if (!info || typeof info !== 'object') continue;
        const count = Number(info.count) || 0;
        const cost = Number(info.cost);
        totalCount += count;
        if (count > 0 && Number.isFinite(cost) && cost < minCost) {
          minCost = cost;
        }
      }
      if (totalCount > 0 && Number.isFinite(minCost)) {
        countries.push({
          country,
          name: country.charAt(0).toUpperCase() + country.slice(1),
          minCost: minCost.toFixed(4),
          count: totalCount
        });
      }
    }
    countries.sort((a, b) => Number(a.minCost) - Number(b.minCost));
    return { ok: true, countries };
  } catch (err) {
    return { ok: false, error: err.message || 'Failed to fetch 5SIM prices', countries: [] };
  }
}

module.exports = { getBalance, getPrices };
