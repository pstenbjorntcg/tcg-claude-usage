# Token Savings Hints Panel — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add a data-driven "Token Savings Opportunities" panel to the tcg-claude-usage dashboard that analyzes session data and surfaces the top 3–5 ranked hints with real before/after prompt examples.

**Architecture:** A new `hints-analyzers.js` ES module holds five pure analyzer functions (no DOM) that can be unit-tested with Node.js. A thin `hints.js` module imports the analyzers and renders the panel using the same `render(container, sessions)` signature as all other panels. `app.js` and `index.html` get minimal additions to wire it in.

**Tech Stack:** Vanilla JS (browser ES modules), Node.js built-in test runner (`node:test`), Express static serving (unchanged)

---

## File Map

| File | Action | Responsibility |
|------|--------|---------------|
| `src/public/js/hints-analyzers.js` | Create | Five pure analyzer functions + `rankHints` — no DOM, fully testable |
| `src/public/js/hints.js` | Create | `render(container, sessions)` — imports analyzers, renders cards to DOM |
| `src/public/js/package.json` | Create | `{"type":"module"}` — tells Node to treat `.js` files here as ESM for testing |
| `tests/hints-analyzers.test.mjs` | Create | Unit tests for all analyzers using `node:test` |
| `src/public/index.html` | Modify | Add `<div id="hints-panel">` after `#efficiency-panel`; add CSS |
| `src/public/js/app.js` | Modify | Import `renderHints`, add `hintsEl` ref, call in `renderAll` |
| `package.json` | Modify | Add `"test": "node --test tests/hints-analyzers.test.mjs"` script |

---

## Session Data Shape (reference)

All analyzers receive `sessions` — an array of objects with this shape (from `parser.js`):

```js
{
  date: 'YYYY-MM-DD',     // or 'unknown'
  project: string,
  cost: number,           // dollars
  totalTokens: number,
  cacheReadTokens: number,
  outputTokens: number,
  queryCount: number,
  model: string,
  queries: [
    {
      userPrompt: string | null,
      inputTokens: number,
      outputTokens: number,
      cacheCreationTokens: number,
      cacheReadTokens: number,
      cost: number,
      tools: string[],   // e.g. ['Bash', 'Read', 'Edit']
      assistantTimestamp: string | null,
      userTimestamp: string | null,
    }
  ]
}
```

## HintCandidate shape (reference)

All analyzers return either `null` (condition not met) or:

```js
{
  title: string,
  impact: number,        // numeric score used for ranking (dollars)
  impactLabel: string,   // e.g. "~$0.42/week wasted"
  impactLevel: 'high' | 'medium' | 'low',
  explanation: string,
  before: { label: string, text: string },
  after:  { label: string, text: string },
}
```

---

## Task 1: Project Scaffolding

**Files:**
- Modify: `package.json`
- Create: `src/public/js/package.json`
- Create: `tests/` (directory already exists after plan creation)

- [ ] **Step 1: Add test script to root `package.json`**

Open `package.json` and change the `"scripts"` block to:

```json
"scripts": {
  "start": "node src/index.js",
  "test": "node --test tests/hints-analyzers.test.mjs"
},
```

- [ ] **Step 2: Create `src/public/js/package.json`**

Create the file with this exact content (tells Node to treat `.js` files in this directory as ES modules when imported by the test runner):

```json
{
  "type": "module"
}
```

- [ ] **Step 3: Verify Node version is 18+**

```bash
node --version
```

Expected: `v18.x.x` or higher (needed for `node:test` built-in).

- [ ] **Step 4: Commit scaffolding**

```bash
cd claude-spend
git add package.json src/public/js/package.json
git commit -m "chore: add test script and ESM marker for hints module"
```

---

## Task 2: HTML Container and CSS

**Files:**
- Modify: `src/public/index.html`

- [ ] **Step 1: Add the hints panel container**

Find this line in `index.html` (around line 975):
```html
  <div id="efficiency-panel" class="animate"></div>
```

Add the hints panel immediately after it:
```html
  <div id="efficiency-panel" class="animate"></div>

  <div id="hints-panel" class="animate"></div>
```

- [ ] **Step 2: Add CSS for the hints panel**

Find the efficiency CSS block in `index.html` (search for `.efficiency-grid`). Add the following CSS block immediately after the efficiency CSS section (before `.session-browser`):

