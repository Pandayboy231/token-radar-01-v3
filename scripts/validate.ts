// Independent Contract, Replay, and Adversarial Mutation Validator for Token Radar.
// Completely separate from dashboard/radar.js: reads serialized outputs afresh and
// verifies all 7 public gate checks (labeled as local mirror, not sealed production scorer).

import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { cpSync, existsSync, lstatSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join, relative } from 'node:path';
import { buildDossier } from '../vendor/makefun-board.ts';

const require = createRequire(import.meta.url);

const REPO = 'e:\\make.fun\\token-radar-01-fresh-20261201';
const SNAP_PATH =
  'C:\\Users\\sanim\\.gemini\\antigravity\\brain\\77e06804-d47b-48e0-8544-5cf4b56b5480\\scratch\\live-official\\kit\\token-radar-01-kit\\input\\snapshot.json';

const PLAIN_NAME = /^[A-Za-z0-9_][A-Za-z0-9._-]{0,127}$/;
const REMOTE_URL_ATTR = /\b(?:href|src|action|poster|data)\s*=\s*["']\s*https?:\/\//i;
const REMOTE_CSS_URL = /url\(\s*["']?\s*https?:\/\//i;
const REMOTE_JS_IMPORT = /(?:import|export)\s+[^;\n]*?from\s*["']https?:\/\/|(?:import|require)\(\s*["']https?:\/\//i;

interface GateResult {
  check: string;
  pass: boolean;
  detail: string;
}

function sha256(buf: Buffer | Uint8Array): string {
  return createHash('sha256').update(buf).digest('hex');
}

function walkFiles(root: string, base: string = root): string[] {
  const out: string[] = [];
  for (const e of readdirSync(root, { withFileTypes: true }).sort((a, b) => (a.name < b.name ? -1 : 1))) {
    const full = join(root, e.name);
    if (e.isDirectory()) out.push(...walkFiles(full, base));
    else if (e.isFile()) out.push(relative(base, full).replace(/\\/g, '/'));
  }
  return out;
}

function pngDimensions(buf: Buffer): { width: number; height: number } | null {
  if (buf.length < 24 || buf[0] !== 0x89 || buf[1] !== 0x50 || buf[2] !== 0x4e || buf[3] !== 0x47) return null;
  return { width: buf.readUInt32BE(16), height: buf.readUInt32BE(20) };
}

function validateOutputDir(outDir: string, snapshotPath: string): GateResult[] {
  const snap = JSON.parse(readFileSync(snapshotPath, 'utf8')) as {
    protocols: Array<{ slug: string }>;
    watchlist: string[];
  };
  const validSlugs = new Set(snap.protocols.map((p) => p.slug));
  const results: GateResult[] = [];

  // 1. dashboard_files
  const dashDir = join(outDir, 'dashboard');
  let dashOk = existsSync(dashDir);
  let dashDetail = '';
  if (dashOk) {
    const files = walkFiles(dashDir);
    let totalBytes = 0, hasHtml = false, hasCss = false, hasJs = false;
    for (const rel of files) {
      const full = join(dashDir, rel);
      const st = lstatSync(full);
      totalBytes += st.size;
      const parts = rel.split('/');
      if (parts.some((p) => p.startsWith('.')) || !PLAIN_NAME.test(parts[parts.length - 1]!)) {
        dashOk = false; dashDetail = `bad name ${rel}`; break;
      }
      if (rel === 'index.html') hasHtml = true;
      if (rel.endsWith('.css')) hasCss = true;
      if (rel.endsWith('.js')) hasJs = true;
      const txt = readFileSync(full, 'utf8');
      if (rel.endsWith('.html') && REMOTE_URL_ATTR.test(txt)) { dashOk = false; dashDetail = `remote HTML attr in ${rel}`; break; }
      if (rel.endsWith('.css') && REMOTE_CSS_URL.test(txt)) { dashOk = false; dashDetail = `remote CSS url in ${rel}`; break; }
      if (rel.endsWith('.js') && REMOTE_JS_IMPORT.test(txt)) { dashOk = false; dashDetail = `remote JS import in ${rel}`; break; }
    }
    if (dashOk && (!hasHtml || !hasCss || !hasJs || files.length > 400 || totalBytes > 4_194_304)) {
      dashOk = false; dashDetail = `missing html/css/js or over cap (${files.length} files, ${totalBytes} bytes)`;
    }
    if (dashOk) dashDetail = `${files.length} files, ${totalBytes} bytes, 0 remote URLs`;
  } else {
    dashDetail = 'dashboard/ missing';
  }
  results.push({ check: 'dashboard_files', pass: dashOk, detail: dashDetail });

  // 2. board_file + 3. sorted_by_value + 4. coverage + 5. farm_steps
  const boardRaw = readFileSync(join(outDir, 'board.json'));
  const boardParsed = JSON.parse(boardRaw.toString('utf8')) as { rows?: Array<Record<string, unknown>> } | Array<Record<string, unknown>>;
  const rows = Array.isArray(boardParsed) ? boardParsed : (boardParsed.rows ?? []);
  const seen = new Set<string>();
  let boardOk = boardRaw.length <= 8 * 1024 * 1024 && rows.length >= 100 && rows.length <= 4000;
  let boardErr = '';
  let sortOk = true, sortErr = '';
  let stepsOk = true, stepsErr = '';

  const byRank = rows.slice().sort((a, b) => Number(a.rank) - Number(b.rank));
  for (let i = 0; i < byRank.length; i++) {
    const r = byRank[i]!;
    const slug = String(r.slug ?? '');
    if (!validSlugs.has(slug)) { boardOk = false; boardErr = `invented slug ${slug}`; break; }
    if (seen.has(slug)) { boardOk = false; boardErr = `duplicate slug ${slug}`; break; }
    seen.add(slug);
    if (typeof r.name !== 'string' || r.name.trim().length === 0) { boardOk = false; boardErr = `empty name ${slug}`; break; }
    const val = Number(r.implied_value_usd);
    if (!Number.isSafeInteger(val) || val <= 0 || val > 100_000_000_000_000) { boardOk = false; boardErr = `bad value ${val} on ${slug}`; break; }
    if (Number(r.rank) !== i + 1) { sortOk = false; sortErr = `rank ${r.rank} expected ${i + 1}`; }
    if (i > 0 && val > Number(byRank[i - 1]!.implied_value_usd)) { sortOk = false; sortErr = `value rises at rank ${i + 1}`; }
    const steps = r.farm_steps;
    if (!Array.isArray(steps) || steps.length < 3 || steps.length > 12) { stepsOk = false; stepsErr = `${slug} has ${Array.isArray(steps) ? steps.length : 0} steps`; }
    else {
      for (const s of steps) {
        const len = typeof s === 'string' ? s.trim().length : 0;
        if (len < 20 || len > 600) { stepsOk = false; stepsErr = `${slug} step len ${len}`; }
      }
    }
  }
  if (byRank.length >= 2 && byRank[0]!.implied_value_usd === byRank[byRank.length - 1]!.implied_value_usd) {
    boardOk = false; sortOk = false; sortErr = 'all values identical';
  }
  const missingWl = snap.watchlist.filter((s) => !seen.has(s));
  results.push({ check: 'board_file', pass: boardOk, detail: boardOk ? `${rows.length} rows, ${boardRaw.length} bytes` : boardErr });
  results.push({ check: 'sorted_by_value', pass: sortOk, detail: sortOk ? `ranks 1..${rows.length} monotone non-increasing` : sortErr });
  results.push({ check: 'coverage', pass: missingWl.length === 0, detail: missingWl.length === 0 ? `${snap.watchlist.length}/${snap.watchlist.length} watchlist covered` : `missing ${missingWl.join(',')}` });
  results.push({ check: 'farm_steps', pass: stepsOk, detail: stepsOk ? 'all rows have 3-12 steps of 20-600 chars' : stepsErr });

  // 6. screenshots
  const shotsDir = join(outDir, 'screenshots');
  const shotFiles = existsSync(shotsDir) ? readdirSync(shotsDir).filter((n) => !n.startsWith('.')).sort() : [];
  let shotsOk = shotFiles.length >= 3 && shotFiles.length <= 4;
  const shotDims: string[] = [];
  for (const name of shotFiles) {
    const b = readFileSync(join(shotsDir, name));
    const dim = pngDimensions(b);
    if (!PLAIN_NAME.test(name) || b.length > 524_288 || !dim) { shotsOk = false; shotDims.push(`${name}:INVALID`); continue; }
    const longSide = Math.max(dim.width, dim.height), shortSide = Math.min(dim.width, dim.height);
    if (longSide > 1440 || shortSide < 800) shotsOk = false;
    shotDims.push(`${name}:${dim.width}x${dim.height}(${b.length}B)`);
  }
  results.push({ check: 'screenshots', pass: shotsOk, detail: shotDims.join(', ') });

  // 7. dossier_matches
  const dosActual = readFileSync(join(outDir, 'dossier.json'));
  const dosExpected = buildDossier(outDir, { text_max_bytes: 65_536, screenshots: { max: 4, max_bytes: 524_288 }, dashboard: { max_files: 400, max_bytes: 4_194_304 } });
  const dosObj = JSON.parse(dosActual.toString('utf8')) as { text: string; images: unknown[] };
  const exactMatch = Buffer.compare(dosActual, Buffer.from(dosExpected)) === 0;
  const underCap = dosActual.length <= 1_572_864;
  const uncut = !dosObj.text.includes('[Cut at ');
  results.push({
    check: 'dossier_matches',
    pass: exactMatch && underCap && uncut,
    detail: `bytes=${dosActual.length} (<=1.5MiB), exactVendorMatch=${exactMatch}, textBytes=${Buffer.byteLength(dosObj.text, 'utf8')}/65536, truncated=${!uncut}`,
  });

  return results;
}

// 1. Two clean runs (output-a and output-b)
const outA = join(REPO, 'output-a');
const outB = join(REPO, 'output-b');
rmSync(outA, { recursive: true, force: true });
rmSync(outB, { recursive: true, force: true });

execFileSync('node', [join(REPO, 'main.ts'), '--input', SNAP_PATH, '--output', outA], { stdio: 'inherit' });
execFileSync('node', [join(REPO, 'main.ts'), '--input', SNAP_PATH, '--output', outB], { stdio: 'inherit' });

const filesA = walkFiles(outA);
const filesB = walkFiles(outB);
const replayMismatches: string[] = [];
const manifestA: Record<string, { bytes: number; sha256: string }> = {};
if (JSON.stringify(filesA) !== JSON.stringify(filesB)) replayMismatches.push('file list differs');
for (const rel of filesA) {
  const ba = readFileSync(join(outA, rel));
  const bb = readFileSync(join(outB, rel));
  const ha = sha256(ba), hb = sha256(bb);
  manifestA[rel] = { bytes: ba.length, sha256: ha };
  if (ha !== hb) replayMismatches.push(`hash mismatch on ${rel}`);
}

const gateResults = validateOutputDir(outA, SNAP_PATH);

// 2. Targeted adversarial mutation tests on disposable copies
const mutDir = join(REPO, 'work', 'mut-tests');
rmSync(mutDir, { recursive: true, force: true });
const mutations: Array<{ name: string; caught: boolean; detail: string }> = [];

function runMutation(name: string, expectedFailCheck: string, mutate: (dir: string) => void) {
  const d = join(mutDir, name);
  cpSync(outA, d, { recursive: true });
  mutate(d);
  const res = validateOutputDir(d, SNAP_PATH);
  const target = res.find((r) => r.check === expectedFailCheck);
  mutations.push({ name, caught: Boolean(target && !target.pass), detail: target ? target.detail : 'missing' });
}

runMutation('missing_watchlist_row', 'coverage', (d) => {
  const b = JSON.parse(readFileSync(join(d, 'board.json'), 'utf8'));
  b.rows = b.rows.filter((r: { slug: string }) => r.slug !== 'steakhouse-financial').map((r: Record<string, unknown>, i: number) => ({ ...r, rank: i + 1 }));
  writeFileSync(join(d, 'board.json'), JSON.stringify(b));
});
runMutation('invented_slug', 'board_file', (d) => {
  const b = JSON.parse(readFileSync(join(d, 'board.json'), 'utf8'));
  b.rows[50].slug = 'totally-invented-slug-xyz';
  writeFileSync(join(d, 'board.json'), JSON.stringify(b));
});
runMutation('duplicate_rank', 'sorted_by_value', (d) => {
  const b = JSON.parse(readFileSync(join(d, 'board.json'), 'utf8'));
  b.rows[2].rank = 2;
  writeFileSync(join(d, 'board.json'), JSON.stringify(b));
});
runMutation('equal_values', 'sorted_by_value', (d) => {
  const b = JSON.parse(readFileSync(join(d, 'board.json'), 'utf8'));
  b.rows.forEach((r: Record<string, unknown>) => { r.implied_value_usd = 10_000_000; });
  writeFileSync(join(d, 'board.json'), JSON.stringify(b));
});
runMutation('bad_step_length', 'farm_steps', (d) => {
  const b = JSON.parse(readFileSync(join(d, 'board.json'), 'utf8'));
  b.rows[0].farm_steps[0] = 'too short';
  writeFileSync(join(d, 'board.json'), JSON.stringify(b));
});
runMutation('remote_html_attr', 'dashboard_files', (d) => {
  const h = readFileSync(join(d, 'dashboard', 'index.html'), 'utf8');
  writeFileSync(join(d, 'dashboard', 'index.html'), h.replace('</body>', '<a href="https://example.com">x</a></body>'));
});

// 3. Snapshot sensitivity check: doubling TVL of a ranked row must change its implied_value_usd (proves non-hardcoded valuation)
const sensSnapPath = join(mutDir, 'mut-snapshot.json');
const sensSnap = JSON.parse(readFileSync(SNAP_PATH, 'utf8'));
const sym = sensSnap.protocols.find((p: { slug: string }) => p.slug === 'symbiotic');
sym.tvl_usd = sym.tvl_usd * 2;
writeFileSync(sensSnapPath, JSON.stringify(sensSnap));
const sensOut = join(mutDir, 'sens-out');
execFileSync('node', [join(REPO, 'main.ts'), '--input', sensSnapPath, '--output', sensOut, '--preview'], { stdio: 'ignore' });
const origSym = JSON.parse(readFileSync(join(outA, 'board.json'), 'utf8')).rows.find((r: { slug: string }) => r.slug === 'symbiotic').implied_value_usd;
const newSym = JSON.parse(readFileSync(join(sensOut, 'board.json'), 'utf8')).rows.find((r: { slug: string }) => r.slug === 'symbiotic').implied_value_usd;
mutations.push({ name: 'feature_sensitivity_non_hardcoded', caught: newSym > origSym, detail: `symbiotic TVL 2x: ${origSym} -> ${newSym}` });

// 4. JS Family-Disjoint Calibration Target-Mutation Leakage Check & Python Parity Check
const RadarEngine = require(join(REPO, 'dashboard', 'radar.js')) as {
  assignFolds: (peers: Array<Record<string, unknown>>, k: number, salt?: string) => Record<string, number>;
  disjointM1Calibration: (peers: Array<Record<string, unknown>>, foldMap: Record<string, number>) => {
    hit50: number; hit80: number; cov50: number; cov80: number;
    folds: Array<{ fold: number; coef: Record<string, number>; q: number[]; hit50: number; hit80: number }>;
  };
};
const clsRows = JSON.parse(readFileSync(join(REPO, 'data', 'classification.json'), 'utf8')) as Array<Record<string, unknown>>;
const jsPeers = clsRows.filter((r) => r.primary_state === 'peer_priced').sort((a, b) => (String(a.slug) < String(b.slug) ? -1 : 1));
const jsFoldMap = RadarEngine.assignFolds(jsPeers, 5, 'fold-v1');
const baseCal = RadarEngine.disjointM1Calibration(jsPeers, jsFoldMap);
const pyMv = JSON.parse(readFileSync(join(REPO, 'data', 'model-validation.json'), 'utf8')) as {
  family_disjoint_interval_calibration_M1: { p25_p75_hits: number; p10_p90_hits: number };
};
let leakFreeAll = true;
for (let f = 0; f < 5; f++) {
  const mutPeers = jsPeers.map((r) => (jsFoldMap[String(r.slug)] === f ? { ...r, mcap_usd: Number(r.mcap_usd) * 10 } : r));
  const mutCal = RadarEngine.disjointM1Calibration(mutPeers, jsFoldMap);
  const bf = baseCal.folds[f]!;
  const mf = mutCal.folds[f]!;
  const coefSame = JSON.stringify(bf.coef) === JSON.stringify(mf.coef);
  const qSame = JSON.stringify(bf.q) === JSON.stringify(mf.q);
  const hitChanged = bf.hit50 !== mf.hit50 || bf.hit80 !== mf.hit80;
  if (!coefSame || !qSame || !hitChanged) leakFreeAll = false;
}
const pyParity =
  baseCal.hit50 === pyMv.family_disjoint_interval_calibration_M1.p25_p75_hits &&
  baseCal.hit80 === pyMv.family_disjoint_interval_calibration_M1.p10_p90_hits;
mutations.push({
  name: 'js_disjoint_cal_leakage_and_py_parity',
  caught: leakFreeAll && pyParity,
  detail: `5/5 folds leak-free=${leakFreeAll}, JS(${baseCal.hit50}/${baseCal.hit80})==Py(${pyMv.family_disjoint_interval_calibration_M1.p25_p75_hits}/${pyMv.family_disjoint_interval_calibration_M1.p10_p90_hits})=${pyParity}`,
});

// 5. v5 Live Launch-Odds, Bootstrap & Net-of-T-Bill Economics Check
const outABoard = JSON.parse(readFileSync(join(outA, 'board.json'), 'utf8')) as {
  rows: Array<{ slug: string; rank: number; rank_lo: number; rank_hi: number; launch_odds_12m: number; cond_cap_usd: number; implied_value_usd: number; farm_verdict: string; default_net_usd: number; default_net_per_hr: number | null }>;
};
const RadarFull = require(join(REPO, 'dashboard', 'radar.js')) as {
  buildRadar: (s: unknown, c: unknown) => {
    launch_model: { n_train: number; ladder: Array<{ id: string; cv5: { brier: number; logloss: number } }> };
    validation: { leak_pass_folds: number; ladder: Array<{ id: string; cv5: { med_ale: number } }> };
    bootstrap: { B: number; m1: { t_se: number; t_sh: number }; l5: { a_sh: number; t_sh: number; g_sh: number } };
  };
};
const rawSnap = JSON.parse(readFileSync(SNAP_PATH, 'utf8'));
const routesObj = JSON.parse(readFileSync(join(REPO, 'data', 'routes.json'), 'utf8'));
const exclObj: Record<string, unknown> = {}, famObj: Record<string, string> = {}, flagObj: Record<string, unknown> = {};
for (const r of clsRows) {
  if (r.family_id && r.family_id !== r.slug) famObj[String(r.slug)] = String(r.family_id);
  if (r.primary_state === 'excluded_non_token' && (String(r.rule_id).startsWith('EXCL_SNAPSHOT_') || String(r.rule_id).startsWith('EXCL_VERIFIED_'))) {
    exclObj[String(r.slug)] = { rule_id: r.rule_id, family_id: r.family_id, reason: r.reason };
  }
  if (r.status_flag !== 'clean' || r.ambiguity || r.entity_note) flagObj[String(r.slug)] = { flag: r.status_flag, ambiguity: r.ambiguity, note: r.entity_note };
}
const fullRun = RadarFull.buildRadar(rawSnap, { exclusions: exclObj, families: famObj, flags: flagObj, routes: routesObj });
const lBy = Object.fromEntries(fullRun.launch_model.ladder.map((m) => [m.id, m]));
const cBy = Object.fromEntries(fullRun.validation.ladder.map((m) => [m.id, m]));
const farmCnt = outABoard.rows.filter((r) => r.farm_verdict === 'farm').length;
const v5LivePass =
  fullRun.launch_model.n_train === 493 &&
  lBy.L5_age_tvl_g7!.cv5.brier < lBy.L0_const!.cv5.brier &&
  lBy.L5_age_tvl_g7!.cv5.brier < lBy.L_noise!.cv5.brier &&
  lBy.L5_age_tvl_g7!.cv5.logloss < lBy.L0_const!.cv5.logloss &&
  cBy.M1!.cv5.med_ale < cBy.M0!.cv5.med_ale &&
  cBy.M1!.cv5.med_ale < cBy.M1_noise!.cv5.med_ale &&
  fullRun.validation.leak_pass_folds === 5 &&
  fullRun.bootstrap.B === 100 &&
  fullRun.bootstrap.m1.t_sh === 100 &&
  fullRun.bootstrap.l5.a_sh === 100 &&
  fullRun.bootstrap.l5.t_sh === 100 &&
  fullRun.bootstrap.l5.g_sh === 100 &&
  farmCnt === 14 &&
  outABoard.rows.every((r) => r.launch_odds_12m > 0 && r.launch_odds_12m < 1 && r.rank_lo >= 1 && r.rank_lo <= r.rank_hi && Math.abs(r.implied_value_usd - Math.round(r.cond_cap_usd * r.launch_odds_12m)) <= 1);
mutations.push({
  name: 'v5_live_m1_l5_bootstrap_and_econ',
  caught: v5LivePass,
  detail: `n=${fullRun.launch_model.n_train}, B=${fullRun.bootstrap.B} (100% sign-hold), FARM=${farmCnt}, L5 Brier=${lBy.L5_age_tvl_g7!.cv5.brier}, M1=${cBy.M1!.cv5.med_ale}`,
});

// Copy output-a to canonical output/
const finalOut = join(REPO, 'output');
rmSync(finalOut, { recursive: true, force: true });
cpSync(outA, finalOut, { recursive: true });

const report = {
  note: 'Local independent mirror of the 7 public gate checks; not the sealed production scorer.',
  replay_identical: replayMismatches.length === 0,
  replay_mismatches: replayMismatches,
  gate_checks: gateResults,
  all_gate_passed: gateResults.every((g) => g.pass),
  adversarial_mutations: mutations,
  all_mutations_caught: mutations.every((m) => m.caught),
  output_manifest: manifestA,
};
mkdirSync(join(REPO, 'audit'), { recursive: true });
writeFileSync(join(REPO, 'audit', 'contract-replay-audit.json'), JSON.stringify(report, null, 2) + '\n');

console.log('\n=== INDEPENDENT VALIDATOR & REPLAY REPORT ===');
console.log('Replay byte-identical (output-a vs output-b):', report.replay_identical);
for (const g of gateResults) console.log(`  [${g.pass ? 'PASS' : 'FAIL'}] ${g.check.padEnd(18)} ${g.detail}`);
console.log('Adversarial mutation checks:');
for (const m of mutations) console.log(`  [${m.caught ? 'CAUGHT' : 'MISSED'}] ${m.name.padEnd(32)} ${m.detail}`);
if (!report.replay_identical || !report.all_gate_passed || !report.all_mutations_caught) process.exit(1);
