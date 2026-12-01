#!/usr/bin/env python3
"""Continuation Validation Diagnostics (v3) — implements VALIDATION-CONTINUATION-SPEC.md.

Preserves original MODEL-SPEC.md and historical data/experiment-ledger.jsonl unchanged.
Repairs and separates:
  1. Fixed M1 CV5 / LOO vs. Nested 1-SE model-selection CV5 (different estimands).
  2. Exposed recent-listing cohort robustness (n=19, listed_at >= 2025-06-01; NOT single-use).
  3. Strictly family-disjoint outer/inner cross-fitting interval calibration (zero target leakage)
     for both fixed M1 and nested 1-SE selection, separate from descriptive pooled OOF spread.
  4. Automated target-mutation leakage test across all 5 outer folds.
  5. Direct paired family-bootstrap comparison M1 vs M0 (bootstrap resample share, not p-value).

Writes updated:
  - data/model-validation.json
  - data/locked-model.json
  - audit/validation-v3-audit.json
"""
from __future__ import annotations

import collections
import hashlib
import json
import math
import pathlib
import sys
from typing import Any

import numpy as np

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
import run_m2_validation as m2  # reuse exact frozen fit_model, predict_log, fnv1a32, CANDIDATE_SPECS

REPO_ROOT = m2.REPO_ROOT
DATA_DIR = m2.DATA_DIR
AUDIT_DIR = REPO_ROOT / "audit"


def deterministic_folds_salt(rows: list[dict[str, Any]], k: int, salt: str) -> dict[str, int]:
    """Family-disjoint deterministic hash split using 32-bit FNV-1a."""
    fams = sorted(
        {r["family_id"] for r in rows},
        key=lambda f: (m2.fnv1a32(f"{salt}:{f}"), f),
    )
    fam_fold = {f: idx % k for idx, f in enumerate(fams)}
    return {r["slug"]: fam_fold[r["family_id"]] for r in rows}


def paired_family_bootstrap(
    err_a: np.ndarray,
    err_b: np.ndarray,
    label_a: str,
    label_b: str,
    seed: int = 20261114,
    B: int = 1000,
) -> dict[str, Any]:
    """Paired bootstrap over independent families (n=89); reports resample share, NOT a formal p-value."""
    rng = np.random.default_rng(seed)
    n = len(err_a)
    diffs = np.empty(B, dtype=np.float64)
    for b in range(B):
        idx = rng.integers(0, n, size=n)
        diffs[b] = np.median(err_a[idx]) - np.median(err_b[idx])
    obs = float(np.median(err_a) - np.median(err_b))
    se = float(np.std(diffs, ddof=1))
    return {
        "model_a": label_a,
        "model_b": label_b,
        "resampling_unit": f"{n} independent protocol families",
        "B": B,
        "seed": seed,
        "statistic": f"MedALE({label_a}) - MedALE({label_b}) (negative favors {label_a})",
        "obs_diff_med_ale": round(obs, 6),
        "boot_se": round(se, 6),
        "boot_share_a_lower": round(float(np.mean(diffs < 0)), 4),
        "note": "Non-parametric paired family-bootstrap resample share, not a formal hypothesis-test p-value.",
    }