```css
  /* ---- HINTS ---- */
  .hint-card {
    background: var(--white); border-radius: var(--radius);
    border: 1px solid var(--border); box-shadow: var(--shadow-sm);
    margin-bottom: 12px; overflow: hidden; position: relative;
  }
  .hint-accent {
    position: absolute; top: 0; left: 0; bottom: 0; width: 4px;
  }
  .hint-body { padding: 20px 20px 20px 28px; }
  .hint-header {
    display: flex; align-items: baseline; justify-content: space-between;
    gap: 12px; margin-bottom: 8px; flex-wrap: wrap;
  }
  .hint-title { font-size: 15px; font-weight: 700; }
  .hint-badge {
    font-size: 11px; font-weight: 700; padding: 3px 10px;
    border-radius: 20px; white-space: nowrap; flex-shrink: 0;
  }
  .hint-badge.high { background: rgba(244,63,94,0.1); color: var(--rose); }
  .hint-badge.medium { background: rgba(245,158,11,0.1); color: var(--amber); }
  .hint-badge.low { background: rgba(99,102,241,0.1); color: var(--indigo); }
  .hint-explanation {
    font-size: 13px; color: var(--text-secondary); line-height: 1.65; margin-bottom: 14px;
  }
  .hint-ba { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; }
  @media (max-width: 768px) { .hint-ba { grid-template-columns: 1fr; } }
  .hint-ba-block { border-radius: 10px; padding: 12px 14px; }
  .hint-ba-block.before {
    background: rgba(244,63,94,0.06); border: 1px solid rgba(244,63,94,0.12);
  }
  .hint-ba-block.after {
    background: rgba(16,185,129,0.06); border: 1px solid rgba(16,185,129,0.12);
  }
  .hint-ba-label {
    font-size: 10px; font-weight: 700; text-transform: uppercase;
    letter-spacing: 0.6px; margin-bottom: 8px;
  }
  .hint-ba-block.before .hint-ba-label { color: var(--rose); }
  .hint-ba-block.after .hint-ba-label { color: var(--emerald); }
  .hint-ba-text {
    font-family: var(--mono); font-size: 12px; line-height: 1.6;
    color: var(--text-secondary); white-space: pre-wrap; word-break: break-word;
  }
  .hint-empty {
    background: var(--white); border-radius: var(--radius);
    border: 1px solid rgba(16,185,129,0.2); padding: 24px; text-align: center;
    color: var(--text-secondary); font-size: 14px; font-weight: 500;
    display: flex; flex-direction: column; align-items: center; gap: 8px;
  }
```

- [ ] **Step 3: Commit HTML/CSS**

```bash
git add src/public/index.html
git commit -m "feat: add hints panel container and CSS"
```

---

## Task 3: analyzeCache — TDD

**Files:**
- Create: `tests/hints-analyzers.test.mjs`
- Create: `src/public/js/hints-analyzers.js`

- [ ] **Step 1: Create test file with analyzeCache tests**

Create `tests/hints-analyzers.test.mjs`:

```js
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  analyzeCache,
  analyzeVerbosePrompts,
  analyzeToolMisuse,
  analyzeCostAcceleration,
  analyzeShortSessions,
  rankHints,
} from '../src/public/js/hints-analyzers.js';

// ---- helpers ----
function makeSession({ cacheReadTokens = 0, totalTokens = 1000, cost = 0.10, queries = [], date = '2026-04-01', project = 'test' } = {}) {
  return { cacheReadTokens, totalTokens, cost, date, project, queryCount: queries.length, outputTokens: 0, queries };
}
function makeQuery({ userPrompt = 'hello', inputTokens = 500, cost = 0.05, tools = [], cacheCreationTokens = 0, cacheReadTokens = 0, outputTokens = 100 } = {}) {
  return { userPrompt, inputTokens, outputTokens, cost, tools, cacheCreationTokens, cacheReadTokens, assistantTimestamp: null, userTimestamp: null };
}

// ---- analyzeCache ----
test('analyzeCache returns null when cache rate >= 30%', () => {
  const sessions = [makeSession({ cacheReadTokens: 400, totalTokens: 1000 })];
  assert.equal(analyzeCache(sessions), null);
});

test('analyzeCache returns null when no sessions', () => {
  assert.equal(analyzeCache([]), null);
});

test('analyzeCache returns hint when cache rate < 30%', () => {
  const sessions = [makeSession({ cacheReadTokens: 100, totalTokens: 1000, cost: 1.00 })];
  const hint = analyzeCache(sessions);
  assert.notEqual(hint, null);
  assert.ok(hint.title.includes('Cache'));
  assert.ok(hint.impact > 0);
  assert.ok(hint.before.text.length > 0);
  assert.ok(hint.after.text.includes('context'));
  assert.ok(['high', 'medium', 'low'].includes(hint.impactLevel));
});

test('analyzeCache uses single-query session prompt for before example', () => {
  const prompt = 'How does the auth system work?';
  const sessions = [
    makeSession({
      cacheReadTokens: 0, totalTokens: 1000, cost: 0.50,
      queries: [makeQuery({ userPrompt: prompt, cost: 0.50 })],
    }),
  ];
  const hint = analyzeCache(sessions);
  assert.notEqual(hint, null);
  assert.ok(hint.before.text.includes(prompt.substring(0, 30)));
});
```

