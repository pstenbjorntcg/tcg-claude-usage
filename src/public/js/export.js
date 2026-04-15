// export.js — CSV export of filtered sessions/prompts
// Exports: exportCSV(filteredSessions)

function escCsv(val) {
  if (val === null || val === undefined) return '';
  const s = String(val);
  if (s.includes(',') || s.includes('"') || s.includes('\n') || s.includes('\r')) {
    return '"' + s.replace(/"/g, '""') + '"';
  }
  return s;
}

export function exportCSV(filteredSessions) {
  const headers = [
    'Session ID', 'Date', 'Project', 'Model', 'First Prompt',
    'Query #', 'Prompt Text', 'Input Tokens', 'Output Tokens',
    'Cache Write Tokens', 'Cache Read Tokens', 'Total Tokens',
    'Cost ($)', 'Tools Used', 'Session Cache Hit %',
  ];

  const rows = [headers.map(escCsv).join(',')];

  for (const s of filteredSessions) {
    const sessionCacheHitPct = s.totalTokens > 0
      ? Math.round((s.cacheReadTokens / s.totalTokens) * 100)
      : 0;

    const queries = s.queries || [];
    if (queries.length === 0) {
      rows.push([
        s.sessionId, s.date, s.project, s.model,
        s.firstPrompt || '',
        '', '', '', '', '', '', '', '', '',
        sessionCacheHitPct + '%',
      ].map(escCsv).join(','));
      continue;
    }

    queries.forEach((q, i) => {
      const total = q.inputTokens + q.outputTokens + q.cacheCreationTokens + q.cacheReadTokens;
      rows.push([
        s.sessionId,
        s.date,
        s.project,
        s.model,
        s.firstPrompt || '',
        i + 1,
        q.userPrompt || '',
        q.inputTokens,
        q.outputTokens,
        q.cacheCreationTokens,
        q.cacheReadTokens,
        total,
        q.cost.toFixed(6),
        (q.tools || []).join(', '),
        sessionCacheHitPct + '%',
      ].map(escCsv).join(','));
    });
  }

  const csv = rows.join('\r\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  const today = new Date().toISOString().slice(0, 10);
  a.href = url;
  a.download = `tcg-claude-usage-${today}.csv`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
