// summary.js — summary stat cards
// Exports: render(container, filteredSessions)

function fmt(n) {
  if (n >= 1e9) return (n/1e9).toFixed(1) + 'B';
  if (n >= 1e6) return (n/1e6).toFixed(1) + 'M';
  if (n >= 1e3) return (n/1e3).toFixed(1) + 'K';
  return String(n);
}

export function render(container, sessions) {
  const totals = sessions.reduce((acc, s) => {
    acc.cost += s.cost;
    acc.tokens += s.totalTokens;
    acc.queries += s.queryCount;
    acc.cacheRead += s.cacheReadTokens;
    return acc;
  }, { cost: 0, tokens: 0, queries: 0, cacheRead: 0 });

  const totalWithCache = sessions.reduce((a, s) => a + s.totalTokens, 0);
  const cacheHitPct = totalWithCache > 0 ? Math.round((totals.cacheRead / totalWithCache) * 100) : 0;

  container.innerHTML = `
    <div class="stat-card animate delay-1">
      <div class="accent-bar" style="background:var(--gradient-main)"></div>
      <div class="stat-label">Total Cost (est.)</div>
      <div class="stat-value" style="background:var(--gradient-main);-webkit-background-clip:text;-webkit-text-fill-color:transparent">$${totals.cost.toFixed(4)}</div>
      <div class="stat-sub">${sessions.length} session${sessions.length !== 1 ? 's' : ''}</div>
    </div>
    <div class="stat-card animate delay-2">
      <div class="accent-bar" style="background:var(--gradient-teal)"></div>
      <div class="stat-label">Total Tokens</div>
      <div class="stat-value" style="background:var(--gradient-teal);-webkit-background-clip:text;-webkit-text-fill-color:transparent">${fmt(totals.tokens)}</div>
      <div class="stat-sub">${fmt(totals.queries)} queries</div>
    </div>
    <div class="stat-card animate delay-3">
      <div class="accent-bar" style="background:var(--gradient-warm)"></div>
      <div class="stat-label">Cache Hit Rate</div>
      <div class="stat-value" style="background:var(--gradient-warm);-webkit-background-clip:text;-webkit-text-fill-color:transparent">${cacheHitPct}%</div>
      <div class="stat-sub">of all input tokens</div>
    </div>
    <div class="stat-card animate delay-4">
      <div class="accent-bar" style="background:var(--gradient-rose)"></div>
      <div class="stat-label">Avg Session Cost</div>
      <div class="stat-value" style="background:var(--gradient-rose);-webkit-background-clip:text;-webkit-text-fill-color:transparent">$${sessions.length ? (totals.cost/sessions.length).toFixed(4) : '0.0000'}</div>
      <div class="stat-sub">per session</div>
    </div>
  `;
}
