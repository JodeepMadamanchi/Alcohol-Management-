"""Healthcare & Support Portal endpoints (`/api/healthcare`).

Strict privacy guarantee:
- Returns **ONLY anonymised, aggregated** area-level trends and anonymous referral counts.
- NEVER exposes citizen names, emails, CiviTrack IDs, masked IDs, or transaction histories.
- Cohort suppression threshold is locked to server config `HEALTHCARE_MIN_COHORT_SIZE`
  (never overridable by client query parameters).
"""

from __future__ import annotations

from typing import Any

from fastapi import APIRouter, Depends
from sqlalchemy import func
from sqlalchemy.orm import Session

from app.config import get_settings
from app.database import get_db
from app.models import DemandForecast, SupportReferral, SupportResource, User, UserRole
from app.security import require_roles
from app.services.policy import get_healthcare_area_aggregates

router = APIRouter(prefix="/api/healthcare", tags=["healthcare"])


@router.get("/areas")
def healthcare_area_aggregates(
    current_user: User = Depends(require_roles(UserRole.HEALTHCARE, UserRole.GOVERNMENT_ADMIN)),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    """Anonymised district/zone/age-band aggregates with small-cohort suppression."""
    settings = get_settings()
    # Always use server-configured threshold (never trust client-supplied cohort size).
    rows = get_healthcare_area_aggregates(
        db, actor_user=current_user, min_cohort_size=settings.HEALTHCARE_MIN_COHORT_SIZE
    )
    return {
        "min_cohort_size": settings.HEALTHCARE_MIN_COHORT_SIZE,
        "areas": rows,
        "privacy_note": (
            "Aggregated, anonymised trends only. Cohorts with fewer than "
            f"{settings.HEALTHCARE_MIN_COHORT_SIZE} distinct citizens are suppressed."
        ),
        "is_simulated": True,
    }


@router.get("/trends")
def healthcare_trends(
    current_user: User = Depends(require_roles(UserRole.HEALTHCARE, UserRole.GOVERNMENT_ADMIN)),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    """High-level anonymised public-health summary across qualifying cohorts."""
    settings = get_settings()
    rows = get_healthcare_area_aggregates(
        db, actor_user=current_user, min_cohort_size=settings.HEALTHCARE_MIN_COHORT_SIZE
    )
    total_units = round(sum(r["total_units"] for r in rows), 2)
    total_txns = sum(r["transaction_count"] for r in rows)

    by_age_band: dict[str, dict[str, Any]] = {}
    for r in rows:
        band = r["age_band"]
        entry = by_age_band.setdefault(
            band, {"age_band": band, "cohort_size": 0, "transaction_count": 0, "total_units": 0.0}
        )
        entry["cohort_size"] += r["cohort_size"]
        entry["transaction_count"] += r["transaction_count"]
        entry["total_units"] = round(entry["total_units"] + r["total_units"], 2)

    total_referrals = db.query(func.count(SupportReferral.id)).scalar() or 0

    return {
        "summary": {
            "qualifying_cohorts": len(rows),
            "total_transactions": int(total_txns),
            "total_units": total_units,
            "anonymous_referrals": int(total_referrals),
        },
        "by_age_band": list(by_age_band.values()),
        "privacy_note": "No identifiable citizen records are accessible to healthcare accounts.",
        "is_simulated": True,
    }


@router.get("/demand-planning")
def healthcare_demand_planning(
    current_user: User = Depends(require_roles(UserRole.HEALTHCARE, UserRole.GOVERNMENT_ADMIN)),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    """Area-level simulated demand forecasts for support capacity planning."""
    rows = (
        db.query(
            DemandForecast.district,
            DemandForecast.zone,
            func.sum(DemandForecast.predicted_units).label("predicted_total_units"),
            func.avg(DemandForecast.predicted_units).label("avg_daily_units"),
        )
        .group_by(DemandForecast.district, DemandForecast.zone)
        .order_by(func.sum(DemandForecast.predicted_units).desc())
        .all()
    )
    return {
        "planning": [
            {
                "district": r.district,
                "zone": r.zone,
                "predicted_total_units": round(float(r.predicted_total_units or 0.0), 2),
                "avg_daily_units": round(float(r.avg_daily_units or 0.0), 2),
                "is_simulated": True,
            }
            for r in rows
        ],
        "disclaimer": "Illustrative simulated forecast for voluntary support planning only.",
        "is_simulated": True,
    }


@router.get("/resources")
def healthcare_list_resources(
    current_user: User = Depends(require_roles(UserRole.HEALTHCARE, UserRole.GOVERNMENT_ADMIN)),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    resources = db.query(SupportResource).filter(SupportResource.is_active.is_(True)).all()
    return {
        "resources": [
            {
                "id": r.id,
                "title": r.title,
                "category": r.category,
                "district": r.district,
                "description": r.description,
                "contact_info": r.contact_info,
                "is_simulated": r.is_simulated,
            }
            for r in resources
        ]
    }


@router.get("/referrals")
def healthcare_anonymous_referrals(
    current_user: User = Depends(require_roles(UserRole.HEALTHCARE, UserRole.GOVERNMENT_ADMIN)),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    """Return anonymised voluntary support referral demand grouped by area & status."""
    grouped = (
        db.query(
            SupportReferral.district,
            SupportReferral.zone,
            SupportReferral.age_band,
            SupportReferral.status,
            func.count(SupportReferral.id).label("count"),
        )
        .group_by(
            SupportReferral.district,
            SupportReferral.zone,
            SupportReferral.age_band,
            SupportReferral.status,
        )
        .all()
    )
    return {
        "referrals_summary": [
            {
                "district": r.district,
                "zone": r.zone,
                "age_band": r.age_band,
                "status": r.status.value,
                "count": int(r.count),
                "anonymised": True,
                "is_simulated": True,
            }
            for r in grouped
        ],
        "privacy_note": "Referrals contain zero citizen IDs and are never linked to purchase logs.",
    }
