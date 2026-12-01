# Token Radar — Readiness & Handoff Report (`token-radar-01`, `candidate_v3`)

> **Scope & Authorization Notice:** This `v3` continuation covers local product improvements, individual primary-source verification of all 94 previously provisional farm routes (plus 5 spot-checks), validation independence and statistical wording repairs, engine/UI/dossier updates, fresh offline browser UAT and `1440×1000` captures, deterministic replay/contract/leakage verification, and blinded local `v3` mock-judge evaluation. **Transcript work was explicitly excluded from this continuation:** M0 and session logs were not reopened or modified, `makefun bundle` / `makefun check` were not rerun, Section 9 below is preserved untouched from the prior `v2` handoff (`afbc46a` / `9f5c732`), and this report makes **no new transcript or privacy readiness claims**. Nothing has been published, deployed, pushed to a remote repository, signed with a wallet, or submitted to make.fun. No real official judge (`superbot`), official judge gateway, or paid API was called. This report does not claim official validity, production pass status, or any leaderboard placement.

---

## 1. What Was Implemented & How It Fulfills the Brief

Upgraded the self-contained, offline **Conditional Token-Value Radar** (`e:\make.fun\token-radar-01-fresh-20261201`) to **`candidate_v3`** (preserving prior `v2` outputs untouched in gitignored `work/v2-preserved/` and documenting every audit verdict in [`CONTINUATION-AUDIT.md`](CONTINUATION-AUDIT.md)). Built from the sealed DefiLlama snapshot (`as_of = 2026-11-14`, 758 protocols, **`247,940` bytes**, SHA-256 `42a71213519479f3a180cc5010cbbf6bd18a2447fa0ad29e4c5122b6c9184393`), using Node 22+ standard library only with zero external packages, zero build step, and zero runtime network requests.

- **Single shared pure-JS engine (`dashboard/radar.js`, `VERSION: 'cond-val-v3'`):** Fits the preregistered Huber-Ridge valuation curve, runs 5-fold family-grouped CV, leave-one-out diagnostics, live dominant-peer slope sensitivity, and **live strictly family-disjoint inner 4-fold interval calibration (`disjointM1Calibration`, `salt='inner-cal-v3'`)** verified byte-for-hit identical to Python (`45/89` and `71/89`), scores all 172 ranked rows, computes the interactive costed farm scenario, and runs a live integrity check + board seal (`412c902d`).
- **Thin Node adapter (`main.ts`):** Loads `dashboard/radar.js`, reads `--input <snapshot.json>` and compiled `data/` registries, writes `board.json` and `data.js` (cleanly passing secondary Python audit diagnostics via `P.diagnostics`), copies `dashboard/` and `screenshots/`, and invokes unmodified official `vendor/makefun-board.ts` (`SHA-256 9ca51b6e...`) last to produce `dossier.json`.
- **Compact offline UI (`dashboard/index.html`, `app.css`, `app.js`):** Classic `file://`-safe scripts, system fonts, zero remote URLs, full 172-row sortable/filterable radar table with v3 route-evidence filters (`Verified Docs (100)`, `Partial / Verify (32)`, `Research-Only (40)`), accessible detail modal for every row (valuation math, nearest priced peers, 4-step farm guide, interactive user scenario calculator with labeled assumptions, and primary-source verification), Method & Validation tab (separated Fixed `M1` vs Nested 1-SE estimands, direct `M1 vs M0` family bootstrap share, family-disjoint calibration, 5/5 leakage check, exposed recent cohort disclosure, and complete M0–M5 ladder), 758-row paginated Census tab, and a computed Integrity Strip that fails red on data tamper.
- **Dossier transparency:** All 4 dashboard source files total **`64,354` bytes**; `output/dossier.json` text section is **`64,694 / 65,536` bytes** (`842` bytes headroom, `truncated = false`), and total `output/dossier.json` (including all 3 base64 PNGs) is **`849,001` bytes** (well under the 1.5 MiB official cap). Bulk raw/compiled tables and secondary Python diagnostics (`P.diagnostics`) live in `output/data.js` (`740,086` bytes, outside dossier text, explicitly disclosed in UI and documentation).

---

## 2. Exact Universe, Watchlist, Census & Peer-Family Counts

