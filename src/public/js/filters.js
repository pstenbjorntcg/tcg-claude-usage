// filters.js — filter bar component
// Exports: initFilters(container, data, initialConfig, onChange)
// onChange(filters) is called whenever any filter value changes.
// filters shape: { since, until, preset, projects: Set, models: Set, keyword, minCost, maxCost }

const PRESETS = [
  { label: 'Today', key: 'today' },
  { label: 'This Week', key: 'week' },
  { label: 'This Month', key: 'month' },
  { label: 'Last 30d', key: '30d' },
  { label: 'Last 90d', key: '90d' },
  { label: 'All Time', key: 'all' },
];

function presetToDates(key) {
  const now = new Date();
  const pad = n => String(n).padStart(2, '0');
  const fmt = d => `${d.getFullYear()}-${pad(d.getMonth()+1)}-${pad(d.getDate())}`;
  const today = fmt(now);
  if (key === 'today') return { since: today, until: today };
  if (key === 'week') {
    const d = new Date(now); d.setDate(d.getDate() - d.getDay());
    return { since: fmt(d), until: null };
  }
  if (key === 'month') {
    return { since: `${now.getFullYear()}-${pad(now.getMonth()+1)}-01`, until: null };
  }
  if (key === '30d') {
    const d = new Date(now); d.setDate(d.getDate() - 30);
    return { since: fmt(d), until: null };
  }
  if (key === '90d') {
    const d = new Date(now); d.setDate(d.getDate() - 90);
    return { since: fmt(d), until: null };
  }
  return { since: null, until: null };
}

const SESSION_KEY = 'tcg_filters';

