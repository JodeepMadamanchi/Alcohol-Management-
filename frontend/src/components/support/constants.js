export const SUPPORT_CATEGORIES = [
  { value: 'helpline', label: 'Helpline', labelKn: 'ಸಹಾಯವಾಣಿ' },
  { value: 'counselling', label: 'Counselling', labelKn: 'ಸಮಾಲೋಚನೆ' },
  { value: 'peer_support', label: 'Peer Support', labelKn: 'ಸಹಚರ ಬೆಂಬಲ' },
  { value: 'self_help', label: 'Self-Help', labelKn: 'ಸ್ವಯಂ ಸಹಾಯ' },
  { value: 'de_addiction', label: 'De-Addiction Support', labelKn: 'ವ್ಯಸನ ಮುಕ್ತಿ ಬೆಂಬಲ' },
];

export const SERVICE_MODES = [
  { value: 'phone', label: 'Phone', labelKn: 'ಫೋನ್' },
  { value: 'in_person', label: 'In Person', labelKn: 'ನೇರ ಭೇಟಿ' },
  { value: 'online', label: 'Online', labelKn: 'ಆನ್‌ಲೈನ್' },
  { value: 'hybrid', label: 'Hybrid', labelKn: 'ಮಿಶ್ರ (ಹೈಬ್ರಿಡ್)' },
];

export const COST_TYPES = [
  { value: 'free', label: 'Free', labelKn: 'ಉಚಿತ' },
  { value: 'low_cost', label: 'Low Cost', labelKn: 'ಕಡಿಮೆ ವೆಚ್ಚ' },
  { value: 'free_and_paid', label: 'Free & Paid Options', labelKn: 'ಉಚಿತ ಮತ್ತು ಪಾವತಿ ಆಯ್ಕೆಗಳು' },
];

export const SUPPORT_TOPICS = [
  { value: 'general_wellness_info', label: 'General wellness information', labelKn: 'ಸಾಮಾನ್ಯ ಕ್ಷೇಮ ಮಾಹಿತಿ' },
  { value: 'moderation_tips', label: 'Moderation & pacing tips', labelKn: 'ಮಿತಬಳಕೆ ಮತ್ತು ನಿಯಂತ್ರಣ ಸಲಹೆಗಳು' },
  { value: 'counselling_inquiry', label: 'Optional counselling inquiry', labelKn: 'ಐಚ್ಛಿಕ ಸಮಾಲೋಚನೆ ವಿಚಾರಣೆ' },
  { value: 'peer_group_info', label: 'Peer support group details', labelKn: 'ಸಹಚರ ಬೆಂಬಲ ಗುಂಪಿನ ವಿವರಗಳು' },
  { value: 'urgent_helpline_guidance', label: 'Urgent helpline guidance', labelKn: 'ತುರ್ತು ಸಹಾಯವಾಣಿ ಮಾರ್ಗದರ್ಶನ' },
  { value: 'self_limit_coaching', label: 'Voluntary self-limit guidance', labelKn: 'ಸ್ವಯಂಪ್ರೇರಿತ ಮಿತಿ ಮಾರ್ಗದರ್ಶನ' },
  { value: 'other_support', label: 'Other voluntary support', labelKn: 'ಇತರ ಸ್ವಯಂಪ್ರೇರಿತ ಬೆಂಬಲ' },
];

export const FOLLOW_UP_TOPICS = [
  { value: 'status_check', label: 'Request a status update', labelKn: 'ಸ್ಥಿತಿ ನವೀಕರಣ ಕೇಳಿ' },
  { value: 'schedule_change', label: 'Update preferred time window', labelKn: 'ಆದ್ಯತೆಯ ಸಮಯ ಬದಲಾಯಿಸಿ' },
  { value: 'need_different_service', label: 'Ask for an alternative service', labelKn: 'ಪರ್ಯಾಯ ಸೇವೆ ಕೇಳಿ' },
  { value: 'additional_guidance', label: 'Request additional guidance', labelKn: 'ಹೆಚ್ಚುವರಿ ಮಾರ್ಗದರ್ಶನ ಕೇಳಿ' },
  { value: 'other', label: 'Other non-identifying update', labelKn: 'ಇತರ ಅನಾಮಧೇಯ ನವೀಕರಣ' },
];

