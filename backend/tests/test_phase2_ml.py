"""Phase 2 AI/ML & Analytics automated test suite.

Verifies:
1. Haversine distance & rule-based proxy geo-jump / velocity detection
2. Trained IsolationForest anomaly model save/load, scoring, and plain-English factors
3. Behavioural trend analysis & non-diagnostic early-warning indicator
4. Opt-in / opt-out voluntary support recommender
5. RandomForestRegressor demand forecasting, holdout MAE/RMSE, and idempotent upserts
6. End-to-end non-blocking pipeline integration with Phase 1 `record_transaction`
"""

from __future__ import annotations

from datetime import datetime, timedelta, timezone
from pathlib import Path

from sqlalchemy.orm import Session

from app.ml.anomaly import score_transaction_anomaly, train_anomaly_model
from app.ml.behavior import analyze_citizen_behavior
from app.ml.forecasting import MODEL_NAME, train_and_generate_forecasts
from app.ml.pipeline import (
    evaluate_purchase_risk,
    get_citizen_wellness_insights,
    train_all_models,
)
from app.ml.proxy_rules import evaluate_proxy_rules, haversine_km
from app.ml.support_recommender import recommend_support_resources
from app.models import (
    AlertType,
    CitizenProfile,
    DemandForecast,
    Product,
    ReviewStatus,
    RiskAlert,
    Shop,
    Transaction,
    TransactionStatus,
    User,
)
from app.services.policy import TransactionLineInput, record_transaction


def _get_user(db: Session, email: str) -> User:
    user = db.query(User).filter(User.email == email).first()
    assert user is not None
    return user


# ---------------------------------------------------------------------------
# 1. Proxy rules & Haversine geo-distance
# ---------------------------------------------------------------------------


def test_haversine_indiranagar_to_whitefield() -> None:
    dist = haversine_km(12.9784, 77.6408, 12.9698, 77.7500)
    assert 11.0 <= dist <= 13.0
    assert haversine_km(12.9784, 77.6408, 12.9784, 77.6408) == 0.0


def test_proxy_rule_catches_seeded_geo_jump_and_velocity(seeded_db: Session) -> None:
    primary_user = _get_user(seeded_db, "citizen.demo@civitrack.local")
    primary = primary_user.citizen_profile
    assert primary is not None

    # Find the seeded flagged proxy transaction (Indiranagar -> Whitefield in 22 min).
    proxy_txn = (
        seeded_db.query(Transaction)
        .filter(
            Transaction.citizen_profile_id == primary.id,
            Transaction.status == TransactionStatus.FLAGGED,
        )
        .first()
    )
    assert proxy_txn is not None
    whitefield_shop = seeded_db.query(Shop).filter(Shop.id == proxy_txn.shop_id).first()
    assert whitefield_shop is not None

    flag = evaluate_proxy_rules(
        seeded_db,
        citizen_profile_id=primary.id,
        shop=whitefield_shop,
        occurred_at=proxy_txn.occurred_at,
        exclude_transaction_id=proxy_txn.id,
    )
    assert flag is not None
    assert flag.alert_type == AlertType.PROXY_SUSPECTED
    assert flag.model_type == "rule_based"
    assert any("km" in f for f in flag.contributing_factors)

    # Normal transaction far later in time at same shop should NOT trigger proxy rule.
    clean_time = datetime.now(timezone.utc) + timedelta(days=5)
    assert (
        evaluate_proxy_rules(
            seeded_db,
            citizen_profile_id=primary.id,
            shop=whitefield_shop,
            occurred_at=clean_time,
        )
        is None
    )

    # Velocity rule: 2 prior purchases within 90 min -> 3rd candidate triggers velocity rule.
    sk = _get_user(seeded_db, "shopkeeper.demo@civitrack.local")
    shop0 = seeded_db.query(Shop).filter(Shop.owner_user_id == sk.id).first()
    lager = seeded_db.query(Product).filter(Product.sku == "PRD-BR-01").first()
    buyer = _get_user(seeded_db, "citizen08.demo@civitrack.local").citizen_profile
    assert shop0 is not None and lager is not None and buyer is not None

    t0 = datetime.now(timezone.utc) + timedelta(days=10)
    record_transaction(
        seeded_db, actor_user=sk, shop=shop0, citizen=buyer,
        items=[TransactionLineInput(product_id=lager.id, quantity=1)], occurred_at=t0
    )
    record_transaction(
        seeded_db, actor_user=sk, shop=shop0, citizen=buyer,
        items=[TransactionLineInput(product_id=lager.id, quantity=1)], occurred_at=t0 + timedelta(minutes=25)
    )
    vel_flag = evaluate_proxy_rules(
        seeded_db,
        citizen_profile_id=buyer.id,
        shop=shop0,
        occurred_at=t0 + timedelta(minutes=50),
    )
    assert vel_flag is not None
    assert "3 purchases" in vel_flag.explanation_summary


