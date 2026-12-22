import type { LanguageCode } from '../i18n';

/**
 * Full-sentence localization formatter for dynamic / seeded records.
 *
 * Strictly avoids partial word-by-word replacement (which produces broken
 * half-English / half-Kannada sentences). Every known backend or seeded text
 * record maps to a complete Kannada sentence template with dynamic values
 * (numbers, ml/L, km, ₹, dates, times, IDs, emails, and translated zones /
 * districts / roles / packs) cleanly interpolated.
 *
 * Unknown strings (such as free-text user input) are returned untouched.
 */

const ZONE_MAP_KN: Record<string, string> = {
  Indiranagar: 'ಇಂದಿರಾನಗರ',
  Koramangala: 'ಕೋರಮಂಗಲ',
  Whitefield: 'ವೈಟ್‌ಫೀಲ್ಡ್',
  Jayanagar: 'ಜಯನಗರ',
  Malleshwaram: 'ಮಲ್ಲೇಶ್ವರಂ',
  'HSR Layout': 'ಎಚ್‌ಎಸ್‌ಆರ್ ಲೇಔಟ್',
  'MG Road': 'ಎಂ.ಜಿ. ರಸ್ತೆ',
  'JP Nagar': 'ಜೆ.ಪಿ. ನಗರ',
  Hebbal: 'ಹೆಬ್ಬಾಳ',
  Yelahanka: 'ಯಲಹಂಕ',
  Rajajinagar: 'ರಾಜಾಜಿನಗರ',
  'Electronic City': 'ಎಲೆಕ್ಟ್ರಾನಿಕ್ ಸಿಟಿ',
  BTM: 'ಬಿಟಿಎಂ ಲೇಔಟ್',
  'BTM Layout': 'ಬಿಟಿಎಂ ಲೇಔಟ್',
  Marathahalli: 'ಮಾರತ್ತಹಳ್ಳಿ',
  Banashankari: 'ಬನಶಂಕರಿ',
  'Mysuru Central': 'ಮೈಸೂರು ಕೇಂದ್ರ',
  'Devaraja Mohalla': 'ದೇವರಾಜ ಮೊಹಲ್ಲಾ',
  Hampankatta: 'ಹಂಪನಕಟ್ಟೆ',
  Vidyanagar: 'ವಿದ್ಯಾನಗರ',
  'Camp Area': 'ಕ್ಯಾಂಪ್ ಪ್ರದೇಶ',
  Citywide: 'ನಗರಾದ್ಯಂತ',
  Online: 'ಆನ್‌ಲೈನ್',
  Vijayanagar: 'ವಿಜಯನಗರ',
  Mangaluru: 'ಮಂಗಳೂರು',
  Hubballi: 'ಹುಬ್ಬಳ್ಳಿ',
  Belagavi: 'ಬೆಳಗಾವಿ',
  Mysuru: 'ಮೈಸೂರು',
  Statewide: 'ರಾಜ್ಯಾದ್ಯಂತ',
  'All Zones': 'ಎಲ್ಲಾ ವಲಯಗಳು',
  'Not Provided': 'ನೀಡಿಲ್ಲ',
};

const DISTRICT_MAP_KN: Record<string, string> = {
  'Bengaluru Urban': 'ಬೆಂಗಳೂರು ನಗರ',
  'Bengaluru Rural': 'ಬೆಂಗಳೂರು ಗ್ರಾಮಾಂತರ',
  Mysuru: 'ಮೈಸೂರು',
  'Dakshina Kannada': 'ದಕ್ಷಿಣ ಕನ್ನಡ',
  Dharwad: 'ಧಾರವಾಡ',
  'Hubballi-Dharwad': 'ಹುಬ್ಬಳ್ಳಿ-ಧಾರವಾಡ',
  Belagavi: 'ಬೆಳಗಾವಿ',
  Udupi: 'ಉಡುಪಿ',
  Tumakuru: 'ತುಮಕೂರು',
  Shivamogga: 'ಶಿವಮೊಗ್ಗ',
  Kalaburagi: 'ಕಲಬುರಗಿ',
  Hassan: 'ಹಾಸನ',
  Kodagu: 'ಕೊಡಗು',
  Mandya: 'ಮಂಡ್ಯ',
  'All Karnataka': 'ಸಂಪೂರ್ಣ ಕರ್ನಾಟಕ',
  'Prefer not to say': 'ತಿಳಿಸಲು ಇಷ್ಟವಿಲ್ಲ',
  'Not Provided': 'ನೀಡಿಲ್ಲ',
};

const ROLE_MAP_KN: Record<string, string> = {
  government_admin: 'ಸರ್ಕಾರಿ / ಅಬಕಾರಿ ಆಡಳಿತ',
  'Govt / Excise Admin': 'ಸರ್ಕಾರಿ / ಅಬಕಾರಿ ಆಡಳಿತ',
  'Excise Admin': 'ಅಬಕಾರಿ ಆಡಳಿತ',
  shopkeeper: 'ಅಂಗಡಿಯವರ ಪೋರ್ಟಲ್',
  Shopkeeper: 'ಅಂಗಡಿಯವರು',
  citizen: 'ನಾಗರಿಕ',
  Citizen: 'ನಾಗರಿಕ',
  healthcare: 'ಆರೋಗ್ಯ ಮತ್ತು ಸಹಾಯ',
  'Public Health': 'ಸಾರ್ವಜನಿಕ ಆರೋಗ್ಯ',
  'Healthcare & Support': 'ಆರೋಗ್ಯ ಮತ್ತು ಸಹಾಯ',
  system: 'ವ್ಯವಸ್ಥೆ',
  System: 'ವ್ಯವಸ್ಥೆ',
};

const STATUS_WORD_KN: Record<string, string> = {
  completed: 'ಪೂರ್ಣಗೊಂಡಿದೆ',
  flagged: 'ಪರಿಶೀಲನೆಗೆ ಗುರುತಿಸಲಾಗಿದೆ',
  pending_review: 'ಪರಿಶೀಲನೆಗೆ ಬಾಕಿ ಇದೆ',
  reviewed_cleared: 'ಪರಿಶೀಲಿಸಿ ತೆರವುಗೊಳಿಸಲಾಗಿದೆ',
  cleared: 'ತೆರವುಗೊಳಿಸಲಾಗಿದೆ',
  escalated: 'ಹೆಚ್ಚುವರಿ ಪರಿಶೀಲನೆಗೆ ಕಳುಹಿಸಲಾಗಿದೆ',
  active: 'ಸಕ್ರಿಯ',
  inactive: 'ನಿಷ್ಕ್ರಿಯ',
  suspended: 'ಅಮಾನತುಗೊಳಿಸಲಾಗಿದೆ',
  revoked: 'ರದ್ದುಗೊಳಿಸಲಾಗಿದೆ',
  open: 'ತೆರೆದಿದೆ',
  under_review: 'ಪರಿಶೀಲನೆಯಲ್ಲಿದೆ',
  resolved: 'ಪರಿಹರಿಸಲಾಗಿದೆ',
  resolved_restored: 'ಪರಿಹರಿಸಿ ಮಿತಿ ಮರುಸ್ಥಾಪಿಸಲಾಗಿದೆ',
  rejected: 'ತಿರಸ್ಕರಿಸಲಾಗಿದೆ',
  approved: 'ಅನುಮೋದಿಸಲಾಗಿದೆ',
  requested: 'ವಿನಂತಿಸಲಾಗಿದೆ',
  acknowledged: 'ಸ್ವೀಕರಿಸಲಾಗಿದೆ',
  in_progress: 'ಪ್ರಗತಿಯಲ್ಲಿದೆ',
  support_offered: 'ಬೆಂಬಲ ನೀಡಲಾಗಿದೆ',
  confirmed_received: 'ಬೆಂಬಲ ಸ್ವೀಕರಿಸಿದ್ದಾಗಿ ದೃಢೀಕರಿಸಲಾಗಿದೆ',
  needs_more_help: 'ಹೆಚ್ಚಿನ ಸಹಾಯ ಅಗತ್ಯವಿದೆ',
  closed: 'ಮುಕ್ತಾಯಗೊಂಡಿದೆ',
  withdrawn: 'ಹಿಂತೆಗೆದುಕೊಳ್ಳಲಾಗಿದೆ',
  verified: 'ಪ್ರದರ್ಶನ ದೃಢೀಕೃತ',
  unverified: 'ದೃಢೀಕರಿಸಿಲ್ಲ (ಪ್ರದರ್ಶನ)',
  'Pending Review': 'ಪರಿಶೀಲನೆಗೆ ಬಾಕಿ ಇದೆ',
  'More Proof Requested': 'ಹೆಚ್ಚಿನ ಪುರಾವೆ ಕೇಳಲಾಗಿದೆ',
  Approved: 'ಅನುಮೋದಿಸಲಾಗಿದೆ',
  Rejected: 'ತಿರಸ್ಕರಿಸಲಾಗಿದೆ',
  Revoked: 'ರದ್ದುಗೊಳಿಸಲಾಗಿದೆ',
};

const AUDIT_ACTION_KN: Record<string, string> = {
  'system.seeded_demo_data': 'ಪ್ರದರ್ಶನ ಡೇಟಾ ಪ್ರಾರಂಭಿಸಲಾಗಿದೆ',
  'auth.login': 'ಸೈನ್ ಇನ್',
  'auth.login_success': 'ಸೈನ್ ಇನ್ ಯಶಸ್ವಿ',
  'auth.login_failed': 'ಸೈನ್ ಇನ್ ವಿಫಲ',
  'auth.demo_login': 'ಪ್ರದರ್ಶನ ಸೈನ್ ಇನ್',
  'policy.updated': 'ನೀತಿ ಮಿತಿ ನವೀಕರಿಸಲಾಗಿದೆ',
  'citizen.voluntary_limits_updated': 'ಸ್ವಯಂಪ್ರೇರಿತ ಮಿತಿ ನವೀಕರಣ',
  'citizen.privacy_updated': 'ಗೌಪ್ಯತೆ ಆದ್ಯತೆ ನವೀಕರಣ',
  'transaction.recorded': 'ವಹಿವಾಟು ದಾಖಲಾಗಿದೆ',
  'transaction.flagged_for_review': 'ಪರಿಶೀಲನೆಗಾಗಿ ವಹಿವಾಟು ಗುರುತು',
  'transaction.blocked_policy_limit': 'ಮಿತಿ ಕಾರಣದಿಂದ ಮಾರಾಟ ತಡೆ',
  'dispute.created': 'ಆಕ್ಷೇಪಣೆ ಸಲ್ಲಿಸಲಾಗಿದೆ',
  'dispute.submitted': 'ಆಕ್ಷೇಪಣೆ ಸಲ್ಲಿಸಲಾಗಿದೆ',
  'dispute.updated': 'ಆಕ್ಷೇಪಣೆ ಸ್ಥಿತಿ ನವೀಕರಣ',
  'dispute.resolved': 'ಆಕ್ಷೇಪಣೆ ಪರಿಹರಿಸಲಾಗಿದೆ',
  'alert.reviewed': 'ಎಚ್ಚರಿಕೆ ಪರಿಶೀಲಿಸಲಾಗಿದೆ',
  'shop.status_updated': 'ಮಳಿಗೆ ಸ್ಥಿತಿ ಬದಲಾವಣೆ',
  'inventory.updated': 'ದಾಸ್ತಾನು ಸಂಖ್ಯೆ ನವೀಕರಣ',
  'forecast.recomputed': 'ಬೇಡಿಕೆ ಮುನ್ಸೂಚನೆ ಮರುಗಣನೆ',
  'support_demo.reset': 'ಬೆಂಬಲ ಪ್ರದರ್ಶನ ಡೇಟಾ ಮರುಹೊಂದಿಕೆ',
  'support_resource.created': 'ಬೆಂಬಲ ಸೇವೆ ಸೇರಿಸಲಾಗಿದೆ',
  'support_resource.updated': 'ಬೆಂಬಲ ಸೇವೆ ನವೀಕರಿಸಲಾಗಿದೆ',
  'support_resource.verification_updated': 'ಸೇವಾ ದೃಢೀಕರಣ ಬದಲಾವಣೆ',
  'support_resource.status_updated': 'ಸೇವಾ ಸಕ್ರಿಯ ಸ್ಥಿತಿ ಬದಲಾವಣೆ',
  'referral.created': 'ಶಿಫಾರಸು ವಿನಂತಿ ಸಲ್ಲಿಸಲಾಗಿದೆ',
  'referral.status_updated': 'ಶಿಫಾರಸು ಸ್ಥಿತಿ ನವೀಕರಣ',
  'referral.response_posted': 'ಖಾಸಗಿ ಉತ್ತರ ದಾಖಲಾಗಿದೆ',
  'referral.followup_posted': 'ಅನುಸರಣಾ ಸಂದೇಶ ದಾಖಲಾಗಿದೆ',
  'referral.feedback_submitted': 'ಪ್ರತಿಕ್ರಿಯೆ ಸಲ್ಲಿಸಲಾಗಿದೆ',
  'referral.withdrawn': 'ಶಿಫಾರಸು ಹಿಂತೆಗೆದುಕೊಳ್ಳಲಾಗಿದೆ',
  'referral.contact_deleted': 'ಗೌಪ್ಯ ಸಂಪರ್ಕ ಅಳಿಸಲಾಗಿದೆ',
  'referral.contact_viewed': 'ಗೌಪ್ಯ ಸಂಪರ್ಕ ವೀಕ್ಷಿಸಲಾಗಿದೆ',
  'referral.confidential_contact_viewed': 'ಗೌಪ್ಯ ಸಂಪರ್ಕ ವೀಕ್ಷಿಸಲಾಗಿದೆ',
  'healthcare.trends_viewed': 'ಒಟ್ಟು ಪ್ರವೃತ್ತಿ ವೀಕ್ಷಣೆ',
  'healthcare.cohorts_viewed': 'ಪ್ರದೇಶದ ಗುಂಪುಗಳ ವೀಕ್ಷಣೆ',
  'healthcare.forecast_viewed': 'ಬೇಡಿಕೆ ಯೋಜನೆ ವೀಕ್ಷಣೆ',
  'healthcare.referrals_viewed': 'ಶಿಫಾರಸು ಸರದಿ ವೀಕ್ಷಣೆ',
  'healthcare.referral_detail_viewed': 'ಶಿಫಾರಸು ವಿವರ ವೀಕ್ಷಣೆ',
  'healthcare.referral_summary_viewed': 'ಶಿಫಾರಸು ಸಾರಾಂಶ ವೀಕ್ಷಣೆ',
  'healthcare.directory_viewed': 'ಸಹಾಯ ಪಟ್ಟಿ ವೀಕ್ಷಣೆ',
  'healthcare.audit_viewed': 'ಆಡಿಟ್ ಲಾಗ್ ವೀಕ್ಷಣೆ',
};

