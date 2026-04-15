// charts.js — daily usage chart + model breakdown chart
// Exports: render(container, filteredSessions)

function modelColor(model) {
  const m = model.toLowerCase();
  if (m.includes('opus')) return '#6366F1';
  if (m.includes('sonnet')) return '#10B981';
  if (m.includes('haiku')) return '#F97316';
  return '#94A3B8';
}

function drawDailyChart(canvas, dailyData) {
  const ctx = canvas.getContext('2d');
  const dpr = window.devicePixelRatio || 1;
  const rect = canvas.getBoundingClientRect();
  canvas.width = rect.width * dpr;
  canvas.height = rect.height * dpr;
  ctx.scale(dpr, dpr);

  const W = rect.width, H = rect.height;
  const pad = { top: 16, right: 8, bottom: 36, left: 48 };
  const cW = W - pad.left - pad.right;
  const cH = H - pad.top - pad.bottom;

  ctx.clearRect(0, 0, W, H);
  if (!dailyData.length) {
    ctx.fillStyle = '#94A3B8'; ctx.font = '13px Inter,sans-serif'; ctx.textAlign = 'center';
    ctx.fillText('No data for selected range', W/2, H/2);
    return;
  }

  const maxCost = Math.max(...dailyData.map(d => d.cost), 0.0001);
  const barW = Math.max(4, Math.min(32, cW / dailyData.length - 4));

  dailyData.forEach((d, i) => {
    const x = pad.left + (i / dailyData.length) * cW + (cW / dailyData.length - barW) / 2;
    const barH = (d.cost / maxCost) * cH;
    const y = pad.top + cH - barH;

    const grad = ctx.createLinearGradient(0, y, 0, pad.top + cH);
    grad.addColorStop(0, 'rgba(99,102,241,0.85)');
    grad.addColorStop(1, 'rgba(139,92,246,0.4)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.roundRect(x, y, barW, barH, [3, 3, 0, 0]);
    ctx.fill();
  });

  // X axis labels — show first, middle, last
  ctx.fillStyle = '#94A3B8'; ctx.font = '11px Inter,sans-serif'; ctx.textAlign = 'center';
  const labelIdxs = [0, Math.floor(dailyData.length / 2), dailyData.length - 1];
  for (const i of [...new Set(labelIdxs)]) {
    const d = dailyData[i];
    const x = pad.left + (i / dailyData.length) * cW + cW / dailyData.length / 2;
    ctx.fillText(d.date.slice(5), x, H - 8);
  }

  // Y axis labels
  ctx.textAlign = 'right';
  for (let t = 0; t <= 4; t++) {
    const v = (maxCost * t) / 4;
    const y = pad.top + cH - (v / maxCost) * cH;
    ctx.fillStyle = '#CBD5E1'; ctx.fillRect(pad.left, y, cW, 1);
    ctx.fillStyle = '#94A3B8';
    ctx.fillText('$' + v.toFixed(v < 0.01 ? 5 : 3), pad.left - 4, y + 4);
  }
}

function drawModelChart(canvas, modelData) {
  const ctx = canvas.getContext('2d');
  const dpr = window.devicePixelRatio || 1;
  const rect = canvas.getBoundingClientRect();
  canvas.width = rect.width * dpr;
  canvas.height = rect.height * dpr;
  ctx.scale(dpr, dpr);

  const W = rect.width, H = rect.height;
  ctx.clearRect(0, 0, W, H);
  if (!modelData.length) return;

  const total = modelData.reduce((a, m) => a + m.cost, 0) || 1;
  const barH = 20;
  const gap = 10;
  const labelW = 100;
  const pad = { top: 8, left: labelW + 8, right: 60 };

  modelData.slice(0, 6).forEach((m, i) => {
    const y = pad.top + i * (barH + gap);
    const frac = m.cost / total;
    const bW = Math.max(2, frac * (W - pad.left - pad.right));

    ctx.fillStyle = '#F1F5F9';
    ctx.beginPath(); ctx.roundRect(pad.left, y, W - pad.left - pad.right, barH, 4); ctx.fill();

    ctx.fillStyle = modelColor(m.model);
    ctx.beginPath(); ctx.roundRect(pad.left, y, bW, barH, 4); ctx.fill();

    ctx.fillStyle = '#475569'; ctx.font = '600 12px Inter,sans-serif'; ctx.textAlign = 'right';
    ctx.fillText(m.model.split('-')[0], pad.left - 6, y + 14);

    ctx.fillStyle = '#475569'; ctx.textAlign = 'left';
    ctx.fillText('$' + m.cost.toFixed(4), pad.left + bW + 6, y + 14);
  });
}

export function render(container, filteredSessions) {
  // Build daily data from filtered sessions
  const dailyMap = {};
  for (const s of filteredSessions) {
    if (!s.date || s.date === 'unknown') continue;
    if (!dailyMap[s.date]) dailyMap[s.date] = { date: s.date, cost: 0, tokens: 0 };
    dailyMap[s.date].cost += s.cost;
    dailyMap[s.date].tokens += s.totalTokens;
  }
  const dailyData = Object.values(dailyMap).sort((a, b) => a.date.localeCompare(b.date));

  // Build model data
  const modelMap = {};
  for (const s of filteredSessions) {
    for (const q of (s.queries || [])) {
      if (!modelMap[q.model]) modelMap[q.model] = { model: q.model, cost: 0 };
      modelMap[q.model].cost += q.cost;
    }
  }
  const modelData = Object.values(modelMap).sort((a, b) => b.cost - a.cost);

  container.innerHTML = `
    <div class="charts-grid">
      <div class="chart-card animate delay-2">
        <h3>Daily Cost</h3>
        <canvas id="daily-chart-canvas" style="width:100%;height:180px"></canvas>
      </div>
      <div class="chart-card animate delay-3">
        <h3>By Model</h3>
        <canvas id="model-chart-canvas" style="width:100%;height:180px"></canvas>
      </div>
    </div>
  `;

  requestAnimationFrame(() => {
    const dc = container.querySelector('#daily-chart-canvas');
    const mc = container.querySelector('#model-chart-canvas');
    if (dc) drawDailyChart(dc, dailyData);
    if (mc) drawModelChart(mc, modelData);
  });
}