Every single one of the **758** protocols in `snapshot.json` is reconciled to exactly one primary census state (`data/classification.json`, `data/snapshot-audit.json`). Primary states and canonical board ranks (`1..172`) were preserved cleanly across the `v2 -> v3` route audit; protocol-specific caveat flags were added where individual primary-source verification uncovered an existing token, sunset, or unverified-app restriction:

| Census State | Count | Notes |
| --- | ---: | --- |
| `ranked_watchlist` | **40** | **40 / 40** required watchlist slugs included (canonical ranks retained; 16 flagged with verified identity/token/acquisition qualifications as `research_only`, and 1 (`tori-finance`) honestly downgraded to `provisional_partial` after spot-checking confirmed homepage-only docs) |
| `ranked_additional` | **132** | **13** clean above-`$50M` TVL protocols + **119** clean below-`$50M` early candidates (no priced-token padding) |
| **Total Ranked Board (`board.json`)** | **172** | Exceeds 100-row minimum; ranks `1..172` monotone descending by conditional circulating market cap (`$1,685,284,285` total implied cap) |
| `peer_priced` | **89** | **89** deduplicated priced peer entities across **89** unique `family_id`s and unique `gecko_id`s (excludes CEX, bridges, liquid staking/restaking, commodities, chains, receipts) |
| `token_other` | **327** | 288 unpriced token entries + 39 priced protocols in excluded categories (CEX, bridges, liquid staking/restaking, chain/commodity/receipt) |
| `excluded_non_token` | **170** | 128 excluded categories, 11 versioned forks, 5 wrapped/staked wrappers, 6 snapshot token-family overlaps, and 20 primary-source verified existing-token / chain-native / infra / wrapper exclusions |
| **Total Reconciled** | **758 / 758** | Exact 1:1 reconciliation verified in `scripts/validate.ts` and live in browser Integrity Strip |

---

## 3. Model Choice, Separated Estimands, Disjoint Calibration & Limits

Original preregistration [`MODEL-SPEC.md`](MODEL-SPEC.md) (`SHA-256 4d9c5897...`) and historical trial ledger [`data/experiment-ledger.jsonl`](data/experiment-ledger.jsonl) are retained untouched. Continuation validation methodology was specified in [`VALIDATION-CONTINUATION-SPEC.md`](VALIDATION-CONTINUATION-SPEC.md) before executing [`scripts/run_m2_validation_v3.py`](scripts/run_m2_validation_v3.py) (`data/model-validation.json`, `data/locked-model.json`, `audit/validation-v3-audit.json`).

### Locked Specification: `M1` (Huber-Ridge Log-Linear Size Curve)
$$\ln(\text{mcap}) = 16.3875 + 0.4153 \cdot \ln\left(\frac{\text{TVL}}{\$100\text{M}}\right) \quad (\text{Huber } \delta = 1.35,\; \text{ridge } \lambda = 1)$$

- At `$100M` TVL, `M1` implies `$13.1M` circulating market cap; elasticity `0.4153` reflects sub-linear scaling across TVL.
- Selected by preregistered **1-SE parsimony rule** across 5-fold `family_id`-grouped CV (32-bit FNV-1a fold assignment, verified identical between Python and JS; stale `sha256` hash-method label in `data/folds.json` corrected to `fnv1a32`).

### Separated Validation Estimands (Never Conflated)

| Estimand | What It Measures | Typical Miss (`exp(MedALE)`) | `MedALE` | Within `2×` / `3×` | Status / Disclosure |
| --- | --- | ---: | ---: | ---: | --- |
| **Fixed `M1` CV5 (OOF)** | Out-of-fold error of fixed `M1` spec across 5 `family_id` folds (`n = 89`) | **`×3.9319`** | `1.3691` | `32.6%` / `41.6%` | Fixed-specification benchmark |
| **Fixed `M1` LOO (OOF)** | Leave-one-family-out error of fixed `M1` (`n = 89`) | **`×3.5535`** | `1.2679` | `33.7%` / `43.8%` | Fixed-specification benchmark |
| **Nested 1-SE Selection CV5** | Full 8-model 1-SE selection procedure re-run inside each outer fold (`n = 89`) | **`×4.3755`** | `1.4760` | `30.3%` / `36.0%` | Honest procedure-level error (`M0`×1, `M1`×3, `M2_t16`×1) |
| **Exposed Recent Cohort (`M1`)** | Recent listings (`n = 19`, `listed_at >= 2025-06-01`, signed log bias `-1.025`) | **`×5.0845`** | `1.6262` | `36.8%` / `47.4%` | **Exposed & selection-involved** (NOT a single-use or unseen holdout) |

