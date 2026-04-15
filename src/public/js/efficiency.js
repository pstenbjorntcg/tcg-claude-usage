// efficiency.js — efficiency metrics panel
// Exports: render(container, filteredSessions)

function drawSparkline(canvas, points, color) {
  if (!points.length) return;
  const ctx = canvas.getContext('2d');
  const dpr = window.devicePixelRatio || 1;
  const rect = canvas.getBoundingClientRect();
  canvas.width = rect.width * dpr;
  canvas.height = rect.height * dpr;
  ctx.scale(dpr, dpr);
  const W = rect.width, H = rect.height;
  const min = Math.min(...points), max = Math.max(...points);
  const range = max - min || 1;
  const xs = points.map((_, i) => (i / (points.length - 1 || 1)) * W);
  const ys = points.map(v => H - ((v - min) / range) * (H - 8) - 4);

  ctx.beginPath();
  xs.forEach((x, i) => i === 0 ? ctx.moveTo(x, ys[i]) : ctx.lineTo(x, ys[i]));
  ctx.strokeStyle = color; ctx.lineWidth = 2; ctx.lineJoin = 'round'; ctx.stroke();

  // Fill area
  ctx.lineTo(W, H); ctx.lineTo(0, H); ctx.closePath();
  ctx.fillStyle = color.replace(')', ',0.12)').replace('rgb','rgba'); ctx.fill();
}

function cacheColor(pct) {
  if (pct >= 50) return 'var(--emerald)';
  if (pct >= 20) return 'var(--amber)';
  return 'var(--rose)';
}

