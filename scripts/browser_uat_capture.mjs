#!/usr/bin/env node
// Real offline Chromium/Edge CDP Browser UAT + Genuine 1440x1000 Screenshot Capture (v4).
// Uses Node built-in WebSocket + fetch (zero external packages).

import { spawn } from 'node:child_process';
import { copyFileSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const REPO = 'e:\\make.fun\\token-radar-01-fresh-20261201';
const EDGE = 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
const PREVIEW_DIR = join(REPO, 'work', 'preview-v4');
const PREVIEW_HTML = 'file:///e:/make.fun/token-radar-01-fresh-20261201/work/preview-v4/dashboard/index.html';
const SHOTS_DIR = join(REPO, 'screenshots');
const WORK_DIR = join(REPO, 'work');
const AUDIT_DIR = join(REPO, 'audit');
const PORT = 9231;

mkdirSync(SHOTS_DIR, { recursive: true });
mkdirSync(WORK_DIR, { recursive: true });
mkdirSync(AUDIT_DIR, { recursive: true });

const userDataDir = join(WORK_DIR, 'edge-profile-v4');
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
  await sleep(900);

  const exceptions = cdp.events.filter((e) => e.method === 'Runtime.exceptionThrown');
  const httpReqs = cdp.events.filter((e) => e.method === 'Network.requestWillBeSent' && /^https?:\/\//i.test(e.params.request.url));
  record('zero_runtime_exceptions', '0 uncaught exceptions', `${exceptions.length} exceptions`, exceptions.length === 0);
  record('zero_network_requests', '0 http/https requests under offline emulation', `${httpReqs.length} http/https requests`, httpReqs.length === 0);

  const initState = await cdp.evalJs(`(() => {
    const strip = document.querySelector('.int-bar');
    const rows = document.querySelectorAll('table.board tbody tr');
    const links = [...document.querySelectorAll('[href],[src]')].map(e => e.getAttribute('href') || e.getAttribute('src')).filter(u => /^https?:/i.test(u || ''));
    const tblTop = Math.round(document.querySelector('table.board').getBoundingClientRect().top);
    const kpi1 = document.querySelector('.mklbl');
    const kpi1H = kpi1 ? Math.round(kpi1.getBoundingClientRect().height) : 99;
    const topbarTxt = document.querySelector('.topbar').textContent;
    return {
      integrityPass: strip && !strip.classList.contains('fail') && strip.textContent.includes('PASS'),
      hasCensusExcludedMsg: strip && strip.textContent.includes('172 clean pre-token (170 CEX/bridge/LST/wrapper excluded)'),
      stripText: strip ? strip.textContent.trim() : '',
      visibleRows: rows.length,
      remoteAttrs: links.length,
      totalRows: window.RADAR_PAYLOAD.board_rows.length,
      tblTop,
      kpi1H,
      hasDynFam: topbarTxt.includes('89 (89 fam)')
    };
  })()`);
  record('integrity_strip_pass', 'PASS with 172 clean / 170 excluded & matching seal', initState.stripText, Boolean(initState.integrityPass && initState.hasCensusExcludedMsg));
  record('initial_board_rows', '25 rows on page 1 of 172', `${initState.visibleRows} rows visible of ${initState.totalRows}`, initState.visibleRows === 25 && initState.totalRows === 172);
  record('cover_chrome_tight_and_kpi1_single_line', 'Table top <= 310px, KPI1 label <= 18px, dynamic peer fam', `tblTop=${initState.tblTop}px, kpi1H=${initState.kpi1H}px, dynFam=${initState.hasDynFam}`, initState.tblTop <= 310 && initState.kpi1H <= 18 && initState.hasDynFam);
  record('zero_remote_dom_attrs', '0 remote href/src attrs', `${initState.remoteAttrs} remote attrs`, initState.remoteAttrs === 0);

  // Screenshot 1: Cover Board
  const s1Bytes = await cdp.screenshot(join(SHOTS_DIR, '1-board.png'));
  record('capture_1_board', 'PNG <= 524288 bytes at 1440x1000', `${s1Bytes} bytes`, s1Bytes > 10000 && s1Bytes <= 524288, 'screenshots/1-board.png');

  // Model & Live Validation tab -> Screenshot 4: Live Validation
  await cdp.evalJs(`document.querySelector('[data-tab="model"]').click()`);
  await sleep(250);
  const modelCheck = await cdp.evalJs(`(() => {
    const txt = document.getElementById('main-content').textContent;
    const tables = document.querySelectorAll('.mtbl');
    return {
      capRows: tables[0] ? tables[0].querySelectorAll('tbody tr').length : 0,
      loRows: tables[1] ? tables[1].querySelectorAll('tbody tr').length : 0,
      hasM1Noise: txt.includes('M1_noise'),
      hasL5Brier: txt.includes('0.1861') && txt.includes('0.5535'),
      hasL0Const: txt.includes('0.2246') && txt.includes('0.6416'),
      hasLNoise: txt.includes('L_noise') && txt.includes('L5_noise'),
      hasDisjoint: txt.includes('45/89 (50.6%)') && txt.includes('71/89 (79.8%)'),
      hasLeakPass: txt.includes('5/5 PASS'),
      noPrecomputedDiag: !window.RADAR_PAYLOAD.diagnostics
    };
  })()`);
  const s4Bytes = await cdp.screenshot(join(SHOTS_DIR, '4-validation.png'));
  record('model_tab_live_validation', 'Both Cap (6) & Launch (6) ladders live with noise controls, temporal split, 5/5 leak PASS, no diagnostics in data.js', JSON.stringify(modelCheck),
    modelCheck.capRows === 6 && modelCheck.loRows === 6 && modelCheck.hasM1Noise && modelCheck.hasL5Brier && modelCheck.hasL0Const && modelCheck.hasLNoise && modelCheck.hasDisjoint && modelCheck.hasLeakPass && modelCheck.noPrecomputedDiag,
    'screenshots/4-validation.png');
  record('capture_4_validation', 'PNG <= 524288 bytes at 1440x1000', `${s4Bytes} bytes`, s4Bytes > 10000 && s4Bytes <= 524288, 'screenshots/4-validation.png');

  // Census tab
  await cdp.evalJs(`document.querySelector('[data-tab="census"]').click()`);
  await sleep(250);
  const censusRows = await cdp.evalJs(`document.querySelectorAll('.mtbl tbody tr').length`);
  record('census_tab_rows', '50 paginated census rows per page', `${censusRows} rows`, censusRows === 50);

  // Back to Board -> Detail Modal for Steakhouse Financial
  await cdp.evalJs(`document.querySelector('[data-tab="board"]').click()`);
  await sleep(250);
  await cdp.evalJs(`document.querySelector('button[data-slug="steakhouse-financial"]').click()`);
  await sleep(300);

  const detailInfo = await cdp.evalJs(`(() => {
    const dlg = document.querySelector('[role="dialog"]');
    const txt = dlg ? dlg.textContent : '';
    return {
      open: Boolean(dlg),
      title: dlg ? document.getElementById('mtitle').textContent.trim() : '',
      steps: document.querySelectorAll('.slist li').length,
      peers: document.querySelectorAll('.modal .mtbl tbody tr').length,
      breakdownSteps: document.querySelectorAll('.bks').length,
      hasEligibility: txt.includes('Eligibility') && txt.includes('Permissionless'),
      hasAccessDate: txt.includes('2026-12-01')
    };
  })()`);
  record('detail_modal_v4_breakdown_and_route', 'Dialog with 3-input breakdown, 4 steps, 5 peers, eligibility & access_date', JSON.stringify(detailInfo),
    detailInfo.open && detailInfo.steps === 4 && detailInfo.peers === 5 && detailInfo.breakdownSteps === 3 && detailInfo.hasEligibility && detailInfo.hasAccessDate);

  // Screenshot 2: Detail Modal
  const s2Bytes = await cdp.screenshot(join(SHOTS_DIR, '2-detail.png'));
  record('capture_2_detail', 'PNG <= 524288 bytes at 1440x1000', `${s2Bytes} bytes`, s2Bytes > 10000 && s2Bytes <= 524288, 'screenshots/2-detail.png');

  // Test Full Tab Focus Trap inside modal (Shift+Tab on first -> wraps to last; Tab on last -> wraps to first)
  await cdp.send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Tab', code: 'Tab', windowsVirtualKeyCode: 9, modifiers: 8 });
  await sleep(100);
  const trapBack = await cdp.evalJs(`document.activeElement && document.activeElement.id`);
  await cdp.send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Tab', code: 'Tab', windowsVirtualKeyCode: 9, modifiers: 0 });
  await sleep(100);
  const trapFwd = await cdp.evalJs(`document.activeElement && document.activeElement.id`);
  record('modal_tab_focus_trap', 'Shift+Tab wraps close-detail -> sc-share, Tab wraps sc-share -> close-detail', `back=${trapBack}, fwd=${trapFwd}`, trapBack === 'sc-share' && trapFwd === 'close-detail');

  // Exercise break-even scenario input recalculation
  const scenCheck = await cdp.evalJs(`(() => {
    const cap = document.getElementById('sc-cap'), al = document.getElementById('sc-alloc'), sh = document.getElementById('sc-share');
    cap.value = '5000'; al.value = '5'; sh.value = '2';
    cap.dispatchEvent(new Event('change', { bubbles: true }));
    return document.querySelector('.scout').textContent.trim();
  })()`);
  record('scenario_recalculates', 'Recomputes principal $5,000 and hypothetical receipt', scenCheck.slice(0, 140), scenCheck.includes('$5,000') && !scenCheck.includes('Unknown'));

  // Escape dismissal & focus return
  await cdp.send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 });
  await sleep(200);
  const escCheck = await cdp.evalJs(`({ closed: !document.querySelector('[role="dialog"]'), focusedSlug: document.activeElement && document.activeElement.getAttribute('data-slug') })`);
  record('escape_and_focus_return', 'Dialog closes and returns focus to steakhouse-financial', JSON.stringify(escCheck), escCheck.closed && escCheck.focusedSlug === 'steakhouse-financial');

  // Test Interactive Parameter Sandbox + Filtered View -> Screenshot 3
  await cdp.evalJs(`(() => {
    document.getElementById('toggle-sandbox').click();
    const h = document.getElementById('sb-horizon');
    h.value = '18'; h.dispatchEvent(new Event('input', { bubbles: true }));
    const sh = document.getElementById('sb-shock');
    sh.value = '20'; sh.dispatchEvent(new Event('input', { bubbles: true }));
    document.querySelector('[data-vfilter="farm"]').click();
  })()`);
  await sleep(300);
  const sbInfo = await cdp.evalJs(`({
    modeText: document.querySelector('.modep')?.textContent.trim(),
    sbBoxActive: Boolean(document.querySelector('.sbbox.active')),
    count: document.querySelectorAll('table.board tbody tr').length,
    meta: document.querySelector('.rmeta')?.textContent.trim(),
    hasSimLabel: document.querySelector('table.board').textContent.includes('18m sim')
  })`);
  record('sandbox_preview_and_farm_filter', 'Sandbox Preview active with 18m sim + Farm filter', JSON.stringify(sbInfo),
    sbInfo.modeText === 'Sandbox Preview' && sbInfo.sbBoxActive && sbInfo.hasSimLabel && sbInfo.count === 25);

  const s3Bytes = await cdp.screenshot(join(SHOTS_DIR, '3-filtered.png'));
  record('capture_3_filtered', 'PNG <= 524288 bytes at 1440x1000', `${s3Bytes} bytes`, s3Bytes > 10000 && s3Bytes <= 524288, 'screenshots/3-filtered.png');

  // Reset Sandbox to Locked Fit + verify reset
  await cdp.evalJs(`(() => {
    document.getElementById('sb-reset').click();
    document.getElementById('toggle-sandbox').click();
    document.querySelector('[data-action="reset"]').click();
  })()`);
  await sleep(200);
  const sbResetCheck = await cdp.evalJs(`({ modeText: document.querySelector('.modep')?.textContent.trim(), hasL5: document.querySelector('table.board').textContent.includes('12m L5') })`);
  record('sandbox_reset_to_locked_fit', '1-click Reset restores Locked Fit & 12m L5', JSON.stringify(sbResetCheck), sbResetCheck.modeText === 'Locked Fit' && sbResetCheck.hasL5);

  // Verdict filter counts (Farm 61, Watch 70, Research 41 = 172)
  const vCounts = await cdp.evalJs(`(() => {
    const out = {};
    for (const vf of ['farm', 'watch', 'research']) {
      document.querySelector('[data-vfilter="' + vf + '"]').click();
      out[vf] = document.querySelector('.rmeta').textContent.trim();
      document.querySelector('[data-vfilter="' + vf + '"]').click();
    }
    return out;
  })()`);
  record('v4_verdict_filters', '61 Farm, 70 Watch, 41 Research', JSON.stringify(vCounts),
    vCounts.farm.includes('61/172') && vCounts.watch.includes('70/172') && vCounts.research.includes('41/172'));

  // Empty state + Reset
  await cdp.evalJs(`(() => { const s = document.getElementById('q-search'); s.value = 'zzzz_nonexistent'; s.dispatchEvent(new Event('input', { bubbles: true })); })()`);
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
  const tamperDir = join(WORK_DIR, 'tamper-test-v4');
  rmSync(tamperDir, { recursive: true, force: true });
  mkdirSync(join(tamperDir, 'dashboard'), { recursive: true });
  for (const f of ['index.html', 'app.css', 'app.js', 'radar.js']) {
    copyFileSync(join(PREVIEW_DIR, 'dashboard', f), join(tamperDir, 'dashboard', f));
  }
  const tamperedDataJs = readFileSync(join(PREVIEW_DIR, 'data.js'), 'utf8').replace(/"implied_value_usd":(\d+)/, (_, n) => `"implied_value_usd":${Number(n) + 77777}`);
  writeFileSync(join(tamperDir, 'data.js'), tamperedDataJs);

  await cdp.send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 1000, deviceScaleFactor: 1, mobile: false });
  await cdp.send('Page.navigate', { url: 'file:///e:/make.fun/token-radar-01-fresh-20261201/work/tamper-test-v4/dashboard/index.html' });
  await sleep(600);
  const tamperCheck = await cdp.evalJs(`(() => {
    const strip = document.querySelector('.int-bar');
    return { isFail: strip && strip.classList.contains('fail'), text: strip ? strip.textContent.trim() : '' };
  })()`);
  record('adversarial_tamper_detected', 'Tampered board triggers red INTEGRITY FAIL', tamperCheck.text, Boolean(tamperCheck.isFail && tamperCheck.text.includes('INTEGRITY FAIL')));

  cdp.close();
  const passed = checks.filter((c) => c.pass).length;
  const report = {
    version: 'v4',
    browser: 'Microsoft Edge (Chromium headless CDP, offline emulation)',
    limitations: 'Executed in headless Chromium/Edge on Windows; Firefox/Safari rendering and screen-reader audio output not tested.',
    passed, total: checks.length, all_passed: passed === checks.length, checks,
  };
  writeFileSync(join(AUDIT_DIR, 'browser-uat.json'), JSON.stringify(report, null, 2) + '\n');
  console.log(`\n=== BROWSER UAT v4 COMPLETE: ${passed}/${checks.length} PASSED ===`);
  if (passed !== checks.length) process.exitCode = 1;
} finally {
  proc.kill();
}
