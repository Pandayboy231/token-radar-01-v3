# Token Radar v4 — Expected Launch Value & Farm Verdicts (`token-radar-01`)

[![make.fun token-radar-01](https://make.fun/badge/token-radar-01.svg)](https://make.fun/bounty/token-radar-01)
[![Rank](https://make.fun/badge/token-radar-01/Pandayboy231/token-radar-01-v3/rank.svg)](https://make.fun/bounty/token-radar-01)
[![Reward](https://make.fun/badge/token-radar-01/Pandayboy231/token-radar-01-v3/reward.svg)](https://make.fun/bounty/token-radar-01)

Offline expected-launch-value token radar for [make.fun `token-radar-01`](https://make.fun/bounty/token-radar-01), built on Node 22+ standard library only with zero external dependencies and zero runtime network requests.

## v4 Highlights

- **758 / 758 Snapshot Census:** `172` clean pre-token ranked rows (`40/40` watchlist + `132` additional; `170` CEX/bridge/LST/wrapper excluded), `89` deduplicated priced peers (`89` unique `family_id`s), and `327` `token_other`.
- **Expected Launch Value (`M1 × L5`):** Combines peer-fitted Huber-Ridge `M1` Conditional Cap (`n=89`, CV5 ×3.93 vs M0 ×5.22 & noise control ×4.20) with Ridge-Logistic `L5` Token Launch-Odds `P(launch 12m | tokenless, age, TVL, clamped 7d)` (`n=493`, CV5 Brier `0.1861` / LogLoss `0.5535` vs constant `0.2246` / `0.6416` & noise control `0.2256` / `0.6437`).
- **100% Live Validation in `dashboard/radar.js`:** Runs 5-fold family-grouped CV, older→newer temporal splits, deterministic synthetic noise controls, dominant-peer sensitivity, and outer-family-disjoint inner 4-fold interval calibration (`45/89 = 50.6%` P25–75, `71/89 = 79.8%` P10–90; live `5/5` leakage check PASS) with zero precomputed diagnostics in `data.js`.
- **Interactive Parameter Sandbox & On-Board Farm Verdicts:** Collapsible sandbox (TVL elasticity, launch horizon 6–24m, 7d-growth weight, peer-multiple shock %) with live recomputation, Locked Fit vs Sandbox Preview badges, and 1-click Reset; on-board `Farm` (`61`) / `Watch` (`70`) / `Research` (`41`) verdicts with est. cost, time, and break-even `a×s`; full Tab focus trap, eligibility & access dates on all `172` routes.
- **Verified Offline Dossier:** `64,997` B dashboard source (`65,335 / 65,536` B in `dossier.json`, `truncated = false`, `1,033,082` B total with 4 × 1440×1000 PNGs), `23/23` offline Edge UAT checks, `7/7` gate checks, `9/9` adversarial mutation/leakage checks, byte-identical two-directory replay.

## Run Locally (Node 22+, Offline)

**Windows PowerShell:**
```powershell
$env:MAKEFUN_OUTPUT_DIR="output"
node main.ts --input <path-to-snapshot.json>
```

**POSIX (`bash` / `zsh`):**
```bash
MAKEFUN_OUTPUT_DIR=output node main.ts --input <path-to-snapshot.json>
```
