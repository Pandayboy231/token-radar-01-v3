# Token Radar — Readiness & Handoff Report (`token-radar-01`)

> **Scope & Authorization Notice:** This report covers local implementation, primary-source research, local contract/replay/browser verification, blinded local mock-judge evaluation, and local transcript bundle verification only. Nothing has been published, deployed, pushed to a remote repository, signed with a wallet, or submitted to make.fun. No real GLM model, official judge gateway, or paid API was called. This report does not claim official validity, production pass status, or any leaderboard placement.

---

## 1. What Was Implemented & How It Fulfills the Brief

Built a fresh, self-contained, offline **Conditional Token-Value Radar** (`e:\make.fun\token-radar-01-fresh-20261201`) from the sealed DefiLlama snapshot (`as_of = 2026-11-14`, 758 protocols, SHA-256 `42a71213519479f3a180cc5010cbbf6bd18a2447fa0ad29e4c5122b6c9184393`), using Node 22+ standard library only with zero external packages, zero build step, and zero runtime network requests.

- **Single shared pure-JS engine (`dashboard/radar.js`):** Fits the preregistered Huber-Ridge valuation curve, runs 5-fold family-grouped cross-validation and leave-one-out diagnostics, computes dominant-peer slope sensitivity live, scores all 172 ranked rows, computes the interactive costed farm scenario, and runs a live integrity check + board seal (`412c902d`).
- **Thin Node adapter (`main.ts`):** Loads `dashboard/radar.js`, reads `--input <snapshot.json>` and compiled `data/` registries, writes `board.json` and `data.js`, copies `dashboard/` and `screenshots/`, and invokes unmodified official `vendor/makefun-board.ts` (`SHA-256 9ca51b6e...`) last to produce `dossier.json`.
- **Compact offline UI (`dashboard/index.html`, `app.css`, `app.js`):** Classic `file://`-safe scripts, system fonts, zero remote URLs, full 172-row sortable/filterable radar table, accessible detail modal for every row (valuation math, nearest priced peers, 4-step farm guide, interactive user scenario calculator with labeled assumptions, and primary-source verification), Method & Validation tab (complete M0–M5 ladder + rejected terms), 758-row paginated Census tab, and a computed Integrity Strip that fails red on data tamper.
- **Dossier transparency:** All 4 dashboard source files total **64,392 bytes**; `output/dossier.json` text section is **64,732 / 65,536 bytes** (`truncated = false`), and total `output/dossier.json` (including all 3 base64 PNGs) is **841,975 bytes** (well under the 1.5 MiB official cap). Bulk raw/compiled tables live in `output/data.js` (outside dossier text, explicitly disclosed in UI and documentation).

---

## 2. Exact Universe, Watchlist, Census & Peer-Family Counts

Every single one of the **758** protocols in `snapshot.json` is reconciled to exactly one primary census state (`data/classification.json`, `data/snapshot-audit.json`):

| Census State | Count | Notes |
| --- | ---: | --- |
| `ranked_watchlist` | **40** | **40 / 40** required watchlist slugs included (canonical ranks retained; 16 flagged with verified identity/token/acquisition qualifications and assigned `research_only` routes) |
| `ranked_additional` | **132** | **13** clean above-`$50M` TVL protocols + **119** clean below-`$50M` early candidates (no priced-token padding) |
| **Total Ranked Board (`board.json`)** | **172** | Exceeds 100-row minimum; ranks `1..172` monotone descending by conditional circulating market cap (`$1,685,284,285` total implied cap) |
| `peer_priced` | **89** | **89** deduplicated priced peer entities across **89** unique `family_id`s and unique `gecko_id`s (excludes CEX, bridges, liquid staking/restaking, commodities, chains, receipts) |
| `token_other` | **327** | 288 unpriced token entries + 39 priced protocols in excluded categories (CEX, bridges, liquid staking/restaking, chain/commodity/receipt) |
| `excluded_non_token` | **170** | 128 excluded categories, 11 versioned forks, 5 wrapped/staked wrappers, 6 snapshot token-family overlaps, and 20 primary-source verified existing-token / chain-native / infra / wrapper exclusions |
| **Total Reconciled** | **758 / 758** | Exact 1:1 reconciliation verified in `scripts/validate.ts` and live in browser Integrity Strip |

---

## 3. Model Choice, Rejected Terms, Measured Metrics & Limits

Preregistered in [`MODEL-SPEC.md`](MODEL-SPEC.md) (`SHA-256 4d9c5897...`) before fitting; all trials preserved in `data/experiment-ledger.jsonl` and `data/model-validation.json`.