const TOPIC_KN: Record<string, string> = {
  'General wellness information': 'ಸಾಮಾನ್ಯ ಕ್ಷೇಮ ಮಾಹಿತಿ',
  'Moderation & pacing tips': 'ಮಿತಬಳಕೆ ಮತ್ತು ನಿಯಂತ್ರಣ ಸಲಹೆಗಳು',
  'Optional counselling inquiry': 'ಐಚ್ಛಿಕ ಸಮಾಲೋಚನೆ ವಿಚಾರಣೆ',
  'Peer support group info': 'ಸಹಚರ ಬೆಂಬಲ ಗುಂಪಿನ ವಿವರಗಳು',
  'Urgent helpline guidance': 'ತುರ್ತು ಸಹಾಯವಾಣಿ ಮಾರ್ಗದರ್ಶನ',
  'Voluntary limit coaching': 'ಸ್ವಯಂಪ್ರೇರಿತ ಮಿತಿ ಮಾರ್ಗದರ್ಶನ',
  'Other voluntary support': 'ಇತರ ಸ್ವಯಂಪ್ರೇರಿತ ಬೆಂಬಲ',
  'Check status update': 'ಸ್ಥಿತಿ ನವೀಕರಣ ಕೇಳಿ',
  'Change preferred timing': 'ಆದ್ಯತೆಯ ಸಮಯ ಬದಲಾಯಿಸಿ',
  'Request different service': 'ಪರ್ಯಾಯ ಸೇವೆ ಕೇಳಿ',
  'Ask for additional guidance': 'ಹೆಚ್ಚುವರಿ ಮಾರ್ಗದರ್ಶನ ಕೇಳಿ',
  'Other anonymous update': 'ಇತರ ಅನಾಮಧೇಯ ನವೀಕರಣ',
};