- [ ] **Step 2: Run tests — expect failure (module not found)**

```bash
cd claude-spend
npm test
```

Expected output: Error — `hints-analyzers.js` does not exist yet.

- [ ] **Step 3: Create `src/public/js/hints-analyzers.js` with analyzeCache only**

```js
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
```

- [ ] **Step 4: Run tests — expect analyzeCache tests to pass**

```bash
npm test
```

Expected: `analyzeCache` tests pass; other analyzer tests not yet written.

- [ ] **Step 5: Commit**

```bash
git add tests/hints-analyzers.test.mjs src/public/js/hints-analyzers.js
git commit -m "feat: analyzeCache with tests"
```

---

## Task 4: analyzeVerbosePrompts — TDD

**Files:**
- Modify: `tests/hints-analyzers.test.mjs`
- Modify: `src/public/js/hints-analyzers.js`

- [ ] **Step 1: Add analyzeVerbosePrompts tests to test file**

Append to `tests/hints-analyzers.test.mjs`:

```js
// ---- analyzeVerbosePrompts ----
test('analyzeVerbosePrompts returns null when fewer than 3 prompts', () => {
  const sessions = [makeSession({ queries: [makeQuery({ inputTokens: 5000 }), makeQuery({ inputTokens: 100 })] })];
  assert.equal(analyzeVerbosePrompts(sessions), null);
});

test('analyzeVerbosePrompts returns null when top prompt is less than 3x median', () => {
  const qs = [500, 600, 700, 800, 1000].map(t => makeQuery({ inputTokens: t, cost: t * 0.00001 }));
  const sessions = [makeSession({ queries: qs })];
  assert.equal(analyzeVerbosePrompts(sessions), null);
});

test('analyzeVerbosePrompts returns hint when top prompt is 3x+ median', () => {
  const qs = [
    makeQuery({ userPrompt: 'short', inputTokens: 200, cost: 0.01 }),
    makeQuery({ userPrompt: 'medium length prompt here', inputTokens: 300, cost: 0.02 }),
    makeQuery({ userPrompt: 'This is a very long and verbose prompt. It goes on and on. First we need to understand the context. Then we ask the question. The answer should cover all these points.', inputTokens: 3000, cost: 0.50 }),
  ];
  const sessions = [makeSession({ queries: qs })];
  const hint = analyzeVerbosePrompts(sessions);
  assert.notEqual(hint, null);
  assert.ok(hint.title.includes('Verbose'));
  assert.ok(hint.after.text.includes('Part 1'));
  assert.ok(hint.after.text.includes('Part 2'));
  assert.ok(hint.impact > 0);
});
```

- [ ] **Step 2: Run tests — new tests fail**

```bash
npm test
```

Expected: `analyzeVerbosePrompts` tests fail (stub returns null).

- [ ] **Step 3: Implement analyzeVerbosePrompts**

Replace the stub `export function analyzeVerbosePrompts(_sessions) { return null; }` in `hints-analyzers.js` with:

```js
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

  // Split at first sentence boundary past 50% of prompt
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
```

- [ ] **Step 4: Run tests — all pass**

```bash
npm test
```

Expected: all tests pass.

- [ ] **Step 5: Commit**

```bash
git add tests/hints-analyzers.test.mjs src/public/js/hints-analyzers.js
git commit -m "feat: analyzeVerbosePrompts with tests"
```

---

## Task 5: analyzeToolMisuse — TDD

**Files:**
- Modify: `tests/hints-analyzers.test.mjs`
- Modify: `src/public/js/hints-analyzers.js`

- [ ] **Step 1: Add analyzeToolMisuse tests**

Append to `tests/hints-analyzers.test.mjs`:

