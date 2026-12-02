#!/usr/bin/env node
// Real offline Chromium/Edge CDP Browser UAT + Genuine 1440x1000 3-Screenshot Capture (v5).
// Uses Node built-in WebSocket + fetch (zero external packages).

import { spawn } from 'node:child_process';
import { copyFileSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const REPO = 'e:\\make.fun\\token-radar-01-fresh-20261201';
const EDGE = 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
const PREVIEW_DIR = join(REPO, 'work', 'preview-v5');
const PREVIEW_HTML = 'file:///e:/make.fun/token-radar-01-fresh-20261201/work/preview-v5/dashboard/index.html';
const SHOTS_DIR = join(REPO, 'screenshots');
const WORK_DIR = join(REPO, 'work');
const AUDIT_DIR = join(REPO, 'audit');
const PORT = 9235;

mkdirSync(SHOTS_DIR, { recursive: true });
mkdirSync(WORK_DIR, { recursive: true });
mkdirSync(AUDIT_DIR, { recursive: true });
rmSync(join(SHOTS_DIR, '4-validation.png'), { force: true });

const userDataDir = join(WORK_DIR, 'edge-profile-v5');
rmSync(userDataDir, { recursive: true, force: true });
mkdirSync(userDataDir, { recursive: true });

const proc = spawn(EDGE, [
  '--headless=new',
  `--remote-debugging-port=${PORT}`,
  `--user-data-dir=${userDataDir}`,
  '--window-size=1440,1000',
  '--disable-gpu',
  '--no-first-run',
  '--no-default-browser-check',
  '--allow-file-access-from-files',
  'about:blank',
], { stdio: 'ignore' });

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function waitForCdp() {
  for (let i = 0; i < 40; i++) {
    try {
      const res = await fetch(`http://127.0.0.1:${PORT}/json/list`);
      const targets = await res.json();
      const page = targets.find((t) => t.type === 'page' && t.webSocketDebuggerUrl);
      if (page) return page.webSocketDebuggerUrl;
    } catch {}
    await sleep(250);
  }
  throw new Error('Timed out waiting for Edge CDP');
}

class CdpClient {
  constructor(wsUrl) {
    this.ws = new WebSocket(wsUrl);
    this.nextId = 1;
    this.pending = new Map();
    this.events = [];
  }
  async open() {
    await new Promise((resolve, reject) => {
      this.ws.addEventListener('open', resolve, { once: true });
      this.ws.addEventListener('error', reject, { once: true });
    });
    this.ws.addEventListener('message', (ev) => {
      const msg = JSON.parse(String(ev.data));
      if (msg.id && this.pending.has(msg.id)) {
        const { resolve, reject } = this.pending.get(msg.id);
        this.pending.delete(msg.id);
        if (msg.error) reject(new Error(msg.error.message));
        else resolve(msg.result);
      } else if (msg.method) {
        this.events.push(msg);
      }
    });
  }
  send(method, params = {}) {
    const id = this.nextId++;
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject });
      this.ws.send(JSON.stringify({ id, method, params }));
    });
  }
  async evalJs(expression) {
    const res = await this.send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
    if (res.exceptionDetails) throw new Error(res.exceptionDetails.text + ': ' + JSON.stringify(res.exceptionDetails.exception));
    return res.result ? res.result.value : undefined;
  }
  async screenshot(outPath) {
    const res = await this.send('Page.captureScreenshot', { format: 'png', fromSurface: true });
    const buf = Buffer.from(res.data, 'base64');
    writeFileSync(outPath, buf);
    return buf.length;
  }
  close() { this.ws.close(); }
}

const checks = [];
function record(name, expected, actual, pass, evidence = null) {
  checks.push({ name, expected, actual, pass, evidence });
  console.log(`[${pass ? 'PASS' : 'FAIL'}] ${name}: ${actual}`);
}