def family_disjoint_fixed_calibration(
    peers: list[dict[str, Any]],
    outer_fold_map: dict[str, int],
    spec: dict[str, Any],
) -> dict[str, Any]:
    """Strictly outer-family-disjoint interval calibration via 4-fold inner cross-fitting."""
    hit50 = 0
    hit80 = 0
    fold_details = []
    outer_preds = np.zeros(len(peers), dtype=np.float64)
    outer_actuals = np.array([math.log(r["mcap_usd"]) for r in peers], dtype=np.float64)

    for f in range(5):
        train_outer = [r for r in peers if outer_fold_map[r["slug"]] != f]
        test_outer = [(i, r) for i, r in enumerate(peers) if outer_fold_map[r["slug"]] == f]

        # Inner 4-fold cross-fitting strictly inside train_outer (zero contact with test_outer)
        inner_map = deterministic_folds_salt(train_outer, k=4, salt="inner-cal-v3")
        inner_resids = np.zeros(len(train_outer), dtype=np.float64)
        for inner_f in range(4):
            tr_in = [r for r in train_outer if inner_map[r["slug"]] != inner_f]
            m_in = m2.fit_model(tr_in, spec)
            for j, r in enumerate(train_outer):
                if inner_map[r["slug"]] == inner_f:
                    inner_resids[j] = math.log(r["mcap_usd"]) - m2.predict_log(m_in, r)

        q10, q25, q75, q90 = [float(x) for x in np.quantile(inner_resids, [0.10, 0.25, 0.75, 0.90], method="linear")]
        m_outer = m2.fit_model(train_outer, spec)

        f_hit50 = 0
        f_hit80 = 0
        for i, r in test_outer:
            p_log = m2.predict_log(m_outer, r)
            outer_preds[i] = p_log
            e = math.log(r["mcap_usd"]) - p_log
            if q25 <= e <= q75:
                hit50 += 1
                f_hit50 += 1
            if q10 <= e <= q90:
                hit80 += 1
                f_hit80 += 1

        fold_details.append({
            "outer_fold": f,
            "n_train_outer": len(train_outer),
            "n_inner_train_approx": round(len(train_outer) * 0.75, 1),
            "n_test_outer": len(test_outer),
            "outer_coef": {k: round(v, 8) for k, v in m_outer["coef"].items()},
            "cal_quantiles_log": {
                "q10": round(q10, 6),
                "q25": round(q25, 6),
                "q75": round(q75, 6),
                "q90": round(q90, 6),
            },
            "inner_resids_sha12": hashlib.sha256(
                ",".join(f"{v:.10f}" for v in inner_resids).encode("utf-8")
            ).hexdigest()[:12],
            "fold_hit50": f_hit50,
            "fold_hit80": f_hit80,
        })

    return {
        "procedure": "Outer 5-fold family-disjoint split; inner 4-fold cross-fitting strictly inside train_outer (salt='inner-cal-v3')",
        "n_evaluated": len(peers),
        "sample_size_note": "Inner calibration models train on ~53-54 families vs ~71-72 for outer predictors and 89 for full fit; finite-sample empirical diagnostic, not a conformal guarantee.",
        "p25_p75_hits": hit50,
        "p25_p75_coverage": round(hit50 / len(peers), 4),
        "p10_p90_hits": hit80,
        "p10_p90_coverage": round(hit80 / len(peers), 4),
        "outer_metrics": m2.evaluate_errors(outer_preds, outer_actuals),
        "fold_details": fold_details,
    }