### Complete Candidate Ladder (89 Priced Peers, `family_id`-Grouped CV)

| Spec | Description | 5-Fold CV Miss (`exp(med ALE)`) | LOO Miss | Exposed Recent Cohort (`n=19`) | Decision |
| --- | --- | ---: | ---: | ---: | --- |
| `M0` | Global median `mcap/TVL` multiple | `×5.22` | `×4.89` | `×4.83` | Baseline (direct paired family bootstrap `M1 vs M0`: `ΔMedALE = -0.283`, `SE = 0.149`, **`97.6%`** of 1,000 family resamples lower for `M1` — bootstrap resample share, not a formal p-value) |
| **`M1`** | **Huber log-linear size curve (TVL)** | **`×3.93`** | **`×3.55`** | **`×5.08`** | **LOCKED (1-SE parsimony winner)** |
| `M2_t32` | `M1` + category shrinkage (`tau=32`) | `×3.79` | `×3.59` | `×5.23` | Rejected (within 1-SE noise; worse LOO & recent) |
| `M2_t16` | `M1` + category shrinkage (`tau=16`) | `×4.12` | `×3.70` | `×5.16` | Rejected |
| `M2_t8` | `M1` + category shrinkage (`tau=8`) | `×4.22` | `×3.85` | `×5.03` | Rejected |
| `M3` | `M2_t16` + clipped 7d TVL growth | `×4.14` | `×3.70` | `×5.19` | **Rejected** (`coef = +0.035 ± 0.154`, 59.4% sign stability) |
| `M4` | `M2_t16` + observed age (`listed_at`) | `×3.79` | `×3.52` | `×5.65` | **Rejected** (degrades recent cohort to `×5.65`; motivates survivorship/regime-shift hypotheses, does not prove cause) |
| `M5` | `M2_t16` + 7d growth + observed age | `×3.79` | `×3.52` | `×5.67` | **Rejected** (degrades recent cohort to `×5.67`) |

*(Note: `v2` misattributed `p = 0.021` on row `M0` from `M0 vs best CV (M5)`; `v3` replaces it with the genuine direct paired family bootstrap `M1 vs M0` above and removes all `"single-use"` claims about the recent cohort.)*

### Strictly Family-Disjoint Interval Calibration, Leakage Test & Honest Limits
- **Strictly outer-family-disjoint inner 4-fold cross-fit interval calibration (`salt='inner-cal-v3'`):**
  - **Fixed `M1`:** **`45 / 89` (`50.6%`)** inside P25–P75 and **`71 / 89` (`79.8%`)** inside P10–P90 — computed identically in Python (`audit/validation-v3-audit.json`) and live JS (`dashboard/radar.js`). Inner calibration models train on `~53–54` families vs `~71–72` for outer predictors and `89` for full fit; reported explicitly as a finite-sample empirical diagnostic, not a conformal guarantee.
  - **Nested 1-SE selection procedure:** **`42 / 89` (`47.2%`)** inside P25–P75 and **`69 / 89` (`77.5%`)** inside P10–P90.
- **Descriptive pooled OOF residual spread (kept strictly separate from disjoint calibration):** Displayed board multipliers `0.30×–4.22×` (P25–P75) and `0.09×–9.91×` (P10–P90) summarize pooled OOF residuals (`46.1%` / `76.4%` in-sample OOF hits) and are labeled descriptive empirical spread, not parametric CIs or independent coverage.
- **Automated 5-fold target-mutation leakage test (`10×` outer `mcap_usd` mutation per fold):** **`PASS` across all `5 / 5` outer folds** in both Python (`audit/validation-v3-audit.json`) and live JS (`scripts/validate.ts`): outer coefficients, inner residuals, quantile thresholds, and nested model choices show `0.0` change while outer evaluation error changes.
- **Dominant-peer sensitivity (computed live in `dashboard/radar.js`):** Removing `ssv-network` (`SSV`) shifts slope by `+0.0471` (`0.4153 -> 0.4624`).
- **Exposed-development-data disclosure:** All 89 priced peers come from the same single-date (`2026-11-14`) DefiLlama snapshot used during development; no unseen temporal holdout or live TGE dataset exists. No launch-probability multiplier, Sharpe ratio, or expected airdrop return is fabricated.

