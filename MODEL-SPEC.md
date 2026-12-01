# Model Specification: Conditional Circulating Token Valuation (M2)

Preregistered before model fitting on 2026-12-01.

## 1. Quantity Estimated & Strict Scope

- **Target (`implied_value_usd`):** Conditional circulating token market capitalization in whole US dollars on the snapshot date (`2026-11-14`), **conditional on an independent protocol token existing and trading on comparable terms to snapshot peers**.
- **What it is NOT:** Not FDV, not protocol enterprise value, not a launch probability, not a probability-weighted expected value, not a launch date forecast, and not an expected airdrop return.
- **Data boundary:** Only sealed snapshot numerical features (`tvl_usd`, `category`, `change_7d`, `listed_at`, `as_of`) are used in fitting and prediction. No name-based valuation lookups, no live token prices, no social/hype scores, no funding rounds, and no launch-odds multipliers.
- **Exposed-development-data disclosure:** This public snapshot has been exposed during competition development. Every split and stress test below is **resampling of exposed development data**, not an untouched future holdout.

## 2. Frozen Peer Universe (Constructed in M1 Before Fitting)

- **Eligible peers:** `89` independent DeFi protocol tokens (`primary_state == "peer_priced"` in `data/classification.json`).
- **Inclusion rules (structural, never by outcome):** `mcap_usd > 0`, `tvl_usd > 0`, non-null `gecko_id`, excluding `CEX`, `Bridge`, `Canonical Bridge`, `Liquid Staking`, `Liquid Restaking`, `Restaked BTC`, L1 chain staking (`astar-dapps-staking`), deposit receipt tokens (`sdai`, `stusdt`, `looped-hype`), and tokenized physical commodities (`uranium.io`).
- **Economic family grouping:** All 89 peers have distinct `gecko_id` and `family_id` (`89` independent families). Each family receives weight `1`.
- **Feature definitions & caveats:**
  - `x_tvl = ln(tvl_usd / 100_000_000)` — TVL is deposited asset value, not revenue; overlapping curator/host TVLs can double-count capital.
  - `x_growth = clip(change_7d, train_p05, train_p95) / 100` (null imputed to `0` inside training fold) — mixes underlying asset price moves with net inflows/outflows.
  - `x_age = ln(1 + age_days / 365)` where `age_days = max(0, floor((as_of - listed_at)/86400s))` plus explicit binary `age_missing = (listed_at == null)` — `listed_at` is DefiLlama tracking start, **not** protocol founding or token TGE date; missing age is unknown, never zero days.

## 3. Preregistered Candidate Ladder (6 Families, 8 Configurations)

All preprocessing, clipping bounds, Huber IRLS weights, ridge penalties, and category shrinkage means are fitted **strictly inside each training fold**:

1. **`M0` (Global Median Multiple):** `ln(pred) = ln(tvl_usd) + median_train(ln(mcap_usd / tvl_usd))`.
2. **`M1` (Huber Log-Linear Size Curve):** `ln(pred) = a + b * x_tvl`, Huber IRLS (`delta = 1.35`, `max_iter = 50`) with light L2 slope ridge (`lambda = 1.0`).
3. **`M2_t8`, `M2_t16`, `M2_t32` (`M1` + Empirical-Bayes Category Shrinkage):** Fit `M1` on train, compute category mean residuals `r_cat` on train, shrink by `w_cat = n_cat / (n_cat + tau)` for `tau in {8, 16, 32}` (unseen categories get `0`).
4. **`M3` (`M2_t16` + 7-Day TVL Growth):** Add ridge-regularized (`lambda = 4.0`) clipped `change_7d` term on top of `M1`, then category shrinkage (`tau = 16`).
5. **`M4` (`M2_t16` + Observed Listing Age & Missingness):** Add ridge-regularized (`lambda = 4.0`) `ln(1 + age_days/365)` and `age_missing` indicator on top of `M1`, then category shrinkage (`tau = 16`).
6. **`M5` (`M2_t16` + Growth + Observed Age):** Combine `M3` and `M4` (`lambda = 4.0` on growth/age/missingness, `tau = 16`).

## 4. Validation Protocol, Selection Rule, and Uncertainty Calibration

- **Primary metric:** Out-of-fold Median Absolute Log Error (`MedALE = median(|ln(pred) - ln(mcap)|)`), reported alongside typical multiplicative miss `exp(MedALE)`.
- **Secondary metrics:** `MeanALE`, signed log bias, fraction within `2x` (`|err| <= ln(2)`), fraction within `3x` (`|err| <= ln(3)`), coefficient sign stability across 500 family bootstrap resamples, and leave-one-peer-out dominant-peer removal sensitivity.
- **Outer 5-Fold Family-Disjoint CV:** 89 families deterministically assigned via 32-bit FNV-1a (`fnv1a32("fold-v1:" + family_id)`) sorted ascending modulo 5 (balanced sizes 17–18, shared identically between Python audit scripts and `dashboard/radar.js`).
- **Nested Inner Selection:** Inside each outer training fold (4 folds), run 4-fold inner CV and apply the 1-SE parsimony rule to evaluate the full selection procedure honestly.
- **Parsimony Selection Rule (Frozen):** Choose the simplest candidate (ordered `M0 < M1 < M2_t32 < M2_t16 < M2_t8 < M3/M4 < M5`) whose 5-fold outer `MedALE` is within `1.0` paired-family-bootstrap standard error (`B = 1000`, seed `20261114`) of the lowest outer `MedALE`.
- **Single-Use Recent-Listing Transfer Stress:** Fit on the `70` peers not in the recent-listing cohort (`listed_at < 2025-06-01` or `listed_at == null`), evaluate ONCE on the `19` peers with `listed_at >= 2025-06-01`. Material deterioration is defined beforehand as `>10%` worse `MedALE` than `M1` on the recent-listing cohort. Explicitly labeled as contemporaneous market caps of recently listed protocols, never a historical backtest.
- **Residual Spread Calibration:** Calibrate descriptive scenario bands (`P25–P75` and `P10–P90`) strictly from out-of-fold residuals (where the target family was excluded from fitting), and report empirical out-of-fold coverage honestly alongside the sample size (`n = 89`). Never label a descriptive quantile range as a parametric confidence interval.