### Locked Specification: `M1` (Huber-Ridge Log-Linear Size Curve)
$$\ln(\text{mcap}) = 16.3875 + 0.4153 \cdot \ln\left(\frac{\text{TVL}}{\$100\text{M}}\right) \quad (\text{Huber } \delta = 1.35,\; \text{ridge } \lambda = 1)$$

- At `$100M` TVL, `M1` implies `$13.1M` circulating market cap; elasticity `0.4153` reflects sub-linear scaling across TVL.
- Selected by preregistered **1-SE parsimony rule** across 5-fold `family_id`-grouped CV (32-bit FNV-1a fold assignment, verified identical between Python and JS) plus recent-listing cohort stress test (`n = 19`, `listed_at >= 2025-06-01`).

### Complete Candidate Ladder (89 Priced Peers, `family_id`-Grouped CV)

| Spec | Description | 5-Fold CV Miss (`exp(med ALE)`) | LOO Miss | Recent Cohort (`n=19`) Miss | Decision |
| --- | --- | ---: | ---: | ---: | --- |
| `M0` | Global median `mcap/TVL` multiple | `x5.22` | `x4.89` | `x4.83` | Baseline (beaten by `M1`, `p = 0.021`) |
| **`M1`** | **Huber log-linear size curve (TVL)** | **`x3.93`** | **`x3.55`** | **`x5.08`** | **LOCKED (1-SE parsimony winner)** |
| `M2_t32` | `M1` + category shrinkage (`tau=32`) | `x3.79` | `x3.59` | `x5.23` | Rejected (within 1-SE noise; worse LOO & recent) |
| `M2_t16` | `M1` + category shrinkage (`tau=16`) | `x4.12` | `x3.70` | `x5.16` | Rejected |
| `M2_t8` | `M1` + category shrinkage (`tau=8`) | `x4.22` | `x3.85` | `x5.03` | Rejected |
| `M3` | `M2_t16` + clipped 7d TVL growth | `x4.14` | `x3.70` | `x5.19` | **Rejected** (`coef = +0.035 ± 0.154`, 59.4% sign stability) |
| `M4` | `M2_t16` + observed age (`listed_at`) | `x3.79` | `x3.52` | `x5.65` | **Rejected** (degrades recent cohort to `x5.65`; survivorship bias) |
| `M5` | `M2_t16` + 7d growth + observed age | `x3.79` | `x3.52` | `x5.67` | **Rejected** (degrades recent cohort to `x5.67`) |

### Uncertainty, Sensitivity & Honest Limits
- **Empirical OOF residual spread (`n = 89`):** P25–P75 multiplier `0.30x–4.22x` (observed OOF hit `46.1%`, recent cohort `47.4%`); P10–P90 multiplier `0.09x–9.91x` (observed OOF hit `76.4%`, recent cohort `63.2%`). Reported explicitly as a descriptive empirical range, not a parametric CI.
- **Dominant-peer sensitivity (computed live in `dashboard/radar.js`):** Removing `ssv-network` (`SSV`) shifts slope by `+0.0471` (`0.4153 -> 0.4624`).
- **Exposed-development-data disclosure:** All 89 priced peers come from the same single-date DefiLlama snapshot used during development; no unseen temporal holdout or live TGE dataset exists. No launch-probability multiplier, Sharpe ratio, or expected airdrop return is fabricated.

---

## 4. Farm Routes, Facts vs. Assumptions, Costs & Research-Only Handling

Every ranked row (`172 / 172`) includes **4 concrete steps** (`157–395` characters per step, **95.1%** unique step strings across 688 total steps; `audit/farm-audit.json`, `data/routes.json`).

- **Evidence tiers (explicitly badged & filterable in the UI):**
  - `verified_primary` (**58** rows): Individually verified from primary protocol documentation/announcements (covers all executable watchlist and top-30 protocols).
  - `snapshot_derived_verify` (**94** rows): Below-`$50M` early candidates whose steps are grounded in verified snapshot chain/category mechanics with explicit primary-doc verification gates before committing capital.
  - `research_only` (**20** rows: 16 qualified watchlist + 4 non-actionable/qualified rows): Explicitly held at **`$0` execution spend** (`cost_usd = 0`) when primary-source evidence shows an existing/acquired/related token, geo-restriction, institutional/KYC gate, or unverifiable live action.
- **Facts vs. Assumptions separation:**
  - **Protocol & Route Facts** (chain, TVL, lockup/exit path, primary source notes, verification status) are separated from **User Scenario Inputs** (principal USD, holding days, opportunity APY%, active hours, hourly value, hypothetical airdrop share `a%` and user share `s%`).
  - Scenario outputs report explicit fees + slippage, opportunity + effort cost, break-even `a × s`, and a clearly labeled **hypothetical illustrative receipt** — never framed as expected profit.

---

