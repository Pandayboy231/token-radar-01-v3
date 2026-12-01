# Conditional Token-Value Radar (`token-radar-01`)

[![make.fun token-radar-01](https://make.fun/badge/token-radar-01.svg)](https://make.fun/bounty/token-radar-01)
[![Rank](https://make.fun/badge/token-radar-01/Pandayboy231/token-radar-01-v3/rank.svg)](https://make.fun/bounty/token-radar-01)
[![Reward](https://make.fun/badge/token-radar-01/Pandayboy231/token-radar-01-v3/reward.svg)](https://make.fun/bounty/token-radar-01)

Offline conditional token-value radar for [make.fun `token-radar-01`](https://make.fun/bounty/token-radar-01), built on Node 22+ standard library only with zero external dependencies and zero runtime network requests.

## Overview

- **758 / 758** DefiLlama snapshot protocols reconciled 1:1 into `172` ranked rows (`40/40` required watchlist + `132` additional), `89` deduplicated priced peer entities (`89` unique `family_id`s), `327` `token_other`, and `170` `excluded_non_token`.
- **Single shared pure-JS engine (`dashboard/radar.js`):** Preregistered Huber-Ridge log-linear size curve (`M1`), live 5-fold family-grouped CV, leave-one-out diagnostics, dominant-peer sensitivity, and live strictly family-disjoint inner 4-fold interval calibration (`45/89` P25–P75, `71/89` P10–P90; `5/5` outer folds leak-free).
- **172 costed & evidence-tiered farm routes:** `100` `verified_primary`, `32` `provisional_partial` (with explicit named prerequisites), and `40` `research_only` at `$0` execution spend (`4` concrete steps per row, `99.13%` unique step strings).
- **Offline UI & exact vendor dossier:** `64,354` B dashboard source (`64,694 / 65,536` B in `dossier.json`, `truncated = false`), `21/21` offline Edge UAT checks passing, byte-identical two-directory replay.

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

See [`READY-REPORT.md`](READY-REPORT.md) for full methodology, verification evidence, and artifact hashes.
