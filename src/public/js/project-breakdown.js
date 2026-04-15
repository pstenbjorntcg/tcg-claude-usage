// project-breakdown.js — sortable project table with expandable session accordion
// Exports: render(container, filteredSessions)

function fmt(n) {
  if (n >= 1e6) return (n/1e6).toFixed(1)+'M';
  if (n >= 1e3) return (n/1e3).toFixed(1)+'K';
  return String(n);
}

function escHtml(str) {
  return (str || '').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
}

function cacheColor(pct) {
  if (pct >= 50) return 'var(--emerald)';
  if (pct >= 20) return 'var(--amber)';
  return 'var(--rose)';
}

function modelClass(model) {
  const m = (model || '').toLowerCase();
  if (m.includes('opus')) return 'model-opus';
  if (m.includes('sonnet')) return 'model-sonnet';
  if (m.includes('haiku')) return 'model-haiku';
  return 'model-unknown';
}

function buildProjectData(sessions) {
  const map = {};
  for (const s of sessions) {
    if (!map[s.project]) map[s.project] = {
      project: s.project,
      sessions: [],
      cost: 0,
      cacheRead: 0,
      total: 0,
      modelCounts: {},
      toolCounts: {},
    };
    const p = map[s.project];
    p.sessions.push(s);
    p.cost += s.cost;
    p.cacheRead += s.cacheReadTokens;
    p.total += s.totalTokens;
    p.modelCounts[s.model] = (p.modelCounts[s.model] || 0) + 1;
    for (const q of (s.queries || [])) {
      for (const t of (q.tools || [])) {
        p.toolCounts[t] = (p.toolCounts[t] || 0) + 1;
      }
    }
  }
  return Object.values(map).map(p => ({
    ...p,
    sessionCount: p.sessions.length,
    avgSessionCost: p.sessions.length > 0 ? p.cost / p.sessions.length : 0,
    cacheHitPct: p.total > 0 ? Math.round(p.cacheRead / p.total * 100) : 0,
    topModel: Object.entries(p.modelCounts).sort((a,b) => b[1]-a[1])[0]?.[0] || 'unknown',
    topTool: Object.entries(p.toolCounts).sort((a,b) => b[1]-a[1])[0]?.[0] || '—',
  }));
}

function renderSessionRows(sessions) {
  return sessions.map(s => {
    const cacheHit = s.totalTokens > 0 ? Math.round(s.cacheReadTokens / s.totalTokens * 100) : 0;
    return `
      <tr>
        <td class="date-cell">${escHtml(s.date)}</td>
        <td><div class="prompt-preview" title="${escHtml(s.firstPrompt || '')}">${escHtml((s.firstPrompt || '').slice(0,80))}${(s.firstPrompt||'').length > 80 ? '…' : ''}</div></td>
        <td><span class="model-badge ${modelClass(s.model)}"><span class="model-dot"></span>${escHtml(s.model?.split('-').slice(0,2).join('-') || 'unknown')}</span></td>
        <td class="token-num">${s.queryCount}</td>
        <td class="token-num">$${s.cost.toFixed(4)}</td>
        <td class="token-num" style="color:${cacheColor(cacheHit)};font-weight:700">${cacheHit}%</td>
      </tr>
    `;
  }).join('');
}