const EXACT_SENTENCES_KN: Record<string, string> = {
  // Policy & system defaults / disclaimers
  'Initial fictional illustrative demo policy defaults':
    'ಆರಂಭಿಕ ಕಾಲ್ಪನಿಕ ಮಾದರಿ ಪ್ರದರ್ಶನ ನೀತಿ ಪೂರ್ವನಿಯೋಜಿತ ಮೌಲ್ಯಗಳು.',
  'Initial fictional illustrative demo policy default.':
    'ಆರಂಭಿಕ ಕಾಲ್ಪನಿಕ ಮಾದರಿ ಪ್ರದರ್ಶನ ನೀತಿ ಪೂರ್ವನಿಯೋಜಿತ ಮೌಲ್ಯಗಳು.',
  'Illustrative demo policy limits only — not medical, legal, or official government advice.':
    'ಇವು ಮಾದರಿ ಪ್ರದರ್ಶನ ನೀತಿ ಮಿತಿಗಳು ಮಾತ್ರ — ವೈದ್ಯಕೀಯ, ಕಾನೂನು ಅಥವಾ ಅಧಿಕೃತ ಸರ್ಕಾರಿ ಸಲಹೆಗಳಲ್ಲ.',
  'Fictional local hackathon demo accounts only — no real identities.':
    'ಇವು ಕಾಲ್ಪನಿಕ ಪ್ರದರ್ಶನ ಖಾತೆಗಳು ಮಾತ್ರ — ಯಾವುದೇ ನಿಜವಾದ ಗುರುತುಗಳಿಲ್ಲ.',
  'Simulated demand forecasts for hackathon demonstration only.':
    'ಪ್ರದರ್ಶನಕ್ಕಾಗಿ ಮಾತ್ರ ಸಿಮ್ಯುಲೇಟೆಡ್ ಬೇಡಿಕೆ ಮುನ್ಸೂಚನೆಗಳು.',
  'Demo model backtest metrics on fictional simulated data only.':
    'ಕಾಲ್ಪನಿಕ ಸಿಮ್ಯುಲೇಟೆಡ್ ಡೇಟಾದ ಮೇಲಿನ ಮಾದರಿ ಪರೀಕ್ಷಾ ಫಲಿತಾಂಶಗಳು ಮಾತ್ರ.',
  '90-Day Aggregate Window · Separate District-Scale Demo Cohorts':
    '90-ದಿನಗಳ ಸಮಗ್ರ ಅವಧಿ · ಪ್ರತ್ಯೇಕ ಜಿಲ್ಲಾ-ಮಟ್ಟದ ಪ್ರದರ್ಶನ ಗುಂಪುಗಳು',
  Enforced: 'ಜಾರಿಯಲ್ಲಿದೆ',
  '21+ Karnataka': '21+ ಕರ್ನಾಟಕ',
  '10:00 AM – 10:30 PM IST (Demo)': '10:00 AM – 10:30 PM IST (ಪ್ರದರ್ಶನ)',

  // Alert factors & summaries (static variants)
  'No automatic restriction applied; pending human review.':
    'ಯಾವುದೇ ಸ್ವಯಂಚಾಲಿತ ನಿರ್ಬಂಧ ವಿಧಿಸಿಲ್ಲ; ಮಾನವ ಪರಿಶೀಲನೆಗೆ ಬಾಕಿ ಇದೆ.',
  'Advisory rule-based flag only; no automatic restriction applied.':
    'ಇದು ನಿಯಮ-ಆಧಾರಿತ ಸಲಹಾ ಗುರುತು ಮಾತ್ರ; ಯಾವುದೇ ಸ್ವಯಂಚಾಲಿತ ನಿರ್ಬಂಧ ವಿಧಿಸಿಲ್ಲ.',
  'Note: Transparent rule-based review alert only, not an automatic block or penalty.':
    'ಟಿಪ್ಪಣಿ: ಇದು ಪಾರದರ್ಶಕ ನಿಯಮ-ಆಧಾರಿತ ಪರಿಶೀಲನಾ ಎಚ್ಚರಿಕೆ ಮಾತ್ರ — ಸ್ವಯಂಚಾಲಿತ ನಿರ್ಬಂಧ ಅಥವಾ ದಂಡವಲ್ಲ.',
  'Combined purchase pattern differs slightly from typical simulated baseline.':
    'ಒಟ್ಟು ಖರೀದಿ ವಿಧಾನವು ಸಾಮಾನ್ಯ ಸಿಮ್ಯುಲೇಟೆಡ್ ಸರಾಸರಿಗಿಂತ ಸ್ವಲ್ಪ ಭಿನ್ನವಾಗಿದೆ.',
  'Flagged by transparent unusual-amount baseline rules (simulated data); pending human review.':
    'ಪಾರದರ್ಶಕ ಅಸಹಜ-ಪ್ರಮಾಣದ ನಿಯಮಗಳಿಂದ ಗುರುತಿಸಲಾಗಿದೆ (ಸಿಮ್ಯುಲೇಟೆಡ್ ಡೇಟಾ); ಮಾನವ ಪರಿಶೀಲನೆಗೆ ಬಾಕಿ ಇದೆ.',
  'Informational check-in only: not a medical assessment, diagnosis, or penalty.':
    'ಮಾಹಿತಿಗಾಗಿ ಮಾತ್ರ: ಇದು ವೈದ್ಯಕೀಯ ಮೌಲ್ಯಮಾಪನ, ರೋಗನಿರ್ಣಯ ಅಥವಾ ದಂಡವಲ್ಲ.',
  'Optional wellness notice: recent simulated purchasing activity is higher than your prior baseline. Confidential support resources are available if helpful.':
    'ಐಚ್ಛಿಕ ಕ್ಷೇಮ ಸೂಚನೆ: ಇತ್ತೀಚಿನ ಸಿಮ್ಯುಲೇಟೆಡ್ ಖರೀದಿ ಚಟುವಟಿಕೆಯು ನಿಮ್ಮ ಹಿಂದಿನ ಸರಾಸರಿಗಿಂತ ಹೆಚ್ಚಾಗಿದೆ. ಬೇಕಿದ್ದರೆ ಗೌಪ್ಯ ಬೆಂಬಲ ಸಂಪನ್ಮೂಲಗಳು ಲಭ್ಯವಿವೆ.',

  // Seeded transactions flag_reason
  'Two purchases across shops ~11.9 km apart within 22 minutes (queued for review).':
    '22 ನಿಮಿಷಗಳ ಒಳಗೆ ~11.9 km ದೂರದ ಎರಡು ಮಳಿಗೆಗಳಲ್ಲಿ ಖರೀದಿಗಳು ನಡೆದಿವೆ (ಪರಿಶೀಲನೆಗೆ ಸರದಿಯಲ್ಲಿ ಇರಿಸಲಾಗಿದೆ).',
  'Unusually high volume (180 ml spirits eq.) at a late hour compared to 60-day baseline.':
    '60-ದಿನದ ಸರಾಸರಿಗೆ ಹೋಲಿಸಿದರೆ ರಾತ್ರಿ ಸಮಯದಲ್ಲಿ ಅಸಹಜವಾಗಿ ಹೆಚ್ಚಿನ ಪ್ರಮಾಣ (180 ml ಸ್ಪಿರಿಟ್ಸ್ ಸಮಾನ).',

  // Seeded disputes & notifications
  'Not my purchase': 'ಇದು ನನ್ನ ಖರೀದಿ ಅಲ್ಲ',
  "Bill amount, time, or shop details don't match":
    'ಬಿಲ್ ಮೊತ್ತ, ಸಮಯ ಅಥವಾ ಮಳಿಗೆಯ ವಿವರಗಳು ಹೊಂದಿಕೆಯಾಗುತ್ತಿಲ್ಲ',
  'I was in Indiranagar at that time and did not visit Whitefield. Please review.':
    'ಆ ಸಮಯದಲ್ಲಿ ನಾನು ಇಂದಿರಾನಗರದಲ್ಲಿದ್ದೆ ಮತ್ತು ವೈಟ್‌ಫೀಲ್ಡ್‌ಗೆ ಭೇಟಿ ನೀಡಿಲ್ಲ. ದಯವಿಟ್ಟು ಪರಿಶೀಲಿಸಿ.',
  'I was in Indiranagar at that time and did not visit Whitefield.':
    'ಆ ಸಮಯದಲ್ಲಿ ನಾನು ಇಂದಿರಾನಗರದಲ್ಲಿದ್ದೆ ಮತ್ತು ವೈಟ್‌ಫೀಲ್ಡ್‌ಗೆ ಭೇಟಿ ನೀಡಿಲ್ಲ.',
  'Transaction flagged for review (no action taken)':
    'ವಹಿವಾಟನ್ನು ಪರಿಶೀಲನೆಗೆ ಗುರುತಿಸಲಾಗಿದೆ (ಯಾವುದೇ ಕ್ರಮ ಕೈಗೊಂಡಿಲ್ಲ)',
  'Optional wellness tips available': 'ಐಚ್ಛಿಕ ಕ್ಷೇಮ ಸಲಹೆಗಳು ಲಭ್ಯವಿವೆ',
  'Explore confidential, voluntary support resources in your Citizen Portal.':
    'ನಿಮ್ಮ ನಾಗರಿಕ ಪೋರ್ಟಲ್‌ನಲ್ಲಿ ಗೌಪ್ಯ, ಸ್ವಯಂಪ್ರೇರಿತ ಬೆಂಬಲ ಸಂಪನ್ಮೂಲಗಳನ್ನು ಪರಿಶೀಲಿಸಿ.',

  // Seeded event request explanations & reviewer notes
  'Hosting a private 21+ family anniversary dinner at a booked banquet hall. Requesting a temporary one-day limit (1,500 ml / 2 Full bottles) for adult guests while keeping permanent daily, weekly, and monthly caps unchanged.':
    'ಕಾಯ್ದಿರಿಸಿದ ಬ್ಯಾಂಕ್ವೆಟ್ ಹಾಲ್‌ನಲ್ಲಿ 21+ ವಯಸ್ಕರ ಖಾಸಗಿ ಕುಟುಂಬ ವಾರ್ಷಿಕೋತ್ಸವ ಭೋಜನ ಆಯೋಜಿಸುತ್ತಿದ್ದೇವೆ. ಶಾಶ್ವತ ದೈನಂದಿನ, ಸಾಪ್ತಾಹಿಕ ಮತ್ತು ಮಾಸಿಕ ಮಿತಿಗಳನ್ನು ಬದಲಾಯಿಸದೆ, ವಯಸ್ಕ ಅತಿಥಿಗಳಿಗಾಗಿ ತಾತ್ಕಾಲಿಕ 1-ದಿನದ ಮಿತಿಯನ್ನು (1,500 ml / 2 ಫುಲ್ ಬಾಟಲಿಗಳು) ವಿನಂತಿಸುತ್ತಿದ್ದೇವೆ.',
  'Small family housewarming dinner for 22 adult guests at home. Requesting a temporary one-day allowance (750 ml / 1 Full bottle); permanent caps stay unchanged.':
    'ಮನೆಯಲ್ಲಿ 22 ವಯಸ್ಕ ಅತಿಥಿಗಳಿಗಾಗಿ ಚಿಕ್ಕ ಕುಟುಂಬ ಗೃಹಪ್ರವೇಶ ಭೋಜನ. ತಾತ್ಕಾಲಿಕ 1-ದಿನದ ಮಿತಿ (750 ml / 1 ಫುಲ್ ಬಾಟಲಿ) ವಿನಂತಿಸಲಾಗಿದೆ; ಶಾಶ್ವತ ಮಿತಿಗಳು ಬದಲಾಗುವುದಿಲ್ಲ.',
  'All 3 proof checks verified by independent human reviewer (demo).':
    'ಸ್ವತಂತ್ರ ಮಾನವ ಪರಿಶೀಲಕರು (ಪ್ರದರ್ಶನ) ಎಲ್ಲಾ 3 ಪುರಾವೆಗಳನ್ನು ದೃಢೀಕರಿಸಿದ್ದಾರೆ.',
  'Please attach a clearer venue receipt matching the event date.':
    'ದಯವಿಟ್ಟು ಕಾರ್ಯಕ್ರಮದ ದಿನಾಂಕಕ್ಕೆ ಹೊಂದಿಕೆಯಾಗುವ ಸ್ಪಷ್ಟ ಸ್ಥಳದ ರಸೀದಿಯನ್ನು ಲಗತ್ತಿಸಿ.',
  'Request could not be verified with the submitted proofs.':
    'ಸಲ್ಲಿಸಿದ ಪುರಾವೆಗಳೊಂದಿಗೆ ವಿನಂತಿಯನ್ನು ಪರಿಶೀಲಿಸಲು ಸಾಧ್ಯವಾಗಲಿಲ್ಲ.',
  'Approval revoked by Govt / Excise Admin (demo).':
    'ಸರ್ಕಾರಿ / ಅಬಕಾರಿ ಆಡಳಿತದಿಂದ (ಪ್ರದರ್ಶನ) ಅನುಮೋದನೆಯನ್ನು ರದ್ದುಗೊಳಿಸಲಾಗಿದೆ.',
  'Verified invitation date.': 'ಆಹ್ವಾನ ಪತ್ರದ ದಿನಾಂಕ ದೃಢೀಕರಿಸಲಾಗಿದೆ.',

  // Audit log static summaries
  'Initialized fictional Karnataka/Bengaluru simulated dataset':
    'ಕಾಲ್ಪನಿಕ ಕರ್ನಾಟಕ/ಬೆಂಗಳೂರು ಸಿಮ್ಯುಲೇಟೆಡ್ ಡೇಟಾ ಸೆಟ್ ಸಿದ್ಧಪಡಿಸಲಾಗಿದೆ.',
  'Initialized fictional Karnataka/Bengaluru simulated demo data.':
    'ಕಾಲ್ಪನಿಕ ಕರ್ನಾಟಕ/ಬೆಂಗಳೂರು ಸಿಮ್ಯುಲೇಟೆಡ್ ಪ್ರದರ್ಶನ ಡೇಟಾವನ್ನು ಸಿದ್ಧಪಡಿಸಲಾಗಿದೆ.',
  'Citizen updated voluntary personal limit preferences':
    'ನಾಗರಿಕರು ಸ್ವಯಂಪ್ರೇರಿತ ವೈಯಕ್ತಿಕ ಮಿತಿ ಆದ್ಯತೆಗಳನ್ನು ನವೀಕರಿಸಿದ್ದಾರೆ.',
  'Citizen updated privacy and support prompt preferences':
    'ನಾಗರಿಕರು ಗೌಪ್ಯತೆ ಮತ್ತು ಬೆಂಬಲ ಸೂಚನಾ ಆದ್ಯತೆಗಳನ್ನು ನವೀಕರಿಸಿದ್ದಾರೆ.',
  'Purchase declined due to active demo policy limit or verification check':
    'ಸಕ್ರಿಯ ಪ್ರದರ್ಶನ ನೀತಿ ಮಿತಿ ಅಥವಾ ಪರಿಶೀಲನಾ ಕಾರಣದಿಂದ ಖರೀದಿಯನ್ನು ತಡೆಯಲಾಗಿದೆ.',
  'Reset simulated Support Directory and referral demo collections to initial seed state':
    'ಸಿಮ್ಯುಲೇಟೆಡ್ ಬೆಂಬಲ ಪಟ್ಟಿ ಮತ್ತು ಶಿಫಾರಸು ಪ್ರದರ್ಶನ ಡೇಟಾವನ್ನು ಆರಂಭಿಕ ಸ್ಥಿತಿಗೆ ಮರುಹೊಂದಿಸಲಾಗಿದೆ.',

  // Wellness recommendations why_shown
  'You are seeing this optional tip because recent simulated activity is above your earlier baseline.':
    'ಇತ್ತೀಚಿನ ಸಿಮ್ಯುಲೇಟೆಡ್ ಚಟುವಟಿಕೆಯು ನಿಮ್ಮ ಹಿಂದಿನ ಸರಾಸರಿಗಿಂತ ಹೆಚ್ಚಿರುವುದರಿಂದ ಈ ಐಚ್ಛಿಕ ಸಲಹೆ ತೋರಿಸಲಾಗುತ್ತಿದೆ.',
  'You are seeing this optional tip because recent visits have been more frequent than usual.':
    'ಇತ್ತೀಚಿನ ಭೇಟಿಗಳು ಸಾಮಾನ್ಯಕ್ಕಿಂತ ಹೆಚ್ಚಾಗಿರುವುದರಿಂದ ಈ ಐಚ್ಛಿಕ ಸಲಹೆ ತೋರಿಸಲಾಗುತ್ತಿದೆ.',
  'You are seeing this optional tip because most recent simulated purchases occurred on weekends.':
    'ಇತ್ತೀಚಿನ ಬಹುತೇಕ ಸಿಮ್ಯುಲೇಟೆಡ್ ಖರೀದಿಗಳು ವಾರಾಂತ್ಯದಲ್ಲಿ ನಡೆದಿರುವುದರಿಂದ ಈ ಐಚ್ಛಿಕ ಸಲಹೆ ತೋರಿಸಲಾಗುತ್ತಿದೆ.',
  'You are seeing this optional tip because you are close to a voluntary personal cap you chose.':
    'ನೀವು ಆಯ್ಕೆ ಮಾಡಿದ ಸ್ವಯಂಪ್ರೇರಿತ ವೈಯಕ್ತಿಕ ಮಿತಿಗೆ ಹತ್ತಿರದಲ್ಲಿರುವುದರಿಂದ ಈ ಐಚ್ಛಿಕ ಸಲಹೆ ತೋರಿಸಲಾಗುತ್ತಿದೆ.',
  'General optional wellness resource available to all citizens.':
    'ಎಲ್ಲಾ ನಾಗರಿಕರಿಗೆ ಲಭ್ಯವಿರುವ ಸಾಮಾನ್ಯ ಐಚ್ಛಿಕ ಕ್ಷೇಮ ಸಂಪನ್ಮೂಲ.',

  // Seeded Referral timeline, summaries, credentials & contacts
  'Anonymous support request created (zero identifying fields stored).':
    'ಅನಾಮಧೇಯ ಬೆಂಬಲ ವಿನಂತಿ ರಚಿಸಲಾಗಿದೆ (ಯಾವುದೇ ಗುರುತಿನ ವಿವರಗಳನ್ನು ಸಂಗ್ರಹಿಸಿಲ್ಲ).',
  'Confidential support request created with explicit callback consent.':
    'ಸ್ಪಷ್ಟ ಕರೆ-ಬ್ಯಾಕ್ ಸಮ್ಮತಿಯೊಂದಿಗೆ ಗೌಪ್ಯ ಬೆಂಬಲ ವಿನಂತಿ ರಚಿಸಲಾಗಿದೆ.',
  'Public health coordinator acknowledged your request.':
    'ಸಾರ್ವಜನಿಕ ಆರೋಗ್ಯ ಸಂಯೋಜಕರು ನಿಮ್ಮ ವಿನಂತಿಯನ್ನು ಸ್ವೀಕರಿಸಿದ್ದಾರೆ.',
  'Support resources and guidance are being coordinated for this request.':
    'ಈ ವಿನಂತಿಗಾಗಿ ಬೆಂಬಲ ಸಂಪನ್ಮೂಲಗಳು ಮತ್ತು ಮಾರ್ಗದರ್ಶನವನ್ನು ಸಂಯೋಜಿಸಲಾಗುತ್ತಿದೆ.',
  'Guidance details shared on this private timeline. Please confirm whether support was received.':
    'ಈ ಖಾಸಗಿ ಸಮಯರೇಖೆಯಲ್ಲಿ ಮಾರ್ಗದರ್ಶನದ ವಿವರಗಳನ್ನು ಹಂಚಿಕೊಳ್ಳಲಾಗಿದೆ. ಬೆಂಬಲ ದೊರೆತಿದೆಯೇ ಎಂದು ದಯವಿಟ್ಟು ದೃಢೀಕರಿಸಿ.',
  'Requested additional follow-up information (fictional seeded note).':
    'ಹೆಚ್ಚುವರಿ ಅನುಸರಣಾ ಮಾಹಿತಿಯನ್ನು ವಿನಂತಿಸಲಾಗಿದೆ (ಕಾಲ್ಪನಿಕ ಪ್ರದರ್ಶನ ಟಿಪ್ಪಣಿ).',
  'Citizen confirmed support was received.':
    'ಬೆಂಬಲ ಸ್ವೀಕರಿಸಿರುವುದನ್ನು ನಾಗರಿಕರು ದೃಢೀಕರಿಸಿದ್ದಾರೆ.',
  'Request closed after confirmation. You may reopen by submitting a new voluntary request anytime.':
    'ದೃಢೀಕರಣದ ನಂತರ ವಿನಂತಿಯನ್ನು ಮುಕ್ತಾಯಗೊಳಿಸಲಾಗಿದೆ. ನೀವು ಯಾವಾಗ ಬೇಕಾದರೂ ಹೊಸ ಸ್ವಯಂಪ್ರೇರಿತ ವಿನಂತಿ ಸಲ್ಲಿಸಬಹುದು.',
  'Optional feedback submitted.': 'ಐಚ್ಛಿಕ ಪ್ರತಿಕ್ರಿಯೆ ಸಲ್ಲಿಸಲಾಗಿದೆ.',
  'Confidential contact details were automatically deleted upon withdrawal.':
    'ವಿನಂತಿಯನ್ನು ಹಿಂತೆಗೆದುಕೊಂಡ ನಂತರ ಗೌಪ್ಯ ಸಂಪರ್ಕ ವಿವರಗಳನ್ನು ಸ್ವಯಂಚಾಲಿತವಾಗಿ ಅಳಿಸಲಾಗಿದೆ.',
  'Voluntarily provided contact information was deleted at the requester’s choice.':
    'ವಿನಂತಿದಾರರ ಆಯ್ಕೆಯಂತೆ ಸ್ವಯಂಪ್ರೇರಿತವಾಗಿ ನೀಡಿದ್ದ ಸಂಪರ್ಕ ವಿವರಗಳನ್ನು ಅಳಿಸಲಾಗಿದೆ.',
  'Looking for practical moderation tips (fictional demo request).':
    'ಪ್ರಾಯೋಗಿಕ ಮಿತಬಳಕೆ ಸಲಹೆಗಳಿಗಾಗಿ ವಿನಂತಿ (ಕಾಲ್ಪನಿಕ ಪ್ರದರ್ಶನ ವಿನಂತಿ).',
  'You can reach the fictional demo helpline (1800-000-0101) any evening for a brief confidential chat. Please confirm below once you receive support.':
    'ಸಂಕ್ಷಿಪ್ತ ಗೌಪ್ಯ ಸಂವಾದಕ್ಕಾಗಿ ನೀವು ಯಾವುದೇ ಸಂಜೆ ಕಾಲ್ಪನಿಕ ಪ್ರದರ್ಶನ ಸಹಾಯವಾಣಿ (1800-000-0101) ಗೆ ಕರೆ ಮಾಡಬಹುದು. ಬೆಂಬಲ ದೊರೆತ ನಂತರ ಕೆಳಗೆ ದೃಢೀಕರಿಸಿ.',
  'Interested in a short optional check-in session (fictional demo request).':
    'ಸಂಕ್ಷಿಪ್ತ ಐಚ್ಛಿಕ ಕ್ಷೇಮ ಸಮಾಲೋಚನೆ ಅವಧಿಯ ಬಗ್ಗೆ ಆಸಕ್ತಿ (ಕಾಲ್ಪನಿಕ ಪ್ರದರ್ಶನ ವಿನಂತಿ).',
  'We have noted your preferred evening slot and will confirm timing shortly.':
    'ನಿಮ್ಮ ಆದ್ಯತೆಯ ಸಂಜೆ ಸಮಯವನ್ನು ದಾಖಲಿಸಿಕೊಂಡಿದ್ದೇವೆ ಮತ್ತು ಶೀಘ್ರದಲ್ಲೇ ದೃಢೀಕರಿಸುತ್ತೇವೆ.',
  'Fictional seeded anonymous request (awaiting citizen confirmation & optional feedback).':
    'ಕಾಲ್ಪನಿಕ ಅನಾಮಧೇಯ ವಿನಂತಿ (ನಾಗರಿಕರ ದೃಢೀಕರಣ ಮತ್ತು ಐಚ್ಛಿಕ ಪ್ರತಿಕ್ರಿಯೆಗೆ ಕಾಯುತ್ತಿದೆ).',
  'Fictional seeded confidential request (in progress; test follow-up & contact deletion).':
    'ಕಾಲ್ಪನಿಕ ಗೌಪ್ಯ ವಿನಂತಿ (ಪ್ರಗತಿಯಲ್ಲಿದೆ; ಅನುಸರಣೆ ಮತ್ತು ಸಂಪರ್ಕ ಅಳಿಸುವಿಕೆ ಪರೀಕ್ಷಿಸಿ).',
  'Demo Resident B (Fictional)': 'ಪ್ರದರ್ಶನ ನಿವಾಸಿ B (ಕಾಲ್ಪನಿಕ)',
  'Weekdays 6–8 PM': 'ವಾರದ ದಿನಗಳು 6–8 PM',
  'Afternoons (fictional)': 'ಮಧ್ಯಾಹ್ನದ ಸಮಯ (ಕಾಲ್ಪನಿಕ)',
  'Archived Demo Service': 'ಆರ್ಕೈವ್ ಮಾಡಿದ ಪ್ರದರ್ಶನ ಸೇವೆ',
  'Not Provided': 'ನೀಡಿಲ್ಲ',

  // Eligibility / policy errors / privacy notes
  'Simulated age verification is incomplete.': 'ಸಿಮ್ಯುಲೇಟೆಡ್ ವಯಸ್ಸಿನ ಪರಿಶೀಲನೆ ಅಪೂರ್ಣವಾಗಿದೆ.',
  'Eligible within active demo policy limits.': 'ಸಕ್ರಿಯ ಪ್ರದರ್ಶನ ನೀತಿ ಮಿತಿಗಳ ಒಳಗೆ ಅರ್ಹರಾಗಿದ್ದಾರೆ.',
  'Individual cross-shop purchase history is intentionally withheld.':
    'ವೈಯಕ್ತಿಕ ಅಂತರ-ಮಳಿಗೆ ಖರೀದಿ ಇತಿಹಾಸವನ್ನು ಗೌಪ್ಯತೆಗಾಗಿ ಉದ್ದೇಶಪೂರ್ವಕವಾಗಿ ಮರೆಮಾಡಲಾಗಿದೆ.',
  'Referral / Request Counts (NOT distinct citizens)':
    'ಶಿಫಾರಸು / ವಿನಂತಿಗಳ ಎಣಿಕೆ (ಪ್ರತ್ಯೇಕ ನಾಗರಿಕರಲ್ಲ)',
  'Voluntary and confidential (fictional demo service).':
    'ಸ್ವಯಂಪ್ರೇರಿತ ಮತ್ತು ಗೌಪ್ಯ (ಕಾಲ್ಪನಿಕ ಪ್ರದರ್ಶನ ಸೇವೆ).',
  'Voluntary and confidential (demo).': 'ಸ್ವಯಂಪ್ರೇರಿತ ಮತ್ತು ಗೌಪ್ಯ (ಪ್ರದರ್ಶನ).',
  'By appointment (demo)': 'ಪೂರ್ವನಿಗದಿಯಂತೆ (ಪ್ರದರ್ಶನ)',
  'Simulated Counter Time': 'ಸಿಮ್ಯುಲೇಟೆಡ್ ಕೌಂಟರ್ ಸಮಯ',
  'All policy limits must be greater than zero.': 'ಎಲ್ಲಾ ನೀತಿ ಮಿತಿಗಳು ಶೂನ್ಯಕ್ಕಿಂತ ಹೆಚ್ಚಿರಬೇಕು.',
  'Daily limit cannot exceed weekly limit.': 'ದೈನಂದಿನ ಮಿತಿ ಸಾಪ್ತಾಹಿಕ ಮಿತಿಯನ್ನು ಮೀರಬಾರದು.',
  'Weekly limit cannot exceed monthly limit.': 'ಸಾಪ್ತಾಹಿಕ ಮಿತಿ ಮಾಸಿಕ ಮಿತಿಯನ್ನು ಮೀರಬಾರದು.',
  'A brief reason is required when changing demo policy settings.':
    'ಪ್ರದರ್ಶನ ನೀತಿ ಸೆಟ್ಟಿಂಗ್‌ಗಳನ್ನು ಬದಲಾಯಿಸುವಾಗ ಸಂಕ್ಷಿಪ್ತ ಕಾರಣ ಅಗತ್ಯವಿದೆ.',
  'These common purchase limits are fictional, illustrative hackathon demo policy defaults. They are NOT medically recommended or legally established limits, and they are never based on income, BPL/APL status, or social background.':
    'ಈ ಸಾಮಾನ್ಯ ಖರೀದಿ ಮಿತಿಗಳು ಕಾಲ್ಪನಿಕ, ಮಾದರಿ ಪ್ರದರ್ಶನ ನೀತಿ ಪೂರ್ವನಿಗದಿಗಳಾಗಿವೆ. ಇವು ವೈದ್ಯಕೀಯವಾಗಿ ಶಿಫಾರಸು ಮಾಡಿದ ಅಥವಾ ಕಾನೂನುಬದ್ಧ ಮಿತಿಗಳಲ್ಲ, ಮತ್ತು ಆದಾಯ, BPL/APL ಸ್ಥಿತಿ ಅಥವಾ ಸಾಮಾಜಿಕ ಹಿನ್ನೆಲೆಯನ್ನು ಎಂದಿಗೂ ಆಧರಿಸಿಲ್ಲ.',
  'Showing active Demo Verified fictional services only. These are NOT real certified healthcare services.':
    'ಕೇವಲ ಸಕ್ರಿಯ "ಪ್ರದರ್ಶನ ದೃಢೀಕೃತ" ಕಾಲ್ಪನಿಕ ಸೇವೆಗಳನ್ನು ಮಾತ್ರ ತೋರಿಸಲಾಗುತ್ತಿದೆ. ಇವು ನಿಜವಾದ ಪ್ರಮಾಣೀಕೃತ ಆರೋಗ್ಯ ಸೇವೆಗಳಲ್ಲ.',
  'Simulated demo directory. Demo Verified status applies strictly within this fictional prototype.':
    'ಸಿಮ್ಯುಲೇಟೆಡ್ ಪ್ರದರ್ಶನ ಪಟ್ಟಿ. "ಪ್ರದರ್ಶನ ದೃಢೀಕೃತ" ಸ್ಥಿತಿಯು ಕೇವಲ ಈ ಕಾಲ್ಪನಿಕ ಮಾದರಿಗೆ ಮಾತ್ರ ಅನ್ವಯಿಸುತ್ತದೆ.',
  // OVSE verification log notes
  '21+ confirmed in RAM; photo & DOB discarded (0 bytes stored).':
    'RAM ನಲ್ಲಿ 21+ ದೃಢೀಕರಿಸಲಾಗಿದೆ; ಫೋಟೋ ಮತ್ತು ಜನ್ಮ ದಿನಾಂಕವನ್ನು ತಕ್ಷಣ ಅಳಿಸಲಾಗಿದೆ (0 ಬೈಟ್ಸ್ ಸಂಗ್ರಹ).',
  'Selective-disclosure credential reported Under 21; sale blocked.':
    'ಆಯ್ದ-ಮಾಹಿತಿ ಗುರುತಿನ ಚೀಟಿಯಲ್ಲಿ 21 ಕ್ಕಿಂತ ಕಡಿಮೆ ವಯಸ್ಸು ವರದಿಯಾಗಿದೆ; ಮಾರಾಟವನ್ನು ನಿರ್ಬಂಧಿಸಲಾಗಿದೆ.',
  'Signed Secure QR validated offline; unified token resolved in RAM.':
    'ಸಹಿ ಮಾಡಿದ ಸೆಕ್ಯೂರ್ QR ಅನ್ನು ಆಫ್‌ಲೈನ್‌ನಲ್ಲಿ ದೃಢೀಕರಿಸಲಾಗಿದೆ; RAM ನಲ್ಲಿ ಏಕೀಕೃತ ಟೋಕನ್ ಪಡೆಯಲಾಗಿದೆ.',
  'Presentation spoof suspected in RAM; frame discarded immediately.':
    'RAM ನಲ್ಲಿ ಸ್ಪೂಫ್ ಶಂಕೆ ಪತ್ತೆಯಾಗಿದೆ; ಫ್ರೇಮ್ ಅನ್ನು ತಕ್ಷಣ ಅಳಿಸಲಾಗಿದೆ.',
  'Visual age check logged (Driving License); quota not unified.':
    'ದೃಶ್ಯ ವಯಸ್ಸಿನ ಪರಿಶೀಲನೆ ದಾಖಲಾಗಿದೆ (ಚಾಲನಾ ಪರವಾನಗಿ); ಕೋಟಾ ಏಕೀಕೃತವಾಗಿಲ್ಲ.',
  'Dim lighting detected during face match; clerk instructed to retry.':
    'ಮುಖ ಹೊಂದಾಣಿಕೆಯ ವೇಳೆ ಮಂದ ಬೆಳಕು ಪತ್ತೆಯಾಗಿದೆ; ಮರುಪ್ರಯತ್ನಿಸುವಂತೆ ಸಿಬ್ಬಂದಿಗೆ ಸೂಚಿಸಲಾಗಿದೆ.',
  'No valid credential presented; terminal remained locked.':
    'ಮಾನ್ಯ ಗುರುತಿನ ಚೀಟಿ ನೀಡಿಲ್ಲ; ಟರ್ಮಿನಲ್ ಲಾಕ್ ಆಗಿಯೇ ಉಳಿದಿದೆ.',
  'Offline Secure QR matched in RAM (0 bytes retained).':
    'ಆಫ್‌ಲೈನ್ ಸೆಕ್ಯೂರ್ QR ಅನ್ನು RAM ನಲ್ಲಿ ಹೊಂದಿಸಲಾಗಿದೆ (0 ಬೈಟ್ಸ್ ಸಂಗ್ರಹ).',
  'Zero-storage verification event recorded.':
    'ಶೂನ್ಯ-ಸಂಗ್ರಹ ಪರಿಶೀಲನಾ ಘಟನೆ ದಾಖಲಾಗಿದೆ.',
  'No phone or valid physical credential presented — terminal locked.':
    'ಫೋನ್ ಅಥವಾ ಮಾನ್ಯ ಭೌತಿಕ ಗುರುತಿನ ಚೀಟಿ ನೀಡಿಲ್ಲ — ಟರ್ಮಿನಲ್ ಲಾಕ್ ಆಗಿದೆ.',
  'Selective-disclosure check reported Under 21; sale blocked immediately.':
    'ಆಯ್ದ-ಮಾಹಿತಿ ಪರಿಶೀಲನೆಯಲ್ಲಿ 21 ವರ್ಷಕ್ಕಿಂತ ಕಡಿಮೆ ವಯಸ್ಸು ಪತ್ತೆಯಾಗಿದೆ; ಮಾರಾಟ ತಕ್ಷಣ ನಿರ್ಬಂಧಿಸಲಾಗಿದೆ.',
  'Face mismatch / presentation spoof suspected in RAM; frame purged.':
    'RAM ನಲ್ಲಿ ಮುಖ ಹೊಂದಿಕೆಯಾಗಿಲ್ಲ / ಸ್ಪೂಫ್ ಶಂಕೆ; ಫ್ರೇಮ್ ಅಳಿಸಲಾಗಿದೆ.',
  'In-memory 1:1 live face match passed; signed photo & DOB discarded (0 bytes stored).':
    'ಮೆಮೊರಿ-ಮಾತ್ರ 1:1 ಲೈವ್ ಮುಖ ಹೊಂದಾಣಿಕೆ ಯಶಸ್ವಿ; ಸಹಿ ಮಾಡಿದ ಫೋಟೋ ಮತ್ತು ಜನ್ಮ ದಿನಾಂಕ ಅಳಿಸಲಾಗಿದೆ (0 ಬೈಟ್ಸ್ ಸಂಗ್ರಹ).',
  'Visual check passed on physical Driving License (0 bytes retained).':
    'ಭೌತಿಕ ಚಾಲನಾ ಪರವಾನಗಿಯಲ್ಲಿ ದೃಶ್ಯ ಪರಿಶೀಲನೆ ಯಶಸ್ವಿ (0 ಬೈಟ್ಸ್ ಸಂಗ್ರಹ).',
  'Printed Secure QR signature verified offline (0 bytes retained).':
    'ಪ್ರಿಂಟ್ ಮಾಡಿದ ಸೆಕ್ಯೂರ್ QR ಸಹಿ ಆಫ್‌ಲೈನ್‌ನಲ್ಲಿ ದೃಢೀಕರಿಸಲಾಗಿದೆ (0 ಬೈಟ್ಸ್ ಸಂಗ್ರಹ).',
  'Dim lighting caused low match confidence; retry or switch to backup ID.':
    'ಮಂದ ಬೆಳಕಿನಿಂದ ಹೊಂದಾಣಿಕೆ ಸ್ಪಷ್ಟತೆ ಕಡಿಮೆಯಾಗಿದೆ; ಮರುಪ್ರಯತ್ನಿಸಿ ಅಥವಾ ಬ್ಯಾಕಪ್ ID ಗೆ ಬದಲಾಯಿಸಿ.',
};

