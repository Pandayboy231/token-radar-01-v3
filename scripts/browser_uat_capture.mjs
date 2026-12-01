#!/usr/bin/env node
// Real offline Chromium/Edge CDP Browser UAT + Genuine 1440x1000 Screenshot Capture.
// Uses Node built-in WebSocket + fetch (zero external packages).

import { spawn } from 'node:child_process';
import { copyFileSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const REPO = 'e:\\make.fun\\token-radar-01-fresh-20261201';
const EDGE = 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
const PREVIEW_DIR = join(REPO, 'work', 'preview-v3');
const PREVIEW_HTML = 'file:///e:/make.fun/token-radar-01-fresh-20261201/work/preview-v3/dashboard/index.html';
const SHOTS_DIR = join(REPO, 'screenshots');
const WORK_DIR = join(REPO, 'work');
const AUDIT_DIR = join(REPO, 'audit');
const PORT = 9229;

mkdirSync(SHOTS_DIR, { recursive: true });
mkdirSync(WORK_DIR, { recursive: true });
mkdirSync(AUDIT_DIR, { recursive: true });

const userDataDir = join(WORK_DIR, 'edge-profile');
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

  // Check console/runtime exceptions and external network requests
  const exceptions = cdp.events.filter((e) => e.method === 'Runtime.exceptionThrown');
  const httpReqs = cdp.events.filter((e) => e.method === 'Network.requestWillBeSent' && /^https?:\/\//i.test(e.params.request.url));
  record('zero_runtime_exceptions', '0 uncaught exceptions', `${exceptions.length} exceptions`, exceptions.length === 0);
  record('zero_network_requests', '0 http/https requests under offline emulation', `${httpReqs.length} http/https requests`, httpReqs.length === 0);

  // Check initial board & integrity strip
  const initState = await cdp.evalJs(`(() => {
    const strip = document.querySelector('.integrity-strip');
    const rows = document.querySelectorAll('table.board tbody tr');
    const links = [...document.querySelectorAll('[href],[src]')].map(e => e.getAttribute('href') || e.getAttribute('src')).filter(u => /^https?:/i.test(u || ''));
    return {
      integrityPass: strip && !strip.classList.contains('fail') && strip.textContent.includes('PASS'),
      stripText: strip ? strip.textContent.trim() : '',
      visibleRows: rows.length,
      remoteAttrs: links.length,
      totalRows: window.RADAR_PAYLOAD.board_rows.length
    };
  })()`);
  record('integrity_strip_pass', 'PASS with matching seal', initState.stripText, Boolean(initState.integrityPass));
  record('initial_board_rows', '25 rows on page 1 of 172', `${initState.visibleRows} rows visible of ${initState.totalRows}`, initState.visibleRows === 25 && initState.totalRows === 172);
  record('zero_remote_dom_attrs', '0 remote href/src attrs', `${initState.remoteAttrs} remote attrs`, initState.remoteAttrs === 0);

  // Capture Screenshot 1: Board
  const s1Bytes = await cdp.screenshot(join(SHOTS_DIR, '1-board.png'));
  record('capture_1_board', 'PNG <= 524288 bytes at 1440x1000', `${s1Bytes} bytes`, s1Bytes > 10000 && s1Bytes <= 524288, 'screenshots/1-board.png');

  // Check Model & Census tabs (v3 separated estimands & zero 'single-use' wording)
  await cdp.evalJs(`document.querySelector('[data-tab="model"]').click()`);
  await sleep(250);
  const modelCheck = await cdp.evalJs(`(() => {
    const txt = document.getElementById('main-content').textContent;
    return {
      rows: document.querySelectorAll('.mini-table tbody tr').length,
      hasNested: txt.includes('Nested 1-SE') && txt.includes('×4.38'),
      hasDisjoint: txt.includes('45/89 (50.6%)') && txt.includes('71/89 (79.8%)'),
      hasBootShare: txt.includes('resample share, not a formal p-value'),
      noSingleUse: !txt.toLowerCase().includes('single-use'),
      hasLeakPass: txt.includes('5/5 leakage check PASS')
    };
  })()`);
  await cdp.screenshot(join(WORK_DIR, 'qa-model-tab-v3.png'));
  record('model_tab_v3_estimands', '6 ladder rows + separated Fixed/Nested/Disjoint/Boot/Leakage + no single-use', JSON.stringify(modelCheck),
    modelCheck.rows === 6 && modelCheck.hasNested && modelCheck.hasDisjoint && modelCheck.hasBootShare && modelCheck.noSingleUse && modelCheck.hasLeakPass,
    'work/qa-model-tab-v3.png');

  await cdp.evalJs(`document.querySelector('[data-tab="census"]').click()`);
  await sleep(250);
  const censusRows = await cdp.evalJs(`document.querySelectorAll('.mini-table tbody tr').length`);
  record('census_tab_rows', '50 paginated census rows per page', `${censusRows} rows`, censusRows === 50);

  // Back to Board -> open Detail for Watchlist #1 (Steakhouse Financial, rank #2)
  await cdp.evalJs(`document.querySelector('[data-tab="board"]').click()`);
  await sleep(250);
  await cdp.evalJs(`document.querySelector('button[data-slug="steakhouse-financial"]').click()`);
  await sleep(350);

  const detailInfo = await cdp.evalJs(`(() => {
    const dlg = document.querySelector('[role="dialog"]');
    const steps = document.querySelectorAll('.step-list li').length;
    const peers = document.querySelectorAll('.modal .mini-table tbody tr').length;
    return { open: Boolean(dlg), title: dlg ? document.getElementById('modal-title').textContent.trim() : '', steps, peers };
  })()`);
  record('detail_modal_watchlist', 'Open dialog with 4 steps and 5 peers', `${detailInfo.title} (${detailInfo.steps} steps, ${detailInfo.peers} peers)`, detailInfo.open && detailInfo.steps === 4 && detailInfo.peers === 5);

  // Capture Screenshot 2: Detail view (Watchlist #1 Steakhouse Financial)
  const s2Bytes = await cdp.screenshot(join(SHOTS_DIR, '2-detail.png'));
  record('capture_2_detail', 'PNG <= 524288 bytes at 1440x1000', `${s2Bytes} bytes`, s2Bytes > 10000 && s2Bytes <= 524288, 'screenshots/2-detail.png');

  // Exercise break-even scenario input recalculation
  const scenCheck = await cdp.evalJs(`(() => {
    const cap = document.getElementById('sc-cap');
    const al = document.getElementById('sc-alloc');
    const sh = document.getElementById('sc-share');
    cap.value = '5000'; al.value = '5'; sh.value = '2';
    cap.dispatchEvent(new Event('change', { bubbles: true }));
    return document.querySelector('.scen-out').textContent.trim();
  })()`);
  record('scenario_recalculates', 'Recomputes principal $5,000 and hypothetical receipt', scenCheck.slice(0, 140), scenCheck.includes('$5,000') && !scenCheck.includes('Unknown'));

  // Test Escape dismissal & focus return
  await cdp.send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 });
  await sleep(200);
  const escCheck = await cdp.evalJs(`({ closed: !document.querySelector('[role="dialog"]'), focusedSlug: document.activeElement && document.activeElement.getAttribute('data-slug') })`);
  record('escape_and_focus_return', 'Dialog closes and returns focus to steakhouse-financial', JSON.stringify(escCheck), escCheck.closed && escCheck.focusedSlug === 'steakhouse-financial');

  // Test Filtered View -> Early <$50M + Solana chain (non-empty meaningful subset!)
  await cdp.evalJs(`(() => {
    document.querySelector('[data-tier="early"]').click();
    const ch = document.getElementById('q-chain');
    ch.value = 'Solana';
    ch.dispatchEvent(new Event('change', { bubbles: true }));
  })()`);
  await sleep(300);
  const filtInfo = await cdp.evalJs(`({
    count: document.querySelectorAll('table.board tbody tr').length,
    firstSlug: document.querySelector('table.board tbody button[data-slug]')?.getAttribute('data-slug'),
    meta: document.querySelector('.result-meta')?.textContent.trim()
  })`);
  record('filtered_view_early_solana', 'Non-empty filtered Solana early candidates', JSON.stringify(filtInfo), filtInfo.count >= 5 && filtInfo.count < 25 && filtInfo.firstSlug === 'project-0');

  // Capture Screenshot 3: Filtered view
  const s3Bytes = await cdp.screenshot(join(SHOTS_DIR, '3-filtered.png'));
  record('capture_3_filtered', 'PNG <= 524288 bytes at 1440x1000', `${s3Bytes} bytes`, s3Bytes > 10000 && s3Bytes <= 524288, 'screenshots/3-filtered.png');

  // Test v3 Route-Status Filter Pills (100 Verified Docs + 32 Partial/Verify + 40 Research-Only = 172)
  await cdp.evalJs(`document.querySelector('[data-action="reset"]').click()`);
  await sleep(150);
  const routeFilterCounts = await cdp.evalJs(`(() => {
    const out = {};
    for (const rf of ['verified', 'partial', 'research_only']) {
      document.querySelector('[data-rfilter="' + rf + '"]').click();
      out[rf] = document.querySelector('.result-meta').textContent.trim();
      document.querySelector('[data-rfilter="' + rf + '"]').click();
    }
    return out;
  })()`);
  record('v3_route_status_filters', '100 verified, 32 partial, 40 research_only', JSON.stringify(routeFilterCounts),
    routeFilterCounts.verified.includes('100 of 172') && routeFilterCounts.partial.includes('32 of 172') && routeFilterCounts.research_only.includes('40 of 172'));

  // Test sampled revised routes: hylo-protocol (upgraded verified), bisonfi (downgraded research_only), vishwa (provisional_partial)
  const revisedSamples = await cdp.evalJs(`(() => {
    const res = {};
    for (const slug of ['hylo-protocol', 'bisonfi', 'vishwa']) {
      const s = document.getElementById('q-search');
      s.value = slug;
      s.dispatchEvent(new Event('input', { bubbles: true }));
      const btn = document.querySelector('button[data-slug="' + slug + '"]');
      if (btn) btn.click();
      const txt = document.getElementById('detail-root').textContent;
      res[slug] = {
        opened: Boolean(document.querySelector('[role="dialog"]')),
        hasExpected: slug === 'hylo-protocol' ? txt.includes('verified_primary') && txt.includes('docs.hylo.so')
          : slug === 'bisonfi' ? txt.includes('research_only') && txt.includes('$0')
          : txt.includes('provisional_partial') && txt.includes('vishwalab.com')
      };
      const cb = document.getElementById('close-detail'); if (cb) cb.click();
    }
    document.querySelector('[data-action="reset"]').click();
    return res;
  })()`);
  record('v3_revised_route_details', 'All 3 sampled revised routes open with accurate updated evidence/docs', JSON.stringify(revisedSamples),
    revisedSamples['hylo-protocol'].opened && revisedSamples['hylo-protocol'].hasExpected &&
    revisedSamples.bisonfi.opened && revisedSamples.bisonfi.hasExpected &&
    revisedSamples.vishwa.opened && revisedSamples.vishwa.hasExpected);

  // Test Zero-Match Empty State + Reset
  await cdp.evalJs(`(() => {
    const s = document.getElementById('q-search');
    s.value = 'zzzz_nonexistent_protocol';
    s.dispatchEvent(new Event('input', { bubbles: true }));
  })()`);
  await sleep(200);
  const emptyText = await cdp.evalJs(`document.querySelector('.empty-state')?.textContent.trim() || ''`);
  await cdp.evalJs(`document.querySelector('.empty-state [data-action="reset"]').click()`);
  await sleep(200);
  const afterReset = await cdp.evalJs(`document.querySelector('.result-meta')?.textContent.trim()`);
  record('empty_state_and_reset', 'Shows empty state and resets to 172 of 172', `${emptyText} -> ${afterReset}`, emptyText.includes('No protocols match') && afterReset.includes('172 of 172'));

  // Test Numeric Sort (keeps canonical # rank intact, handles null ages cleanly)
  await cdp.evalJs(`(() => {
    const so = document.getElementById('q-sort');
    so.value = 'age_desc';
    so.dispatchEvent(new Event('change', { bubbles: true }));
  })()`);
  await sleep(200);
  const sortCheck = await cdp.evalJs(`(() => {
    const first = document.querySelector('table.board tbody tr');
    return { rankCell: first.querySelector('td').textContent.trim(), name: first.querySelector('.proto-name').textContent.trim() };
  })()`);
  record('numeric_sort_keeps_rank', 'Age sort reorders rows while preserving canonical # rank', JSON.stringify(sortCheck), Number(sortCheck.rankCell) > 1);
  await cdp.evalJs(`document.querySelector('[data-action="reset"]').click()`);
  await sleep(150);

  // Test Mobile 390px overflow
  await cdp.send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 1, mobile: true });
  await sleep(250);
  const mobOverflow = await cdp.evalJs(`({ scrollW: document.documentElement.scrollWidth, clientW: document.documentElement.clientWidth })`);
  await cdp.screenshot(join(WORK_DIR, 'qa-mobile-390.png'));
  record('mobile_390_no_page_overflow', 'scrollWidth <= 390', JSON.stringify(mobOverflow), mobOverflow.scrollW <= 390, 'work/qa-mobile-390.png');

  // Test 200% zoom (720x500 effective viewport)
  await cdp.send('Emulation.setDeviceMetricsOverride', { width: 720, height: 500, deviceScaleFactor: 2, mobile: false });
  await sleep(250);
  const zoomOk = await cdp.evalJs(`({ scrollW: document.documentElement.scrollWidth, hasTable: Boolean(document.querySelector('table.board')) })`);
  await cdp.screenshot(join(WORK_DIR, 'qa-zoom-200.png'));
  record('zoom_200_usable', 'Renders cleanly at 200% zoom without page overflow', JSON.stringify(zoomOk), zoomOk.scrollW <= 720 && zoomOk.hasTable, 'work/qa-zoom-200.png');

  // Adversarial Tampered Board Test in disposable directory
  const tamperDir = join(WORK_DIR, 'tamper-test');
  rmSync(tamperDir, { recursive: true, force: true });
  mkdirSync(join(tamperDir, 'dashboard'), { recursive: true });
  for (const f of ['index.html', 'app.css', 'app.js', 'radar.js']) {
    copyFileSync(join(PREVIEW_DIR, 'dashboard', f), join(tamperDir, 'dashboard', f));
  }
  const origDataJs = readFileSync(join(PREVIEW_DIR, 'data.js'), 'utf8');
  // Tamper the first implied_value_usd in board_rows
  const tamperedDataJs = origDataJs.replace(/"implied_value_usd":(\d+)/, (_, n) => `"implied_value_usd":${Number(n) + 77777}`);
  writeFileSync(join(tamperDir, 'data.js'), tamperedDataJs);

  await cdp.send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 1000, deviceScaleFactor: 1, mobile: false });
  await cdp.send('Page.navigate', { url: 'file:///e:/make.fun/token-radar-01-fresh-20261201/work/tamper-test/dashboard/index.html' });
  await sleep(600);
  const tamperCheck = await cdp.evalJs(`(() => {
    const strip = document.querySelector('.integrity-strip');
    return { isFail: strip && strip.classList.contains('fail'), text: strip ? strip.textContent.trim() : '' };
  })()`);
  record('adversarial_tamper_detected', 'Tampered board triggers red INTEGRITY FAIL', tamperCheck.text, Boolean(tamperCheck.isFail && tamperCheck.text.includes('INTEGRITY FAIL')));

  cdp.close();
  const passed = checks.filter((c) => c.pass).length;
  const report = {
    version: 'v3',
    browser: 'Microsoft Edge 158.0.4370.45 (Chromium headless CDP, offline emulation)',
    limitations: 'Executed in headless Chromium/Edge on Windows; Firefox/Safari rendering and assistive screen-reader voice output were not tested.',
    passed, total: checks.length, all_passed: passed === checks.length, checks,
  };
  writeFileSync(join(AUDIT_DIR, 'browser-uat.json'), JSON.stringify(report, null, 2) + '\n');
  console.log(`\n=== BROWSER UAT COMPLETE: ${passed}/${checks.length} PASSED ===`);
  if (passed !== checks.length) process.exitCode = 1;
} finally {
  proc.kill();
}
