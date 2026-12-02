// Token Radar entrypoint (Node 22 erasable TypeScript, standard library only, offline).
// Thin IO adapter over the shared dossier-visible pure-JS engine in dashboard/radar.js.

import { copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier } from './vendor/makefun-board.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const require = createRequire(import.meta.url);
const RadarEngine = require(join(here, 'dashboard', 'radar.js')) as {
  VERSION: string;
  buildRadar: (snapshot: Snapshot, catalogs: Catalogs) => RadarOutput;
  verifyIntegrity: (rows: BoardRow[], snapshot: Snapshot, catalogs: Catalogs, fp: string) => { ok: boolean; actual_fingerprint: string };
};

interface SnapshotProtocol {
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  change_7d: number | null;
  mcap_usd: number | null;
  listed_at: string | null;
  gecko_id: string | null;
  symbol: string | null;
}

interface Snapshot {
  as_of: string;
  source: string;
  floor_usd: number;
  protocols: SnapshotProtocol[];
  watchlist: string[];
}

interface Catalogs {
  exclusions: Record<string, { rule_id: string; family_id: string; reason: string }>;
  families: Record<string, string>;
  flags: Record<string, { flag: string; ambiguity: boolean; note: string | null }>;
  routes: Record<string, Record<string, unknown>>;
}

interface BoardRow {
  rank: number;
  slug: string;
  name: string;
  implied_value_usd: number;
  farm_steps: string[];
  [key: string]: unknown;
}

interface RadarOutput {
  as_of: string;
  source: string;
  floor_usd: number;
  total_protocols: number;
  watchlist_count: number;
  census_counts: Record<string, number>;
  locked_model: Record<string, unknown>;
  validation: Record<string, unknown>;
  board_total_implied_usd: number;
  fingerprint: string;
  rows: BoardRow[];
}

const TEXT_MAX_BYTES = 65_536;
const SCREENSHOT_CAPS = { max: 4, max_bytes: 524_288 };
const DASHBOARD_CAPS = { max_files: 400, max_bytes: 4_194_304 };
const IMAGE_NAME = /^[A-Za-z0-9_][A-Za-z0-9._-]{0,127}$/;

function arg(name: string, fallback: string): string {
  const idx = process.argv.indexOf(`--${name}`);
  if (idx >= 0 && idx + 1 < process.argv.length) return process.argv[idx + 1]!;
  const eq = process.argv.find((a) => a.startsWith(`--${name}=`));
  return eq === undefined ? fallback : eq.slice(name.length + 3);
}

function hasFlag(name: string): boolean {
  return process.argv.includes(`--${name}`);
}

function parseSnapshot(text: string): Snapshot {
  const raw = JSON.parse(text) as Record<string, unknown>;
  if (typeof raw.as_of !== 'string' || !Array.isArray(raw.protocols) || !Array.isArray(raw.watchlist)) {
    throw new Error('snapshot.json missing required top-level keys');
  }
  return raw as unknown as Snapshot;
}

function loadCatalogs(): { catalogs: Catalogs; sources: unknown[] } {
  const dataDir = join(here, 'data');
  const cls = JSON.parse(readFileSync(join(dataDir, 'classification.json'), 'utf8')) as Array<{
    slug: string;
    primary_state: string;
    rule_id: string;
    family_id: string;
    status_flag: string;
    ambiguity: boolean;
    entity_note: string | null;
    reason: string;
  }>;
  const routes = JSON.parse(readFileSync(join(dataDir, 'routes.json'), 'utf8')) as Record<string, Record<string, unknown>>;
  const sources = JSON.parse(readFileSync(join(dataDir, 'sources.json'), 'utf8')) as unknown[];

  const exclusions: Catalogs['exclusions'] = {};
  const families: Catalogs['families'] = {};
  const flags: Catalogs['flags'] = {};
  for (const row of cls) {
    if (row.family_id && row.family_id !== row.slug) families[row.slug] = row.family_id;
    if (row.primary_state === 'excluded_non_token' && (row.rule_id.startsWith('EXCL_SNAPSHOT_') || row.rule_id.startsWith('EXCL_VERIFIED_'))) {
      exclusions[row.slug] = { rule_id: row.rule_id, family_id: row.family_id, reason: row.reason };
    }
    if (row.status_flag !== 'clean' || row.ambiguity || row.entity_note) {
      flags[row.slug] = { flag: row.status_flag, ambiguity: row.ambiguity, note: row.entity_note };
    }
  }
  return { catalogs: { exclusions, families, flags, routes }, sources };
}

