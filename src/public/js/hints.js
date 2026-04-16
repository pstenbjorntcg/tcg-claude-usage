// hints.js — Token Savings Opportunities panel
import { analyzeCache, analyzeVerbosePrompts, analyzeToolMisuse, analyzeCostAcceleration, analyzeShortSessions, rankHints } from './hints-analyzers.js';

function escapeHtml(s) {
  return String(s)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

const ACCENT = { high: 'var(--rose)', medium: 'var(--amber)', low: 'var(--indigo)' };

function renderCard(hint) {
  return `
    <div class="hint-card">
      <div class="hint-accent" style="background:${ACCENT[hint.impactLevel] || ACCENT.low}"></div>
      <div class="hint-body">
        <div class="hint-header">
          <span class="hint-title">${escapeHtml(hint.title)}</span>
          <span class="hint-badge ${hint.impactLevel}">${escapeHtml(hint.impactLabel)}</span>
        </div>
        <p class="hint-explanation">${escapeHtml(hint.explanation)}</p>
        <div class="hint-ba">
          <div class="hint-ba-block before">
            <div class="hint-ba-label">${escapeHtml(hint.before.label)}</div>
            <div class="hint-ba-text">${escapeHtml(hint.before.text)}</div>
          </div>
          <div class="hint-ba-block after">
            <div class="hint-ba-label">${escapeHtml(hint.after.label)}</div>
            <div class="hint-ba-text">${escapeHtml(hint.after.text)}</div>
          </div>
        </div>
      </div>
    </div>
  `;
}

export function render(container, sessions) {
  const candidates = [
    analyzeCache(sessions),
    analyzeVerbosePrompts(sessions),
    analyzeToolMisuse(sessions),
    analyzeCostAcceleration(sessions),
    analyzeShortSessions(sessions),
  ];
  const hints = rankHints(candidates);
  const count = hints.length;
  const subtitle = count > 0
    ? `${count} recommendation${count > 1 ? 's' : ''} based on your usage patterns`
    : 'No issues detected in the current filter range';

  container.innerHTML = `
    <div style="margin-bottom:16px">
      <div class="section-header">
        <div class="section-icon" style="background:linear-gradient(135deg,#FEF9C3,#FEF08A)">
          <svg fill="none" viewBox="0 0 24 24" stroke="#CA8A04" stroke-width="2">
            <path stroke-linecap="round" stroke-linejoin="round" d="M9.663 17h4.673M12 3v1m6.364 1.636l-.707.707M21 12h-1M4 12H3m3.343-5.657l-.707-.707m2.828 9.9a5 5 0 117.072 0l-.347.346A3.927 3.927 0 0112 16a3.927 3.927 0 01-2.79-1.157l-.347-.346z"/>
          </svg>
        </div>
        <div>
          <span class="section-title">Token Savings Opportunities</span>
          <div style="font-size:12px;color:var(--text-tertiary);font-weight:500;margin-top:2px">${escapeHtml(subtitle)}</div>
        </div>
      </div>
    </div>
    ${count === 0
      ? `<div class="hint-empty">
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="var(--emerald)" stroke-width="2">
            <path stroke-linecap="round" stroke-linejoin="round" d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z"/>
          </svg>
          <div>Your usage looks efficient. No significant savings opportunities detected.</div>
        </div>`
      : hints.map(renderCard).join('')
    }
  `;
}
