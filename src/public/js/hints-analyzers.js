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

export function analyzeVerbosePrompts(sessions) {
  const prompts = [];
  for (const s of sessions) {
    for (const q of (s.queries || [])) {
      if (q.userPrompt && q.inputTokens > 0) {
        prompts.push({ text: q.userPrompt, inputTokens: q.inputTokens, cost: q.cost });
      }
    }
  }
  if (prompts.length < 3) return null;

  prompts.sort((a, b) => b.inputTokens - a.inputTokens);
  const top = prompts[0];
  const median = prompts[Math.floor(prompts.length / 2)];
  if (top.inputTokens < median.inputTokens * 3) return null;

  const multiplier = Math.round(top.inputTokens / median.inputTokens);
  const impact = top.cost - median.cost;

  const midPoint = Math.floor(top.text.length / 2);
  const remainder = top.text.slice(midPoint);
  const boundaryMatch = remainder.match(/\.\s+|\n/);
  const splitIdx = boundaryMatch
    ? midPoint + boundaryMatch.index + boundaryMatch[0].length
    : (top.text.lastIndexOf(' ', midPoint + 100) || midPoint);

  const part1 = top.text.slice(0, splitIdx).trim().substring(0, 300);
  const part2 = top.text.slice(splitIdx).trim().substring(0, 300);
  const beforeText = top.text.substring(0, 300) + (top.text.length > 300 ? '…' : '');

  return {
    title: 'Verbose Prompt Detected',
    impact,
    impactLabel: `${multiplier}× your median prompt cost`,
    impactLevel: multiplier >= 5 ? 'high' : multiplier >= 3 ? 'medium' : 'low',
    explanation: `Your most expensive prompt used ${top.inputTokens.toLocaleString()} input tokens — ${multiplier}× your median. Breaking complex requests into smaller focused questions lets Claude answer more efficiently.`,
    before: { label: 'One large prompt', text: beforeText },
    after: {
      label: 'Split into two focused asks',
      text: `Part 1 (context): ${part1}${part1.length >= 300 ? '…' : ''}\n\nPart 2 (the ask): ${part2}${part2.length >= 300 ? '…' : ''}`,
    },
  };
}
export function analyzeToolMisuse(_sessions) { return null; }
export function analyzeCostAcceleration(_sessions) { return null; }
export function analyzeShortSessions(_sessions) { return null; }
export function rankHints(candidates, maxHints = 5) {
  return candidates.filter(Boolean).sort((a, b) => b.impact - a.impact).slice(0, maxHints);
}
