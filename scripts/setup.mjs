import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import readline from 'node:readline';
import { spawnSync } from 'node:child_process';

const PROJECT_NAME = 'speakup';
const DB_NAME = 'hilodude';
const PLACEHOLDER_ID = 'REPLACE_WITH_YOUR_D1_DATABASE_ID';
const WRANGLER_PATH = path.resolve(process.cwd(), 'wrangler.toml');
const SCHEMA_PATH = path.resolve(process.cwd(), 'schema.sql');

function logStep(num, total, msg) {
  console.log(`\n[${num}/${total}] ${msg}`);
}

function runCmd(cmd, opts = {}) {
  return spawnSync(cmd, {
    stdio: opts.capture ? 'pipe' : 'inherit',
    shell: true,
    encoding: 'utf-8',
    input: opts.input,
  });
}

function askText(question) {
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
  return new Promise((resolve) => {
    rl.question(question, (ans) => {
      rl.close();
      resolve(ans.trim());
    });
  });
}

function askHidden(question) {
  return new Promise((resolve) => {
    const rl = readline.createInterface({
      input: process.stdin,
      output: process.stdout,
      terminal: true,
    });
    const stdoutWrite = rl._writeToOutput.bind(rl);
    let muted = false;
    rl._writeToOutput = (str) => {
      if (muted) {
        if (str.includes('\n') || str.includes('\r')) stdoutWrite('\n');
        else stdoutWrite('*');
      } else {
        stdoutWrite(str);
      }
    };
    rl.question(question, (answer) => {
      muted = false;
      rl.close();
      resolve(answer.trim());
    });
    muted = true;
  });
}

function isLoggedIn() {
  const res = runCmd('npx wrangler whoami', { capture: true });
  if (res.status !== 0) return false;
  const out = `${res.stdout || ''}${res.stderr || ''}`.toLowerCase();
  return !out.includes('not authenticated') && !out.includes('please run `wrangler login`');
}

function findDatabaseId() {
  const res = runCmd('npx wrangler d1 list --json', { capture: true });
  if (res.status !== 0) return null;
  try {
    const list = JSON.parse(res.stdout || '[]');
    const hit = list.find((db) => db.name === DB_NAME);
    return hit?.uuid || hit?.id || null;
  } catch {
    return null;
  }
}

function updateWranglerDatabaseId(dbId) {
  const cur = fs.readFileSync(WRANGLER_PATH, 'utf-8');
  if (cur.includes(PLACEHOLDER_ID)) {
    fs.writeFileSync(WRANGLER_PATH, cur.replace(PLACEHOLDER_ID, dbId), 'utf-8');
    return true;
  }
  const updated = cur.replace(/database_id\s*=\s*"[^"]*"/, `database_id = "${dbId}"`);
  if (updated !== cur) {
    fs.writeFileSync(WRANGLER_PATH, updated, 'utf-8');
    return true;
  }
  return false;
}

function getPagesProjectUrl() {
  const res = runCmd(`npx wrangler pages project list`, { capture: true });
  const text = `${res.stdout || ''}`;
  const match = text.match(new RegExp(`https://${PROJECT_NAME}[a-z0-9.-]*\\.pages\\.dev`, 'i'));
  return match ? match[0] : `https://${PROJECT_NAME}.pages.dev`;
}

function pagesProjectExists() {
  const res = runCmd('npx wrangler pages project list', { capture: true });
  if (res.status !== 0) return false;
  const out = (res.stdout || '').toLowerCase();
  return new RegExp(`\\b${PROJECT_NAME}\\b`).test(out);
}

async function putSecret(name, value) {
  if (!value) return false;
  const res = runCmd(`npx wrangler pages secret put ${name} --project-name=${PROJECT_NAME}`, {
    capture: true,
    input: `${value}\n`,
  });
  return res.status === 0;
}

