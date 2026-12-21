export const SUPPORT_CATEGORIES = [
  { value: 'helpline', label: 'Helpline' },
  { value: 'counselling', label: 'Counselling' },
  { value: 'peer_support', label: 'Peer Support' },
  { value: 'self_help', label: 'Self-Help' },
  { value: 'de_addiction', label: 'De-Addiction Support' },
];

export const SERVICE_MODES = [
  { value: 'phone', label: 'Phone' },
  { value: 'in_person', label: 'In Person' },
  { value: 'online', label: 'Online' },
  { value: 'hybrid', label: 'Hybrid' },
];

export const COST_TYPES = [
  { value: 'free', label: 'Free' },
  { value: 'low_cost', label: 'Low Cost' },
  { value: 'free_and_paid', label: 'Free & Paid Options' },
];

export const SUPPORT_TOPICS = [
  { value: 'general_wellness_info', label: 'General wellness information' },
  { value: 'moderation_tips', label: 'Moderation & pacing tips' },
  { value: 'counselling_inquiry', label: 'Optional counselling inquiry' },
  { value: 'peer_group_info', label: 'Peer support group details' },
  { value: 'urgent_helpline_guidance', label: 'Urgent helpline guidance' },
  { value: 'self_limit_coaching', label: 'Voluntary self-limit guidance' },
  { value: 'other_support', label: 'Other voluntary support' },
];

export const FOLLOW_UP_TOPICS = [
  { value: 'status_check', label: 'Request a status update' },
  { value: 'schedule_change', label: 'Update preferred time window' },
  { value: 'need_different_service', label: 'Ask for an alternative service' },
  { value: 'additional_guidance', label: 'Request additional guidance' },
  { value: 'other', label: 'Other non-identifying update' },
];

export const PREFERRED_MODES = [
  { value: 'phone', label: 'Phone' },
  { value: 'in_person', label: 'In Person' },
  { value: 'online', label: 'Online / Chat' },
  { value: 'self_guided', label: 'Self-Guided' },
];

export const PREFERRED_TIME_WINDOWS = [
  { value: 'anytime', label: 'Anytime' },
  { value: 'morning', label: 'Morning' },
  { value: 'afternoon', label: 'Afternoon' },
  { value: 'evening', label: 'Evening' },
];

export const AGE_BAND_OPTIONS = [
  { value: '', label: 'Skip / Not provided' },
  { value: 'prefer_not_to_say', label: 'Prefer not to say' },
  { value: '18-24', label: '18–24' },
  { value: '25-34', label: '25–34' },
  { value: '35-44', label: '35–44' },
  { value: '45-54', label: '45–54' },
  { value: '55+', label: '55+' },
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
  requested: { label: 'Requested', cls: 'bg-marigold-300/30 text-marigold-600 dark:bg-marigold-500/20 dark:text-marigold-300' },
  acknowledged: { label: 'Acknowledged', cls: 'bg-blue-100 text-blue-800 dark:bg-blue-950/60 dark:text-blue-200' },
  in_progress: { label: 'In Progress', cls: 'bg-indigo-100 text-indigo-800 dark:bg-indigo-950/60 dark:text-indigo-200' },
  support_offered: { label: 'Support Offered', cls: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-200' },
  needs_more_help: { label: 'Needs More Help', cls: 'bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-200' },
  confirmed_received: { label: 'Confirmed Received', cls: 'bg-sage-100 text-forest-800 dark:bg-forest-900/60 dark:text-sage-200' },
  closed: { label: 'Closed', cls: 'bg-charcoal-200/60 text-charcoal-700 dark:bg-charcoal-700 dark:text-sage-200' },
  withdrawn: { label: 'Withdrawn', cls: 'bg-rose-100 text-rose-800 dark:bg-rose-950/60 dark:text-rose-200' },
};

export const LIFECYCLE_STEPS = [
  { key: 'requested', label: 'Requested' },
  { key: 'acknowledged', label: 'Acknowledged' },
  { key: 'in_progress', label: 'In Progress' },
  { key: 'support_offered', label: 'Support Offered' },
  { key: 'confirmed_received', label: 'Confirmed' },
  { key: 'closed', label: 'Closed' },
];

export const labelFor = (list, value) =>
  list.find((item) => item.value === value)?.label || String(value || '').replace(/_/g, ' ');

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