---

## 4. Farm Routes, Individual Verification Register, Facts vs. Assumptions & Costs

Every ranked row (`172 / 172`) includes **4 concrete steps** (`157–395` characters per step, **`99.13%`** unique step strings — `682 / 688` — in [`audit/farm-audit.json`](audit/farm-audit.json), [`data/routes.json`](data/routes.json)).

- **Individual primary-source research of all 94 previously provisional routes (`route-verification.json` & `data/route-verification.json`, accessed `2026-12-01`):**
  - Every single one of the **94** previously `snapshot_derived_verify` rows was researched via targeted web search and live HTTP verification (`86 / 88` checked domains returned HTTP 200; `46` first-party docs/repos, `40` homepages/SPAs, `2` unreachable: `fluxion-network` 404 and `syntetika` DNS failure):
    - **`43` upgraded to `verified_primary`** with exact protocol product/vault, network, access gate, withdrawal/exit mechanics, incentive status, and exact primary docs URL.
    - **`20` downgraded to `research_only` at `$0` execution spend** where primary-source evidence revealed disqualifying blockers: retired/deprecated (`set-protocol`), sunsetting Dec 15 2026 (`abstract`), dark prop AMMs with no public LP UI (`bisonfi`, `tessera-v`, `goonfi`), existing or parent-ecosystem tokens (`noon`, `katana-pre-launch`, `fira`, `fstswap`, `qearn`, `bend`, `katana-dex`, `btcfi-cdp`), burned-key/non-farmable (`communityv3`), and institutional/B2B/allowlisted mandates (`arrakis-modular`, `y10k-capital`, `drakewell`, `flowdesk`, `nuva`, `temple`).
    - **`31` honestly retained as `provisional_partial`** where public docs/apps did not publish full vault/withdrawal mechanics, each carrying a concrete named prerequisite (such as verifying live contract/app mechanics or unreachable docs before depositing).
  - **Spot-checks on 5 existing `verified_primary` rows** with placeholder `site` URLs (`saturn`, `tori-finance`, `axis`, `yuzu-money`, `nado-spot`): upgraded 4 with verified docs URLs (`docs.saturn.credit`, `docs.axis.to`, `yuzu-money.gitbook.io`, `docs.nado.xyz`) and honestly downgraded **`tori-finance`** (homepage-only) to `provisional_partial`.
- **Final 172-row evidence tiers (explicitly badged & filterable in the UI):**
  - `verified_primary`: **`100`** rows (up from `58` in `v2`; covers `30 / 30` top-30 and `39 / 40` watchlist when combined with `research_only`).
  - `provisional_partial`: **`32`** rows (down from `94` in `v2`; `31` partial from the 94-row audit + `1` honest spot-check downgrade `tori-finance`).
  - `research_only`: **`40`** rows (up from `20` in `v2`; all held at **`$0` execution spend**, `cost_usd = 0`).
- **Facts vs. Assumptions separation:**
  - **Protocol & Route Facts** (verified network, TVL, product/vault identity, exit path, access gate, primary-source URL & access date, unresolved fields) are separated from **User Scenario Assumptions** (principal USD, holding days, opportunity APY%, active hours, hourly value, assumed gas/slippage/fee parameters, and hypothetical airdrop share `a%` × user share `s%`).
  - Scenario outputs report explicit fees + slippage, opportunity + effort cost, break-even `a × s`, and a clearly labeled **hypothetical illustrative receipt** — never framed as expected profit.

---

## 5. Verification Results & Evidence Paths