```js
// ---- analyzeToolMisuse ----
test('analyzeToolMisuse returns null when fewer than 20 Bash calls', () => {
  const qs = Array.from({ length: 10 }, () => makeQuery({ tools: ['Bash'] }));
  const sessions = [makeSession({ queries: qs })];
  assert.equal(analyzeToolMisuse(sessions), null);
});

test('analyzeToolMisuse returns null when Bash:dedicated ratio < 3', () => {
  const qs = [
    ...Array.from({ length: 20 }, () => makeQuery({ tools: ['Bash'] })),
    ...Array.from({ length: 15 }, () => makeQuery({ tools: ['Read'] })),
  ];
  const sessions = [makeSession({ queries: qs })];
  assert.equal(analyzeToolMisuse(sessions), null);
});

test('analyzeToolMisuse returns hint when 20+ Bash calls and ratio >= 3', () => {
  const qs = [
    ...Array.from({ length: 30 }, () => makeQuery({ tools: ['Bash'], userPrompt: 'cat src/file.js', cost: 0.02 })),
    ...Array.from({ length: 5 }, () => makeQuery({ tools: ['Read'] })),
  ];
  const sessions = [makeSession({ queries: qs })];
  const hint = analyzeToolMisuse(sessions);
  assert.notEqual(hint, null);
  assert.ok(hint.title.includes('Bash'));
  assert.ok(hint.impact > 0);
});

test('analyzeToolMisuse rewrites cat to Read in after example', () => {
  const qs = [
    ...Array.from({ length: 25 }, (_, i) => makeQuery({
      tools: ['Bash'],
      userPrompt: i === 0 ? 'cat src/utils.js' : 'cat file.js',
      cost: 0.03,
    })),
    ...Array.from({ length: 2 }, () => makeQuery({ tools: ['Read'] })),
  ];
  const sessions = [makeSession({ queries: qs })];
  const hint = analyzeToolMisuse(sessions);
  assert.notEqual(hint, null);
  assert.ok(hint.after.text.includes('Read'));
});
```

- [ ] **Step 2: Run tests — new tests fail**

```bash
npm test
```

Expected: `analyzeToolMisuse` tests fail.

- [ ] **Step 3: Implement analyzeToolMisuse**

Replace `export function analyzeToolMisuse(_sessions) { return null; }` with:

```js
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
```

- [ ] **Step 4: Run tests — all pass**

```bash
npm test
```

Expected: all tests pass.

- [ ] **Step 5: Commit**

```bash
git add tests/hints-analyzers.test.mjs src/public/js/hints-analyzers.js
git commit -m "feat: analyzeToolMisuse with tests"
```

---

## Task 6: analyzeCostAcceleration — TDD

**Files:**
- Modify: `tests/hints-analyzers.test.mjs`
- Modify: `src/public/js/hints-analyzers.js`

- [ ] **Step 1: Add analyzeCostAcceleration tests**

Append to `tests/hints-analyzers.test.mjs`:

```js
// ---- analyzeCostAcceleration ----
function makeDaySessions(dateStr, dailyCost) {
  return makeSession({ date: dateStr, cost: dailyCost, queries: [makeQuery({ userPrompt: `prompt on ${dateStr}`, cost: dailyCost })] });
}

test('analyzeCostAcceleration returns null when fewer than 14 days', () => {
  const sessions = Array.from({ length: 10 }, (_, i) =>
    makeDaySessions(`2026-04-${String(i + 1).padStart(2, '0')}`, 0.50)
  );
  assert.equal(analyzeCostAcceleration(sessions), null);
});

test('analyzeCostAcceleration returns null when increase < 40%', () => {
  const sessions = [
    ...Array.from({ length: 7 }, (_, i) => makeDaySessions(`2026-03-${String(i + 20).padStart(2, '0')}`, 1.00)),
    ...Array.from({ length: 7 }, (_, i) => makeDaySessions(`2026-04-${String(i + 1).padStart(2, '0')}`, 1.20)),
  ];
  assert.equal(analyzeCostAcceleration(sessions), null);
});

test('analyzeCostAcceleration returns hint when increase >= 40%', () => {
  const sessions = [
    ...Array.from({ length: 7 }, (_, i) => makeDaySessions(`2026-03-${String(i + 20).padStart(2, '0')}`, 1.00)),
    ...Array.from({ length: 7 }, (_, i) => makeDaySessions(`2026-04-${String(i + 1).padStart(2, '0')}`, 1.80)),
  ];
  const hint = analyzeCostAcceleration(sessions);
  assert.notEqual(hint, null);
  assert.ok(hint.title.includes('Accelerat'));
  assert.ok(hint.impact > 0);
  assert.ok(hint.after.text.length > 0);
});

test('analyzeCostAcceleration strips filler from before prompt for after example', () => {
  const sessions = [
    ...Array.from({ length: 7 }, (_, i) => makeDaySessions(`2026-03-${String(i + 20).padStart(2, '0')}`, 1.00)),
    ...Array.from({ length: 6 }, (_, i) => makeDaySessions(`2026-04-${String(i + 1).padStart(2, '0')}`, 1.50)),
    makeSession({
      date: '2026-04-07', cost: 5.00,
      queries: [makeQuery({ userPrompt: 'Can you please explain how auth works?', cost: 5.00 })],
    }),
  ];
  const hint = analyzeCostAcceleration(sessions);
  assert.notEqual(hint, null);
  assert.ok(!hint.after.text.toLowerCase().startsWith('can you please'));
});
```