const SUPPORT_RESOURCE_KN: Record<string, string> = {
  // Titles
  'Bengaluru Wellness Helpline (Illustrative Demo)': 'ಬೆಂಗಳೂರು ಕ್ಷೇಮ ಸಹಾಯವಾಣಿ (ಮಾದರಿ ಪ್ರದರ್ಶನ)',
  'Indiranagar Mindful Habits Clinic (Demo)': 'ಇಂದಿರಾನಗರ ಮೈಂಡ್‌ಫುಲ್ ಹ್ಯಾಬಿಟ್ಸ್ ಕ್ಲಿನಿಕ್ (ಪ್ರದರ್ಶನ)',
  'Peer Support Circle — Koramangala (Demo)': 'ಸಹಚರ ಬೆಂಬಲ ವೃತ್ತ — ಕೋರಮಂಗಲ (ಪ್ರದರ್ಶನ)',
  'Mysuru Community Care Desk (Demo)': 'ಮೈಸೂರು ಸಮುದಾಯ ಆರೈಕೆ ಕೇಂದ್ರ (ಪ್ರದರ್ಶನ)',
  'Digital Self-Limit & Reflection Guide (Demo)': 'ಡಿಜಿಟಲ್ ಸ್ವಯಂ-ಮಿತಿ ಮತ್ತು ಆತ್ಮಾವಲೋಕನ ಮಾರ್ಗದರ್ಶಿ (ಪ್ರದರ್ಶನ)',
  'Whitefield De-Addiction Outreach Unit (Pending Demo Verification)':
    'ವೈಟ್‌ಫೀಲ್ಡ್ ವ್ಯಸನ-ಮುಕ್ತಿ ಸಂಪರ್ಕ ಘಟಕ (ಪರಿಶೀಲನೆ ಬಾಕಿ)',
  'Legacy Hubballi Pilot Helpline (Inactive Demo)': 'ಹುಬ್ಬಳ್ಳಿ ಹಳೆಯ ಪ್ರಾಯೋಗಿಕ ಸಹಾಯವಾಣಿ (ನಿಷ್ಕ್ರಿಯ ಪ್ರದರ್ಶನ)',
  'Archived Demo Service': 'ಆರ್ಕೈವ್ ಮಾಡಿದ ಪ್ರದರ್ಶನ ಸೇವೆ',
  // Descriptions
  'Confidential, non-judgmental conversation and guidance available 24/7.':
    '24/7 ಲಭ್ಯವಿರುವ ಗೌಪ್ಯ, ನಿರ್ಣಯ-ರಹಿತ ಸಂವಾದ ಮತ್ತು ಮಾರ್ಗದರ್ಶನ.',
  'Optional short-session wellness counselling for residents exploring healthier routines.':
    'ಆರೋಗ್ಯಕರ ದಿನಚರಿ ಬಯಸುವ ನಿವಾಸಿಗಳಿಗೆ ಐಚ್ಛಿಕ ಕಿರು-ಅವಧಿಯ ಕ್ಷೇಮ ಸಮಾಲೋಚನೆ.',
  'Friendly, confidential weekly community check-in groups led by trained peers.':
    'ತರಬೇತಿ ಪಡೆದ ಸಹಚರರಿಂದ ನಡೆಸಲ್ಪಡುವ ಸ್ನೇಹಪರ, ಗೌಪ್ಯ ವಾರದ ಸಮುದಾಯ ಬೆಂಬಲ ಗುಂಪುಗಳು.',
  'Free voluntary wellness information and referral navigation for Mysuru residents.':
    'ಮೈಸೂರು ನಿವಾಸಿಗಳಿಗೆ ಉಚಿತ ಸ್ವಯಂಪ್ರೇರಿತ ಕ್ಷೇಮ ಮಾಹಿತಿ ಮತ್ತು ಶಿಫಾರಸು ಮಾರ್ಗದರ್ಶನ.',
  'Simple self-guided tips for setting voluntary purchase caps and tracking monthly habits.':
    'ಸ್ವಯಂಪ್ರೇರಿತ ಖರೀದಿ ಮಿತಿಗಳನ್ನು ಹೊಂದಿಸಲು ಮತ್ತು ಮಾಸಿಕ ಅಭ್ಯಾಸಗಳನ್ನು ಗಮನಿಸಲು ಸರಳ ಸ್ವಯಂ-ಮಾರ್ಗದರ್ಶಿ ಸಲಹೆಗಳು.',
  'Newly submitted community support clinic awaiting healthcare directory verification.':
    'ಆರೋಗ್ಯ ಪಟ್ಟಿ ದೃಢೀಕರಣಕ್ಕಾಗಿ ಕಾಯುತ್ತಿರುವ ಹೊಸದಾಗಿ ಸಲ್ಲಿಸಿದ ಸಮುದಾಯ ಬೆಂಬಲ ಕ್ಲಿನಿಕ್.',
  'Deactivated pilot line retained only for historical directory audit visibility.':
    'ಐತಿಹಾಸಿಕ ಲೆಕ್ಕಪರಿಶೋಧನಾ ದಾಖಲೆಗಾಗಿ ಮಾತ್ರ ಉಳಿಸಿಕೊಂಡಿರುವ ನಿಷ್ಕ್ರಿಯ ಪ್ರಾಯೋಗಿಕ ಸಹಾಯವಾಣಿ.',
  // Contact info
  'Demo Toll-Free: 1800-000-0101 (fictional)': 'ಪ್ರದರ್ಶನ ಟೋಲ್-ಫ್ರೀ: 1800-000-0101 (ಕಾಲ್ಪನಿಕ)',
  'demo.clinic.indiranagar@civitrack.local (fictional)':
    'demo.clinic.indiranagar@civitrack.local (ಕಾಲ್ಪನಿಕ)',
  'Every Saturday, 10:00 AM (fictional demo venue)':
    'ಪ್ರತಿ ಶನಿವಾರ, 10:00 AM (ಕಾಲ್ಪನಿಕ ಪ್ರದರ್ಶನ ಸ್ಥಳ)',
  'Demo Helpline: 1800-000-0202 (fictional)': 'ಪ್ರದರ್ಶನ ಸಹಾಯವಾಣಿ: 1800-000-0202 (ಕಾಲ್ಪನಿಕ)',
  'Self-guided digital resource (available directly in Citizen Wellness Tips).':
    'ಸ್ವಯಂ-ಮಾರ್ಗದರ್ಶಿತ ಡಿಜಿಟಲ್ ಸಂಪನ್ಮೂಲ (ನಾಗರಿಕ ಕ್ಷೇಮ ಸಲಹೆಗಳಲ್ಲಿ ನೇರವಾಗಿ ಲಭ್ಯವಿದೆ).',
  'demo.outreach.wf@civitrack.local (fictional)':
    'demo.outreach.wf@civitrack.local (ಕಾಲ್ಪನಿಕ)',
  'Demo Line Archived: 1800-000-0999 (fictional)':
    'ಆರ್ಕೈವ್ ಮಾಡಿದ ಪ್ರದರ್ಶನ ಸಹಾಯವಾಣಿ: 1800-000-0999 (ಕಾಲ್ಪನಿಕ)',
  // Hours
  '24/7': '24/7 (ಯಾವಾಗಲೂ ಲಭ್ಯ)',
  'Mon–Sat, 10:00 AM – 7:00 PM': 'ಸೋಮ–ಶನಿ, 10:00 AM – 7:00 PM',
  'Saturdays, 10:00 AM – 12:00 PM': 'ಶನಿವಾರಗಳಂದು, 10:00 AM – 12:00 PM',
  'Mon–Sat, 9:00 AM – 6:00 PM': 'ಸೋಮ–ಶನಿ, 9:00 AM – 6:00 PM',
  'Mon–Fri, 10:00 AM – 5:00 PM': 'ಸೋಮ–ಶುಕ್ರ, 10:00 AM – 5:00 PM',
  'Always available': 'ಯಾವಾಗಲೂ ಲಭ್ಯ',
  Discontinued: 'ಸ್ಥಗಿತಗೊಳಿಸಲಾಗಿದೆ',
  'By appointment (demo)': 'ಪೂರ್ವನಿಗದಿಯಂತೆ (ಪ್ರದರ್ಶನ)',
  // Eligibility
  'Open to all adults; voluntary and confidential.':
    'ಎಲ್ಲಾ ವಯಸ್ಕರಿಗೆ ಮುಕ್ತವಾಗಿದೆ; ಸ್ವಯಂಪ್ರೇರಿತ ಮತ್ತು ಗೌಪ್ಯ.',
  'Voluntary booking; no purchase records required.':
    'ಸ್ವಯಂಪ್ರೇರಿತ ಬುಕಿಂಗ್; ಯಾವುದೇ ಖರೀದಿ ದಾಖಲೆಗಳು ಅಗತ್ಯವಿಲ್ಲ.',
  'Drop-in friendly; first names or aliases only.':
    'ನೇರ ಭೇಟಿಗೆ ಅನುಕೂಲಕರ; ಮೊದಲ ಹೆಸರು ಅಥವಾ ಅಡ್ಡಹೆಸರು ಸಾಕು.',
  'Open to adults and family members seeking info.':
    'ಮಾಹಿತಿ ಬಯಸುವ ವಯಸ್ಕರು ಮತ್ತು ಕುಟುಂಬ ಸದಸ್ಯರಿಗೆ ಮುಕ್ತವಾಗಿದೆ.',
  'Self-paced; completely private.': 'ಸ್ವಂತ ವೇಗದಲ್ಲಿ; ಸಂಪೂರ್ಣವಾಗಿ ಖಾಸಗಿ.',
  'Pending review by authorised healthcare team.':
    'ಅಧಿಕೃತ ಆರೋಗ್ಯ ತಂಡದ ಪರಿಶೀಲನೆ ಬಾಕಿ ಇದೆ.',
  'Inactive — does not accept new referrals.':
    'ನಿಷ್ಕ್ರಿಯ — ಹೊಸ ಶಿಫಾರಸುಗಳನ್ನು ಸ್ವೀಕರಿಸುವುದಿಲ್ಲ.',
  // Languages
  English: 'ಇಂಗ್ಲಿಷ್',
  Kannada: 'ಕನ್ನಡ',
  Hindi: 'ಹಿಂದಿ',
  Tamil: 'ತಮಿಳು',
  Telugu: 'ತೆಲುಗು',
};