export const PREFERRED_MODES = [
  { value: 'phone', label: 'Phone', labelKn: 'ಫೋನ್' },
  { value: 'in_person', label: 'In Person', labelKn: 'ನೇರ ಭೇಟಿ' },
  { value: 'online', label: 'Online / Chat', labelKn: 'ಆನ್‌ಲೈನ್ / ಚಾಟ್' },
  { value: 'self_guided', label: 'Self-Guided', labelKn: 'ಸ್ವಯಂ ಮಾರ್ಗದರ್ಶಿತ' },
];

export const PREFERRED_TIME_WINDOWS = [
  { value: 'anytime', label: 'Anytime', labelKn: 'ಯಾವುದೇ ಸಮಯ' },
  { value: 'morning', label: 'Morning', labelKn: 'ಬೆಳಿಗ್ಗೆ' },
  { value: 'afternoon', label: 'Afternoon', labelKn: 'ಮಧ್ಯಾಹ್ನ' },
  { value: 'evening', label: 'Evening', labelKn: 'ಸಂಜೆ' },
];

export const AGE_BAND_OPTIONS = [
  { value: '', label: 'Skip / Not provided', labelKn: 'ಬಿಡಿ / ನೀಡಿಲ್ಲ' },
  { value: 'prefer_not_to_say', label: 'Prefer not to say', labelKn: 'ತಿಳಿಸಲು ಇಷ್ಟವಿಲ್ಲ' },
  { value: '18-24', label: '18–24', labelKn: '18–24' },
  { value: '25-34', label: '25–34', labelKn: '25–34' },
  { value: '35-44', label: '35–44', labelKn: '35–44' },
  { value: '45-54', label: '45–54', labelKn: '45–54' },
  { value: '55+', label: '55+', labelKn: '55+' },
];

export const KARNATAKA_DISTRICTS = [
  '',
  'Bengaluru Urban',
  'Mysuru',
  'Dakshina Kannada',
  'Dharwad',
  'Belagavi',
  'All Karnataka',
];