### A. Deterministic Replay, Contract Gate Mirror, Adversarial Mutations & Leakage Parity
- **Validator:** [`scripts/validate.ts`](scripts/validate.ts) | **Report:** [`audit/contract-replay-audit.json`](audit/contract-replay-audit.json)
- **Clean two-directory replay (`output-a` vs `output-b`):** **100% byte-identical** across all 10 output files (`replay_identical = true`, 0 mismatches).
- **Local mirror of the 7 public gate checks:** **7 / 7 PASS** (`dashboard_files` `64,354` B / 0 remote URLs, `board_file` 172 rows / `309,823` B, `sorted_by_value`, `coverage` 40/40, `farm_steps` 3–12 steps of 20–600 chars, `screenshots` 3×`1440×1000` PNGs, `dossier_matches` `exactVendorMatch = true`, `849,001` B `<= 1.5 MiB`, `64,694 / 65,536` source bytes untruncated).
- **Adversarial mutations & JS/Python leakage parity:** **8 / 8 CAUGHT / PASS** (`missing_watchlist_row`, `invented_slug`, `duplicate_rank`, `equal_values`, `bad_step_length`, `remote_html_attr`, `feature_sensitivity_non_hardcoded` verifying `symbiotic` TVL `2×` updates cap `19,278,447 -> 25,709,529`, and `js_disjoint_cal_leakage_and_py_parity` confirming `5/5 folds leak-free = true` and `JS(45/71) == Py(45/71) = true`).

### B. Real Offline Browser UAT & Fresh `v3` Captures
- **Harness:** Microsoft Edge `158.0.4370.45` headless CDP with network emulation set offline ([`scripts/browser_uat_capture.mjs`](scripts/browser_uat_capture.mjs)) | **Report:** [`audit/browser-uat.json`](audit/browser-uat.json)
- **Result:** **`21 / 21` checks PASS** — zero uncaught exceptions, zero HTTP/HTTPS requests, zero remote DOM `href`/`src` attributes, live Integrity Strip `PASS` (`Seal: 412c902d = main.ts`), v3 Model tab checks (separated Fixed/Nested estimands, family-disjoint calibration, direct `M1 vs M0` bootstrap share, 5/5 leakage PASS, zero `"single-use"` strings), v3 route-status filter counts (`100` / `32` / `40`), 3 sampled revised route modals (`hylo-protocol`, `bisonfi`, `vishwa`), detail modal open/recalculate/Escape-focus-return, Solana early filter (`21/172`), empty-state + reset (`172/172`), numeric sort preserving canonical rank, mobile `390px` zero horizontal overflow, `200%` zoom usable, and live browser tamper detection triggering red `INTEGRITY FAIL`.
- **Final `v3` `1440×1000` captures (visually inspected):**
  - [`screenshots/1-board.png`](screenshots/1-board.png) — `181,964` bytes
  - [`screenshots/2-detail.png`](screenshots/2-detail.png) — `234,832` bytes
  - [`screenshots/3-filtered.png`](screenshots/3-filtered.png) — `170,082` bytes

### C. Prior Local `makefun bundle` & `makefun check` (Unchanged from `v2`)
- Preserved verbatim in **Section 9** below (not rerun in this continuation per explicit scope instruction).

---

## 6. Blinded Local Mock-Judge Verdicts (Surrogate Only)

Run sequentially (one read-only `research` subagent active at a time, fresh context per call, zero real official **`superbot`** judge calls — live competition API refreshed `2026-12-01` shows published official judge is `superbot` at reasoning effort `high`, max `12,100` output tokens — and zero paid API calls; A/B and reversed B/A order for every pair).

> **Surrogate Disclaimer:** These verdicts model only the public rubric and evidence boundaries using local Antigravity subagents. They do **not** predict official `superbot` judge behavior, Bradley-Terry ratings, 90% CIs, or leaderboard rank.

### A. Final `candidate_v3` Verdicts ([`audit/mock-judge-verdicts-v3.json`](audit/mock-judge-verdicts-v3.json))

#### Full-Dossier Comparisons (Complete Vendor Dossiers Both Sides)

| Pair | Candidate vs. Comparator | A/B Order | B/A Order | Pair-Game Score | Order Agreement |
| --- | --- | --- | --- | ---: | --- |
| `v3` Pair 1 | **`candidate_v3`** vs. Preserved `v2` (`5ff96442...`) | Win `+2` (Crit 2) | Win `+2` (Crit 2) | **0.70** | Yes |
| `v3` Pair 2 | **`candidate_v3`** vs. Official Kit Starter | Win `+4` (Crit 2) | Win `+4` (Crit 2) | **0.90** | Yes |