## 5. Verification Results & Evidence Paths

### A. Deterministic Replay, Contract Gate Mirror & Adversarial Mutations
- **Validator:** [`scripts/validate.ts`](scripts/validate.ts) | **Report:** [`audit/contract-replay-audit.json`](audit/contract-replay-audit.json)
- **Clean two-directory replay (`output-a` vs `output-b`):** **100% byte-identical** across all 10 output files (`replay_identical = true`, 0 mismatches).
- **Local mirror of the 7 public gate checks:** **7 / 7 PASS** (`dashboard_files`, `board_file`, `sorted_by_value`, `coverage` 40/40, `farm_steps`, `screenshots` 3×`1440×1000` PNGs, `dossier_matches` `exactVendorMatch = true`, `841,975` bytes `<= 1.5 MiB`, `64,732 / 65,536` source bytes untruncated).
- **Adversarial mutations on disposable copies:** **7 / 7 CAUGHT** (`missing_watchlist_row`, `invented_slug`, `duplicate_rank`, `equal_values`, `bad_step_length`, `remote_html_attr`, `feature_sensitivity_non_hardcoded` verifying `symbiotic` TVL `2x` updates cap `19,278,447 -> 25,709,529`).

### B. Real Offline Browser UAT & Captures
- **Harness:** Microsoft Edge `158.0.4370.45` headless CDP with network emulation set offline (`scripts/browser_uat_capture.mjs`) | **Report:** [`audit/browser-uat.json`](audit/browser-uat.json)
- **Result:** **19 / 19 checks PASS** — zero uncaught exceptions, zero HTTP/HTTPS requests, zero remote DOM `href`/`src` attributes, live Integrity Strip `PASS` (`Seal: 412c902d = main.ts`), detail modal open/recalculate/Escape-focus-return, Solana early filter (`21/172`), empty-state + reset (`172/172`), numeric sort preserving canonical rank, mobile `390px` zero horizontal overflow, `200%` zoom usable, and live browser tamper detection triggering red `INTEGRITY FAIL`.
- **Final 1440×1000 captures (visually inspected):**
  - [`screenshots/1-board.png`](screenshots/1-board.png) — `181,405` bytes
  - [`screenshots/2-detail.png`](screenshots/2-detail.png) — `233,277` bytes
  - [`screenshots/3-filtered.png`](screenshots/3-filtered.png) — `166,806` bytes

### C. Local `makefun bundle` & `makefun check`
- Recorded in **Section 9** below after final commit and transcript bundle verification.

---

## 6. Blinded Local Mock-Judge Verdicts (Surrogate Only)

Run sequentially (one read-only `research` subagent active at a time, fresh context per call, zero real GLM or official judge gateway calls, A/B and reversed B/A order for every pair). Full record in [`audit/mock-judge-verdicts.json`](audit/mock-judge-verdicts.json).

> **Surrogate Disclaimer:** These verdicts model only the public rubric and evidence boundaries using local Antigravity subagents. They do **not** predict official GLM behavior, Bradley-Terry ratings, 90% CIs, or leaderboard rank.

### Full-Dossier Comparisons (Faithful Evidence Scope: Complete Vendor Dossiers Both Sides)

| Pair | Candidate vs. Comparator | A/B Order | B/A Order | Pair-Game Score | Order Agreement |
| --- | --- | --- | --- | ---: | --- |
| Pair 1 | `candidate_v1` vs. Official Kit Starter | Win `+4` (Crit 1) | Win `+4` (Crit 1) | **0.90** | Yes |
| Pair 5 | **`candidate_v2`** vs. `candidate_v1` | Win `+2` (Crit 1) | Win `+2` (Crit 1) | **0.70** | Yes |

- Revision Cycle 2 (`v1 -> v2`) addressed all 5 decisive findings raised by the Pair 1 mock judge (`family_id`-grouped `assignFolds()`, live `domPeer` computation in `radar.js`, `Verify Docs (94)` filter pill completing `58+94+20=172`, 50/page pagination across all 758 census rows, and scenario input focus preservation in `renderDetail()`), and `v2` cleanly beat `v1` in both orders (`+2 / +2`, score `0.70`).

### Cover-Only Comparisons (Presentation Evidence Only — Rival Source & Dossiers Are Private/Uninspected)

| Pair | Candidate Cover vs. Public Leader Cover | A/B Order | B/A Order | Pair-Game Score | Scope Warning |
| --- | --- | --- | --- | ---: | --- |
| Pair 2 | `candidate_v1` vs. Rank 1 (`kiencx`) | Win `+3` (Crit 2) | Win `+4` (Crit 2) | **0.85** | Cover-only (presentation only) |
| Pair 3 | `candidate_v1` vs. Rank 2 (`beni-1997`) | Win `+3` (Crit 2) | Win `+3` (Crit 2) | **0.80** | Cover-only (presentation only) |
| Pair 4 | `candidate_v1` vs. Rank 3 (`nyx77`) | Win `+3` (Crit 2) | Win `+3` (Crit 2) | **0.80** | Cover-only (presentation only) |

