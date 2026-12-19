"""Comprehensive Phase 1 foundation tests for CiviTrack backend.

Covers:
1. Authentication (bcrypt hashing, JWT creation/validation/rejection)
2. Backend role-based access control across all 4 roles (HTTP 401/403/200)
3. Privacy & ethics schema invariants (no Aadhaar/biometrics/income/BPL/welfare)
4. Common configurable demo policy limits & citizen voluntary lower limits
5. Transaction processing, stock deduction, limit enforcement, non-blocking risk flags
6. Audit logging & automatic redaction of secrets / 12-digit numeric identifiers
7. Seed idempotency, demo credentials, and healthcare cohort suppression
"""

from __future__ import annotations

from datetime import datetime, timedelta, timezone

import pytest
from fastapi import Depends, FastAPI
from fastapi.testclient import TestClient
from sqlalchemy.orm import Session

from app.database import get_db
from app.models import (
    AlertSeverity,
    AlertType,
    AuditLog,
    CitizenProfile,
    PolicySetting,
    Product,
    ReviewStatus,
    RiskAlert,
    Shop,
    ShopInventory,
    SupportReferral,
    Transaction,
    TransactionStatus,
    User,
    UserRole,
)
from app.security import (
    authenticate_user,
    can_view_individual_citizen_history,
    create_access_token,
    decode_access_token,
    get_current_user,
    hash_password,
    require_roles,
    validate_masked_id_ref,
    verify_password,
)
from app.seed import DEMO_PASSWORD_PLAIN, seed_database
from app.services.audit import REDACTED, log_audit_event, sanitize_details
from app.services.policy import (
    AdvisoryRiskFlag,
    InsufficientStockError,
    PolicyLimitExceededError,
    TransactionLineInput,
    calculate_usage,
    get_active_policy,
    get_healthcare_area_aggregates,
    record_transaction,
    update_policy_settings,
    update_voluntary_limits,
)


def _get_user(db: Session, email: str) -> User:
    user = db.query(User).filter(User.email == email).first()
    assert user is not None, f"Expected seeded user {email}"
    return user


# ---------------------------------------------------------------------------
# 1. Authentication tests
# ---------------------------------------------------------------------------


def test_password_hashing_and_verification() -> None:
    hashed = hash_password("StrongPass!99")
    assert hashed != "StrongPass!99"
    assert hashed.startswith("$2")
    assert verify_password("StrongPass!99", hashed) is True
    assert verify_password("WrongPass!99", hashed) is False
    assert verify_password("", hashed) is False


def test_jwt_lifecycle_and_tamper_rejection() -> None:
    token = create_access_token(user_id=7, role=UserRole.CITIZEN)
    payload = decode_access_token(token)
    assert payload["sub"] == "7"
    assert payload["role"] == "citizen"

    # Expired token must fail.
    expired = create_access_token(
        user_id=7, role=UserRole.CITIZEN, expires_delta=timedelta(seconds=-5)
    )
    with pytest.raises(ValueError):
        decode_access_token(expired)

    # Tampered token must fail.
    tampered = token[:-4] + ("AAAA" if not token.endswith("AAAA") else "BBBB")
    with pytest.raises(ValueError):
        decode_access_token(tampered)


def test_seeded_demo_accounts_authenticate(seeded_db: Session) -> None:
    expected = {
        "citizen.demo@civitrack.local": UserRole.CITIZEN,
        "shopkeeper.demo@civitrack.local": UserRole.SHOPKEEPER,
        "admin.demo@civitrack.local": UserRole.GOVERNMENT_ADMIN,
        "healthcare.demo@civitrack.local": UserRole.HEALTHCARE,
    }
    for email, role in expected.items():
        user = authenticate_user(seeded_db, email, DEMO_PASSWORD_PLAIN)
        assert user is not None
        assert user.role == role
        assert authenticate_user(seeded_db, email, "WrongPassword") is None


# ---------------------------------------------------------------------------
# 2. Backend RBAC & HTTP route enforcement
# ---------------------------------------------------------------------------