#### Cover-Only Comparisons (Presentation Evidence Only — Rival Source & Dossiers Are Private/Uninspected)

| Pair | Candidate Cover (`v3`) vs. Current Live Public Leader Cover (`2026-12-01`) | A/B Order | B/A Order | Pair-Game Score | Order Agreement / Scope Warning |
| --- | --- | --- | --- | ---: | --- |
| `v3` Pair 3 | `candidate_v3` vs. Rank 1 (`kiencx`, `01a1f6cf...`) | Win `+1` (Crit 3) | Win `+2` (Crit 3) | **0.65** | Yes (cover-only presentation) |
| `v3` Pair 4 | `candidate_v3` vs. Rank 2 (`beni-1997`, `01a21153...`) | Loss `-1` (Crit 2) | Win `+2` (Crit 3) | **0.55** | **No — split `-1/+2` preserved honestly** (cover-only) |
| `v3` Pair 5 | `candidate_v3` vs. Rank 3 (`nyx77`, `01a21e35...`) | Win `+1` (Crit 3) | Win `+2` (Crit 3) | **0.65** | Yes (cover-only presentation) |

### B. Historical `v1` / `v2` Verdicts (Retained Untouched in [`audit/mock-judge-verdicts.json`](audit/mock-judge-verdicts.json))

| Pair | Candidate vs. Comparator | A/B Order | B/A Order | Pair-Game Score | Scope |
| --- | --- | --- | --- | ---: | --- |
| Hist. Pair 1 | `candidate_v1` vs. Official Kit Starter | Win `+4` (Crit 1) | Win `+4` (Crit 1) | **0.90** | Full-dossier |
| Hist. Pair 5 | `candidate_v2` vs. `candidate_v1` | Win `+2` (Crit 1) | Win `+2` (Crit 1) | **0.70** | Full-dossier |
| Hist. Pairs 2–4 | `candidate_v1` vs. Rank 1 / Rank 2 / Rank 3 covers | `+3/+4`, `+3/+3`, `+3/+3` | — | **0.85 / 0.80 / 0.80** | Cover-only (historical) |

*(No hidden losses or reruns: all 10 `v3` calls and all 10 historical `v1`/`v2` calls are preserved honestly.)*

---

## 7. Status Breakdown, Remaining Limitations & What Was NOT Run

- **Implemented & Locally Verified (`candidate_v3`):** Shared pure-JS engine (`cond-val-v3` with live family-disjoint inner 4-fold calibration), Node 22 adapter, offline UI, 758/758 census, separated Fixed `M1` / Nested 1-SE / Exposed Recent estimands, direct `M1 vs M0` family bootstrap, 5/5 target-mutation leakage test (Python & JS parity), 94/94 individual provisional route audit + 5 spot-checks (`100` verified / `32` partial / `40` research-only), 21/21 offline Edge UAT, 7/7 local gate mirror, 8/8 adversarial mutations & leakage parity, byte-identical two-directory replay, exact vendor `dossier.json` (`64,694 / 65,536` B text, `849,001` B total).
- **Mock Reviewed (Local Surrogate Only):** 10 new blinded `v3` pairwise comparisons (`audit/mock-judge-verdicts-v3.json`) alongside the 10 historical `v1/v2` calls (`audit/mock-judge-verdicts.json`).
- **Excluded from Continuation:** Transcript bundling, session-log inspection, instruction-collection changes, and `makefun check` (Section 9 remains preserved verbatim from the prior `v2` handoff).
- **NOT Run on Production:** Official make.fun judge gateway, official `superbot` (`high`) evaluation, official hidden-environment execution, GitHub upload/visibility change, wallet signing, live farm execution, or bounty submission.
- **Honest Remaining Product Limitations:**
  1. **`32` `provisional_partial` routes** (`31` from the 94-row audit + `tori-finance` spot-check downgrade) still lack public vault/withdrawal documentation or reachable docs (`fluxion-network` 404, `syntetika` DNS fail) and require the reader to verify their named prerequisite on the live app before depositing.
  2. **Single-snapshot exposed development data:** All 89 priced peers come from `2026-11-14`; no unseen prospective TGE holdout exists.
  3. **Secondary Python diagnostics embedded in `data.js`:** While fixed-`M1` CV5, LOO, dominant-peer sensitivity, and strictly family-disjoint inner 4-fold calibration (`45/89`, `71/89`) are computed live in `dashboard/radar.js`, secondary diagnostics (`nested_cv5`, `disjoint_nested_cal`, `m1_vs_m0_boot`, `m3_growth_boot`, `leakage_all_pass`) are passed via `P.diagnostics` in `output/data.js` (staying safely under the `65,536`-byte dossier source cap).
  4. **Minor `v3` polish items flagged by the `v3` mock judge (disclosed transparently):** topbar pill interpolates `cc.peer_priced` twice (`89 (89 fam)`) rather than computing distinct peer `family_id` count dynamically; executable compiled steps omit `r.eligibility` and pre-v3 verified rows omit `access_date`; KPI 1 label wraps `×4.38)` onto a second line; custom detail modal supports `Escape` + focus return but lacks a full `Tab` focus trap; Step 3 phrasing (`10m/check`) vs single-check `active_min` sum could be clearer; browser UAT ran on Chromium/Edge only (not Firefox/Safari or screen-reader voice output).