export function render(container, sessions) {
  // Daily aggregates
  const dailyMap = {};
  for (const s of sessions) {
    if (!s.date || s.date === 'unknown') continue;
    if (!dailyMap[s.date]) dailyMap[s.date] = { cacheRead: 0, total: 0, outputTokens: 0, cost: 0, queries: 0 };
    dailyMap[s.date].cacheRead += s.cacheReadTokens;
    dailyMap[s.date].total += s.totalTokens;
    dailyMap[s.date].outputTokens += s.outputTokens;
    dailyMap[s.date].cost += s.cost;
    dailyMap[s.date].queries += s.queryCount;
  }
  const sortedDays = Object.entries(dailyMap).sort((a,b) => a[0].localeCompare(b[0])).map(([,v]) => v);

  const cacheRates = sortedDays.map(d => d.total > 0 ? (d.cacheRead / d.total) * 100 : 0);
  const costPerOut = sortedDays.map(d => d.outputTokens > 0 ? d.cost / d.outputTokens * 1000 : 0);

  // 7-day rolling avg session cost
  const sessionsByDay = Object.entries(dailyMap).sort((a,b) => a[0].localeCompare(b[0]));
  const rollingAvg = sessionsByDay.map((_, i) => {
    const window = sessionsByDay.slice(Math.max(0, i-6), i+1);
    const totalCost = window.reduce((a, [, d]) => a + d.cost, 0);
    const totalSessions = window.reduce((a, [, d]) => a + (d.queries > 0 ? 1 : 0), 0);
    return totalSessions > 0 ? totalCost / totalSessions : 0;
  });

  // Tool frequency
  const toolCounts = {};
  for (const s of sessions) {
    for (const q of (s.queries || [])) {
      for (const t of (q.tools || [])) {
        toolCounts[t] = (toolCounts[t] || 0) + 1;
      }
    }
  }
  const topTools = Object.entries(toolCounts).sort((a,b) => b[1]-a[1]).slice(0,6);
  const maxToolCount = topTools[0]?.[1] || 1;

  // Most expensive day
  const maxDay = sessionsByDay.reduce((best, [date, d]) => d.cost > (best?.cost || 0) ? { date, cost: d.cost } : best, null);

  // Hour of day heatmap
  const hourCounts = new Array(24).fill(0);
  for (const s of sessions) {
    for (const q of (s.queries || [])) {
      const ts = q.assistantTimestamp || q.userTimestamp;
      if (ts) {
        const h = new Date(ts).getHours();
        hourCounts[h]++;
      }
    }
  }
  const maxHour = Math.max(...hourCounts, 1);

  // Per-project cache hit rates
  const projectMap = {};
  for (const s of sessions) {
    if (!projectMap[s.project]) projectMap[s.project] = { cacheRead: 0, total: 0 };
    projectMap[s.project].cacheRead += s.cacheReadTokens;
    projectMap[s.project].total += s.totalTokens;
  }
  const projectCacheRows = Object.entries(projectMap)
    .map(([name, d]) => ({ name, pct: d.total > 0 ? Math.round(d.cacheRead / d.total * 100) : 0 }))
    .sort((a, b) => b.pct - a.pct);

  container.innerHTML = `
    <div style="margin-bottom:16px">
      <div class="section-header">
        <div class="section-icon" style="background:linear-gradient(135deg,#E0E7FF,#C7D2FE)">
          <svg fill="none" viewBox="0 0 24 24" stroke="#4F46E5" stroke-width="2"><path stroke-linecap="round" stroke-linejoin="round" d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z"/></svg>
        </div>
        <span class="section-title">Efficiency Metrics</span>
      </div>
    </div>
    <div class="efficiency-grid">
      <div class="efficiency-card">
        <h4>Cache Hit Rate %</h4>
        <canvas class="efficiency-sparkline" id="eff-cache-spark"></canvas>
        <div class="efficiency-sub">Rising = better context reuse</div>
      </div>
      <div class="efficiency-card">
        <h4>Cost per 1K Output Tokens ($)</h4>
        <canvas class="efficiency-sparkline" id="eff-cpo-spark"></canvas>
        <div class="efficiency-sub">Falling = more efficient prompting</div>
      </div>
      <div class="efficiency-card">
        <h4>7-Day Rolling Avg Session Cost</h4>
        <canvas class="efficiency-sparkline" id="eff-roll-spark"></canvas>
        <div class="efficiency-sub">Trend over time</div>
      </div>
      <div class="efficiency-card">
        <h4>Most Expensive Day</h4>
        <div class="efficiency-callout" style="color:var(--rose)">${maxDay ? '$'+maxDay.cost.toFixed(4) : '—'}</div>
        <div class="efficiency-sub">${maxDay ? maxDay.date : 'No data'}</div>
      </div>
      <div class="efficiency-card">
        <h4>Top Tools Used</h4>
        <div class="efficiency-bar-chart">
          ${topTools.map(([name, count]) => `
            <div class="eff-bar-row">
              <span class="eff-bar-label" title="${name}">${name}</span>
              <div class="eff-bar-track"><div class="eff-bar-fill" style="width:${Math.round(count/maxToolCount*100)}%"></div></div>
              <span class="eff-bar-count">${count}</span>
            </div>
          `).join('')}
        </div>
      </div>
      <div class="efficiency-card">
        <h4>Busiest Hour of Day</h4>
        <div class="hour-heatmap" id="eff-hour-heatmap"></div>
        <div class="hour-axis">
          ${Array.from({length:24},(_,i)=>`<div class="hour-tick">${i===0?'12a':i<12?i+'a':i===12?'12p':(i-12)+'p'}</div>`).join('')}
        </div>
      </div>
    </div>
    <div class="efficiency-card" style="grid-column:1/-1;margin-top:8px">
      <h4>Cache Hit Rate by Project</h4>
      <div class="efficiency-bar-chart">
        ${projectCacheRows.length === 0
          ? '<div class="efficiency-sub">No project data</div>'
          : projectCacheRows.map(p => `
            <div class="eff-bar-row">
              <span class="eff-bar-label" title="${p.name}" style="font-family:var(--mono)">${p.name}</span>
              <div class="eff-bar-track">
                <div class="eff-bar-fill" style="width:${p.pct}%;background:${cacheColor(p.pct)}"></div>
              </div>
              <span class="eff-bar-count" style="color:${cacheColor(p.pct)}">${p.pct}%</span>
            </div>
          `).join('')}
      </div>
    </div>
  `;

  requestAnimationFrame(() => {
    const cacheSparkEl = container.querySelector('#eff-cache-spark');
    const cpoSparkEl = container.querySelector('#eff-cpo-spark');
    const rollSparkEl = container.querySelector('#eff-roll-spark');
    if (cacheSparkEl) drawSparkline(cacheSparkEl, cacheRates, 'rgb(99,102,241)');
    if (cpoSparkEl) drawSparkline(cpoSparkEl, costPerOut, 'rgb(20,184,166)');
    if (rollSparkEl) drawSparkline(rollSparkEl, rollingAvg, 'rgb(245,158,11)');

    const heatmap = container.querySelector('#eff-hour-heatmap');
    if (heatmap) {
      hourCounts.forEach(count => {
        const cell = document.createElement('div');
        cell.className = 'hour-cell';
        const intensity = count / maxHour;
        cell.style.background = `rgba(99,102,241,${0.1 + intensity * 0.85})`;
        cell.title = `${count} queries`;
        heatmap.appendChild(cell);
      });
    }
  });
}
