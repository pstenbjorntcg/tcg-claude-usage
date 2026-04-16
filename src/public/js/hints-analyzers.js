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
export function analyzeToolMisuse(sessions) {
  const dedicated = new Set(['Read', 'Grep', 'Edit', 'Write', 'Glob']);
  let bashCount = 0, dedicatedCount = 0;
  let bestBashQuery = null, bestBashCost = 0;

  for (const s of sessions) {
    for (const q of (s.queries || [])) {
      const tools = q.tools || [];
      const hasBash = tools.includes('Bash');
      const hasDedicated = tools.some(t => dedicated.has(t));
      if (hasBash) bashCount++;
      if (hasDedicated) dedicatedCount++;

      if (hasBash && !hasDedicated && q.cost > bestBashCost && q.userPrompt) {
        const lower = q.userPrompt.toLowerCase();
        if (lower.includes('cat ') || lower.includes('grep ') || lower.includes('find ') || lower.includes('ls ')) {
          bestBashCost = q.cost;
          bestBashQuery = q;
        }
      }
    }
  }

  if (bashCount < 20) return null;
  const ratio = dedicatedCount > 0 ? bashCount / dedicatedCount : bashCount;
  if (ratio < 3) return null;

  const bashPct = Math.round((bashCount / (bashCount + dedicatedCount)) * 100);
  const impact = bestBashCost * bashCount * 0.3;

  const beforeText = bestBashQuery?.userPrompt?.substring(0, 300)
    || 'cat src/utils.js\ngrep -r "fetchUser" src/';

  const afterText = beforeText
    .replace(/cat\s+([\w./\-]+)/g, 'Read $1')
    .replace(/grep\s+-[a-zA-Z]*\s+"([^"]+)"\s+([\w./\-]+)/g, 'Grep for "$1" in $2')
    .replace(/grep\s+"([^"]+)"/g, 'Grep for "$1"')
    .replace(/find\s+\.\s+-name\s+"([^"]+)"/g, 'Glob $1')
    .replace(/ls\s+([\w./\-]+)/g, 'Glob $1/**');

  return {
    title: 'Heavy Bash Tool Usage',
    impact,
    impactLabel: `${bashPct}% of tool calls use Bash`,
    impactLevel: bashPct > 80 ? 'high' : bashPct > 60 ? 'medium' : 'low',
    explanation: `${bashPct}% of your file operations use Bash. Dedicated tools (Read, Grep, Edit) return only what Claude needs — Bash can dump entire file trees into context, burning input tokens.`,
    before: { label: 'Bash for file operations', text: beforeText },
    after: { label: 'Dedicated tools — targeted output only', text: afterText },
  };
}
export function analyzeCostAcceleration(sessions) {
  const dailyCost = {};
  for (const s of sessions) {
    if (!s.date || s.date === 'unknown') continue;
    dailyCost[s.date] = (dailyCost[s.date] || 0) + s.cost;
  }

  const sortedDays = Object.entries(dailyCost).sort((a, b) => a[0].localeCompare(b[0]));
  if (sortedDays.length < 14) return null;

  const recent = sortedDays.slice(-7);
  const prior = sortedDays.slice(-14, -7);
  const recentAvg = recent.reduce((a, [, c]) => a + c, 0) / 7;
  const priorAvg = prior.reduce((a, [, c]) => a + c, 0) / 7;

  if (priorAvg === 0) return null;
  const increase = (recentAvg - priorAvg) / priorAvg;
  if (increase < 0.40) return null;

  const worstDay = recent.reduce((best, [date, cost]) => cost > (best?.cost || 0) ? { date, cost } : best, null);
  let worstPrompt = null, worstPromptCost = 0;
  for (const s of sessions) {
    if (s.date !== worstDay?.date) continue;
    for (const q of (s.queries || [])) {
      if (q.cost > worstPromptCost && q.userPrompt) {
        worstPromptCost = q.cost;
        worstPrompt = q.userPrompt;
      }
    }
  }

  const pct = Math.round(increase * 100);
  const impact = (recentAvg - priorAvg) * 7;

  const fillerPatterns = [
    /^can you please\s*/i, /^could you please\s*/i,
    /^i was wondering if you could\s*/i, /^i'd like you to\s*/i,
    /^please\s+/i, /^hey[,!]?\s*/i,
  ];

  const beforeText = worstPrompt?.substring(0, 300) || 'Can you please help me with this task?';
  let afterText = beforeText;
  for (const p of fillerPatterns) afterText = afterText.replace(p, '');
  afterText = afterText.replace(/\s+/g, ' ').trim();
  afterText = afterText.charAt(0).toUpperCase() + afterText.slice(1);

  return {
    title: 'Spending Is Accelerating',
    impact,
    impactLabel: `+${pct}% vs. prior week (~$${impact.toFixed(2)} extra)`,
    impactLevel: pct > 80 ? 'high' : pct > 40 ? 'medium' : 'low',
    explanation: `Your daily spend is up ${pct}% vs. the prior week. Your most expensive recent prompts may contain conversational filler that adds input tokens without improving answers.`,
    before: { label: `Most expensive prompt (${worstDay?.date || 'recent'})`, text: beforeText },
    after: { label: 'Direct ask — filler removed', text: afterText || beforeText },
  };
}
export function analyzeShortSessions(sessions) {
  if (sessions.length < 10) return null;

  const withPrompts = sessions.filter(s => (s.queries || []).some(q => q.userPrompt));
  const short = withPrompts.filter(s => (s.queries || []).filter(q => q.userPrompt).length <= 2);

  if (withPrompts.length === 0) return null;
  const ratio = short.length / withPrompts.length;
  if (ratio < 0.60) return null;

  const avgCost = sessions.reduce((a, s) => a + s.cost, 0) / sessions.length;
  const impact = short.length * avgCost * 0.40;
  const pct = Math.round(ratio * 100);

  const singleQuery = short.find(s => (s.queries || []).filter(q => q.userPrompt).length === 1);
  const beforePrompt = singleQuery?.queries?.find(q => q.userPrompt)?.userPrompt
    || 'Can you help me understand how the authentication flow works in this project?';

  return {
    title: 'Too Many Short Sessions',
    impact,
    impactLabel: `${pct}% of sessions have ≤2 messages`,
    impactLevel: pct > 80 ? 'high' : pct > 60 ? 'medium' : 'low',
    explanation: `${pct}% of your sessions have only 1–2 messages. Short sessions never warm the cache. A CLAUDE.md file lets Claude start each session with your project context already loaded — reducing re-explanation tokens.`,
    before: {
      label: 'Standalone 1-message session (no prior context)',
      text: beforePrompt.substring(0, 300),
    },
    after: {
      label: 'With CLAUDE.md — context pre-loaded, question stays focused',
      text: `[CLAUDE.md provides: project overview, tech stack, conventions]\n\n${beforePrompt.substring(0, 200)}`,
    },
  };
}
export function rankHints(candidates, maxHints = 5) {
  return candidates.filter(Boolean).sort((a, b) => b.impact - a.impact).slice(0, maxHints);
}