def _build_rbac_test_app(db_session: Session) -> TestClient:
    app = FastAPI()

    def _override_db():
        yield db_session

    app.dependency_overrides[get_db] = _override_db

    @app.get("/admin-only")
    def admin_only(user: User = Depends(require_roles(UserRole.GOVERNMENT_ADMIN))):
        return {"ok": True, "role": user.role.value}

    @app.get("/healthcare-agg")
    def healthcare_agg(
        user: User = Depends(require_roles(UserRole.HEALTHCARE, UserRole.GOVERNMENT_ADMIN))
    ):
        return {"ok": True, "role": user.role.value}

    @app.get("/me")
    def me(user: User = Depends(get_current_user)):
        return {"id": user.id, "role": user.role.value}

    return TestClient(app)


def test_rbac_http_enforcement(seeded_db: Session) -> None:
    client = _build_rbac_test_app(seeded_db)

    # No token -> 401
    assert client.get("/admin-only").status_code == 401

    citizen = _get_user(seeded_db, "citizen.demo@civitrack.local")
    shopkeeper = _get_user(seeded_db, "shopkeeper.demo@civitrack.local")
    admin = _get_user(seeded_db, "admin.demo@civitrack.local")
    healthcare = _get_user(seeded_db, "healthcare.demo@civitrack.local")

    t_citizen = create_access_token(citizen.id, citizen.role)
    t_shop = create_access_token(shopkeeper.id, shopkeeper.role)
    t_admin = create_access_token(admin.id, admin.role)
    t_health = create_access_token(healthcare.id, healthcare.role)

    # Only government_admin may reach /admin-only
    assert client.get("/admin-only", headers={"Authorization": f"Bearer {t_citizen}"}).status_code == 403
    assert client.get("/admin-only", headers={"Authorization": f"Bearer {t_shop}"}).status_code == 403
    assert client.get("/admin-only", headers={"Authorization": f"Bearer {t_health}"}).status_code == 403
    assert client.get("/admin-only", headers={"Authorization": f"Bearer {t_admin}"}).status_code == 200

    # Role-mismatch token must be rejected with 401 even if signed.
    mismatched = create_access_token(citizen.id, UserRole.GOVERNMENT_ADMIN)
    assert client.get("/me", headers={"Authorization": f"Bearer {mismatched}"}).status_code == 401

    # Healthcare & admin allowed on /healthcare-agg; citizen & shopkeeper forbidden.
    assert client.get("/healthcare-agg", headers={"Authorization": f"Bearer {t_health}"}).status_code == 200
    assert client.get("/healthcare-agg", headers={"Authorization": f"Bearer {t_admin}"}).status_code == 200
    assert client.get("/healthcare-agg", headers={"Authorization": f"Bearer {t_citizen}"}).status_code == 403
    assert client.get("/healthcare-agg", headers={"Authorization": f"Bearer {t_shop}"}).status_code == 403


def test_individual_citizen_history_privacy_gate(seeded_db: Session) -> None:
    citizen = _get_user(seeded_db, "citizen.demo@civitrack.local")
    other_citizen = _get_user(seeded_db, "citizen02.demo@civitrack.local")
    shopkeeper = _get_user(seeded_db, "shopkeeper.demo@civitrack.local")
    healthcare = _get_user(seeded_db, "healthcare.demo@civitrack.local")
    admin = _get_user(seeded_db, "admin.demo@civitrack.local")

    assert can_view_individual_citizen_history(citizen, citizen.id) is True
    assert can_view_individual_citizen_history(citizen, other_citizen.id) is False
    assert can_view_individual_citizen_history(shopkeeper, citizen.id) is False
    assert can_view_individual_citizen_history(healthcare, citizen.id) is False
    assert can_view_individual_citizen_history(admin, citizen.id) is True


# ---------------------------------------------------------------------------
# 3. Privacy & ethics schema invariants
# ---------------------------------------------------------------------------