- [ ] **Step 2: Run tests — new tests fail**

```bash
npm test
```

Expected: `analyzeCostAcceleration` tests fail.

- [ ] **Step 3: Implement analyzeCostAcceleration**

Replace `export function analyzeCostAcceleration(_sessions) { return null; }` with:

```js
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
```

- [ ] **Step 4: Run tests — all pass**

```bash
npm test
```

Expected: all tests pass.

- [ ] **Step 5: Commit**

```bash
git add tests/hints-analyzers.test.mjs src/public/js/hints-analyzers.js
git commit -m "feat: analyzeCostAcceleration with tests"
```

---

## Task 7: analyzeShortSessions — TDD

**Files:**
- Modify: `tests/hints-analyzers.test.mjs`
- Modify: `src/public/js/hints-analyzers.js`

- [ ] **Step 1: Add analyzeShortSessions tests**

Append to `tests/hints-analyzers.test.mjs`:

```js
// ---- analyzeShortSessions ----
test('analyzeShortSessions returns null when fewer than 10 sessions', () => {
  const sessions = Array.from({ length: 5 }, () =>
    makeSession({ queries: [makeQuery()] })
  );
  assert.equal(analyzeShortSessions(sessions), null);
});

test('analyzeShortSessions returns null when fewer than 60% are short', () => {
  const sessions = [
    ...Array.from({ length: 4 }, () => makeSession({ queries: [makeQuery()] })),
    ...Array.from({ length: 6 }, () => makeSession({ queries: [makeQuery(), makeQuery(), makeQuery(), makeQuery()] })),
  ];
  assert.equal(analyzeShortSessions(sessions), null);
});

test('analyzeShortSessions returns hint when 60%+ sessions have 1-2 queries', () => {
  const sessions = [
    ...Array.from({ length: 8 }, () => makeSession({ queries: [makeQuery({ cost: 0.10 })], cost: 0.10 })),
    ...Array.from({ length: 2 }, () => makeSession({ queries: [makeQuery(), makeQuery(), makeQuery()], cost: 0.30 })),
  ];
  const hint = analyzeShortSessions(sessions);
  assert.notEqual(hint, null);
  assert.ok(hint.title.includes('Short'));
  assert.ok(hint.after.text.includes('CLAUDE.md'));
  assert.ok(hint.impact > 0);
});
```

- [ ] **Step 2: Run tests — new tests fail**

```bash
npm test
```

Expected: `analyzeShortSessions` tests fail.

- [ ] **Step 3: Implement analyzeShortSessions**

Replace `export function analyzeShortSessions(_sessions) { return null; }` with:

```js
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
```

- [ ] **Step 4: Run tests — all pass**

```bash
npm test
```

Expected: all tests pass.

- [ ] **Step 5: Commit**

```bash
git add tests/hints-analyzers.test.mjs src/public/js/hints-analyzers.js
git commit -m "feat: analyzeShortSessions with tests"
```

---

## Task 8: rankHints — TDD

**Files:**
- Modify: `tests/hints-analyzers.test.mjs`
- `src/public/js/hints-analyzers.js` (rankHints already implemented — tests validate it)

- [ ] **Step 1: Add rankHints tests**

Append to `tests/hints-analyzers.test.mjs`:

