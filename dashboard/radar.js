/* Token Radar v5 pure-JS engine (Node 22 + browser file://, zero deps, offline, deterministic). */
(function (root) {
  'use strict';
  const TVL_S = 1e8, HUB_D = 1.35, REC_CUT = '2025-06-01', MAX_C = 1e14, BOOT_B = 100;
  const WL = 'ranked_watchlist', ADD = 'ranked_additional', PP = 'peer_priced', TO = 'token_other', EX = 'excluded_non_token', RO = 'research_only';
  const VER_RE = /\s(V\d+(\.\d+)?|v\d+(\.\d+)?|\d+\.\d+)$/, WRAP_RE = /\b(wrapped|staked|staking)\b/i, EXCH_RE = /^(Binance|Coinbase|Bybit|Kraken|Bitget|OKX|Bitfinex|Gemini)\b/i;
  const EXCL_CATS = new Set(['Bridge', 'Canonical Bridge', 'Liquid Staking', 'Liquid Restaking', 'Restaked BTC', 'CEX']);
  const NON_COMP = { 'astar-dapps-staking': 'PEER_EXCL_CHAIN', sdai: 'PEER_EXCL_RECEIPT', stusdt: 'PEER_EXCL_RECEIPT', 'looped-hype': 'PEER_EXCL_RECEIPT', 'uranium.io': 'PEER_EXCL_COMMODITY' };
  const DEFAULT_ECON = { ticket: 5000, dropPct: 7, tbillPct: 4, weeks: 12 };
  const { abs, ceil, exp, floor, log: ln, max, min, pow, round, sqrt } = Math, jstr = JSON.stringify;
  const cmp = (a, b) => (a < b ? -1 : a > b ? 1 : 0), r2 = (x) => round(x * 100) / 100, r3 = (x) => round(x * 1e3) / 1e3, r4 = (x) => round(x * 1e4) / 1e4;
  const clamp = (x, lo, hi) => max(lo, min(hi, x)), clip = (x) => clamp(round(x), 1, MAX_C), sig = (z) => 1 / (1 + exp(-clamp(z, -20, 20)));
  const zeros = (n) => Array(n).fill(0), arr = (n, f) => Array.from({ length: n }, f), dot = (a, b) => a.reduce((s, v, i) => s + v * b[i], 0), sum = (a) => a.reduce((s, v) => s + v, 0);
  const lTvl = (v) => ln(max(1, v) / TVL_S), lAge = (d) => ln(1 + d / 365), g7Val = (r, lo, hi) => (Number.isFinite(r.change_7d) ? clamp(r.change_7d, lo, hi) / 100 : 0);
  const aYr = (r, m) => (r.age_days == null ? m : max(0.05, r.age_days / 365.25));
  const ageDays = (a, l) => { if (!l || typeof l !== 'string') return null; const x = Date.parse(a.slice(0, 10) + 'T00:00:00Z'), y = Date.parse(l.slice(0, 10) + 'T00:00:00Z'); return Number.isFinite(x) && Number.isFinite(y) ? max(0, floor((x - y) / 86400000)) : null; };
  function fnv1a32(s) { let h = 0x811c9dc5; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; } return h.toString(16).padStart(8, '0'); }
  const makeRng = (a) => () => { a = (a + 0x6d2b79f5) >>> 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const noiseZ = (s) => sqrt(-2 * ln((parseInt(fnv1a32('nz1:' + s), 16) + 1) / 4294967297)) * Math.cos(2 * Math.PI * (parseInt(fnv1a32('nz2:' + s), 16) + 1) / 4294967297);
  const quantile = (s, q) => { if (!s.length) return 0; const p = (s.length - 1) * q, lo = floor(p), hi = ceil(p); return lo === hi ? s[lo] : s[lo] + (s[hi] - s[lo]) * (p - lo); };
  const median = (a) => quantile(a.slice().sort((x, y) => x - y), 0.5), stdDev = (a) => { const m = sum(a) / a.length; return sqrt(sum(a.map((v) => (v - m) * (v - m))) / max(1, a.length - 1)); };
  const spSt = (id, lk, bs, ns) => (id === lk ? 'locked' : id === bs ? 'baseline' : ns ? 'noise_control' : 'tested');

  function solveLinear(A, b) {
    const n = b.length, M = A.map((r, i) => r.concat(b[i]));
    for (let c = 0; c < n; c++) {
      let pv = c; for (let r = c + 1; r < n; r++) if (abs(M[r][c]) > abs(M[pv][c])) pv = r;
      [M[c], M[pv]] = [M[pv], M[c]];
      const d = abs(M[c][c]) < 1e-12 ? 1e-12 : M[c][c];
      for (let j = c; j <= n; j++) M[c][j] /= d;
      for (let r = 0; r < n; r++) if (r !== c) { const f = M[r][c]; for (let j = c; j <= n; j++) M[r][j] -= f * M[c][j]; }
    }
    return M.map((r) => r[n]);
  }
  function fitHuberRidge(X, y, pens, init) {
    const n = y.length, p = X[0].length, w = Array(n).fill(1); let beta = init ? init.slice() : zeros(p);
    for (let it = 0; it < 40; it++) {
      const A = pens.map((v, j) => pens.map((_, k) => (j === k ? v : 0))), b = zeros(p);
      for (let i = 0; i < n; i++) for (let r = 0; r < p; r++) { const wx = w[i] * X[i][r]; b[r] += wx * y[i]; for (let c = 0; c < p; c++) A[r][c] += wx * X[i][c]; }
      const nx = solveLinear(A, b); let df = 0; for (let k = 0; k < p; k++) df = max(df, abs(nx[k] - beta[k])); beta = nx;
      for (let i = 0; i < n; i++) { const ar = abs(y[i] - dot(X[i], beta)); w[i] = ar <= HUB_D ? 1 : HUB_D / max(ar, 1e-12); }
      if (df < 1e-10) break;
    }
    return beta;
  }
  function fitLogReg(X, y, lam, init) {
    const n = y.length, d = X[0].length, w = init ? init.slice() : zeros(d);
    for (let it = 0; it < 30; it++) {
      const g = zeros(d), H = arr(d, (_, j) => arr(d, (_, k) => (j === k ? (j ? lam : 1e-6) : 0)));
      for (let i = 0; i < n; i++) { const p = sig(dot(X[i], w)), wt = p * (1 - p) + 1e-6, df = p - y[i]; for (let r = 0; r < d; r++) { g[r] += X[i][r] * df; for (let c = 0; c < d; c++) H[r][c] += X[i][r] * wt * X[i][c]; } }
      for (let j = 1; j < d; j++) g[j] += lam * w[j];
      const st = solveLinear(H, g); let md = 0; for (let j = 0; j < d; j++) { w[j] -= st[j]; md = max(md, abs(st[j])); }
      if (md < 1e-9) break;
    }
    return w;
  }

  const MODEL_SPECS = [['M0', 'Flat median', 0, 0, 0, 0, 0], ['M1', 'Huber log-TVL', 1, 0, 0, 0, 0], ['M1_noise', 'M1+noise', 1, 0, 0, 0, 1], ['M2_t16', 'M1+cat', 1, 16, 0, 0, 0], ['M3', 'M2+7d', 1, 16, 1, 0, 0], ['M4', 'M2+age', 1, 16, 0, 1, 0]].map(([id, label, s, tau, g, a, n]) => ({ id, label, s, tau, g, a, n }));
  const LAUNCH_SPECS = [['L0_const', 'Base rate', ''], ['L_noise', 'Noise', 'n'], ['L1_age', 'Age', 'a'], ['L4_age_tvl', 'Age+TVL', 'at'], ['L5_age_tvl_g7', 'Age+TVL+7d', 'atg'], ['L5_noise', 'L5+noise', 'atgn']].map(([id, label, cols]) => ({ id, label, cols: cols.split('') }));

  function fitModelSpec(train, sp) {
    const y = train.map((r) => ln(r.mcap_usd));
    if (!sp.s) return { id: sp.id, mode: 'median', medLogMult: median(train.map((r, i) => y[i] - ln(r.tvl_usd))), coef: {}, catEffects: {} };
    const gv = train.filter((r) => Number.isFinite(r.change_7d)).map((r) => r.change_7d).sort((a, b) => a - b), gLo = gv.length ? quantile(gv, 0.05) : -50, gHi = gv.length ? quantile(gv, 0.95) : 100;
    const av = train.filter((r) => r.age_days != null).map((r) => lAge(r.age_days)), aMean = av.length ? sum(av) / av.length : 0;
    const names = ['intercept', 'log_tvl_100m'], pens = [0, 1];
    if (sp.g) { names.push('growth_7d'); pens.push(4); }
    if (sp.a) { names.push('log_age', 'age_missing'); pens.push(4, 4); }
    if (sp.n) { names.push('noise'); pens.push(4); }
    const X = train.map((r) => { const row = [1, ln(r.tvl_usd / TVL_S)]; if (sp.g) row.push(g7Val(r, gLo, gHi)); if (sp.a) row.push(r.age_days == null ? 0 : lAge(r.age_days) - aMean, r.age_days == null ? 1 : 0); if (sp.n) row.push(noiseZ(r.slug)); return row; });
    const beta = fitHuberRidge(X, y, pens), coef = Object.fromEntries(names.map((k, i) => [k, beta[i]])), catEffects = {};
    if (sp.tau) { const byC = {}; train.forEach((r, i) => { if (r.category) (byC[r.category] = byC[r.category] || []).push(clamp(y[i] - dot(X[i], beta), -2.5, 2.5)); }); Object.keys(byC).sort(cmp).forEach((cat) => { const a = byC[cat]; catEffects[cat] = (sum(a) / a.length) * (a.length / (a.length + sp.tau)); }); }
    return { id: sp.id, mode: 'huber', coef, catEffects, gLo, gHi, aMean };
  }
  function predictLog(m, r) {
    if (m.mode === 'median') return ln(r.tvl_usd) + m.medLogMult;
    const c = m.coef; let v = c.intercept + c.log_tvl_100m * lTvl(r.tvl_usd);
    if (c.growth_7d !== undefined) v += c.growth_7d * g7Val(r, m.gLo, m.gHi);
    if (c.log_age !== undefined) v += r.age_days == null ? c.age_missing : c.log_age * (lAge(r.age_days) - m.aMean);
    if (c.noise !== undefined) v += c.noise * noiseZ(r.slug);
    if (r.category && m.catEffects[r.category] !== undefined) v += m.catEffects[r.category];
    return v;
  }
  const evalMetrics = (pr, act) => { const ae = act.map((y, i) => abs(pr[i] - y)), m = median(ae); return { n: act.length, med_ale: r4(m), miss_x: r2(exp(m)), within_3x: r3(ae.filter((a) => a <= ln(3)).length / act.length) }; };
  const assignFolds = (rows, k, salt) => { const tag = salt ? salt + ':' : null, fams = [...new Set(rows.map((r) => r.family_id))].sort((a, b) => (tag ? cmp(fnv1a32(tag + a), fnv1a32(tag + b)) : 0) || cmp(a, b)), fm = Object.fromEntries(fams.map((f, i) => [f, i % k])); return Object.fromEntries(rows.map((r) => [r.slug, fm[r.family_id]])); };
  const byF = (rows, fm, f, eq) => rows.filter((r) => (fm[r.slug] === f) === eq);
  const kfoldPred = (rows, fm, k, fit, pr) => { const out = Array(rows.length); for (let f = 0; f < k; f++) { const m = fit(byF(rows, fm, f, false)); rows.forEach((r, i) => { if (fm[r.slug] === f) out[i] = pr(m, r); }); } return out; };
  function disjointM1Calibration(peers, fm) {
    const m1 = MODEL_SPECS[1], folds = []; let hit50 = 0, hit80 = 0;
    for (let f = 0; f < 5; f++) {
      const tr = byF(peers, fm, f, false), te = byF(peers, fm, f, true);
      const inP = kfoldPred(tr, assignFolds(tr, 4, 'inner-cal-v3'), 4, (d) => fitModelSpec(d, m1), predictLog), sIn = tr.map((r, j) => ln(r.mcap_usd) - inP[j]).sort((a, b) => a - b), q = [0.1, 0.25, 0.75, 0.9].map((p) => quantile(sIn, p)), mOut = fitModelSpec(tr, m1);
      let fh50 = 0, fh80 = 0;
      te.forEach((r) => { const e = ln(r.mcap_usd) - predictLog(mOut, r); if (e >= q[1] && e <= q[2]) { hit50++; fh50++; } if (e >= q[0] && e <= q[3]) { hit80++; fh80++; } });
      folds.push({ fold: f, coef: mOut.coef, q, hit50: fh50, hit80: fh80 });
    }
    return { hit50, hit80, cov50: r3(hit50 / peers.length), cov80: r3(hit80 / peers.length), folds };
  }
  function evaluateLadder(peers) {
    const fm = assignFolds(peers, 5, 'fold-v1'), act = peers.map((r) => ln(r.mcap_usd)), isR = (r) => Boolean(r.listed_at && r.listed_at >= REC_CUT), older = peers.filter((r) => !isR(r)), recent = peers.filter(isR), recAct = recent.map((r) => ln(r.mcap_usd)), ladder = [], fullFits = {}, m1Res = [];
    for (const sp of MODEL_SPECS) {
      const cvP = kfoldPred(peers, fm, 5, (d) => fitModelSpec(d, sp), predictLog), looP = peers.map((r, i) => predictLog(fitModelSpec(peers.filter((_, j) => j !== i), sp), r)), strP = recent.map((r) => predictLog(fitModelSpec(older, sp), r));
      fullFits[sp.id] = fitModelSpec(peers, sp); if (sp.id === 'M1') peers.forEach((_, i) => m1Res.push(act[i] - cvP[i]));
      ladder.push({ id: sp.id, label: sp.label, status: spSt(sp.id, 'M1', 'M0', sp.n), cv5: evalMetrics(cvP, act), loo: evalMetrics(looP, act), recent: evalMetrics(strP, recAct) });
    }
    const sRes = m1Res.slice().sort((a, b) => a - b), [mult_p10, mult_p25, mult_p75, mult_p90] = [0.1, 0.25, 0.75, 0.9].map((p) => r2(exp(quantile(sRes, p)))), disj = disjointM1Calibration(peers, fm); let leak_pass_folds = 0;
    for (let f = 0; f < 5; f++) { const mc = disjointM1Calibration(peers.map((r) => (fm[r.slug] === f ? { ...r, mcap_usd: r.mcap_usd * 10 } : r)), fm), bf = disj.folds[f], mf = mc.folds[f]; if (jstr(bf.coef) === jstr(mf.coef) && jstr(bf.q) === jstr(mf.q) && (bf.hit50 !== mf.hit50 || bf.hit80 !== mf.hit80)) leak_pass_folds++; }
    const baseSlope = fullFits.M1.coef.log_tvl_100m; let domPeer = { slug: '', delta: 0 };
    peers.forEach((p, i) => { const d = fitModelSpec(peers.filter((_, j) => j !== i), MODEL_SPECS[1]).coef.log_tvl_100m - baseSlope; if (abs(d) > abs(domPeer.delta)) domPeer = { slug: p.slug, delta: r3(d) }; });
    return { ladder, fullFits, domPeer, leak_pass_folds, spread: { n: peers.length, mult_p10, mult_p25, mult_p75, mult_p90, ...disj } };
  }
  const launchFeats = (r, cols) => [1].concat(cols.map((c) => c === 'a' ? ln(r.age_yr) : c === 't' ? lTvl(r.tvl_usd) : c === 'g' ? g7Val(r, -50, 100) : noiseZ(r.slug)));
  const evalProb = (pr, ys) => { let b = 0, ll = 0; ys.forEach((y, i) => { const p = clamp(pr[i], 1e-6, 1 - 1e-6); b += (p - y) * (p - y); ll -= y * ln(p) + (1 - y) * ln(1 - p); }); return { brier: r4(b / ys.length), logloss: r4(ll / ys.length) }; };
  function evaluateLaunchOdds(entries) {
    const valid = entries.filter((e) => e.primary_state !== EX && e.age_days != null).map(({ slug, family_id, tvl_usd, change_7d, listed_at, age_days, primary_state }) => ({ slug, family_id, tvl_usd, change_7d, listed_at, age_yr: max(0.05, age_days / 365.25), y: primary_state === PP || primary_state === TO ? 1 : 0 }));
    const fm = assignFolds(valid, 5, null), cut = valid.map((r) => r.listed_at).sort(cmp)[floor(0.7 * valid.length)], trT = valid.filter((r) => r.listed_at < cut), teT = valid.filter((r) => r.listed_at >= cut), ysAll = valid.map((r) => r.y), ysT = teT.map((r) => r.y), ladder = [];
    let coef = null;
    for (const sp of LAUNCH_SPECS) {
      const fit = (d) => fitLogReg(d.map((r) => launchFeats(r, sp.cols)), d.map((r) => r.y), 1), pr = (w, r) => sig(dot(launchFeats(r, sp.cols), w)), cvP = kfoldPred(valid, fm, 5, fit, pr), wT = fit(trT), tP = teT.map((r) => pr(wT, r)), wF = fit(valid);
      if (sp.id === 'L5_age_tvl_g7') coef = { intercept: wF[0], log_age: wF[1], log_tvl: wF[2], g7: wF[3] };
      ladder.push({ id: sp.id, label: sp.label, status: spSt(sp.id, 'L5_age_tvl_g7', 'L0_const', sp.cols.includes('n')), cv5: evalProb(cvP, ysAll), temporal: evalProb(tP, ysT) });
    }
    return { n_train: valid.length, cut, med_age: r4(median(valid.filter((r) => !r.y).map((r) => r.age_yr))), coef, ladder, _v: valid };
  }
  function predictLaunchOdds(lf, row, hM, g7W) {
    const H = (hM || 12) / 12, aY = aYr(row, lf.med_age), c = lf.coef, b = c.intercept + c.log_tvl * lTvl(row.tvl_usd) + (g7W !== undefined ? g7W : c.g7) * g7Val(row, -50, 100), f0 = sig(b + c.log_age * ln(aY)), f1 = sig(b + c.log_age * ln(aY + H));
    return { p: r4(clamp((f1 - f0) / max(1e-6, 1 - f0), 0.01, 0.95)), f0: r4(f0), f1: r4(f1), age_yr: r2(aY) };
  }
  function runBootstrap(peers, vL, rows, m1C, lf, B) {
    const rng = makeRng(0x517cc1b7), nP = peers.length, nL = vL.length, nR = rows.length, Xp = peers.map((p) => [1, ln(p.tvl_usd / TVL_S)]), yp = peers.map((p) => ln(p.mcap_usd)), Xl = vL.map((v) => [1, ln(v.age_yr), lTvl(v.tvl_usd), g7Val(v, -50, 100)]), yl = vL.map((v) => v.y);
    const iM = [m1C.intercept, m1C.log_tvl_100m], iL = [lf.coef.intercept, lf.coef.log_age, lf.coef.log_tvl, lf.coef.g7], rF = rows.map((r) => { const a = aYr(r, lf.med_age); return [r.slug, lTvl(r.tvl_usd), ln(a), ln(a + 1), g7Val(r, -50, 100)]; });
    const mI = [], mS = [], lA = [], lT = [], lG = [], rkM = arr(nR, () => []);
    for (let b = 0; b < B; b++) {
      const bXp = Array(nP), bYp = Array(nP), bXl = Array(nL), bYl = Array(nL);
      for (let i = 0; i < nP; i++) { const k = floor(rng() * nP); bXp[i] = Xp[k]; bYp[i] = yp[k]; }
      for (let i = 0; i < nL; i++) { const k = floor(rng() * nL); bXl[i] = Xl[k]; bYl[i] = yl[k]; }
      const bm = fitHuberRidge(bXp, bYp, [0, 1], iM), bl = fitLogReg(bXl, bYl, 1, iL), sc = Array(nR);
      mI.push(bm[0]); mS.push(bm[1]); lA.push(bl[1]); lT.push(bl[2]); lG.push(bl[3]);
      for (let i = 0; i < nR; i++) { const f = rF[i], base = bl[0] + bl[2] * f[1] + bl[3] * f[4], f0 = sig(base + bl[1] * f[2]), f1 = sig(base + bl[1] * f[3]); sc[i] = [i, clip(exp(bm[0] + bm[1] * f[1]) * clamp((f1 - f0) / max(1e-6, 1 - f0), 0.01, 0.95)), f[0]]; }
      sc.sort((a, b2) => (b2[1] - a[1]) || cmp(a[2], b2[2]));
      for (let r = 0; r < nR; r++) rkM[sc[r][0]].push(r + 1);
    }
    const sh = (a, pos) => round((a.filter((v) => (pos ? v > 0 : v < 0)).length / B) * 100);
    rows.forEach((r, i) => { const s = rkM[i].sort((a, b) => a - b); r.rank_lo = round(quantile(s, 0.1)); r.rank_hi = round(quantile(s, 0.9)); });
    return { B, m1: { i_se: r3(stdDev(mI)), t_se: r3(stdDev(mS)), t_sh: sh(mS, 1) }, l5: { a_se: r3(stdDev(lA)), a_sh: sh(lA, 1), t_se: r3(stdDev(lT)), t_sh: sh(lT, 1), g_se: r3(stdDev(lG)), g_sh: sh(lG, 0) } };
  }
  function classifyProtocols(snap, cat) {
    const wl = new Set(snap.watchlist), { exclusions: excl = {}, families: fams = {}, flags = {} } = cat || {}, counts = { [WL]: 0, [ADD]: 0, [PP]: 0, [TO]: 0, [EX]: 0 }, entries = [], peers = [];
    for (const p of snap.protocols) {
      const isWl = wl.has(p.slug), hasTok = p.gecko_id !== null || p.symbol !== null, ab = p.tvl_usd >= snap.floor_usd; let fam = fams[p.slug] || p.gecko_id || p.slug;
      const [st, ruleId, reason] = isWl ? [WL, 'WL_REQUIRED', 'Watchlist.']
        : hasTok ? (p.mcap_usd > 0 && p.tvl_usd > 0 && p.gecko_id !== null ? (EXCL_CATS.has(p.category) ? [TO, 'PEER_EXCL_CAT', 'Excl.'] : NON_COMP[p.slug] ? [TO, NON_COMP[p.slug], 'Non-gov.'] : [PP, 'PEER_ELIGIBLE', 'Peer.']) : [TO, 'TOKEN_UNPRICED', 'No mcap.'])
        : EXCL_CATS.has(p.category) ? [EX, 'EXCL_CAT', 'Excl.'] : VER_RE.test(p.name) ? [EX, 'EXCL_VERSIONED', 'Versioned.'] : WRAP_RE.test(p.name) ? [EX, 'EXCL_WRAPPED_STAKED', 'Wrapped.'] : EXCH_RE.test(p.name) ? [EX, 'EXCL_EXCHANGE', 'Exchange.']
        : excl[p.slug] ? (fam = excl[p.slug].family_id || fam, [EX, excl[p.slug].rule_id, excl[p.slug].reason])
        : [ADD, ab ? 'CAND_ABOVE_FLOOR_CLEAN' : 'CAND_BELOW_FLOOR_CLEAN', ab ? 'Above-floor.' : 'Early.'];
      counts[st]++;
      const fl = flags[p.slug] || (p.category === 'Risk Curators' && !hasTok ? { flag: 'institutional_curator', ambiguity: false, note: 'Curator TVL overlaps host protocols.' } : { flag: 'clean', ambiguity: false, note: null });
      const rec = { ...p, age_days: ageDays(snap.as_of, p.listed_at), watchlist: isWl, primary_state: st, rule_id: ruleId, family_id: fam, status_flag: fl.flag, ambiguity: Boolean(fl.ambiguity), entity_note: fl.note, reason };
      entries.push(rec); if (st === PP) peers.push(rec);
    }
    return { entries, peers, peer_families: new Set(peers.map((p) => p.family_id)).size, counts };
  }
  const nearestPeers = (row, peers, lim) => { const lt = ln(max(1, row.tvl_usd)), d = (p) => abs(ln(p.tvl_usd) - lt) + (p.category === row.category ? 0 : 1.1); return peers.slice().sort((a, b) => d(a) - d(b) || cmp(a.slug, b.slug)).slice(0, lim || 5).map(({ name, symbol, category, tvl_usd, mcap_usd }) => ({ name, symbol, category, tvl_usd, mcap_usd, mult: r3(mcap_usd / tvl_usd) })); };
  function computeDollarEcon(r, rt, econ, bT) {
    const e = econ || DEFAULT_ECON, D = max(1, +e.ticket || 5000), dr = max(0, +e.dropPct || 0) / 100, tb = max(0, +e.tbillPct || 0) / 100, wk = max(1, +e.weeks || 12);
    const isRO = !rt || rt.route_type === RO || Boolean(r.ambiguity) || rt.incentive_status === 'closed' || rt.incentive_status === 'unavailable', ok = !isRO;
    const sh = D / max(r.tvl_usd, D), ev = r.implied_value_usd, gr = ok ? ev * dr * sh : 0, fxC = ok ? (rt.gas_usd || 0) + (rt.bridge_fee_usd || 0) : 0, slR = ok ? (rt.slippage_bps || 0) / 1e4 : 0;
    const slU = D * slR, expC = ok ? fxC + slU : 0, tbU = D * tb * (wk / 52), tot = expC + tbU, net = ok ? gr - tot : -tbU, hrs = max(15, r.active_min || 25) / 60, nph = ok ? net / hrs : null;
    const verdict = ok && net > 0 ? (nph >= 25 ? 'farm' : 'marginal') : 'skip', mpd = ok ? (ev * dr / max(r.tvl_usd, 1)) - slR - tb * (wk / 52) : -1;
    return { ticket: D, weeks: wk, is_ro: isRO, sh, gross: r2(gr), slip_usd: r2(slU), explicit: r2(expC), tbill: r2(tbU), total_cost: r2(tot), net: r2(net), nph: ok ? r2(nph) : null, verdict, be_drop: ok && ev > 0 ? r2((tot / (ev * sh)) * 100) : null, min_tkt: ok && mpd > 0 ? ceil(fxC / mpd) : null, min_farm: ok && mpd > 0 ? ceil((fxC + 25 * hrs) / mpd) : null, exit_fix: ok && tot > 0 && dr > 0 ? round((ev * dr * D) / tot) : null, exit_m1: ok && tot > 0 && gr > 0 ? round(r.tvl_usd * pow(gr / tot, 1 / max(0.05, 1 - (bT || 0.4153)))) : null };
  }
  function applyScores(base, cc, lo, sp, rt, econ, bT) {
    const tmp = { ...base, implied_value_usd: clip(cc * lo.p), cond_cap_usd: cc, launch_odds_12m: lo.p, launch_detail: lo, p25_usd: clip(cc * sp.mult_p25), p75_usd: clip(cc * sp.mult_p75), p10_usd: clip(cc * sp.mult_p10), p90_usd: clip(cc * sp.mult_p90) }, dc = computeDollarEcon(tmp, rt, econ || DEFAULT_ECON, bT);
    return { ...tmp, farm_verdict: dc.verdict, default_net_usd: dc.net, default_net_per_hr: dc.nph };
  }
  const boardFingerprint = (rows) => fnv1a32(rows.map((r) => `${r.rank}:${r.slug}:${r.implied_value_usd}:${r.cond_cap_usd}:${r.launch_odds_12m}:${r.farm_steps ? r.farm_steps.length : 4}`).join('|'));
  function buildRadar(snap, cat) {
    const { as_of, source, floor_usd, protocols, watchlist } = snap, cen = classifyProtocols(snap, cat), ev = evaluateLadder(cen.peers), lf = evaluateLaunchOdds(cen.entries), locked = ev.fullFits.M1, rMap = (cat && cat.routes) || {};
    const scored = cen.entries.filter((e) => e.primary_state === WL || e.primary_state === ADD).map((e) => {
      const { mcap_usd: _m, gecko_id: _g, symbol: _s, reason: _rs, ...keep } = e, rt = rMap[e.slug] || null;
      return applyScores({ ...keep, route_type: rt ? rt.route_type : RO, evidence_level: rt ? rt.evidence_level : RO, incentive_status: rt ? rt.incentive_status : 'unconfirmed', active_min: rt ? rt.active_min : 25 }, clip(exp(predictLog(locked, e))), predictLaunchOdds(lf, e, 12), ev.spread, rt, DEFAULT_ECON, locked.coef.log_tvl_100m);
    });
    scored.sort((a, b) => (b.implied_value_usd - a.implied_value_usd) || cmp(a.slug, b.slug));
    let totEv = 0; scored.forEach((r, i) => { r.rank = i + 1; totEv += r.implied_value_usd; });
    const boot = runBootstrap(cen.peers, lf._v, scored, locked.coef, lf, BOOT_B); delete lf._v;
    return { as_of, source, floor_usd, total_protocols: protocols.length, watchlist_count: watchlist.length, peer_families: cen.peer_families, census_counts: cen.counts, locked_model: locked, launch_model: lf, bootstrap: boot, validation: ev, board_total_implied_usd: totEv, fingerprint: boardFingerprint(scored), rows: scored, peers: cen.peers, census_entries: cen.entries };
  }
  function simulateSandbox(rec, cat, sb, econ) {
    const c = rec.locked_model.coef, lf = rec.launch_model, sp = rec.validation.spread, rMap = (cat && cat.routes) || {}, mult = max(0.1, 1 + (+sb.shockPct || 0) / 100);
    const out = rec.rows.map((r) => applyScores(r, clip(exp(c.intercept + sb.tvlSlope * lTvl(r.tvl_usd)) * mult), predictLaunchOdds(lf, r, sb.horizonM, sb.g7Weight), sp, rMap[r.slug] || null, econ || DEFAULT_ECON, sb.tvlSlope));
    out.sort((a, b) => (b.implied_value_usd - a.implied_value_usd) || cmp(a.slug, b.slug)); out.forEach((r, i) => { r.sim_rank = i + 1; }); return out;
  }
  function verifyIntegrity(rows, snap, cat, expFp) {
    const { protocols, watchlist } = snap, rec = buildRadar(snap, cat), cSum = sum(Object.values(rec.census_counts)), slugs = new Set(rows.map((r) => r.slug)), wlHit = watchlist.filter((s) => slugs.has(s)).length;
    let mono = rows.length >= 100, sumSer = 0;
    rows.forEach((r, i) => { sumSer += r.implied_value_usd; if (r.rank !== i + 1 || (i > 0 && r.implied_value_usd > rows[i - 1].implied_value_usd)) mono = false; });
    const fp = boardFingerprint(rows), cBy = Object.fromEntries(rec.validation.ladder.map((m) => [m.id, m])), lBy = Object.fromEntries(rec.launch_model.ladder.map((m) => [m.id, m])), l5 = lBy.L5_age_tvl_g7.cv5, l0 = lBy.L0_const.cv5;
    const liveOk = cBy.M1.cv5.med_ale < cBy.M0.cv5.med_ale && rec.validation.leak_pass_folds === 5 && l5.brier < l0.brier && l5.brier < lBy.L_noise.cv5.brier && l5.logloss < l0.logloss;
    return { ok: cSum === protocols.length && wlHit === watchlist.length && mono && fp === expFp && fp === rec.fingerprint && rows.length === rec.rows.length && sumSer === rec.board_total_implied_usd && liveOk, raw: protocols.length, cSum, nRows: rows.length, wlHit, wlTot: watchlist.length, totEv: sumSer, actual_fingerprint: fp, expFp, recFp: rec.fingerprint, rec };
  }
  const api = { VERSION: 'exp-val-v5', DEFAULT_ECON, assignFolds, predictLog, disjointM1Calibration, nearestPeers, computeDollarEcon, simulateSandbox, buildRadar, verifyIntegrity };
  if (typeof module === 'object' && module.exports) module.exports = api;
  root.RadarEngine = api;
})(typeof globalThis !== 'undefined' ? globalThis : window);