def family_disjoint_nested_selection(
    peers: list[dict[str, Any]],
    outer_fold_map: dict[str, int],
) -> dict[str, Any]:
    """Nested 5-fold outer CV with inner 4-fold 1-SE selection AND strictly disjoint inner calibration."""
    nested_preds = np.zeros(len(peers), dtype=np.float64)
    actuals = np.array([math.log(r["mcap_usd"]) for r in peers], dtype=np.float64)
    hit50 = 0
    hit80 = 0
    choices = []

    for outer_f in range(5):
        train_outer = [r for r in peers if outer_fold_map[r["slug"]] != outer_f]
        test_outer = [(i, r) for i, r in enumerate(peers) if outer_fold_map[r["slug"]] == outer_f]
        inner_map = deterministic_folds_salt(train_outer, k=4, salt="fold-v1")

        inner_errs: dict[str, np.ndarray] = {}
        inner_signed_res: dict[str, np.ndarray] = {}
        inner_meds: dict[str, float] = {}
        for spec in m2.CANDIDATE_SPECS:
            ip, ia = m2.run_cv(train_outer, inner_map, spec)
            signed = ia - ip
            ae = np.abs(signed)
            inner_errs[spec["id"]] = ae
            inner_signed_res[spec["id"]] = signed
            inner_meds[spec["id"]] = float(np.median(ae))

        inner_best = min(m2.CANDIDATE_SPECS, key=lambda s: (inner_meds[s["id"]], s["complexity"]))["id"]
        chosen_inner = inner_best
        for spec in sorted(m2.CANDIDATE_SPECS, key=lambda s: s["complexity"]):
            c = m2.paired_bootstrap_se(inner_errs[spec["id"]], inner_errs[inner_best], seed=20261114 + outer_f, B=500)
            if c["diff_med_ale"] <= c["boot_se"]:
                chosen_inner = spec["id"]
                break

        # Calibration quantiles strictly from chosen_inner's inner OOF residuals on train_outer
        cal_res = inner_signed_res[chosen_inner]
        q10, q25, q75, q90 = [float(x) for x in np.quantile(cal_res, [0.10, 0.25, 0.75, 0.90], method="linear")]
        chosen_spec = next(s for s in m2.CANDIDATE_SPECS if s["id"] == chosen_inner)
        m_outer = m2.fit_model(train_outer, chosen_spec)

        for i, r in test_outer:
            p_log = m2.predict_log(m_outer, r)
            nested_preds[i] = p_log
            e = math.log(r["mcap_usd"]) - p_log
            if q25 <= e <= q75:
                hit50 += 1
            if q10 <= e <= q90:
                hit80 += 1

        choices.append({
            "outer_fold": outer_f,
            "inner_best": inner_best,
            "chosen_1se": chosen_inner,
            "cal_quantiles_log": {"q10": round(q10, 5), "q25": round(q25, 5), "q75": round(q75, 5), "q90": round(q90, 5)},
        })

    return {
        "metrics": m2.evaluate_errors(nested_preds, actuals),
        "outer_choices": choices,
        "disjoint_p25_p75_hits": hit50,
        "disjoint_p25_p75_coverage": round(hit50 / len(peers), 4),
        "disjoint_p10_p90_hits": hit80,
        "disjoint_p10_p90_coverage": round(hit80 / len(peers), 4),
    }


def run_target_mutation_leakage_test(
    peers: list[dict[str, Any]],
    outer_fold_map: dict[str, int],
    m1_spec: dict[str, Any],
    base_fixed_cal: dict[str, Any],
    base_nested: dict[str, Any],
) -> dict[str, Any]:
    """Mutate outer test fold mcap_usd by 10x and prove zero change to training/calibration/selection."""
    fold_checks = []
    all_passed = True

    for f in range(5):
        mut_peers = []
        for r in peers:
            item = dict(r)
            if outer_fold_map[r["slug"]] == f:
                item["mcap_usd"] = r["mcap_usd"] * 10.0
            mut_peers.append(item)

        mut_fixed = family_disjoint_fixed_calibration(mut_peers, outer_fold_map, m1_spec)
        mut_nested = family_disjoint_nested_selection(mut_peers, outer_fold_map)

        b_fd = base_fixed_cal["fold_details"][f]
        m_fd = mut_fixed["fold_details"][f]
        coef_eq = b_fd["outer_coef"] == m_fd["outer_coef"]
        quant_eq = b_fd["cal_quantiles_log"] == m_fd["cal_quantiles_log"]
        resid_eq = b_fd["inner_resids_sha12"] == m_fd["inner_resids_sha12"]
        nested_choice_eq = (
            base_nested["outer_choices"][f]["chosen_1se"] == mut_nested["outer_choices"][f]["chosen_1se"]
            and base_nested["outer_choices"][f]["cal_quantiles_log"] == mut_nested["outer_choices"][f]["cal_quantiles_log"]
        )
        outer_err_changed = (
            mut_fixed["outer_metrics"]["med_ale"] != base_fixed_cal["outer_metrics"]["med_ale"]
            or m_fd["fold_hit50"] != b_fd["fold_hit50"]
        )
        ok = coef_eq and quant_eq and resid_eq and nested_choice_eq and outer_err_changed
        if not ok:
            all_passed = False
        fold_checks.append({
            "outer_fold": f,
            "coef_unchanged": coef_eq,
            "cal_quantiles_unchanged": quant_eq,
            "inner_resids_unchanged": resid_eq,
            "nested_selection_unchanged": nested_choice_eq,
            "outer_eval_changed": outer_err_changed,
            "pass": ok,
        })

    return {
        "mutation": "Multiply outer test fold mcap_usd by 10x per fold (f=0..4)",
        "all_folds_leak_free": all_passed,
        "folds": fold_checks,
    }


