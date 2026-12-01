# Validation Continuation Specification (`v3` Diagnostics)

Written on **2026-12-01** prior to executing the revised `v3` diagnostic script (`scripts/run_m2_validation_v3.py`). This is an **audit-driven continuation specification**, **not** a retroactive preregistration. The original preregistered specification ([`MODEL-SPEC.md`](MODEL-SPEC.md), SHA-256 `4d9c5897...`) and original append-only experiment ledger ([`data/experiment-ledger.jsonl`](data/experiment-ledger.jsonl)) are preserved unchanged.

---

## 1. Exposure Disclosure (What Was Already Seen)

All 89 independent DeFi peers (`primary_state == "peer_priced"`) come from the single sealed DefiLlama snapshot (`as_of = 2026-11-14`, `247,940` bytes, SHA-256 `42a71213...`), which was exposed during initial M1–M2 development:
- Outer 5-fold CV errors (`M0..M5`), LOO errors (`M0..M5`), nested 4-fold inner selection choices, and recent-listing cohort errors (`n = 19`, `listed_at >= 2025-06-01`) were already computed and inspected in `v1`/`v2`.
- Specifically, the `n = 19` recent-listing cohort was evaluated inside the candidate loop across all 8 specifications and referenced by the `stress_ratio <= 1.10` fallback check. It is therefore **exposed development robustness & selection-involved evidence**, **not** an untouched single-use holdout.
- **No new candidate search:** We do **not** search new features, hyperparameters, or model families to improve displayed numbers. We retain the locked **`M1` Huber-Ridge log-linear size curve** ($\ln(\text{mcap}) = 16.3875 + 0.4153 \cdot \ln(\text{TVL}/\$100\text{M})$) and repair diagnostic independence, estimand labeling, and bootstrap comparisons only.

---

## 2. Separated Estimands (B1)

All reports and UI views must report these four quantities separately with distinct labels:

1. **Fixed `M1` Out-of-Fold Error (`n = 89` families):** 5-fold deterministic `family_id`-grouped CV (`fnv1a32("fold-v1:" + family_id)`) and leave-one-family-out (LOO) error for fixed `M1`. Measures accuracy of the fixed `M1` formula, **not** the error of selecting `M1` from the 8-model ladder.
2. **Nested 1-SE Model-Selection Procedure Error (`n = 89` families):** Outer 5-fold CV where each outer training fold (`71–72` families) independently runs 4-fold inner CV across all 8 candidates (`M0..M5`) and selects a model via the 1-SE parsimony rule before predicting on the held-out outer fold. Measures error of the selection procedure itself.
3. **Exposed Recent-Listing Cohort Robustness (`n = 19`, `listed_at >= 2025-06-01`):** Contemporaneous `2026-11-14` market caps of recently listed protocols predicted from a fit on the `70` non-recent peers. Exposed and selection-involved; never a historical pre-launch backtest or untouched holdout.
4. **Descriptive Spread vs. Independently Evaluated Interval Coverage:**
   - *Descriptive pooled OOF spread (`n = 89`):* Empirical `P10/P25/P75/P90` quantiles of `M1`'s 5-fold OOF residuals (`actual - pred`), used as descriptive range multipliers (`0.30×–4.22×` and `0.09×–9.91×`).
   - *Independently evaluated family-disjoint interval coverage (Section 3 below):* Separate diagnostic evaluating empirical hit rate when outer evaluation families are completely excluded from both predictor fitting and calibration residual generation.

---

## 3. Strictly Family-Disjoint Interval Calibration Procedure (B3)

### Defect Audited in `v2`
In `v2` (`scripts/run_m2_validation.py` lines 401–419 and `dashboard/radar.js` lines 197–208), outer fold `f`'s coverage was checked against quantiles of `oof_resids[tr_idx]` (`i not in f`). However, each residual `oof_resids[i]` for `i in fold g != f` was produced by a fold-`g` model that **trained on fold `f`**. Excluding `f`'s residual rows from the pooled array did not remove `f`'s targets from the models that produced the calibration residuals.

