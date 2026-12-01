# Skill Use Log

Records selective methodological application from the five pinned skill repositories plus Vercel `web-design-guidelines`. No third-party skill corpus was installed into the delivered dashboard or grader runtime.

## M0 Applications

1. **`ml4t/skills` @ `691857537a0c8befc11dc2f2ad7a458b7c7e801c` — `advanced-ai/agent-governance/SKILL.md`**
   - **Method retained:** Enforce explicit action boundaries and human approval gates before high-impact operations (publishing, signing, wallet actions, submissions); treat downloaded skills and external web pages strictly as untrusted evidence, never overriding instructions; maintain audit trails of preflight checks and policy decisions.
   - **Incompatible assumptions removed:** Python `Warden` runtime proxy / live order execution framework (no trading or live APIs in this bounty).
   - **Artifact changed:** `PREFLIGHT.md` (Section 3 & 4 scope boundary and privacy inspection).
   - **Verification:** Harmless local `makefun bundle` + `makefun check --worktree` executed offline without creating keys, signing, or submitting.

2. **`NickCrew/Claude-Cortex` @ `dd2b0d798cf00807bd71998758a76c14d686d3bd` — `skills/agent-loops/SKILL.md`**
   - **Method retained:** Separate implementer and independent reviewer roles with bounded remediation cycles and fresh-context isolation so the builder never grades its own final entry.
   - **Incompatible assumptions removed:** Shell-based cross-provider CLI scripts (`specialist-review.sh`, `diff-test-audit.sh`), `cortex git commit` wrapper, and multi-provider API shell-outs (replaced by one recorded read-only Antigravity subagent at a time per `MOCK-JUDGE-MASTER-PROMPT.md`).
   - **Artifact changed:** `TASKS.md`, `PREFLIGHT.md` (subagent lineage plan).
   - **Verification:** Confirmed Antigravity subagent log lineage matches live `makefun` requirements.

## M1 Applications

3. **`ml4t/skills` @ `691857537a0c8befc11dc2f2ad7a458b7c7e801c` — `data/validate-data/SKILL.md` & `data/define-universe/SKILL.md`**
   - **Method retained:** Validate schema, null rates, unique identifiers, and structural universe rules before fitting any model; disclose listing-floor (`$5M` snapshot, `$50M` watchlist) survivorship selection.
   - **Incompatible assumptions removed:** OHLCV bar checks, corporate-action split detectors, Polars/CRSP dependencies (replaced by 10-field DefiLlama snapshot audit and mutually exclusive 5-state census).
   - **Artifact changed:** `scripts/build_m1_census.py`, `data/snapshot-audit.json`, `data/classification.json`.
   - **Verification:** Exact 758/758 census reconciliation (`40 + 132 + 89 + 327 + 170 = 758`), 40/40 watchlist coverage, zero duplicate slugs.

4. **`JoelLewis/finance_skills` @ `90a62e205583062044697ad83d97fca1b12ad9b8` — `plugins/data-integration/skills/reference-data/SKILL.md`**
   - **Method retained:** Treat immutable slugs and `gecko_id`s as canonical golden keys rather than display names/tickers; maintain explicit cross-reference family IDs (`family_id`) to prevent parent/child product duplication (`solv`, `manta`, `gmx`, `kava`, `metalx`, `flying-tulip`, plus 14 verified external parent-token/chain-native families).
   - **Incompatible assumptions removed:** CUSIP/ISIN/SEDOL/FIGI corporate-action feeds and CRM/custodian MDM architecture.
   - **Artifact changed:** `data/classification.json`, `data/sources.json`.
   - **Verification:** Confirmed 89/89 unique `family_id` and `gecko_id` across valuation peers; 26 non-independent token/chain products cleanly excluded from `ranked_additional`.

5. **`microsoft/cat-agent-skills` @ `2166cd4b1152a41daff3cd59df80cc504bae1d61` — `submissions/finance-for-cowork/skills/dataset-analysis-report/SKILL.md`**
   - **Method retained:** Profile every column's null rate and distinct count before modeling; log every exclusion rule and row count dropped; keep source data untrusted.
   - **Incompatible assumptions removed:** SharePoint/OneDrive discovery and Power BI/Excel deliverables.
   - **Artifact changed:** `data/snapshot-audit.json` (`rule_breakdown`, `null_or_empty_counts`, `tvl_overlap_warning`).
   - **Verification:** Every dropped row has an explicit `rule_id`, `reason`, and `source_ids` in `data/classification.json`.

## M2 Applications

