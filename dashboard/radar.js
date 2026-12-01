/* Token Radar v4 pure-JS engine (Node 22 + browser file://, zero deps, offline, deterministic).
 * 5-state census, Huber-Ridge M1 Cap, Ridge-Logistic L5 Launch Odds & Expected Value, live CV5,
 * temporal split, noise controls, leakage-checked calibration, sandbox, farm verdicts, and seal.
 */
(function (root) {
  'use strict';
  const TVL_S = 1e8, HUB_D = 1.35, REC_CUT = '2025-06-01', MAX_C = 1e14;
  const WL = 'ranked_watchlist', ADD = 'ranked_additional', PP = 'peer_priced', TO = 'token_other', EX = 'excluded_non_token', RO = 'research_only', VP = 'verified_primary';
  const VER_RE = /\s(V\d+(\.\d+)?|v\d+(\.\d+)?|\d+\.\d+)$/, WRAP_RE = /\b(wrapped|staked|staking)\b/i;
  const EXCH_RE = /^(Binance|Coinbase|Bybit|Kraken|Bitget|OKX|Bitfinex|Gemini)\b/i;
  const EXCL_CATS = new Set(['Bridge', 'Canonical Bridge', 'Liquid Staking', 'Liquid Restaking', 'Restaked BTC', 'CEX']);
  const NON_COMP = { 'astar-dapps-staking': 'PEER_EXCL_CHAIN', sdai: 'PEER_EXCL_RECEIPT', stusdt: 'PEER_EXCL_RECEIPT', 'looped-hype': 'PEER_EXCL_RECEIPT', 'uranium.io': 'PEER_EXCL_COMMODITY' };

  const { abs, exp, log: ln, max, min, round } = Math;
  const cmp = (a, b) => (a < b ? -1 : a > b ? 1 : 0);
  const r2 = (x) => round(x * 100) / 100, r4 = (x) => round(x * 1e4) / 1e4;
  const clamp = (x, lo, hi) => max(lo, min(hi, x)), clip = (x) => clamp(round(x), 1, MAX_C);
  const sig = (z) => 1 / (1 + exp(-clamp(z, -20, 20)));
  const dot = (a, b) => a.reduce((s, v, i) => s + v * b[i], 0), sum = (a) => a.reduce((s, v) => s + v, 0);
  const g7Val = (r, lo, hi) => (Number.isFinite(r.change_7d) ? clamp(r.change_7d, lo, hi) / 100 : 0);

  function ageDays(asOf, listed) {
    if (!listed || typeof listed !== 'string') return null;
    const a = Date.parse(asOf.slice(0, 10) + 'T00:00:00Z'), b = Date.parse(listed.slice(0, 10) + 'T00:00:00Z');
    return Number.isFinite(a) && Number.isFinite(b) ? max(0, Math.floor((a - b) / 86400000)) : null;
  }

  function fnv1a32(s) {
    let h = 0x811c9dc5;
    for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; }
    return h.toString(16).padStart(8, '0');
  }

  function noiseZ(slug) {
    const u1 = (parseInt(fnv1a32('nz1:' + slug), 16) + 1) / 4294967297;
    const u2 = (parseInt(fnv1a32('nz2:' + slug), 16) + 1) / 4294967297;
    return Math.sqrt(-2 * ln(u1)) * Math.cos(2 * Math.PI * u2);
  }

  function quantile(sorted, q) {
    if (!sorted.length) return 0;
    const pos = (sorted.length - 1) * q, lo = Math.floor(pos), hi = Math.ceil(pos);
    return lo === hi ? sorted[lo] : sorted[lo] + (sorted[hi] - sorted[lo]) * (pos - lo);
  }
  const median = (a) => quantile(a.slice().sort((x, y) => x - y), 0.5);

  function solveLinear(A, b) {
    const n = b.length, M = A.map((row, i) => row.concat(b[i]));
    for (let c = 0; c < n; c++) {
      let piv = c;
      for (let r = c + 1; r < n; r++) if (abs(M[r][c]) > abs(M[piv][c])) piv = r;
      [M[c], M[piv]] = [M[piv], M[c]];
      const d = abs(M[c][c]) < 1e-12 ? 1e-12 : M[c][c];
      for (let j = c; j <= n; j++) M[c][j] /= d;
      for (let r = 0; r < n; r++) if (r !== c) { const f = M[r][c]; for (let j = c; j <= n; j++) M[r][j] -= f * M[c][j]; }
    }
    return M.map((row) => row[n]);
  }

  function fitHuberRidge(X, y, pens) {
    const n = y.length, p = X[0].length, w = Array(n).fill(1);
    let beta = Array(p).fill(0);
    for (let it = 0; it < 40; it++) {
      const A = pens.map((v, j) => pens.map((_, k) => (j === k ? v : 0))), b = Array(p).fill(0);
      for (let i = 0; i < n; i++) for (let r = 0; r < p; r++) {
        const wx = w[i] * X[i][r]; b[r] += wx * y[i];
        for (let c = 0; c < p; c++) A[r][c] += wx * X[i][c];
      }
      const next = solveLinear(A, b);
      let diff = 0;
      for (let k = 0; k < p; k++) diff = max(diff, abs(next[k] - beta[k]));
      beta = next;
      for (let i = 0; i < n; i++) { const ar = abs(y[i] - dot(X[i], beta)); w[i] = ar <= HUB_D ? 1 : HUB_D / max(ar, 1e-12); }
      if (diff < 1e-10) break;
    }
    return beta;
  }

  function fitLogReg(X, y, lam) {
    const n = y.length, d = X[0].length, w = Array(d).fill(0);
    for (let it = 0; it < 30; it++) {
      const g = Array(d).fill(0), H = Array.from({ length: d }, (_, j) => Array.from({ length: d }, (_, k) => (j === k ? (j ? lam : 1e-6) : 0)));
      for (let i = 0; i < n; i++) {
        const p = sig(dot(X[i], w)), wt = p * (1 - p) + 1e-6, df = p - y[i];
        for (let r = 0; r < d; r++) { g[r] += X[i][r] * df; for (let c = 0; c < d; c++) H[r][c] += X[i][r] * wt * X[i][c]; }
      }
      for (let j = 1; j < d; j++) g[j] += lam * w[j];
      const step = solveLinear(H, g);
      let md = 0;
      for (let j = 0; j < d; j++) { w[j] -= step[j]; md = max(md, abs(step[j])); }
      if (md < 1e-9) break;
    }
    return w;
  }

  const MODEL_SPECS = [
    ['M0', 'Flat median Cap/TVL', 0, 0, 0, 0, 0], ['M1', 'Huber log-linear TVL', 1, 0, 0, 0, 0],
    ['M1_noise', 'M1 + noise control', 1, 0, 0, 0, 1], ['M2_t16', 'M1 + category (tau=16)', 1, 16, 0, 0, 0],
    ['M3', 'M2 + clipped 7d', 1, 16, 1, 0, 0], ['M4', 'M2 + age & missing', 1, 16, 0, 1, 0]
  ].map(([id, label, s, tau, g, a, n]) => ({ id, label, s, tau, g, a, n }));

  const LAUNCH_SPECS = [
    ['L0_const', 'Constant base rate', []], ['L_noise', 'Noise control', ['noise']],
    ['L1_age', 'Log age', ['log_age']], ['L4_age_tvl', 'Age + log TVL', ['log_age', 'log_tvl']],
    ['L5_age_tvl_g7', 'Age + TVL + clamped 7d', ['log_age', 'log_tvl', 'g7']], ['L5_noise', 'L5 + noise control', ['log_age', 'log_tvl', 'g7', 'noise']]
  ].map(([id, label, cols]) => ({ id, label, cols }));

  function fitModelSpec(train, sp) {
    const y = train.map((r) => ln(r.mcap_usd));
    if (!sp.s) return { id: sp.id, mode: 'median', medLogMult: median(train.map((r, i) => y[i] - ln(r.tvl_usd))), coef: {}, catEffects: {} };
    const gv = train.filter((r) => Number.isFinite(r.change_7d)).map((r) => r.change_7d).sort((a, b) => a - b);
    const gLo = gv.length ? quantile(gv, 0.05) : -50, gHi = gv.length ? quantile(gv, 0.95) : 100;
    const av = train.filter((r) => r.age_days !== null).map((r) => ln(1 + r.age_days / 365)), aMean = av.length ? sum(av) / av.length : 0;
    const names = ['intercept', 'log_tvl_100m'], pens = [0, 1];
    if (sp.g) { names.push('growth_7d'); pens.push(4); }
    if (sp.a) { names.push('log_age', 'age_missing'); pens.push(4, 4); }
    if (sp.n) { names.push('noise'); pens.push(4); }
    const X = train.map((r) => {
      const row = [1, ln(r.tvl_usd / TVL_S)];
      if (sp.g) row.push(g7Val(r, gLo, gHi));
      if (sp.a) row.push(r.age_days === null ? 0 : ln(1 + r.age_days / 365) - aMean, r.age_days === null ? 1 : 0);
      if (sp.n) row.push(noiseZ(r.slug));
      return row;
    });
    const beta = fitHuberRidge(X, y, pens), coef = Object.fromEntries(names.map((k, i) => [k, beta[i]])), catEffects = {};
    if (sp.tau) {
      const byC = {};
      train.forEach((r, i) => { if (r.category) (byC[r.category] = byC[r.category] || []).push(clamp(y[i] - dot(X[i], beta), -2.5, 2.5)); });
      Object.keys(byC).sort(cmp).forEach((cat) => { const a = byC[cat]; catEffects[cat] = (sum(a) / a.length) * (a.length / (a.length + sp.tau)); });
    }
    return { id: sp.id, mode: 'huber', coef, catEffects, gLo, gHi, aMean };
  }

  function predictLog(m, r) {
    if (m.mode === 'median') return ln(r.tvl_usd) + m.medLogMult;
    const c = m.coef;
    let v = c.intercept + c.log_tvl_100m * ln(max(1, r.tvl_usd) / TVL_S);
    if (c.growth_7d !== undefined) v += c.growth_7d * g7Val(r, m.gLo, m.gHi);
    if (c.log_age !== undefined) v += r.age_days === null ? c.age_missing : c.log_age * (ln(1 + r.age_days / 365) - m.aMean);
    if (c.noise !== undefined) v += c.noise * noiseZ(r.slug);
    if (r.category && m.catEffects[r.category] !== undefined) v += m.catEffects[r.category];
    return v;
  }

  function evalMetrics(preds, act) {
    const absE = []; let w3 = 0, ln3 = ln(3);
    for (let i = 0; i < act.length; i++) { const a = abs(preds[i] - act[i]); absE.push(a); if (a <= ln3) w3++; }
    const med = median(absE);
    return { n: act.length, med_ale: r4(med), miss_x: r2(exp(med)), within_3x: round((w3 / act.length) * 1000) / 1000 };
  }

  function assignFolds(rows, k, salt) {
    const tag = salt ? salt + ':' : null;
    const fams = [...new Set(rows.map((r) => r.family_id))].sort((a, b) => (tag ? cmp(fnv1a32(tag + a), fnv1a32(tag + b)) : 0) || cmp(a, b));
    const fm = Object.fromEntries(fams.map((f, i) => [f, i % k]));
    return Object.fromEntries(rows.map((r) => [r.slug, fm[r.family_id]]));
  }

  function kfoldPred(rows, foldMap, k, fitFn, predFn) {
    const out = Array(rows.length);
    for (let f = 0; f < k; f++) {
      const m = fitFn(rows.filter((r) => foldMap[r.slug] !== f));
      rows.forEach((r, i) => { if (foldMap[r.slug] === f) out[i] = predFn(m, r); });
    }
    return out;
  }

  function disjointM1Calibration(peers, foldMap) {
    const m1 = MODEL_SPECS[1], folds = [];
    let hit50 = 0, hit80 = 0;
    for (let f = 0; f < 5; f++) {
      const tr = peers.filter((r) => foldMap[r.slug] !== f), te = peers.filter((r) => foldMap[r.slug] === f);
      const inP = kfoldPred(tr, assignFolds(tr, 4, 'inner-cal-v3'), 4, (d) => fitModelSpec(d, m1), predictLog);
      const sIn = tr.map((r, j) => ln(r.mcap_usd) - inP[j]).sort((a, b) => a - b);
      const q = [0.1, 0.25, 0.75, 0.9].map((p) => quantile(sIn, p)), mOut = fitModelSpec(tr, m1);
      let fh50 = 0, fh80 = 0;
      te.forEach((r) => { const e = ln(r.mcap_usd) - predictLog(mOut, r); if (e >= q[1] && e <= q[2]) { hit50++; fh50++; } if (e >= q[0] && e <= q[3]) { hit80++; fh80++; } });
      folds.push({ fold: f, coef: mOut.coef, q, hit50: fh50, hit80: fh80 });
    }
    return { hit50, hit80, cov50: round((hit50 / peers.length) * 1000) / 1000, cov80: round((hit80 / peers.length) * 1000) / 1000, folds };
  }

  function evaluateLadder(peers) {
    const foldMap = assignFolds(peers, 5, 'fold-v1'), act = peers.map((r) => ln(r.mcap_usd));
    const older = peers.filter((r) => !(r.listed_at && r.listed_at >= REC_CUT)), recent = peers.filter((r) => Boolean(r.listed_at && r.listed_at >= REC_CUT));
    const recAct = recent.map((r) => ln(r.mcap_usd)), ladder = [], fullFits = {}, m1Res = [];
    for (const sp of MODEL_SPECS) {
      const cvP = kfoldPred(peers, foldMap, 5, (d) => fitModelSpec(d, sp), predictLog);
      const looP = peers.map((r, i) => predictLog(fitModelSpec(peers.filter((_, j) => j !== i), sp), r));
      const strP = recent.map((r) => predictLog(fitModelSpec(older, sp), r));
      fullFits[sp.id] = fitModelSpec(peers, sp);
      if (sp.id === 'M1') peers.forEach((_, i) => m1Res.push(act[i] - cvP[i]));
      ladder.push({ id: sp.id, label: sp.label, status: sp.id === 'M1' ? 'locked' : sp.id === 'M0' ? 'baseline' : sp.n ? 'noise_control' : 'tested', cv5: evalMetrics(cvP, act), loo: evalMetrics(looP, act), recent: evalMetrics(strP, recAct) });
    }
    const sRes = m1Res.slice().sort((a, b) => a - b), disj = disjointM1Calibration(peers, foldMap);
    let leakFolds = 0;
    for (let f = 0; f < 5; f++) {
      const mc = disjointM1Calibration(peers.map((r) => (foldMap[r.slug] === f ? { ...r, mcap_usd: r.mcap_usd * 10 } : r)), foldMap);
      const bf = disj.folds[f], mf = mc.folds[f];
      if (JSON.stringify(bf.coef) === JSON.stringify(mf.coef) && JSON.stringify(bf.q) === JSON.stringify(mf.q) && (bf.hit50 !== mf.hit50 || bf.hit80 !== mf.hit80)) leakFolds++;
    }
    const baseSlope = fullFits.M1.coef.log_tvl_100m;
    let domPeer = { slug: '', delta: 0 };
    peers.forEach((p, i) => {
      const d = fitModelSpec(peers.filter((_, j) => j !== i), MODEL_SPECS[1]).coef.log_tvl_100m - baseSlope;
      if (abs(d) > abs(domPeer.delta)) domPeer = { slug: p.slug, delta: round(d * 1000) / 1000 };
    });
    return { ladder, fullFits, domPeer, leak_pass_folds: leakFolds, spread: { n: peers.length, mult_p10: r2(exp(quantile(sRes, 0.1))), mult_p25: r2(exp(quantile(sRes, 0.25))), mult_p75: r2(exp(quantile(sRes, 0.75))), mult_p90: r2(exp(quantile(sRes, 0.9))), disjoint_hit50: disj.hit50, disjoint_hit80: disj.hit80, cov50: disj.cov50, cov80: disj.cov80 } };
  }

  function launchFeats(r, cols) {
    return [1].concat(cols.map((c) => c === 'log_age' ? ln(r.age_yr) : c === 'log_tvl' ? ln(max(1, r.tvl_usd) / TVL_S) : c === 'g7' ? g7Val(r, -50, 100) : noiseZ(r.slug)));
  }

  function evalProb(preds, ys) {
    let bS = 0, llS = 0;
    for (let i = 0; i < ys.length; i++) { const p = clamp(preds[i], 1e-6, 1 - 1e-6), y = ys[i]; bS += (p - y) * (p - y); llS -= y * ln(p) + (1 - y) * ln(1 - p); }
    return { brier: r4(bS / ys.length), logloss: r4(llS / ys.length) };
  }

  function evaluateLaunchOdds(entries) {
    const valid = entries.filter((e) => e.primary_state !== EX && e.age_days !== null).map((e) => ({
      slug: e.slug, family_id: e.family_id, tvl_usd: e.tvl_usd, change_7d: e.change_7d, listed_at: e.listed_at,
      age_yr: max(0.05, e.age_days / 365.25), y: e.primary_state === PP || e.primary_state === TO ? 1 : 0
    }));
    const foldMap = assignFolds(valid, 5, null), cutLa = valid.map((r) => r.listed_at).sort(cmp)[Math.floor(0.7 * valid.length)];
    const trT = valid.filter((r) => r.listed_at < cutLa), teT = valid.filter((r) => r.listed_at >= cutLa), ysAll = valid.map((r) => r.y), ysT = teT.map((r) => r.y), ladder = [];
    let coef = null;
    for (const sp of LAUNCH_SPECS) {
      const fit = (d) => fitLogReg(d.map((r) => launchFeats(r, sp.cols)), d.map((r) => r.y), 1);
      const pr = (w, r) => sig(dot(launchFeats(r, sp.cols), w));
      const cvP = kfoldPred(valid, foldMap, 5, fit, pr), wT = fit(trT), tP = teT.map((r) => pr(wT, r)), wF = fit(valid);
      if (sp.id === 'L5_age_tvl_g7') coef = { intercept: wF[0], log_age: wF[1], log_tvl: wF[2], g7: wF[3] };
      ladder.push({ id: sp.id, label: sp.label, status: sp.id === 'L5_age_tvl_g7' ? 'locked' : sp.id === 'L0_const' ? 'baseline' : sp.cols.includes('noise') ? 'noise_control' : 'tested', cv5: evalProb(cvP, ysAll), temporal: evalProb(tP, ysT) });
    }
    const preAges = valid.filter((r) => r.y === 0).map((r) => r.age_yr);
    return { n_train: valid.length, n_token: valid.length - preAges.length, n_pretoken: preAges.length, temporal_cut: cutLa, temporal_n_test: teT.length, med_pre_age_yr: r4(median(preAges)), coef, ladder };
  }

  function predictLaunchOdds(lf, row, horizonM, g7W) {
    const H = (horizonM || 12) / 12, ageImp = row.age_days == null, ageYr = ageImp ? lf.med_pre_age_yr : max(0.05, row.age_days / 365.25);
    const logTvl = ln(max(1, row.tvl_usd) / TVL_S), g7 = g7Val(row, -50, 100);
    const c = lf.coef, bg = g7W !== undefined ? g7W : c.g7, base = c.intercept + c.log_tvl * logTvl + bg * g7;
    const f0 = sig(base + c.log_age * ln(ageYr)), f1 = sig(base + c.log_age * ln(ageYr + H));
    return { p: r4(clamp((f1 - f0) / max(1e-6, 1 - f0), 0.01, 0.95)), f0: r4(f0), f1: r4(f1), age_yr: r2(ageYr), age_imputed: ageImp, log_tvl: r4(logTvl), g7: r4(g7), g7_term: r4(bg * g7) };
  }

  function classifyProtocols(snap, cat) {
    const wl = new Set(snap.watchlist), excl = (cat && cat.exclusions) || {}, fams = (cat && cat.families) || {}, flags = (cat && cat.flags) || {};
    const counts = { [WL]: 0, [ADD]: 0, [PP]: 0, [TO]: 0, [EX]: 0 }, entries = [], peers = [];
    for (const p of snap.protocols) {
      const isWl = wl.has(p.slug), hasTok = p.gecko_id !== null || p.symbol !== null;
      let fam = fams[p.slug] || p.gecko_id || p.slug;
      const [st, ruleId, reason] = isWl ? [WL, 'WL_REQUIRED', 'Watchlist pre-token.']
        : hasTok ? (p.mcap_usd > 0 && p.tvl_usd > 0 && p.gecko_id !== null
          ? (EXCL_CATS.has(p.category) ? [TO, 'PEER_EXCL_CAT', 'Excluded cat.'] : NON_COMP[p.slug] ? [TO, NON_COMP[p.slug], 'Non-gov asset.'] : [PP, 'PEER_ELIGIBLE', 'Priced peer.'])
          : [TO, 'TOKEN_UNPRICED', 'No mcap.'])
        : EXCL_CATS.has(p.category) ? [EX, 'EXCL_CAT', 'Excluded cat.']
        : VER_RE.test(p.name) ? [EX, 'EXCL_VERSIONED', 'Versioned.']
        : WRAP_RE.test(p.name) ? [EX, 'EXCL_WRAPPED_STAKED', 'Wrapped/staked.']
        : EXCH_RE.test(p.name) ? [EX, 'EXCL_EXCHANGE', 'Exchange.']
        : excl[p.slug] ? (fam = excl[p.slug].family_id || fam, [EX, excl[p.slug].rule_id, excl[p.slug].reason])
        : [ADD, p.tvl_usd >= snap.floor_usd ? 'CAND_ABOVE_FLOOR_CLEAN' : 'CAND_BELOW_FLOOR_CLEAN', p.tvl_usd >= snap.floor_usd ? 'Above-floor.' : 'Early.'];
      counts[st]++;
      const fl = flags[p.slug] || (p.category === 'Risk Curators' && !hasTok ? { flag: 'institutional_curator', ambiguity: false, note: 'Curator TVL overlaps host protocols; do not double-count.' } : { flag: 'clean', ambiguity: false, note: null });
      const rec = { ...p, age_days: ageDays(snap.as_of, p.listed_at), watchlist: isWl, primary_state: st, rule_id: ruleId, family_id: fam, status_flag: fl.flag, ambiguity: Boolean(fl.ambiguity), entity_note: fl.note, reason };
      entries.push(rec); if (st === PP) peers.push(rec);
    }
    return { entries, peers, peer_families: new Set(peers.map((p) => p.family_id)).size, counts };
  }

  function nearestPeers(row, peers, lim) {
    const lt = ln(max(1, row.tvl_usd));
    return peers.slice().sort((a, b) => (abs(ln(a.tvl_usd) - lt) + (a.category === row.category ? 0 : 1.1)) - (abs(ln(b.tvl_usd) - lt) + (b.category === row.category ? 0 : 1.1)) || cmp(a.slug, b.slug))
      .slice(0, lim || 5).map((p) => ({ slug: p.slug, name: p.name, symbol: p.symbol, category: p.category, tvl_usd: p.tvl_usd, mcap_usd: p.mcap_usd, mult: round((p.mcap_usd / p.tvl_usd) * 1000) / 1000 }));
  }

  function compileFarmSteps(row, route) {
    const r = route || { site: 'defillama.com/protocol/' + row.slug, product: row.name, route_type: RO, network: (row.chains && row.chains[0]) || 'Primary', eligibility: 'Verify docs first', active_min: 25, access_date: '2026-12-01', entry_action: 'Verify docs & exit.', maintenance: 'Monitor docs.', exit_rule: 'Hold $0 until verified.', risks: 'Unverified docs.' };
    const acc = r.access_date ? `; ${r.access_date}` : '', cap = r.min_capital_usd || 500, txC = r2((r.gas_usd || 0) + (r.bridge_fee_usd || 0) + cap * (r.slippage_bps || 0) / 10000);
    const steps = r.route_type === RO ? [
      `Verify docs (${r.site}${acc}): ${r.entry_action} [$0 exec; ~${r.active_min}m].`,
      `Eligibility (${r.network}): ${r.eligibility}. Confirm deposit, exit queue, token status. [$0; 10m].`,
      `Monitor unfunded: ${r.maintenance} [$0 exec; 0d].`,
      `Stop / exit: ${r.exit_rule} Risks: ${r.risks}`
    ] : [
      `Eligibility (${r.evidence_level === VP ? 'Verified' : 'Provisional'}; ${r.site}${acc}): ${r.eligibility}. Fund ${r.network} ~$${cap.toLocaleString('en-US')} ${r.asset}. [Bridge $${r.bridge_fee_usd.toFixed(2)}; 10m].`,
      `Execute (${r.product}): ${r.entry_action} [Gas ${r.tx_count}tx $${r.gas_usd.toFixed(2)}; Slip ${r.slippage_bps}bps; ${max(10, r.active_min - 20)}m].`,
      `Hold (${r.elapsed_days}d): ${r.maintenance} [Exposed $${cap.toLocaleString('en-US')}; Explicit ~$${txC.toFixed(2)}; ${r.active_min}m].`,
      `Exit & stop: ${r.exit_rule} Risks: ${r.risks} (Incentive: ${r.incentive_status}; no guaranteed airdrop).`
    ];
    return steps.map((s) => { const c = s.replace(/\s+/g, ' ').trim(); return c.length > 590 ? c.slice(0, 587).trim() + '...' : c; });
  }

  function computeScenarioEconomics(baseUsd, route, p) {
    const D = max(0, +p.capital || 0), T = max(0, +p.days || 0), rP = max(0, +p.oppRatePct || 0), hr = max(0, +p.hourlyRate || 0);
    const aP = max(0, +p.allocPct || 0), sB = max(0, +p.shareBps || 0), isRO = !route || route.route_type === RO;
    const expC = isRO ? 0 : (route.gas_usd || 0) + (route.bridge_fee_usd || 0) + D * ((route.slippage_bps || 0) / 10000);
    const opp = isRO ? 0 : D * (rP / 100) * (T / 365), eff = (((route && route.active_min) || 25) / 60) * hr, tot = expC + opp + eff, gross = baseUsd * (aP / 100) * (sB / 10000);
    return { principal_committed: D, explicit_cost: r2(expC), opportunity_cost: r2(opp), effort_cost: r2(eff), total_cost: r2(tot), breakeven_a_times_s: baseUsd > 0 ? tot / baseUsd : 0, gross_scenario: r2(gross), net_scenario: r2(gross - tot) };
  }

  function applyScores(base, condCap, lo, sp, rt) {
    const evUsd = clip(condCap * lo.p), isRO = !rt || rt.route_type === RO, inc = rt ? rt.incentive_status : 'unconfirmed', evL = rt ? rt.evidence_level : RO;
    const sc = computeScenarioEconomics(evUsd, rt, { capital: (rt && rt.min_capital_usd) || 500, days: (rt && rt.elapsed_days) || 60, oppRatePct: 4.5, hourlyRate: 25, allocPct: 0, shareBps: 0 });
    const verdict = (isRO || base.ambiguity || inc === 'closed' || inc === 'unavailable') ? 'research' : (evL === VP && (inc === 'points_active' || inc === 'documented' || (base.status_flag !== 'institutional_curator' && lo.p >= 0.3))) ? 'farm' : 'watch';
    return { ...base, implied_value_usd: evUsd, cond_cap_usd: condCap, launch_odds_12m: lo.p, launch_detail: lo, p25_usd: clip(condCap * sp.mult_p25), p75_usd: clip(condCap * sp.mult_p75), p10_usd: clip(condCap * sp.mult_p10), p90_usd: clip(condCap * sp.mult_p90), farm_verdict: verdict, default_breakeven: sc.breakeven_a_times_s };
  }

  const boardFingerprint = (rows) => fnv1a32(rows.map((r) => `${r.rank}:${r.slug}:${r.implied_value_usd}:${r.cond_cap_usd}:${r.launch_odds_12m}:${r.farm_steps ? r.farm_steps.length : 0}`).join('|'));

  function buildRadar(snap, cat) {
    const cen = classifyProtocols(snap, cat), ev = evaluateLadder(cen.peers), lf = evaluateLaunchOdds(cen.entries), locked = ev.fullFits.M1, rMap = (cat && cat.routes) || {};
    const scored = cen.entries.filter((e) => e.primary_state === WL || e.primary_state === ADD).map((e) => {
      const { mcap_usd: _m, gecko_id: _g, symbol: _s, reason: _rs, ...keep } = e, rt = rMap[e.slug] || null;
      const expEst = rt && rt.route_type !== RO ? r2(rt.gas_usd + rt.bridge_fee_usd + (rt.min_capital_usd || 500) * (rt.slippage_bps / 10000)) : 0;
      const base = { ...keep, route_type: rt ? rt.route_type : RO, evidence_level: rt ? rt.evidence_level : RO, incentive_status: rt ? rt.incentive_status : 'unconfirmed', est_explicit_cost_usd: expEst, active_min: rt ? rt.active_min : 25, elapsed_days: rt ? rt.elapsed_days : 0, farm_steps: compileFarmSteps(e, rt) };
      return applyScores(base, clip(exp(predictLog(locked, e))), predictLaunchOdds(lf, e, 12), ev.spread, rt);
    });
    scored.sort((a, b) => (b.implied_value_usd - a.implied_value_usd) || cmp(a.slug, b.slug));
    let totEv = 0; scored.forEach((r, i) => { r.rank = i + 1; totEv += r.implied_value_usd; });
    return { as_of: snap.as_of, source: snap.source, floor_usd: snap.floor_usd, total_protocols: snap.protocols.length, watchlist_count: snap.watchlist.length, peer_families: cen.peer_families, census_counts: cen.counts, locked_model: locked, launch_model: lf, validation: { ladder: ev.ladder, fullFits: ev.fullFits, spread: ev.spread, domPeer: ev.domPeer, leak_pass_folds: ev.leak_pass_folds }, board_total_implied_usd: totEv, fingerprint: boardFingerprint(scored), rows: scored, peers: cen.peers, census_entries: cen.entries };
  }

  function simulateSandbox(rec, cat, sb) {
    const c = rec.locked_model.coef, lf = rec.launch_model, sp = rec.validation.spread, rMap = (cat && cat.routes) || {}, mult = max(0.1, 1 + (+sb.shockPct || 0) / 100);
    const out = rec.rows.map((r) => applyScores(r, clip(exp(c.intercept + sb.tvlSlope * ln(max(1, r.tvl_usd) / TVL_S)) * mult), predictLaunchOdds(lf, r, sb.horizonM, sb.g7Weight), sp, rMap[r.slug] || null));
    out.sort((a, b) => (b.implied_value_usd - a.implied_value_usd) || cmp(a.slug, b.slug));
    out.forEach((r, i) => { r.sim_rank = i + 1; });
    return out;
  }

  function verifyIntegrity(rows, snap, cat, expFp) {
    const rec = buildRadar(snap, cat), cSum = sum(Object.values(rec.census_counts));
    const slugs = new Set(rows.map((r) => r.slug)), wlHit = snap.watchlist.filter((s) => slugs.has(s)).length;
    let mono = rows.length >= 100, sumSer = 0;
    rows.forEach((r, i) => { sumSer += r.implied_value_usd; if (r.rank !== i + 1 || (i > 0 && r.implied_value_usd > rows[i - 1].implied_value_usd)) mono = false; });
    const actualFp = boardFingerprint(rows), sealOk = actualFp === expFp && actualFp === rec.fingerprint, rowsOk = rows.length === rec.rows.length && sumSer === rec.board_total_implied_usd;
    const cBy = Object.fromEntries(rec.validation.ladder.map((m) => [m.id, m])), lBy = Object.fromEntries(rec.launch_model.ladder.map((m) => [m.id, m]));
    const liveOk = cBy.M1.cv5.med_ale < cBy.M0.cv5.med_ale && rec.validation.leak_pass_folds === 5 && lBy.L5_age_tvl_g7.cv5.brier < lBy.L0_const.cv5.brier && lBy.L5_age_tvl_g7.cv5.brier < lBy.L_noise.cv5.brier && lBy.L5_age_tvl_g7.cv5.logloss < lBy.L0_const.cv5.logloss;
    return { ok: cSum === snap.protocols.length && wlHit === snap.watchlist.length && mono && sealOk && rowsOk && liveOk, raw_count: snap.protocols.length, census_sum: cSum, board_count: rows.length, watchlist_covered: wlHit, watchlist_total: snap.watchlist.length, total_implied_usd: sumSer, actual_fingerprint: actualFp, expected_fingerprint: expFp, recomputed_fingerprint: rec.fingerprint, recomputed: rec };
  }

  const api = { VERSION: 'exp-val-v4', assignFolds, predictLog, disjointM1Calibration, nearestPeers, computeScenarioEconomics, simulateSandbox, buildRadar, verifyIntegrity };
  if (typeof module === 'object' && module.exports) module.exports = api;
  root.RadarEngine = api;
})(typeof globalThis !== 'undefined' ? globalThis : window);