export function render(container, filteredSessions) {
  if (!filteredSessions.length) {
    container.innerHTML = '';
    return;
  }

  let sortKey = 'cost';
  let sortDir = -1;
  let expandedProject = null;

  function sorted(arr) {
    return [...arr].sort((a, b) => {
      const av = a[sortKey], bv = b[sortKey];
      if (typeof av === 'string') return sortDir * av.localeCompare(bv);
      return sortDir * ((av || 0) - (bv || 0));
    });
  }

  function doRender() {
    const projects = sorted(buildProjectData(filteredSessions));

    const headers = [
      { label: 'Project', key: 'project' },
      { label: 'Sessions', key: 'sessionCount' },
      { label: 'Total Cost', key: 'cost' },
      { label: 'Avg Session Cost', key: 'avgSessionCost' },
      { label: 'Cache Hit %', key: 'cacheHitPct' },
      { label: 'Top Model', key: null },
      { label: 'Top Tool', key: null },
    ];

    const thHtml = headers.map(h => `
      <th class="${h.key === sortKey ? 'sorted' : ''}" data-key="${h.key || ''}">
        ${h.label}${h.key === sortKey ? (sortDir === -1 ? ' ↓' : ' ↑') : ''}
      </th>
    `).join('');

    const rowsHtml = projects.map(p => {
      const isOpen = p.project === expandedProject;
      return `
        <tr class="proj-row sb-session-row${isOpen ? ' open' : ''}" data-project="${escHtml(p.project)}">
          <td><span class="proj-name">${escHtml(p.project)}</span></td>
          <td class="token-num">${p.sessionCount}</td>
          <td class="token-num">$${p.cost.toFixed(4)}</td>
          <td class="token-num">$${p.avgSessionCost.toFixed(4)}</td>
          <td class="token-num">
            <div style="display:flex;align-items:center;gap:6px">
              <div style="flex:1;height:6px;background:var(--bg);border-radius:4px;overflow:hidden">
                <div style="width:${p.cacheHitPct}%;height:100%;background:${cacheColor(p.cacheHitPct)};border-radius:4px"></div>
              </div>
              <span style="color:${cacheColor(p.cacheHitPct)};font-weight:700">${p.cacheHitPct}%</span>
            </div>
          </td>
          <td><span class="model-badge ${modelClass(p.topModel)}"><span class="model-dot"></span>${escHtml(p.topModel?.split('-').slice(0,2).join('-') || 'unknown')}</span></td>
          <td><span class="tool-chip">${escHtml(p.topTool)}</span></td>
        </tr>
        <tr class="sb-expand-row${isOpen ? ' open' : ''}" data-expand-project="${escHtml(p.project)}">
          <td colspan="7" style="padding:0;border-bottom:1px solid var(--border)">
            <div class="sb-expand-inner">
              <table class="sb-prompt-table" style="width:100%">
                <thead><tr>
                  <th>Date</th>
                  <th>First Prompt</th>
                  <th>Model</th>
                  <th>Queries</th>
                  <th>Cost</th>
                  <th>Cache Hit %</th>
                </tr></thead>
                <tbody>${renderSessionRows(p.sessions)}</tbody>
              </table>
            </div>
          </td>
        </tr>
      `;
    }).join('');

    container.innerHTML = `
      <div style="margin-bottom:16px">
        <div class="section-header">
          <div class="section-icon" style="background:linear-gradient(135deg,#E0E7FF,#C7D2FE)">
            <svg fill="none" viewBox="0 0 24 24" stroke="#4F46E5" stroke-width="2"><path stroke-linecap="round" stroke-linejoin="round" d="M3 7v10a2 2 0 002 2h14a2 2 0 002-2V9a2 2 0 00-2-2h-6l-2-2H5a2 2 0 00-2 2z"/></svg>
          </div>
          <span class="section-title">Project Breakdown</span>
        </div>
      </div>
      <div class="session-browser-card">
        <table class="sb-table">
          <thead><tr>${thHtml}</tr></thead>
          <tbody>${rowsHtml}</tbody>
        </table>
      </div>
    `;

    // Sort clicks
    container.querySelectorAll('.sb-table th[data-key]').forEach(th => {
      const key = th.dataset.key;
      if (!key) return;
      th.addEventListener('click', () => {
        if (sortKey === key) sortDir *= -1; else { sortKey = key; sortDir = -1; }
        doRender();
      });
    });

    // Row expand/collapse
    container.querySelectorAll('.proj-row').forEach(row => {
      row.addEventListener('click', () => {
        const proj = row.dataset.project;
        expandedProject = expandedProject === proj ? null : proj;
        doRender();
      });
    });
  }

  doRender();
}
