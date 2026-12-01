/* Token Radar v4 offline dashboard UI (classic file:// script). */
(function () {
  'use strict';
  const P = window.RADAR_PAYLOAD, E = window.RadarEngine, byId = (id) => document.getElementById(id), appEl = byId('app'), detailRoot = byId('detail-root');
  if (!P || !E) { appEl.innerHTML = '<div class="int-bar fail">Missing ../data.js or ./radar.js</div>'; return; }

  const integrity = E.verifyIntegrity(P.board_rows, P.snapshot, P.catalogs, P.expected_fingerprint);
  const rec = integrity.recomputed, lockedRows = P.board_rows.slice(), lockedBySlug = Object.fromEntries(lockedRows.map((r) => [r.slug, r]));
  const cats = [...new Set(lockedRows.map((r) => r.category || 'Uncategorized'))].sort();
  const chains = [...new Set(lockedRows.flatMap((r) => r.chains || []))].sort();
  const DEF_SB = { tvlSlope: Math.round(rec.locked_model.coef.log_tvl_100m * 1000) / 1000, horizonM: 12, g7Weight: Math.round(rec.launch_model.coef.g7 * 100) / 100, shockPct: 0 };
  const S = { tab: 'board', tier: 'all', search: '', category: 'all', chain: 'all', routeFilter: 'all', verdictFilter: 'all', sortBy: 'rank_asc', page: 1, censusFilter: 'all', censusPage: 1, selectedSlug: null, lastFocusEl: null, sandboxOpen: false, sb: { ...DEF_SB }, scen: { capital: 1000, days: 60, oppRatePct: 4.5, hourlyRate: 25, allocPct: 0, shareBps: 0 } };
  const RL = { curator_market: 'Curated Vault', allocator_vault: 'Yield Vault', lending_supply: 'Lending', restaking: 'Restaking', rwa_onboarding: 'RWA Vault', dex_liquidity: 'DEX / LP', derivatives: 'Perps', basis_stablecoin: 'Basis Stable', prediction_market: 'Prediction', network_participation: 'Network', research_only: 'Research-Only' };

  const esc = (v) => String(v == null ? '' : v).replace(/[&<>"']/g, (m) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m]));
  const fx = (n, d) => n.toFixed(d);
  const fUsd = (n) => { if (n == null || !Number.isFinite(n)) return '—'; const a = Math.abs(n), s = n < 0 ? '-' : ''; return a >= 1e9 ? `${s}$${fx(a / 1e9, 2)}B` : a >= 1e6 ? `${s}$${fx(a / 1e6, 1)}M` : a >= 1e3 ? `${s}$${fx(a / 1e3, 1)}K` : `${s}$${Math.round(a).toLocaleString('en-US')}`; };
  const fEx = (n) => (Number.isFinite(n) ? '$' + Math.round(n).toLocaleString('en-US') : '—');
  const fPct = (v) => (v == null || !Number.isFinite(v) ? '—' : (v >= 0 ? '+' : '') + fx(v, 1) + '%');
  const fProb = (p) => (Number.isFinite(p) ? fx(p * 100, 1) + '%' : '—');
  const fAge = (d) => (d == null ? 'Imputed' : d >= 365 ? fx(d / 365, 1) + 'y' : d + 'd');
  const fBe = (v) => (v > 0 ? (v * 100 < 0.01 ? (v * 100).toExponential(1) + '%' : fx(v * 100, 3) + '%') : '0%');
  const bdg = (c, t, ttl) => `<span class="bd ${c}"${ttl ? ` title="${esc(ttl)}"` : ''}>${esc(t)}</span>`;
  const kv = (k, v) => `<div class="kv"><span>${k}</span><strong>${v}</strong></div>`;
  const btn = (cls, attrs, lbl) => `<button type="button" class="${cls}" ${attrs}>${lbl}</button>`;
  const pill = (a, v, act, l) => btn(`fpill${act ? ' active' : ''}`, `${a}="${v}"`, l);
  const sel = (id, l, opts) => `<div class="ctrl"><label for="${id}">${l}</label><select id="${id}">${opts}</select></div>`;
  const tr = (cells, cls) => `<tr${cls ? ` class="${cls}"` : ''}>${cells.map((c) => Array.isArray(c) ? `<td class="${c[1]}">${c[0]}</td>` : `<td>${c}</td>`).join('')}</tr>`;
  const tbl = (cls, hdrs, body) => `<table class="${cls}"><thead><tr>${hdrs.map(([t, n]) => `<th${n ? ' class="num"' : ''}>${t}</th>`).join('')}</tr></thead><tbody>${body}</tbody></table>`;
  const card = (title, note, body, st) => `<div class="card"${st ? ` style="${st}"` : ''}><div class="card-head"><h2 class="ctitle">${title}</h2>${note ? `<span class="sub">${note}</span>` : ''}</div>${body}</div>`;
  const vBdg = (v) => v === 'farm' ? bdg('bok', 'Farm') : v === 'watch' ? bdg('bwn', 'Watch') : bdg('bro', 'Research');
  const isMod = () => Math.abs(S.sb.tvlSlope - DEF_SB.tvlSlope) > 1e-4 || S.sb.horizonM !== DEF_SB.horizonM || Math.abs(S.sb.g7Weight - DEF_SB.g7Weight) > 1e-4 || S.sb.shockPct !== DEF_SB.shockPct;
  const activeRows = () => (isMod() ? E.simulateSandbox(rec, P.catalogs, S.sb) : lockedRows);

  function getFiltered(rows) {
    const q = S.search.trim().toLowerCase(), fl = P.snapshot.floor_usd, rk = (r) => r.sim_rank || r.rank;
    const key = { rank_asc: rk, cond_desc: (r) => -r.cond_cap_usd, odds_desc: (r) => -r.launch_odds_12m, tvl_desc: (r) => -r.tvl_usd, change_desc: (r) => -(r.change_7d ?? -1e9), age_desc: (r) => -(r.age_days ?? -1), cost_asc: (r) => r.est_explicit_cost_usd, time_asc: (r) => r.active_min }[S.sortBy] || rk;
    return rows.filter((r) => !(S.tier === 'watchlist' && !r.watchlist) && !(S.tier === 'above' && (r.watchlist || r.tvl_usd < fl)) && !(S.tier === 'early' && (r.watchlist || r.tvl_usd >= fl)) && (S.verdictFilter === 'all' || r.farm_verdict === S.verdictFilter) && (S.routeFilter === 'all' || (S.routeFilter === 'verified' ? r.evidence_level === 'verified_primary' : r.evidence_level === 'provisional_partial')) && (S.category === 'all' || (r.category || 'Uncategorized') === S.category) && (S.chain === 'all' || (r.chains || []).includes(S.chain)) && (!q || `${r.name} ${r.slug} ${r.category || ''} ${(r.chains || []).join(' ')}`.toLowerCase().includes(q))).sort((a, b) => key(a) - key(b) || rk(a) - rk(b));
  }

  function renderHeader() {
    const cc = rec.census_counts, sp = rec.validation.spread, lad = rec.validation.ladder, ll = rec.launch_model.ladder, tot = rec.total_protocols;
    const m1 = lad.find((m) => m.id === 'M1'), mn = lad.find((m) => m.id === 'M1_noise'), l5 = ll.find((m) => m.id === 'L5_age_tvl_g7'), l0 = ll.find((m) => m.id === 'L0_const'), ln = ll.find((m) => m.id === 'L_noise');
    const clean = cc.ranked_watchlist + cc.ranked_additional;
    const intHtml = integrity.ok
      ? `<span><strong>PASS</strong> Live radar.js</span><span><strong>${clean} clean pre-token (${cc.excluded_non_token} CEX/bridge/LST/wrapper excluded)</strong></span><span>Census ${integrity.census_sum}/${integrity.raw_count} · WL ${integrity.watchlist_covered}/${integrity.watchlist_total}</span><span>Val ${rec.validation.leak_pass_folds}/5 leak-free</span><span>EV ${fUsd(integrity.total_implied_usd)}</span><span>Seal <code class="code">${esc(integrity.actual_fingerprint)} = main.ts</code></span>`
      : `<span><strong>INTEGRITY FAIL</strong> Expected ${esc(integrity.expected_fingerprint)}, got ${esc(integrity.actual_fingerprint)} (recomp ${esc(integrity.recomputed_fingerprint)}).</span>`;
    const segs = [['swl', cc.ranked_watchlist, 'Watchlist'], ['sadd', cc.ranked_additional, 'Additional'], ['speer', cc.peer_priced, 'Peers'], ['stok', cc.token_other, 'Other Tok'], ['sexcl', cc.excluded_non_token, 'Excluded']];
    const kpi = (v, l) => `<div class="mkpi"><div class="mkval">${v}</div><div class="mklbl">${l}</div></div>`;
    return `<header class="topbar"><div class="brow"><div class="bmark" aria-hidden="true">TR</div><div><h1 class="title">Token Radar v4 — Expected Launch Value &amp; Farm Verdicts</h1><p class="subtitle">Expected Value = P(launch 12m | tokenless, L5 n=${rec.launch_model.n_train}) × Conditional Cap (M1 n=${sp.n}); offline.</p></div></div><div class="pills"><span class="mpill">Snapshot <strong>${esc(rec.as_of)}</strong></span><span class="mpill">Model <strong>M1 × L5</strong></span><span class="mpill">Peers <strong>${cc.peer_priced} (${rec.peer_families} fam)</strong></span><span class="mpill">Offline <strong>0 net</strong></span></div></header>` +
      `<div class="int-bar${integrity.ok ? '' : ' fail'}" role="status" aria-live="polite">${intHtml}</div><section class="sgrid">` +
      card('758-Protocol Census', '172 clean pre-token · 170 excluded', `<div class="cbar" role="img" aria-label="Census bar">${segs.map(([k, n]) => `<div class="${k}" style="width:${fx(n / tot * 100, 2)}%"></div>`).join('')}</div><div class="cleg">${segs.map(([k, n, l]) => `<span><i class="dot ${k}"></i>${l} <strong>${n}</strong></span>`).join('')}</div>`) +
      card('Live Validation in radar.js (Dev)', 'CV5 + Temporal + Noise', `<div class="mkpis">${kpi('×' + fx(m1.cv5.miss_x, 2), `M1 CV5 (LOO ×${fx(m1.loo.miss_x, 2)} · Noise ×${fx(mn.cv5.miss_x, 2)})`)}${kpi(fx(l5.cv5.brier, 4), `L5 Brier (Const ${fx(l0.cv5.brier, 3)} · Noise ${fx(ln.cv5.brier, 3)})`)}${kpi(`${fx(sp.cov50 * 100, 1)}% / ${fx(sp.cov80 * 100, 1)}%`, `Disjoint P25–75 / P10–90 (${rec.validation.leak_pass_folds}/5)`)}</div>`) +
      `</section>`;
  }

  function renderSandbox(rows) {
    if (!S.sandboxOpen) return '';
    const mod = isMod(), totEv = rows.reduce((s, r) => s + r.implied_value_usd, 0);
    const medP = rows.map((r) => r.launch_odds_12m).sort((a, b) => a - b)[Math.floor(rows.length / 2)] || 0;
    const vc = { farm: 0, watch: 0, research: 0 }; rows.forEach((r) => { vc[r.farm_verdict]++; });
    const sliders = [
      ['sb-slope', 'TVL Elasticity (β_TVL)', S.sb.tvlSlope, 0.15, 0.85, 0.01, fx(S.sb.tvlSlope, 3)],
      ['sb-horizon', 'Launch Horizon (H)', S.sb.horizonM, 6, 24, 3, S.sb.horizonM + 'm'],
      ['sb-g7', '7d-Growth Weight (β_g7)', S.sb.g7Weight, -3.5, 2.0, 0.1, fx(S.sb.g7Weight, 2)],
      ['sb-shock', 'Peer-Multiple Shock', S.sb.shockPct, -50, 100, 5, (S.sb.shockPct >= 0 ? '+' : '') + S.sb.shockPct + '%']
    ].map(([id, l, v, mn, mx, st, d]) => `<div class="sbc"><label for="${id}"><span>${l}</span><strong class="sbv">${d}</strong></label><input id="${id}" type="range" min="${mn}" max="${mx}" step="${st}" value="${v}"></div>`).join('');
    return `<section class="sbbox${mod ? ' active' : ''}"><div class="card-head"><h2 class="ctitle">${mod ? 'Sandbox Preview (Live Re-Ranked · Canonical Seal Unchanged)' : 'Parameter Sandbox (Matches Locked Fit)'}</h2>${btn('bs', `id="sb-reset"${mod ? '' : ' disabled'}`, 'Reset to Locked Fit')}</div><div class="sbg">${sliders}</div><div class="sbd"><span>Mode: <strong>${mod ? 'Sandbox Preview' : 'Locked Fit'}</strong></span><span>Board EV: <strong>${fUsd(totEv)}</strong> (Lock ${fUsd(rec.board_total_implied_usd)})</span><span>Med P(${S.sb.horizonM}m): <strong>${fProb(medP)}</strong></span><span>Verdicts: <strong>${vc.farm} Farm · ${vc.watch} Watch · ${vc.research} Research</strong></span></div></section>`;
  }

  function renderBoard(rows) {
    const filt = getFiltered(rows), pages = Math.max(1, Math.ceil(filt.length / 25));
    if (S.page > pages) S.page = pages;
    const pRows = filt.slice((S.page - 1) * 25, S.page * 25), fl = P.snapshot.floor_usd, mod = isMod(), cnt = (fn) => rows.filter(fn).length;
    const opts = (arr, cur, lbl) => `<option value="all">All ${lbl} (${arr.length})</option>` + arr.map((c) => `<option value="${esc(c)}"${cur === c ? ' selected' : ''}>${esc(c)}</option>`).join('');
    const tbody = !pRows.length
      ? `<tr><td colspan="7"><div class="empty"><p>No protocols match filters.</p>${btn('bp', 'data-action="reset"', 'Reset filters')}</div></td></tr>`
      : pRows.map((r) => {
          const tb = r.watchlist ? bdg('bwl', 'Watchlist') : r.tvl_usd >= fl ? bdg('bab', 'Above $50M') : bdg('bea', 'Early');
          const fb = r.ambiguity ? bdg('bwn', 'Caveat', r.entity_note) : r.status_flag === 'institutional_curator' ? bdg('bea', 'Curator') : '';
          const cost = r.route_type === 'research_only' ? `$0 exec · ~${r.active_min}m` : `~$${fx(r.est_explicit_cost_usd, 2)} · ${r.active_min}m/${r.elapsed_days}d · BE ${fBe(r.default_breakeven)}`;
          const chs = (r.chains || []).slice(0, 2).join(', ') + ((r.chains || []).length > 2 ? ' +' + (r.chains.length - 2) : '');
          const rk = mod && r.sim_rank !== r.rank ? `<strong>${r.sim_rank}</strong><div class="sub">Lock #${r.rank}</div>` : `<strong>${r.rank}</strong>`;
          return tr([[rk, 'num'], `<button type="button" class="pbtn" data-slug="${esc(r.slug)}"><span class="pname">${esc(r.name)}${tb}${fb}</span><span class="sub">${esc(r.category || 'Uncat')} · ${esc(chs)}</span></button>`, [`<strong>${fUsd(r.tvl_usd)}</strong>`, 'num'], [`<div class="${r.change_7d == null ? '' : r.change_7d >= 0 ? 'pos' : 'neg'}">${fPct(r.change_7d)}</div><div class="sub">${fAge(r.age_days)}</div>`, 'num'], [`<div class="vmain">${fProb(r.launch_odds_12m)}</div><div class="sub">${S.sb.horizonM}m ${mod ? 'sim' : 'L5'}</div>`, 'num'], [`<div class="vmain">${fUsd(r.implied_value_usd)}</div><div class="sub">Cond ${fUsd(r.cond_cap_usd)} (${fUsd(r.p25_usd)}–${fUsd(r.p75_usd)})</div>`, 'num'], [`<div>${vBdg(r.farm_verdict)} ${esc(RL[r.route_type] || r.route_type)}</div><div class="sub">${esc(cost)}</div>`, 'rcell']]);
        }).join('');
    const pills = [
      ['data-tier', 'all', S.tier === 'all', `All (${rows.length})`], ['data-tier', 'watchlist', S.tier === 'watchlist', `Watchlist (${cnt((r) => r.watchlist)})`],
      ['data-tier', 'above', S.tier === 'above', `Above $50M (${cnt((r) => !r.watchlist && r.tvl_usd >= fl)})`], ['data-tier', 'early', S.tier === 'early', `Early &lt;$50M (${cnt((r) => !r.watchlist && r.tvl_usd < fl)})`],
      ['data-vfilter', 'farm', S.verdictFilter === 'farm', `Farm (${cnt((r) => r.farm_verdict === 'farm')})`], ['data-vfilter', 'watch', S.verdictFilter === 'watch', `Watch (${cnt((r) => r.farm_verdict === 'watch')})`],
      ['data-vfilter', 'research', S.verdictFilter === 'research', `Research (${cnt((r) => r.farm_verdict === 'research')})`],
      ['data-rfilter', 'verified', S.routeFilter === 'verified', `Verified (${cnt((r) => r.evidence_level === 'verified_primary')})`], ['data-rfilter', 'partial', S.routeFilter === 'partial', `Partial (${cnt((r) => r.evidence_level === 'provisional_partial')})`]
    ].map((p) => pill(...p)).join('');
    const sorts = [['rank_asc', 'Expected Value Rank'], ['cond_desc', 'Conditional Cap'], ['odds_desc', 'Launch Odds'], ['tvl_desc', 'TVL'], ['change_desc', '7d Change'], ['age_desc', 'Age'], ['cost_asc', 'Est. Cost'], ['time_asc', 'Active Time']]
      .map(([v, l]) => `<option value="${v}"${S.sortBy === v ? ' selected' : ''}>${l}</option>`).join('');
    return renderSandbox(rows) +
      `<section class="tbar"><div class="pills">${pills}</div><div class="crow"><div class="ctrl"><label for="q-search">Search</label><input id="q-search" type="search" autocomplete="off" spellcheck="false" placeholder="Name, slug, chain…" value="${esc(S.search)}"></div>` +
      sel('q-cat', 'Category', opts(cats, S.category, 'categories')) + sel('q-chain', 'Chain', opts(chains, S.chain, 'chains')) + sel('q-sort', 'Sort', sorts) +
      `${btn('bs', 'data-action="reset"', 'Reset')}<span class="rmeta">Showing <strong>${filt.length}</strong>/${rows.length} · click row for detail</span></div></section>` +
      `<div class="twrap">${tbl('board', [['#', 1], ['Protocol &amp; Status'], ['TVL', 1], ['7d Δ / Age', 1], ['Launch Odds', 1], ['Expected Value &amp; Cond Cap', 1], ['Farm Verdict &amp; Cost / BE']], tbody)}` +
      `<div class="pager"><span>Page ${S.page}/${pages} (${filt.length})</span><div class="pbtns">${btn('bs', `data-page="${S.page - 1}"${S.page <= 1 ? ' disabled' : ''}`, 'Prev')}${btn('bs', `data-page="${S.page + 1}"${S.page >= pages ? ' disabled' : ''}`, 'Next')}</div></div></div>`;
  }

  function renderModel() {
    const lad = rec.validation.ladder, sp = rec.validation.spread, c = rec.locked_model.coef, lf = rec.launch_model, lc = lf.coef, m1 = lad.find((m) => m.id === 'M1');
    const stB = (st) => st === 'locked' ? bdg('bok', 'Locked') : st === 'baseline' ? bdg('bea', 'Base') : st === 'noise_control' ? bdg('bro', 'Noise') : bdg('bwn', 'Tested');
    const capTrs = lad.map((m) => tr([`<strong>${esc(m.id)}</strong> ${stB(m.status)}<div class="sub">${esc(m.label)}</div>`, [`${fx(m.cv5.med_ale, 3)} (×${fx(m.cv5.miss_x, 2)})`, 'num'], [fx(m.cv5.within_3x * 100, 1) + '%', 'num'], ['×' + fx(m.loo.miss_x, 2), 'num'], ['×' + fx(m.recent.miss_x, 2), 'num']], m.status === 'locked' ? 'rlock' : '')).join('');
    const loTrs = lf.ladder.map((m) => tr([`<strong>${esc(m.id)}</strong> ${stB(m.status)}<div class="sub">${esc(m.label)}</div>`, [fx(m.cv5.brier, 4), 'num'], [fx(m.cv5.logloss, 4), 'num'], [fx(m.temporal.brier, 4), 'num'], [fx(m.temporal.logloss, 4), 'num']], m.status === 'locked' ? 'rlock' : '')).join('');
    return `<div class="pgrid">` +
      card(`1. Conditional Cap (Live · n=${sp.n}, ${rec.peer_families} fam)`, 'CV5 + LOO + Temporal + Noise', `<p class="subtitle">5-fold family CV, LOO, older→newer (≥2025-06-01, n=${m1.recent.n}), &amp; noise control.</p>${tbl('mtbl', [['Model'], ['CV5 MedALE', 1], ['W/in 3×', 1], ['LOO', 1], ['Recent', 1]], capTrs)}<p class="subtitle" style="margin-top:5px"><strong>M1:</strong> <code>ln(cap)=${fx(c.intercept, 4)}+${fx(c.log_tvl_100m, 4)}·ln(TVL/1e8)</code> (Huber δ=1.35, λ=1). Disjoint inner-4 cal: <strong>${sp.disjoint_hit50}/${sp.n} (${fx(sp.cov50 * 100, 1)}%)</strong> P25–75, <strong>${sp.disjoint_hit80}/${sp.n} (${fx(sp.cov80 * 100, 1)}%)</strong> P10–90; leakage <strong>${rec.validation.leak_pass_folds}/5 PASS</strong>. Dom. peer (${esc(rec.validation.domPeer.slug)}): ${rec.validation.domPeer.delta >= 0 ? '+' : ''}${fx(rec.validation.domPeer.delta, 3)}.</p>`) +
      card(`2. Token Launch-Odds (Live · n=${lf.n_train})`, 'CV5 + Temporal + Noise', `<p class="subtitle">Ridge-logistic (λ=1) on ${lf.n_token} token + ${lf.n_pretoken} pre-token; CV5, 70→30% temporal (≥${esc(lf.temporal_cut)}, n=${lf.temporal_n_test}), &amp; noise controls.</p>${tbl('mtbl', [['Spec'], ['CV5 Brier', 1], ['CV5 LL', 1], ['Temp Brier', 1], ['Temp LL', 1]], loTrs)}<p class="subtitle" style="margin-top:5px"><strong>L5 survival:</strong> <code>F(a)=σ(${fx(lc.intercept, 3)}+${fx(lc.log_age, 3)}·ln(a)+${fx(lc.log_tvl, 3)}·ln(TVL/1e8)${fx(lc.g7, 3)}·g7)</code>; <code>P(12m|tokenless)=(F(a+1)−F(a))/(1−F(a))</code>. Negative g7 reflects pre-token inflows vs mature tokens (hazard fit, not TGE guarantee). Null age (6) imputed at ${fx(lf.med_pre_age_yr, 2)}y.</p>`) +
      `</div>`;
  }

  function renderCensus() {
    const all = rec.census_entries.filter((e) => S.censusFilter === 'all' || e.primary_state === S.censusFilter), pages = Math.max(1, Math.ceil(all.length / 50));
    if (S.censusPage > pages) S.censusPage = pages;
    const shown = all.slice((S.censusPage - 1) * 50, S.censusPage * 50);
    const pills = ['all', 'ranked_watchlist', 'ranked_additional', 'peer_priced', 'token_other', 'excluded_non_token'].map((st) => pill('data-cfilter', st, S.censusFilter === st, esc(st))).join('');
    const trs = shown.map((e) => tr([`<strong>${esc(e.name)}</strong><div class="sub">${esc(e.slug)} · ${esc(e.category || '—')}</div>`, bdg('bea', e.primary_state), `<code>${esc(e.rule_id)}</code>`, [fUsd(e.tvl_usd), 'num'], [e.mcap_usd ? fUsd(e.mcap_usd) : '—', 'num'], esc(e.reason)])).join('');
    return card('758-Protocol Census &amp; Exclusions', `172 clean · 170 excl · ${S.censusPage}/${pages}`, `<div class="pills" style="margin-bottom:5px">${pills}</div><div class="twrap" style="margin-top:0">${tbl('mtbl', [['Protocol'], ['State'], ['Rule'], ['TVL', 1], ['Mcap', 1], ['Reason']], trs)}<div class="pager"><span>${shown.length}/${all.length}</span><div class="pbtns">${btn('bs', `data-cpage="${S.censusPage - 1}"${S.censusPage <= 1 ? ' disabled' : ''}`, 'Prev')}${btn('bs', `data-cpage="${S.censusPage + 1}"${S.censusPage >= pages ? ' disabled' : ''}`, 'Next')}</div></div></div>`, 'margin-top:7px');
  }

  function renderDetail(focusId) {
    const r = S.selectedSlug && activeRows().find((x) => x.slug === S.selectedSlug);
    if (!r) { detailRoot.innerHTML = ''; return; }
    const lr = lockedBySlug[r.slug], mod = isMod(), rt = (P.catalogs.routes && P.catalogs.routes[r.slug]) || null;
    const peers = E.nearestPeers(r, rec.peers, 5), sc = E.computeScenarioEconomics(r.implied_value_usd, rt, S.scen);
    const c = rec.locked_model.coef, lc = rec.launch_model.coef, ld = r.launch_detail, ff = rec.validation.fullFits, site = (rt && rt.site) || ('defillama.com/protocol/' + r.slug);
    const pRows = peers.map((p) => tr([`<strong>${esc(p.name)}</strong> (${esc(p.symbol)})`, esc(p.category), [fUsd(p.tvl_usd), 'num'], [fUsd(p.mcap_usd), 'num'], [p.mult.toFixed(2) + '×', 'num']])).join('');
    const gTxt = S.scen.allocPct > 0 && S.scen.shareBps > 0 ? `${fUsd(sc.gross_scenario)} (Net ${fUsd(sc.net_scenario)})` : 'Unknown ($0 downside)';
    const slp = mod ? S.sb.tvlSlope : c.log_tvl_100m, g7w = mod ? S.sb.g7Weight : lc.g7;
    const bk = (n, t, b) => `<div class="bks"><strong>${n}. ${t}:</strong> ${b}</div>`;
    const scFields = [['sc-cap', 'Capital D ($)', S.scen.capital, 100], ['sc-days', 'Horizon T (d)', S.scen.days, 15], ['sc-opp', 'Opp. r (%)', S.scen.oppRatePct, 0.5], ['sc-hr', 'Effort ($/hr)', S.scen.hourlyRate, 5], ['sc-alloc', 'Alloc a (%)', S.scen.allocPct, 1, 100], ['sc-share', 'Share s (bps)', S.scen.shareBps, 0.5, 10000]]
      .map(([id, l, v, st, mx]) => `<div class="ctrl"><label for="${id}">${l}</label><input id="${id}" type="number" min="0"${mx ? ` max="${mx}"` : ''} step="${st}" value="${v}"></div>`).join('');
    const rejPrev = ['M2_t16', 'M3', 'M4'].map((id) => `${id.replace('_t16', ' Cat')} <strong>${fUsd(Math.exp(E.predictLog(ff[id], r)))}</strong>`).join(' · ');

    detailRoot.innerHTML = `<div class="mback" id="mback"><div class="modal" role="dialog" aria-modal="true" aria-labelledby="mtitle"><div class="mhead"><div><h2 class="mtitle" id="mtitle">#${mod ? r.sim_rank : r.rank} ${esc(r.name)} ${bdg(r.watchlist ? 'bwl' : 'bea', r.watchlist ? 'Watchlist' : 'Additional')} ${vBdg(r.farm_verdict)}${mod ? bdg('bwn', 'Sandbox Preview') : ''}</h2><p class="subtitle"><code>${esc(r.slug)}</code> · fam <code>${esc(r.family_id)}</code> · ${esc(r.category || 'Uncategorized')} · ${esc((r.chains || []).join(', '))}</p></div>${btn('bs', 'id="close-detail" aria-label="Close detail"', 'Close (Esc)')}</div>${r.entity_note ? `<div class="cwarn"><strong>${esc(r.status_flag)}:</strong> ${esc(r.entity_note)}</div>` : ''}<div class="mgrid">` +
      `<div class="sbox"><h3>Valuation &amp; Launch-Odds Breakdown</h3>${kv('Expected Launch Value', fEx(r.implied_value_usd) + (mod ? ` (Lock ${fUsd(lr.implied_value_usd)})` : ''))}${kv('Conditional Cap (M1)', `${fEx(r.cond_cap_usd)} · P25–75 ${fUsd(r.p25_usd)}–${fUsd(r.p75_usd)}`)}${kv(`Launch Odds P(${S.sb.horizonM}m|tokenless)`, `${fProb(r.launch_odds_12m)} (F₀ ${fProb(ld.f0)}→F₁ ${fProb(ld.f1)})`)}` +
      bk(1, 'TVL → Cond Cap', `${fUsd(r.tvl_usd)} (<code>ln=${fx(ld.log_tvl, 3)}</code>) → <code>exp(${fx(c.intercept, 3)}+${fx(slp, 3)}×${fx(ld.log_tvl, 3)})${mod && S.sb.shockPct ? `×${fx(1 + S.sb.shockPct / 100, 2)}` : ''}=${fUsd(r.cond_cap_usd)}</code> (P10–90 ${fUsd(r.p10_usd)}–${fUsd(r.p90_usd)}).`) +
      bk(2, '7d Growth', `${fPct(r.change_7d)} → <code>g7=${fx(ld.g7, 3)}</code> → L5 term <code>${fx(g7w, 2)}×${fx(ld.g7, 3)}=${ld.g7_term >= 0 ? '+' : ''}${fx(ld.g7_term, 3)}</code>.`) +
      bk(3, 'Tokenless Age → Odds', `<strong>${fx(ld.age_yr, 2)}y</strong>${ld.age_imputed ? ' (imputed)' : ` (${esc(r.listed_at)})`} → <code>(F(${fx(ld.age_yr + S.sb.horizonM / 12, 2)}y)−F₀)/(1−F₀)=${fProb(r.launch_odds_12m)}</code> → EV <strong>${fUsd(r.implied_value_usd)}</strong>.`) +
      `<p class="subtitle" style="margin-top:4px">Rejected Cond: ${rejPrev}.</p><h3 style="margin-top:6px">5 Nearest Priced Peers</h3>${tbl('mtbl', [['Peer'], ['Cat'], ['TVL', 1], ['Mcap', 1], ['Mult', 1]], pRows)}</div>` +
      `<div class="sbox"><h3>Farm Route (${esc(RL[r.route_type] || r.route_type)})</h3>${kv('Product · Network', `${esc((rt && rt.product) || r.name)} · ${esc((rt && rt.network) || '—')}`)}${kv('Asset · Incentive', `${esc((rt && rt.asset) || '—')} · ${esc(r.incentive_status)}`)}${kv('Eligibility', esc((rt && rt.eligibility) || 'Verify docs first'))}${kv('Evidence · Access', `${esc(r.evidence_level)} · ${esc((rt && rt.access_date) || '2026-12-01')}`)}<ol class="slist">${r.farm_steps.map((s) => `<li>${esc(s)}</li>`).join('')}</ol><div class="refb"><span>Ref:</span><span class="reft" id="ref-url">${esc(site)}</span>${btn('bs', 'id="copy-ref"', 'Copy')}</div><h3 style="margin-top:6px">Break-Even Scenario (vs EV)</h3><div class="scg">${scFields}</div><div class="scout">${kv('Explicit Fees', '$' + fx(sc.explicit_cost, 2))}${kv('Opp + Effort', '$' + fx(sc.opportunity_cost + sc.effort_cost, 2))}${kv('Total Cost', '$' + fx(sc.total_cost, 2))}${kv('Exposed Cap', fEx(sc.principal_committed))}${kv('Break-even a×s', esc(fBe(sc.breakeven_a_times_s)))}${kv('Hyp. Receipt', esc(gTxt))}</div></div></div></div></div>`;

    const ft = byId(focusId || 'close-detail'); if (ft) ft.focus();
  }

  detailRoot.addEventListener('click', (e) => {
    if (e.target.id === 'mback' || e.target.id === 'close-detail') closeDetail();
    else if (e.target.id === 'copy-ref') {
      const el = byId('ref-url'), b = e.target, txt = el.textContent;
      const fb = () => { const rng = document.createRange(); rng.selectNodeContents(el); const s = window.getSelection(); s.removeAllRanges(); s.addRange(rng); b.textContent = 'Selected'; };
      if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(txt).then(() => { b.textContent = 'Copied'; }, fb); else fb();
    }
  });
  detailRoot.addEventListener('change', (e) => {
    if (!e.target.id || !e.target.id.startsWith('sc-')) return;
    const v = (x) => +byId(x).value || 0;
    S.scen = { capital: v('sc-cap'), days: v('sc-days'), oppRatePct: v('sc-opp'), hourlyRate: v('sc-hr'), allocPct: v('sc-alloc'), shareBps: v('sc-share') };
    renderDetail(e.target.id);
  });

  function openDetail(slug, el) {
    if (!lockedBySlug[slug]) return;
    S.selectedSlug = slug; S.lastFocusEl = el || document.activeElement;
    const rt = P.catalogs.routes && P.catalogs.routes[slug];
    S.scen.capital = (rt && rt.min_capital_usd) || 1000; S.scen.days = (rt && rt.elapsed_days) || 60;
    renderDetail('close-detail');
  }

  function closeDetail() {
    S.selectedSlug = null; detailRoot.innerHTML = '';
    if (S.lastFocusEl && S.lastFocusEl.focus) S.lastFocusEl.focus();
    S.lastFocusEl = null;
  }

  function render() {
    const rows = activeRows(), mod = isMod();
    const body = S.tab === 'board' ? renderBoard(rows) : S.tab === 'model' ? renderModel() : renderCensus();
    const tab = (id, lbl) => btn('tab-btn', `role="tab" data-tab="${id}" aria-selected="${S.tab === id}"`, lbl);
    appEl.innerHTML = renderHeader() +
      `<nav class="nav-row"><div class="tabs" role="tablist">${tab('board', `Ranked Board (${rows.length})`)}${tab('model', 'Model &amp; Live Validation')}${tab('census', '758 Census')}</div><div class="nright"><span class="modep${mod ? ' prev' : ''}">${mod ? 'Sandbox Preview' : 'Locked Fit'}</span>${mod && !S.sandboxOpen ? btn('bs', 'data-sb="reset"', 'Reset to Locked Fit') : ''}${btn('bs', `id="toggle-sandbox" data-sb="toggle" aria-expanded="${S.sandboxOpen}"`, S.sandboxOpen ? 'Hide Sandbox' : 'Parameter Sandbox')}</div></nav>` +
      `<main id="main-content">${body}</main>` +
      `<footer class="foot"><span>EV = P(12m|tokenless, L5) × Cond Cap (M1) · snapshot ${esc(rec.as_of)} · zero network.</span><span>radar.js (${esc(E.VERSION)})</span></footer>`;
  }

  appEl.addEventListener('click', (e) => {
    const b = e.target.closest('button'); if (!b || b.disabled) return;
    const d = b.dataset;
    if (d.tab) { S.tab = d.tab; render(); }
    else if (d.tier) { S.tier = d.tier; S.routeFilter = S.verdictFilter = 'all'; S.page = 1; render(); }
    else if (d.vfilter) { S.verdictFilter = S.verdictFilter === d.vfilter ? 'all' : d.vfilter; S.page = 1; render(); }
    else if (d.rfilter) { S.routeFilter = S.routeFilter === d.rfilter ? 'all' : d.rfilter; S.page = 1; render(); }
    else if (d.cfilter) { S.censusFilter = d.cfilter; S.censusPage = 1; render(); }
    else if (d.cpage) { S.censusPage = +d.cpage || 1; render(); }
    else if (d.slug) openDetail(d.slug, b);
    else if (d.page) { S.page = +d.page || 1; render(); }
    else if (d.action === 'reset') { S.tier = S.routeFilter = S.verdictFilter = S.category = S.chain = 'all'; S.search = ''; S.sortBy = 'rank_asc'; S.page = 1; render(); }
    else if (d.sb === 'toggle') { S.sandboxOpen = !S.sandboxOpen; if (S.tab !== 'board') S.tab = 'board'; render(); }
    else if (d.sb === 'reset' || b.id === 'sb-reset') { S.sb = { ...DEF_SB }; render(); if (S.selectedSlug) renderDetail(); }
  });
  appEl.addEventListener('input', (e) => {
    const el = e.target, m = { 'sb-slope': 'tvlSlope', 'sb-horizon': 'horizonM', 'sb-g7': 'g7Weight', 'sb-shock': 'shockPct' }[el.id];
    if (m) { S.sb[m] = +el.value; render(); const n = byId(el.id); if (n) n.focus(); }
    else if (el.id === 'q-search') { const pos = el.selectionStart; S.search = el.value; S.page = 1; render(); const n = byId('q-search'); if (n) { n.focus(); if (pos != null) n.setSelectionRange(pos, pos); } }
  });
  appEl.addEventListener('change', (e) => {
    const k = { 'q-cat': 'category', 'q-chain': 'chain', 'q-sort': 'sortBy' }[e.target.id];
    if (k) { S[k] = e.target.value; S.page = 1; render(); }
  });

  document.addEventListener('keydown', (e) => {
    if (!S.selectedSlug) return;
    if (e.key === 'Escape') { closeDetail(); return; }
    if (e.key === 'Tab') {
      const dlg = detailRoot.querySelector('.modal'); if (!dlg) return;
      const f = [...dlg.querySelectorAll('button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])')];
      if (!f.length) return;
      if (e.shiftKey && document.activeElement === f[0]) { e.preventDefault(); f[f.length - 1].focus(); }
      else if (!e.shiftKey && document.activeElement === f[f.length - 1]) { e.preventDefault(); f[0].focus(); }
    }
  });
  render();
})();
