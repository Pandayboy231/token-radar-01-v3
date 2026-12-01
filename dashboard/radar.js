/* Token Radar shared pure-JS engine (Node 22 + browser file:// classic script).
 * Zero dependencies, zero network, deterministic. Computes 5-state census,
 * Huber-ridge M1 conditional valuation, M0-M5 grouped CV, exposed recent-cohort stress,
 * family-disjoint inner cross-fit calibration, farm compilation, scenarios, and integrity check.
 */
(function (root) {
  'use strict';
  const TVL_SCALE = 1e8, HUBER_DELTA = 1.35, RIDGE_SLOPE = 1.0, RIDGE_EXTRA = 4.0;
  const RECENT_CUTOFF = '2025-06-01', DAY_MS = 86400000, MAX_CAP = 1e14;
  const VERSIONED_RE = /\s(V\d+(\.\d+)?|v\d+(\.\d+)?|\d+\.\d+)$/;
  const WRAPPED_RE = /\b(wrapped|staked|staking)\b/i;
  const EXCH_RE = /^(Binance|Coinbase|Bybit|Kraken|Bitget|OKX|Bitfinex|Gemini)\b/i;
  const EXCL_CATS = new Set(['Bridge', 'Canonical Bridge', 'Liquid Staking', 'Liquid Restaking', 'Restaked BTC', 'CEX']);
  const NON_COMP = { 'astar-dapps-staking': 'PEER_EXCL_CHAIN', sdai: 'PEER_EXCL_RECEIPT', stusdt: 'PEER_EXCL_RECEIPT', 'looped-hype': 'PEER_EXCL_RECEIPT', 'uranium.io': 'PEER_EXCL_COMMODITY' };

  const cmpStr = (a, b) => (a < b ? -1 : a > b ? 1 : 0);
  const r2 = (x) => Math.round(x * 100) / 100;
  const r4 = (x) => Math.round(x * 1e4) / 1e4;

  function ageDays(asOf, listedAt) {
    if (!listedAt || typeof listedAt !== 'string') return null;
    const a = Date.parse(asOf + 'T00:00:00Z'), b = Date.parse(listedAt + 'T00:00:00Z');
    return Number.isFinite(a) && Number.isFinite(b) ? Math.max(0, Math.floor((a - b) / DAY_MS)) : null;
  }

  function fnv1a32(str) {
    let h = 0x811c9dc5;
    for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; }
    return h.toString(16).padStart(8, '0');
  }

  function quantile(sorted, q) {
    if (!sorted.length) return 0;
    const pos = (sorted.length - 1) * q, lo = Math.floor(pos), hi = Math.ceil(pos);
    return lo === hi ? sorted[lo] : sorted[lo] + (sorted[hi] - sorted[lo]) * (pos - lo);
  }
  const median = (arr) => quantile(arr.slice().sort((a, b) => a - b), 0.5);

  function solveLinear(A, b) {
    const n = b.length, M = A.map((row, i) => row.concat(b[i]));
    for (let c = 0; c < n; c++) {
      let piv = c;
      for (let r = c + 1; r < n; r++) if (Math.abs(M[r][c]) > Math.abs(M[piv][c])) piv = r;
      [M[c], M[piv]] = [M[piv], M[c]];
      const d = Math.abs(M[c][c]) < 1e-12 ? 1e-12 : M[c][c];
      for (let j = c; j <= n; j++) M[c][j] /= d;
      for (let r = 0; r < n; r++) {
        if (r === c) continue;
        const f = M[r][c];
        for (let j = c; j <= n; j++) M[r][j] -= f * M[c][j];
      }
    }
    return M.map((row) => row[n]);
  }

  function fitHuberRidge(X, y, pens) {
    const n = y.length, p = X[0].length, w = new Array(n).fill(1);
    let beta = new Array(p).fill(0);
    for (let it = 0; it < 50; it++) {
      const A = Array.from({ length: p }, (_, j) => Array.from({ length: p }, (_, k) => (j === k ? pens[j] : 0)));
      const b = new Array(p).fill(0);
      for (let i = 0; i < n; i++) {
        const wi = w[i], xi = X[i];
        for (let r = 0; r < p; r++) {
          const wxr = wi * xi[r];
          b[r] += wxr * y[i];
          for (let c = 0; c < p; c++) A[r][c] += wxr * xi[c];
        }
      }
      const next = solveLinear(A, b);
      let diff = 0;
      for (let k = 0; k < p; k++) diff = Math.max(diff, Math.abs(next[k] - beta[k]));
      beta = next;
      for (let i = 0; i < n; i++) {
        let pred = 0;
        for (let k = 0; k < p; k++) pred += X[i][k] * beta[k];
        const ar = Math.abs(y[i] - pred);
        w[i] = ar <= HUBER_DELTA ? 1 : HUBER_DELTA / Math.max(ar, 1e-12);
      }
      if (diff < 1e-10) break;
    }
    return beta;
  }

  const MODEL_SPECS = [
    { id: 'M0', label: 'Flat median Cap/TVL', useSlope: false, tau: null, useGrowth: false, useAge: false },
    { id: 'M1', label: 'Huber log-linear size curve', useSlope: true, tau: null, useGrowth: false, useAge: false },
    { id: 'M2_t16', label: 'M1 + shrunk category (tau=16)', useSlope: true, tau: 16, useGrowth: false, useAge: false },
    { id: 'M3', label: 'M2 + clipped 7d growth', useSlope: true, tau: 16, useGrowth: true, useAge: false },
    { id: 'M4', label: 'M2 + observed age & missing', useSlope: true, tau: 16, useGrowth: false, useAge: true },
    { id: 'M5', label: 'M2 + growth + observed age', useSlope: true, tau: 16, useGrowth: true, useAge: true }
  ];

  function fitModelSpec(train, spec) {
    const y = train.map((r) => Math.log(r.mcap_usd));
    if (!spec.useSlope) {
      return { id: spec.id, mode: 'median', medLogMult: median(train.map((r, i) => y[i] - Math.log(r.tvl_usd))), coef: {}, catEffects: {}, nTrain: train.length };
    }
    const gVals = train.filter((r) => Number.isFinite(r.change_7d)).map((r) => r.change_7d).sort((a, b) => a - b);
    const gLo = gVals.length ? quantile(gVals, 0.05) : -50, gHi = gVals.length ? quantile(gVals, 0.95) : 100;
    const aVals = train.filter((r) => r.age_days !== null).map((r) => Math.log(1 + r.age_days / 365));
    const aMean = aVals.length ? aVals.reduce((s, v) => s + v, 0) / aVals.length : 0;

    const names = ['intercept', 'log_tvl_100m'], pens = [0, RIDGE_SLOPE];
    if (spec.useGrowth) { names.push('growth_7d'); pens.push(RIDGE_EXTRA); }
    if (spec.useAge) { names.push('log_age', 'age_missing'); pens.push(RIDGE_EXTRA, RIDGE_EXTRA); }

    const X = train.map((r) => {
      const row = [1, Math.log(r.tvl_usd / TVL_SCALE)];
      if (spec.useGrowth) row.push(Number.isFinite(r.change_7d) ? Math.max(gLo, Math.min(gHi, r.change_7d)) / 100 : 0);
      if (spec.useAge) { row.push(r.age_days === null ? 0 : Math.log(1 + r.age_days / 365) - aMean); row.push(r.age_days === null ? 1 : 0); }
      return row;
    });
    const beta = fitHuberRidge(X, y, pens);
    const coef = Object.fromEntries(names.map((k, i) => [k, beta[i]]));
    const catEffects = {};
    if (spec.tau) {
      const byCat = {};
      train.forEach((r, i) => {
        if (!r.category) return;
        const pred = X[i].reduce((s, v, k) => s + v * beta[k], 0);
        (byCat[r.category] = byCat[r.category] || []).push(Math.max(-2.5, Math.min(2.5, y[i] - pred)));
      });
      Object.keys(byCat).sort(cmpStr).forEach((cat) => {
        const arr = byCat[cat];
        catEffects[cat] = (arr.reduce((s, v) => s + v, 0) / arr.length) * (arr.length / (arr.length + spec.tau));
      });
    }
    return { id: spec.id, mode: 'huber', coef, catEffects, gLo, gHi, aMean, tau: spec.tau, nTrain: train.length };
  }

  function predictLog(model, row) {
    if (model.mode === 'median') return Math.log(row.tvl_usd) + model.medLogMult;
    const c = model.coef;
    let v = c.intercept + c.log_tvl_100m * Math.log(row.tvl_usd / TVL_SCALE);
    if (c.growth_7d !== undefined) {
      v += c.growth_7d * (Number.isFinite(row.change_7d) ? Math.max(model.gLo, Math.min(model.gHi, row.change_7d)) / 100 : 0);
    }
    if (c.log_age !== undefined) {
      v += row.age_days === null ? c.age_missing : c.log_age * (Math.log(1 + row.age_days / 365) - model.aMean);
    }
    if (row.category && model.catEffects[row.category] !== undefined) v += model.catEffects[row.category];
    return v;
  }

  function evalMetrics(preds, actuals) {
    const absE = []; let sumAbs = 0, sumBias = 0, w2 = 0, w3 = 0;
    const ln2 = Math.log(2), ln3 = Math.log(3);
    for (let i = 0; i < actuals.length; i++) {
      const d = preds[i] - actuals[i], a = Math.abs(d);
      absE.push(a); sumAbs += a; sumBias += d;
      if (a <= ln2) w2++; if (a <= ln3) w3++;
    }
    const med = median(absE);
    return {
      n: actuals.length, med_ale: r4(med), miss_x: r2(Math.exp(med)),
      mean_ale: r4(sumAbs / actuals.length), bias: r4(sumBias / actuals.length),
      within_2x: Math.round((w2 / actuals.length) * 1000) / 1000,
      within_3x: Math.round((w3 / actuals.length) * 1000) / 1000
    };
  }

  function assignFolds(peers, k, salt) {
    const tag = (salt || 'fold-v1') + ':';
    const fams = [...new Set(peers.map((r) => r.family_id))].sort((a, b) => cmpStr(fnv1a32(tag + a), fnv1a32(tag + b)) || cmpStr(a, b));
    const famFold = Object.fromEntries(fams.map((f, i) => [f, i % k]));
    const map = {};
    peers.forEach((r) => { map[r.slug] = famFold[r.family_id]; });
    return map;
  }

  function disjointM1Calibration(peers, foldMap) {
    const m1Spec = MODEL_SPECS[1];
    let hit50 = 0, hit80 = 0;
    const folds = [];
    for (let f = 0; f < 5; f++) {
      const trOuter = peers.filter((r) => foldMap[r.slug] !== f);
      const teOuter = peers.filter((r) => foldMap[r.slug] === f);
      const inMap = assignFolds(trOuter, 4, 'inner-cal-v3');
      const inRes = new Array(trOuter.length);
      for (let g = 0; g < 4; g++) {
        const mIn = fitModelSpec(trOuter.filter((r) => inMap[r.slug] !== g), m1Spec);
        trOuter.forEach((r, j) => { if (inMap[r.slug] === g) inRes[j] = Math.log(r.mcap_usd) - predictLog(mIn, r); });
      }
      const sIn = inRes.slice().sort((a, b) => a - b);
      const q10 = quantile(sIn, 0.1), q25 = quantile(sIn, 0.25), q75 = quantile(sIn, 0.75), q90 = quantile(sIn, 0.9);
      const mOut = fitModelSpec(trOuter, m1Spec);
      let fh50 = 0, fh80 = 0;
      teOuter.forEach((r) => {
        const e = Math.log(r.mcap_usd) - predictLog(mOut, r);
        if (e >= q25 && e <= q75) { hit50++; fh50++; }
        if (e >= q10 && e <= q90) { hit80++; fh80++; }
      });
      folds.push({ fold: f, coef: mOut.coef, q: [q10, q25, q75, q90], hit50: fh50, hit80: fh80 });
    }
    return {
      n: peers.length, hit50, hit80,
      cov50: Math.round((hit50 / peers.length) * 1000) / 1000,
      cov80: Math.round((hit80 / peers.length) * 1000) / 1000,
      folds
    };
  }

  function evaluateLadder(peers) {
    const foldMap = assignFolds(peers, 5, 'fold-v1');
    const actuals = peers.map((r) => Math.log(r.mcap_usd));
    const devOlder = peers.filter((r) => !(r.listed_at && r.listed_at >= RECENT_CUTOFF));
    const stressRecent = peers.filter((r) => Boolean(r.listed_at && r.listed_at >= RECENT_CUTOFF));
    const stressAct = stressRecent.map((r) => Math.log(r.mcap_usd));
    const ladder = [], fullFits = {}, m1Res = [];

    for (const spec of MODEL_SPECS) {
      const cvPreds = new Array(peers.length);
      for (let f = 0; f < 5; f++) {
        const m = fitModelSpec(peers.filter((r) => foldMap[r.slug] !== f), spec);
        peers.forEach((r, i) => { if (foldMap[r.slug] === f) cvPreds[i] = predictLog(m, r); });
      }
      const looPreds = peers.map((r, i) => predictLog(fitModelSpec(peers.slice(0, i).concat(peers.slice(i + 1)), spec), r));
      const mOlder = fitModelSpec(devOlder, spec);
      const stressPreds = stressRecent.map((r) => predictLog(mOlder, r));
      fullFits[spec.id] = fitModelSpec(peers, spec);
      if (spec.id === 'M1') peers.forEach((_, i) => m1Res.push(actuals[i] - cvPreds[i]));
      ladder.push({
        id: spec.id, label: spec.label,
        status: spec.id === 'M1' ? 'locked' : (spec.id === 'M0' ? 'baseline' : 'tested_rejected'),
        cv5: evalMetrics(cvPreds, actuals), loo: evalMetrics(looPreds, actuals), recent: evalMetrics(stressPreds, stressAct)
      });
    }

    const sRes = m1Res.slice().sort((a, b) => a - b);
    const disj = disjointM1Calibration(peers, foldMap);
    const m1Spec = MODEL_SPECS[1], baseSlope = fullFits.M1.coef.log_tvl_100m;
    let domPeer = { slug: '', symbol: '', delta: 0 };
    peers.forEach((p, i) => {
      const mDrop = fitModelSpec(peers.slice(0, i).concat(peers.slice(i + 1)), m1Spec);
      const d = mDrop.coef.log_tvl_100m - baseSlope;
      if (Math.abs(d) > Math.abs(domPeer.delta)) domPeer = { slug: p.slug, symbol: p.symbol || p.slug, delta: Math.round(d * 1000) / 1000 };
    });
    return {
      ladder, fullFits, lockedId: 'M1', domPeer,
      spread: {
        n: peers.length,
        mult_p10: r2(Math.exp(quantile(sRes, 0.10))), mult_p25: r2(Math.exp(quantile(sRes, 0.25))),
        mult_p75: r2(Math.exp(quantile(sRes, 0.75))), mult_p90: r2(Math.exp(quantile(sRes, 0.90))),
        disjoint_hit50: disj.hit50, disjoint_hit80: disj.hit80,
        cov50: disj.cov50, cov80: disj.cov80
      }
    };
  }

  function classifyProtocols(snapshot, catalogs) {
    const wlSet = new Set(snapshot.watchlist);
    const excl = (catalogs && catalogs.exclusions) || {};
    const fams = (catalogs && catalogs.families) || {};
    const flags = (catalogs && catalogs.flags) || {};
    const counts = { ranked_watchlist: 0, ranked_additional: 0, peer_priced: 0, token_other: 0, excluded_non_token: 0 };
    const entries = [], peers = [];

    for (const p of snapshot.protocols) {
      const isWl = wlSet.has(p.slug), hasTok = p.gecko_id !== null || p.symbol !== null;
      const age = ageDays(snapshot.as_of, p.listed_at);
      let fam = fams[p.slug] || p.gecko_id || p.slug, state, ruleId, reason;

      if (isWl) {
        state = 'ranked_watchlist'; ruleId = 'WL_REQUIRED'; reason = 'Required watchlist protocol (TVL >= floor, no token markers).';
      } else if (hasTok) {
        if (p.mcap_usd > 0 && p.tvl_usd > 0 && p.gecko_id !== null) {
          if (EXCL_CATS.has(p.category)) { state = 'token_other'; ruleId = 'PEER_EXCL_CAT'; reason = 'Token trades (' + (p.symbol || p.gecko_id) + '), excluded ' + p.category + '.'; }
          else if (NON_COMP[p.slug]) { state = 'token_other'; ruleId = NON_COMP[p.slug]; reason = 'Non-governance receipt/chain/commodity asset.'; }
          else { state = 'peer_priced'; ruleId = 'PEER_ELIGIBLE'; reason = 'Independent priced DeFi protocol token peer.'; }
        } else { state = 'token_other'; ruleId = 'TOKEN_UNPRICED'; reason = 'Token marker without positive snapshot mcap.'; }
      } else if (EXCL_CATS.has(p.category)) { state = 'excluded_non_token'; ruleId = 'EXCL_CAT'; reason = 'Excluded category (' + p.category + ').'; }
      else if (VERSIONED_RE.test(p.name)) { state = 'excluded_non_token'; ruleId = 'EXCL_VERSIONED'; reason = 'Excluded versioned release.'; }
      else if (WRAPPED_RE.test(p.name)) { state = 'excluded_non_token'; ruleId = 'EXCL_WRAPPED_STAKED'; reason = 'Excluded wrapped/staked name.'; }
      else if (EXCH_RE.test(p.name)) { state = 'excluded_non_token'; ruleId = 'EXCL_EXCHANGE'; reason = 'Excluded exchange-prefixed product.'; }
      else if (excl[p.slug]) { state = 'excluded_non_token'; ruleId = excl[p.slug].rule_id; fam = excl[p.slug].family_id || fam; reason = excl[p.slug].reason; }
      else {
        state = 'ranked_additional';
        ruleId = p.tvl_usd >= snapshot.floor_usd ? 'CAND_ABOVE_FLOOR_CLEAN' : 'CAND_BELOW_FLOOR_CLEAN';
        reason = p.tvl_usd >= snapshot.floor_usd ? 'Clean above-floor candidate verified pre-token.' : 'Clean below-floor early candidate.';
      }
      counts[state]++;
      const fl = flags[p.slug] || (p.category === 'Risk Curators' && !hasTok
        ? { flag: 'institutional_curator', ambiguity: false, note: 'Curator TVL overlaps host lending protocols; do not double-count.' }
        : { flag: 'clean', ambiguity: false, note: null });
      const rec = {
        slug: p.slug, name: p.name, category: p.category, chains: p.chains, tvl_usd: p.tvl_usd,
        change_7d: p.change_7d, mcap_usd: p.mcap_usd, listed_at: p.listed_at, age_days: age,
        gecko_id: p.gecko_id, symbol: p.symbol, watchlist: isWl, primary_state: state,
        rule_id: ruleId, family_id: fam, status_flag: fl.flag, ambiguity: Boolean(fl.ambiguity), entity_note: fl.note, reason
      };
      entries.push(rec);
      if (state === 'peer_priced') peers.push(rec);
    }
    return { entries, peers, counts };
  }

  function nearestPeers(row, peers, limit) {
    const lt = Math.log(Math.max(1, row.tvl_usd));
    return peers.slice().sort((a, b) => {
      const da = Math.abs(Math.log(a.tvl_usd) - lt) + (a.category === row.category ? 0 : 1.1);
      const db = Math.abs(Math.log(b.tvl_usd) - lt) + (b.category === row.category ? 0 : 1.1);
      return da - db || cmpStr(a.slug, b.slug);
    }).slice(0, limit || 5).map((p) => ({
      slug: p.slug, name: p.name, symbol: p.symbol, category: p.category,
      tvl_usd: p.tvl_usd, mcap_usd: p.mcap_usd, mult: Math.round((p.mcap_usd / p.tvl_usd) * 1000) / 1000
    }));
  }

  function compileFarmSteps(row, route) {
    const r = route || {
      site: 'defillama.com/protocol/' + row.slug, product: row.name, route_type: 'research_only',
      network: (row.chains && row.chains[0]) || 'Primary Chain', asset: 'Verify asset',
      eligibility: 'Verify docs before funding', incentive_status: 'unconfirmed', evidence_level: 'research_only',
      tx_count: 0, gas_usd: 0, bridge_fee_usd: 0, slippage_bps: 0, min_capital_usd: null, active_min: 25, elapsed_days: 0,
      entry_action: 'Verify official product page, chain, and withdrawal terms.',
      maintenance: 'Monitor official docs for active incentive rules.',
      exit_rule: 'Stop before funding ($0 exec spend) until primary docs confirm exit.',
      risks: 'Unverified primary route docs and unconfirmed token incentives.'
    };
    const steps = r.route_type === 'research_only' ? [
      `Verify entity & docs (${r.site}): ${r.entry_action} [Cost: $0 execution spend while blocked; Active time: ~${r.active_min}m assumed research].`,
      `Check terms & eligibility (${r.network}): ${r.eligibility}. Confirm minimum deposit, withdrawal queue, and whether any independent token exists. [Cost: $0; Time: 10m].`,
      `Monitor without funding: ${r.maintenance} [Cost: $0 execution; Elapsed: 0d locked].`,
      `Stop / exit rule: ${r.exit_rule} Key risks: ${r.risks}`
    ] : (() => {
      const cap = r.min_capital_usd || 500;
      const txCost = r2(r.gas_usd + r.bridge_fee_usd + cap * r.slippage_bps / 10000);
      const tag = r.evidence_level === 'verified_primary' ? 'Verified primary docs' : 'Provisional (verify prerequisite before funding)';
      return [
        `Prepare & verify (${tag}; ${r.site}): Fund a dedicated ${r.network} wallet with ~$${cap.toLocaleString('en-US')} in ${r.asset} and verify official contract/app URLs. [Est. funding/bridge fee: $${r.bridge_fee_usd.toFixed(2)} assumed; Active: 10m].`,
        `Execute entry (${r.product}): ${r.entry_action} [Est. round-trip gas (${r.tx_count} tx): $${r.gas_usd.toFixed(2)} assumed; Slippage assumption: ${r.slippage_bps} bps; Active: ${Math.max(10, r.active_min - 20)}m].`,
        `Hold & monitor (${r.elapsed_days}d elapsed horizon): ${r.maintenance} [Committed principal: $${cap.toLocaleString('en-US')} (exposed, not a fee); Est. explicit fees+slippage: ~$${txCost.toFixed(2)} assumed; Active: 10m/check].`,
        `Exit & stop rule: ${r.exit_rule} Main risks: ${r.risks} (Incentive status: ${r.incentive_status}; no guaranteed airdrop).`
      ];
    })();
    return steps.map((s) => { const c = s.replace(/\s+/g, ' ').trim(); return c.length > 590 ? c.slice(0, 587).trim() + '...' : c; });
  }

  function computeScenarioEconomics(impliedUsd, route, p) {
    const D = Math.max(0, Number(p.capital) || 0), T = Math.max(0, Number(p.days) || 0);
    const rPct = Math.max(0, Number(p.oppRatePct) || 0), hr = Math.max(0, Number(p.hourlyRate) || 0);
    const aPct = Math.max(0, Number(p.allocPct) || 0), sBps = Math.max(0, Number(p.shareBps) || 0);
    const isRO = !route || route.route_type === 'research_only';
    const explicit = isRO ? 0 : (route.gas_usd || 0) + (route.bridge_fee_usd || 0) + D * ((route.slippage_bps || 0) / 10000);
    const opp = isRO ? 0 : D * (rPct / 100) * (T / 365);
    const effort = (((route && route.active_min) || 25) / 60) * hr;
    const total = explicit + opp + effort;
    const gross = impliedUsd * (aPct / 100) * (sBps / 10000);
    return {
      is_research_only: isRO, principal_committed: D, explicit_cost: r2(explicit),
      opportunity_cost: r2(opp), effort_cost: r2(effort), total_cost: r2(total),
      breakeven_a_times_s: impliedUsd > 0 ? total / impliedUsd : 0,
      gross_scenario: r2(gross), net_scenario: r2(gross - total)
    };
  }

  function boardFingerprint(rows) {
    return fnv1a32(rows.map((r) => `${r.rank}:${r.slug}:${r.implied_value_usd}:${r.farm_steps ? r.farm_steps.length : 0}`).join('|'));
  }

  function buildRadar(snapshot, catalogs) {
    const census = classifyProtocols(snapshot, catalogs);
    const ev = evaluateLadder(census.peers);
    const locked = ev.fullFits[ev.lockedId], routesMap = (catalogs && catalogs.routes) || {};
    const scored = census.entries.filter((e) => e.primary_state === 'ranked_watchlist' || e.primary_state === 'ranked_additional').map((e) => {
      const clip = (x) => Math.max(1, Math.min(MAX_CAP, Math.round(x)));
      const implied = clip(Math.exp(predictLog(locked, e)));
      const route = routesMap[e.slug] || null;
      const explicitEst = route && route.route_type !== 'research_only'
        ? r2(route.gas_usd + route.bridge_fee_usd + (route.min_capital_usd || 500) * (route.slippage_bps / 10000)) : 0;
      return {
        slug: e.slug, name: e.name, category: e.category, chains: e.chains, tvl_usd: e.tvl_usd,
        change_7d: e.change_7d, listed_at: e.listed_at, age_days: e.age_days, watchlist: e.watchlist,
        primary_state: e.primary_state, rule_id: e.rule_id, family_id: e.family_id,
        status_flag: e.status_flag, ambiguity: e.ambiguity, entity_note: e.entity_note,
        implied_value_usd: implied,
        p25_usd: Math.max(1, Math.round(implied * ev.spread.mult_p25)),
        p75_usd: Math.max(1, Math.round(implied * ev.spread.mult_p75)),
        p10_usd: Math.max(1, Math.round(implied * ev.spread.mult_p10)),
        p90_usd: Math.max(1, Math.round(implied * ev.spread.mult_p90)),
        sensitivity: {
          M2_t16: clip(Math.exp(predictLog(ev.fullFits.M2_t16, e))),
          M3: clip(Math.exp(predictLog(ev.fullFits.M3, e))),
          M4: clip(Math.exp(predictLog(ev.fullFits.M4, e)))
        },
        route_type: route ? route.route_type : 'research_only',
        evidence_level: route ? route.evidence_level : 'research_only',
        incentive_status: route ? route.incentive_status : 'unconfirmed',
        est_explicit_cost_usd: explicitEst, active_min: route ? route.active_min : 25,
        elapsed_days: route ? route.elapsed_days : 0, farm_steps: compileFarmSteps(e, route)
      };
    });
    scored.sort((a, b) => (b.implied_value_usd - a.implied_value_usd) || cmpStr(a.slug, b.slug));
    let totalImplied = 0;
    scored.forEach((r, i) => { r.rank = i + 1; totalImplied += r.implied_value_usd; });
    const fp = boardFingerprint(scored);
    return {
      as_of: snapshot.as_of, source: snapshot.source, floor_usd: snapshot.floor_usd,
      total_protocols: snapshot.protocols.length, watchlist_count: snapshot.watchlist.length,
      census_counts: census.counts, locked_model: locked,
      validation: { ladder: ev.ladder, spread: ev.spread, domPeer: ev.domPeer },
      board_total_implied_usd: totalImplied, fingerprint: fp,
      rows: scored, peers: census.peers, census_entries: census.entries
    };
  }

  function verifyIntegrity(rows, snapshot, catalogs, expectedFp) {
    const recomp = buildRadar(snapshot, catalogs);
    const cSum = Object.values(recomp.census_counts).reduce((s, v) => s + v, 0);
    const slugSet = new Set(rows.map((r) => r.slug));
    const wlHit = snapshot.watchlist.filter((s) => slugSet.has(s)).length;
    let mono = rows.length >= 100, sumSer = 0;
    rows.forEach((r, i) => {
      sumSer += r.implied_value_usd;
      if (r.rank !== i + 1 || (i > 0 && r.implied_value_usd > rows[i - 1].implied_value_usd)) mono = false;
    });
    const actualFp = boardFingerprint(rows);
    const sealOk = actualFp === expectedFp && actualFp === recomp.fingerprint;
    const rowsOk = rows.length === recomp.rows.length && sumSer === recomp.board_total_implied_usd;
    return {
      ok: cSum === snapshot.protocols.length && wlHit === snapshot.watchlist.length && mono && sealOk && rowsOk,
      raw_count: snapshot.protocols.length, census_sum: cSum, board_count: rows.length,
      watchlist_covered: wlHit, watchlist_total: snapshot.watchlist.length, monotone_ok: mono,
      total_implied_usd: sumSer, actual_fingerprint: actualFp, expected_fingerprint: expectedFp,
      recomputed_fingerprint: recomp.fingerprint, seal_matches: sealOk, recomputed: recomp
    };
  }

  const api = {
    VERSION: 'cond-val-v3', TVL_SCALE, RECENT_CUTOFF, MODEL_SPECS, ageDays, fnv1a32, assignFolds,
    fitModelSpec, predictLog, disjointM1Calibration, evaluateLadder, classifyProtocols, nearestPeers,
    compileFarmSteps, computeScenarioEconomics, boardFingerprint, buildRadar, verifyIntegrity
  };
  if (typeof module === 'object' && module.exports) module.exports = api;
  root.RadarEngine = api;
})(typeof globalThis !== 'undefined' ? globalThis : window);