```js
// ---- rankHints ----
test('rankHints filters out nulls', () => {
  const result = rankHints([null, null, { title: 'A', impact: 1.0, impactLabel: '', impactLevel: 'low', explanation: '', before: { label: '', text: '' }, after: { label: '', text: '' } }]);
  assert.equal(result.length, 1);
});

test('rankHints returns at most 5 hints', () => {
  const hint = (impact) => ({ title: 'X', impact, impactLabel: '', impactLevel: 'low', explanation: '', before: { label: '', text: '' }, after: { label: '', text: '' } });
  const result = rankHints([hint(1), hint(2), hint(3), hint(4), hint(5), hint(6)]);
  assert.equal(result.length, 5);
});

test('rankHints sorts by impact descending', () => {
  const hint = (impact) => ({ title: `H${impact}`, impact, impactLabel: '', impactLevel: 'low', explanation: '', before: { label: '', text: '' }, after: { label: '', text: '' } });
  const result = rankHints([hint(0.5), hint(2.0), hint(1.0)]);
  assert.equal(result[0].title, 'H2');
  assert.equal(result[1].title, 'H1');
  assert.equal(result[2].title, 'H0.5');
});

test('rankHints respects custom maxHints', () => {
  const hint = (impact) => ({ title: 'X', impact, impactLabel: '', impactLevel: 'low', explanation: '', before: { label: '', text: '' }, after: { label: '', text: '' } });
  const result = rankHints([hint(1), hint(2), hint(3)], 2);
  assert.equal(result.length, 2);
});
```

- [ ] **Step 2: Run tests — all pass (rankHints already implemented)**

```bash
npm test
```

Expected: all tests pass including rankHints.

- [ ] **Step 3: Commit**

```bash
git add tests/hints-analyzers.test.mjs
git commit -m "test: add rankHints tests"
```

---

## Task 9: hints.js Render Function

**Files:**
- Create: `src/public/js/hints.js`

No unit tests for this task (DOM rendering requires a browser). Verify visually in Task 10.

- [ ] **Step 1: Create `src/public/js/hints.js`**

```js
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
```

- [ ] **Step 2: Commit**

```bash
git add src/public/js/hints.js
git commit -m "feat: hints.js render function"
```

---

## Task 10: Wire Up app.js and Verify

**Files:**
- Modify: `src/public/js/app.js`

- [ ] **Step 1: Add import to app.js**

In `src/public/js/app.js`, add this import after the existing imports:

```js
import { render as renderHints } from './hints.js';
```

So the import block becomes:

```js
import { initFilters, applyFilters } from './filters.js';
import { render as renderSummary } from './summary.js';
import { render as renderCharts } from './charts.js';
import { render as renderTopPrompts } from './top-prompts.js';
import { render as renderSessionBrowser } from './session-browser.js';
import { render as renderEfficiency } from './efficiency.js';
import { render as renderProjectBreakdown } from './project-breakdown.js';
import { render as renderHints } from './hints.js';
import { exportCSV } from './export.js';
```

- [ ] **Step 2: Add hintsEl container ref and call in renderAll**

In `app.js`, add the container ref after `projectBreakdownEl`:

```js
const projectBreakdownEl = document.getElementById('project-breakdown');
const hintsEl = document.getElementById('hints-panel');
```

Then add the renderHints call inside `renderAll`:

```js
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
```

- [ ] **Step 3: Run the dashboard and verify**

```bash
npm start
```

Open `http://localhost:3456` in a browser. Scroll down past the Efficiency panel. Verify:
- "Token Savings Opportunities" section appears
- If your sessions trigger any analyzer (cache rate < 30%, heavy Bash use, etc.), cards appear with before/after blocks
- Each card has a colored left accent bar (rose/amber/indigo matching impact level)
- Before block has rose tint, After block has emerald tint
- If no analyzers trigger, green "usage looks efficient" empty state shows
- Filter changes (date range, project) re-render the hints panel with updated recommendations

- [ ] **Step 4: Run tests one final time**

```bash
npm test
```

Expected: all tests pass.

- [ ] **Step 5: Commit**

```bash
git add src/public/js/app.js
git commit -m "feat: wire hints panel into dashboard"
```

---

## Self-Review Notes

- All five analyzer functions are fully implemented with no TBD sections
- `rankHints` stub is replaced with full implementation in Task 3 and tested in Task 8
- `HintCandidate` shape is consistent across all analyzers and the render function
- `escapeHtml` is defined in `hints.js` only (not needed in pure analyzer module)
- The `src/public/js/package.json` with `"type":"module"` is required before Task 3 tests can run — it is Task 1
- CSS is added in Task 2 before the render function is wired in Task 10 — correct order
