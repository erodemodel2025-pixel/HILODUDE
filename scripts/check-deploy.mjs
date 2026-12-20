import fs from 'node:fs';
import path from 'node:path';

const root = process.cwd();
const errors = [];
const warnings = [];

const BAD_TYPO = 'n' + 'mp';
const BAD_TYPO_RE = new RegExp(`\\b${BAD_TYPO}\\b`, 'i');

function read(rel) {
  const p = path.join(root, rel);
  return fs.existsSync(p) ? fs.readFileSync(p, 'utf-8') : null;
}

// 1. Check wrangler.toml (Pages format only)
const wrangler = read('wrangler.toml');
if (!wrangler) {
  errors.push('Missing wrangler.toml at project root.');
} else {
  const activeLines = wrangler
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l && !l.startsWith('#'));

  if (activeLines.some((l) => /^main\s*=/.test(l))) {
    errors.push('wrangler.toml contains "main =". Remove it — this is a Cloudflare Pages project, not Workers.');
  }
  if (activeLines.some((l) => /^\[assets\]/.test(l))) {
    errors.push('wrangler.toml contains "[assets]". Remove it — Cloudflare Pages uses pages_build_output_dir.');
  }
  if (activeLines.some((l) => /^\[site\]/.test(l))) {
    errors.push('wrangler.toml contains "[site]". Remove it — Cloudflare Pages uses pages_build_output_dir.');
  }
  if (!activeLines.some((l) => /^pages_build_output_dir\s*=/.test(l))) {
    errors.push('wrangler.toml is missing pages_build_output_dir = "./dist".');
  }
  if (wrangler.includes('REPLACE_WITH_YOUR_D1_DATABASE_ID')) {
    warnings.push('wrangler.toml still has placeholder database_id ("REPLACE_WITH_YOUR_D1_DATABASE_ID"). Run "npm run setup" or paste your D1 database ID.');
  }
}

// 2. Check package.json and package-lock.json
const pkgText = read('package.json');
if (!pkgText) {
  errors.push('Missing package.json.');
} else {
  const pkg = JSON.parse(pkgText);
  if (!pkg.scripts || !pkg.scripts.build) {
    errors.push('package.json is missing a "build" script.');
  }
}
if (!fs.existsSync(path.join(root, 'package-lock.json'))) {
  errors.push('Missing package-lock.json (needed so Cloudflare installs with npm instead of Bun). Run "npm install --package-lock-only".');
}

// 3. Check Pages Function entry and required public config files
const fnPath = path.join(root, 'functions', 'api', '[[path]].ts');
if (!fs.existsSync(fnPath)) {
  errors.push('Missing /functions/api/[[path]].ts.');
}
if (!fs.existsSync(path.join(root, 'public', '_headers'))) {
  errors.push('Missing public/_headers.');
}
if (!fs.existsSync(path.join(root, 'public', '_redirects'))) {
  errors.push('Missing public/_redirects.');
}

// 4. Scan /functions and shared server/apiHandler.ts + server/dbTypes.ts + server/crypto.ts for Node-only imports
function walkFiles(dir) {
  const out = [];
  if (!fs.existsSync(dir)) return out;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.name === 'node_modules' || entry.name === 'dist' || entry.name === '.git' || entry.name === 'data') continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...walkFiles(full));
    else out.push(full);
  }
  return out;
}

const fnFiles = walkFiles(path.join(root, 'functions'));
for (const file of fnFiles) {
  const content = fs.readFileSync(file, 'utf-8');
  if (/from\s+['"]node:/.test(content) || /require\s*\(\s*['"]node:/.test(content)) {
    errors.push(`Cloudflare Function file imports a node: module: ${path.relative(root, file)}`);
  }
}

// 5. Check shared backend modules imported by BOTH Pages Functions & Vercel
for (const shared of ['server/crypto.ts', 'server/dbTypes.ts', 'server/apiHandler.ts']) {
  const txt = read(shared);
  if (txt && (/from\s+['"]node:/.test(txt) || /require\s*\(\s*['"]node:/.test(txt))) {
    errors.push(`${shared} (shared by Cloudflare & Vercel) must not import any node: module.`);
  }
}

// 5b. Check Vercel deployment files
if (!fs.existsSync(path.join(root, 'vercel.json'))) {
  warnings.push('Missing vercel.json (needed for Vercel deployment at hilodude.vercel.app).');
}
const vercelApi = read('api/[...path].ts');
if (!vercelApi) {
  warnings.push('Missing api/[...path].ts for Vercel serverless backend.');
} else if (/cloudflare|d1_databases|env\.DB/.test(vercelApi) && !/TURSO_DATABASE_URL/.test(vercelApi)) {
  errors.push('api/[...path].ts must not import Cloudflare-only code.');
}

// 6. Check schema.sql has zero SQL comments / PRAGMA / transactions
const schema = read('schema.sql');
if (!schema) {
  errors.push('Missing schema.sql.');
} else {
  if (/--/.test(schema) || /\/\*/.test(schema)) {
    errors.push('schema.sql contains SQL comments (-- or /* */). Remove them for D1 console compatibility.');
  }
  if (/\b(BEGIN|COMMIT|PRAGMA)\b/i.test(schema)) {
    errors.push('schema.sql contains BEGIN, COMMIT, or PRAGMA. Remove them for D1 console compatibility.');
  }
}

// 7. Scan config/scripts/source files for the common npm typo
const scanDirs = [
  path.join(root, 'src'),
  path.join(root, 'functions'),
  path.join(root, 'scripts'),
];
const scanFiles = [
  path.join(root, 'package.json'),
  path.join(root, 'wrangler.toml'),
  path.join(root, 'setup.ps1'),
  path.join(root, 'setup.sh'),
  path.join(root, 'vite.config.ts'),
  ...scanDirs.flatMap(walkFiles),
].filter((p) => fs.existsSync(p) && path.basename(p) !== 'check-deploy.mjs');

for (const file of scanFiles) {
  const rel = path.relative(root, file);
  const content = fs.readFileSync(file, 'utf-8');
  if (BAD_TYPO_RE.test(content)) {
    errors.push(`Found typo "${BAD_TYPO}" in ${rel}. Change it to "npm".`);
  }
}

// Print report
console.log('\n=== Cloudflare Pages Deploy Preflight ===');
if (warnings.length) {
  console.log('\nWarnings:');
  for (const w of warnings) console.log(`  [WARN] ${w}`);
}
if (errors.length) {
  console.log('\nErrors:');
  for (const e of errors) console.log(`  [FAIL] ${e}`);
  console.log('\nPreflight FAILED. Fix the errors above before deploying.\n');
  process.exit(1);
}

console.log('\nAll deploy checks passed! Ready for Cloudflare Pages.\n');
