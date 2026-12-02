# Token Radar v5 — Expected Launch Value & Net-of-T-Bill Farm Economics (`token-radar-01`)

[![make.fun token-radar-01](https://make.fun/badge/token-radar-01.svg)](https://make.fun/bounty/token-radar-01)
[![Rank](https://make.fun/badge/token-radar-01/Pandayboy231/token-radar-01-v3/rank.svg)](https://make.fun/bounty/token-radar-01)
[![Reward](https://make.fun/badge/token-radar-01/Pandayboy231/token-radar-01-v3/reward.svg)](https://make.fun/bounty/token-radar-01)

Offline expected-launch-value token radar and net-of-T-bill farm-economics workstation for [make.fun `token-radar-01`](https://make.fun/bounty/token-radar-01), built on Node 22+ standard library only with zero external dependencies and zero runtime network requests.

## v5 Highlights

- **758 / 758 Snapshot Census:** `172` clean pre-token ranked rows (`40/40` watchlist + `132` additional; `170` CEX/bridge/LST/wrapper excluded), `89` deduplicated priced peers (`89` unique `family_id`s), and `327` `token_other`.
- **Expected Launch Value (`M1 × L5`) + Bootstrap Uncertainty (`B=100`):** Combines peer-fitted Huber-Ridge `M1` Conditional Cap (`n=89`, CV5 `×3.93` vs `M0` `×5.22` & noise `×4.20`; `β_TVL = 0.415 ± 0.102`, `100%` sign-hold) with Ridge-Logistic `L5` Launch-Odds (`n=493`, CV5 Brier `0.1861` / LogLoss `0.5535` vs constant `0.2246` & noise `0.2256`; `100%` sign-hold across age, TVL, and 7d growth) plus deterministic `B=100` joint bootstrap rank-stability ranges (`rank_lo–rank_hi`) on every row.
- **Board-Wide Dollar Economics & `NET / HOUR` vs 4% T-Bill Benchmark:** Scenario bar (`$1K/$5K/$25K` ticket, `3.5%/7%/14%` drop share, `0%/4%/8%` T-bill rate, `12 wk` horizon) plus collapsible Parameter Sandbox recomputes Modelled Drop (`$`), Explicit Fees + T-Bill Opportunity Cost, Net Profit (`$`), and `NET / HOUR` (`$/hr`) live on all `172` rows — driving honest `FARM` (`14`: Net `> $0` & `≥ $25/hr`), `MARGINAL` (`10`), and `SKIP` (`148`) verdicts without scientific-notation break-evens.
- **Cover Evidence + Full-Page Actionable Detail View:** Cover (`1-board.png`) displays 6-badge green integrity seal (`b4983e8f`), 6 KPI cards, 758 accounting bar, compact M1 & L5 out-of-sample ladders with bootstrap `± s.e.`, and an inline 89-peer SVG log-TVL vs log-Mcap scatter plot with P25–P75 band. Clicking any row opens a full-page Detail View (`2-detail.png` on `#79 Valantis stHYPE Restaking`, `+$39 / +$78/hr`) with a 5-step Multiplicative Waterfall, 5 Nearest Peers, Bootstrap & Peer check, 3×3 Drop × Ticket Sensitivity Matrix, 4 Decision Benchmarks (4% T-bill, breakeven drop %, min profitable ticket, TVL exit threshold), and a 4-step columnar Farm Plan (`Step | Action | Cost | Time`).
- **Verified Offline Dossier:** `65,129` B dashboard source (`65,466 / 65,536` B in `dossier.json`, `truncated = false`, `853,939` B total with 3 × `1440×1000` PNGs), `19/19` offline Edge UAT checks, `7/7` gate checks, `9/9` adversarial mutation/leakage checks, byte-identical two-directory replay.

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
