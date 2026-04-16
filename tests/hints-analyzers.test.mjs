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
