// hints-analyzers.js — pure analyzer functions, no DOM

export function analyzeCache(sessions) {
  let totalCacheRead = 0, totalTokens = 0, totalCost = 0;
  let bestPrompt = null, bestPromptCost = 0;

  for (const s of sessions) {
    totalCacheRead += s.cacheReadTokens;
    totalTokens += s.totalTokens;
    totalCost += s.cost;
    const userQueries = (s.queries || []).filter(q => q.userPrompt);
    if (userQueries.length === 1 && userQueries[0].cost > bestPromptCost) {
      bestPromptCost = userQueries[0].cost;
      bestPrompt = userQueries[0].userPrompt;
    }
  }

  if (totalTokens === 0) return null;
  const rate = totalCacheRead / totalTokens;
  if (rate >= 0.30) return null;

  const pct = Math.round(rate * 100);
  const impact = (0.30 - rate) * totalCost;
  const beforeText = bestPrompt
    ? bestPrompt.substring(0, 300)
    : 'Can you help me understand this codebase? Here is the relevant code…';
  const afterText = 'Continuing from our earlier context: '
    + (bestPrompt ? bestPrompt.substring(0, 240) : '[your question here]')
    + '\n\n[Keep this session open — Claude caches context across turns, so longer sessions cost less per query]';

  return {
    title: `Low Cache Hit Rate (${pct}%)`,
    impact,
    impactLabel: `~$${impact.toFixed(2)} extra/session on re-sends`,
    impactLevel: pct < 10 ? 'high' : pct < 20 ? 'medium' : 'low',
    explanation: `Your cache hit rate is ${pct}%. Claude caches your conversation context — starting many short sessions means paying full input price every time. Keep sessions alive and let the cache work.`,
    before: { label: 'Single-session prompt (no cache warmup)', text: beforeText },
    after: { label: 'Framed as continuation (cache reuses context)', text: afterText },
  };
}

export function analyzeVerbosePrompts(_sessions) { return null; }
export function analyzeToolMisuse(_sessions) { return null; }
export function analyzeCostAcceleration(_sessions) { return null; }
export function analyzeShortSessions(_sessions) { return null; }
export function rankHints(candidates, maxHints = 5) {
  return candidates.filter(Boolean).sort((a, b) => b.impact - a.impact).slice(0, maxHints);
}
