# tcg-claude-usage v2 — Design Spec

**Date:** 2026-04-15
**Author:** Paul Stenbjorn / The Canton Group
**Builds on:** `docs/superpowers/specs/2026-04-15-tcg-claude-usage-design.md`

---

## Overview

Four improvements to the existing `tcg-claude-usage` dashboard:

1. **CSV Export** — replace the dead "Share Stats" button with a working CSV download
2. **Cache Hit Rate Visibility** — per-project breakdown card + color-coded session browser column
3. **Efficiency Metrics by Project** — new sortable project breakdown table with expandable sessions
4. **Footer & Dead Code Removal** — remove upstream attribution footer and dead share overlay HTML/JS

---

## 1. CSV Export

### What changes

- Remove dead `onclick="generateShareCard()"` from the Share Stats button in the header
- Remove `#shareOverlay` modal HTML (lines ~1037–1045 in index.html)
- Replace the Share Stats button with an **Export CSV** button
- Create `src/public/js/export.js` — new module handling CSV generation and download
- Wire button click in `app.js`

### Export behavior

- Export respects **active filters** — only exports currently visible sessions
- Filename: `tcg-claude-usage-YYYY-MM-DD.csv` (using today's date)
- One row per prompt/query, with session-level fields repeated on each row
- Implemented via `Blob` + `URL.createObjectURL` — no server round-trip, no new dependencies

### CSV columns

| Column | Source |
|--------|--------|
| Session ID | `s.sessionId` |
| Date | `s.date` |
| Project | `s.project` |
| Model | `s.model` |
| First Prompt | `s.firstPrompt` |
| Query # | per-query sequence number within session |
| Prompt Text | `q.userPrompt` |
| Input Tokens | `q.inputTokens` |
| Output Tokens | `q.outputTokens` |
| Cache Write Tokens | `q.cacheCreationTokens` |
| Cache Read Tokens | `q.cacheReadTokens` |
| Total Tokens | `q.inputTokens + q.outputTokens + q.cacheCreationTokens + q.cacheReadTokens` |
| Cost ($) | `q.cost` |
| Tools Used | `q.tools.join(', ')` |
| Session Cache Hit % | `s.cacheReadTokens / s.totalTokens * 100` (same value on every query row for that session) |

### Export module interface

```js
// export.js
export function exportCSV(filteredSessions)
```

Called from `app.js` on button click, passing the current filtered sessions.

---

## 2. Cache Hit Rate Visibility

### Per-project breakdown card

A new card added to the efficiency grid (7th card, spans full width or sits below the existing 6).

| Column | Notes |
|--------|-------|
| Project | Monospace name |
| Sessions | Count of sessions |
| Total Cost | Aggregated cost |
| Avg Session Cost | `totalCost / sessionCount` |
| Cache Hit % | Colored progress bar: green ≥ 50%, amber 20–49%, red < 20% |
| Top Model | Most-used model with existing `model-badge` styling |
| Top Tool | Most-called tool across all project sessions |

Implemented inside `efficiency.js` as part of the existing `render()` function — appended after the 6-card grid.

### Per-session color coding

The Cache % column in the session browser (`session-browser.js`) gains inline color styling:
- ≥ 50%: `color: var(--emerald)`
- 20–49%: `color: var(--amber)`
- < 20%: `color: var(--rose)`

No new columns — purely a visual enhancement to the existing value.

---

## 3. Efficiency Metrics by Project

### Project Breakdown table

A new full-width panel below the efficiency grid, rendered by a new `src/public/js/project-breakdown.js` module.

**Table columns:**

| Column | Notes |
|--------|-------|
| Project | Monospace, sortable |
| Sessions | Count, sortable |
| Total Cost | Aggregated, sortable |
| Avg Session Cost | `totalCost / sessions`, sortable |
| Cache Hit % | Color-coded bar |
| Top Model | Model badge |
| Top Tool | Tool name pill |
| Trend | Mini 7-day cost sparkline (canvas) |

- Sortable by any column (click header, toggle asc/desc)
- Clicking a project row expands an accordion showing that project's individual sessions — reusing the same `sb-session-row` / `sb-expand-row` CSS pattern from `session-browser.js`
- Expanded sessions show the same Level 2 prompt drill-down as the session browser

### Per-prompt cache hit %

In `session-browser.js`, the Level 2 prompt table gains a **Cache Hit %** column showing per-prompt cache efficiency:

`Math.round(q.cacheReadTokens / (q.inputTokens + q.cacheCreationTokens + q.cacheReadTokens + q.outputTokens) * 100)`

Added as the last column in the prompt table. Color-coded with the same green/amber/red thresholds.

### New placeholder in index.html

A `<div id="project-breakdown">` placeholder added after `#efficiency-panel`.

### Module interface

```js
// project-breakdown.js
export function render(container, filteredSessions)
```

---

## 4. Footer & Dead Code Removal

### Removed from `index.html`

- Lines containing the upstream attribution footer (Aniket's email, LinkedIn, "Made with Claude Code" text)
- The `.footer` div content (CSS class can remain)
- `#shareOverlay` modal HTML block
- `onclick="generateShareCard()"` attribute on the header button (replaced by Export CSV)
- Any `onclick="closeShareCard()"` or `onclick="downloadShareCard()"` attributes

### No JS changes needed

The share functions were in the original inline script which was already removed in v1. These are just dead HTML references to clean up.

---

## File Changes Summary

| Action | File | What changes |
|--------|------|-------------|
| Create | `src/public/js/export.js` | CSV export module |
| Create | `src/public/js/project-breakdown.js` | Project breakdown table with accordion |
| Modify | `src/public/index.html` | Remove footer, remove share overlay, replace Share button with Export CSV, add `#project-breakdown` placeholder |
| Modify | `src/public/js/efficiency.js` | Add per-project cache hit rate card |
| Modify | `src/public/js/session-browser.js` | Color-code Cache % column; add Cache Hit % column to Level 2 prompt table |
| Modify | `src/public/js/app.js` | Wire Export CSV button; call `project-breakdown` render |

---

## Out of Scope

- PNG/image share card (removed, not rebuilt)
- JSON export format
- Server-side CSV generation
- Any changes to `parser.js` or `server.js`

---

## Success Criteria

- Clicking "Export CSV" downloads a `.csv` file containing only filtered sessions/prompts
- Per-project cache hit % bar is visible in the efficiency panel
- Cache % column in session browser is color-coded
- Project Breakdown table is sortable and expands to show sessions + prompts
- Level 2 prompt rows show per-prompt Cache Hit %
- Footer attribution is gone
- No dead `onclick` references remain in the HTML
