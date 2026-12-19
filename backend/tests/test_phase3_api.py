"""Phase 3 FastAPI REST API tests covering all 4 portals, RBAC, privacy & workflows."""

from __future__ import annotations

import pytest
from fastapi.testclient import TestClient
from sqlalchemy.orm import Session, sessionmaker

from app.database import create_db_engine, get_db, init_db
from app.main import create_app
from app.ml.pipeline import train_all_models
from app.models import CitizenProfile, Product, Shop, Transaction
from app.seed import DEMO_PASSWORD_PLAIN, seed_database


@pytest.fixture()
def api_client(tmp_path) -> tuple[TestClient, Session]:
    """Build an isolated file-backed SQLite API test client (multi-thread safe)."""
    db_file = tmp_path / "api_test.db"
    engine = create_db_engine(f"sqlite:///{db_file.as_posix()}")
    init_db(engine)
    TestingSession = sessionmaker(
        bind=engine, autoflush=False, autocommit=False, expire_on_commit=False
    )
    session = TestingSession()
    seed_database(session, days_of_history=45)
    train_all_models(
        session,
        horizon_days=7,
        anomaly_model_path=tmp_path / "iso.joblib",
        forecast_model_path=tmp_path / "rf.joblib",
    )

    app = create_app()

    def _override_db():
        with TestingSession() as db:
            yield db

    app.dependency_overrides[get_db] = _override_db
    # Note: Do NOT trigger production lifespan seed/train against default civitrack.db.
    client = TestClient(app)
    try:
        yield client, session
    finally:
        session.close()
        engine.dispose()


def _login(client: TestClient, email: str, password: str = DEMO_PASSWORD_PLAIN) -> dict[str, str]:
    resp = client.post("/api/auth/login", json={"email": email, "password": password})
    assert resp.status_code == 200, resp.text
    token = resp.json()["access_token"]
    return {"Authorization": f"Bearer {token}"}


def test_health_and_auth_endpoints(api_client) -> None:
    client, _ = api_client
    health = client.get("/api/health")
    assert health.status_code == 200
    assert health.json()["is_simulated"] is True

    demo = client.get("/api/auth/demo-accounts")
    assert demo.status_code == 200
    assert len(demo.json()["accounts"]) == 4

    bad = client.post(
        "/api/auth/login",
        json={"email": "citizen.demo@civitrack.local", "password": "wrong"},
    )
    assert bad.status_code == 401

    headers = _login(client, "citizen.demo@civitrack.local")
    me = client.get("/api/auth/me", headers=headers)
    assert me.status_code == 200
    assert me.json()["user"]["role"] == "citizen"


def test_citizen_portal_workflows_and_privacy(api_client) -> None:
    client, _ = api_client
    citizen_h = _login(client, "citizen.demo@civitrack.local")
    shop_h = _login(client, "shopkeeper.demo@civitrack.local")

    # Shopkeeper cannot access citizen dashboard.
    assert client.get("/api/citizen/dashboard", headers=shop_h).status_code == 403

    dash = client.get("/api/citizen/dashboard", headers=citizen_h)
    assert dash.status_code == 200
    assert dash.json()["wellness_insights"]["is_diagnostic"] is False

    txns = client.get("/api/citizen/transactions", headers=citizen_h)
    assert txns.status_code == 200
    assert txns.json()["window_days"] == 30
    assert len(txns.json()["transactions"]) >= 1

    # Cannot set voluntary cap above common demo policy (default 4.0 daily).
    bad_cap = client.put(
        "/api/citizen/limits",
        headers=citizen_h,
        json={"voluntary_daily_limit_units": 9.0},
    )
    assert bad_cap.status_code == 400

    # Valid lower voluntary cap succeeds.
    ok_cap = client.put(
        "/api/citizen/limits",
        headers=citizen_h,
        json={
            "voluntary_daily_limit_units": 2.5,
            "voluntary_weekly_limit_units": 10.0,
            "voluntary_monthly_limit_units": 30.0,
        },
    )
    assert ok_cap.status_code == 200
    assert ok_cap.json()["effective_limits"]["daily_limit_units"] == 2.5

    # Dispute a transaction belonging to this citizen.
    txn_id = txns.json()["transactions"][0]["id"]
    dispute = client.post(
        "/api/citizen/disputes",
        headers=citizen_h,
        json={"transaction_id": txn_id, "reason": "Checking this entry in demo portal."},
    )
    assert dispute.status_code == 201
    assert dispute.json()["status"] == "open"

    # Opt-in anonymous support referral.
    support = client.get("/api/citizen/support", headers=citizen_h)
    assert support.status_code == 200
    if support.json()["recommendations"]:
        res_id = support.json()["recommendations"][0]["resource_id"]
        ref = client.post("/api/citizen/support/referral", headers=citizen_h, json={"resource_id": res_id})
        assert ref.status_code == 201
        assert ref.json()["anonymised"] is True