const SHOP_MAP_KN: Record<string, string> = {
  'Indiranagar Heritage Spirits (Demo)': 'ಇಂದಿರಾನಗರ ಹೆರಿಟೇಜ್ ಸ್ಪಿರಿಟ್ಸ್ (ಪ್ರದರ್ಶನ)',
  'Koramangala Civic Retail (Demo)': 'ಕೋರಮಂಗಲ ಸಿವಿಕ್ ರಿಟೇಲ್ (ಪ್ರದರ್ಶನ)',
  'Whitefield Lakeview Beverages (Demo)': 'ವೈಟ್‌ಫೀಲ್ಡ್ ಲೇಕ್‌ವ್ಯೂ ಬಿವರೇಜಸ್ (ಪ್ರದರ್ಶನ)',
  'Jayanagar South Depot (Demo)': 'ಜಯನಗರ ಸೌತ್ ಡಿಪೋ (ಪ್ರದರ್ಶನ)',
  'Malleshwaram North Store (Demo)': 'ಮಲ್ಲೇಶ್ವರಂ ನಾರ್ತ್ ಸ್ಟೋರ್ (ಪ್ರದರ್ಶನ)',
  'HSR Sector 2 Outlet (Demo)': 'ಎಚ್‌ಎಸ್‌ಆರ್ ಸೆಕ್ಟರ್ 2 ಮಳಿಗೆ (ಪ್ರದರ್ಶನ)',
  'Mysuru Royal Circle Mart (Demo)': 'ಮೈಸೂರು ರಾಯಲ್ ಸರ್ಕಲ್ ಮಾರ್ಟ್ (ಪ್ರದರ್ಶನ)',
  'Mangaluru Coast Beverages (Demo)': 'ಮಂಗಳೂರು ಕೋಸ್ಟ್ ಬಿವರೇಜಸ್ (ಪ್ರದರ್ಶನ)',
  'Hubballi Central Depot (Demo)': 'ಹುಬ್ಬಳ್ಳಿ ಸೆಂಟ್ರಲ್ ಡಿಪೋ (ಪ್ರದರ್ಶನ)',
  'Belagavi Fort Retail (Demo)': 'ಬೆಳಗಾವಿ ಫೋರ್ಟ್ ರಿಟೇಲ್ (ಪ್ರದರ್ಶನ)',
};

