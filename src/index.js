#!/usr/bin/env node

const { createServer } = require('./server');

const args = process.argv.slice(2);

if (args.includes('--help') || args.includes('-h')) {
  console.log(`
tcg-claude-usage - The Canton Group Claude Code usage dashboard

Usage:
  tcg-claude-usage [options]

Options:
  --port <port>       Port to run dashboard on (default: 3456)
  --no-open           Don't auto-open browser
  --since <date>      Pre-filter to sessions on or after YYYY-MM-DD
  --until <date>      Pre-filter to sessions on or before YYYY-MM-DD
  --project <name>    Pre-select a project filter on launch
  --help, -h          Show this help message

Examples:
  npx github:pstenbjorntcg/tcg-claude-usage
  tcg-claude-usage --since 2026-04-01
  tcg-claude-usage --project my-project --port 8080
`);
  process.exit(0);
}

function getArg(flag) {
  const idx = args.indexOf(flag);
  return idx !== -1 ? args[idx + 1] : null;
}

const port = parseInt(getArg('--port') || '3456', 10);
const noOpen = args.includes('--no-open');
const since = getArg('--since');
const until = getArg('--until');
const project = getArg('--project');

if (isNaN(port)) {
  console.error('Error: --port must be a number');
  process.exit(1);
}

const app = createServer({ since, until, project });

const server = app.listen(port, async () => {
  const url = `http://localhost:${port}`;
  console.log(`\n  tcg-claude-usage dashboard running at ${url}\n`);

  if (!noOpen) {
    try {
      const open = (await import('open')).default;
      await open(url);
    } catch {
      console.log('  Could not auto-open browser. Open the URL manually.');
    }
  }
});

server.on('error', (err) => {
  if (err.code === 'EADDRINUSE') {
    console.error(`Port ${port} is already in use. Try --port <other-port>`);
    process.exit(1);
  }
  throw err;
});

process.on('SIGINT', () => {
  console.log('\n  Shutting down...');
  server.close();
  process.exit(0);
});