def test_schema_excludes_prohibited_fields() -> None:
    forbidden_terms = (
        "aadhaar",
        "biometric",
        "fingerprint",
        "iris",
        "income",
        "bpl",
        "apl",
        "caste",
        "religion",
        "welfare",
    )
    for model in (User, CitizenProfile):
        col_names = [col.name.lower() for col in model.__table__.columns]
        for term in forbidden_terms:
            assert all(term not in name for name in col_names), (
                f"Forbidden term '{term}' found in {model.__tablename__} columns: {col_names}"
            )

    # SupportReferral must NOT link back to an identifiable citizen/user.
    referral_cols = {col.name for col in SupportReferral.__table__.columns}
    assert "citizen_profile_id" not in referral_cols
    assert "user_id" not in referral_cols


def test_masked_id_validator_blocks_real_aadhaar_like_numbers() -> None:
    assert validate_masked_id_ref("XXXX-XXXX-4821") == "XXXX-XXXX-4821"
    with pytest.raises(ValueError):
        validate_masked_id_ref("123456789012")
    with pytest.raises(ValueError):
        validate_masked_id_ref("1234 5678 9012")
    with pytest.raises(ValueError):
        validate_masked_id_ref("1234-5678-9012")
    with pytest.raises(ValueError):
        validate_masked_id_ref("INVALID-ID")


def test_healthcare_aggregates_anonymised_and_suppress_small_cohorts(seeded_db: Session) -> None:
    healthcare = _get_user(seeded_db, "healthcare.demo@civitrack.local")
    citizen = _get_user(seeded_db, "citizen.demo@civitrack.local")
    shopkeeper = _get_user(seeded_db, "shopkeeper.demo@civitrack.local")

    # Citizen & shopkeeper are blocked.
    with pytest.raises(PermissionError):
        get_healthcare_area_aggregates(seeded_db, actor_user=citizen)
    with pytest.raises(PermissionError):
        get_healthcare_area_aggregates(seeded_db, actor_user=shopkeeper)

    rows = get_healthcare_area_aggregates(seeded_db, actor_user=healthcare, min_cohort_size=5)
    assert len(rows) >= 2
    for row in rows:
        # Must NEVER expose citizen identifiers.
        assert "citizen_profile_id" not in row
        assert "civitrack_id" not in row
        assert "masked_id_ref" not in row
        assert "email" not in row
        assert row["cohort_size"] >= 5
        assert row["is_simulated"] is True

    # Mysuru only has 2 seeded citizens so it MUST be suppressed.
    assert all(row["district"] != "Mysuru" for row in rows)


# ---------------------------------------------------------------------------
# 4. Policy limits & voluntary caps
# ---------------------------------------------------------------------------


def test_policy_settings_versioning_and_permissions(seeded_db: Session) -> None:
    admin = _get_user(seeded_db, "admin.demo@civitrack.local")
    citizen = _get_user(seeded_db, "citizen.demo@civitrack.local")

    initial = get_active_policy(seeded_db)
    assert initial.version == 1
    assert "Demo Policy Settings" in initial.label
    assert "NOT medically recommended" in initial.disclaimer

    # Non-admin cannot change common policy.
    with pytest.raises(PermissionError):
        update_policy_settings(
            seeded_db,
            actor_user=citizen,
            daily_limit_units=5.0,
            weekly_limit_units=18.0,
            monthly_limit_units=50.0,
            change_reason="Unauthorized attempt",
        )

    # Invalid hierarchy rejected.
    with pytest.raises(ValueError):
        update_policy_settings(
            seeded_db,
            actor_user=admin,
            daily_limit_units=10.0,
            weekly_limit_units=8.0,
            monthly_limit_units=20.0,
            change_reason="Invalid hierarchy",
        )

    updated = update_policy_settings(
        seeded_db,
        actor_user=admin,
        daily_limit_units=5.0,
        weekly_limit_units=16.0,
        monthly_limit_units=50.0,
        change_reason="Hackathon demo slider test",
    )
    assert updated.version == 2
    assert updated.is_active is True

    old = seeded_db.query(PolicySetting).filter(PolicySetting.version == 1).first()
    assert old is not None and old.is_active is False