function knZone(z: string): string {
  const clean = z.trim();
  if (clean.includes(', Bengaluru')) {
    const base = clean.replace(', Bengaluru', '').trim();
    return `${ZONE_MAP_KN[base] || base}, ಬೆಂಗಳೂರು`;
  }
  return ZONE_MAP_KN[clean] || clean;
}

function knDistrict(d: string): string {
  return DISTRICT_MAP_KN[d.trim()] || d.trim();
}

function knStatus(s: string): string {
  const clean = s.trim();
  return STATUS_WORD_KN[clean] || STATUS_WORD_KN[clean.toLowerCase()] || clean.replace(/_/g, ' ');
}

function knRole(r: string): string {
  const clean = r.trim();
  return ROLE_MAP_KN[clean] || clean;
}

function knPackInline(text: string): string {
  return text
    .replace(/\bMild Beer\b/gi, 'ಮೈಲ್ಡ್ ಬಿಯರ್')
    .replace(/\bStrong Beer\b/gi, 'ಸ್ಟ್ರಾಂಗ್ ಬಿಯರ್')
    .replace(/\bSpirits\b/gi, 'ಸ್ಪಿರಿಟ್ಸ್')
    .replace(/\bWine\b/gi, 'ವೈನ್')
    .replace(/\bnip\b/gi, 'ನಿಪ್')
    .replace(/\bQuarter\b/gi, 'ಕ್ವಾರ್ಟರ್')
    .replace(/\bHalf\b/gi, 'ಹಾಫ್')
    .replace(/\bFull bottle(s?)\b/gi, (_, s) => (s ? 'ಫುಲ್ ಬಾಟಲಿಗಳು' : 'ಫುಲ್ ಬಾಟಲಿ'))
    .replace(/\bCan\b/gi, 'ಕ್ಯಾನ್')
    .replace(/\bBottle\b/gi, 'ಬಾಟಲಿ')
    .replace(/\bml spirits eq\./gi, 'ml ಸ್ಪಿರಿಟ್ಸ್ ಸಮಾನ')
    .replace(/\bml eq\./gi, 'ml ಸಮಾನ');
}

function knDayPart(part: string): string {
  switch (part.toLowerCase()) {
    case 'morning':
      return 'ಬೆಳಿಗ್ಗೆ';
    case 'afternoon':
      return 'ಮಧ್ಯಾಹ್ನ';
    case 'evening':
      return 'ಸಂಜೆ';
    case 'night':
    case 'late-night':
      return 'ರಾತ್ರಿ';
    default:
      return part;
  }
}

export function localizeAuditAction(action: string | null | undefined, lang: LanguageCode): string {
  const raw = String(action || '').trim();
  if (!raw) return '—';
  if (lang !== 'kn') return raw;
  return AUDIT_ACTION_KN[raw] || raw;
}

export function localizeShopName(name: string | null | undefined, lang: LanguageCode): string {
  const raw = String(name || '').trim();
  if (!raw) return '—';
  if (lang !== 'kn') return raw;
  if (SHOP_MAP_KN[raw]) return SHOP_MAP_KN[raw];
  return raw;
}

export function localizeSupportResource(text: string | null | undefined, lang: LanguageCode): string {
  const raw = String(text || '').trim();
  if (!raw || lang !== 'kn') return raw;
  return SUPPORT_RESOURCE_KN[raw] || EXACT_SENTENCES_KN[raw] || raw;
}

export function localizeWaitDays(days: number | null | undefined, lang: LanguageCode): string {
  const d = Number(days ?? 0);
  if (lang === 'kn') {
    return `${d} ದಿನಗಳಿಂದ ಕಾಯುತ್ತಿದೆ`;
  }
  return `Waiting ${d}d`;
}

/**
 * Full-sentence template matcher for EVERY dynamic / seeded English message
 * returned from the backend or EventRequestsContext.
 * Returns a complete, natural Kannada sentence or leaves unrecognized text intact.
 */
