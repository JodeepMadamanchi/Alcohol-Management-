"""Optional, non-judgmental personalised support recommender (deterministic mapping).

Guardrails:
- Always respects `CitizenProfile.support_prompts_enabled` (opt-out returns empty list).
- Never uses diagnostic or shaming language.
- Every suggestion explains *why* the user is seeing it.
"""

from __future__ import annotations

from typing import Any

from sqlalchemy.orm import Session

from app.models import CitizenProfile, SupportResource


TAG_TO_CATEGORIES: dict[str, tuple[list[str], str]] = {
    "upward_trend": (
        ["counselling", "helpline"],
        "You are seeing this optional tip because recent simulated activity is above your earlier baseline.",
    ),
    "frequent_recent_visits": (
        ["self_help", "peer_support"],
        "You are seeing this optional tip because recent visits have been more frequent than usual.",
    ),
    "weekend_concentration": (
        ["self_help", "peer_support"],
        "You are seeing this optional tip because most recent simulated purchases occurred on weekends.",
    ),
    "approaching_voluntary_cap": (
        ["self_help"],
        "You are seeing this optional tip because you are close to a voluntary personal cap you chose.",
    ),
}


def recommend_support_resources(
    db: Session,
    *,
    citizen: CitizenProfile,
    pattern_tags: list[str],
    limit: int = 3,
) -> list[dict[str, Any]]:
    """Return optional, dismissible support resources matching broad pattern tags."""
    if not citizen.support_prompts_enabled or limit <= 0:
        return []

    active_resources = (
        db.query(SupportResource)
        .filter(SupportResource.is_active.is_(True))
        .all()
    )
    if not active_resources:
        return []

    # Prioritize resources in the citizen's district or marked "All Karnataka".
    preferred_resources = sorted(
        active_resources,
        key=lambda r: (0 if r.district in (citizen.district, "All Karnataka") else 1, r.id),
    )

    recommendations: list[dict[str, Any]] = []
    seen_ids: set[int] = set()

    for tag in pattern_tags:
        mapping = TAG_TO_CATEGORIES.get(tag)
        if mapping is None:
            continue
        categories, reason = mapping
        for res in preferred_resources:
            if res.id in seen_ids or res.category not in categories:
                continue
            recommendations.append(
                {
                    "resource_id": res.id,
                    "title": res.title,
                    "category": res.category,
                    "district": res.district,
                    "description": res.description,
                    "contact_info": res.contact_info,
                    "why_shown": reason,
                    "is_voluntary": True,
                    "is_simulated": res.is_simulated,
                }
            )
            seen_ids.add(res.id)
            if len(recommendations) >= limit:
                return recommendations

    # If no specific pattern tags matched, return one neutral self-help guide.
    if not recommendations:
        for res in preferred_resources:
            if res.category == "self_help":
                recommendations.append(
                    {
                        "resource_id": res.id,
                        "title": res.title,
                        "category": res.category,
                        "district": res.district,
                        "description": res.description,
                        "contact_info": res.contact_info,
                        "why_shown": "General optional wellness resource available to all citizens.",
                        "is_voluntary": True,
                        "is_simulated": res.is_simulated,
                    }
                )
                break

    return recommendations