*(No hidden losses or reruns: all 10 child conversations are preserved verbatim in the transcript bundle.)*

---

## 7. Status Breakdown, Remaining Minor Issues & What Was NOT Run

- **Implemented & Locally Verified:** Shared pure-JS engine, Node 22 adapter, offline UI, 758/758 census, preregistered M0–M5 validation, 172 costed/tiered farm routes, 19/19 offline Edge UAT, 7/7 local gate mirror, 7/7 adversarial mutations, byte-identical two-directory replay, exact vendor `dossier.json`.
- **Mock Reviewed (Local Surrogate Only):** 10 blinded pairwise comparisons across full-dossier and cover-only pairs.
- **NOT Run on Production:** Official make.fun judge gateway, official GLM-5.1 evaluation, official hidden-environment execution, GitHub upload/visibility change, wallet signing, or bounty submission.
- **Remaining Minor / Known Limitations:**
  1. **94 below-`$50M` early rows (`snapshot_derived_verify`):** Routed with verified snapshot chain/category mechanics plus mandatory primary-doc verification gates rather than individual external doc audits (all 40/40 watchlist and 30/30 top-30 rows were individually verified or marked `research_only`).
  2. **Single-snapshot exposed development data:** All 89 peers come from `2026-11-14`; no prospective TGE holdout exists.
  3. **Three minor v2 polish items noted by the Pair 5 mock judge** (deferred to stay safely within the `65,536`-byte dossier source cap and bounded revision budget): dynamic interpolation of M4/M5 recent-stress numbers in `renderModelView()`, search/rule filter inside the Census tab, and explicitly displaying distinct family count alongside peer count in the topbar pill (currently both equal `89` on this snapshot).

---

## 8. Exact Reproduction Command & Final Artifact Hashes

### Reproduction Command (Node 22+, zero install, offline)
```bash
MAKEFUN_OUTPUT_DIR=output node main.ts --input <path-to-snapshot.json>
```
Verify replay, 7 local gate checks, and 7 adversarial mutations:
```bash
node scripts/validate.ts --input <path-to-snapshot.json>
```

### Final Input, Source & Output SHA-256 Hashes

| Artifact | Bytes | SHA-256 |
| --- | ---: | --- |
| Sealed `snapshot.json` (input) | 150,350 | `42a71213519479f3a180cc5010cbbf6bd18a2447fa0ad29e4c5122b6c9184393` |
| `main.ts` | 9,448 | `58097e51d4dc58bace6f2daeb5eef5693618998834b562ecade7c9c7f120f5cc` |
| `vendor/makefun-board.ts` (unmodified) | 19,788 | `9ca51b6e5cd84fe46cb0efa61e2ea99365a1fb0e21f2b75e6007f977f0dc326e` |
| `dashboard/index.html` | 726 | `56a3b0f54470b8123a4dd976d55c75a4dc075f87ff4be4705a29c47b44de7f72` |
| `dashboard/app.css` | 11,199 | `13b308fccdfaaf0c5ab1fc61cbffe830fca4b89bd52ada402a97526f33fb698c` |
| `dashboard/radar.js` | 23,684 | `25aff0736b9ed76d59ade9a718217868ff4297cbf7623d2e9c94f5a3de8885dc` |
| `dashboard/app.js` | 28,783 | `25c1523f93d335df95a340592132a03d39c68eceaed59e22182590a63ef7ef74` |
| `screenshots/1-board.png` | 181,405 | `332c6ae6969e1369c5abd9401d25a7d94a7a66f13b35ceed7be7fe82bf40c727` |
| `screenshots/2-detail.png` | 233,277 | `8c27471756a1e198d6093ee62e1245696e24fc12c8cf30108a47c5bd7f7bc018` |
| `screenshots/3-filtered.png` | 166,806 | `d50eb0b7d8d8744ff393981615f1cd0ccb29913bf58a2af26d72d0a6a1182b6a` |
| `output/board.json` | 309,560 | `194a3006118370700aebbf2b715f0234cf4a2c2a0bf8a7e4069bf100792d0318` |
| `output/data.js` | 702,365 | `1efb52611328c3414585c6ffb7e90b830cf93003e476d2abcfc3e2893aac4007` |
| `output/dossier.json` | 841,975 | `5ff96442266bf4c12b48029c49b3cd9de056b7986a5af104b575fa7463090f8b` |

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