async function main() {
  console.log('======================================================');
  console.log('  SpeakUp Interview Academy - Cloudflare Pages Setup  ');
  console.log('======================================================');

  // 1. Wrangler login
  logStep(1, 9, 'Checking Cloudflare login...');
  if (isLoggedIn()) {
    console.log('  Already logged in to Cloudflare.');
  } else {
    console.log('  Opening browser for Cloudflare login...');
    const r = runCmd('npx wrangler login');
    if (r.status !== 0) {
      console.error('  Login failed. Run "npx wrangler login" manually, then rerun "npm run setup".');
      process.exit(1);
    }
  }

  // 2. Create or reuse D1 database and update wrangler.toml
  logStep(2, 9, `Checking D1 database "${DB_NAME}"...`);
  let dbId = findDatabaseId();
  if (dbId) {
    console.log(`  Database "${DB_NAME}" already exists (id: ${dbId}).`);
  } else {
    console.log(`  Creating D1 database "${DB_NAME}"...`);
    const created = runCmd(`npx wrangler d1 create ${DB_NAME}`, { capture: true });
    if (created.status !== 0) {
      console.error(`  Could not create D1 database "${DB_NAME}". Output:\n${created.stderr || created.stdout}`);
      console.error('  Fix: Ensure D1 is enabled on your Cloudflare account, then rerun npm run setup.');
      process.exit(1);
    }
    const idMatch = `${created.stdout || ''}`.match(/database_id\s*=\s*"([^"]+)"/) || `${created.stdout || ''}`.match(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i);
    dbId = idMatch ? (idMatch[1] || idMatch[0]) : findDatabaseId();
  }
  if (!dbId) {
    console.error(`  Could not read database_id for "${DB_NAME}". Check "npx wrangler d1 list".`);
    process.exit(1);
  }
  if (updateWranglerDatabaseId(dbId)) {
    console.log(`  Updated wrangler.toml with database_id = "${dbId}".`);
  } else {
    console.log('  wrangler.toml already contains this database_id.');
  }

  // 3. Apply schema.sql remotely
  logStep(3, 9, 'Applying schema.sql to remote D1 database...');
  if (!fs.existsSync(SCHEMA_PATH)) {
    console.error('  schema.sql is missing from the project root.');
    process.exit(1);
  }
  const dbInit = runCmd(`npx wrangler d1 execute ${DB_NAME} --remote --file=./schema.sql --yes`);
  if (dbInit.status !== 0) {
    console.warn('  Warning: Remote schema command failed. Note that the app will auto-create tables on first request.');
  }

  // 4. Verify tables
  logStep(4, 9, 'Verifying database tables...');
  const check = runCmd(
    `npx wrangler d1 execute ${DB_NAME} --remote --command "SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' ORDER BY name;" --json`,
    { capture: true }
  );
  if (check.status === 0) {
    try {
      const parsed = JSON.parse(check.stdout || '[]');
      const rows = parsed?.[0]?.results || [];
      console.log(`  Found ${rows.length} tables:`, rows.map((r) => r.name).join(', '));
    } catch {
      console.log('  Tables check completed.');
    }
  } else {
    console.warn('  Could not verify tables via CLI (ensureSchema will still run automatically).');
  }

  // 5. Build
  logStep(5, 9, 'Building frontend with npm run build...');
  const build = runCmd('npm run build');
  if (build.status !== 0) {
    console.error('  Build failed. Run "npm run typecheck" to inspect errors and rerun "npm run setup".');
    process.exit(1);
  }

  // 6. Create Pages project if missing and deploy
  logStep(6, 9, `Deploying to Cloudflare Pages project "${PROJECT_NAME}"...`);
  if (!pagesProjectExists()) {
    console.log(`  Creating Pages project "${PROJECT_NAME}"...`);
    const createProj = runCmd(`npx wrangler pages project create ${PROJECT_NAME} --production-branch=main`);
    if (createProj.status !== 0) {
      console.warn('  Project may already exist or could not be auto-created. Continuing to deploy...');
    }
  } else {
    console.log(`  Pages project "${PROJECT_NAME}" already exists.`);
  }
  const deploy1 = runCmd(`npx wrangler pages deploy dist --project-name=${PROJECT_NAME}`);
  if (deploy1.status !== 0) {
    console.error('  Deploy failed. Verify wrangler.toml has pages_build_output_dir = "./dist" and no "main"/"[assets]".');
    process.exit(1);
  }

  // 7. Prompt for secrets
  logStep(7, 9, 'Configuring encrypted secrets (input is hidden)...');
  console.log('  Leave a field blank to skip if it is already set on Cloudflare.');

  const geminiKey = await askHidden('  GEMINI_API_KEY (from https://aistudio.google.com/apikey): ');
  if (geminiKey) {
    const ok = await putSecret('GEMINI_API_KEY', geminiKey);
    console.log(ok ? '    Saved GEMINI_API_KEY.' : '    Failed to save GEMINI_API_KEY.');
  } else {
    console.log('    Skipped GEMINI_API_KEY.');
  }

  const genChoice = (await askText('  Auto-generate a strong 48-char AUTH_SECRET? [Y/n]: ')).toLowerCase();
  let authSecret = '';
  if (!genChoice || genChoice === 'y' || genChoice === 'yes') {
    authSecret = crypto.randomBytes(24).toString('hex');
  } else {
    authSecret = await askHidden('  Enter custom AUTH_SECRET (blank to skip): ');
  }
  if (authSecret) {
    const ok = await putSecret('AUTH_SECRET', authSecret);
    console.log(ok ? '    Saved AUTH_SECRET.' : '    Failed to save AUTH_SECRET.');
  } else {
    console.log('    Skipped AUTH_SECRET.');
  }

  const adminPass = await askHidden('  ADMIN_PASSCODE (teacher dashboard password, blank to skip): ');
  if (adminPass) {
    const ok = await putSecret('ADMIN_PASSCODE', adminPass);
    console.log(ok ? '    Saved ADMIN_PASSCODE.' : '    Failed to save ADMIN_PASSCODE.');
  } else {
    console.log('    Skipped ADMIN_PASSCODE.');
  }

  // 8. Redeploy so secrets take effect & check /api/health
  logStep(8, 9, 'Redeploying so secrets take effect...');
  const deploy2 = runCmd(`npx wrangler pages deploy dist --project-name=${PROJECT_NAME}`);
  if (deploy2.status !== 0) {
    console.error('  Redeploy failed. Click "Retry deployment" in Cloudflare Pages Dashboard.');
    process.exit(1);
  }

  const liveUrl = getPagesProjectUrl();
  console.log(`\n  Checking ${liveUrl}/api/health ...`);
  let health = null;
  try {
    const res = await fetch(`${liveUrl}/api/health`);
    health = await res.json();
  } catch (err) {
    console.warn(`  Could not reach ${liveUrl}/api/health yet (${err?.message || err}). Wait 15 seconds and refresh in browser.`);
  }

  if (health) {
    const rows = [
      ['Site reachable', true],
      ['DB bound', Boolean(health.dbBound)],
      ['DB reachable', Boolean(health.dbReachable)],
      ['Tables present', Array.isArray(health.tables) && health.tables.length >= 13],
      ['GEMINI_API_KEY present', Boolean(health.secrets?.GEMINI_API_KEY)],
      ['AUTH_SECRET present', Boolean(health.secrets?.AUTH_SECRET)],
      ['ADMIN_PASSCODE present', Boolean(health.secrets?.ADMIN_PASSCODE)],
    ];
    console.log('\n  --- Health Check Summary ---');
    for (const [label, pass] of rows) {
      console.log(`  [${pass ? 'PASS' : 'FAIL'}] ${label}`);
    }
  }

  // 9. Done!
  logStep(9, 9, 'Setup complete!');
  console.log(`\n  Live URL: ${liveUrl}`);
  console.log('  Open it in Chrome.\n');
}

main().catch((err) => {
  console.error('\nSetup stopped with an error:', err?.message || err);
  console.error('Fix the issue above and rerun: npm run setup');
  process.exit(1);
});
