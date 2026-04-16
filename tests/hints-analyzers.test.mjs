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
