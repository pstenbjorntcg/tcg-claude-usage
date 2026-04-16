// app.js — main entry point
import { initFilters, applyFilters } from './filters.js';
import { render as renderSummary } from './summary.js';
import { render as renderCharts } from './charts.js';
import { render as renderTopPrompts } from './top-prompts.js';
import { render as renderSessionBrowser } from './session-browser.js';
import { render as renderEfficiency } from './efficiency.js';
import { render as renderProjectBreakdown } from './project-breakdown.js';
import { render as renderHints } from './hints.js';
import { exportCSV } from './export.js';

let currentFiltered = [];

async function main() {
  const loading = document.getElementById('loading');
  const appEl = document.getElementById('app');

  try {
    const [dataRes, configRes] = await Promise.all([
      fetch('/api/data'),
      fetch('/api/config'),
    ]);

    if (!dataRes.ok) throw new Error(`Data fetch failed: ${dataRes.status}`);
    const data = await dataRes.json();
    const config = configRes.ok ? await configRes.json() : {};

    if (data.error) {
      if (loading) loading.innerHTML = `<div class="loading-text" style="color:var(--rose)">${data.error}</div>`;
      return;
    }

    if (loading) loading.style.display = 'none';
    if (appEl) appEl.style.display = '';

    // Container refs
    const filterBarEl = document.getElementById('filter-bar');
    const statsEl = document.getElementById('stats');
    const chartsEl = document.getElementById('charts');
    const topPromptsEl = document.getElementById('top-prompts');
    const efficiencyEl = document.getElementById('efficiency-panel');
    const sessionBrowserEl = document.getElementById('session-browser');
    const projectBreakdownEl = document.getElementById('project-breakdown');
    const hintsEl = document.getElementById('hints-panel');

    function renderAll(filters) {
      const filtered = applyFilters(data.sessions, filters);
      currentFiltered = filtered;
      if (statsEl) renderSummary(statsEl, filtered);
      if (chartsEl) renderCharts(chartsEl, filtered);
      if (topPromptsEl) renderTopPrompts(topPromptsEl, filtered);
      if (efficiencyEl) renderEfficiency(efficiencyEl, filtered);
      if (hintsEl) renderHints(hintsEl, filtered);
      if (sessionBrowserEl) renderSessionBrowser(sessionBrowserEl, filtered, filters.keyword);
      if (projectBreakdownEl) renderProjectBreakdown(projectBreakdownEl, filtered);
    }

    const initialFilters = initFilters(filterBarEl, data, config, renderAll);
    renderAll(initialFilters);

    // Refresh button
    document.getElementById('refresh-btn')?.addEventListener('click', async () => {
      const res = await fetch('/api/refresh');
      if (res.ok) location.reload();
    });

    // Export CSV button
    document.getElementById('export-csv-btn')?.addEventListener('click', () => {
      exportCSV(currentFiltered);
    });

  } catch (err) {
    if (loading) {
      loading.innerHTML = `<div class="loading-text" style="color:var(--rose)">Error: ${err.message}</div>`;
    }
  }
}

main();
