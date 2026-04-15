// top-prompts.js — most expensive prompts panel
// Exports: render(container, filteredSessions)

function fmt(n) {
  if (n >= 1e6) return (n/1e6).toFixed(1) + 'M';
  if (n >= 1e3) return (n/1e3).toFixed(1) + 'K';
  return String(n);
}

function escapeHtml(s) {
  return String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
}

export function render(container, filteredSessions) {
  // Collect all prompts across filtered sessions
  const allPrompts = [];
  for (const s of filteredSessions) {
    let currentPrompt = null;
    let promptInput = 0, promptOutput = 0, promptCache = 0, promptCost = 0;
    const flush = () => {
      if (currentPrompt && (promptInput + promptOutput + promptCache) > 0) {
        allPrompts.push({
          prompt: currentPrompt.substring(0, 300),
          totalTokens: promptInput + promptOutput + promptCache,
          inputTokens: promptInput, outputTokens: promptOutput,
          cacheTokens: promptCache, cost: promptCost,
          date: s.date, model: s.model,
        });
      }
    };
    for (const q of (s.queries || [])) {
      if (!q.userPrompt) {
        // accumulate cost for null-prompt queries under current group
        promptInput += q.inputTokens;
        promptOutput += q.outputTokens;
        promptCache += q.cacheCreationTokens + q.cacheReadTokens;
        promptCost += q.cost;
        continue;
      }
      if (q.userPrompt && q.userPrompt !== currentPrompt) {
        flush();
        currentPrompt = q.userPrompt;
        promptInput = promptOutput = promptCache = promptCost = 0;
      }
      promptInput += q.inputTokens;
      promptOutput += q.outputTokens;
      promptCache += q.cacheCreationTokens + q.cacheReadTokens;
      promptCost += q.cost;
    }
    flush();
  }

  const top = allPrompts.sort((a, b) => b.cost - a.cost).slice(0, 10);
  const gradients = ['var(--gradient-main)', 'var(--gradient-teal)', 'var(--gradient-warm)'];

  container.innerHTML = `
    <div class="top-prompts animate delay-4">
      <div class="section-header">
        <div class="section-icon" style="background:linear-gradient(135deg,#FEF3C7,#FDE68A)">
          <svg fill="none" viewBox="0 0 24 24" stroke="#D97706" stroke-width="2"><path stroke-linecap="round" stroke-linejoin="round" d="M13 10V3L4 14h7v7l9-11h-7z"/></svg>
        </div>
        <span class="section-title">Most Expensive Prompts</span>
      </div>
      <div class="prompts-card">
        ${top.length === 0 ? '<div style="padding:24px;text-align:center;color:var(--text-tertiary);font-size:14px">No prompts match current filters</div>' : top.map((p, i) => `
          <div class="prompt-row">
            <div class="prompt-rank" style="${i < 3 ? `background:${gradients[i]};color:white` : ''}">${i+1}</div>
            <div>
              <div class="prompt-text">${escapeHtml(p.prompt)}</div>
              <div class="prompt-meta">${p.date} · ${p.model?.split('-')[0] ?? 'unknown'}</div>
              <div class="token-bar-wrap" style="margin-top:6px">
                <div class="token-bar-in" style="width:${p.totalTokens ? Math.round(p.inputTokens/p.totalTokens*100) : 0}%"></div>
                <div class="token-bar-cache" style="width:${p.totalTokens ? Math.round(p.cacheTokens/p.totalTokens*100) : 0}%"></div>
                <div class="token-bar-out" style="width:${p.totalTokens ? Math.round(p.outputTokens/p.totalTokens*100) : 0}%"></div>
              </div>
            </div>
            <div class="prompt-tokens">
              <div class="value">${fmt(p.totalTokens)}</div>
              <div class="sub">$${p.cost.toFixed(4)}</div>
            </div>
          </div>
        `).join('')}
      </div>
    </div>
  `;
}