export function localizeRecordText(
  text: string | null | undefined,
  lang: LanguageCode
): string {
  const raw = String(text || '').trim();
  if (!raw || lang !== 'kn') return raw;

  // 1. Exact sentence dictionary
  if (EXACT_SENTENCES_KN[raw]) return EXACT_SENTENCES_KN[raw];
  if (SUPPORT_RESOURCE_KN[raw]) return SUPPORT_RESOURCE_KN[raw];
  if (SHOP_MAP_KN[raw]) return SHOP_MAP_KN[raw];

  let m: RegExpMatchArray | null;

  // 2. Risk Alert summaries (seeded + dynamic ml.js)
  m = raw.match(
    /^Flagged for human review:\s*([\d,.]+\s*ml)\s+spirits eq\.\s*\(([^)]+)\)\s*purchased at\s*([^,]+),\s*higher than this account's simulated historical baseline\.$/i
  );
  if (m) {
    return `ಮಾನವ ಪರಿಶೀಲನೆಗೆ ಗುರುತಿಸಲಾಗಿದೆ: ${m[3].trim()} ಕ್ಕೆ ${m[1]} ಸ್ಪಿರಿಟ್ಸ್ ಸಮಾನ (${knPackInline(m[2])}) ಖರೀದಿಸಲಾಗಿದೆ — ಇದು ಈ ಖಾತೆಯ ಸಿಮ್ಯುಲೇಟೆಡ್ ಹಿಂದಿನ ಸರಾಸರಿಗಿಂತ ಹೆಚ್ಚಾಗಿದೆ.`;
  }

  m = raw.match(
    /^Flagged for human review:\s*two purchases occurred at outlets\s*~?([\d.]+\s*km)\s*apart within\s*(\d+)\s*minutes\.$/i
  );
  if (m) {
    return `ಮಾನವ ಪರಿಶೀಲನೆಗೆ ಗುರುತಿಸಲಾಗಿದೆ: ${m[2]} ನಿಮಿಷಗಳ ಒಳಗೆ ~${m[1]} ದೂರದ ಎರಡು ಮಳಿಗೆಗಳಲ್ಲಿ ಖರೀದಿಗಳು ನಡೆದಿವೆ.`;
  }

  m = raw.match(/^Flagged for human review \(rule-based\):\s*(.+)\.$/i);
  if (m) {
    const clauses = m[1].split(/;\s*/).map((part) => {
      const c1 = part.match(
        /^two purchases occurred\s*~?([\d.]+\s*km)\s*apart within\s*(\d+)\s*minutes$/i
      );
      if (c1) return `${c1[2]} ನಿಮಿಷಗಳ ಒಳಗೆ ~${c1[1]} ದೂರದಲ್ಲಿ ಎರಡು ಖರೀದಿಗಳು ನಡೆದಿವೆ`;
      const c2 = part.match(
        /^purchases occurred across different districts\s*\((.+?)\s+and\s+(.+?)\)\s*within\s*(\d+)\s*minutes$/i
      );
      if (c2) {
        return `${c2[3]} ನಿಮಿಷಗಳ ಒಳಗೆ ಬೇರೆ ಬೇರೆ ಜಿಲ್ಲೆಗಳಲ್ಲಿ (${knDistrict(c2[1])} ಮತ್ತು ${knDistrict(c2[2])}) ಖರೀದಿಗಳು ನಡೆದಿವೆ`;
      }
      const c3 = part.match(/^(\d+)\s*purchases recorded within\s*(\d+)\s*minutes$/i);
      if (c3) return `${c3[2]} ನಿಮಿಷಗಳಲ್ಲಿ ${c3[1]} ಖರೀದಿಗಳು ದಾಖಲಾಗಿವೆ`;
      return part;
    });
    return `ಮಾನವ ಪರಿಶೀಲನೆಗೆ ಗುರುತಿಸಲಾಗಿದೆ (ನಿಯಮ-ಆಧಾರಿತ): ${clauses.join('; ')}.`;
  }

  m = raw.match(/^Unusual purchase pattern flagged for human review:\s*(.+)$/i);
  if (m) {
    const inner = localizeRecordText(m[1], lang);
    return `ಅಸಹಜ ಖರೀದಿ ವಿಧಾನ — ಮಾನವ ಪರಿಶೀಲನೆಗೆ ಗುರುತಿಸಲಾಗಿದೆ: ${inner}`;
  }

  // 3. Risk Alert bullet factors (seeded + dynamic ml.js)
  m = raw.match(/^Cross-shop distance:\s*~?([\d.]+\s*km)\s*\((.+?)\s+to\s+(.+?)\)$/i);
  if (m) {
    return `ಮಳಿಗೆಗಳ ನಡುವಿನ ದೂರ: ~${m[1]} (${knZone(m[2])} ದಿಂದ ${knZone(m[3])} ಗೆ)`;
  }

  m = raw.match(/^Cross-shop distance:\s*~?([\d.]+\s*km)$/i);
  if (m) return `ಮಳಿಗೆಗಳ ನಡುವಿನ ದೂರ: ~${m[1]}`;

  m = raw.match(/^Elapsed time(?: between purchases)?:\s*(\d+)\s*minutes$/i);
  if (m) return `ಖರೀದಿಗಳ ನಡುವಿನ ಸಮಯದ ಅಂತರ: ${m[1]} ನಿಮಿಷಗಳು`;

  m = raw.match(/^Rule threshold:\s*([><=≥≤]+)\s*([\d.]+\s*km)\s*within\s*(\d+)\s*minutes$/i);
  if (m) return `ನಿಯಮದ ಮಿತಿ: ${m[3]} ನಿಮಿಷಗಳ ಒಳಗೆ ${m[1]}${m[2]}`;

  m = raw.match(/^Rule threshold:\s*different districts within\s*(\d+)\s*minutes$/i);
  if (m) return `ನಿಯಮದ ಮಿತಿ: ${m[1]} ನಿಮಿಷಗಳ ಒಳಗೆ ಬೇರೆ ಬೇರೆ ಜಿಲ್ಲೆಗಳು`;

  m = raw.match(/^Rule threshold:\s*([><=≥≤]+)\s*(\d+)\s*purchases in\s*(\d+)\s*minutes$/i);
  if (m) return `ನಿಯಮದ ಮಿತಿ: ${m[3]} ನಿಮಿಷಗಳಲ್ಲಿ ${m[1]}${m[2]} ಖರೀದಿಗಳು`;

  m = raw.match(/^District change:\s*(.+?)\s*->\s*(.+)$/i);
  if (m) return `ಜಿಲ್ಲೆ ಬದಲಾವಣೆ: ${knDistrict(m[1])} → ${knDistrict(m[2])}`;

  m = raw.match(/^Purchase velocity:\s*(\d+)\s*purchases in\s*(\d+)\s*minutes$/i);
  if (m) return `ಖರೀದಿ ವೇಗ: ${m[2]} ನಿಮಿಷಗಳಲ್ಲಿ ${m[1]} ಖರೀದಿಗಳು`;

  m = raw.match(
    /^Transaction size:\s*([\d,.]+\s*ml)\s+spirits eq\.\s*\(vs\.\s*typical\s*([\d,–\-.\s]+ml)\s*baseline\)$/i
  );
  if (m) {
    return `ವಹಿವಾಟಿನ ಪ್ರಮಾಣ: ${m[1]} ಸ್ಪಿರಿಟ್ಸ್ ಸಮಾನ (ಸಾಮಾನ್ಯ ಸರಾಸರಿ: ${m[2]})`;
  }

  m = raw.match(
    /^Within the\s*([\d,.]+\s*ml)\s*common policy cap,\s*but\s*~?([\d.]+×|[\d.]+x)\s*higher than this account's typical\s*([\d,–\-.\s]+ml)\s*baseline\.$/i
  );
  if (m) {
    return `${m[1]} ಸಾಮಾನ್ಯ ನೀತಿ ಮಿತಿಯ ಒಳಗಿದ್ದರೂ, ಈ ಖಾತೆಯ ಸಾಮಾನ್ಯ ${m[3]} ಸರಾಸರಿಗಿಂತ ~${m[2]} ಹೆಚ್ಚಾಗಿದೆ.`;
  }

  m = raw.match(/^(Morning|Afternoon|Evening|Night|Late-night)\s+purchase time:\s*(.+)$/i);
  if (m) {
    return `${knDayPart(m[1])} ಖರೀದಿ ಸಮಯ: ${m[2].trim()}`;
  }

  m = raw.match(
    /^Purchase size\s*\(([\d,.]+\s*ml)\s*eq\.\)\s*is well above the simulated average\s*\(([\d,.]+\s*ml)\s*eq\.\)\.$/i
  );
  if (m) {
    return `ಖರೀದಿ ಪ್ರಮಾಣ (${m[1]} ಸಮಾನ) ಸಿಮ್ಯುಲೇಟೆಡ್ ಸರಾಸರಿಗಿಂತ (${m[2]} ಸಮಾನ) ಬಹಳ ಹೆಚ್ಚಾಗಿದೆ.`;
  }

  m = raw.match(
    /^Purchase is\s*([\d.]+x)\s*higher than this account's recent typical visit\.$/i
  );
  if (m) {
    return `ಈ ಖರೀದಿಯು ಈ ಖಾತೆಯ ಇತ್ತೀಚಿನ ಸಾಮಾನ್ಯ ಭೇಟಿಗಿಂತ ${m[1]} ಹೆಚ್ಚಾಗಿದೆ.`;
  }

  m = raw.match(/^Uncommon purchase hour:\s*(\d{2}:\d{2}\s*(?:UTC|IST))\.$/i);
  if (m) return `ಅಸಾಮಾನ್ಯ ಖರೀದಿ ಸಮಯ: ${m[1]}.`;

  m = raw.match(
    /^Transaction amount\s*\(INR\s*([\d,]+)\)\s*exceeds the 95th percentile of simulated sales\s*\(INR\s*([\d,]+)\)\.$/i
  );
  if (m) {
    return `ವಹಿವಾಟಿನ ಮೊತ್ತ (₹${m[1]}) ಸಿಮ್ಯುಲೇಟೆಡ್ ಮಾರಾಟಗಳ 95ನೇ ಶೇಕಡಾಮಾನವನ್ನು (₹${m[2]}) ಮೀರಿದೆ.`;
  }

  m = raw.match(/^Short interval since previous purchase:\s*([\d.]+)\s*hours\.$/i);
  if (m) return `ಹಿಂದಿನ ಖರೀದಿಯಿಂದ ಕಡಿಮೆ ಅಂತರ: ${m[1]} ಗಂಟೆಗಳು.`;

  // Early-warning factors
  m = raw.match(
    /^Recent 14-day total\s*\(([\d,.]+\s*ml)\s*eq\.\)\s*is higher than the prior 60-day 14-day average\s*\(([\d,.]+\s*ml)\s*eq\.\)\.$/i
  );
  if (m) {
    return `ಇತ್ತೀಚಿನ 14-ದಿನದ ಒಟ್ಟು ಪ್ರಮಾಣ (${m[1]} ಸಮಾನ) ಹಿಂದಿನ 60-ದಿನಗಳ 14-ದಿನದ ಸರಾಸರಿಗಿಂತ (${m[2]} ಸಮಾನ) ಹೆಚ್ಚಾಗಿದೆ.`;
  }

  m = raw.match(
    /^(\d+)\s*visits recorded in the last 14 days\s*\(baseline average:\s*([\d.]+)\)\.$/i
  );
  if (m) {
    return `ಕಳೆದ 14 ದಿನಗಳಲ್ಲಿ ${m[1]} ಭೇಟಿಗಳು ದಾಖಲಾಗಿವೆ (ಸಾಮಾನ್ಯ ಸರಾಸರಿ: ${m[2]}).`;
  }

  m = raw.match(/^(\d+)\s*recent visits occurred on weekdays\s*\(Mon–Thu\)\.$/i);
  if (m) {
    return `ಇತ್ತೀಚಿನ ${m[1]} ಭೇಟಿಗಳು ವಾರದ ದಿನಗಳಲ್ಲಿ (ಸೋಮ–ಗುರು) ನಡೆದಿವೆ.`;
  }

  // 4. Dispute seeded reason templates
  m = raw.match(
    /^Receipt from\s+(.+?)\s+shows\s+([\d,.]+\s*ml)\s*eq\.\s*\((.+?)\)\s*billed at\s*([^;]+);\s*checking ledger entry\.$/i
  );
  if (m) {
    return `${knZone(m[1])} ಮಳಿಗೆಯ ರಸೀದಿಯಲ್ಲಿ ${m[4].trim()} ಕ್ಕೆ ${m[2]} ಸಮಾನ (${knPackInline(m[3])}) ಬಿಲ್ ಆಗಿದೆ; ಲೆಡ್ಜರ್ ದಾಖಲೆಯನ್ನು ಪರಿಶೀಲಿಸಲಾಗುತ್ತಿದೆ.`;
  }

  // 5. Notifications (store.js, routes.js, EventRequestsContext.jsx)
  m = raw.match(
    /^Simulated purchase\s+(TXN-[A-Z0-9-]+)\s+was flagged for human review due to an unusual location change\.\s*You can dispute it anytime\.$/i
  );
  if (m) {
    return `ಅಸಾಮಾನ್ಯ ಸ್ಥಳ ಬದಲಾವಣೆಯ ಕಾರಣದಿಂದ ಸಿಮ್ಯುಲೇಟೆಡ್ ಖರೀದಿ ${m[1]} ಅನ್ನು ಮಾನವ ಪರಿಶೀಲನೆಗೆ ಗುರುತಿಸಲಾಗಿದೆ. ನೀವು ಇದನ್ನು ಯಾವಾಗ ಬೇಕಾದರೂ ಆಕ್ಷೇಪಿಸಬಹುದು.`;
  }

  m = raw.match(/^Approved:\s*(EVT-SIM-\d+)$/i);
  if (m) return `ಅನುಮೋದಿಸಲಾಗಿದೆ: ${m[1]}`;

  m = raw.match(
    /^Approved:\s*(EVT-SIM-\d+)\s*boosted your daily cap to\s*([\d,.]+\s*(?:ml|L))\s*\(([^)]+)\)\s*for\s+(.+?)\s+only\.$/i
  );
  if (m) {
    return `ಅನುಮೋದಿಸಲಾಗಿದೆ: ${m[1]} ನಿಮ್ಮ ದೈನಂದಿನ ಮಿತಿಯನ್ನು ${m[4]} ದಿನಕ್ಕೆ ಮಾತ್ರ ${m[2]} (${knPackInline(m[3])}) ಗೆ ಹೆಚ್ಚಿಸಿದೆ.`;
  }

  m = raw.match(
    /^Approved:\s*(EVT-SIM-\d+)\s*\(([\d,.]+\s*(?:ml|L))\)\s*is scheduled for\s+(.+?)\s+only\s*\(activates on that date in Verify Customer\)\.$/i
  );
  if (m) {
    return `ಅನುಮೋದಿಸಲಾಗಿದೆ: ${m[1]} (${m[2]}) ${m[3]} ದಿನಕ್ಕೆ ಮಾತ್ರ ನಿಗದಿಪಡಿಸಲಾಗಿದೆ (ಆ ದಿನಾಂಕದಂದು ಗ್ರಾಹಕರ ಪರಿಶೀಲನೆಯಲ್ಲಿ ಸಕ್ರಿಯವಾಗುತ್ತದೆ).`;
  }

  m = raw.match(
    /^Approved:\s*(EVT-SIM-\d+)\s*\(([\d,.]+\s*(?:ml|L))\)\s*is expired for active demo date\s+(.+)\.$/i
  );
  if (m) {
    return `ಅನುಮೋದಿಸಲಾಗಿದೆ: ${m[1]} (${m[2]}) ಸಕ್ರಿಯ ಪ್ರದರ್ಶನ ದಿನಾಂಕ ${m[3]} ಕ್ಕೆ ಅವಧಿ ಮೀರಿದೆ.`;
  }

  m = raw.match(
    /^Approved:\s*(EVT-SIM-\d+)\s*\(([\d,.]+\s*(?:ml|L))\)\s*is now live for\s+(.+?)\s+only\.$/i
  );
  if (m) {
    return `ಅನುಮೋದಿಸಲಾಗಿದೆ: ${m[1]} (${m[2]}) ಈಗ ${m[3]} ದಿನಕ್ಕೆ ಮಾತ್ರ ಸಕ್ರಿಯವಾಗಿದೆ.`;
  }

  m = raw.match(/^Event Request Submitted\s*\((EVT-SIM-\d+)\)$/i);
  if (m) return `ಈವೆಂಟ್ ವಿನಂತಿ ಸಲ್ಲಿಸಲಾಗಿದೆ (${m[1]})`;

  m = raw.match(
    /^Your 1-day limit request for\s*([\d,.]+\s*(?:ml|L))\s*on\s+(.+?)\s+is now Pending Review\.$/i
  );
  if (m) {
    return `${m[2]} ದಿನಕ್ಕೆ ${m[1]} ಪ್ರಮಾಣದ ನಿಮ್ಮ 1-ದಿನದ ಮಿತಿ ವಿನಂತಿಯು ಈಗ ಪರಿಶೀಲನೆಗೆ ಬಾಕಿ ಇದೆ.`;
  }

  m = raw.match(/^More Proof Requested\s*\((EVT-SIM-\d+)\)$/i);
  if (m) return `ಹೆಚ್ಚಿನ ಪುರಾವೆ ಕೇಳಲಾಗಿದೆ (${m[1]})`;

  m = raw.match(/^Event Request Rejected\s*\((EVT-SIM-\d+)\)$/i);
  if (m) return `ಈವೆಂಟ್ ವಿನಂತಿ ತಿರಸ್ಕರಿಸಲಾಗಿದೆ (${m[1]})`;

  m = raw.match(/^Approval Revoked\s*\((EVT-SIM-\d+)\)$/i);
  if (m) return `ಅನುಮೋದನೆ ರದ್ದುಗೊಳಿಸಲಾಗಿದೆ (${m[1]})`;

  m = raw.match(
    /^Temporary event approval was revoked by Govt \/ Excise Admin\.\s*Reason:\s*(.+)$/i
  );
  if (m) {
    return `ತಾತ್ಕಾಲಿಕ ಈವೆಂಟ್ ಅನುಮೋದನೆಯನ್ನು ಸರ್ಕಾರಿ / ಅಬಕಾರಿ ಆಡಳಿತ ರದ್ದುಗೊಳಿಸಿದೆ. ಕಾರಣ: ${localizeRecordText(m[1], lang)}`;
  }

  m = raw.match(/^Reviewer note:\s*(.+)$/i);
  if (m) {
    return `ಪರಿಶೀಲಕರ ಟಿಪ್ಪಣಿ: ${localizeRecordText(m[1], lang)}`;
  }

  m = raw.match(
    /^Verified invitation date,\s*residence proof,\s*and guest count\s*\(21\+\)\.\s*Approved\s*([\d,.]+\s*(?:ml|L))\s*\(([^)]+)\)\s*valid for\s+(.+?)\s+only\.$/i
  );
  if (m) {
    return `ಆಹ್ವಾನ ಪತ್ರದ ದಿನಾಂಕ, ನಿವಾಸ ಪುರಾವೆ ಮತ್ತು ಅತಿಥಿಗಳ ಸಂಖ್ಯೆ (21+) ದೃಢೀಕರಿಸಲಾಗಿದೆ. ${m[3]} ದಿನಕ್ಕೆ ಮಾತ್ರ ${m[1]} (${knPackInline(m[2])}) ಅನುಮೋದಿಸಲಾಗಿದೆ.`;
  }

  m = raw.match(/^Dispute\s+(DSP-[A-Z0-9-]+)\s+updated:\s*(.+)$/i);
  if (m) return `ಆಕ್ಷೇಪಣೆ ${m[1]} ನವೀಕರಿಸಲಾಗಿದೆ: ${knStatus(m[2])}`;

  m = raw.match(
    /^([\d.]+)\s*u from\s+(TXN-[A-Z0-9-]+)\s+has been restored to your allowance\.\s*Reviewer note:\s*(.+)$/i
  );
  if (m) {
    const ml = Math.round(Number(m[1]) * 30);
    return `${m[2]} ವಹಿವಾಟಿನ ${ml} ml (${m[1]} u) ಅನ್ನು ನಿಮ್ಮ ಮಿತಿಗೆ ಮರುಸ್ಥಾಪಿಸಲಾಗಿದೆ. ಪರಿಶೀಲಕರ ಟಿಪ್ಪಣಿ: ${localizeRecordText(m[3], lang)}`;
  }

  // 6. Audit Log summaries (store.js, policy.js, routes.js)
  m = raw.match(/^Signed in as\s+(\S+)\s*\((.+)\)$/i);
  if (m) return `${m[1]} (${knRole(m[2])}) ಆಗಿ ಸೈನ್ ಇನ್ ಮಾಡಲಾಗಿದೆ.`;

  m = raw.match(/^Updated demo policy settings to\s*(v\d+)$/i);
  if (m) return `ಪ್ರದರ್ಶನ ನೀತಿ ಸೆಟ್ಟಿಂಗ್‌ಗಳನ್ನು ${m[1]} ಆವೃತ್ತಿಗೆ ನವೀಕರಿಸಲಾಗಿದೆ.`;

  m = raw.match(
    /^Recorded simulated transaction\s+(TXN-[A-Z0-9-]+)\s*\(([^,]+),\s*([\d.]+)\s*units?\)$/i
  );
  if (m) {
    const ml = Math.round(Number(m[3]) * 30);
    return `ಸಿಮ್ಯುಲೇಟೆಡ್ ವಹಿವಾಟು ${m[1]} ದಾಖಲಾಗಿದೆ (${knStatus(m[2])}, ${ml} ml).`;
  }

  m = raw.match(/^Govt \/ Excise Admin marked alert #(\d+) as '([^']+)'$/i);
  if (m) {
    return `ಸರ್ಕಾರಿ / ಅಬಕಾರಿ ಆಡಳಿತ ಎಚ್ಚರಿಕೆ #${m[1]} ಅನ್ನು '${knStatus(m[2])}' ಎಂದು ಗುರುತಿಸಿದೆ.`;
  }

  m = raw.match(/^Shop\s+([A-Z0-9-]+)\s+status changed\s+(\w+)\s*->\s*(\w+)$/i);
  if (m) {
    return `ಮಳಿಗೆ ${m[1]} ಸ್ಥಿತಿ '${knStatus(m[2])}' ನಿಂದ '${knStatus(m[3])}' ಗೆ ಬದಲಾಗಿದೆ.`;
  }

  m = raw.match(
    /^Dispute\s+(DSP-[A-Z0-9-]+)\s+marked\s+'([^']+)'(?:\s*\(([\d.]+)\s*u restored\))?$/i
  );
  if (m) {
    const base = `ಆಕ್ಷೇಪಣೆ ${m[1]} ಅನ್ನು '${knStatus(m[2])}' ಎಂದು ಗುರುತಿಸಲಾಗಿದೆ`;
    if (m[3]) {
      const ml = Math.round(Number(m[3]) * 30);
      return `${base} (${ml} ml ಮರುಸ್ಥಾಪಿಸಲಾಗಿದೆ).`;
    }
    return `${base}.`;
  }

  m = raw.match(/^Recomputed\s+(\d+)-day simulated demand forecasts$/i);
  if (m) return `${m[1]}-ದಿನಗಳ ಸಿಮ್ಯುಲೇಟೆಡ್ ಬೇಡಿಕೆ ಮುನ್ಸೂಚನೆಗಳನ್ನು ಮರುಗಣನೆ ಮಾಡಲಾಗಿದೆ.`;

  m = raw.match(/^Updated stock count for inventory #(\d+)$/i);
  if (m) return `ದಾಸ್ತಾನು #${m[1]} ರ ಸಂಖ್ಯೆಯನ್ನು ನವೀಕರಿಸಲಾಗಿದೆ.`;

  m = raw.match(/^Added demo support service '([^']+)'\s*\(([^)]+)\)$/i);
  if (m) {
    return `ಪ್ರದರ್ಶನ ಬೆಂಬಲ ಸೇವೆ '${localizeSupportResource(m[1], lang)}' ಸೇರಿಸಲಾಗಿದೆ (${knStatus(m[2])}).`;
  }

  m = raw.match(/^Updated demo support service '([^']+)'$/i);
  if (m) {
    return `ಪ್ರದರ್ಶನ ಬೆಂಬಲ ಸೇವೆ '${localizeSupportResource(m[1], lang)}' ನವೀಕರಿಸಲಾಗಿದೆ.`;
  }

  m = raw.match(/^Marked demo support service #(\d+) as\s+(\w+)$/i);
  if (m) {
    return `ಪ್ರದರ್ಶನ ಬೆಂಬಲ ಸೇವೆ #${m[1]} ಅನ್ನು '${knStatus(m[2])}' ಎಂದು ಗುರುತಿಸಲಾಗಿದೆ.`;
  }

  m = raw.match(/^(Activated|Deactivated)\s+demo support service #(\d+)$/i);
  if (m) {
    const act = m[1].toLowerCase() === 'activated' ? 'ಸಕ್ರಿಯಗೊಳಿಸಲಾಗಿದೆ' : 'ನಿಷ್ಕ್ರಿಯಗೊಳಿಸಲಾಗಿದೆ';
    return `ಪ್ರದರ್ಶನ ಬೆಂಬಲ ಸೇವೆ #${m[2]} ಅನ್ನು ${act}.`;
  }

  m = raw.match(/^Viewed confidential callback for\s+(REF-[A-Z0-9-]+)\s*\(Reason:\s*(.+)\)$/i);
  if (m) {
    return `${m[1]} ಗಾಗಿ ಗೌಪ್ಯ ಕರೆ-ಬ್ಯಾಕ್ ವಿವರಗಳನ್ನು ವೀಕ್ಷಿಸಲಾಗಿದೆ (ಕಾರಣ: ${m[2]}).`;
  }

  m = raw.match(/^Updated referral #(\d+) status\s+(\w+)\s*->\s*(\w+)$/i);
  if (m) {
    return `ಶಿಫಾರಸು #${m[1]} ಸ್ಥಿತಿ '${knStatus(m[2])}' ನಿಂದ '${knStatus(m[3])}' ಗೆ ಬದಲಾಗಿದೆ.`;
  }

  m = raw.match(/^Healthcare user posted a private timeline response for referral #(\d+)$/i);
  if (m) return `ಆರೋಗ್ಯ ಸೇವಾ ಸಿಬ್ಬಂದಿ ಶಿಫಾರಸು #${m[1]} ಕ್ಕೆ ಖಾಸಗಿ ಉತ್ತರವನ್ನು ದಾಖಲಿಸಿದ್ದಾರೆ.`;

  m = raw.match(/^Confidential contact automatically deleted on withdrawal of referral #(\d+)$/i);
  if (m) return `ಶಿಫಾರಸು #${m[1]} ಹಿಂತೆಗೆದುಕೊಂಡ ನಂತರ ಗೌಪ್ಯ ಸಂಪರ್ಕವನ್ನು ಸ್ವಯಂಚಾಲಿತವಾಗಿ ಅಳಿಸಲಾಗಿದೆ.`;

  // 7. Referral timeline updates & seeded contacts
  m = raw.match(/^Status updated to\s+(.+?)\.?$/i);
  if (m) return `ಸ್ಥಿತಿಯನ್ನು '${knStatus(m[1])}' ಗೆ ನವೀಕರಿಸಲಾಗಿದೆ.`;

  m = raw.match(/^Follow-up submitted:\s*(.+?)\.?$/i);
  if (m) {
    const topicKn = TOPIC_KN[m[1].trim()] || m[1].trim();
    return `ಅನುಸರಣಾ ವಿನಂತಿ ಸಲ್ಲಿಸಲಾಗಿದೆ: ${topicKn}.`;
  }

  m = raw.match(/^Demo Sample Resident\s+(\d+)\s*\(Fictional\)$/i);
  if (m) return `ಪ್ರದರ್ಶನ ಮಾದರಿ ನಿವಾಸಿ ${m[1]} (ಕಾಲ್ಪನಿಕ)`;

  m = raw.match(/^([+\d-]+)\s*\(fictional\)$/i);
  if (m) return `${m[1]} (ಕಾಲ್ಪನಿಕ)`;

  m = raw.match(/^(\S+@\S+)\s*\(fictional\)$/i);
  if (m) return `${m[1]} (ಕಾಲ್ಪನಿಕ)`;

  // 8. Policy / eligibility / cooldown errors
  m = raw.match(
    /^Weekly limit increases have a 7-day cooldown\.\s*Your next increase will be permitted on\s+(.+?)\.\s*You can still decrease your weekly limit immediately\.$/i
  );
  if (m) {
    return `ಸಾಪ್ತಾಹಿಕ ಮಿತಿ ಹೆಚ್ಚಳಕ್ಕೆ 7-ದಿನಗಳ ಕಾಯುವ ಅವಧಿಯಿದೆ. ನಿಮ್ಮ ಮುಂದಿನ ಹೆಚ್ಚಳಕ್ಕೆ ${m[1]} ರಂದು ಅನುಮತಿ ಸಿಗಲಿದೆ. ಆದರೆ ನೀವು ನಿಮ್ಮ ಸಾಪ್ತಾಹಿಕ ಮಿತಿಯನ್ನು ತಕ್ಷಣವೇ ಕಡಿಮೆ ಮಾಡಬಹುದು.`;
  }

  m = raw.match(/^Exceeds (daily|weekly|monthly) demo policy allowance\s*\(([\d.]+)\s*units remaining\)\.$/i);
  if (m) {
    const win =
      m[1].toLowerCase() === 'daily'
        ? 'ದೈನಂದಿನ'
        : m[1].toLowerCase() === 'weekly'
          ? 'ಸಾಪ್ತಾಹಿಕ'
          : 'ಮಾಸಿಕ';
    const ml = Math.round(Number(m[2]) * 30);
    return `${win} ಪ್ರದರ್ಶನ ನೀತಿ ಮಿತಿಯನ್ನು ಮೀರಿದೆ (${ml} ml ಉಳಿದಿದೆ).`;
  }

  m = raw.match(
    /^Voluntary (daily|weekly|monthly) limit must be greater than zero\.$/i
  );
  if (m) {
    const win = m[1].toLowerCase() === 'daily' ? 'ದೈನಂದಿನ' : m[1].toLowerCase() === 'weekly' ? 'ಸಾಪ್ತಾಹಿಕ' : 'ಮಾಸಿಕ';
    return `ಸ್ವಯಂಪ್ರೇರಿತ ${win} ಮಿತಿ ಶೂನ್ಯಕ್ಕಿಂತ ಹೆಚ್ಚಿರಬೇಕು.`;
  }

  m = raw.match(
    /^Voluntary (daily|weekly|monthly) limit\s*\(([\d.]+)\)\s*cannot exceed the common demo policy limit\s*\(([\d.]+)\)\.$/i
  );
  if (m) {
    const win = m[1].toLowerCase() === 'daily' ? 'ದೈನಂದಿನ' : m[1].toLowerCase() === 'weekly' ? 'ಸಾಪ್ತಾಹಿಕ' : 'ಮಾಸಿಕ';
    return `ಸ್ವಯಂಪ್ರೇರಿತ ${win} ಮಿತಿ (${Math.round(Number(m[2]) * 30)} ml) ಸಾಮಾನ್ಯ ನೀತಿ ಮಿತಿಯನ್ನು (${Math.round(Number(m[3]) * 30)} ml) ಮೀರಬಾರದು.`;
  }

  m = raw.match(/^Insufficient stock for '([^']+)'\s*\(available:\s*(\d+),\s*requested:\s*(\d+)\)\.$/i);
  if (m) {
    return `'${knPackInline(m[1])}' ಗೆ ಸಾಕಷ್ಟು ದಾಸ್ತಾನು ಇಲ್ಲ (ಲಭ್ಯ: ${m[2]}, ವಿನಂತಿಸಿದ: ${m[3]}).`;
  }

  // 9. Privacy notes (suppressed referral / feedback / cohort summaries)
  m = raw.match(
    /^All referral metrics represent anonymous\/confidential referral request counts.*fewer than\s*(\d+)\s*referral requests are suppressed/is
  );
  if (m) {
    return `ಎಲ್ಲಾ ಶಿಫಾರಸು ಅಂಕಿಅಂಶಗಳು ಅನಾಮಧೇಯ/ಗೌಪ್ಯ ಶಿಫಾರಸು ವಿನಂತಿಗಳ ಎಣಿಕೆಯಾಗಿವೆ — ಪ್ರತ್ಯೇಕ ನಾಗರಿಕರಲ್ಲ. ${m[1]} ಕ್ಕಿಂತ ಕಡಿಮೆ ವಿನಂತಿಗಳಿರುವ ವಿಭಾಗಗಳನ್ನು ಗೌಪ್ಯತೆಗಾಗಿ ಮರೆಮಾಡಲಾಗಿದೆ. ಯಾವುದೇ ನಾಗರಿಕ ID, ಶಿಫಾರಸು ಕೋಡ್, ಸಂದೇಶ ಅಥವಾ ಗೌಪ್ಯ ಸಂಪರ್ಕಗಳು ಸೇರಿರುವುದಿಲ್ಲ.`;
  }

  m = raw.match(
    /^Aggregate feedback counts and ratings are suppressed whenever fewer than\s*(\d+)\s*responses exist/is
  );
  if (m) {
    return `${m[1]} ಕ್ಕಿಂತ ಕಡಿಮೆ ಪ್ರತಿಕ್ರಿಯೆಗಳಿರುವಾಗ ಒಟ್ಟು ಪ್ರತಿಕ್ರಿಯೆ ಎಣಿಕೆಗಳು ಮತ್ತು ರೇಟಿಂಗ್‌ಗಳನ್ನು ಗೌಪ್ಯತೆಗಾಗಿ ಮರೆಮಾಡಲಾಗುತ್ತದೆ. ವೈಯಕ್ತಿಕ ಪ್ರತಿಕ್ರಿಯೆ ಟಿಪ್ಪಣಿಗಳನ್ನು ಎಂದಿಗೂ ಸೇರಿಸಲಾಗುವುದಿಲ್ಲ.`;
  }

  m = raw.match(
    /^Aggregated,\s*anonymised trends only\.\s*Cohorts with fewer than\s*(\d+)\s*distinct citizens are suppressed\.$/i
  );
  if (m) {
    return `ಒಟ್ಟು ಮತ್ತು ಅನಾಮಧೇಯ ಪ್ರವೃತ್ತಿಗಳು ಮಾತ್ರ. ${m[1]} ಕ್ಕಿಂತ ಕಡಿಮೆ ವಿಭಿನ್ನ ನಾಗರಿಕರನ್ನು ಹೊಂದಿರುವ ಗುಂಪುಗಳನ್ನು ಗೌಪ್ಯತೆಗಾಗಿ ಮರೆಮಾಡಲಾಗುತ್ತದೆ.`;
  }

  // Fallback: leave unknown / user-typed text untouched (never mix languages!)
  return raw;
}