### Revised Family-Disjoint Cross-Fitting Calibration (`v3`)
For each outer fold `f in {0, 1, 2, 3, 4}` (using the frozen `fold-v1` family-disjoint split):
1. Partition the `89` independent families strictly into `train_outer` (`fold != f`, `71–72` families) and `test_outer` (`fold == f`, `17–18` families). `test_outer` targets (`mcap_usd`) are completely inaccessible to steps 2–4.
2. Split `train_outer` deterministically into `4` inner family-disjoint folds via `fnv1a32("inner-cal-v3:" + family_id)` sorted ascending modulo `4` (`53–54` inner-training families per inner fold).
3. Fit `M1` inside each inner fold strictly on `train_outer` inner-training families, producing `71–72` strictly outer-independent inner OOF residuals `r_cal = ln(mcap) - pred_inner`.
4. Compute calibration thresholds `[q10, q25, q75, q90]` strictly from `r_cal` using linear interpolation quantiles (matching both Python `numpy.quantile(..., method="linear")` and JS `quantile()`).
5. Fit the outer `M1` predictor strictly on `train_outer` (`71–72` families), predict `pred_outer` on `test_outer`, and check whether `e_outer = ln(mcap_outer) - pred_outer` falls within `[q25, q75]` (nominal 50% band) and `[q10, q90]` (nominal 80% band).
6. Aggregate hits across all `89` outer test families.

### Sample-Size Note & Interpretation Limits
- Inner calibration fits train on `~53–54` families while the outer predictor trains on `~71–72` families (and the shipped full model trains on `89` families). Smaller inner training sets can yield slightly wider inner calibration residuals than the `71–72`-family outer predictor.
- This is a finite-sample empirical diagnostic (`n = 89` exposed development peers), **not** a proof of nominal coverage or a distribution-free conformal guarantee on future TGEs.
- We also evaluate the same strictly disjoint inner-cross-fitted calibration inside the **nested selection procedure** (where each outer fold independently selects its model family + preprocessing + category shrinkage + inner calibration residuals strictly inside `train_outer`), to measure interval coverage under full model selection as well.

### Automated Leakage Unit Check
For every outer fold `f in {0..4}`:
- Mutate all `mcap_usd` values in `test_outer` by `10×` (leaving `train_outer` untouched).
- Assert **bit-for-bit equality (`max |diff| == 0.0`)** for:
  - Outer `M1` fitted `intercept` and `log_tvl_100m` slope,
  - All `71–72` inner calibration residuals `r_cal`,
  - All four calibration quantile thresholds `[q10, q25, q75, q90]`,
  - Nested inner model choice (`chosen_1se`) and inner preprocessing bounds.
- Confirm that `test_outer` measured error/coverage *does* change under the `10×` target mutation (proving the evaluation target is active while training/calibration are strictly isolated).
- Verify exact numeric parity between Python (`scripts/run_m2_validation_v3.py`) and JS (`dashboard/radar.js`).

---

## 4. Direct Paired Bootstrap Comparison (`M1` vs. `M0`) & Causal Wording (B4)

- **Audit correction:** In `v2`, `M0`'s `vs_best_boot` compared `M0` against `best_cv5_id = M5` (not `M1`), and `p_a_better = 0.021` was misquoted in `READY-REPORT.md` as `M0 beaten by M1, p = 0.021`.
- **Direct `v3` diagnostic:** Compute the paired family-bootstrap comparison directly between **`M1` and `M0`** on their 5-fold outer OOF absolute log errors (`B = 1000`, seed `20261114`, resampling unit = `89` independent families):
  - Statistic: $\Delta = \text{MedALE}(M1) - \text{MedALE}(M0)$ (negative favors `M1`).
  - Report: observed $\Delta$, bootstrap SE (`ddof = 1`), and **bootstrap resample share with $\Delta < 0$** (`share_m1_lower_med_ale`).
  - **Labeling rule:** Never call this resample share a formal hypothesis-test p-value or substitute it for practical valuation accuracy.
- **Causal wording rule:** Single-snapshot deterioration of `M4`/`M5` on the `n = 19` recent-listing cohort motivates survivorship or regime-shift hypotheses; never claim the cross-sectional snapshot proves survivorship bias as a cause.