# ---------------------------------------------------------------------------
# 2. Trained IsolationForest anomaly detection
# ---------------------------------------------------------------------------


def test_isolation_forest_trains_scores_and_explains(seeded_db: Session, tmp_path: Path) -> None:
    model_file = tmp_path / "iso_test.joblib"
    meta = train_anomaly_model(seeded_db, model_path=model_file)
    assert meta["model_type"] == "ml_isolation_forest"
    assert meta["is_simulated"] is True
    assert model_file.exists()

    # Compare a typical 1-unit evening purchase vs. the seeded 4-unit late-night anomaly.
    normal_user = _get_user(seeded_db, "citizen06.demo@civitrack.local")
    normal_profile = normal_user.citizen_profile
    assert normal_profile is not None

    normal_res = score_transaction_anomaly(
        seeded_db,
        citizen_profile_id=normal_profile.id,
        total_units=1.0,
        total_volume_ml=330,
        total_amount_inr=145.0,
        occurred_at=datetime.now(timezone.utc).replace(hour=19, minute=30),
        model_path=model_file,
    )
    assert normal_res["available"] is True
    assert 0.0 <= normal_res["score"] <= 1.0

    extreme_res = score_transaction_anomaly(
        seeded_db,
        citizen_profile_id=normal_profile.id,
        total_units=4.0,
        total_volume_ml=1800,
        total_amount_inr=1200.0,
        occurred_at=datetime.now(timezone.utc).replace(hour=23, minute=45),
        model_path=model_file,
    )
    assert extreme_res["available"] is True
    assert 0.0 <= extreme_res["score"] <= 1.0
    assert extreme_res["score"] > normal_res["score"]
    if extreme_res["flag"] is not None:
        assert extreme_res["flag"].model_type == "ml_isolation_forest"
        assert len(extreme_res["flag"].contributing_factors) >= 2


# ---------------------------------------------------------------------------
# 3. Behavioural pattern analysis & early-warning indicator
# ---------------------------------------------------------------------------


def test_behavior_catches_seeded_upward_trend_non_diagnostic(seeded_db: Session) -> None:
    # Seed Scenario C adds 8 recent purchases for citizen index 4 (citizen05.demo).
    trend_user = _get_user(seeded_db, "citizen05.demo@civitrack.local")
    profile = trend_user.citizen_profile
    assert profile is not None

    result = analyze_citizen_behavior(seeded_db, citizen_profile_id=profile.id)
    assert result["is_diagnostic"] is False
    assert result["is_simulated"] is True
    assert result["recent_14d_count"] >= 8
    assert "upward_trend" in result["pattern_tags"]

    ew = result["early_warning_flag"]
    assert ew is not None
    assert ew.alert_type == AlertType.EARLY_WARNING
    assert ew.model_type == "statistical_baseline"
    # Ensure non-judgmental, non-diagnostic wording.
    lower_text = ew.explanation_summary.lower()
    assert "diagnosed" not in lower_text
    assert "alcoholic" not in lower_text
    assert "penalty" not in lower_text


# ---------------------------------------------------------------------------
# 4. Support recommender (opt-in / opt-out)
# ---------------------------------------------------------------------------


def test_support_recommender_respects_opt_out(seeded_db: Session) -> None:
    profile = seeded_db.query(CitizenProfile).first()
    assert profile is not None

    profile.support_prompts_enabled = True
    seeded_db.commit()
    recs = recommend_support_resources(
        seeded_db, citizen=profile, pattern_tags=["upward_trend", "frequent_recent_visits"]
    )
    assert len(recs) >= 1
    assert all(r["is_voluntary"] is True and r["why_shown"] for r in recs)

    profile.support_prompts_enabled = False
    seeded_db.commit()
    assert (
        recommend_support_resources(seeded_db, citizen=profile, pattern_tags=["upward_trend"])
        == []
    )