---

## 8. Exact Reproduction Commands & Final `v3` Artifact Hashes

### Reproduction Commands (Node 22+, zero install, offline)

**Windows PowerShell:**
```powershell
$env:MAKEFUN_OUTPUT_DIR="output"
node main.ts --input <path-to-snapshot.json>
node scripts/validate.ts --input <path-to-snapshot.json>
```

**POSIX (`bash` / `zsh`):**
```bash
MAKEFUN_OUTPUT_DIR=output node main.ts --input <path-to-snapshot.json>
node scripts/validate.ts --input <path-to-snapshot.json>
```

### Final `v3` Input, Source, Research & Output SHA-256 Hashes

| Artifact | Bytes | SHA-256 |
| --- | ---: | --- |
| Sealed `snapshot.json` (input, verified exact size) | **247,940** | `42a71213519479f3a180cc5010cbbf6bd18a2447fa0ad29e4c5122b6c9184393` |
| `main.ts` | 10,234 | `ee69d9904cdb59df03428eca16b4acf459f0ae7b41696604f75c92167ea74b1c` |
| `vendor/makefun-board.ts` (unmodified) | 19,788 | `9ca51b6e5cd84fe46cb0efa61e2ea99365a1fb0e21f2b75e6007f977f0dc326e` |
| `dashboard/index.html` | 726 | `56a3b0f54470b8123a4dd976d55c75a4dc075f87ff4be4705a29c47b44de7f72` |
| `dashboard/app.css` | 10,857 | `09c8fdf4d8c755fe9cc6cd47886eaaa99da5eed04a0df61d0589b42deac4e4fb` |
| `dashboard/radar.js` | 24,726 | `30b815116f5583f00711cd9ad32603754cbb8d22efb2a0cef08f1be2acdb5ab7` |
| `dashboard/app.js` | 28,045 | `13fd3b425b1f6814a91b93d7d0d9c0f516cf434890142c2bb968e1b6e3c7d68f` |
| `screenshots/1-board.png` | 181,964 | `907dd878865433b6c3fdd2aa6187c3058286c70c44cf11e87d3e86c51a74085e` |
| `screenshots/2-detail.png` | 234,832 | `906921ca0880d711eb55c70caebaf5d8f07ccd912173630d1d9e38a8efc33733` |
| `screenshots/3-filtered.png` | 170,082 | `7e013a3d06223d55d0eb04a14bbfc048c4a7e4e86ff61b1f9fe7ba8e14f1e492` |
| `output/board.json` | 309,823 | `4a3b59e410c28c825ab6b7edfb48549bb8c9312e9c7fed9f660b1c9aad7112a2` |
| `output/data.js` | 740,086 | `e6a5c681b55f4e6a73fe3c5cac72bab6d739c79e776fc8de8fc35fe58a4fb8b5` |
| `output/dossier.json` | 849,001 | `d2c90e11420fb4ade17e956940004446c9b636a584256fd553abdc42ad95bb05` |
| `data/routes.json` | 186,018 | `92c9a8acbe805213af63d61bc40a15268e409dd2318b6a7d9570d9b95ba7f05d` |
| `data/route-verification.json` (`route-verification.json`) | 83,421 | `29bd6eea3602a386e35bb382c2338abeb4233a70be151c8a4edf5b87c261c90d` |
| `data/model-validation.json` | 17,911 | `99e567057983ed89045d5b0f97673b0515303df67953699e02c815bed95131be` |
| `data/locked-model.json` | 3,122 | `c1abbdea8adf8efb629ba4992bac7379b71fda577b283b521b777b3a51ea33e5` |
| `VALIDATION-CONTINUATION-SPEC.md` | 7,916 | `44f7e71462ada499946530b86d3ace1cfbeee1fa0fa4fa50d39f53e0d4afd8a4` |

