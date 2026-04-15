// session-browser.js — two-level session/prompt accordion table
// Exports: render(container, filteredSessions, keyword)

const PAGE_SIZE = 25;

function fmt(n) {
  if (n >= 1e6) return (n/1e6).toFixed(1)+'M';
  if (n >= 1e3) return (n/1e3).toFixed(1)+'K';
  return String(n);
}

function modelClass(model) {
  const m = (model || '').toLowerCase();
  if (m.includes('opus')) return 'model-opus';
  if (m.includes('sonnet')) return 'model-sonnet';
  if (m.includes('haiku')) return 'model-haiku';
  return 'model-unknown';
}

function cacheHitPct(s) {
  return s.totalTokens > 0 ? Math.round((s.cacheReadTokens / s.totalTokens) * 100) : 0;
}

function cacheColor(pct) {
  if (pct >= 50) return 'var(--emerald)';
  if (pct >= 20) return 'var(--amber)';
  return 'var(--rose)';
}

function escHtml(str) {
  return (str || '').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
}

export function render(container, sessions, keyword = '') {
  let sortKey = 'date';
  let sortDir = -1; // -1 = desc
  let page = 0;
  let expandedSessionId = null;

  function sorted(arr) {
    return [...arr].sort((a, b) => {
      let av = a[sortKey], bv = b[sortKey];
      if (typeof av === 'string') return sortDir * av.localeCompare(bv);
      return sortDir * ((av || 0) - (bv || 0));
    });
  }

  function filtered(arr) {
    if (!keyword) return arr;
    const kw = keyword.toLowerCase();
    return arr.filter(s =>
      s.firstPrompt?.toLowerCase().includes(kw) ||
      s.queries?.some(q => q.userPrompt?.toLowerCase().includes(kw))
    );
  }

  function renderPromptRows(queries, kw) {
    if (!queries?.length) return '<tr><td colspan="7" class="drawer-empty">No prompts in this session.</td></tr>';
    const rows = queries.filter(q => !kw || q.userPrompt?.toLowerCase().includes(kw.toLowerCase()));
    if (!rows.length) return '<tr><td colspan="7" class="drawer-empty">No prompts match the keyword filter.</td></tr>';
    return rows.map((q, i) => {
      const preview = escHtml((q.userPrompt || '(no prompt)').slice(0, 120));
      const full = escHtml(q.userPrompt || '');
      const needsExpand = (q.userPrompt || '').length > 120;
      const toolPills = (q.tools || []).map(t => `<span class="tool-chip">${escHtml(t)}</span>`).join('');
      const total = q.inputTokens + q.outputTokens + q.cacheCreationTokens + q.cacheReadTokens;
      return `
        <tr>
          <td style="color:var(--text-tertiary);font-weight:600;font-size:12px">${i+1}</td>
          <td>
            <div class="sb-prompt-text">
              <span class="sb-prompt-preview">${preview}${needsExpand ? '…' : ''}</span>
              ${needsExpand ? `<span class="sb-prompt-full">${full}</span>
              <span class="sb-prompt-toggle" data-expanded="false">Show more</span>` : ''}
            </div>
          </td>
          <td>${toolPills || '<span style="color:var(--text-tertiary);font-size:11px">—</span>'}</td>
          <td class="token-num" style="font-size:12px">${fmt(q.inputTokens)} / ${fmt(q.outputTokens)} / ${fmt(q.cacheReadTokens)}</td>
          <td class="token-num">${fmt(total)}</td>
          <td class="token-num">$${q.cost.toFixed(5)}</td>
          <td class="token-num" style="color:${cacheColor(total > 0 ? Math.round(q.cacheReadTokens / total * 100) : 0)};font-weight:700">${total > 0 ? Math.round(q.cacheReadTokens / total * 100) : 0}%</td>
        </tr>
      `;
    }).join('');
  }

  function buildTable(displaySessions) {
    const headers = [
      { label: 'Date/Time', key: 'date' },
      { label: 'Project', key: 'project' },
      { label: 'First Prompt', key: 'firstPrompt' },
      { label: 'Model', key: 'model' },
      { label: 'Queries', key: 'queryCount' },
      { label: 'Tokens', key: 'totalTokens' },
      { label: 'Cost', key: 'cost' },
      { label: 'Cache %', key: null },
    ];

    const startIdx = page * PAGE_SIZE;
    const pageItems = displaySessions.slice(startIdx, startIdx + PAGE_SIZE);

    const thHtml = headers.map(h => `
      <th class="${h.key && h.key === sortKey ? 'sorted' : ''}" data-key="${h.key || ''}">
        ${h.label} ${h.key && h.key === sortKey ? (sortDir === -1 ? '↓' : '↑') : ''}
      </th>
    `).join('');

    const rowsHtml = pageItems.map(s => {
      const isOpen = s.sessionId === expandedSessionId;
      return `
        <tr class="sb-session-row${isOpen ? ' open' : ''}" data-id="${escHtml(s.sessionId)}">
          <td class="date-cell">${escHtml(s.date)}<span class="project-tag">${escHtml(s.timestamp?.slice(11,16) || '')}</span></td>
          <td><span class="proj-name">${escHtml(s.project)}</span></td>
          <td><div class="prompt-preview" title="${escHtml(s.firstPrompt || '')}">${escHtml((s.firstPrompt || '').slice(0,80))}${(s.firstPrompt||'').length > 80 ? '…' : ''}</div></td>
          <td><span class="model-badge ${modelClass(s.model)}"><span class="model-dot"></span>${escHtml(s.model?.split('-').slice(0,2).join('-') || 'unknown')}</span></td>
          <td class="token-num">${s.queryCount}</td>
          <td class="token-num">${fmt(s.totalTokens)}</td>
          <td class="token-num">$${s.cost.toFixed(4)}</td>
          <td class="token-num" style="color:${cacheColor(cacheHitPct(s))};font-weight:700">${cacheHitPct(s)}%</td>
        </tr>
        <tr class="sb-expand-row${isOpen ? ' open' : ''}" data-expand-id="${escHtml(s.sessionId)}">
          <td colspan="8">
            <div class="sb-expand-inner">
              <table class="sb-prompt-table">
                <thead><tr>
                  <th style="padding-left:14px">#</th>
                  <th>Prompt</th>
                  <th>Tools Used</th>
                  <th>In / Out / CacheR</th>
                  <th>Total Tokens</th>
                  <th>Cost</th>
                  <th>Cache Hit %</th>
                </tr></thead>
                <tbody>${renderPromptRows(s.queries, keyword)}</tbody>
              </table>
            </div>
          </td>
        </tr>
      `;
    }).join('');

    const totalPages = Math.ceil(displaySessions.length / PAGE_SIZE);

    return `
      <div class="session-browser-card">
        <div class="sb-toolbar">
          <span class="section-title">Sessions</span>
          <span class="sb-count">${displaySessions.length} session${displaySessions.length !== 1 ? 's' : ''}</span>
        </div>
        <table class="sb-table">
          <thead><tr>${thHtml}</tr></thead>
          <tbody>${rowsHtml}</tbody>
        </table>
        ${totalPages > 1 ? `
        <div class="sb-pagination">
          <button class="sb-page-btn" id="sb-prev" ${page === 0 ? 'disabled' : ''}>← Prev</button>
          <span>Page ${page+1} of ${totalPages}</span>
          <button class="sb-page-btn" id="sb-next" ${page >= totalPages-1 ? 'disabled' : ''}>Next →</button>
        </div>` : ''}
      </div>
    `;
  }

  function doRender() {
    const display = sorted(filtered(sessions));
    container.innerHTML = buildTable(display);

    // Sort clicks
    container.querySelectorAll('.sb-table th[data-key]').forEach(th => {
      const key = th.dataset.key;
      if (!key) return;
      th.addEventListener('click', () => {
        if (sortKey === key) sortDir *= -1; else { sortKey = key; sortDir = -1; }
        page = 0;
        doRender();
      });
    });

    // Session row expand/collapse
    container.querySelectorAll('.sb-session-row').forEach(row => {
      row.addEventListener('click', () => {
        const id = row.dataset.id;
        expandedSessionId = expandedSessionId === id ? null : id;
        doRender();
      });
    });

    // Prompt "Show more" toggles
    container.querySelectorAll('.sb-prompt-toggle').forEach(toggle => {
      toggle.addEventListener('click', e => {
        e.stopPropagation();
        const isExpanded = toggle.dataset.expanded === 'true';
        const wrap = toggle.closest('.sb-prompt-text');
        wrap.querySelector('.sb-prompt-preview').style.display = isExpanded ? '' : 'none';
        wrap.querySelector('.sb-prompt-full').style.display = isExpanded ? 'none' : 'inline';
        toggle.textContent = isExpanded ? 'Show more' : 'Show less';
        toggle.dataset.expanded = String(!isExpanded);
      });
    });

    // Pagination
    container.querySelector('#sb-prev')?.addEventListener('click', () => { page--; doRender(); });
    container.querySelector('#sb-next')?.addEventListener('click', () => { page++; doRender(); });
  }

  doRender();
}