function validateBoardContract(rows: BoardRow[], snapshot: Snapshot): string | null {
  if (rows.length < 100 || rows.length > 4000) return `row count ${rows.length} outside [100, 4000]`;
  const validSlugs = new Set(snapshot.protocols.map((p) => p.slug));
  const seen = new Set<string>();
  for (let i = 0; i < rows.length; i++) {
    const r = rows[i]!;
    if (!validSlugs.has(r.slug)) return `invented slug ${r.slug}`;
    if (seen.has(r.slug)) return `duplicate slug ${r.slug}`;
    seen.add(r.slug);
    if (!r.name || r.name.trim().length === 0) return `empty name for ${r.slug}`;
    if (r.rank !== i + 1) return `rank mismatch at ${i}: got ${r.rank}`;
    if (!Number.isSafeInteger(r.implied_value_usd) || r.implied_value_usd <= 0 || r.implied_value_usd > 100_000_000_000_000) {
      return `invalid implied_value_usd ${r.implied_value_usd} for ${r.slug}`;
    }
    if (i > 0 && r.implied_value_usd > rows[i - 1]!.implied_value_usd) return `non-monotone value at rank ${r.rank}`;
    if (!Array.isArray(r.farm_steps) || r.farm_steps.length < 3 || r.farm_steps.length > 12) return `bad farm_steps count for ${r.slug}`;
    for (const step of r.farm_steps) {
      const len = step.trim().length;
      if (len < 20 || len > 600) return `bad step length ${len} for ${r.slug}`;
    }
  }
  if (rows[0]!.implied_value_usd === rows[rows.length - 1]!.implied_value_usd) return 'all implied values are identical';
  for (const w of snapshot.watchlist) {
    if (!seen.has(w)) return `missing watchlist slug ${w}`;
  }
  return null;
}

function copyRegularFiles(from: string, to: string): string[] {
  if (!existsSync(from)) return [];
  mkdirSync(to, { recursive: true });
  const names = readdirSync(from).sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));
  const copied: string[] = [];
  for (const name of names) {
    if (name.startsWith('.')) continue;
    const src = join(from, name);
    if (!statSync(src).isFile()) continue;
    copyFileSync(src, join(to, name));
    copied.push(name);
  }
  return copied;
}

const inputArg = arg('input', '/input');
const inputFile = inputArg.endsWith('.json') ? inputArg : join(inputArg, 'snapshot.json');
if (!existsSync(inputFile)) {
  process.stderr.write(`token-radar: missing snapshot at ${inputFile}\n`);
  process.exit(2);
}
const outDir = arg('output', process.env.MAKEFUN_OUTPUT_DIR ?? '/output');
const previewMode = hasFlag('preview');

function compileFarmSteps(row: BoardRow, route?: Record<string, unknown>): string[] {
  const r = (route || {
    site: 'defillama.com/protocol/' + row.slug, product: row.name, route_type: 'research_only',
    network: (Array.isArray(row.chains) && row.chains[0]) || 'Primary', eligibility: 'Verify docs first',
    active_min: 25, access_date: '2026-12-01', entry_action: 'Verify docs & exit.',
    maintenance: 'Monitor docs.', exit_rule: 'Hold $0 until verified.', risks: 'Unverified docs.',
  }) as Record<string, unknown>;
  const acc = r.access_date ? `; ${r.access_date}` : '';
  const cap = Number(r.min_capital_usd || 500);
  const gas = Number(r.gas_usd || 0), br = Number(r.bridge_fee_usd || 0), slip = Number(r.slippage_bps || 0);
  const txC = Math.round((gas + br + cap * (slip / 10000)) * 100) / 100;
  const actM = Number(r.active_min || 25);
  const steps = r.route_type === 'research_only' ? [
    `Verify docs (${r.site}${acc}): ${r.entry_action} [$0 exec; ~${actM}m].`,
    `Eligibility (${r.network}): ${r.eligibility}. Confirm deposit, exit queue, token status. [$0; 10m].`,
    `Monitor unfunded: ${r.maintenance} [$0 exec; 0d].`,
    `Stop / exit: ${r.exit_rule} Risks: ${r.risks}`,
  ] : [
    `Eligibility (${r.evidence_level === 'verified_primary' ? 'Verified' : 'Provisional'}; ${r.site}${acc}): ${r.eligibility}. Fund ${r.network} ~$${cap.toLocaleString('en-US')} ${r.asset}. [Bridge $${br.toFixed(2)}; 10m].`,
    `Execute (${r.product}): ${r.entry_action} [Gas ${r.tx_count}tx $${gas.toFixed(2)}; Slip ${slip}bps; ${Math.max(10, actM - 20)}m].`,
    `Hold (${r.elapsed_days}d): ${r.maintenance} [Exposed $${cap.toLocaleString('en-US')}; Explicit ~$${txC.toFixed(2)}; ${actM}m].`,
    `Exit & stop: ${r.exit_rule} Risks: ${r.risks} (Incentive: ${r.incentive_status}; no guaranteed airdrop).`,
  ];
  return steps.map((s) => { const c = s.replace(/\s+/g, ' ').trim(); return c.length > 590 ? c.slice(0, 587).trim() + '...' : c; });
}

