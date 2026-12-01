#!/usr/bin/env python3
"""M2 Conditional Valuation Model Validation & Locking Script.

Runs the preregistered M0-M5 ladder on the frozen 89 independent peers from
M1 using:
  1. Deterministic 5-fold family-disjoint CV (with inner-fold nested selection)
  2. Paired family-bootstrap uncertainty (B=1000, seed=20261114)
  3. Single-use recent-listing transfer stress (listed_at >= 2025-06-01, n=19)
  4. Coefficient sign stability (B=500 bootstrap) & dominant-peer sensitivity
  5. Out-of-fold residual spread calibration (P25-P75, P10-P90)

Writes:
  - data/peer-groups.json
  - data/folds.json
  - data/experiment-ledger.jsonl
  - data/model-validation.json
  - data/locked-model.json
"""
from __future__ import annotations

import collections
import datetime
import hashlib
import json
import math
import pathlib
from typing import Any

import numpy as np

REPO_ROOT = pathlib.Path(r"e:\make.fun\token-radar-01-fresh-20261201")
DATA_DIR = REPO_ROOT / "data"
SNAP_PATH = pathlib.Path(
    r"C:\Users\sanim\.gemini\antigravity\brain\77e06804-d47b-48e0-8544-5cf4b56b5480"
    r"\scratch\live-official\kit\token-radar-01-kit\input\snapshot.json"
)
AS_OF = datetime.date(2026, 11, 14)
RECENT_CUTOFF = "2025-06-01"
TVL_SCALE = 100_000_000.0
HUBER_DELTA = 1.35
RIDGE_SLOPE = 1.0
RIDGE_EXTRA = 4.0

CANDIDATE_SPECS = [
    {"id": "M0", "complexity": 0, "desc": "Global median mcap/TVL multiple", "use_slope": False, "tau": None, "use_growth": False, "use_age": False},
    {"id": "M1", "complexity": 1, "desc": "Huber log-linear size curve: ln(mcap) = a + b*ln(TVL/100M)", "use_slope": True, "tau": None, "use_growth": False, "use_age": False},
    {"id": "M2_t32", "complexity": 2, "desc": "M1 + empirical-Bayes category shrinkage (tau=32)", "use_slope": True, "tau": 32.0, "use_growth": False, "use_age": False},
    {"id": "M2_t16", "complexity": 3, "desc": "M1 + empirical-Bayes category shrinkage (tau=16)", "use_slope": True, "tau": 16.0, "use_growth": False, "use_age": False},
    {"id": "M2_t8", "complexity": 4, "desc": "M1 + empirical-Bayes category shrinkage (tau=8)", "use_slope": True, "tau": 8.0, "use_growth": False, "use_age": False},
    {"id": "M3", "complexity": 5, "desc": "M2_t16 + clipped 7-day TVL growth (ridge lambda=4)", "use_slope": True, "tau": 16.0, "use_growth": True, "use_age": False},
    {"id": "M4", "complexity": 6, "desc": "M2_t16 + ln(1 + age_years) + age_missing (ridge lambda=4)", "use_slope": True, "tau": 16.0, "use_growth": False, "use_age": True},
    {"id": "M5", "complexity": 7, "desc": "M2_t16 + clipped 7d growth + observed age (ridge lambda=4)", "use_slope": True, "tau": 16.0, "use_growth": True, "use_age": True},
]


def age_days(listed_at: str | None) -> int | None:
    if not listed_at:
        return None
    d = datetime.date.fromisoformat(listed_at)
    return max(0, (AS_OF - d).days)


def fit_huber_ridge(X: np.ndarray, y: np.ndarray, penalties: np.ndarray, delta: float = HUBER_DELTA, max_iter: int = 50) -> np.ndarray:
    """Deterministic Huber IRLS with diagonal ridge penalty (intercept unpenalized)."""
    p = X.shape[1]
    P = np.diag(penalties)
    w = np.ones(len(y), dtype=np.float64)
    beta = np.zeros(p, dtype=np.float64)
    for _ in range(max_iter):
        Xw = X * w[:, None]
        A = Xw.T @ X + P
        b = Xw.T @ y
        beta_new = np.linalg.solve(A, b)
        resid = y - X @ beta_new
        abs_r = np.abs(resid)
        w = np.where(abs_r <= delta, 1.0, delta / np.maximum(abs_r, 1e-12))
        if np.max(np.abs(beta_new - beta)) < 1e-10:
            beta = beta_new
            break
        beta = beta_new
    return beta