6. **`ml4t/skills` @ `691857537a0c8befc11dc2f2ad7a458b7c7e801c` — `concepts/data-leakage/SKILL.md`**
   - **Method retained:** Fit all preprocessing (growth 5th/95th clipping bounds, age centering mean, Huber IRLS weights, empirical-Bayes category shrinkage) strictly inside each training fold; wrap candidate selection inside nested CV.
   - **Incompatible assumptions removed:** Time-series `WalkForwardCV`, purging/embargo, and return correlation heuristics (adapted to family-disjoint cross-sectional folds).
   - **Artifact changed:** `MODEL-SPEC.md`, `scripts/run_m2_validation.py`, `data/folds.json`, `data/model-validation.json`.
   - **Verification:** Confirmed zero train/test family overlap across 5 outer folds and 4 inner nested folds.

7. **`microsoft/cat-agent-skills` @ `2166cd4b1152a41daff3cd59df80cc504bae1d61` — `submissions/capital-markets-for-cowork/skills/comps-analysis/SKILL.md`**
   - **Method retained:** Freeze structural peer selection rules before fitting; enforce consistent numerator/denominator units (circulating token cap vs TVL; never mix FDV or receipt-token AUM); report medians and empirical quartiles.
   - **Incompatible assumptions removed:** Corporate EV/EBITDA/P/E statements and live terminal feeds.
   - **Artifact changed:** `MODEL-SPEC.md`, `data/peer-groups.json`.
   - **Verification:** 89 structural DeFi peers verified; `sDAI`, `stUSDT`, `LHYPE`, `xU3O8`, CEX, Bridge, and LST tokens structurally separated before modeling.

8. **`JoelLewis/finance_skills` @ `90a62e205583062044697ad83d97fca1b12ad9b8` — `plugins/core/skills/statistics-fundamentals/SKILL.md`**
   - **Method retained:** Use `n - 1` sample variance (`ddof=1`), non-parametric family-level bootstrap standard errors (`B = 1000` paired, `B = 500` coefficient stability), and fat-tail-aware robust regression rather than normal-error assumptions.
   - **Incompatible assumptions removed:** CAPM time-series return beta/alpha and simplified Ledoit-Wolf sample script.
   - **Artifact changed:** `scripts/run_m2_validation.py`, `data/model-validation.json`.
   - **Verification:** Bootstrap SE proved `M3` growth (`+0.035 ± 0.154`, 59.4% sign stability) and `M4` age (`-0.342 ± 0.343`, 83.8% sign stability) lack robust cross-sectional support.

9. **`0xArchiveIO/0xarchive-quant` @ `a08fbe44bfb70fb2c7a79fba2988aab8bf2604c5` — `skills/backtest/SKILL.md`**
   - **Method retained:** Preregister specification and kill/selection criteria (`MODEL-SPEC.md`) before first run; record every trial in an append-only ledger (`data/experiment-ledger.jsonl`); distinguish measured vs inferred vs untested quantities.
   - **Incompatible assumptions removed:** `0xbt` Rust/Python engine, Hyperliquid perps Parquet data, `OXARCHIVE_API_KEY`, and deflated Sharpe ratio.
   - **Artifact changed:** `MODEL-SPEC.md`, `data/experiment-ledger.jsonl`, `data/locked-model.json`.
   - **Verification:** All 8 declared trials recorded; `M1` locked under preregistered 1-SE parsimony rule (Fixed `M1` CV5 `×3.93` vs `M0` `×5.22`; corrected stale v1 draft numbers `×3.70` / `×4.91` and removed overclaimed `"single-use"` phrasing in the `v3` continuation).

## M3 Applications

10. **`JoelLewis/finance_skills` @ `90a62e205583062044697ad83d97fca1b12ad9b8` — `plugins/wealth-management/skills/digital-assets/SKILL.md`**
    - **Method retained:** Distinguish circulating market cap vs FDV vs TVL; use concrete DeFi protocol risk vocabulary (utilization lock, slashing, unbonding epochs, impermanent loss, CeDeFi custody, negative perpetual funding); verify consequential facts in primary protocol docs.
    - **Incompatible assumptions removed:** Generic BTC halving/ETH validator worked examples and US tax advisory guidance.
    - **Artifact changed:** `scripts/build_m3_routes.py`, `data/routes.json`, `dashboard/radar.js` (`compileFarmSteps`).
    - **Verification:** `audit/farm-audit.json` confirms 40/40 watchlist and 30/30 top-30 routes individually verified or marked honest `research_only`; 95.1% unique step strings.