def test_citizen_voluntary_lower_limits_only(seeded_db: Session) -> None:
    citizen_user = _get_user(seeded_db, "citizen.demo@civitrack.local")
    other_user = _get_user(seeded_db, "citizen02.demo@civitrack.local")
    profile = citizen_user.citizen_profile
    assert profile is not None

    # Cannot exceed common policy (default daily 4.0).
    with pytest.raises(ValueError):
        update_voluntary_limits(
            seeded_db,
            actor_user=citizen_user,
            citizen=profile,
            voluntary_daily=9.0,
            voluntary_weekly=None,
            voluntary_monthly=None,
        )

    # Cannot modify another citizen's limits.
    with pytest.raises(PermissionError):
        update_voluntary_limits(
            seeded_db,
            actor_user=other_user,
            citizen=profile,
            voluntary_daily=2.0,
            voluntary_weekly=None,
            voluntary_monthly=None,
        )

    # Valid voluntary lower cap works.
    eff = update_voluntary_limits(
        seeded_db,
        actor_user=citizen_user,
        citizen=profile,
        voluntary_daily=2.0,
        voluntary_weekly=8.0,
        voluntary_monthly=30.0,
    )
    assert eff.daily_limit_units == 2.0
    assert eff.weekly_limit_units == 8.0
    assert eff.monthly_limit_units == 30.0
    assert eff.has_voluntary_override is True


# ---------------------------------------------------------------------------
# 5. Transaction processing, stock deduction, & non-blocking risk flags
# ---------------------------------------------------------------------------


def test_transaction_processing_limits_stock_and_non_blocking_flag(seeded_db: Session) -> None:
    shopkeeper = _get_user(seeded_db, "shopkeeper.demo@civitrack.local")
    other_shopkeeper = _get_user(seeded_db, "shopkeeper2.demo@civitrack.local")
    citizen_user = _get_user(seeded_db, "citizen05.demo@civitrack.local")
    citizen = citizen_user.citizen_profile
    assert citizen is not None

    shop = seeded_db.query(Shop).filter(Shop.owner_user_id == shopkeeper.id).first()
    lager = seeded_db.query(Product).filter(Product.sku == "PRD-BR-01").first()  # 1.0 unit each
    assert shop is not None and lager is not None

    # Wrong shopkeeper rejected.
    with pytest.raises(PermissionError):
        record_transaction(
            seeded_db,
            actor_user=other_shopkeeper,
            shop=shop,
            citizen=citizen,
            items=[TransactionLineInput(product_id=lager.id, quantity=1)],
        )

    inv = (
        seeded_db.query(ShopInventory)
        .filter(ShopInventory.shop_id == shop.id, ShopInventory.product_id == lager.id)
        .first()
    )
    assert inv is not None
    starting_stock = inv.quantity
    tx_time = datetime.now(timezone.utc) + timedelta(days=2)  # Clean rolling window

    # Exceeding daily limit (4.0) must raise PolicyLimitExceededError WITHOUT deducting stock.
    with pytest.raises(PolicyLimitExceededError):
        record_transaction(
            seeded_db,
            actor_user=shopkeeper,
            shop=shop,
            citizen=citizen,
            items=[TransactionLineInput(product_id=lager.id, quantity=5)],
            occurred_at=tx_time,
        )
    seeded_db.refresh(inv)
    assert inv.quantity == starting_stock

    # Insufficient stock raises cleanly.
    with pytest.raises(InsufficientStockError):
        record_transaction(
            seeded_db,
            actor_user=shopkeeper,
            shop=shop,
            citizen=citizen,
            items=[TransactionLineInput(product_id=lager.id, quantity=starting_stock + 50)],
            occurred_at=tx_time,
        )

    # Flagged transaction MUST STILL SUCCEED (never auto-punishes) & queue human review alert.
    flag = AdvisoryRiskFlag(
        alert_type=AlertType.ANOMALY,
        severity=AlertSeverity.MEDIUM,
        score=0.77,
        model_type="rule_based",
        explanation_summary="Demo advisory flag: unusual purchase time.",
        contributing_factors=["Time differs from typical baseline", "Pending human review"],
    )
    txn = record_transaction(
        seeded_db,
        actor_user=shopkeeper,
        shop=shop,
        citizen=citizen,
        items=[TransactionLineInput(product_id=lager.id, quantity=2)],
        occurred_at=tx_time,
        risk_flag=flag,
    )
    assert txn.status == TransactionStatus.FLAGGED
    assert txn.total_units == 2.0
    assert txn.total_amount_inr == round(lager.unit_price_inr * 2, 2)

    seeded_db.refresh(inv)
    assert inv.quantity == starting_stock - 2

    alert = seeded_db.query(RiskAlert).filter(RiskAlert.transaction_id == txn.id).first()
    assert alert is not None
    assert alert.review_status == ReviewStatus.PENDING_REVIEW
    assert len(alert.contributing_factors) == 2

    usage = calculate_usage(seeded_db, citizen, reference_time=tx_time + timedelta(minutes=5))
    assert usage.daily_used_units == 2.0
    assert usage.daily_remaining_units == 2.0