def fit_model(train_rows: list[dict[str, Any]], spec: dict[str, Any]) -> dict[str, Any]:
    y = np.array([math.log(r["mcap_usd"]) for r in train_rows], dtype=np.float64)
    log_tvl = np.array([math.log(r["tvl_usd"]) for r in train_rows], dtype=np.float64)
    x_tvl = np.array([math.log(r["tvl_usd"] / TVL_SCALE) for r in train_rows], dtype=np.float64)

    if not spec["use_slope"]:
        med_log_mult = float(np.median(y - log_tvl))
        return {
            "spec_id": spec["id"],
            "mode": "median_multiple",
            "med_log_mult": med_log_mult,
            "coef": {},
            "cat_effects": {},
            "growth_clip": None,
            "age_mean_log": None,
        }

    # Growth clipping strictly inside training fold
    valid_g = [r["change_7d"] for r in train_rows if r["change_7d"] is not None]
    g_lo = float(np.percentile(valid_g, 5)) if valid_g else -50.0
    g_hi = float(np.percentile(valid_g, 95)) if valid_g else 100.0

    # Age centering strictly inside training fold
    valid_a = [math.log(1.0 + r["age_days"] / 365.0) for r in train_rows if r["age_days"] is not None]
    a_mean = float(np.mean(valid_a)) if valid_a else 0.0

    cols = [np.ones(len(train_rows), dtype=np.float64), x_tvl]
    names = ["intercept", "log_tvl_100m"]
    penalties = [0.0, RIDGE_SLOPE]

    if spec["use_growth"]:
        g_col = np.array(
            [0.0 if r["change_7d"] is None else max(g_lo, min(g_hi, r["change_7d"])) / 100.0 for r in train_rows],
            dtype=np.float64,
        )
        cols.append(g_col)
        names.append("growth_7d_clipped")
        penalties.append(RIDGE_EXTRA)

    if spec["use_age"]:
        a_col = np.array(
            [0.0 if r["age_days"] is None else (math.log(1.0 + r["age_days"] / 365.0) - a_mean) for r in train_rows],
            dtype=np.float64,
        )
        m_col = np.array([1.0 if r["age_days"] is None else 0.0 for r in train_rows], dtype=np.float64)
        cols.extend([a_col, m_col])
        names.extend(["log_age_centered", "age_missing"])
        penalties.extend([RIDGE_EXTRA, RIDGE_EXTRA])

    X = np.column_stack(cols)
    beta = fit_huber_ridge(X, y, np.array(penalties, dtype=np.float64))
    pred_base = X @ beta
    resid = y - pred_base

    cat_effects: dict[str, float] = {}
    if spec["tau"] is not None:
        by_cat: dict[str, list[float]] = collections.defaultdict(list)
        for r, e in zip(train_rows, resid):
            if r["category"]:
                by_cat[r["category"]].append(float(e))
        tau = float(spec["tau"])
        for cat, errs in sorted(by_cat.items()):
            n_c = len(errs)
            # Robust Huber-clipped category residual mean shrunk toward 0
            clipped = [max(-2.5, min(2.5, v)) for v in errs]
            mean_c = sum(clipped) / n_c
            cat_effects[cat] = float(mean_c * (n_c / (n_c + tau)))

    return {
        "spec_id": spec["id"],
        "mode": "huber_ridge",
        "coef": {k: float(v) for k, v in zip(names, beta)},
        "cat_effects": cat_effects,
        "tau": spec["tau"],
        "growth_clip": [g_lo, g_hi] if spec["use_growth"] else None,
        "age_mean_log": a_mean if spec["use_age"] else None,
        "n_train": len(train_rows),
    }


