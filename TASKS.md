# Token Radar Build Tasks (M0–M5)

| Milestone | Status | Key Artifacts | Evidence |
| --- | --- | --- | --- |
| M0: Preflight & rules refresh | DONE | `PREFLIGHT.md`, `LICENSE`, `vendor/makefun-board.ts` | Live kit verified; `makefun bundle` + `check` passed all transcript checks; fresh repo initialized. |
| M1: Full snapshot census | DONE | `data/snapshot-audit.json`, `data/classification.json`, `data/sources.json` | Exact 758/758 census (`40 + 132 + 89 + 327 + 170`); 40/40 watchlist; 26 non-independent token/chain products caught. |
| M2: Conditional valuation model | DONE | `MODEL-SPEC.md`, `data/peer-groups.json`, `data/folds.json`, `data/experiment-ledger.jsonl`, `data/model-validation.json`, `data/locked-model.json` | Preregistered M0–M5 ladder locked `M1` (`CV5 x3.93` vs `M0 x5.22`, `LOO x3.55`); Python/JS fold parity verified 100%. |
| M3: Protocol-specific farm routes | DONE | `data/routes.json`, `audit/farm-audit.json` | 172 routes (`58` verified primary, `94` verify-docs, `20` research-only); 40/40 watchlist & 30/30 top-30 individually reviewed; 95.1% unique steps. |
| M4: Offline dashboard & shared engine | DONE | `main.ts`, `dashboard/radar.js`, `dashboard/app.js`, `dashboard/app.css`, `dashboard/index.html` | Single pure-JS engine shared by Node & browser; `64,392` bytes (`64,732/65,536` in dossier, `truncated=false`), `0` remote URLs. |
| M5: Replay, captures & blind mock judge | DONE | `screenshots/1-board.png`, `2-detail.png`, `3-filtered.png`, `scripts/validate.ts`, `audit/browser-uat.json`, `audit/contract-replay-audit.json`, `audit/mock-judge-verdicts.json`, `READY-REPORT.md` | 19/19 browser UAT; 2x byte-identical replay; 7/7 local gate checks; 7/7 adversarial mutations caught; 10/10 blind mock-judge calls (v2 > v1 > starter; v1 cover > Rank 1/2/3 covers); local `makefun check` passed. |