def test_shopkeeper_verify_checkout_and_inventory(api_client) -> None:
    client, db = api_client
    shop_h = _login(client, "shopkeeper.demo@civitrack.local")
    citizen_h = _login(client, "citizen.demo@civitrack.local")

    # Citizen cannot verify another citizen or access shopkeeper endpoints.
    assert client.get("/api/shopkeeper/inventory", headers=citizen_h).status_code == 403

    target_citizen = db.query(CitizenProfile).filter(CitizenProfile.civitrack_id == "CVT-BLR-1010").first()
    lager = db.query(Product).filter(Product.sku == "PRD-BR-01").first()
    assert target_citizen is not None and lager is not None

    # Verification returns eligibility & allowance WITHOUT leaking full purchase history.
    ver = client.post(
        "/api/shopkeeper/verify",
        headers=shop_h,
        json={"civitrack_id": target_citizen.civitrack_id, "requested_units": 1.0},
    )
    assert ver.status_code == 200
    ver_body = ver.json()
    assert ver_body["verified"] is True
    assert "transactions" not in ver_body
    assert "purchase_history" not in ver_body

    # Checkout succeeds and deducts stock.
    inv_before = client.get("/api/shopkeeper/inventory", headers=shop_h).json()["items"]
    lager_inv = next(item for item in inv_before if item["product_id"] == lager.id)

    sale = client.post(
        "/api/shopkeeper/transactions",
        headers=shop_h,
        json={
            "civitrack_id": target_citizen.civitrack_id,
            "items": [{"product_id": lager.id, "quantity": 1}],
        },
    )
    assert sale.status_code == 201
    assert sale.json()["total_units"] == 1.0

    # Inventory PATCH works.
    upd = client.patch(
        f"/api/shopkeeper/inventory/{lager_inv['inventory_id']}",
        headers=shop_h,
        json={"quantity": lager_inv["quantity"] + 5},
    )
    assert upd.status_code == 200

    # Analytics endpoint works.
    analytics = client.get("/api/shopkeeper/analytics", headers=shop_h)
    assert analytics.status_code == 200
    assert analytics.json()["is_simulated"] is True


def test_admin_portal_management_and_policy_audit(api_client) -> None:
    client, db = api_client
    admin_h = _login(client, "admin.demo@civitrack.local")
    citizen_h = _login(client, "citizen.demo@civitrack.local")

    # Non-admin denied.
    assert client.get("/api/admin/overview", headers=citizen_h).status_code == 403

    assert client.get("/api/admin/overview", headers=admin_h).status_code == 200
    assert client.get("/api/admin/analytics/regions", headers=admin_h).status_code == 200
    assert client.get("/api/admin/transactions", headers=admin_h).status_code == 200
    assert client.get("/api/admin/forecasts", headers=admin_h).status_code == 200

    # Review an existing pending alert.
    alerts = client.get("/api/admin/alerts", headers=admin_h).json()["alerts"]
    assert len(alerts) >= 1
    rev = client.patch(
        f"/api/admin/alerts/{alerts[0]['id']}/review",
        headers=admin_h,
        json={"review_status": "cleared", "review_note": "Reviewed in demo test."},
    )
    assert rev.status_code == 200
    assert rev.json()["review_status"] == "cleared"

    # Update common demo policy settings.
    pol = client.put(
        "/api/admin/policy",
        headers=admin_h,
        json={
            "daily_limit_units": 4.5,
            "weekly_limit_units": 15.0,
            "monthly_limit_units": 48.0,
            "change_reason": "Phase 3 API test update",
        },
    )
    assert pol.status_code == 200
    assert pol.json()["version"] == 2

    # Update shop status.
    shop = db.query(Shop).first()
    assert shop is not None
    sh_upd = client.patch(
        f"/api/admin/shops/{shop.id}",
        headers=admin_h,
        json={"status": "active", "compliance_score": 96.5},
    )
    assert sh_upd.status_code == 200

    # Audit logs recorded actions without secrets.
    logs = client.get("/api/admin/audit-logs", headers=admin_h)
    assert logs.status_code == 200
    actions = {entry["action"] for entry in logs.json()["logs"]}
    assert "policy.updated" in actions
    assert "alert.reviewed" in actions


def test_healthcare_portal_aggregate_only_privacy(api_client) -> None:
    client, _ = api_client
    health_h = _login(client, "healthcare.demo@civitrack.local")
    citizen_h = _login(client, "citizen.demo@civitrack.local")

    # Healthcare MUST NOT reach citizen histories, shopkeeper logs, or admin endpoints.
    assert client.get("/api/admin/transactions", headers=health_h).status_code == 403
    assert client.get("/api/admin/alerts", headers=health_h).status_code == 403
    assert client.get("/api/citizen/transactions", headers=health_h).status_code == 403
    assert client.get("/api/shopkeeper/transactions", headers=health_h).status_code == 403

    # Citizen cannot reach healthcare endpoints.
    assert client.get("/api/healthcare/areas", headers=citizen_h).status_code == 403

    areas = client.get("/api/healthcare/areas", headers=health_h)
    assert areas.status_code == 200
    body = areas.json()
    assert body["min_cohort_size"] == 5
    for row in body["areas"]:
        assert "civitrack_id" not in row
        assert "masked_id_ref" not in row
        assert "email" not in row
        assert row["cohort_size"] >= 5
        assert row["district"] != "Mysuru"  # Suppressed small cohort

    assert client.get("/api/healthcare/trends", headers=health_h).status_code == 200
    assert client.get("/api/healthcare/demand-planning", headers=health_h).status_code == 200
    assert client.get("/api/healthcare/resources", headers=health_h).status_code == 200
    refs = client.get("/api/healthcare/referrals", headers=health_h)
    assert refs.status_code == 200
    for row in refs.json()["referrals_summary"]:
        assert row["anonymised"] is True
        assert "civitrack_id" not in row