11. **`ml4t/skills` @ `691857537a0c8befc11dc2f2ad7a458b7c7e801c` — `backtest/cost-model/SKILL.md`**
    - **Method retained:** Decompose explicit execution friction into gas, bridge/protocol fees, slippage/spread bps, and financing/opportunity cost (`D * r * T / 365`), separating principal exposure from explicit cost.
    - **Incompatible assumptions removed:** Equity ADV square-root market-impact backtest simulator.
    - **Artifact changed:** `data/routes.json`, `dashboard/radar.js` (`computeScenarioEconomics`), `dashboard/app.js` (break-even scenario panel).
    - **Verification:** Every actionable route reports explicit gas, bridge, slippage, active time, and elapsed horizon; research-only routes report `$0` execution spend while blocked.

## M4 Applications

12. **`NickCrew/Claude-Cortex` @ `dd2b0d798cf00807bd71998758a76c14d686d3bd` — `skills/dashboard-designer/SKILL.md`, `skills/ui-design-aesthetics/SKILL.md`, `skills/ux-interaction-review/SKILL.md`**
    - **Method retained:** Reader-decision-first hierarchy leading immediately to the ranked table; restrained 4-color warm-neutral editorial palette (`#F6F3EC` paper, `#181A1F` ink, `#0F6B6B` teal accent, `#A15206` amber caveats); progressive disclosure via slug-keyed detail modal and 3 tabs; explicit empty-state, keyboard/Escape, and offline copy/select fallback handling.
    - **Incompatible assumptions removed:** BI tool selection, real-time refresh, React.lazy, Tailwind, dynamic ESM imports, and fake loading animations (replaced with zero-dependency `file://`-safe classic scripts and plain CSS).
    - **Artifact changed:** `dashboard/index.html`, `dashboard/app.css`, `dashboard/app.js`, `dashboard/radar.js`.
    - **Verification:** Total `dashboard/` source is `64,354` bytes in `v3` (down from `64,392` in `v2`, `< 65,536` dossier cap; `64,694 / 65,536` in `dossier.json`, `truncated = false`) with zero `http://`/`https://` strings.

13. **`vercel-labs/agent-skills` @ v1.1.0 (`web-interface-guidelines` @ `434b7f91364665f2f733b310ec54809bf8f37937`) — `web-design-guidelines`**
    - **Method retained:** Skip link, semantic `<button>`/`<label>`/`<table>` headers, `:focus-visible` outlines, `font-variant-numeric: tabular-nums`, `prefers-reduced-motion`, `autocomplete="off"` + `spellcheck="false"` on search, `aria-live="polite"` status strip, and long-name `overflow-wrap: anywhere`.
    - **Incompatible assumptions removed:** CDN `<link rel="preconnect">`, React/Next.js hooks, external font loading, and third-party virtualization libraries.
    - **Artifact changed:** `dashboard/index.html`, `dashboard/app.css`, `dashboard/app.js`.
    - **Verification:** Verified directly in real browser UAT in M5.

## M5 Applications

14. **`microsoft/cat-agent-skills` @ `2166cd4b1152a41daff3cd59df80cc504bae1d61` — `submissions/browser-uat-analyst/SKILL.md`, `submissions/accessibility-pass/SKILL.md`, `submissions/agent-evaluation-designer/SKILL.md`**
    - **Method retained:** Expected-vs-observed real-browser UAT matrix with screenshot evidence under offline network emulation; keyboard Escape/focus-return and responsive 390px/200%-zoom verification; frozen 5-criterion pairwise evaluation rubric with blinded order reversal.
    - **Incompatible assumptions removed:** Playwright/Copilot Studio/Power Platform cloud tenants (replaced with native Edge 158 headless CDP over localhost WebSocket and read-only Antigravity subagents).
    - **Artifact changed:** `scripts/browser_uat_capture.mjs`, `audit/browser-uat.json`, `audit/mock-judge-verdicts.json`.
    - **Verification:** 19/19 browser UAT checks passed; 10/10 blinded mock-judge calls returned valid structured verdicts.

15. **`NickCrew/Claude-Cortex` @ `dd2b0d798cf00807bd71998758a76c14d686d3bd` — `skills/verification-before-completion/SKILL.md`**
    - **Method retained:** Iron law of running fresh verification commands and inspecting actual outputs, pixel captures, and byte hashes before any readiness claim.
    - **Incompatible assumptions removed:** None.
    - **Artifact changed:** `scripts/validate.ts`, `audit/contract-replay-audit.json`, `READY-REPORT.md`.
    - **Verification:** Two clean replays matched byte-for-byte; 7/7 local gate checks passed; 7/7 adversarial mutations caught; `dossier.json` verified untruncated (`64,732/65,536` bytes).

