/* Token Radar offline dashboard UI (classic file:// script).
 * Consumes window.RADAR_PAYLOAD (../data.js, outside dossier text) and recomputes
 * every row and integrity check live via window.RadarEngine (dashboard/radar.js).
 */
(function () {
  'use strict';
  const P = window.RADAR_PAYLOAD, E = window.RadarEngine;
  const appEl = document.getElementById('app'), detailRoot = document.getElementById('detail-root');
  if (!P || !E) { appEl.innerHTML = '<div class="integrity-strip fail">Missing ../data.js or ./radar.js</div>'; return; }

  const integrity = E.verifyIntegrity(P.board_rows, P.snapshot, P.catalogs, P.expected_fingerprint);
  const rec = integrity.recomputed, rows = P.board_rows.slice();
  const bySlug = Object.fromEntries(rows.map((r) => [r.slug, r]));
  const categories = [...new Set(rows.map((r) => r.category || 'Uncategorized'))].sort();
  const chains = [...new Set(rows.flatMap((r) => r.chains || []))].sort();

  const S = {
    tab: 'board', tier: 'all', search: '', category: 'all', chain: 'all',
    routeFilter: 'all', sortBy: 'rank_asc', page: 1, pageSize: 25,
    censusFilter: 'all', censusPage: 1, selectedSlug: null, lastFocusEl: null,
    scen: { capital: 1000, days: 60, oppRatePct: 4.5, hourlyRate: 25, allocPct: 0, shareBps: 0 }
  };

  const RL = {
    curator_market: 'Curated Vault', allocator_vault: 'Yield Vault', lending_supply: 'Lending Supply',
    restaking: 'Restaking', rwa_onboarding: 'RWA Vault', dex_liquidity: 'DEX / LP',
    derivatives: 'Perps / Margin', basis_stablecoin: 'Basis Stablecoin',
    prediction_market: 'Prediction Mkt', network_participation: 'Network / IBC', research_only: 'Research-Only'
  };
  const esc = (v) => String(v == null ? '' : v).replace(/[&<>"']/g, (m) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m]));
  const fUsd = (n) => {
    if (n == null || !Number.isFinite(n)) return '—';
    const a = Math.abs(n), s = n < 0 ? '-' : '';
    return a >= 1e9 ? `${s}$${(a / 1e9).toFixed(2)}B` : a >= 1e6 ? `${s}$${(a / 1e6).toFixed(1)}M` : a >= 1e3 ? `${s}$${(a / 1e3).toFixed(1)}K` : `${s}$${Math.round(a).toLocaleString('en-US')}`;
  };
  const fEx = (n) => (Number.isFinite(n) ? '$' + Math.round(n).toLocaleString('en-US') : '—');
  const fPct = (v) => (v == null || !Number.isFinite(v) ? '—' : (v >= 0 ? '+' : '') + v.toFixed(1) + '%');
  const fAge = (d) => (d == null ? 'Unknown' : d >= 365 ? (d / 365).toFixed(1) + 'y' : d + 'd');
  const bdg = (c, t, title) => `<span class="badge ${c}"${title ? ` title="${esc(title)}"` : ''}>${esc(t)}</span>`;
  const kv = (k, v) => `<div class="kv"><span>${k}</span><strong>${v}</strong></div>`;
  const pill = (attr, val, active, lbl) => `<button type="button" class="filter-pill${active ? ' active' : ''}" ${attr}="${val}">${lbl}</button>`;
  const scIn = (id, lbl, val, step, max) => `<div class="ctrl"><label for="${id}">${lbl}</label><input id="${id}" type="number" min="0"${max ? ` max="${max}"` : ''} step="${step}" value="${val}"></div>`;

  function getFilteredRows() {
    const q = S.search.trim().toLowerCase(), fl = P.snapshot.floor_usd;
    const out = rows.filter((r) => {
      if (S.tier === 'watchlist' && !r.watchlist) return false;
      if (S.tier === 'above' && (r.watchlist || r.tvl_usd < fl)) return false;
      if (S.tier === 'early' && (r.watchlist || r.tvl_usd >= fl)) return false;
      if (S.routeFilter === 'verified' && r.evidence_level !== 'verified_primary') return false;
      if (S.routeFilter === 'partial' && r.evidence_level !== 'provisional_partial') return false;
      if (S.routeFilter === 'research_only' && r.route_type !== 'research_only') return false;
      if (S.category !== 'all' && (r.category || 'Uncategorized') !== S.category) return false;
      if (S.chain !== 'all' && !(r.chains || []).includes(S.chain)) return false;
      if (q && !`${r.name} ${r.slug} ${r.category || ''} ${(r.chains || []).join(' ')}`.toLowerCase().includes(q)) return false;
      return true;
    });
    const ord = {
      rank_asc: (a, b) => a.rank - b.rank,
      tvl_desc: (a, b) => b.tvl_usd - a.tvl_usd || a.rank - b.rank,
      change_desc: (a, b) => (b.change_7d ?? -1e9) - (a.change_7d ?? -1e9) || a.rank - b.rank,
      age_desc: (a, b) => (b.age_days ?? -1) - (a.age_days ?? -1) || a.rank - b.rank,
      cost_asc: (a, b) => a.est_explicit_cost_usd - b.est_explicit_cost_usd || a.rank - b.rank,
      time_asc: (a, b) => a.active_min - b.active_min || a.rank - b.rank
    };
    return out.sort(ord[S.sortBy] || ord.rank_asc);
  }

  function renderHeader() {
    const cc = rec.census_counts, m1 = rec.locked_model.coef, sp = rec.validation.spread, lad = rec.validation.ladder, tot = rec.total_protocols;
    const ncv = P.diagnostics && P.diagnostics.nested_cv5;
    const nestTxt = ncv && ncv.typical_miss_x ? ` · Nested 1-SE ×${ncv.typical_miss_x.toFixed(2)}` : '';
    const intHtml = integrity.ok
      ? `<span><strong>PASS</strong> Recomputed ${integrity.board_count}/${rec.rows.length} rows in radar.js</span><span>Census: ${integrity.census_sum}/${integrity.raw_count}</span><span>Watchlist: ${integrity.watchlist_covered}/${integrity.watchlist_total}</span><span>Ranks 1–${integrity.board_count} monotone</span><span>Total Cap: ${fUsd(integrity.total_implied_usd)}</span><span>Seal: <code class="int-code">${esc(integrity.actual_fingerprint)} = main.ts</code></span>`
      : `<span><strong>INTEGRITY FAIL</strong> Expected seal ${esc(integrity.expected_fingerprint)}, got ${esc(integrity.actual_fingerprint)} (recomputed ${esc(integrity.recomputed_fingerprint)}).</span>`;

    const segs = [
      ['seg-wl', cc.ranked_watchlist, 'Watchlist'], ['seg-add', cc.ranked_additional, 'Additional'],
      ['seg-peer', cc.peer_priced, 'Priced Peers'], ['seg-tok', cc.token_other, 'Other Token'],
      ['seg-excl', cc.excluded_non_token, 'Excluded']
    ];
    return `<header class="topbar"><div class="brand-row"><div class="brand-mark" aria-hidden="true">TR</div><div><h1 class="title">Token Radar — Conditional Circulating Cap &amp; Costed Farm Routes</h1><p class="subtitle">Conditional circulating token cap if a no-token-record protocol launched on comparable snapshot terms (not FDV, launch odds, or airdrop forecast).</p></div></div><div class="meta-pills"><span class="meta-pill">Snapshot <strong>${esc(rec.as_of)}</strong></span><span class="meta-pill">Model <strong>M1 Huber-Ridge</strong></span><span class="meta-pill">Peers <strong>${cc.peer_priced} (${cc.peer_priced} fam)</strong></span><span class="meta-pill">Offline <strong>0 network</strong></span></div></header>` +
      `<div class="integrity-strip${integrity.ok ? '' : ' fail'}" role="status" aria-live="polite">${intHtml}</div>` +
      `<section class="summary-grid" aria-label="Census and model overview"><div class="card"><div class="card-head"><h2 class="card-title">758-Protocol Snapshot Census</h2><span class="card-note">Mutually exclusive · curator TVLs overlap host protocols</span></div><div class="census-bar" role="img" aria-label="758 protocol census bar">${segs.map(([k, n]) => `<div class="${k}" style="width:${(n / tot * 100).toFixed(2)}%"></div>`).join('')}</div><div class="census-legend">${segs.map(([k, n, l]) => `<span><i class="dot ${k}"></i>${l} <strong>${n}</strong></span>`).join('')}</div></div>` +
      `<div class="card"><div class="card-head"><h2 class="card-title">Locked M1 Diagnostics (Exposed Dev Data)</h2><span class="card-note">Family-disjoint CV · n=${sp.n}</span></div><div class="model-kpis"><div class="mkpi"><div class="mkpi-val">×${lad[1].cv5.miss_x.toFixed(2)}</div><div class="mkpi-lbl">Fixed M1 CV5 (LOO ×${lad[1].loo.miss_x.toFixed(2)}${nestTxt})</div></div><div class="mkpi"><div class="mkpi-val">${fUsd(Math.exp(m1.intercept))}</div><div class="mkpi-lbl">At $100M TVL (slope ${m1.log_tvl_100m.toFixed(3)})</div></div><div class="mkpi"><div class="mkpi-val">${(sp.cov50 * 100).toFixed(1)}% / ${(sp.cov80 * 100).toFixed(1)}%</div><div class="mkpi-lbl">Disjoint inner-cal P25–75 / P10–90</div></div></div><p class="model-foot"><strong>Estimands separated:</strong> Fixed M1 vs Nested 1-SE selection &amp; exposed recent cohort (n=19); see Model tab.</p></div></section>`;
  }

  function renderBoardView() {
    const filt = getFilteredRows(), pages = Math.max(1, Math.ceil(filt.length / S.pageSize));
    if (S.page > pages) S.page = pages;
    const pRows = filt.slice((S.page - 1) * S.pageSize, S.page * S.pageSize), fl = P.snapshot.floor_usd;
    const cnt = (fn) => rows.filter(fn).length;
    const opts = (arr, cur, lbl) => `<option value="all">All ${lbl} (${arr.length})</option>` + arr.map((c) => `<option value="${esc(c)}"${cur === c ? ' selected' : ''}>${esc(c)}</option>`).join('');

    const tbody = !pRows.length
      ? '<tr><td colspan="7"><div class="empty-state"><p>No protocols match the current filters.</p><button type="button" class="btn-primary" data-action="reset">Reset all filters</button></div></td></tr>'
      : pRows.map((r) => {
          const tb = r.watchlist ? bdg('b-wl', 'Watchlist') : (r.tvl_usd >= fl ? bdg('b-above', 'Above $50M') : bdg('b-early', 'Early'));
          const fb = r.ambiguity ? bdg('b-warn', 'Caveat', r.entity_note) : (r.status_flag === 'institutional_curator' ? bdg('b-early', 'Curator') : '');
          const rb = r.route_type === 'research_only' ? bdg('b-ro', 'Research-Only') : (r.evidence_level === 'verified_primary' ? bdg('b-ok', 'Verified Docs') : bdg('b-warn', 'Partial Verify'));
          const cost = r.route_type === 'research_only' ? `$0 exec · ~${r.active_min}m research` : `~$${r.est_explicit_cost_usd.toFixed(2)} fees · ${r.active_min}m / ${r.elapsed_days}d`;
          const chs = (r.chains || []).slice(0, 2).join(', ') + ((r.chains || []).length > 2 ? ' +' + (r.chains.length - 2) : '');
          return `<tr><td class="num"><strong>${r.rank}</strong></td><td><button type="button" class="proto-btn" data-slug="${esc(r.slug)}"><span class="proto-name">${esc(r.name)}${tb}${fb}</span><span class="proto-sub">${esc(r.category || 'Uncategorized')} · ${esc(chs)}</span></button></td><td class="num">${fUsd(r.tvl_usd)}</td><td class="num ${r.change_7d == null ? '' : r.change_7d >= 0 ? 'pos' : 'neg'}">${fPct(r.change_7d)}</td><td class="num" title="${esc(r.listed_at || 'unreported')}">${fAge(r.age_days)}</td><td class="num"><div class="val-main">${fUsd(r.implied_value_usd)}</div><div class="val-range">P25–75: ${fUsd(r.p25_usd)}–${fUsd(r.p75_usd)}</div></td><td class="route-cell"><div>${esc(RL[r.route_type] || r.route_type)} ${rb}</div><div class="route-sub">${esc(cost)}</div></td></tr>`;
        }).join('');

    const sorts = [
      ['rank_asc', 'Canonical Value Rank'], ['tvl_desc', 'TVL (High–Low)'], ['change_desc', '7d Change (High–Low)'],
      ['age_desc', 'Observed Age (Oldest)'], ['cost_asc', 'Est. Cost (Lowest)'], ['time_asc', 'Active Time (Shortest)']
    ].map(([v, l]) => `<option value="${v}"${S.sortBy === v ? ' selected' : ''}>${l}</option>`).join('');

    return `<section class="toolbar" aria-label="Filter and sort controls"><div class="pill-row">` +
      pill('data-tier', 'all', S.tier === 'all', `All (${rows.length})`) +
      pill('data-tier', 'watchlist', S.tier === 'watchlist', `Watchlist (${cnt((r) => r.watchlist)})`) +
      pill('data-tier', 'above', S.tier === 'above', `Above $50M (${cnt((r) => !r.watchlist && r.tvl_usd >= fl)})`) +
      pill('data-tier', 'early', S.tier === 'early', `Early &lt;$50M (${cnt((r) => !r.watchlist && r.tvl_usd < fl)})`) +
      pill('data-rfilter', 'verified', S.routeFilter === 'verified', `Verified Docs (${cnt((r) => r.evidence_level === 'verified_primary')})`) +
      pill('data-rfilter', 'partial', S.routeFilter === 'partial', `Partial / Verify (${cnt((r) => r.evidence_level === 'provisional_partial')})`) +
      pill('data-rfilter', 'research_only', S.routeFilter === 'research_only', `Research-Only (${cnt((r) => r.route_type === 'research_only')})`) +
      `</div><div class="controls-row"><div class="ctrl"><label for="q-search">Search protocol</label><input id="q-search" name="search" type="search" autocomplete="off" spellcheck="false" placeholder="Name, slug, chain…" value="${esc(S.search)}"></div>` +
      `<div class="ctrl"><label for="q-cat">Category</label><select id="q-cat" name="category">${opts(categories, S.category, 'categories')}</select></div>` +
      `<div class="ctrl"><label for="q-chain">Chain</label><select id="q-chain" name="chain">${opts(chains, S.chain, 'chains')}</select></div>` +
      `<div class="ctrl"><label for="q-sort">Sort view (keeps # rank)</label><select id="q-sort" name="sort">${sorts}</select></div>` +
      `<button type="button" class="btn-secondary" data-action="reset">Reset</button><span class="result-meta">Showing <strong>${filt.length}</strong> of ${rows.length} rows · click row for detail</span></div></section>` +
      `<div class="table-wrap"><table class="board"><thead><tr><th scope="col" class="num">#</th><th scope="col">Protocol &amp; Status</th><th scope="col" class="num">Snapshot TVL</th><th scope="col" class="num">7d Δ</th><th scope="col" class="num">Tracked</th><th scope="col" class="num">Conditional Cap &amp; OOF P25–75</th><th scope="col">Farm Route &amp; Est. Cost / Time</th></tr></thead><tbody>${tbody}</tbody></table>` +
      `<div class="pager"><span>Page ${S.page} of ${pages} (${filt.length} matching)</span><div class="pager-btns"><button type="button" class="btn-secondary" data-page="${S.page - 1}"${S.page <= 1 ? ' disabled' : ''}>Previous</button><button type="button" class="btn-secondary" data-page="${S.page + 1}"${S.page >= pages ? ' disabled' : ''}>Next</button></div></div></div>`;
  }

  function renderModelView() {
    const lad = rec.validation.ladder, sp = rec.validation.spread, c = rec.locked_model.coef;
    const byId = Object.fromEntries(lad.map((m) => [m.id, m]));
    const dg = P.diagnostics || {}, ncv = dg.nested_cv5, dnc = dg.disjoint_nested_cal, bm = dg.m1_vs_m0_boot, g3 = dg.m3_growth_boot;
    const trs = lad.map((m) => `<tr class="${m.status === 'locked' ? 'row-locked' : ''}"><td><strong>${esc(m.id)}</strong> ${m.status === 'locked' ? bdg('b-ok', 'Locked') : m.status === 'baseline' ? bdg('b-early', 'Baseline') : bdg('b-warn', 'Rejected')}<div class="proto-sub">${esc(m.label)}</div></td><td class="num">${m.cv5.med_ale.toFixed(3)} (×${m.cv5.miss_x.toFixed(2)})</td><td class="num">${(m.cv5.within_3x * 100).toFixed(1)}%</td><td class="num">×${m.loo.miss_x.toFixed(2)}</td><td class="num">×${m.recent.miss_x.toFixed(2)}</td></tr>`).join('');
    const nest = ncv ? `Nested 1-SE selection CV5 (embedded audit): <strong>×${ncv.typical_miss_x.toFixed(2)}</strong>${dnc ? ` (disjoint cal ${(dnc.disjoint_p25_p75_coverage * 100).toFixed(1)}%/${(dnc.disjoint_p10_p90_coverage * 100).toFixed(1)}%)` : ''}.` : '';
    const boot = bm ? `Paired family bootstrap M1 vs M0 (B=${bm.B}): ΔMedALE=${bm.obs_diff_med_ale.toFixed(3)} (SE ${bm.boot_se.toFixed(3)}; ${(bm.boot_share_a_lower * 100).toFixed(1)}% resamples lower for M1 — resample share, not a formal p-value).` : '';
    return `<div class="panel-grid"><div class="card"><h2 class="card-title">Model Ladder (Live in radar.js · Exposed Dev Data)</h2><p class="subtitle">5-fold family-disjoint CV (n=${sp.n}) &amp; exposed recent cohort (n=${byId.M1.recent.n}, ≥2025-06-01; involved in selection fallback, not untouched).</p><table class="mini-table"><thead><tr><th>Model</th><th class="num">Fixed CV5</th><th class="num">W/in 3×</th><th class="num">LOO Miss</th><th class="num">Exposed Recent</th></tr></thead><tbody>${trs}</tbody></table></div><div class="card"><h2 class="card-title">Separated Estimands, Calibration &amp; Limits</h2><p><strong>Locked M1 (live):</strong> <code>ln(cap) = ${c.intercept.toFixed(4)} + ${c.log_tvl_100m.toFixed(4)} × ln(TVL/$100M)</code> (Huber δ=1.35, λ=1.0, n=${rec.locked_model.nTrain}). Fixed M1 CV5 ×${byId.M1.cv5.miss_x.toFixed(2)} ≠ selection error. ${nest}</p><p><strong>Rejected &amp; Bootstrap:</strong> ${boot} M3 7d growth mixes price/flows${g3 ? ` (${(g3.sign_same_share * 100).toFixed(1)}% sign stability)` : ''}; M4/M5 age worsens exposed recent cohort (×${byId.M4.recent.miss_x.toFixed(2)}/×${byId.M5.recent.miss_x.toFixed(2)} vs ×${byId.M1.recent.miss_x.toFixed(2)}), motivating survivorship/regime hypotheses rather than proving cause.</p><p><strong>Spread vs Disjoint Calibration:</strong> Descriptive OOF quantiles (n=${sp.n}): P25–75 ×${sp.mult_p25}–×${sp.mult_p75}, P10–90 ×${sp.mult_p10}–×${sp.mult_p90}. Outer-family-disjoint inner 4-fold cross-fit coverage (live in radar.js, 5/5 leakage check ${dg.leakage_all_pass ? 'PASS' : 'check'}): <strong>${sp.disjoint_hit50}/${sp.n} (${(sp.cov50 * 100).toFixed(1)}%)</strong> &amp; <strong>${sp.disjoint_hit80}/${sp.n} (${(sp.cov80 * 100).toFixed(1)}%)</strong>. Empirical diagnostic, not a CI.</p></div></div>`;
  }

  function renderCensusView() {
    const all = rec.census_entries.filter((e) => S.censusFilter === 'all' || e.primary_state === S.censusFilter);
    const pages = Math.max(1, Math.ceil(all.length / 50));
    if (S.censusPage > pages) S.censusPage = pages;
    const shown = all.slice((S.censusPage - 1) * 50, S.censusPage * 50);
    const pills = ['all', 'ranked_watchlist', 'ranked_additional', 'peer_priced', 'token_other', 'excluded_non_token'].map((st) => pill('data-cfilter', st, S.censusFilter === st, esc(st))).join('');
    const trs = shown.map((e) => `<tr><td><strong>${esc(e.name)}</strong><div class="proto-sub">${esc(e.slug)} · ${esc(e.category || '—')}</div></td><td>${bdg('b-early', e.primary_state)}</td><td><code>${esc(e.rule_id)}</code></td><td class="num">${fUsd(e.tvl_usd)}</td><td class="num">${e.mcap_usd ? fUsd(e.mcap_usd) : '—'}</td><td>${esc(e.reason)}</td></tr>`).join('');
    return `<div class="card" style="margin-top:10px"><div class="card-head"><h2 class="card-title">Complete 758-Protocol Census &amp; Exclusions</h2><span class="card-note">Page ${S.censusPage}/${pages} (${all.length} matching)</span></div><div class="pill-row" style="margin-bottom:7px">${pills}</div><div class="table-wrap" style="margin-top:0"><table class="mini-table"><thead><tr><th>Protocol</th><th>Primary State</th><th>Rule ID</th><th class="num">TVL</th><th class="num">Mcap</th><th>Reason</th></tr></thead><tbody>${trs}</tbody></table><div class="pager"><span>Showing ${shown.length} of ${all.length}</span><div class="pager-btns"><button type="button" class="btn-secondary" data-cpage="${S.censusPage - 1}"${S.censusPage <= 1 ? ' disabled' : ''}>Prev</button><button type="button" class="btn-secondary" data-cpage="${S.censusPage + 1}"${S.censusPage >= pages ? ' disabled' : ''}>Next</button></div></div></div></div>`;
  }

  function renderDetail(focusId) {
    const r = S.selectedSlug && bySlug[S.selectedSlug];
    if (!r) { detailRoot.innerHTML = ''; return; }
    const rt = (P.catalogs.routes && P.catalogs.routes[r.slug]) || null;
    const peers = E.nearestPeers(r, rec.peers, 5), sc = E.computeScenarioEconomics(r.implied_value_usd, rt, S.scen);
    const c = rec.locked_model.coef, dp = rec.validation.domPeer || { slug: '—', delta: 0 }, site = (rt && rt.site) || ('defillama.com/protocol/' + r.slug);
    const pRows = peers.map((p) => `<tr><td><strong>${esc(p.name)}</strong> (${esc(p.symbol)})</td><td>${esc(p.category)}</td><td class="num">${fUsd(p.tvl_usd)}</td><td class="num">${fUsd(p.mcap_usd)}</td><td class="num">${p.mult.toFixed(2)}×</td></tr>`).join('');
    const bePct = sc.breakeven_a_times_s > 0 ? (sc.breakeven_a_times_s * 100).toExponential(2) + '%' : '0%';
    const gTxt = S.scen.allocPct > 0 && S.scen.shareBps > 0 ? `${fUsd(sc.gross_scenario)} (Net ${fUsd(sc.net_scenario)})` : 'Unknown ($0 valid downside)';

    detailRoot.innerHTML = `<div class="modal-backdrop" id="modal-backdrop"><div class="modal" role="dialog" aria-modal="true" aria-labelledby="modal-title"><div class="modal-head"><div><h2 class="modal-title" id="modal-title">#${r.rank} ${esc(r.name)} ${bdg(r.watchlist ? 'b-wl' : 'b-early', r.watchlist ? 'Watchlist' : 'Additional')}</h2><p class="subtitle">Slug: <code>${esc(r.slug)}</code> · Family: <code>${esc(r.family_id)}</code> · ${esc(r.category || 'Uncategorized')} · Chains: ${esc((r.chains || []).join(', '))}</p></div><button type="button" class="btn-secondary" id="close-detail" aria-label="Close protocol detail">Close (Esc)</button></div>${r.entity_note ? `<div class="callout-warn"><strong>Qualification (${esc(r.status_flag)}):</strong> ${esc(r.entity_note)}</div>` : ''}<div class="modal-grid">` +
      `<div class="section-box"><h3>Conditional Token Valuation (M1)</h3>${kv('Conditional Circulating Cap (M1)', fEx(r.implied_value_usd))}${kv('Descriptive OOF P25–75 (n=89)', `${fUsd(r.p25_usd)} – ${fUsd(r.p75_usd)}`)}${kv('Descriptive OOF P10–90 (n=89)', `${fUsd(r.p10_usd)} – ${fUsd(r.p90_usd)}`)}${kv('TVL / 7d Δ / Tracked Age', `${fUsd(r.tvl_usd)} · ${fPct(r.change_7d)} · ${fAge(r.age_days)}`)}<p class="subtitle" style="margin-top:6px"><code>exp(${c.intercept.toFixed(4)} + ${c.log_tvl_100m.toFixed(4)} × ln(${Math.round(r.tvl_usd).toLocaleString('en-US')}/1e8))</code>. Rejected previews: M2 Cat <strong>${fUsd(r.sensitivity.M2_t16)}</strong> · M3 +7d <strong>${fUsd(r.sensitivity.M3)}</strong> · M4 +Age <strong>${fUsd(r.sensitivity.M4)}</strong>.</p><h3 style="margin-top:9px">5 Nearest Independent Priced Peers</h3><table class="mini-table"><thead><tr><th>Peer</th><th>Category</th><th class="num">TVL</th><th class="num">Mcap</th><th class="num">Cap/TVL</th></tr></thead><tbody>${pRows}</tbody></table><p class="subtitle" style="margin-top:5px">Live dominant-peer drop (${esc(dp.slug)}) shifts M1 slope ${dp.delta >= 0 ? '+' : ''}${dp.delta.toFixed(3)}. listed_at is DefiLlama tracking start, not TGE.</p></div>` +
      `<div class="section-box"><h3>Protocol-Specific Farm Route (${esc(RL[r.route_type] || r.route_type)})</h3>${kv('Product & Network', `${esc((rt && rt.product) || r.name)} · ${esc((rt && rt.network) || '—')}`)}${kv('Asset & Incentive', `${esc((rt && rt.asset) || '—')} · ${esc(r.incentive_status)}`)}${kv('Evidence & Access', `${esc(r.evidence_level)}${rt && rt.access_date ? ' · ' + esc(rt.access_date) : ''}`)}<ol class="step-list">${r.farm_steps.map((s) => `<li>${esc(s)}</li>`).join('')}</ol><div class="ref-box"><span>Reference (plain text):</span><span class="ref-text" id="ref-url-text">${esc(site)}</span><button type="button" class="btn-secondary" id="copy-ref">Copy / Select</button></div><h3 style="margin-top:9px">Break-Even Cost &amp; Scenario Panel (Assumptions)</h3><div class="scen-grid">${scIn('sc-cap', 'Capital D ($)', S.scen.capital, 100)}${scIn('sc-days', 'Horizon T (d)', S.scen.days, 15)}${scIn('sc-opp', 'Opp. Rate r (%)', S.scen.oppRatePct, 0.5)}${scIn('sc-hr', 'Effort ($/hr)', S.scen.hourlyRate, 5)}${scIn('sc-alloc', 'Unverified Alloc a (%)', S.scen.allocPct, 1, 100)}${scIn('sc-share', 'Unverified Share s (bps)', S.scen.shareBps, 0.5, 10000)}</div><div class="scen-out">${kv('Explicit Fees + Slip', '$' + sc.explicit_cost.toFixed(2))}${kv('Opp. + Effort Cost', '$' + (sc.opportunity_cost + sc.effort_cost).toFixed(2))}${kv('Total Scenario Cost', '$' + sc.total_cost.toFixed(2))}${kv('Principal Exposed', fEx(sc.principal_committed))}${kv('Break-even a × s', esc(bePct))}${kv('Hypothetical Receipt', esc(gTxt))}</div></div></div></div></div>`;

    document.getElementById('close-detail').addEventListener('click', closeDetail);
    const ft = document.getElementById(focusId || 'close-detail'); if (ft) ft.focus();
    document.getElementById('modal-backdrop').addEventListener('click', (e) => { if (e.target.id === 'modal-backdrop') closeDetail(); });
    document.getElementById('copy-ref').addEventListener('click', function () {
      const el = document.getElementById('ref-url-text'), btn = this;
      const selFb = () => { const rng = document.createRange(); rng.selectNodeContents(el); const s = window.getSelection(); s.removeAllRanges(); s.addRange(rng); btn.textContent = 'Selected'; };
      if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(site).then(() => { btn.textContent = 'Copied'; }, selFb); else selFb();
    });
    ['sc-cap', 'sc-days', 'sc-opp', 'sc-hr', 'sc-alloc', 'sc-share'].forEach((id) => {
      document.getElementById(id).addEventListener('change', () => {
        S.scen = { capital: +document.getElementById('sc-cap').value || 0, days: +document.getElementById('sc-days').value || 0, oppRatePct: +document.getElementById('sc-opp').value || 0, hourlyRate: +document.getElementById('sc-hr').value || 0, allocPct: +document.getElementById('sc-alloc').value || 0, shareBps: +document.getElementById('sc-share').value || 0 };
        renderDetail(id);
      });
    });
  }

  function openDetail(slug, el) {
    if (!bySlug[slug]) return;
    S.selectedSlug = slug; S.lastFocusEl = el || document.activeElement;
    const rt = P.catalogs.routes && P.catalogs.routes[slug];
    S.scen.capital = (rt && rt.min_capital_usd) || 1000;
    S.scen.days = (rt && rt.elapsed_days) || 60;
    renderDetail('close-detail');
  }

  function closeDetail() {
    S.selectedSlug = null; detailRoot.innerHTML = '';
    if (S.lastFocusEl && S.lastFocusEl.focus) S.lastFocusEl.focus();
    S.lastFocusEl = null;
  }

  function render() {
    const body = S.tab === 'board' ? renderBoardView() : (S.tab === 'model' ? renderModelView() : renderCensusView());
    const tab = (id, lbl) => `<button type="button" class="tab-btn" role="tab" data-tab="${id}" aria-selected="${S.tab === id}">${lbl}</button>`;
    appEl.innerHTML = renderHeader() +
      `<nav class="nav-row" aria-label="Dashboard sections"><div class="tabs" role="tablist">${tab('board', `Ranked Board (${rows.length})`)}${tab('model', 'Model &amp; Validation (M0–M5)')}${tab('census', '758-Protocol Census &amp; Peers')}</div><span class="card-note">Live engine: dashboard/radar.js · data &amp; audit: ../data.js (outside dossier text)</span></nav>` +
      `<main id="main-content">${body}</main>` +
      `<footer class="footer-note"><span>Conditional valuation from sealed DefiLlama snapshot (${esc(rec.as_of)}). Not financial advice or launch odds; zero network.</span><span>Engine: dashboard/radar.js (${esc(E.VERSION)})</span></footer>`;

    const on = (sel, fn) => appEl.querySelectorAll(sel).forEach((b) => b.addEventListener('click', () => fn(b)));
    const onId = (id, ev, fn) => { const el = document.getElementById(id); if (el) el.addEventListener(ev, () => fn(el)); };
    on('[data-tab]', (b) => { S.tab = b.dataset.tab; render(); });
    on('[data-tier]', (b) => { S.tier = b.dataset.tier; S.routeFilter = 'all'; S.page = 1; render(); });
    on('[data-rfilter]', (b) => { S.routeFilter = S.routeFilter === b.dataset.rfilter ? 'all' : b.dataset.rfilter; S.page = 1; render(); });
    on('[data-cfilter]', (b) => { S.censusFilter = b.dataset.cfilter; S.censusPage = 1; render(); });
    on('[data-cpage]', (b) => { S.censusPage = +b.dataset.cpage || 1; render(); });
    on('[data-slug]', (b) => openDetail(b.dataset.slug, b));
    on('[data-page]', (b) => { S.page = +b.dataset.page || 1; render(); });
    on('[data-action="reset"]', () => { S.tier = S.routeFilter = S.category = S.chain = 'all'; S.search = ''; S.sortBy = 'rank_asc'; S.page = 1; render(); });
    onId('q-search', 'input', (el) => { const pos = el.selectionStart; S.search = el.value; S.page = 1; render(); const n = document.getElementById('q-search'); if (n) { n.focus(); if (pos != null) n.setSelectionRange(pos, pos); } });
    onId('q-cat', 'change', (el) => { S.category = el.value; S.page = 1; render(); });
    onId('q-chain', 'change', (el) => { S.chain = el.value; S.page = 1; render(); });
    onId('q-sort', 'change', (el) => { S.sortBy = el.value; S.page = 1; render(); });
  }

  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && S.selectedSlug) closeDetail(); });
  render();
})();
