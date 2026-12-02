/* Token Radar v5 offline editorial UI (classic file:// script). */
(function () {
  'use strict';
  const P = window.RADAR_PAYLOAD, E = window.RadarEngine, $ = (id) => document.getElementById(id), appEl = $('app');
  if (!P || !E) { appEl.innerHTML = '<div class="int-bar fail">Missing data/engine</div>'; return; }

  const { abs, exp, log10, max, min, round } = Math;
  const ig = E.verifyIntegrity(P.board_rows, P.snapshot, P.catalogs, P.expected_fingerprint), rec = ig.rec, locked = rec.rows.slice();
  const { census_counts: cc, validation: vl, launch_model: lf, bootstrap: bt, locked_model: lm } = rec, { spread: sd, ladder: mLad } = vl, lLad = lf.ladder;
  const bySlug = Object.fromEntries(locked.map((r) => [r.slug, r])), rMap = (P.catalogs && P.catalogs.routes) || {};
  const cats = [...new Set(locked.map((r) => r.category || 'Uncat'))].sort(), chains = [...new Set(locked.flatMap((r) => r.chains || []))].sort();
  const DEF_SB = { tvlSlope: round(lm.coef.log_tvl_100m * 1e3) / 1e3, horizonM: 12, g7Weight: round(lf.coef.g7 * 100) / 100, shockPct: 0 };
  const S = { tab: 'board', tier: 'all', verdict: 'all', search: '', category: 'all', chain: 'all', sortBy: 'rank_asc', page: 1, cFilter: 'all', cPage: 1, slug: null, last: null, sbOpen: false, sb: { ...DEF_SB }, econ: { ...E.DEFAULT_ECON } };
  const RL = { curator_market: 'Curated Vault', allocator_vault: 'Yield Vault', lending_supply: 'Lending', rwa_onboarding: 'RWA Vault', dex_liquidity: 'DEX/LP', derivatives: 'Perps', basis_stablecoin: 'Basis', research_only: 'Research' };
  const rLbl = (t) => RL[t] || (t ? t[0].toUpperCase() + t.slice(1).replace(/_/g, ' ') : 'Research');

  const esc = (v) => String(v == null ? '' : v).replace(/[&<>"']/g, (m) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m]));
  const fx = (n, d) => n.toFixed(d), f1 = (n) => n.toFixed(1), f$ = (n, d) => '$' + fx(n, d), loc = (n) => round(n).toLocaleString('en-US'), mid = (a) => a.slice().sort((x, y) => x - y)[a.length >> 1] || 0;
  const dv = (c, h) => `<div class="${c}">${h}</div>`, sp = (c, h) => `<span class="${c}">${h}</span>`, st = (h) => `<b>${h}</b>`, cd = (h) => `<code class="code">${h}</code>`, nt = (h) => `<p class="sub ev-note">${h}</p>`;
  const c2 = (a, b, cl) => dv('vmain' + (cl ? ' ' + cl : ''), a) + dv('sub', b), s2 = (a, b) => dv('sub', a) + dv('sub', b);
  const fUsd = (n) => { if (n == null || !Number.isFinite(n)) return '—'; const a = abs(n), s = n < 0 ? '-' : ''; return a >= 1e9 ? `${s}$${fx(a / 1e9, 2)}B` : a >= 1e6 ? `${s}$${f1(a / 1e6)}M` : a >= 1e3 ? `${s}$${f1(a / 1e3)}K` : `${s}$${loc(a)}`; };
  const fSign = (n) => (n == null || !Number.isFinite(n) ? '—' : `${n >= 0 ? '+' : '-'}$${loc(abs(n))}`);
  const fEx = (n) => (Number.isFinite(n) ? '$' + loc(n) : '—'), fPct = (v) => (v == null || !Number.isFinite(v) ? '—' : (v >= 0 ? '+' : '') + f1(v) + '%');
  const fProb = (p) => (Number.isFinite(p) ? f1(p * 100) + '%' : '—'), fAge = (d) => (d == null ? 'Imputed' : d >= 365 ? f1(d / 365) + 'y' : d + 'd');
  const bdg = (c, t, ttl) => `<span class="bd ${c}"${ttl ? ` title="${esc(ttl)}"` : ''}>${t}</span>`;
  const vBdg = (v) => bdg(v === 'farm' ? 'bok' : v === 'marginal' ? 'bwn' : 'bsk', v === 'farm' ? 'FARM' : v === 'marginal' ? 'MARGINAL' : 'SKIP');
  const stTag = (s) => bdg(s === 'locked' ? 'bok' : s === 'baseline' ? 'bea' : s === 'noise_control' ? 'bsk' : 'bwn', s === 'locked' ? 'Kept' : s === 'baseline' ? 'Base' : s === 'noise_control' ? 'Noise' : 'Not kept');
  const btn = (cls, attrs, lbl) => `<button type="button" class="${cls}" ${attrs}>${lbl}</button>`;
  const pill = (k, v, l, cur, ex) => btn(`fpill${ex || ''}${cur === v ? ' active' : ''}`, `data-${k}="${v}"`, l);
  const opt = (v, l, cur) => `<option value="${esc(v)}"${cur === v ? ' selected' : ''}>${esc(l)}</option>`;
  const tr = (cs, cls) => `<tr${cls ? ` class="${cls}"` : ''}>${cs.map((c) => Array.isArray(c) ? `<td class="${c[1]}">${c[0]}</td>` : `<td>${c}</td>`).join('')}</tr>`;
  const tbl = (cls, hs, b) => `<table class="${cls}"><thead><tr>${hs.map(([t, n]) => `<th${n ? ` class="${typeof n === 'string' ? n : 'num'}"` : ''}>${t}</th>`).join('')}</tr></thead><tbody>${b}</tbody></table>`;
  const card = (t, n, b) => dv('card', dv('card-head', `<h2 class="lbl ctitle">${t}</h2>${n ? sp('sub', n) : ''}`) + b);
  const tile = (l, v, s) => dv('btile', dv('lbl', l) + dv('bench-v', v) + dv('sub', s));
  const isMod = () => abs(S.sb.tvlSlope - DEF_SB.tvlSlope) > 1e-4 || S.sb.horizonM !== DEF_SB.horizonM || abs(S.sb.g7Weight - DEF_SB.g7Weight) > 1e-4 || S.sb.shockPct !== DEF_SB.shockPct;
  const activeRows = () => (isMod() ? E.simulateSandbox(rec, P.catalogs, S.sb, S.econ) : locked).map((r) => ({ ...r, _dc: E.computeDollarEcon(r, rMap[r.slug] || null, S.econ, isMod() ? S.sb.tvlSlope : lm.coef.log_tvl_100m) }));
  const pager = (cur, tot, lbl, attr) => dv('pager', `<span>${lbl}</span>${dv('row', btn('bs', `${attr}="${cur - 1}"${cur <= 1 ? ' disabled' : ''}`, 'Prev') + btn('bs', `${attr}="${cur + 1}"${cur >= tot ? ' disabled' : ''}`, 'Next'))}`);

  function getFiltered(rows) {
    const q = S.search.trim().toLowerCase(), fl = P.snapshot.floor_usd, rk = (r) => r.sim_rank || r.rank;
    const key = { rank_asc: rk, nph_desc: (r) => -(r._dc.nph ?? -1e9), net_desc: (r) => -(r._dc.is_ro ? -1e9 : r._dc.net), drop_desc: (r) => -(r._dc.is_ro ? -1 : r._dc.gross), odds_desc: (r) => -r.launch_odds_12m, tvl_desc: (r) => -r.tvl_usd, change_desc: (r) => -(r.change_7d ?? -1e9), cost_asc: (r) => (r._dc.is_ro ? 1e9 : r._dc.explicit) }[S.sortBy] || rk;
    return rows.filter((r) => {
      if (S.verdict !== 'all' && r._dc.verdict !== S.verdict) return false;
      if (S.tier === 'watchlist' ? !r.watchlist : S.tier === 'above' ? r.watchlist || r.tvl_usd < fl : S.tier === 'early' && (r.watchlist || r.tvl_usd >= fl)) return false;
      if ((S.category !== 'all' && (r.category || 'Uncat') !== S.category) || (S.chain !== 'all' && !(r.chains || []).includes(S.chain))) return false;
      return !q || `${r.name} ${r.slug} ${r.category || ''} ${(r.chains || []).join(' ')}`.toLowerCase().includes(q);
    }).sort((a, b) => key(a) - key(b) || rk(a) - rk(b));
  }

  function peerSvg() {
    const c = lm.coef, W = 360, H = 110, L = 34, R = 10, T = 7, B = 18, x0 = 6.5, x1 = 10.2, y0 = 5, y1 = 10.2;
    const sx = (v) => L + ((v - x0) / (x1 - x0)) * (W - L - R), sy = (v) => H - B - ((v - y0) / (y1 - y0)) * (H - T - B), pr = (lx) => (c.intercept + c.log_tvl_100m * (lx * Math.LN10 - Math.log(1e8))) / Math.LN10;
    const d25 = log10(sd.mult_p25), d75 = log10(sd.mult_p75), xA = sx(x0), xB = sx(x1), yA = pr(x0), yB = pr(x1), pt = (x, y) => `${f1(x)},${f1(y)}`;
    const gl = (a, b, e, f) => `<line x1="${f1(a)}" y1="${f1(b)}" x2="${f1(e)}" y2="${f1(f)}" stroke="#eceae2"/>`, tx = (x, y, t, a) => `<text x="${f1(x)}" y="${f1(y)}" font-size="8.4" fill="#64748b" text-anchor="${a}">${t}</text>`;
    const gr = [[7, '$10M'], [8, '$100M'], [9, '$1B'], [10, '$10B']].map(([v, l]) => gl(sx(v), T, sx(v), H - B) + tx(sx(v), H - 4, l, 'middle')).join('') + [[6, '$1M'], [7, '$10M'], [8, '$100M'], [9, '$1B']].map(([v, l]) => gl(L, sy(v), W - R, sy(v)) + tx(L - 4, sy(v) + 3, l, 'end')).join('');
    const dots = rec.peers.map((p) => `<circle cx="${f1(sx(max(x0, min(x1, log10(max(1e6, p.tvl_usd))))))}" cy="${f1(sy(max(y0, min(y1, log10(max(1e5, p.mcap_usd))))))}" r="2.2" fill="#2563eb" fill-opacity=".66"/>`).join('');
    return `<svg class="scat-svg" viewBox="0 0 ${W} ${H}" role="img" aria-label="89 peers">${gr}<polygon points="${pt(xA, sy(yA + d75))} ${pt(xB, sy(yB + d75))} ${pt(xB, sy(yB + d25))} ${pt(xA, sy(yA + d25))}" fill="#0d9488" fill-opacity=".14"/><line x1="${f1(xA)}" y1="${f1(sy(yA))}" x2="${f1(xB)}" y2="${f1(sy(yB))}" stroke="#0f766e" stroke-width="2"/>${dots}<text x="${L + 4}" y="${T + 9}" font-size="8.4" font-weight="700" fill="#0f766e">M1 β=${fx(c.log_tvl_100m, 2)} · P25–P75</text>${tx(W - R, T + 9, 'X: TVL · Y: Mcap', 'end')}</svg>`;
  }

  function ladderTbl(isM, full) {
    const src = isM ? mLad : lLad, list = full ? src : (isM ? [0, 1, 2, 3, 5].map((i) => src[i]) : src.slice(0, 5));
    const hdr = isM ? [['Spec'], ['CV5', 1], ['≤3×', 1]].concat(full ? [['LOO', 1], ['Recent', 1]] : [['Recent', 1]]) : [['Spec'], ['CV5 Br', 1], ['CV5 LL', 1], ['Temp Br', 1]].concat(full ? [['Temp LL', 1]] : []);
    return tbl('mtbl', hdr, list.map((m) => {
      const nm = `${st(full ? m.id : isM ? m.id.replace('_t16', '') : m.id.split('_')[0])} ${stTag(m.status)}${full ? dv('sub', m.label) : ''}`;
      const cs = isM ? [[(full ? `${fx(m.cv5.med_ale, 3)} (` : '') + '×' + fx(m.cv5.miss_x, 2) + (full ? ')' : ''), 'num'], [f1(m.cv5.within_3x * 100) + '%', 'num']].concat(full ? [['×' + fx(m.loo.miss_x, 2), 'num']] : [], [['×' + fx(m.recent.miss_x, 2), 'num']])
        : [[fx(m.cv5.brier, 4), 'num'], [fx(m.cv5.logloss, 4), 'num'], [fx(m.temporal.brier, 4), 'num']].concat(full ? [[fx(m.temporal.logloss, 4), 'num']] : []);
      return tr([nm].concat(cs), m.status === 'locked' ? 'rlock' : '');
    }).join(''));
  }

  function scenBar(compact) {
    const ec = S.econ, mk = (k, vs, f) => vs.map((v) => btn(`scbtn${ec[k] === v ? ' active' : ''}`, `data-econ="${k}" data-val="${v}"`, f(v))).join('');
    return dv('srow', sp('row', sp('lbl', 'Ticket') + mk('ticket', [1e3, 5e3, 25e3], (v) => '$' + v / 1e3 + 'K')) + sp('row', sp('lbl', 'Drop') + mk('dropPct', [3.5, 7, 14], (v) => v + '%')) + sp('row', sp('lbl', 'T-Bill') + mk('tbillPct', [0, 4, 8], (v) => v + '%')) + sp('row', sp('lbl', 'Horizon') + sp('scbtn active', ec.weeks + ' wk')) + (compact ? '' : sp('sub ml', `${ec.tbillPct}% TB = ${st(f$(ec.ticket * (ec.tbillPct / 100) * (ec.weeks / 52), 2))} · ${st('FARM')} = Net&gt;$0 &amp; ≥$25/hr`)));
  }

  function renderBoard(rows) {
    const tot = rec.total_protocols, c = lm.coef, lc = lf.coef, ec = S.econ, mod = isMod(), { tvlSlope, horizonM, g7Weight, shockPct } = S.sb;
    const totEv = rows.reduce((s, r) => s + r.implied_value_usd, 0), medC = mid(rows.map((r) => r.cond_cap_usd));
    const vc = { farm: 0, marginal: 0, skip: 0 }; let topF = null;
    rows.forEach((r) => { vc[r._dc.verdict]++; if (!r._dc.is_ro && (!topF || r._dc.nph > topF._dc.nph)) topF = r; });
    const kpis = [
      ['Board Implied EV', fUsd(totEv), `${rows.length} pre-token · ${cc.excluded_non_token} excl`],
      ['Median Cond. Cap', fUsd(medC), `P25–75 ×${fx(sd.mult_p25, 2)}–×${fx(sd.mult_p75, 2)}`],
      ['Actionable FARM', vc.farm, `${vc.marginal} Marginal · ${vc.skip} Skip ($${ec.ticket / 1e3}K)`, vc.farm > 0 ? 'pos' : ''],
      ['Top Net / Hour', topF ? fSign(topF._dc.nph) + '/hr' : '—', topF ? `${esc(topF.name)} (${fSign(topF._dc.net)})` : 'None', topF && topF._dc.nph > 0 ? 'pos' : ''],
      ['M1 CV5 / Disjoint', '×' + fx(mLad[1].cv5.miss_x, 2), `${f1(sd.cov50 * 100)}% / ${f1(sd.cov80 * 100)}% cal`],
      ['L5 Brier (n=493)', fx(lLad[4].cv5.brier, 4), `vs ${fx(lLad[0].cv5.brier, 3)} const · ${fx(lLad[1].cv5.brier, 3)} noise`],
    ].map(([l, v, s, cl]) => dv('kcard', dv('lbl klbl', l) + dv(`kval${cl ? ' ' + cl : ''}`, v) + dv('sub klbl', s))).join('');
    const segs = [['swl', cc.ranked_watchlist, 'WL'], ['sadd', cc.ranked_additional, 'Add'], ['speer', cc.peer_priced, 'Peers'], ['stok', cc.token_other, 'Other'], ['sexcl', cc.excluded_non_token, 'Excl']];
    const top = `<section class="kgrid">${kpis}</section>` +
      dv('acc-bar', sp('lbl', '758-Protocol Accounting') + `<div class="cbar" role="img" aria-label="758 bar">${segs.map(([k, n]) => `<div class="${k}" style="width:${fx(n / tot * 100, 2)}%"></div>`).join('')}</div>` + dv('row sub', segs.map(([k, n, l]) => `<span><i class="dot ${k}"></i>${l} ${st(n)}</span>`).join(''))) +
      `<section class="ev-grid">${card('M1 Value Ladder (n=89)', `B=${bt.B} boot`, ladderTbl(1, 0) + nt(`${st('Kept M1:')} β_TVL ${st(`${fx(c.log_tvl_100m, 3)}±${fx(bt.m1.t_se, 3)}`)} (${bt.m1.t_sh}% sign-hold). Extra terms failed recent.`))}${card('L5 Launch Odds (n=493)', 'CV5 + 70/30 Temp', ladderTbl(0, 0) + nt(`${st('Kept L5:')} Age +${fx(lc.log_age, 2)}±${fx(bt.l5.a_se, 2)}, TVL +${fx(lc.log_tvl, 2)}±${fx(bt.l5.t_se, 2)}, 7d ${fx(lc.g7, 2)}±${fx(bt.l5.g_se, 2)} (100% hold).`))}${card('Peer Fit: TVL vs Mcap (89)', '50.6% / 79.8% Disjoint', peerSvg() + nt(`Sublinear β=${fx(c.log_tvl_100m, 2)}&lt;1 dilutes mega-TVL drops below 4% TB.`))}</section>`;

    const sbHtml = !S.sbOpen ? '' : `<section class="sbbox${mod ? ' active' : ''}">${dv('card-head', `<h2 class="lbl ctitle">${mod ? 'Sandbox (Live)' : 'Sandbox (Locked)'}</h2>${btn('bs', `id="sb-reset" data-sb="reset"${mod ? '' : ' disabled'}`, 'Reset Fit')}`)}${dv('sbg', [['sb-slope', 'β_TVL', tvlSlope, .15, .85, .01, fx(tvlSlope, 3)], ['sb-horizon', 'Horizon', horizonM, 6, 24, 3, horizonM + 'm'], ['sb-g7', 'β_g7', g7Weight, -3.5, 2, .1, fx(g7Weight, 2)], ['sb-shock', 'Shock', shockPct, -50, 100, 5, (shockPct >= 0 ? '+' : '') + shockPct + '%']].map(([id, l, v, mn, mx, stp, d]) => dv('sbc', `<label for="${id}">${l}<b class="sbv">${d}</b></label><input id="${id}" type="range" min="${mn}" max="${mx}" step="${stp}" value="${v}">`)).join(''))}${dv('sbd sub', `<span>EV: ${st(fUsd(totEv))} (Lock ${fUsd(rec.board_total_implied_usd)})</span><span>H: ${st(horizonM + 'm')}</span>`)}</section>`;

    const filt = getFiltered(rows), pages = max(1, Math.ceil(filt.length / 25));
    if (S.page > pages) S.page = pages;
    const pRows = filt.slice((S.page - 1) * 25, S.page * 25), fl = P.snapshot.floor_usd, cnt = (fn) => rows.filter(fn).length;
    const pos = (v) => max(2, min(98, ((log10(max(1e5, v)) - 5) / 4.5) * 100)), vCl = { farm: 'pos', marginal: 'amb', skip: 'neg' };
    const tbody = !pRows.length ? `<tr><td colspan="8">${dv('empty', `<p>No protocols match.</p>${btn('bp', 'data-action="reset"', 'Reset')}`)}</td></tr>` : pRows.map((r) => {
      const dc = r._dc, tb = r.watchlist ? bdg('bwl', 'WL') : r.tvl_usd >= fl ? bdg('bab', '≥$50M') : bdg('bea', 'Early'), fb = r.ambiguity ? bdg('bwn', 'Caveat', r.entity_note) : r.status_flag === 'institutional_curator' ? bdg('bea', 'Curator') : '';
      const chs = (r.chains || []).slice(0, 2).join(', ') + ((r.chains || []).length > 2 ? ' +' + (r.chains.length - 2) : '');
      const rk = mod && r.sim_rank !== r.rank ? st(r.sim_rank) + dv('sub', 'Lock #' + r.rank) : st(r.rank) + dv('sub', r.rank_lo + '–' + r.rank_hi);
      const p25 = pos(r.p25_usd), p75 = pos(r.p75_usd), trk = `<span class="rtrack"><span class="rspan" style="left:${f1(p25)}%;width:${f1(max(4, p75 - p25))}%"></span><span class="rdot" style="left:${f1(pos(r.cond_cap_usd))}%"></span></span>`;
      const odds = dv('bar-wrap', sp('vmain', fProb(r.launch_odds_12m)) + `<span class="obar"><span class="ofill" style="width:${f1(min(100, r.launch_odds_12m * 100))}%"></span></span>`) + dv('sub', horizonM + 'm ' + (mod ? 'sim' : 'L5'));
      const drop = dc.is_ro ? s2('No route', '$0 fees') : c2(f$(dc.gross, dc.gross >= 100 ? 0 : 1), `Fees ${f$(dc.explicit, 1)} + TB ${f$(dc.tbill, 0)}`);
      const nph = dc.is_ro ? s2('—', 'Research') : c2(fSign(dc.nph) + '/hr', `Net ${fSign(dc.net)} · ${r.active_min}m`, vCl[dc.verdict]);
      return tr([[rk, 'num'], btn('pbtn', `data-slug="${r.slug}"`, sp('pname', esc(r.name) + tb + fb) + sp('sub', esc(r.category || 'Uncat') + ' · ' + esc(chs))), [st(fUsd(r.tvl_usd)) + dv('sub', sp(r.change_7d == null ? '' : r.change_7d >= 0 ? 'pos' : 'neg', fPct(r.change_7d)) + ' · ' + fAge(r.age_days)), 'num'], [odds, 'num'], [c2(fUsd(r.implied_value_usd), trk + fUsd(r.p25_usd) + '–' + fUsd(r.p75_usd)), 'num'], [drop, 'num'], [nph, 'num'], `<div>${vBdg(dc.verdict)}</div>${dv('sub', rLbl(r.route_type))}`]);
    }).join('');
    const vP = [['all', `All (${rows.length})`, ''], ['farm', `FARM (${vc.farm})`, ' v-farm'], ['marginal', `Marginal (${vc.marginal})`, ' v-marg'], ['skip', `Skip (${vc.skip})`, ' v-skip']].map(([v, l, k]) => pill('verdict', v, l, S.verdict, k)).join('');
    const tP = [['all', 'All Tiers'], ['watchlist', `Watchlist (${cnt((r) => r.watchlist)})`], ['above', `≥$50M (${cnt((r) => !r.watchlist && r.tvl_usd >= fl)})`], ['early', `Early (${cnt((r) => !r.watchlist && r.tvl_usd < fl)})`]].map(([v, l]) => pill('tier', v, l, S.tier)).join('');
    const opts = (arr, cur, l) => opt('all', 'All ' + l, cur) + arr.map((x) => opt(x, x, cur)).join('');
    const sorts = [['rank_asc', 'Rank (EV)'], ['nph_desc', 'NET / HOUR'], ['net_desc', 'Net $'], ['drop_desc', 'Drop $'], ['odds_desc', 'Odds'], ['tvl_desc', 'TVL'], ['change_desc', '7d Δ'], ['cost_asc', 'Fees']].map(([v, l]) => opt(v, l, S.sortBy)).join('');
    return top + sbHtml + `<section class="tbar">${scenBar(0)}${dv('frow', dv('row', vP) + '<span class="fdiv"></span>' + dv('row', tP) + dv('row crow ml', `<input id="q-search" type="search" placeholder="Search…" value="${esc(S.search)}"><select id="q-cat">${opts(cats, S.category, 'categories')}</select><select id="q-chain">${opts(chains, S.chain, 'chains')}</select><select id="q-sort">${sorts}</select>${btn('bs', 'data-action="reset"', 'Reset')}${sp('sub rmeta', `${st(filt.length)}/${rows.length}`)}`))}</section>` +
      dv('twrap', tbl('board', [['# / Boot', 1], ['Protocol &amp; Tier'], ['TVL / 7d · Age', 1], ['Token Odds', 1], ['Implied EV &amp; P25–P75', 1], ['Modelled Drop', 1], ['NET / HOUR', 1], ['Verdict']], tbody) + pager(S.page, pages, `Page ${S.page}/${pages} (${filt.length}) · click row`, 'data-page'));
  }

  function renderDetail(rows) {
    const r = rows.find((x) => x.slug === S.slug); if (!r) { S.slug = null; return renderBoard(rows); }
    const { ticket, dropPct, tbillPct, weeks } = S.econ, { is_ro: ro, gross, explicit, tbill, total_cost, net, nph, verdict, sh, be_drop, min_tkt, min_farm, exit_fix, exit_m1, slip_usd } = r._dc;
    const rt = rMap[r.slug] || {}, mod = isMod(), c = lm.coef, bT = mod ? S.sb.tvlSlope : c.log_tvl_100m, ld = r.launch_detail, peers = E.nearestPeers(r, rec.peers, 5), anc = exp(c.intercept), tM = r.cond_cap_usd / anc;
    const rej = ['M2_t16', 'M3', 'M4'].map((id) => `${id.replace('_t16', ' Cat')} ${st(fUsd(exp(E.predictLog(vl.fullFits[id], r))))}`).join(' · ');
    const waterfall = dv('wf-list', [
      ['1. Anchor Cap', `M1 @ $100M TVL (exp ${fx(c.intercept, 2)})`, fUsd(anc), 58],
      ['2. × TVL Scale', `TVL ${fUsd(r.tvl_usd)} ^ β=${fx(bT, 2)} (${fUsd(r.p25_usd)}–${fUsd(r.p75_usd)})`, `×${fx(tM, 2)} → ${fUsd(r.cond_cap_usd)}`, 35 + tM * 22],
      ['3. × Odds', `L5 ${S.sb.horizonM}m: Age ${fx(ld.age_yr, 2)}y, 7d ${fPct(r.change_7d)}`, `×${fProb(r.launch_odds_12m)} → ${fUsd(r.implied_value_usd)}`, r.launch_odds_12m * 100],
      ['4. × Drop Share', ro ? 'No route' : `${dropPct}% × ($${ticket / 1e3}K/${fUsd(r.tvl_usd)} = ${fx(sh * 100, 3)}%)`, ro ? '$0.00' : f$(gross, 2), ro ? 4 : (gross / max(1, total_cost * 2)) * 100],
      ['5. − Costs = Net', ro ? `Unfunded (${r.active_min}m)` : `−${f$(explicit, 2)} fees −${f$(tbill, 2)} TB (${weeks}w) · ${r.active_min}m`, ro ? 'SKIP' : `${fSign(net)} (${fSign(nph)}/hr)`, ro ? 4 : max(10, 50 + (net / max(1, total_cost)) * 40), `final${!ro && net < 0 ? ' neg-f' : ''}`],
    ].map(([s, op, val, bp, cl]) => dv(`wf-row${cl ? ' ' + cl : ''}`, `${sp('wf-step', s)}<div>${dv('sub', op)}${dv('wf-bar', `<div class="wf-fill" style="width:${f1(max(4, min(100, bp)))}%"></div>`)}</div>${sp('wf-val', val)}`)).join('')) + nt(`Rejected: ${rej}. P10–P90: ${fUsd(r.p10_usd)}–${fUsd(r.p90_usd)}.`);
    const pRows = peers.map((p) => tr([`${st(esc(p.name))} (${esc(p.symbol)})`, esc(p.category), [fUsd(p.tvl_usd), 'num'], [fUsd(p.mcap_usd), 'num'], [fx(p.mult, 2) + '×', 'num']])).join('');
    const bootBox = dv('pgrid', tile('Bootstrap Rank (80% CI)', `#${r.rank_lo} – #${r.rank_hi}`, `Point #${r.rank} · B=${bt.B}`) + tile('5-Peer Median Cap/TVL', `${fx(mid(peers.map((p) => p.mult)), 2)}×`, `M1 ${fx(r.cond_cap_usd / r.tvl_usd, 2)}× · β ${fx(c.log_tvl_100m, 2)}±${fx(bt.m1.t_se, 2)}`));
    const mCl = { farm: 'mx-farm', marginal: 'mx-marg', skip: 'mx-skip' };
    const mxRows = [3.5, 7, 14].map((dp) => `<tr><th>${dp}%</th>${[1e3, 5e3, 25e3].map((tk) => { const sc = E.computeDollarEcon(r, rt.route_type ? rt : null, { ...S.econ, dropPct: dp, ticket: tk }, bT); return `<td class="${mCl[sc.verdict]}${dp === dropPct && tk === ticket ? ' mx-cur' : ''}">${sc.is_ro ? '—' : `<div>${fSign(sc.net)}</div>${dv('sub', fSign(sc.nph) + '/hr')}`}</td>`; }).join('')}</tr>`).join('');
    const bench = dv('bgrid', [
      [`${tbillPct}% T-Bill (${weeks}w)`, f$(tbill, 2), ro ? 'Unfunded' : (net >= 0 ? 'Beats by ' : 'Trails by ') + fSign(net)],
      ['Breakeven Drop %', be_drop != null ? fx(be_drop, 2) + '%' : 'N/A', `At $${ticket / 1e3}K vs ${f$(total_cost, 2)}`],
      ['Min Profit Ticket', min_tkt != null ? fEx(min_tkt) : 'Unprofitable', min_farm != null ? `≥$25/hr at ${fEx(min_farm)}` : `Dilution > ${dropPct}%`],
      ['TVL Exit Threshold', exit_fix != null ? fUsd(exit_fix) : 'N/A', exit_m1 != null ? `Exit > ${fUsd(exit_fix)} (${fUsd(exit_m1)} M1)` : 'No route'],
    ].map((x) => tile(...x)).join(''));
    const netw = rt.network || (r.chains && r.chains[0]) || 'Main', elig = rt.eligibility || 'Verify docs', exM = max(5, max(15, rt.active_min || 25) - 20);
    const stps = ro ? [['1. Verify', rt.entry_action || 'Verify docs.', 0, exM], ['2. Scope', elig, 0, 10], ['3. Monitor', rt.maintenance || 'Monitor.', 0, 5], ['4. Stop', rt.exit_rule || 'Hold $0.', 0, 0]] : [['1. Fund', `${elig}. Bridge $${loc(ticket)} ${rt.asset || '—'} to ${netw}.`, rt.bridge_fee_usd || 0, 10], ['2. Execute', rt.entry_action, (rt.gas_usd || 0) * .6 + slip_usd, exM], [`3. Hold (${weeks}w)`, rt.maintenance, f$(tbill, 2) + ' opp', 5], ['4. Exit', rt.exit_rule, (rt.gas_usd || 0) * .4, 5]];
    const plan = tbl('plan-tbl', [['Step'], ['Action'], ['Cost', 'c-cost'], ['Time', 'c-time']], stps.map(([s, a, co, tm]) => tr([[s, 'c-step'], esc(a), [typeof co === 'number' ? f$(co, 2) : co, 'c-cost'], [tm + 'm', 'c-time']])).join('') + tr([['Total', 'c-step'], `${esc(rt.product || r.name)} · ${esc(netw)} (${r.evidence_level})`, [ro ? '$0.00' : f$(total_cost, 2), 'c-cost'], [r.active_min + 'm', 'c-time']], 'plan-tot')) + nt(`${st('Risks:')} ${esc(rt.risks || 'Unverified.')} ${st('Incentive:')} ${esc(r.incentive_status)}.`);
    const heroR = [
      ['Implied Launch Value', fEx(r.implied_value_usd), `Rank #${r.rank} (Boot ${r.rank_lo}–${r.rank_hi}) · P ${fProb(r.launch_odds_12m)}`],
      [`Net &amp; Rate ($${ticket / 1e3}K · ${dropPct}%)`, ro ? 'SKIP' : `${fSign(net)} · ${fSign(nph)}/hr`, `Drop ${f$(gross, 1)} − Fees ${f$(explicit, 2)} − TB ${f$(tbill, 2)}`, verdict === 'farm' ? 'ok' : verdict === 'marginal' ? 'wn' : 'no'],
      ['Conditional Cap (M1)', fUsd(r.cond_cap_usd), `P25–P75 ${fUsd(r.p25_usd)}–${fUsd(r.p75_usd)}`, '', 14],
      ['Route &amp; Eligibility', `${esc(rt.asset || '—')} · ${esc(netw)}`, esc(elig), '', 13],
    ].map(([l, v, s, cl, sz]) => `<div>${dv('lbl', l)}<div class="dc-val${cl ? ' ' + cl : ''}"${sz ? ` style="font-size:${sz}px"` : ''}>${v}</div>${dv('dc-sub', s)}</div>`).join('');
    return dv('bcrow', dv('row', `${btn('bs', 'id="back-board" data-action="back"', '← Back to Board')}${st(`/ #${mod ? r.sim_rank : r.rank} ${esc(r.name)}`)}${bdg(r.watchlist ? 'bwl' : 'bea', r.watchlist ? 'WL' : 'Add')}${vBdg(verdict)}${bdg('bea', rLbl(r.route_type))}`) + scenBar(1)) +
      `<section class="dhero">${dv('dident', `<div><h2 class="dtitle">${esc(r.name)}</h2>${dv('sub', `${cd(r.slug)} · ${cd(r.family_id)} · ${esc(r.category || 'Uncat')} · ${esc((r.chains || []).join(', '))} · TVL ${st(fUsd(r.tvl_usd))} (${fPct(r.change_7d)} · ${fAge(r.age_days)})`)}</div>${r.entity_note ? dv('cwarn', `${st(r.status_flag + ':')} ${esc(r.entity_note)}`) : ''}${dv('refb', `<span>Docs (${rt.access_date || '2026-12-01'}):</span><span class="reft" id="ref-url">${esc(rt.site || 'defillama.com/protocol/' + r.slug)}</span>${btn('bs', 'id="copy-ref"', 'Copy')}`)}`)}${dv('dcard', heroR)}</section>` +
      `<section class="dgrid">${dv('dcol', card('How the Figure Is Made', 'M1 × L5 → Net $', waterfall) + card('5 Nearest Peers', 'Log-TVL + cat', tbl('mtbl', [['Peer'], ['Category'], ['TVL', 1], ['Mcap', 1], ['Mult', 1]], pRows)) + card('Bootstrap &amp; Peer Check', 'Calibration', bootBox))}${dv('dcol', card(`3×3 Drop × Ticket (${tbillPct}% TB, ${weeks}w)`, 'Active outlined', tbl('mx-tbl', [['Drop\\Tkt'], ['$1K'], ['$5K'], ['$25K']], mxRows)) + card('Decision Benchmarks', 'Snapshot-calibrated', bench) + card('Step-by-Step Farm Plan', 'Cost & time', plan))}</section>`;
  }

  function renderModel() {
    const c = lm.coef, lc = lf.coef;
    const bTrs = [['M1 Intercept', fx(c.intercept, 3), `± ${fx(bt.m1.i_se, 3)}`, '100%'], ['M1 β_TVL', fx(c.log_tvl_100m, 3), `± ${fx(bt.m1.t_se, 3)}`, `${bt.m1.t_sh}% (>0)`], ['L5 β_age', '+' + fx(lc.log_age, 3), `± ${fx(bt.l5.a_se, 3)}`, `${bt.l5.a_sh}% (>0)`], ['L5 β_TVL', '+' + fx(lc.log_tvl, 3), `± ${fx(bt.l5.t_se, 3)}`, `${bt.l5.t_sh}% (>0)`], ['L5 β_g7', fx(lc.g7, 3), `± ${fx(bt.l5.g_se, 3)}`, `${bt.l5.g_sh}% (<0)`]].map((x) => tr([st(x[0]), [x[1], 'num'], [x[2], 'num'], [x[3], 'num']])).join('');
    return dv('pgrid', card(`1. Conditional Cap (n=${sd.n}, ${rec.peer_families} fam)`, 'CV5 + LOO + Recent', ladderTbl(1, 1) + nt(`Disjoint: ${st(`${sd.hit50}/${sd.n} (${f1(sd.cov50 * 100)}%)`)} P25–75, ${st(`${sd.hit80}/${sd.n} (${f1(sd.cov80 * 100)}%)`)} P10–90; leak ${st(vl.leak_pass_folds + '/5 PASS')}. Dom: ${vl.domPeer.slug} (${fx(vl.domPeer.delta, 3)}).`)) + card(`2. Launch-Odds (n=${lf.n_train})`, `Temp ≥${lf.cut}`, ladderTbl(0, 1) + nt(`Hazard: <code>(F(a+1)−F(a))/(1−F(a))</code>. Null age ${fx(lf.med_age, 2)}y.`)) + card(`3. Bootstrap (B=${bt.B})`, '± s.e. & Sign-Hold', tbl('mtbl', [['Param'], ['Fit', 1], ['± s.e.', 1], ['Sign-Hold', 1]], bTrs)) + card('4. Peer Fit (89)', 'TVL vs Mcap', peerSvg()));
  }

  function renderCensus() {
    const all = rec.census_entries.filter((e) => S.cFilter === 'all' || e.primary_state === S.cFilter), pages = max(1, Math.ceil(all.length / 50));
    if (S.cPage > pages) S.cPage = pages;
    const shown = all.slice((S.cPage - 1) * 50, S.cPage * 50), pills = 'all|ranked_watchlist|ranked_additional|peer_priced|token_other|excluded_non_token'.split('|').map((s) => pill('cfilter', s, s, S.cFilter)).join('');
    const trs = shown.map((e) => tr([st(esc(e.name)) + dv('sub', e.slug + ' · ' + esc(e.category || '—')), bdg('bea', e.primary_state), cd(e.rule_id), [fUsd(e.tvl_usd), 'num'], [e.mcap_usd ? fUsd(e.mcap_usd) : '—', 'num'], esc(e.reason)])).join('');
    return card('758-Protocol Census', `172 clean · 170 excl · ${S.cPage}/${pages}`, dv('row', pills) + dv('twrap', tbl('mtbl', [['Protocol'], ['State'], ['Rule'], ['TVL', 1], ['Mcap', 1], ['Reason']], trs) + pager(S.cPage, pages, `${shown.length}/${all.length}`, 'data-cpage')));
  }

  function render() {
    const rows = activeRows(), mod = isMod(), clean = cc.ranked_watchlist + cc.ranked_additional;
    const tab = (id, l) => btn('tbtn', `role="tab" data-tab="${id}" aria-selected="${!S.slug && S.tab === id}"`, l);
    const hdr = `<header class="hdr">${dv('row', `<div class="bmark" aria-hidden="true">TR</div><div><h1 class="htitle">Token Radar v5</h1><p class="hsub">M1 × L5 Expected Value &amp; Net-of-T-Bill Economics · ${rec.as_of} · Offline</p></div><nav class="row" role="tablist">${tab('board', `Board (${rows.length})`)}${tab('model', 'Validation')}${tab('census', '758 Census')}</nav>`)}${dv('row', `${sp('hpill', `Peers ${st(`${cc.peer_priced} (${rec.peer_families} fam)`)}`)}${sp('hpill', st('0 net'))}${mod ? btn('tbtn sb-on', 'data-sb="reset"', 'Reset Fit') : ''}${btn(`tbtn${S.sbOpen ? ' sb-on' : ''}`, `id="toggle-sandbox" data-sb="toggle" aria-expanded="${S.sbOpen}"`, S.sbOpen ? 'Hide Sandbox' : 'Sandbox')}`)}</header>`;
    const strip = `<div class="int-bar${ig.ok ? '' : ' fail'}" role="status" aria-live="polite">${ig.ok ? [sp('ibdg pass', 'PASS · Live radar.js'), sp('ibdg', `Census ${ig.cSum}/${ig.raw} · ${clean} clean (${cc.excluded_non_token} excl)`), sp('ibdg', `Watchlist ${ig.wlHit}/${ig.wlTot}`), sp('ibdg', `Ranks 1–${ig.nRows} Non-Rising`), sp('ibdg', `Board EV ${fUsd(ig.totEv)} · ${vl.leak_pass_folds}/5 Leak-Free`), sp('ibdg', `Seal ${cd(ig.actual_fingerprint + ' = main.ts')}`)].join('') : `<span>${st('INTEGRITY FAIL')} Exp ${ig.expFp}, got ${ig.actual_fingerprint}.</span>`}</div>`;
    appEl.innerHTML = hdr + dv('wrap', `${strip}<main id="main-content">${S.slug ? renderDetail(rows) : S.tab === 'board' ? renderBoard(rows) : S.tab === 'model' ? renderModel() : renderCensus()}</main>`) + `<footer class="foot"><span>EV = P(L5)×Cap(M1) · Net = Drop−Fees−T-Bill · ${rec.as_of} · Offline</span><span>radar.js (${E.VERSION})</span></footer>`;
  }
  const closeDetail = () => { const p = S.last; S.slug = null; render(); const el = p && appEl.querySelector(`button[data-slug="${p}"]`); if (el) el.focus(); };

  const go = () => { S.page = 1; render(); };
  appEl.addEventListener('click', (e) => {
    const b = e.target.closest('button'); if (!b || b.disabled) return; const d = b.dataset;
    if (d.tab) { S.slug = null; S.tab = d.tab; render(); }
    else if (d.action === 'back') closeDetail();
    else if (d.econ) { S.econ[d.econ] = +d.val; go(); }
    else if (d.verdict || d.tier) { S[d.verdict ? 'verdict' : 'tier'] = d.verdict || d.tier; go(); }
    else if (d.cfilter) { S.cFilter = d.cfilter; S.cPage = 1; render(); }
    else if (d.cpage || d.page) { S[d.cpage ? 'cPage' : 'page'] = +(d.cpage || d.page) || 1; render(); }
    else if (d.slug && bySlug[d.slug]) { S.slug = S.last = d.slug; render(); const bk = $('back-board'); if (bk) bk.focus(); }
    else if (d.action === 'reset') { Object.assign(S, { tier: 'all', verdict: 'all', category: 'all', chain: 'all', search: '', sortBy: 'rank_asc' }); go(); }
    else if (d.sb === 'toggle') { S.slug = null; S.sbOpen = !S.sbOpen; S.tab = 'board'; render(); }
    else if (d.sb === 'reset') { S.sb = { ...DEF_SB }; render(); }
    else if (b.id === 'copy-ref') { const el = $('ref-url'); if (el && navigator.clipboard) navigator.clipboard.writeText(el.textContent).then(() => { b.textContent = 'Copied'; }).catch(() => {}); }
  });
  appEl.addEventListener('input', (e) => {
    const el = e.target, m = { 'sb-slope': 'tvlSlope', 'sb-horizon': 'horizonM', 'sb-g7': 'g7Weight', 'sb-shock': 'shockPct' }[el.id];
    if (m) { S.sb[m] = +el.value; render(); $(el.id)?.focus(); }
    else if (el.id === 'q-search') { const pos = el.selectionStart; S.search = el.value; go(); const n = $('q-search'); if (n) { n.focus(); if (pos != null) n.setSelectionRange(pos, pos); } }
  });
  appEl.addEventListener('change', (e) => { const k = { 'q-cat': 'category', 'q-chain': 'chain', 'q-sort': 'sortBy' }[e.target.id]; if (k) { S[k] = e.target.value; go(); } });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && S.slug) closeDetail(); });
  render();
})();