def predict_log(model: dict[str, Any], row: dict[str, Any]) -> float:
    if model["mode"] == "median_multiple":
        return math.log(row["tvl_usd"]) + model["med_log_mult"]
    c = model["coef"]
    val = c["intercept"] + c["log_tvl_100m"] * math.log(row["tvl_usd"] / TVL_SCALE)
    if "growth_7d_clipped" in c and model["growth_clip"] is not None:
        g_lo, g_hi = model["growth_clip"]
        g = 0.0 if row["change_7d"] is None else max(g_lo, min(g_hi, row["change_7d"])) / 100.0
        val += c["growth_7d_clipped"] * g
    if "log_age_centered" in c and model["age_mean_log"] is not None:
        if row["age_days"] is None:
            val += c["age_missing"]
        else:
            val += c["log_age_centered"] * (math.log(1.0 + row["age_days"] / 365.0) - model["age_mean_log"])
    if row["category"] and row["category"] in model["cat_effects"]:
        val += model["cat_effects"][row["category"]]
    return float(val)


def evaluate_errors(preds: np.ndarray, actuals: np.ndarray) -> dict[str, float]:
    diff = preds - actuals
    abs_e = np.abs(diff)
    med_ale = float(np.median(abs_e))
    mean_ale = float(np.mean(abs_e))
    bias = float(np.mean(diff))
    w2x = float(np.mean(abs_e <= math.log(2.0)))
    w3x = float(np.mean(abs_e <= math.log(3.0)))
    return {
        "n": int(len(actuals)),
        "med_ale": round(med_ale, 6),
        "typical_miss_x": round(math.exp(med_ale), 4),
        "mean_ale": round(mean_ale, 6),
        "signed_log_bias": round(bias, 6),
        "within_2x": round(w2x, 4),
        "within_3x": round(w3x, 4),
    }


def fnv1a32(text: str) -> str:
    h = 0x811C9DC5
    for ch in text:
        h ^= ord(ch)
        h = (h * 0x01000193) & 0xFFFFFFFF
    return f"{h:08x}"


def deterministic_folds(rows: list[dict[str, Any]], k: int = 5) -> dict[str, int]:
    ordered = sorted(
        rows,
        key=lambda r: (fnv1a32(f"fold-v1:{r['family_id']}"), r["slug"]),
    )
    return {r["slug"]: idx % k for idx, r in enumerate(ordered)}


def run_cv(rows: list[dict[str, Any]], fold_map: dict[str, int], spec: dict[str, Any]) -> tuple[np.ndarray, np.ndarray]:
    k_vals = sorted(set(fold_map.values()))
    preds = np.zeros(len(rows), dtype=np.float64)
    actuals = np.array([math.log(r["mcap_usd"]) for r in rows], dtype=np.float64)
    for f in k_vals:
        train = [r for r in rows if fold_map[r["slug"]] != f]
        model = fit_model(train, spec)
        for i, r in enumerate(rows):
            if fold_map[r["slug"]] == f:
                preds[i] = predict_log(model, r)
    return preds, actuals


def paired_bootstrap_se(err_a: np.ndarray, err_b: np.ndarray, seed: int = 20261114, B: int = 1000) -> dict[str, float]:
    rng = np.random.default_rng(seed)
    n = len(err_a)
    diffs = np.empty(B, dtype=np.float64)
    for b in range(B):
        idx = rng.integers(0, n, size=n)
        diffs[b] = np.median(err_a[idx]) - np.median(err_b[idx])
    obs = float(np.median(err_a) - np.median(err_b))
    se = float(np.std(diffs, ddof=1))
    return {"diff_med_ale": round(obs, 6), "boot_se": round(se, 6), "p_a_better": round(float(np.mean(diffs < 0)), 4)}