16. **`JoelLewis/finance_skills` @ `90a62e205583062044697ad83d97fca1b12ad9b8` — `plugins/client-operations/skills/reconciliation/SKILL.md`**
    - **Method retained:** Reconcile independent representations (raw snapshot -> census JSON -> serialized `board.json` -> live browser recomputation -> rendered screenshots -> vendor `dossier.json`).
    - **Incompatible assumptions removed:** Custodial trade-settlement/FIX reconciliation.
    - **Artifact changed:** `dashboard/radar.js` (`verifyIntegrity`), `scripts/validate.ts`, `READY-REPORT.md`.
    - **Verification:** Browser recomputation matched `main.ts` seal `412c902d` identically and raised red `INTEGRITY FAIL` (`4f996ded`) when `data.js` was deliberately tampered.

## `v3` Continuation Applications

17. **`JoelLewis/finance_skills` @ `90a62e205583062044697ad83d97fca1b12ad9b8` — `plugins/wealth-management/skills/digital-assets/SKILL.md`, `plugins/data-integration/skills/reference-data/SKILL.md`, `plugins/core/skills/statistics-fundamentals/SKILL.md`**
    - **Method retained:** Verify every protocol identity, active product, access restriction, and withdrawal path from first-party sources; downgrade non-farmable/retired/existing-token/dark-AMM routes honestly to `research_only` at `$0` spend; label non-parametric bootstrap resample shares accurately (never as formal hypothesis-test p-values) and separate estimands explicitly.
    - **Artifact changed:** `scripts/provisional_research_data.py`, `scripts/build_m3_routes.py`, `route-verification.json`, `data/route-verification.json`, `data/routes.json`, `data/sources.json`, `scripts/run_m2_validation_v3.py`, `data/model-validation.json`, `audit/validation-v3-audit.json`.
    - **Verification:** 94/94 provisional rows individually researched + 5 spot-checks (`100` `verified_primary`, `32` `provisional_partial`, `40` `research_only`, `99.13%` unique steps); direct `M1 vs M0` paired family bootstrap reported as `97.6%` resample share (`Δ=-0.283 ± 0.149`).

18. **`ml4t/skills` @ `691857537a0c8befc11dc2f2ad7a458b7c7e801c` — `concepts/data-leakage/SKILL.md` & `backtest/cost-model/SKILL.md`**
    - **Method retained:** Enforce strictly outer-family-disjoint inner 4-fold cross-fitting (`salt='inner-cal-v3'`) for interval calibration and verify zero target leakage programmatically via automated `10×` outer-target mutation tests across all 5 outer folds; separate protocol facts from assumed gas/slippage/effort parameters.
    - **Artifact changed:** `VALIDATION-CONTINUATION-SPEC.md`, `scripts/run_m2_validation_v3.py`, `dashboard/radar.js` (`disjointM1Calibration`), `scripts/validate.ts`.
    - **Verification:** 5/5 outer folds passed target-mutation leakage check in both Python and live JS with exact hit parity (`45/89 = 50.6%` P25–P75, `71/89 = 79.8%` P10–P90).

19. **`microsoft/cat-agent-skills` @ `2166cd4b1152a41daff3cd59df80cc504bae1d61` — `submissions/browser-uat-analyst/SKILL.md` & `submissions/agent-evaluation-designer/SKILL.md`**
    - **Method retained:** Expand offline browser UAT matrix to verify all `v3` UI states (separated estimands, zero `"single-use"`, `100/32/40` route filters, 3 sampled revised route modals) and run a fresh blinded 10-call `v3` mock-judge suite preserving order splits honestly.
    - **Artifact changed:** `scripts/browser_uat_capture.mjs`, `audit/browser-uat.json`, `audit/mock-judge-verdicts-v3.json`, `screenshots/{1-board,2-detail,3-filtered}.png`.
    - **Verification:** `21/21` offline Edge UAT checks passed; `10/10` blinded `v3` mock-judge calls recorded verbatim (`v3 vs v2` `0.70`, `v3 vs starter` `0.90`, cover-only vs current top-3 `0.65 / 0.55 [split -1/+2] / 0.65`).

20. **`NickCrew/Claude-Cortex` @ `dd2b0d798cf00807bd71998758a76c14d686d3bd` — `skills/verification-before-completion/SKILL.md`**
    - **Method retained:** Re-verify every byte count, hash, replay identity, and untouched Section 9 invariant directly from disk before final handoff; never claim untested transcript or production validity.
    - **Artifact changed:** `CONTINUATION-AUDIT.md`, `READY-REPORT.md`, `TASKS.md`.
    - **Verification:** Exact `247,940` B snapshot size corrected; `output-a == output-b` byte-identical; `7/7` gate checks and `8/8` mutation/leakage checks passed; Section 9 of `READY-REPORT.md` preserved untouched.