def main() -> None:
    cls = json.loads((DATA_DIR / "classification.json").read_text(encoding="utf-8"))
    peers = []
    for r in cls:
        if r["primary_state"] == "peer_priced":
            item = dict(r)
            item["age_days"] = m2.age_days(r["listed_at"])
            peers.append(item)
    peers.sort(key=lambda r: r["slug"])
    assert len(peers) == 89

    outer_fold_map = deterministic_folds_salt(peers, k=5, salt="fold-v1")
    # Confirm exact match with original data/folds.json
    orig_folds = json.loads((DATA_DIR / "folds.json").read_text(encoding="utf-8"))
    assert outer_fold_map == orig_folds["assignments"], "Outer fold assignments drifted from historical fold-v1!"
    # Fix inaccurate sha256 comment in folds.json protocol field while preserving exact assignments
    orig_folds["protocol"] = "5-fold family-disjoint deterministic hash split (fnv1a32('fold-v1:' + family_id))"
    (DATA_DIR / "folds.json").write_text(json.dumps(orig_folds, separators=(",", ":")) + "\n", encoding="utf-8")

    # Recompute exact outer OOF predictions for M0..M5 (preserving exact historical numbers)
    oof_preds: dict[str, np.ndarray] = {}
    oof_abs: dict[str, np.ndarray] = {}
    actuals = np.array([math.log(r["mcap_usd"]) for r in peers], dtype=np.float64)
    for spec in m2.CANDIDATE_SPECS:
        p, a = m2.run_cv(peers, outer_fold_map, spec)
        oof_preds[spec["id"]] = p
        oof_abs[spec["id"]] = np.abs(p - a)

    # Load existing historical model-validation.json to preserve historical ledger intact
    hist_mv = json.loads((DATA_DIR / "model-validation.json").read_text(encoding="utf-8"))

    # B1 & B3: Strictly family-disjoint interval calibration (fixed M1 + nested selection)
    m1_spec = next(s for s in m2.CANDIDATE_SPECS if s["id"] == "M1")
    disjoint_m1_cal = family_disjoint_fixed_calibration(peers, outer_fold_map, m1_spec)
    nested_v3 = family_disjoint_nested_selection(peers, outer_fold_map)

    # B3: Target-mutation leakage test across all 5 outer folds
    leakage_test = run_target_mutation_leakage_test(peers, outer_fold_map, m1_spec, disjoint_m1_cal, nested_v3)
    assert leakage_test["all_folds_leak_free"], "LEAKAGE TEST FAILED!"

    # B4: Direct paired family-bootstrap M1 vs M0 (and clarify vs_best comparator = M5)
    m1_vs_m0_boot = paired_family_bootstrap(oof_abs["M1"], oof_abs["M0"], "M1", "M0", seed=20261114, B=1000)

    # Descriptive pooled OOF quantiles (kept separate and explicitly labeled descriptive)
    m1_oof_resids = actuals - oof_preds["M1"]
    q10, q25, q75, q90 = [float(x) for x in np.quantile(m1_oof_resids, [0.10, 0.25, 0.75, 0.90], method="linear")]

    # Recent cohort (explicitly labeled exposed robustness + selection-involved)
    dev_older = [r for r in peers if not (r["listed_at"] is not None and r["listed_at"] >= m2.RECENT_CUTOFF)]
    stress_recent = [r for r in peers if (r["listed_at"] is not None and r["listed_at"] >= m2.RECENT_CUTOFF)]
    older_loo_res = []
    for i in range(len(dev_older)):
        m = m2.fit_model(dev_older[:i] + dev_older[i + 1 :], m1_spec)
        older_loo_res.append(math.log(dev_older[i]["mcap_usd"]) - m2.predict_log(m, dev_older[i]))
    oq10, oq25, oq75, oq90 = [float(x) for x in np.quantile(older_loo_res, [0.10, 0.25, 0.75, 0.90], method="linear")]
    m_older = m2.fit_model(dev_older, m1_spec)
    recent_res = [math.log(r["mcap_usd"]) - m2.predict_log(m_older, r) for r in stress_recent]
    recent_cov50 = sum(1 for e in recent_res if oq25 <= e <= oq75) / len(recent_res)
    recent_cov80 = sum(1 for e in recent_res if oq10 <= e <= oq90) / len(recent_res)

    # Update model-validation.json preserving historical fields + adding clean separated v3 blocks
    hist_mv["validation_spec_v3"] = "VALIDATION-CONTINUATION-SPEC.md"
    hist_mv["exposed_data_disclosure"] = (
        "All 89 independent DeFi peers come from the exposed 2026-11-14 development snapshot. "
        "The n=19 recent-listing cohort (listed_at >= 2025-06-01) was evaluated across all 8 candidates and used in the fallback check; "
        "it is exposed robustness/selection-involved evidence, never an untouched single-use holdout."
    )
    hist_mv["separated_estimands"] = {
        "fixed_M1_cv5_oof": next(t["cv5_oof"] for t in hist_mv["candidate_ladder"] if t["spec_id"] == "M1"),
        "fixed_M1_loo_oof": next(t["loo_oof"] for t in hist_mv["candidate_ladder"] if t["spec_id"] == "M1"),
        "nested_1se_selection_cv5": nested_v3["metrics"],
        "exposed_recent_cohort_M1": next(t["recent_stress"] for t in hist_mv["candidate_ladder"] if t["spec_id"] == "M1"),
        "estimand_note": (
            "Fixed M1 CV5 (x3.93) evaluates the fixed M1 specification; nested 1-SE CV5 (x4.38) evaluates "
            "the full 8-model selection procedure inside each outer fold. Do not conflate them."
        ),
    }
    hist_mv["direct_bootstrap_m1_vs_m0"] = m1_vs_m0_boot
    hist_mv["vs_best_boot_comparator_note"] = (
        f"In candidate_ladder, vs_best_boot compares each candidate against best_cv5_id ({hist_mv['best_cv5_id']}), NOT M1. "
        "Use direct_bootstrap_m1_vs_m0 for M1 vs M0."
    )
    hist_mv["family_disjoint_interval_calibration_M1"] = disjoint_m1_cal
    hist_mv["family_disjoint_nested_selection_calibration"] = {
        "disjoint_p25_p75_hits": nested_v3["disjoint_p25_p75_hits"],
        "disjoint_p25_p75_coverage": nested_v3["disjoint_p25_p75_coverage"],
        "disjoint_p10_p90_hits": nested_v3["disjoint_p10_p90_hits"],
        "disjoint_p10_p90_coverage": nested_v3["disjoint_p10_p90_coverage"],
        "outer_choices": nested_v3["outer_choices"],
    }
    hist_mv["target_mutation_leakage_check"] = leakage_test
    hist_mv["residual_spread_calibration"] = {
        "n_oof_residuals": len(peers),
        "log_q10": round(q10, 5),
        "log_q25": round(q25, 5),
        "log_q75": round(q75, 5),
        "log_q90": round(q90, 5),
        "mult_p10": round(math.exp(q10), 4),
        "mult_p25": round(math.exp(q25), 4),
        "mult_p75": round(math.exp(q75), 4),
        "mult_p90": round(math.exp(q90), 4),
        "disjoint_m1_p25_p75_coverage": disjoint_m1_cal["p25_p75_coverage"],
        "disjoint_m1_p10_p90_coverage": disjoint_m1_cal["p10_p90_coverage"],
        "disjoint_nested_p25_p75_coverage": nested_v3["disjoint_p25_p75_coverage"],
        "disjoint_nested_p10_p90_coverage": nested_v3["disjoint_p10_p90_coverage"],
        "exposed_recent_cohort_p25_p75_coverage": round(recent_cov50, 4),
        "exposed_recent_cohort_p10_p90_coverage": round(recent_cov80, 4),
        "note": (
            "Multipliers are descriptive pooled 5-fold OOF residual quantiles (n=89). "
            "Coverage is evaluated separately via strictly outer-family-disjoint inner 4-fold cross-fitting; "
            "neither is a parametric CI or conformal guarantee."
        ),
    }

    (DATA_DIR / "model-validation.json").write_text(json.dumps(hist_mv, separators=(",", ":")) + "\n", encoding="utf-8")

    # Synchronize data/locked-model.json
    locked = json.loads((DATA_DIR / "locked-model.json").read_text(encoding="utf-8"))
    locked["model_version"] = "cond-val-v3"
    locked["continuation_spec_sha256"] = hashlib.sha256(
        (REPO_ROOT / "VALIDATION-CONTINUATION-SPEC.md").read_bytes()
    ).hexdigest()
    locked["spread"] = hist_mv["residual_spread_calibration"]
    locked["separated_estimands"] = hist_mv["separated_estimands"]
    locked["direct_bootstrap_m1_vs_m0"] = m1_vs_m0_boot
    locked["target_mutation_leakage_all_pass"] = leakage_test["all_folds_leak_free"]
    (DATA_DIR / "locked-model.json").write_text(json.dumps(locked, separators=(",", ":")) + "\n", encoding="utf-8")

    # Write readable audit report
    audit_out = {
        "spec": "VALIDATION-CONTINUATION-SPEC.md",
        "separated_estimands": hist_mv["separated_estimands"],
        "direct_bootstrap_m1_vs_m0": m1_vs_m0_boot,
        "family_disjoint_interval_calibration_M1": disjoint_m1_cal,
        "family_disjoint_nested_selection_calibration": hist_mv["family_disjoint_nested_selection_calibration"],
        "target_mutation_leakage_check": leakage_test,
    }
    AUDIT_DIR.mkdir(parents=True, exist_ok=True)
    (AUDIT_DIR / "validation-v3-audit.json").write_text(json.dumps(audit_out, indent=2) + "\n", encoding="utf-8")

    print("=== CONTINUATION VALIDATION (v3) SUMMARY ===")
    print(f"Fixed M1 CV5:  MedALE={hist_mv['separated_estimands']['fixed_M1_cv5_oof']['med_ale']} (x{hist_mv['separated_estimands']['fixed_M1_cv5_oof']['typical_miss_x']})")
    print(f"Fixed M1 LOO:  MedALE={hist_mv['separated_estimands']['fixed_M1_loo_oof']['med_ale']} (x{hist_mv['separated_estimands']['fixed_M1_loo_oof']['typical_miss_x']})")
    print(f"Nested 1-SE:   MedALE={nested_v3['metrics']['med_ale']} (x{nested_v3['metrics']['typical_miss_x']})")
    print(f"Recent (exp.): MedALE={hist_mv['separated_estimands']['exposed_recent_cohort_M1']['med_ale']} (x{hist_mv['separated_estimands']['exposed_recent_cohort_M1']['typical_miss_x']})")
    print(f"Direct Boot M1 vs M0: diff={m1_vs_m0_boot['obs_diff_med_ale']}, SE={m1_vs_m0_boot['boot_se']}, share(M1<M0)={m1_vs_m0_boot['boot_share_a_lower']}")
    print(f"Disjoint M1 Calibration:     P25-75={disjoint_m1_cal['p25_p75_hits']}/89 ({disjoint_m1_cal['p25_p75_coverage']*100:.1f}%), P10-90={disjoint_m1_cal['p10_p90_hits']}/89 ({disjoint_m1_cal['p10_p90_coverage']*100:.1f}%)")
    print(f"Disjoint Nested Calibration: P25-75={nested_v3['disjoint_p25_p75_hits']}/89 ({nested_v3['disjoint_p25_p75_coverage']*100:.1f}%), P10-90={nested_v3['disjoint_p10_p90_hits']}/89 ({nested_v3['disjoint_p10_p90_coverage']*100:.1f}%)")
    print(f"Target-Mutation Leakage Check (all 5 folds): PASS={leakage_test['all_folds_leak_free']}")


if __name__ == "__main__":
    main()