function loadSaved() {
  try {
    const raw = sessionStorage.getItem(SESSION_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch { return null; }
}

function saveCurrent(filters) {
  try {
    const serializable = {
      ...filters,
      projects: [...filters.projects],
      models: [...filters.models],
    };
    sessionStorage.setItem(SESSION_KEY, JSON.stringify(serializable));
  } catch {}
}

export function initFilters(container, data, initialConfig, onChange) {
  // Derive available projects and models from data
  const allProjects = [...new Set(data.sessions.map(s => s.project))].sort();
  const allModels = [...new Set(data.sessions.map(s => s.model))].sort();
  const costs = data.sessions.map(s => s.cost);
  const globalMaxCost = costs.length ? Math.max(...costs) : 1;

  // Build initial filter state — CLI config takes priority over sessionStorage
  const saved = loadSaved();
  let state = {
    preset: 'all',
    since: null,
    until: null,
    projects: new Set(),
    models: new Set(),
    keyword: '',
    minCost: 0,
    maxCost: globalMaxCost,
  };
  if (saved) {
    state = {
      ...state,
      ...saved,
      projects: new Set(saved.projects || []),
      models: new Set(saved.models || []),
    };
  }
  if (initialConfig.since) { state.since = initialConfig.since; state.preset = 'custom'; }
  if (initialConfig.until) { state.until = initialConfig.until; state.preset = 'custom'; }
  if (initialConfig.project) { state.projects = new Set([initialConfig.project]); }

  function activeCount() {
    let n = 0;
    if (state.preset !== 'all') n++;
    if (state.projects.size) n++;
    if (state.models.size) n++;
    if (state.keyword) n++;
    if (state.minCost > 0 || state.maxCost < globalMaxCost) n++;
    return n;
  }

  function emit() {
    saveCurrent(state);
    onChange({ ...state, projects: new Set(state.projects), models: new Set(state.models) });
    renderBadge();
  }

  function renderBadge() {
    const badge = container.querySelector('.filter-badge');
    const count = activeCount();
    if (badge) badge.textContent = count;
    const clearBtn = container.querySelector('.filter-clear-btn');
    if (clearBtn) clearBtn.style.display = count > 0 ? 'flex' : 'none';
  }

  // Render filter bar
  container.innerHTML = `
    <span class="filter-label">Filter:</span>
    <div class="filter-presets" id="fb-presets"></div>
    <div class="filter-divider"></div>
    <select id="fb-project" class="filter-select" multiple title="Projects" style="max-height:120px"></select>
    <select id="fb-model" class="filter-select" multiple title="Models" style="max-height:120px"></select>
    <div class="filter-divider"></div>
    <input id="fb-keyword" class="filter-keyword" type="text" placeholder="Search prompts…" value="${state.keyword}">
    <div class="filter-divider"></div>
    <div class="filter-cost-range">
      <span class="filter-label">Cost ≤</span>
      <input id="fb-cost-max" type="range" min="0" max="${globalMaxCost.toFixed(6)}" step="${(globalMaxCost/100).toFixed(6)}" value="${state.maxCost.toFixed(6)}">
      <span id="fb-cost-val" class="filter-cost-val">$${state.maxCost.toFixed(4)}</span>
    </div>
    <button class="filter-clear-btn" id="fb-clear" style="display:none">
      Clear <span class="filter-badge">0</span>
    </button>
  `;

  // Populate presets
  const presetsEl = container.querySelector('#fb-presets');
  for (const p of PRESETS) {
    const btn = document.createElement('button');
    btn.className = 'filter-preset-btn' + (state.preset === p.key ? ' active' : '');
    btn.textContent = p.label;
    btn.dataset.key = p.key;
    btn.addEventListener('click', () => {
      state.preset = p.key;
      const { since, until } = presetToDates(p.key);
      state.since = since; state.until = until;
      presetsEl.querySelectorAll('.filter-preset-btn').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      emit();
    });
    presetsEl.appendChild(btn);
  }

  // Populate project multi-select
  const projSel = container.querySelector('#fb-project');
  for (const proj of allProjects) {
    const o = document.createElement('option');
    o.value = proj; o.textContent = proj;
    if (state.projects.has(proj)) o.selected = true;
    projSel.appendChild(o);
  }
  projSel.addEventListener('change', () => {
    state.projects = new Set([...projSel.options].filter(o => o.selected).map(o => o.value));
    emit();
  });

  // Populate model multi-select
  const modelSel = container.querySelector('#fb-model');
  for (const m of allModels) {
    const o = document.createElement('option');
    o.value = m; o.textContent = m;
    if (state.models.has(m)) o.selected = true;
    modelSel.appendChild(o);
  }
  modelSel.addEventListener('change', () => {
    state.models = new Set([...modelSel.options].filter(o => o.selected).map(o => o.value));
    emit();
  });

  // Keyword — debounced
  let kwTimer;
  container.querySelector('#fb-keyword').addEventListener('input', e => {
    clearTimeout(kwTimer);
    kwTimer = setTimeout(() => { state.keyword = e.target.value.trim(); emit(); }, 300);
  });

  // Cost range
  const costSlider = container.querySelector('#fb-cost-max');
  const costVal = container.querySelector('#fb-cost-val');
  costSlider.addEventListener('input', () => {
    state.maxCost = parseFloat(costSlider.value);
    costVal.textContent = `$${state.maxCost.toFixed(4)}`;
    emit();
  });

  // Clear button
  container.querySelector('#fb-clear').addEventListener('click', () => {
    state = { preset: 'all', since: null, until: null, projects: new Set(), models: new Set(), keyword: '', minCost: 0, maxCost: globalMaxCost };
    container.querySelector('#fb-keyword').value = '';
    costSlider.value = globalMaxCost.toFixed(6);
    costVal.textContent = `$${globalMaxCost.toFixed(4)}`;
    presetsEl.querySelectorAll('.filter-preset-btn').forEach(b => b.classList.toggle('active', b.dataset.key === 'all'));
    [...projSel.options].forEach(o => o.selected = false);
    [...modelSel.options].forEach(o => o.selected = false);
    emit();
  });

  renderBadge();

  // Return current state for initial render
  return { ...state, projects: new Set(state.projects), models: new Set(state.models) };
}

export function applyFilters(sessions, filters) {
  return sessions.filter(s => {
    if (filters.since && s.date < filters.since) return false;
    if (filters.until && s.date > filters.until) return false;
    if (filters.projects.size && !filters.projects.has(s.project)) return false;
    if (filters.models.size && !filters.models.has(s.model)) return false;
    if (s.cost > filters.maxCost) return false;
    if (filters.keyword) {
      const kw = filters.keyword.toLowerCase();
      const inFirst = s.firstPrompt?.toLowerCase().includes(kw);
      const inQueries = s.queries?.some(q => q.userPrompt?.toLowerCase().includes(kw));
      if (!inFirst && !inQueries) return false;
    }
    return true;
  });
}