try {
  const wsUrl = await waitForCdp();
  const cdp = new CdpClient(wsUrl);
  await cdp.open();

  await cdp.send('Page.enable');
  await cdp.send('Runtime.enable');
  await cdp.send('Network.enable');
  await cdp.send('Network.emulateNetworkConditions', {
    offline: true, latency: 0, downloadThroughput: 0, uploadThroughput: 0,
  });
  await cdp.send('Emulation.setDeviceMetricsOverride', {
    width: 1440, height: 1000, deviceScaleFactor: 1, mobile: false,
  });

  await cdp.send('Page.navigate', { url: PREVIEW_HTML });
  await sleep(1000);

  const exceptions = cdp.events.filter((e) => e.method === 'Runtime.exceptionThrown');
  const httpReqs = cdp.events.filter((e) => e.method === 'Network.requestWillBeSent' && /^https?:\/\//i.test(e.params.request.url));
  record('zero_runtime_exceptions', '0 uncaught exceptions', `${exceptions.length} exceptions`, exceptions.length === 0);
  record('zero_network_requests', '0 http/https requests under offline emulation', `${httpReqs.length} http/https requests`, httpReqs.length === 0);

  const initState = await cdp.evalJs(`(() => {
    const strip = document.querySelector('.int-bar');
    const badges = document.querySelectorAll('.int-bar .ibdg').length;
    const kpis = document.querySelectorAll('.kgrid .kcard').length;
    const evCards = document.querySelectorAll('.ev-grid .card').length;
    const svgDots = document.querySelectorAll('.scat-svg circle').length;
    const rows = document.querySelectorAll('table.board tbody tr');
    const links = [...document.querySelectorAll('[href],[src]')].map(e => e.getAttribute('href') || e.getAttribute('src')).filter(u => /^https?:/i.test(u || ''));
    const tblTop = Math.round(document.querySelector('table.board').getBoundingClientRect().top);
    const visRowsInFold = [...rows].filter(r => r.getBoundingClientRect().bottom <= 1000).length;
    const bodyTxt = document.body.textContent;
    return {
      integrityPass: strip && !strip.classList.contains('fail') && strip.textContent.includes('PASS'),
      badges,
      kpis,
      evCards,
      svgDots,
      visibleRows: rows.length,
      visRowsInFold,
      tblTop,
      remoteAttrs: links.length,
      totalRows: window.RADAR_PAYLOAD.board_rows.length,
      hasNoSciNot: !/\\de-\\d%/i.test(bodyTxt),
      hasBootSe: bodyTxt.includes('±') && bodyTxt.includes('sign-hold'),
      hasNonRising: strip && strip.textContent.includes('Ranks 1–172 Non-Rising')
    };
  })()`);
  record('integrity_6_badges_pass', '6 green badges with PASS & Ranks 1–172 Non-Rising', `badges=${initState.badges}, nonRising=${initState.hasNonRising}`, Boolean(initState.integrityPass && initState.badges === 6 && initState.hasNonRising));
  record('board_kpis_evidence_scatter', '6 KPI cards, 3 Evidence cards, 89 SVG peer dots, bootstrap ±s.e., zero sci notation', JSON.stringify({ kpis: initState.kpis, evCards: initState.evCards, svgDots: initState.svgDots, hasBootSe: initState.hasBootSe, hasNoSciNot: initState.hasNoSciNot }), initState.kpis === 6 && initState.evCards === 3 && initState.svgDots === 89 && initState.hasBootSe && initState.hasNoSciNot);
  record('initial_board_rows_and_fold', '25 rows on page 1 of 172, >=7 full rows above 1000px fold', `rows=${initState.visibleRows}/${initState.totalRows}, tblTop=${initState.tblTop}px, inFold=${initState.visRowsInFold}`, initState.visibleRows === 25 && initState.totalRows === 172 && initState.visRowsInFold >= 7);
  record('zero_remote_dom_attrs', '0 remote href/src attrs', `${initState.remoteAttrs} remote attrs`, initState.remoteAttrs === 0);

  // Screenshot 1: Cover Board (with KPIs, 758 bar, 6 badges, Out-of-Sample Evidence + SVG scatter, scenario bar, board)
  const s1Bytes = await cdp.screenshot(join(SHOTS_DIR, '1-board.png'));
  record('capture_1_board', 'PNG <= 524288 bytes at 1440x1000', `${s1Bytes} bytes`, s1Bytes > 10000 && s1Bytes <= 524288, 'screenshots/1-board.png');

  // Filter to FARM + sort by NET / HOUR descending -> Screenshot 3: Filtered Actionable FARM Board
  await cdp.evalJs(`(() => {
    document.querySelector('[data-verdict="farm"]').click();
    const s = document.getElementById('q-sort');
    s.value = 'nph_desc';
    s.dispatchEvent(new Event('change', { bubbles: true }));
  })()`);
  await sleep(300);

  const farmInfo = await cdp.evalJs(`(() => {
    const rows = [...document.querySelectorAll('table.board tbody tr')];
    const activeVerdicts = [...document.querySelectorAll('[data-verdict].active')].map(b => b.dataset.verdict);
    const activeTiers = [...document.querySelectorAll('[data-tier].active')].map(b => b.dataset.tier);
    const firstSlug = rows[0]?.querySelector('[data-slug]')?.dataset.slug;
    const firstNph = rows[0]?.children[6]?.textContent.trim();
    const lastNph = rows[rows.length - 1]?.children[6]?.textContent.trim();
    return { count: rows.length, activeVerdicts, activeTiers, firstSlug, firstNph, lastNph, meta: document.querySelector('.rmeta')?.textContent.trim() };
  })()`);
  record('farm_filter_sorted_by_nph', '14 FARM rows sorted by NET/HOUR desc, single active pill per group', JSON.stringify(farmInfo),
    farmInfo.count === 14 && farmInfo.activeVerdicts.length === 1 && farmInfo.activeVerdicts[0] === 'farm' && farmInfo.activeTiers.length === 1 && farmInfo.activeTiers[0] === 'all');

  const s3Bytes = await cdp.screenshot(join(SHOTS_DIR, '3-filtered.png'));
  record('capture_3_filtered', 'PNG <= 524288 bytes at 1440x1000', `${s3Bytes} bytes`, s3Bytes > 10000 && s3Bytes <= 524288, 'screenshots/3-filtered.png');

  // Click into top clean verified FARM protocol: valantis-sthype-restaking -> Screenshot 2: Full-Page Detail View
  await cdp.evalJs(`document.querySelector('button[data-slug="valantis-sthype-restaking"]').click()`);
  await sleep(350);

  const detailInfo = await cdp.evalJs(`(() => {
    const back = document.getElementById('back-board');
    const wfRows = document.querySelectorAll('.wf-row').length;
    const peers = document.querySelectorAll('.dcol .mtbl tbody tr').length;
    const mxCells = document.querySelectorAll('.mx-tbl tbody td').length;
    const benchTiles = document.querySelectorAll('.bgrid .btile').length;
    const planRows = document.querySelectorAll('.plan-tbl tbody tr').length;
    const txt = document.getElementById('main-content').textContent;
    const scrollH = document.documentElement.scrollHeight;
    return {
      hasBack: Boolean(back),
      wfRows, peers, mxCells, benchTiles, planRows, scrollH,
      hasFarm: txt.includes('FARM') && txt.includes('+$39') && txt.includes('+$78/hr'),
      hasBench: txt.includes('4.10%') && txt.includes('$203') && txt.includes('$14.0M'),
      hasDocs: txt.includes('docs.valantis.xyz')
    };
  })()`);
  record('full_page_detail_farm_plan', 'Full-page view with Back btn, 5 waterfall rows, 5 peers, 9 matrix cells, 4 benchmarks, 5 plan rows (4+total)', JSON.stringify(detailInfo),
    detailInfo.hasBack && detailInfo.wfRows === 5 && detailInfo.peers === 5 && detailInfo.mxCells === 9 && detailInfo.benchTiles === 4 && detailInfo.planRows === 5 && detailInfo.hasFarm && detailInfo.hasBench && detailInfo.hasDocs);

  const s2Bytes = await cdp.screenshot(join(SHOTS_DIR, '2-detail.png'));
  record('capture_2_detail', 'PNG <= 524288 bytes at 1440x1000', `${s2Bytes} bytes`, s2Bytes > 10000 && s2Bytes <= 524288, 'screenshots/2-detail.png');

  // Exercise live scenario switch inside Detail View ($25K ticket) -> verify live recompute, then reset back to $5K
  const scenCheck = await cdp.evalJs(`(() => {
    document.querySelector('[data-econ="ticket"][data-val="25000"]').click();
    const t25 = document.querySelector('.dcard').textContent;
    document.querySelector('[data-econ="ticket"][data-val="5000"]').click();
    return t25;
  })()`);
  record('detail_scenario_recalculates', '$25K ticket updates net to +$202 and +$404/hr', scenCheck.slice(0, 140), scenCheck.includes('+$202') && scenCheck.includes('+$404/hr'));

  // Escape dismissal & focus return to valantis-sthype-restaking
  await cdp.send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 });
  await sleep(200);
  const escCheck = await cdp.evalJs(`({ closed: !document.getElementById('back-board'), focusedSlug: document.activeElement && document.activeElement.getAttribute('data-slug') })`);
  record('escape_and_focus_return', 'Returns to board and restores focus to valantis-sthype-restaking', JSON.stringify(escCheck), escCheck.closed && escCheck.focusedSlug === 'valantis-sthype-restaking');

  // Test Parameter Sandbox + Reset
  await cdp.evalJs(`(() => {
    document.querySelector('[data-action="reset"]').click();
    document.getElementById('toggle-sandbox').click();
    const h = document.getElementById('sb-horizon');
    h.value = '18'; h.dispatchEvent(new Event('input', { bubbles: true }));
  })()`);
  await sleep(250);
  const sbInfo = await cdp.evalJs(`({ active: Boolean(document.querySelector('.sbbox.active')), hasSim: document.querySelector('table.board').textContent.includes('18m sim') })`);
  await cdp.evalJs(`(() => { document.getElementById('sb-reset').click(); document.getElementById('toggle-sandbox').click(); })()`);
  await sleep(200);
  const sbReset = await cdp.evalJs(`document.querySelector('table.board').textContent.includes('12m L5')`);
  record('sandbox_live_and_reset', 'Sandbox re-ranks live and resets cleanly to 12m L5', JSON.stringify({ ...sbInfo, sbReset }), sbInfo.active && sbInfo.hasSim && sbReset);

  // Validation & Census Tabs
  await cdp.evalJs(`document.querySelector('[data-tab="model"]').click()`);
  await sleep(200);
  const valOk = await cdp.evalJs(`(() => { const t = document.getElementById('main-content').textContent; return t.includes('0.1861') && t.includes('5/5 PASS') && t.includes('100% (>0)') && t.includes('100% (<0)'); })()`);
  await cdp.evalJs(`document.querySelector('[data-tab="census"]').click()`);
  await sleep(200);
  const cenRows = await cdp.evalJs(`document.querySelectorAll('.mtbl tbody tr').length`);
  record('validation_and_census_tabs', 'Validation shows live Brier/bootstrap/leak PASS; Census shows 50 paginated rows', `valOk=${valOk}, cenRows=${cenRows}`, Boolean(valOk && cenRows === 50));

  // Back to Board -> Empty state + Reset
  await cdp.evalJs(`(() => { document.querySelector('[data-tab="board"]').click(); const s = document.getElementById('q-search'); s.value = 'zzzz_nonexistent'; s.dispatchEvent(new Event('input', { bubbles: true })); })()`);
  await sleep(150);
  const emptyText = await cdp.evalJs(`document.querySelector('.empty')?.textContent.trim() || ''`);
  await cdp.evalJs(`document.querySelector('.empty [data-action="reset"]').click()`);
  await sleep(150);
  const afterReset = await cdp.evalJs(`document.querySelector('.rmeta')?.textContent.trim()`);
  record('empty_state_and_reset', 'Shows empty state and resets to 172/172', `${emptyText} -> ${afterReset}`, emptyText.includes('No protocols') && afterReset.includes('172/172'));

  // Mobile 390px overflow + 200% zoom
  await cdp.send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 1, mobile: true });
  await sleep(250);
  const mobOverflow = await cdp.evalJs(`({ scrollW: document.documentElement.scrollWidth, clientW: document.documentElement.clientWidth })`);
  record('mobile_390_no_page_overflow', 'scrollWidth <= 390', JSON.stringify(mobOverflow), mobOverflow.scrollW <= 390);

  await cdp.send('Emulation.setDeviceMetricsOverride', { width: 720, height: 500, deviceScaleFactor: 2, mobile: false });
  await sleep(250);
  const zoomOk = await cdp.evalJs(`({ scrollW: document.documentElement.scrollWidth, hasTable: Boolean(document.querySelector('table.board')) })`);
  record('zoom_200_usable', 'Renders cleanly at 200% zoom without page overflow', JSON.stringify(zoomOk), zoomOk.scrollW <= 720 && zoomOk.hasTable);

  // Adversarial Tampered Board Test
  const tamperDir = join(WORK_DIR, 'tamper-test-v5');
  rmSync(tamperDir, { recursive: true, force: true });
  mkdirSync(join(tamperDir, 'dashboard'), { recursive: true });
  for (const f of ['index.html', 'app.css', 'app.js', 'radar.js']) {
    copyFileSync(join(PREVIEW_DIR, 'dashboard', f), join(tamperDir, 'dashboard', f));
  }
  const tamperedDataJs = readFileSync(join(PREVIEW_DIR, 'data.js'), 'utf8').replace(/"implied_value_usd":(\d+)/, (_, n) => `"implied_value_usd":${Number(n) + 77777}`);
  writeFileSync(join(tamperDir, 'data.js'), tamperedDataJs);

  await cdp.send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 1000, deviceScaleFactor: 1, mobile: false });
  await cdp.send('Page.navigate', { url: 'file:///e:/make.fun/token-radar-01-fresh-20261201/work/tamper-test-v5/dashboard/index.html' });
  await sleep(600);
  const tamperCheck = await cdp.evalJs(`(() => {
    const strip = document.querySelector('.int-bar');
    return { isFail: strip && strip.classList.contains('fail'), text: strip ? strip.textContent.trim() : '' };
  })()`);
  record('adversarial_tamper_detected', 'Tampered board triggers red INTEGRITY FAIL', tamperCheck.text, Boolean(tamperCheck.isFail && tamperCheck.text.includes('INTEGRITY FAIL')));

  cdp.close();
  const passed = checks.filter((c) => c.pass).length;
  const report = {
    version: 'v5',
    browser: 'Microsoft Edge (Chromium headless CDP, offline emulation)',
    limitations: 'Executed in headless Chromium/Edge on Windows; Firefox/Safari rendering and screen-reader audio output not tested.',
    passed, total: checks.length, all_passed: passed === checks.length, checks,
  };
  writeFileSync(join(AUDIT_DIR, 'browser-uat.json'), JSON.stringify(report, null, 2) + '\n');
  console.log(`\n=== BROWSER UAT v5 COMPLETE: ${passed}/${checks.length} PASSED ===`);
  if (passed !== checks.length) process.exitCode = 1;
} finally {
  proc.kill();
}