---

## 9. Local Transcript Bundle & `makefun check` Verification

Tested locally against the live unpacked kit CLI (`cli/makefun.mjs`, `MAKEFUN_OFFLINE=1`) on commit `afbc46a`:

- **Bundle route:** `node <kit>/cli/makefun.mjs bundle --repo e:\make.fun\token-radar-01-fresh-20261201 --no-discover --session <parent transcript_full.jsonl> --session <10 mock-judge child transcript_full.jsonl files> --harness antigravity --harness-version 2.37.0.0 --provider google --model gemini-4-neon-high --effort high --mcp none --gap "system-prompt=Antigravity harness does not write or expose its system prompt in session logs" --out work\transcripts-v2-local.tar.gz`
- **Local `makefun check` result:** **`14 passed, 0 failed, 6 skipped, 5 checked at submission`** (`CHECK_EXIT=0`):
  - `competition_open`: PASS
  - `snapshot`: PASS (`34` tracked files, `1,531,773` bytes)
  - `license_osi`: PASS (`SPDX-License-Identifier: MIT`)
  - `entrypoint`: PASS (`main.ts` -> `node22`)
  - `transcripts_present` & `transcripts_recorded`: PASS (`11` authentic Antigravity sessions parsed — parent + all 10 mock-judge children; zero unrelated chats)
  - `thinking_wellformed`: PASS (`11` sessions, `441` messages, ordered timestamps, `278` matched tool results)
  - `thinking_in_window`: PASS (all timestamps within competition window)
  - `thinking_reproduces`: PASS (**`4,053 / 4,653` lines = `87.1%` authored**, `0` pasted; threshold `>= 30%`; `main.ts` has `135` authored lines)
  - `thinking_turns`: PASS (`97` assistant turns, `>= 5` required)
  - `thinking_priced`: PASS (`131` usage records priced to known model)
  - `thinking_revised`: PASS (multi-turn iterative editing verified)
  - `transcripts_run_record`: PASS (declared truthful `system-prompt` gap accepted and prize-eligible; `--mcp none`)
  - `thinking_own_work`: PASS (`4,053 / 4,653` agent's own writing; `0` lines from other entries; `0` from downloads)
- **Privacy & inspection notes for human review before any future upload:**
  - `work/transcripts-v2-local.tar.gz` (`801,809` bytes) is **gitignored** and excluded from the repository commit.
  - Built-in redaction removed `5` email addresses, `356` home paths, `3` usernames, and `6` credential-pattern matches; post-pack archive scan found `0` raw home usernames, `0` hex private keys, and `0` `sk-`/`ghp_` tokens.
  - `gitleaks` is not installed locally (the submission server runs `gitleaks` at upload time); install/run `gitleaks` locally if you want a matching secret scan before submitting.
  - `makefun bundle` automatically collected `24` user-level `SKILL.md` files from `~/.gemini/config/skills/` as instruction context; review that list in the archive before any human-authorized submission.
  - `makefun check` emitted a non-blocking informational note about 10 subagent IDs despite all 10 child `transcript_full.jsonl` files being packed and parsed (`11 sessions`); re-bundle after any final human commit (for example, adding `.makefun/owner.json` or updating `READY-REPORT.md`) before submitting.
  - Reminder: if submitting after the announced **3 December** rule cutoff, re-check the live `RULES.txt` / CLI regarding any system-prompt or source-bundle rule updates before publishing.
