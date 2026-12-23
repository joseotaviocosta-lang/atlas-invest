const { execFileSync } = require('child_process');
const fs = require('fs');
const out = execFileSync('git', ['status', '--porcelain'], { encoding: 'utf8' });
const lines = out.split(/\r?\n/).filter(Boolean);
const entries = lines.map((l) => ({ code: l.slice(0, 2), path: l.slice(3).trim().replace(/^"|"$/g, '') }));
const classify = (p) => {
  if (p.startsWith('hv-logs/')) return 'EXCLUDE_EVIDENCE_LOGS';
  if (p.startsWith('release/')) return 'EXCLUDE_ARTIFACTS_LOCAL';
  if (p === '.env' || p.endsWith('.dump')) return 'EXCLUDE_SECRETS_BACKUPS';
  if (p.startsWith('scripts/hv')) return 'EXCLUDE_THROWaway_DRIVERS';
  if (/^(apps|packages)\//.test(p) && !p.includes('/target/') && !p.includes('node_modules')) return 'INCLUDE_CODE';
  if (p.startsWith('tests/')) return 'INCLUDE_TESTS';
  if (/^APP_26.*\.md$/.test(p) || p === 'APP_26L_RELEASE_MANIFEST.json') return 'INCLUDE_DOCS_RELEASE';
  if (p.startsWith('scripts/')) return 'INCLUDE_SCRIPTS';
  if (/^(package\.json|pnpm-lock\.yaml|pnpm-workspace\.yaml|tsconfig.*\.json)$/.test(p)) return 'INCLUDE_CONFIG';
  return 'UNKNOWN_REQUIRES_REVIEW';
};
const groups = {};
for (const e of entries) {
  const key = classify(e.path) + ' :: ' + e.path.split('/')[0];
  groups[key] = (groups[key] || 0) + 1;
}
console.log(JSON.stringify(groups, null, 1));
const unknown = entries.filter((e) => classify(e.path) === 'UNKNOWN_REQUIRES_REVIEW');
console.log('UNKNOWN_ENTRIES', unknown.length);
for (const u of unknown.slice(0, 60)) console.log(' ', u.code, u.path);
fs.writeFileSync('C:/Users/joseo/AppData/Local/Temp/opencode/hv26l-r1-inventory.json', JSON.stringify({ total: entries.length, groups, unknown: unknown.map((u) => u.path) }, null, 2));