# ---------------------------------------------------------------------------
# 5. Demand forecasting (RandomForestRegressor + idempotent upsert)
# ---------------------------------------------------------------------------


def test_demand_forecasting_backtest_and_idempotency(seeded_db: Session, tmp_path: Path) -> None:
    model_file = tmp_path / "rf_forecast_test.joblib"
    res1 = train_and_generate_forecasts(seeded_db, horizon_days=14, model_path=model_file)
    assert model_file.exists()
    assert res1["model_name"] == MODEL_NAME
    assert res1["is_simulated"] is True
    assert res1["mae_simulated"] >= 0.0
    assert res1["rmse_simulated"] >= 0.0
    assert res1["forecasts_written"] > 0

    first_count = seeded_db.query(DemandForecast).count()
    rows = seeded_db.query(DemandForecast).all()
    assert all(r.is_simulated is True for r in rows)
    assert all(r.lower_bound_units <= r.predicted_units <= r.upper_bound_units for r in rows)

    # Re-running updates in place (idempotent — no duplicate rows).
    train_and_generate_forecasts(seeded_db, horizon_days=14, model_path=model_file)
    assert seeded_db.query(DemandForecast).count() == first_count


# ---------------------------------------------------------------------------
# 6. End-to-end non-blocking pipeline integration
# ---------------------------------------------------------------------------


def test_pipeline_evaluates_and_records_flagged_sale_non_blocking(
    seeded_db: Session, tmp_path: Path
) -> None:
    iso_path = tmp_path / "iso_pipe.joblib"
    rf_path = tmp_path / "rf_pipe.joblib"
    train_all_models(
        seeded_db, horizon_days=7, anomaly_model_path=iso_path, forecast_model_path=rf_path
    )

    sk = _get_user(seeded_db, "shopkeeper.demo@civitrack.local")
    shop_blr_01 = seeded_db.query(Shop).filter(Shop.owner_user_id == sk.id).first()
    shop_other = seeded_db.query(Shop).filter(Shop.shop_code == "SHP-BLR-03").first()
    lager = seeded_db.query(Product).filter(Product.sku == "PRD-BR-01").first()
    buyer = _get_user(seeded_db, "citizen09.demo@civitrack.local").citizen_profile
    assert shop_blr_01 and shop_other and lager and buyer

    t0 = datetime.now(timezone.utc) + timedelta(days=15)
    # Seed a prior purchase at Whitefield 15 minutes earlier to trigger proxy rule at Indiranagar.
    seeded_db.add(
        Transaction(
            reference_code="TXN-TEST-PIPE-001",
            citizen_profile_id=buyer.id,
            shop_id=shop_other.id,
            total_volume_ml=330,
            total_units=1.0,
            total_amount_inr=145.0,
            status=TransactionStatus.COMPLETED,
            verification_ref="SIM-VER-PIPE",
            latitude=shop_other.latitude,
            longitude=shop_other.longitude,
            district=shop_other.district,
            zone=shop_other.zone,
            occurred_at=t0 - timedelta(minutes=15),
            is_simulated=True,
        )
    )
    seeded_db.commit()

    assessment = evaluate_purchase_risk(
        seeded_db,
        citizen_profile_id=buyer.id,
        shop=shop_blr_01,
        total_units=1.0,
        total_volume_ml=330,
        total_amount_inr=145.0,
        occurred_at=t0,
        anomaly_model_path=iso_path,
    )
    assert assessment["non_blocking"] is True
    assert assessment["primary_flag"] is not None

    # Passing the advisory flag into record_transaction MUST still complete & queue review.
    txn = record_transaction(
        seeded_db,
        actor_user=sk,
        shop=shop_blr_01,
        citizen=buyer,
        items=[TransactionLineInput(product_id=lager.id, quantity=1)],
        occurred_at=t0,
        risk_flag=assessment["primary_flag"],
    )
    assert txn.status == TransactionStatus.FLAGGED
    alert = seeded_db.query(RiskAlert).filter(RiskAlert.transaction_id == txn.id).first()
    assert alert is not None
    assert alert.review_status == ReviewStatus.PENDING_REVIEW

    insights = get_citizen_wellness_insights(seeded_db, citizen=buyer, reference_time=t0)
    assert insights["is_diagnostic"] is False
    assert insights["is_simulated"] is True