# ---------------------------------------------------------------------------
# 6. Audit logging & secret redaction
# ---------------------------------------------------------------------------


def test_audit_log_redacts_secrets_and_aadhaar_patterns(seeded_db: Session) -> None:
    admin = _get_user(seeded_db, "admin.demo@civitrack.local")

    dirty = {
        "password": "MyRealPassword!",
        "access_token": "eyJhbGciOiJIUzI1NiJ9.secret",
        "secret_key": "top-secret-value",
        "aadhaar_number": "1234-5678-9012",
        "nested": {"note": "Caller sent 9876 5432 1098 accidentally", "jwt": "abc"},
        "safe_field": "Indiranagar",
    }
    cleaned = sanitize_details(dirty)
    assert cleaned["password"] == REDACTED
    assert cleaned["access_token"] == REDACTED
    assert cleaned["secret_key"] == REDACTED
    assert cleaned["aadhaar_number"] == REDACTED
    assert cleaned["nested"]["jwt"] == REDACTED
    assert "9876 5432 1098" not in cleaned["nested"]["note"]
    assert cleaned["safe_field"] == "Indiranagar"

    entry = log_audit_event(
        seeded_db,
        action="security.test",
        target_type="test",
        target_id="1",
        actor_user=admin,
        summary="Checked ref 123456789012",
        details=dirty,
        commit=True,
    )
    saved = seeded_db.query(AuditLog).filter(AuditLog.id == entry.id).first()
    assert saved is not None
    assert "123456789012" not in saved.summary
    assert saved.details["password"] == REDACTED
    assert saved.details["secret_key"] == REDACTED


# ---------------------------------------------------------------------------
# 7. Seed idempotency & data integrity
# ---------------------------------------------------------------------------


def test_seed_is_idempotent_and_marks_simulated_data(seeded_db: Session) -> None:
    before_users = seeded_db.query(User).count()
    before_txns = seeded_db.query(Transaction).count()

    second = seed_database(seeded_db, days_of_history=45)
    assert second["skipped"] == 1
    assert seeded_db.query(User).count() == before_users
    assert seeded_db.query(Transaction).count() == before_txns
    assert before_txns > 100

    flagged = (
        seeded_db.query(Transaction)
        .filter(Transaction.status == TransactionStatus.FLAGGED)
        .all()
    )
    assert len(flagged) >= 2
    assert all(txn.is_simulated is True for txn in flagged)
    assert all(txn.latitude is not None and txn.longitude is not None for txn in flagged)

    pending_alerts = (
        seeded_db.query(RiskAlert)
        .filter(RiskAlert.review_status == ReviewStatus.PENDING_REVIEW)
        .count()
    )
    assert pending_alerts >= 2