export const REFERRAL_STATUS_META = {
  requested: { label: 'Requested', labelKn: 'ವಿನಂತಿಸಲಾಗಿದೆ', cls: 'bg-marigold-300/30 text-marigold-600 dark:bg-marigold-500/20 dark:text-marigold-300' },
  acknowledged: { label: 'Acknowledged', labelKn: 'ಸ್ವೀಕರಿಸಲಾಗಿದೆ', cls: 'bg-blue-100 text-blue-800 dark:bg-blue-950/60 dark:text-blue-200' },
  in_progress: { label: 'In Progress', labelKn: 'ಪ್ರಗತಿಯಲ್ಲಿದೆ', cls: 'bg-indigo-100 text-indigo-800 dark:bg-indigo-950/60 dark:text-indigo-200' },
  support_offered: { label: 'Support Offered', labelKn: 'ಸಹಾಯ ನೀಡಲಾಗಿದೆ', cls: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-200' },
  needs_more_help: { label: 'Needs More Help', labelKn: 'ಹೆಚ್ಚಿನ ಸಹಾಯ ಅಗತ್ಯ', cls: 'bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-200' },
  confirmed_received: { label: 'Confirmed Received', labelKn: 'ಸ್ವೀಕೃತಿ ದೃಢಪಟ್ಟಿದೆ', cls: 'bg-sage-100 text-forest-800 dark:bg-forest-900/60 dark:text-sage-200' },
  closed: { label: 'Closed', labelKn: 'ಮುಚ್ಚಲಾಗಿದೆ', cls: 'bg-charcoal-200/60 text-charcoal-700 dark:bg-charcoal-700 dark:text-sage-200' },
  withdrawn: { label: 'Withdrawn', labelKn: 'ಹಿಂಪಡೆಯಲಾಗಿದೆ', cls: 'bg-rose-100 text-rose-800 dark:bg-rose-950/60 dark:text-rose-200' },
};

export const LIFECYCLE_STEPS = [
  { key: 'requested', label: 'Requested', labelKn: 'ವಿನಂತಿಸಲಾಗಿದೆ' },
  { key: 'acknowledged', label: 'Acknowledged', labelKn: 'ಸ್ವೀಕರಿಸಲಾಗಿದೆ' },
  { key: 'in_progress', label: 'In Progress', labelKn: 'ಪ್ರಗತಿಯಲ್ಲಿದೆ' },
  { key: 'support_offered', label: 'Support Offered', labelKn: 'ಸಹಾಯ ನೀಡಲಾಗಿದೆ' },
  { key: 'confirmed_received', label: 'Confirmed', labelKn: 'ದೃಢಪಟ್ಟಿದೆ' },
  { key: 'closed', label: 'Closed', labelKn: 'ಮುಚ್ಚಲಾಗಿದೆ' },
];

export const labelFor = (list, value, lang = 'en') => {
  const item = list.find((it) => it.value === value);
  if (!item) return String(value || '').replace(/_/g, ' ');
  return lang === 'kn' && item.labelKn ? item.labelKn : item.label;
};

// Strictly optional, browser-local credential storage (NEVER auto-saved)
const VAULT_KEY = 'civitrack_saved_referrals';

export function loadSavedCredentials() {
  try {
    const raw = localStorage.getItem(VAULT_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveCredentialLocally(entry) {
  try {
    const existing = loadSavedCredentials().filter((item) => item.referral_code !== entry.referral_code);
    const next = [
      {
        referral_code: entry.referral_code,
        access_passcode: entry.access_passcode,
        referral_mode: entry.referral_mode,
        resource_title: entry.resource_title || '',
        saved_at: new Date().toISOString(),
      },
      ...existing,
    ].slice(0, 15);
    localStorage.setItem(VAULT_KEY, JSON.stringify(next));
    return next;
  } catch {
    return [];
  }
}

export function removeSavedCredential(referralCode) {
  try {
    const next = loadSavedCredentials().filter((item) => item.referral_code !== referralCode);
    localStorage.setItem(VAULT_KEY, JSON.stringify(next));
    return next;
  } catch {
    return [];
  }
}

export function clearAllSavedCredentials() {
  try {
    localStorage.removeItem(VAULT_KEY);
  } catch {
    // Ignore storage errors
  }
  return [];
}

export function downloadReceiptFile(receipt) {
  const lines = [
    'CiviTrack — Civic Regulation & Support Platform',
    'Support Referral Tracking Receipt (Simulated Demo Data)',
    '-------------------------------------------------------',
    `Referral Code   : ${receipt.referral_code}`,
    `Access Passcode : ${receipt.access_passcode}`,
    `Mode            : ${receipt.referral_mode}`,
    `Service         : ${receipt.resource_title || 'Support Service'}`,
    `Status          : ${receipt.status}`,
    `Origin          : ${receipt.data_origin === 'runtime_demo' ? 'New Demo Request' : 'Seeded Fictional Sample'}`,
    `Issued At       : ${new Date().toISOString()}`,
    '',
    'IMPORTANT:',
    '- Keep this passcode private. The server stores only a cryptographic hash.',
    '- This referral is NOT linked to your citizen account or purchase history.',
    '- Use both the Referral Code and Access Passcode in "Track My Requests".',
  ];
  const blob = new Blob([lines.join('\n')], { type: 'text/plain;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `civitrack-referral-${receipt.referral_code}.txt`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