const snapshot = parseSnapshot(readFileSync(inputFile, 'utf8'));
const { catalogs, sources } = loadCatalogs();
const radar = RadarEngine.buildRadar(snapshot, catalogs);
for (const row of radar.rows) row.farm_steps = compileFarmSteps(row, catalogs.routes[row.slug]);
const issue = validateBoardContract(radar.rows, snapshot);
if (issue !== null) {
  process.stderr.write(`token-radar: board contract failed: ${issue}\n`);
  process.exit(1);
}
const selfCheck = RadarEngine.verifyIntegrity(radar.rows, snapshot, catalogs, radar.fingerprint);
if (!selfCheck.ok) {
  process.stderr.write(`token-radar: self integrity verification failed\n`);
  process.exit(1);
}

mkdirSync(outDir, { recursive: true });

const boardDoc = {
  meta: {
    as_of: radar.as_of,
    source: radar.source,
    model_version: RadarEngine.VERSION,
    locked_spec: 'M1xL5',
    board_count: radar.rows.length,
    watchlist_count: radar.watchlist_count,
    census_counts: radar.census_counts,
    board_total_implied_usd: radar.board_total_implied_usd,
    fingerprint: radar.fingerprint,
  },
  rows: radar.rows,
};
writeFileSync(join(outDir, 'board.json'), `${JSON.stringify(boardDoc)}\n`);

// Bulk payload outside dashboard/ (disclosed in UI; dashboard/radar.js recomputes all models & live validation)
const payload = {
  provisional_preview: previewMode,
  expected_fingerprint: radar.fingerprint,
  snapshot,
  catalogs,
  sources,
  board_rows: radar.rows,
};
writeFileSync(join(outDir, 'data.js'), `window.RADAR_PAYLOAD=${JSON.stringify(payload)};\n`);

const dashFiles = copyRegularFiles(join(here, 'dashboard'), join(outDir, 'dashboard'));
if (previewMode) {
  process.stdout.write(
    `token-radar [PROVISIONAL PREVIEW]: ${radar.rows.length} rows (${radar.watchlist_count}/${radar.watchlist_count} watchlist), seal=${radar.fingerprint}, ${dashFiles.length} dashboard files -> ${outDir}\n`,
  );
  process.exit(0);
}

const shotFiles = copyRegularFiles(join(here, 'screenshots'), join(outDir, 'screenshots'));
if (shotFiles.length < 3 || shotFiles.length > 4) {
  process.stderr.write(`token-radar: expected 3-4 screenshots in screenshots/, found ${shotFiles.length}\n`);
  process.exit(1);
}
for (const name of shotFiles) {
  if (!IMAGE_NAME.test(name)) {
    process.stderr.write(`token-radar: invalid screenshot filename ${name}\n`);
    process.exit(1);
  }
}

const dossierBytes = buildDossier(outDir, {
  text_max_bytes: TEXT_MAX_BYTES,
  screenshots: SCREENSHOT_CAPS,
  dashboard: DASHBOARD_CAPS,
});
writeFileSync(join(outDir, 'dossier.json'), dossierBytes);

process.stdout.write(
  `token-radar: ${radar.total_protocols} protocols -> ${radar.rows.length} ranked (${radar.watchlist_count} watchlist), seal=${radar.fingerprint}, dossier=${dossierBytes.length} bytes\n`,
);
