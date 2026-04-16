# Token Savings Hints Panel — Design Spec

**Date:** 2026-04-16  
**Status:** Approved  

---

## Overview

Add a new **Token Savings Opportunities** panel to the tcg-claude-usage dashboard. The panel runs five data-driven analyzers against the currently filtered session data and surfaces the top 3–5 ranked hints, each with a concrete before/after prompt example derived from the user's actual history.

---

## Architecture

### Approach

Pure client-side module — `src/public/js/hints.js` — following the exact pattern of `efficiency.js` and `top-prompts.js`.

- Exports a single `render(container, filteredSessions)` function
- Registered in `app.js` as a new panel section after Efficiency
- Added as a new section in `index.html`
- No changes to `server.js` or `parser.js`
- Reacts to filter changes (date range, project) automatically, same as all other panels

### Module structure

```
hints.js
  ├── analyzeCache(sessions)       → HintCandidate | null
  ├── analyzeVerbosePrompts(sessions) → HintCandidate | null
  ├── analyzeToolMisuse(sessions)  → HintCandidate | null
  ├── analyzeCostAcceleration(sessions) → HintCandidate | null
  ├── analyzeShortSessions(sessions) → HintCandidate | null
  ├── rankHints(candidates)        → top 3–5 by impact score
  └── render(container, sessions)  → DOM
```

Each analyzer returns either `null` (no issue detected) or a `HintCandidate`:

```js
{
  title: string,
  impact: number,        // estimated $ or % improvement (used for ranking)
  impactLabel: string,   // human-readable: "~$0.42/week" or "~30% token reduction"
  impactLevel: 'high' | 'medium' | 'low',
  explanation: string,
  before: { label: string, text: string },
  after:  { label: string, text: string },
}
```

---

## Analyzers

### 1. CacheRate

**Triggers when:** overall cache hit rate across filtered sessions < 30%

**Impact score:** `(0.30 - actualRate) * totalCost` — dollar value of tokens that could have been cache hits

**Before:** The most expensive prompt from any single-query session (where cache never had a chance to warm up)

**After:** Same prompt rewritten as a conversation continuation — prepend `"Continuing from our earlier context: "` and add a note about keeping the session open

**Guidance text:** "Your cache hit rate is X%. Claude caches your conversation context — starting many short sessions means paying full input price every time. Keep sessions alive and let the cache work."

---

### 2. VerbosePrompts

**Triggers when:** the top prompt (by input tokens) is > 3× the session median input token count

**Impact score:** `topPromptCost - medianPromptCost` — actual dollar difference between the outlier prompt and the session median

**Before:** The actual most expensive prompt text, truncated to 300 chars

**After:** The same prompt split at the first sentence boundary (period + space, or newline) past the 50% character mark — first half shown as "Part 1: context", second half as "Part 2: the ask". If no boundary found, split at the nearest space after 50%.

**Guidance text:** "Your most expensive prompt used X input tokens — 3× your median. Breaking complex requests into smaller focused questions lets Claude answer more efficiently and reduces context re-sends."

---

### 3. ToolMisuse

**Triggers when:** ratio of `Bash` calls to (`Read` + `Grep` + `Edit`) calls > 3:1 across filtered sessions, with at least 20 total Bash calls

**Impact score:** estimated as `bashCalls * 0.5 * avgQueryCost` — Bash commands generate more output tokens and re-reads

**Before:** A query from the session data that invoked `Bash` where text shows a file read or search pattern (e.g., `cat`, `grep`, `find` in the prompt)

**After:** Same intent expressed using the dedicated tool (`Read file.js` / `Grep for pattern`)

**Guidance text:** "You're using Bash for X% of file operations. Dedicated tools (Read, Grep, Edit) return only what Claude needs — Bash can dump entire file trees into context, burning input tokens."

---

### 4. CostAcceleration

**Triggers when:** 7-day trailing average daily cost > prior 7-day average by > 40%

**Impact score:** `(recentAvg - priorAvg) * 7` — projected excess weekly spend if trend continues

**Before:** The most expensive prompt from the most expensive day in the recent 7-day window

**After:** Same prompt condensed — strip filler openers ("Can you please", "I was wondering if you could", "Could you help me"), collapse whitespace, trim to the direct ask

**Guidance text:** "Your daily spend is up X% vs. the prior week. Your most expensive recent prompts include conversational filler that adds input tokens without improving answers."

---

### 5. ShortSessions

**Triggers when:** > 60% of sessions contain ≤ 2 queries, with at least 10 total sessions in the filtered range

**Impact score:** `shortSessionCount * avgSessionCost * 0.40` — estimated 40% cache savings if sessions were continued

**Before:** A prompt from a 1-query session — shown as a standalone message with no prior context

**After:** Same prompt with a CLAUDE.md context note prepended, illustrating how persistent context can replace per-session re-explanation

**Guidance text:** "X% of your sessions have only 1–2 messages. Short sessions never warm the cache. Consider a CLAUDE.md file so Claude starts each session with your project context already loaded."

---

## Panel Layout

### Header

```
[💡 icon]  Token Savings Opportunities
           3 recommendations based on your usage patterns
```

### Hint Card

```
┌─[accent bar]──────────────────────────────────────┐
│  [High Impact]              ~$0.42/week saved      │
│  Low Cache Hit Rate (12%)                          │
│                                                    │
│  Your cache hit rate is 12%. Starting many short   │
│  sessions means paying full input price each time. │
│                                                    │
│  Before                    After                   │
│  ┌──────────────────┐      ┌──────────────────┐    │
│  │ "Can you look at │      │ "Continuing from │    │
│  │  this file and   │      │  our context:    │    │
│  │  tell me..."     │      │  Look at this... │    │
│  └──────────────────┘      └──────────────────┘    │
└────────────────────────────────────────────────────┘
```

### Accent colors by impact level

| Level | Accent bar | Badge |
|-------|-----------|-------|
| high  | `var(--rose)` | rose pill |
| medium | `var(--amber)` | amber pill |
| low   | `var(--indigo)` | indigo pill |

### Before/After blocks

- Font: `var(--mono)`
- Before background: `rgba(244,63,94,0.06)` (rose tint)
- After background: `rgba(16,185,129,0.06)` (emerald tint)
- Two columns on screens ≥ 768px, stacked on narrow
- Max 300 chars per block, ellipsis if truncated

### Empty state

If no analyzers produce a candidate: green checkmark card — "Your usage looks efficient. No significant savings opportunities detected in the current filter range."

---

## Integration Points

| File | Change |
|------|--------|
| `src/public/js/hints.js` | New file — all hint logic |
| `src/public/js/app.js` | Import and register hints panel |
| `src/public/index.html` | Add hints section container after efficiency section |

---

## Out of Scope

- No LLM calls for rewrite generation — all before/after text is derived from actual session data using string manipulation
- No persistence of dismissed hints
- No user configuration of thresholds
- No server-side changes