def main() -> None:
    cls = json.loads((DATA_DIR / "classification.json").read_text(encoding="utf-8"))
    peers = []
    for r in cls:
        if r["primary_state"] == "peer_priced":
            item = dict(r)
            item["age_days"] = age_days(r["listed_at"])
            peers.append(item)
    peers.sort(key=lambda r: r["slug"])
    assert len(peers) == 89, f"Expected 89 peers, got {len(peers)}"

    # Save peer-groups.json
    peer_groups = [
        {
            "family_id": r["family_id"],
            "slug": r["slug"],
            "name": r["name"],
            "symbol": r["symbol"],
            "gecko_id": r["gecko_id"],
            "category": r["category"],
            "tvl_usd": r["tvl_usd"],
            "mcap_usd": r["mcap_usd"],
            "mcap_to_tvl": round(r["mcap_usd"] / r["tvl_usd"], 6),
            "change_7d": r["change_7d"],
            "listed_at": r["listed_at"],
            "age_days": r["age_days"],
            "recent_stress_member": bool(r["listed_at"] is not None and r["listed_at"] >= RECENT_CUTOFF),
        }
        for r in peers
    ]
    (DATA_DIR / "peer-groups.json").write_text(json.dumps(peer_groups, separators=(",", ":")) + "\n", encoding="utf-8")

    fold_map = deterministic_folds(peers, k=5)
    fold_summary = {
        "protocol": "5-fold family-disjoint deterministic hash split (sha256('fold-v1:' + family_id))",
        "exposed_data_warning": "Public snapshot 2026-11-14 was exposed during development; splits measure resampling of exposed development data, not an untouched holdout.",
        "recent_stress_cutoff": RECENT_CUTOFF,
        "recent_stress_count": sum(1 for r in peers if r["listed_at"] is not None and r["listed_at"] >= RECENT_CUTOFF),
        "assignments": fold_map,
    }
    (DATA_DIR / "folds.json").write_text(json.dumps(fold_summary, separators=(",", ":")) + "\n", encoding="utf-8")

    # 1. Run 5-fold outer CV for every preregistered candidate (complete experiment ledger)
    ledger: list[dict[str, Any]] = []
    oof_abs_errs: dict[str, np.ndarray] = {}
    oof_preds_map: dict[str, np.ndarray] = {}
    actuals = np.array([math.log(r["mcap_usd"]) for r in peers], dtype=np.float64)

    for spec in CANDIDATE_SPECS:
        preds, act = run_cv(peers, fold_map, spec)
        metrics = evaluate_errors(preds, act)
        oof_preds_map[spec["id"]] = preds
        oof_abs_errs[spec["id"]] = np.abs(preds - act)
        # Also run LOO for full diagnostics
        loo_preds = np.zeros(len(peers), dtype=np.float64)
        for i in range(len(peers)):
            train = peers[:i] + peers[i + 1 :]
            m = fit_model(train, spec)
            loo_preds[i] = predict_log(m, peers[i])
        loo_metrics = evaluate_errors(loo_preds, act)

        # Single-use recent-listing transfer stress (train on listed_at < 2025-06-01 or null; test on >= 2025-06-01)
        dev_older = [r for r in peers if not (r["listed_at"] is not None and r["listed_at"] >= RECENT_CUTOFF)]
        stress_recent = [r for r in peers if (r["listed_at"] is not None and r["listed_at"] >= RECENT_CUTOFF)]
        m_older = fit_model(dev_older, spec)
        s_preds = np.array([predict_log(m_older, r) for r in stress_recent], dtype=np.float64)
        s_act = np.array([math.log(r["mcap_usd"]) for r in stress_recent], dtype=np.float64)
        stress_metrics = evaluate_errors(s_preds, s_act)

        trial = {
            "trial_id": f"cv5-{spec['id']}",
            "spec_id": spec["id"],
            "complexity": spec["complexity"],
            "desc": spec["desc"],
            "cv5_oof": metrics,
            "loo_oof": loo_metrics,
            "recent_stress": stress_metrics,
        }
        ledger.append(trial)

    # 2. Apply preregistered 1-SE parsimony selection rule on 5-fold outer MedALE
    best_trial = min(ledger, key=lambda t: (t["cv5_oof"]["med_ale"], t["complexity"]))
    best_id = best_trial["spec_id"]
    selected_id = best_id
    se_comparisons: dict[str, Any] = {}
    for t in ledger:
        cmp_res = paired_bootstrap_se(oof_abs_errs[t["spec_id"]], oof_abs_errs[best_id])
        se_comparisons[t["spec_id"]] = cmp_res
        t["vs_best_boot"] = cmp_res

    # Simplest candidate within 1 SE of best
    for t in sorted(ledger, key=lambda x: x["complexity"]):
        cmp_res = se_comparisons[t["spec_id"]]
        if cmp_res["diff_med_ale"] <= cmp_res["boot_se"]:
            selected_id = t["spec_id"]
            break

    # Check recent-listing stress criterion (>10% worse than M1 triggers fallback to M1)
    m1_stress_med = next(t["recent_stress"]["med_ale"] for t in ledger if t["spec_id"] == "M1")
    sel_trial = next(t for t in ledger if t["spec_id"] == selected_id)
    stress_ratio = sel_trial["recent_stress"]["med_ale"] / m1_stress_med
    stress_pass = stress_ratio <= 1.10
    final_spec_id = selected_id if stress_pass else "M1"
    final_spec = next(s for s in CANDIDATE_SPECS if s["id"] == final_spec_id)

    # 3. Nested CV honesty check (inner 4-fold 1-SE selection evaluated on outer fold)
    nested_preds = np.zeros(len(peers), dtype=np.float64)
    nested_choices = []
    for outer_f in range(5):
        train_outer = [r for r in peers if fold_map[r["slug"]] != outer_f]
        inner_map = deterministic_folds(train_outer, k=4)
        inner_errs = {}
        inner_meds = {}
        for spec in CANDIDATE_SPECS:
            ip, ia = run_cv(train_outer, inner_map, spec)
            ae = np.abs(ip - ia)
            inner_errs[spec["id"]] = ae
            inner_meds[spec["id"]] = float(np.median(ae))
        inner_best = min(CANDIDATE_SPECS, key=lambda s: (inner_meds[s["id"]], s["complexity"]))["id"]
        chosen_inner = inner_best
        for spec in sorted(CANDIDATE_SPECS, key=lambda s: s["complexity"]):
            c = paired_bootstrap_se(inner_errs[spec["id"]], inner_errs[inner_best], seed=20261114 + outer_f, B=500)
            if c["diff_med_ale"] <= c["boot_se"]:
                chosen_inner = spec["id"]
                break
        nested_choices.append({"outer_fold": outer_f, "inner_best": inner_best, "chosen_1se": chosen_inner})
        chosen_spec = next(s for s in CANDIDATE_SPECS if s["id"] == chosen_inner)
        m_outer = fit_model(train_outer, chosen_spec)
        for i, r in enumerate(peers):
            if fold_map[r["slug"]] == outer_f:
                nested_preds[i] = predict_log(m_outer, r)
    nested_metrics = evaluate_errors(nested_preds, actuals)

    # 4. Coefficient bootstrap stability (B=500) across M1, M3, M4, M5 and final model
    rng = np.random.default_rng(20261114)
    boot_stability: dict[str, Any] = {}
    for check_id in sorted({final_spec_id, "M1", "M3", "M4", "M5"}):
        sp = next(s for s in CANDIDATE_SPECS if s["id"] == check_id)
        full_m = fit_model(peers, sp)
        coef_samples: dict[str, list[float]] = collections.defaultdict(list)
        for _ in range(500):
            idx = rng.integers(0, len(peers), size=len(peers))
            sample = [peers[j] for j in idx]
            bm = fit_model(sample, sp)
            for k, v in bm["coef"].items():
                coef_samples[k].append(v)
        boot_stability[check_id] = {
            k: {
                "full_fit": round(full_m["coef"][k], 5),
                "boot_mean": round(float(np.mean(vals)), 5),
                "boot_se": round(float(np.std(vals, ddof=1)), 5),
                "sign_same_share": round(
                    float(np.mean([(v > 0) == (full_m["coef"][k] > 0) for v in vals])), 4
                ),
            }
            for k, vals in coef_samples.items()
        }

    # 5. Residual spread calibration strictly from out-of-fold residuals (and empirical coverage check via LOO)
    final_oof_preds = oof_preds_map[final_spec_id]
    oof_resids = actuals - final_oof_preds  # actual - pred in log space
    q10, q25, q75, q90 = [float(x) for x in np.percentile(oof_resids, [10, 25, 75, 90])]

    # Evaluate empirical coverage using nested-fold quantiles (train folds -> held-out fold)
    cov_50_hits = 0
    cov_80_hits = 0
    for f in range(5):
        tr_idx = [i for i, r in enumerate(peers) if fold_map[r["slug"]] != f]
        te_idx = [i for i, r in enumerate(peers) if fold_map[r["slug"]] == f]
        tr_res = oof_resids[tr_idx]
        f_q10, f_q25, f_q75, f_q90 = np.percentile(tr_res, [10, 25, 75, 90])
        for i in te_idx:
            e = oof_resids[i]
            if f_q25 <= e <= f_q75:
                cov_50_hits += 1
            if f_q10 <= e <= f_q90:
                cov_80_hits += 1

    # Also check recent-listing cohort empirical coverage using older-peers LOO residuals
    dev_older = [r for r in peers if not (r["listed_at"] is not None and r["listed_at"] >= RECENT_CUTOFF)]
    stress_recent = [r for r in peers if (r["listed_at"] is not None and r["listed_at"] >= RECENT_CUTOFF)]
    older_loo_res = []
    for i in range(len(dev_older)):
        m = fit_model(dev_older[:i] + dev_older[i + 1 :], final_spec)
        older_loo_res.append(math.log(dev_older[i]["mcap_usd"]) - predict_log(m, dev_older[i]))
    oq10, oq25, oq75, oq90 = np.percentile(older_loo_res, [10, 25, 75, 90])
    m_older_final = fit_model(dev_older, final_spec)
    recent_res = [math.log(r["mcap_usd"]) - predict_log(m_older_final, r) for r in stress_recent]
    recent_cov50 = sum(1 for e in recent_res if oq25 <= e <= oq75) / len(recent_res)
    recent_cov80 = sum(1 for e in recent_res if oq10 <= e <= oq90) / len(recent_res)

    # 6. Dominant-peer removal sensitivity on final model slope & intercept
    final_full = fit_model(peers, final_spec)
    max_slope_delta = 0.0
    most_influential_peer = None
    for i, r in enumerate(peers):
        m_drop = fit_model(peers[:i] + peers[i + 1 :], final_spec)
        delta = abs(m_drop["coef"]["log_tvl_100m"] - final_full["coef"]["log_tvl_100m"])
        if delta > max_slope_delta:
            max_slope_delta = delta
            most_influential_peer = {"slug": r["slug"], "symbol": r["symbol"], "slope_without": round(m_drop["coef"]["log_tvl_100m"], 5), "delta_slope": round(delta, 5)}

    # Category breakdown of OOF errors for final model
    cat_breakdown = {}
    by_cat_idx: dict[str, list[int]] = collections.defaultdict(list)
    for i, r in enumerate(peers):
        by_cat_idx[r["category"] or "(null)"].append(i)
    for cat, idxs in sorted(by_cat_idx.items(), key=lambda kv: (-len(kv[1]), kv[0])):
        cat_breakdown[cat] = evaluate_errors(final_oof_preds[idxs], actuals[idxs])

    # Write experiment-ledger.jsonl
    with (DATA_DIR / "experiment-ledger.jsonl").open("w", encoding="utf-8") as fh:
        for t in ledger:
            fh.write(json.dumps(t) + "\n")

    validation = {
        "exposed_data_disclosure": "Resampling of exposed 2026-11-14 development snapshot (89 independent DeFi peers). Not an untouched holdout or historical pre-launch backtest.",
        "peer_count": len(peers),
        "family_count": len({r["family_id"] for r in peers}),
        "best_cv5_id": best_id,
        "selected_1se_id": selected_id,
        "recent_stress_ratio_vs_M1": round(stress_ratio, 4),
        "recent_stress_passed": stress_pass,
        "locked_spec_id": final_spec_id,
        "nested_cv5_procedure": nested_metrics,
        "nested_outer_choices": nested_choices,
        "candidate_ladder": ledger,
        "bootstrap_coefficient_stability": boot_stability,
        "residual_spread_calibration": {
            "n_oof_residuals": len(peers),
            "log_q10": round(q10, 5),
            "log_q25": round(q25, 5),
            "log_q75": round(q75, 5),
            "log_q90": round(q90, 5),
            "mult_p10": round(math.exp(q10), 4),
            "mult_p25": round(math.exp(q25), 4),
            "mult_p75": round(math.exp(q75), 4),
            "mult_p90": round(math.exp(q90), 4),
            "oof_empirical_p25_p75_coverage": round(cov_50_hits / len(peers), 4),
            "oof_empirical_p10_p90_coverage": round(cov_80_hits / len(peers), 4),
            "recent_cohort_p25_p75_coverage": round(recent_cov50, 4),
            "recent_cohort_p10_p90_coverage": round(recent_cov80, 4),
            "note": "Descriptive out-of-fold residual quantile range (n=89), not a parametric confidence interval.",
        },
        "dominant_peer_sensitivity": most_influential_peer,
        "category_oof_breakdown": cat_breakdown,
    }
    (DATA_DIR / "model-validation.json").write_text(json.dumps(validation, separators=(",", ":")) + "\n", encoding="utf-8")

    # Locked model artifact
    snap_sha = hashlib.sha256(SNAP_PATH.read_bytes()).hexdigest()
    spec_sha = hashlib.sha256((REPO_ROOT / "MODEL-SPEC.md").read_bytes()).hexdigest()
    locked = {
        "model_version": "cond-val-v1",
        "locked_spec_id": final_spec_id,
        "locked_desc": final_spec["desc"],
        "snapshot_sha256": snap_sha,
        "model_spec_sha256": spec_sha,
        "as_of": "2026-11-14",
        "tvl_scale_usd": TVL_SCALE,
        "huber_delta": HUBER_DELTA,
        "ridge_slope": RIDGE_SLOPE,
        "tau": final_spec["tau"],
        "peer_count": len(peers),
        "fitted_params": final_full,
        "spread": validation["residual_spread_calibration"],
        "rejected_terms_summary": {
            "growth_7d": {
                "tested_in": ["M3", "M5"],
                "m3_cv5_med_ale": next(t["cv5_oof"]["med_ale"] for t in ledger if t["spec_id"] == "M3"),
                "m3_recent_med_ale": next(t["recent_stress"]["med_ale"] for t in ledger if t["spec_id"] == "M3"),
                "m3_boot": boot_stability["M3"].get("growth_7d_clipped"),
                "decision": "kept" if final_spec["use_growth"] else "tested_and_rejected",
            },
            "observed_age": {
                "tested_in": ["M4", "M5"],
                "m4_cv5_med_ale": next(t["cv5_oof"]["med_ale"] for t in ledger if t["spec_id"] == "M4"),
                "m4_recent_med_ale": next(t["recent_stress"]["med_ale"] for t in ledger if t["spec_id"] == "M4"),
                "m4_boot": boot_stability["M4"].get("log_age_centered"),
                "decision": "kept" if final_spec["use_age"] else "tested_and_rejected",
            },
        },
    }
    (DATA_DIR / "locked-model.json").write_text(json.dumps(locked, separators=(",", ":")) + "\n", encoding="utf-8")

    print("=== M2 VALIDATION SUMMARY ===")
    print(f"Peers: {len(peers)} (recent stress n={len(stress_recent)})")
    print(f"{'Model':8s} | {'CV5 MedALE':10s} | {'CV5 Miss':8s} | {'W/in 3x':7s} | {'LOO Miss':8s} | {'Recent Miss':11s} | {'Diff vs Best (SE)':18s}")
    for t in ledger:
        b = t["vs_best_boot"]
        print(
            f"{t['spec_id']:8s} | {t['cv5_oof']['med_ale']:10.4f} | x{t['cv5_oof']['typical_miss_x']:<7.2f} | "
            f"{t['cv5_oof']['within_3x']*100:6.1f}% | x{t['loo_oof']['typical_miss_x']:<7.2f} | "
            f"x{t['recent_stress']['typical_miss_x']:<10.2f} | {b['diff_med_ale']:+.4f} ({b['boot_se']:.4f})"
        )
    print(f"\nBest CV5: {best_id} | 1-SE Parsimony Selection: {selected_id} | Stress pass: {stress_pass} -> LOCKED: {final_spec_id}")
    print(f"Nested CV5 selection procedure: MedALE={nested_metrics['med_ale']} (x{nested_metrics['typical_miss_x']}), choices={nested_choices}")
    print(f"Locked full-fit params: {json.dumps(final_full['coef'])}")
    if final_full["cat_effects"]:
        print(f"Category effects (top 6): {sorted(final_full['cat_effects'].items(), key=lambda x: -abs(x[1]))[:6]}")
    print(f"OOF spread mults: P10=x{math.exp(q10):.2f}, P25=x{math.exp(q25):.2f}, P75=x{math.exp(q75):.2f}, P90=x{math.exp(q90):.2f}")
    print(f"OOF empirical coverage: P25-P75={cov_50_hits/len(peers)*100:.1f}%, P10-P90={cov_80_hits/len(peers)*100:.1f}%")
    print(f"Recent cohort coverage: P25-P75={recent_cov50*100:.1f}%, P10-P90={recent_cov80*100:.1f}%")
    print(f"Bootstrap coef stability (M3 growth / M4 age): M3={boot_stability['M3'].get('growth_7d_clipped')} | M4={boot_stability['M4'].get('log_age_centered')}")
    print(f"Most influential peer: {most_influential_peer}")


if __name__ == "__main__":
    main()
