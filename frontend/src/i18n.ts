import React, { createContext, useCallback, useContext, useMemo, useState } from 'react';
import {
  localizeAuditAction,
  localizeRecordText,
  localizeShopName,
  localizeSupportResource,
  localizeWaitDays,
} from './utils/localizeRecord';

export {
  localizeAuditAction,
  localizeRecordText,
  localizeShopName,
  localizeSupportResource,
  localizeWaitDays,
};

export type LanguageCode = 'en' | 'kn';

const LANG_KEY = 'civitrack_lang';

const TRANSLATIONS: Record<string, { en: string; kn: string }> = {
  // Global chrome & portals
  'app.demoBanner': {
    en: 'Simulated demo data only · No real Aadhaar or government integration · Limits are illustrative demo policy settings',
    kn: 'ಸಿಮ್ಯುಲೇಟೆಡ್ ಡೆಮೊ ಡೇಟಾ ಮಾತ್ರ · ಯಾವುದೇ ನಿಜವಾದ ಆಧಾರ್ ಅಥವಾ ಸರ್ಕಾರಿ ಸಂಪರ್ಕವಿಲ್ಲ · ಮಿತಿಗಳು ಮಾದರಿ ನೀತಿಗಳಾಗಿವೆ',
  },
  'app.shopkeeperBanner': {
    en: 'Simulated demo data only · Mock Aadhaar App Offline QR (OVSE) & Secure QR verification · Zero biometric or ID data stored',
    kn: 'ಸಿಮ್ಯುಲೇಟೆಡ್ ಡೆಮೊ ಡೇಟಾ ಮಾತ್ರ · ನಕಲಿ ಆಧಾರ್ ಆಪ್ ಆಫ್‌ಲೈನ್ QR (OVSE) ಮತ್ತು ಸೆಕ್ಯೂರ್ QR ಪರಿಶೀಲನೆ · ಯಾವುದೇ ಬಯೋಮೆಟ್ರಿಕ್ ಅಥವಾ ID ಸಂಗ್ರಹವಿಲ್ಲ',
  },
  'app.exciseBanner': {
    en: 'Independent State Excise / Govt Admin Review Portal (Demo) · Shopkeepers cannot view proofs or approve customer limits.',
    kn: 'ಸ್ವತಂತ್ರ ರಾಜ್ಯ ಅಬಕಾರಿ / ಸರ್ಕಾರಿ ಆಡಳಿತ ಪರಿಶೀಲನಾ ಪೋರ್ಟಲ್ (ಡೆಮೊ) · ಅಂಗಡಿಯವರು ಪುರಾವೆಗಳನ್ನು ನೋಡಲು ಅಥವಾ ಗ್ರಾಹಕರ ಮಿತಿ ಅನುಮೋದಿಸಲು ಸಾಧ್ಯವಿಲ್ಲ.',
  },
  'app.loading': { en: 'Loading live data from CiviTrack API...', kn: 'CiviTrack API ನಿಂದ ಲೈವ್ ಡೇಟಾ ಲೋಡ್ ಆಗುತ್ತಿದೆ...' },
  'app.retry': { en: 'Retry', kn: 'ಮತ್ತೆ ಪ್ರಯತ್ನಿಸಿ' },
  'app.dismiss': { en: 'Dismiss', kn: 'ಮುಚ್ಚಿ' },
  'app.cancel': { en: 'Cancel', kn: 'ರದ್ದುಮಾಡಿ' },
  'app.confirm': { en: 'Confirm', kn: 'ದೃಢೀಕರಿಸಿ' },
  'app.close': { en: 'Close', kn: 'ಮುಚ್ಚಿ' },
  'app.save': { en: 'Save', kn: 'ಉಳಿಸಿ' },
  'app.saving': { en: 'Saving...', kn: 'ಉಳಿಸಲಾಗುತ್ತಿದೆ...' },
  'app.exportCsv': { en: 'Export CSV', kn: 'CSV ಡೌನ್‌ಲೋಡ್' },
  'app.noRecords': { en: 'No records yet', kn: 'ಇನ್ನೂ ಯಾವುದೇ ದಾಖಲೆಗಳಿಲ್ಲ' },
  'app.noMatches': { en: 'Nothing matches this view right now.', kn: 'ಈಗಿನ ವೀಕ್ಷಣೆಗೆ ಹೊಂದಿಕೆಯಾಗುವ ದಾಖಲೆಗಳಿಲ್ಲ.' },
  'app.requestFailed': { en: 'Request failed', kn: 'ವಿನಂತಿ ವಿಫಲವಾಗಿದೆ' },
  'app.switchLight': { en: 'Switch to light mode', kn: 'ಬೆಳಕಿನ ಮೋಡ್‌ಗೆ ಬದಲಾಯಿಸಿ' },
  'app.switchDark': { en: 'Switch to dark mode', kn: 'ಕತ್ತಲೆ ಮೋಡ್‌ಗೆ ಬದಲಾಯಿಸಿ' },
  'app.langSwitcher': { en: 'Language switcher', kn: 'ಭಾಷೆ ಆಯ್ಕೆ' },
  'app.customDemoDate': { en: 'Custom demo date', kn: 'ಕಸ್ಟಮ್ ಡೆಮೊ ದಿನಾಂಕ' },
  'app.resetDemoDateTitle': { en: 'Reset demo date to today (IST)', kn: 'ಡೆಮೊ ದಿನಾಂಕವನ್ನು ಇಂದಿಗೆ (IST) ಮರುಹೊಂದಿಸಿ' },
  'app.portal': { en: 'Portal', kn: 'ಪೋರ್ಟಲ್' },
  'app.all': { en: 'All', kn: 'ಎಲ್ಲಾ' },

  'nav.switchPortal': { en: 'Switch Demo Portal', kn: 'ಪೋರ್ಟಲ್ ಬದಲಾಯಿಸಿ' },
  'nav.switchShopkeeper': { en: 'Switch to Shopkeeper Portal', kn: 'ಅಂಗಡಿಯವರ ಪೋರ್ಟಲ್‌ಗೆ ಬದಲಾಯಿಸಿ' },
  'nav.switchCitizen': { en: 'Switch to Citizen Portal', kn: 'ನಾಗರಿಕ ಪೋರ್ಟಲ್‌ಗೆ ಬದಲಾಯಿಸಿ' },
  'nav.signOut': { en: 'Sign Out', kn: 'ಸೈನ್ ಔಟ್' },
  'nav.exit': { en: 'Exit', kn: 'ಹೊರಗೆ' },
  'nav.backHome': { en: 'Back to Home', kn: 'ಮುಖಪುಟಕ್ಕೆ ಹಿಂತಿರುಗಿ' },
  'portal.citizen': { en: 'Citizen Portal', kn: 'ನಾಗರಿಕ ಪೋರ್ಟಲ್' },
  'portal.shopkeeper': { en: 'Shopkeeper Portal', kn: 'ಅಂಗಡಿಯವರ ಪೋರ್ಟಲ್' },
  'portal.admin': { en: 'Govt / Excise Admin', kn: 'ಸರ್ಕಾರಿ / ಅಬಕಾರಿ ಆಡಳಿತ' },
  'portal.adminTitle': { en: 'Govt / Excise Admin Portal', kn: 'ಸರ್ಕಾರಿ / ಅಬಕಾರಿ ಆಡಳಿತ ಪೋರ್ಟಲ್' },
  'portal.healthcare': { en: 'Healthcare & Support', kn: 'ಆರೋಗ್ಯ ಮತ್ತು ಸಹಾಯ' },
  'portal.healthcareTitle': { en: 'Healthcare & Support Portal', kn: 'ಆರೋಗ್ಯ ಮತ್ತು ಸಹಾಯ ಪೋರ್ಟಲ್' },

  // Login Page
  'login.badge': { en: 'Simulated Demo Auth', kn: 'ಸಿಮ್ಯುಲೇಟೆಡ್ ಡೆಮೊ ದೃಢೀಕರಣ' },
  'login.title': { en: 'Sign in to CiviTrack', kn: 'CiviTrack ಗೆ ಸೈನ್ ಇನ್ ಮಾಡಿ' },
  'login.subtitleBefore': { en: 'Connected to', kn: 'ಪಾತ್ರ ಪರಿಶೀಲನೆಯೊಂದಿಗೆ' },
  'login.subtitleAfter': { en: 'with JWT role enforcement.', kn: 'ಗೆ ಸಂಪರ್ಕಿಸಲಾಗಿದೆ.' },
  'login.backendOffline': {
    en: 'Backend API appears offline on port 3000. Run npm run dev from the project root to sign in with live data.',
    kn: 'ಬ್ಯಾಕೆಂಡ್ API ಪೋರ್ಟ್ 3000 ನಲ್ಲಿ ಆಫ್‌ಲೈನ್ ಆಗಿರುವಂತೆ ಕಾಣುತ್ತಿದೆ. ಲೈವ್ ಡೇಟಾದೊಂದಿಗೆ ಸೈನ್ ಇನ್ ಮಾಡಲು ಸರ್ವರ್ ಪ್ರಾರಂಭಿಸಿ.',
  },
  'login.errorFallback': {
    en: 'Unable to sign in. Make sure the Express server is running.',
    kn: 'ಸೈನ್ ಇನ್ ಮಾಡಲು ಸಾಧ್ಯವಾಗಲಿಲ್ಲ. Express ಸರ್ವರ್ ಚಾಲನೆಯಲ್ಲಿದೆ ಎಂದು ಖಚಿತಪಡಿಸಿಕೊಳ್ಳಿ.',
  },
  'login.quickDemoError': {
    en: 'Start the Express server on port 3000 to enable one-click demo sign-in.',
    kn: 'ಒಂದೇ ಕ್ಲಿಕ್ ಡೆಮೊ ಸೈನ್ ಇನ್ ಸಕ್ರಿಯಗೊಳಿಸಲು ಪೋರ್ಟ್ 3000 ನಲ್ಲಿ Express ಸರ್ವರ್ ಪ್ರಾರಂಭಿಸಿ.',
  },
  'login.emailLabel': { en: 'Demo Email', kn: 'ಡೆಮೊ ಇಮೇಲ್' },
  'login.passwordLabel': { en: 'Password', kn: 'ಪಾಸ್‌ವರ್ಡ್' },
  'login.passwordPlaceholder': { en: 'Enter demo password', kn: 'ಡೆಮೊ ಪಾಸ್‌ವರ್ಡ್ ನಮೂದಿಸಿ' },
  'login.signingIn': { en: 'Signing in...', kn: 'ಸೈನ್ ಇನ್ ಆಗುತ್ತಿದೆ...' },
  'login.signIn': { en: 'Sign In', kn: 'ಸೈನ್ ಇನ್' },
  'login.disclaimer': {
    en: 'Fictional prototype accounts only. Never enter real Aadhaar numbers or personal passwords.',
    kn: 'ಕಾಲ್ಪನಿಕ ಮೂಲಮಾದರಿ ಖಾತೆಗಳು ಮಾತ್ರ. ನಿಜವಾದ ಆಧಾರ್ ಸಂಖ್ಯೆಗಳು ಅಥವಾ ವೈಯಕ್ತಿಕ ಪಾಸ್‌ವರ್ಡ್‌ಗಳನ್ನು ಎಂದಿಗೂ ನಮೂದಿಸಬೇಡಿ.',
  },
  'login.quickEyebrow': { en: 'Quick Demo Access', kn: 'ತ್ವರಿತ ಡೆಮೊ ಪ್ರವೇಶ' },
  'login.quickHeading': {
    en: 'Launch any of the four portals instantly',
    kn: 'ನಾಲ್ಕು ಪೋರ್ಟಲ್‌ಗಳಲ್ಲಿ ಯಾವುದನ್ನಾದರೂ ತಕ್ಷಣ ತೆರೆಯಿರಿ',
  },
  'login.quickSubtitle': {
    en: 'Each button signs into the real backend with a role-scoped JWT token.',
    kn: 'ಪ್ರತಿಯೊಂದು ಬಟನ್ ಪಾತ್ರ-ಆಧಾರಿತ JWT ಟೋಕನ್‌ನೊಂದಿಗೆ ನಿಜವಾದ ಬ್ಯಾಕೆಂಡ್‌ಗೆ ಸೈನ್ ಇನ್ ಮಾಡುತ್ತದೆ.',
  },
  'login.hint.citizen': {
    en: 'Allowance, 30-day history, disputes & voluntary caps',
    kn: 'ಮಿತಿ, 30 ದಿನಗಳ ಇತಿಹಾಸ, ತಕರಾರುಗಳು ಮತ್ತು ಸ್ವಯಂಪ್ರೇರಿತ ಮಿತಿಗಳು',
  },
  'login.hint.shopkeeper': {
    en: 'Quick verification, checkout, inventory & daily sales',
    kn: 'ತ್ವರಿತ ಪರಿಶೀಲನೆ, ಚೆಕ್‌ಔಟ್, ದಾಸ್ತಾನು ಮತ್ತು ದೈನಂದಿನ ಮಾರಾಟ',
  },
  'login.hint.government_admin': {
    en: 'Event limit approvals, oversight, alerts, policy & audit logs',
    kn: 'ಈವೆಂಟ್ ಮಿತಿ ಅನುಮೋದನೆಗಳು, ಮೇಲ್ವಿಚಾರಣೆ, ಎಚ್ಚರಿಕೆಗಳು, ನೀತಿ ಮತ್ತು ಆಡಿಟ್ ಲಾಗ್‌ಗಳು',
  },
  'login.hint.healthcare': {
    en: 'Anonymised area trends & voluntary referrals only',
    kn: 'ಅನಾಮಧೇಯ ಪ್ರದೇಶದ ಪ್ರವೃತ್ತಿಗಳು ಮತ್ತು ಸ್ವಯಂಪ್ರೇರಿತ ಶಿಫಾರಸುಗಳು ಮಾತ್ರ',
  },

  // Demo Date Control
  'date.label': { en: 'Demo Date (IST):', kn: 'ಡೆಮೊ ದಿನಾಂಕ (IST):' },
  'date.today': { en: 'Today (Day 0)', kn: 'ಇಂದು (ದಿನ 0)' },
  'date.nextDay': { en: 'Next Day (+1d)', kn: 'ಮುಂದಿನ ದಿನ (+1)' },
  'date.day5': { en: 'Day +5', kn: 'ದಿನ +5' },
  'date.reset': { en: 'Reset', kn: 'ಮರುಹೊಂದಿಸಿ' },

  // Citizen Portal Tabs & Labels
  'cit.overview': { en: 'Overview', kn: 'ಅವಲೋಕನ' },
  'cit.history': { en: '30-Day History', kn: '30 ದಿನಗಳ ಇತಿಹಾಸ' },
  'cit.alerts': { en: 'Alerts & Disputes', kn: 'ಎಚ್ಚರಿಕೆಗಳು ಮತ್ತು ತಕರಾರುಗಳು' },
  'cit.limits': { en: 'Voluntary Limits', kn: 'ಸ್ವಯಂಪ್ರೇರಿತ ಮಿತಿಗಳು' },
  'cit.events': { en: 'Event Requests', kn: 'ಈವೆಂಟ್ ವಿನಂತಿಗಳು' },
  'cit.support': { en: 'Support & Referrals', kn: 'ಸಹಾಯ ಮತ್ತು ಶಿಫಾರಸುಗಳು' },
  'cit.notifications': { en: 'Notifications', kn: 'ಅಧಿಸೂಚನೆಗಳು' },
  'cit.privacy': { en: 'Privacy', kn: 'ಗೌಪ್ಯತೆ' },
  'cit.eventVault': { en: 'Event Vault', kn: 'ಈವೆಂಟ್ ವಾಲ್ಟ್' },
  'cit.eventVaultTitle': { en: 'Event Vault · 1-Day Approved Limits', kn: 'ಈವೆಂಟ್ ವಾಲ್ಟ್ · 1-ದಿನದ ಅನುಮೋದಿತ ಮಿತಿಗಳು' },
  'cit.remainingLimit': { en: 'Remaining Limit', kn: 'ಉಳಿದ ಮಿತಿ' },
  'cit.dailyRemaining': { en: 'Daily Remaining', kn: 'ದೈನಂದಿನ ಉಳಿದ ಮಿತಿ' },
  'cit.weeklyRemaining': { en: 'Weekly Remaining', kn: 'ಸಾಪ್ತಾಹಿಕ ಉಳಿದ ಮಿತಿ' },
  'cit.monthlyRemaining': { en: 'Monthly Remaining', kn: 'ಮಾಸಿಕ ಉಳಿದ ಮಿತಿ' },
  'cit.purchases30d': { en: '30-Day Purchases', kn: '30 ದಿನಗಳ ಖರೀದಿಗಳು' },
  'cit.openEvents': { en: 'Open Event Requests', kn: 'ಈವೆಂಟ್ ವಿನಂತಿಗಳನ್ನು ತೆರೆಯಿರಿ' },
  'cit.setVoluntaryCap': { en: 'Set Voluntary Lower Limit', kn: 'ಸ್ವಯಂಪ್ರೇರಿತ ಕಡಿಮೆ ಮಿತಿ ನಿಗದಿಪಡಿಸಿ' },
  'cit.remainingVsUsage': { en: 'Remaining Allowance vs. Usage', kn: 'ಉಳಿದ ಮಿತಿ ಮತ್ತು ಬಳಕೆ' },
  'cit.policyTransparency': { en: 'Policy Transparency', kn: 'ನೀತಿ ಪಾರದರ್ಶಕತೆ' },
  'cit.maxBuyableNow': { en: 'Max Buyable Now', kn: 'ಈಗ ಖರೀದಿಸಬಹುದಾದ ಗರಿಷ್ಠ ಮಿತಿ' },
  'cit.historyTitle': { en: '30-Day Purchase History', kn: '30 ದಿನಗಳ ಖರೀದಿ ಇತಿಹಾಸ' },
  'cit.voluntaryLimitsTitle': { en: 'Voluntary Personal Limits', kn: 'ಸ್ವಯಂಪ್ರೇರಿತ ವೈಯಕ್ತಿಕ ಮಿತಿಗಳು' },
  'cit.saveLimits': { en: 'Save Voluntary Limits', kn: 'ಸ್ವಯಂಪ್ರೇರಿತ ಮಿತಿಗಳನ್ನು ಉಳಿಸಿ' },
  'cit.explainableAlerts': { en: 'Explainable Alerts (Human Review)', kn: 'ವಿವರಿಸಬಹುದಾದ ಎಚ್ಚರಿಕೆಗಳು (ಮಾನವ ಪರಿಶೀಲನೆ)' },
  'cit.submitDisputeTitle': { en: 'Submit a Transaction Dispute', kn: 'ವಹಿವಾಟು ತಕರಾರು ಸಲ್ಲಿಸಿ' },
  'cit.submitDispute': { en: 'Submit Dispute', kn: 'ತಕರಾರು ಸಲ್ಲಿಸಿ' },
  'cit.volumeNote': {
    en: 'ml (spirits 42.8% eq. — beer & wine auto-adjusted by strength)',
    kn: 'ml (42.8% ಸ್ಪಿರಿಟ್ಸ್ ಸಮಾನ — ಬಿಯರ್ ಮತ್ತು ವೈನ್ ಶಕ್ತಿಗೆ ಅನುಗುಣವಾಗಿ ಹೊಂದಿಸಲಾಗಿದೆ)',
  },

  // Shopkeeper Portal Tabs & Labels
  'sk.dashboard': { en: 'Dashboard', kn: 'ಡ್ಯಾಶ್‌ಬೋರ್ಡ್' },
  'sk.verify': { en: 'Verify Customer', kn: 'ಗ್ರಾಹಕರ ಪರಿಶೀಲನೆ' },
  'sk.sales': { en: 'Sales & History', kn: 'ಮಾರಾಟ ಮತ್ತು ಇತಿಹಾಸ' },
  'sk.logs': { en: 'Verification Logs', kn: 'ಪರಿಶೀಲನಾ ಲಾಗ್‌ಗಳು' },
  'sk.privacy': { en: 'Privacy & OVSE Status', kn: 'ಗೌಪ್ಯತೆ ಮತ್ತು OVSE ಸ್ಥಿತಿ' },
  'sk.eligible': { en: 'Eligible', kn: 'ಅರ್ಹರು' },
  'sk.notEligible': { en: 'Not Eligible', kn: 'ಅರ್ಹರಲ್ಲ' },
  'sk.limitsTriple': {
    en: 'Daily / Weekly / Monthly Limit',
    kn: 'ದೈನಂದಿನ / ಸಾಪ್ತಾಹಿಕ / ಮಾಸಿಕ ಮಿತಿ',
  },
  'sk.selectPack': { en: 'Select Bottle / Pack', kn: 'ಬಾಟಲಿ / ಪ್ಯಾಕ್ ಆಯ್ಕೆಮಾಡಿ' },
  'sk.overLimit': { en: 'Over limit', kn: 'ಮಿತಿ ಮೀರಿದೆ' },
  'sk.approveRecord': { en: 'Approve & Record Sale', kn: 'ಮಾರಾಟ ಅನುಮೋದಿಸಿ ಮತ್ತು ದಾಖಲಿಸಿ' },
  'sk.recordingSale': { en: 'Recording Sale...', kn: 'ಮಾರಾಟ ದಾಖಲಾಗುತ್ತಿದೆ...' },
  'sk.clearTerminal': { en: 'Cancel / Clear Terminal', kn: 'ರದ್ದುಮಾಡಿ / ಟರ್ಮಿನಲ್ ತೆರವುಗೊಳಿಸಿ' },
  'sk.verificationResult': { en: 'Verification Result', kn: 'ಪರಿಶೀಲನಾ ಫಲಿತಾಂಶ' },
  'sk.quotaAvailability': { en: 'Anonymous Quota Availability', kn: 'ಅನಾಮಧೇಯ ಮಿತಿ ಲಭ್ಯತೆ' },
  'sk.authorizePurchase': { en: 'Authorize Purchase', kn: 'ಖರೀದಿ ಅನುಮೋದಿಸಿ' },
  'sk.packHelper': {
    en: 'Stronger drinks count more than beer so limits stay fair without math.',
    kn: 'ಲೆಕ್ಕಾಚಾರವಿಲ್ಲದೆ ಮಿತಿಗಳು ನ್ಯಾಯಯುತವಾಗಿರಲು ಹೆಚ್ಚು ಶಕ್ತಿಯ ಪಾನೀಯಗಳು ಬಿಯರ್‌ಗಿಂತ ಹೆಚ್ಚು ಎಣಿಕೆಯಾಗುತ್ತವೆ.',
  },
  'sk.customSpirits': { en: 'Custom ml (Spirits 42.8%)', kn: 'ಕಸ್ಟಮ್ ml (ಸ್ಪಿರಿಟ್ಸ್ 42.8%)' },
  'sk.networkOnline': { en: 'Network: Online', kn: 'ನೆಟ್‌ವರ್ಕ್: ಆನ್‌ಲೈನ್' },
  'sk.simulateOffline': { en: 'Simulate Offline Mode', kn: 'ಆಫ್‌ಲೈನ್ ಮೋಡ್ ಅನುಕರಿಸಿ' },
  'sk.offlineMode': { en: 'Offline Mode', kn: 'ಆಫ್‌ಲೈನ್ ಮೋಡ್' },
  'sk.pendingSync': { en: 'Pending Sync', kn: 'ಸಿಂಕ್ ಬಾಕಿ ಇದೆ' },
  'sk.syncNow': { en: 'Sync Now', kn: 'ಈಗಲೇ ಸಿಂಕ್ ಮಾಡಿ' },
  'sk.backOnlineSynced': { en: 'Back Online — Synced', kn: 'ಆನ್‌ಲೈನ್‌ಗೆ ಮರಳಿದೆ — ಸಿಂಕ್ ಆಗಿದೆ' },
  'sk.offlineBeforeMatch': {
    en: 'Offline Mode — New customer verification paused (internet required to check live limits across shops and prevent double-buying).',
    kn: 'ಆಫ್‌ಲೈನ್ ಮೋಡ್ — ಹೊಸ ಗ್ರಾಹಕರ ಪರಿಶೀಲನೆ ತಡೆಹಿಡಿಯಲಾಗಿದೆ (ಅಂಗಡಿಗಳ ನಡುವೆ ಲೈವ್ ಮಿತಿ ಪರೀಕ್ಷಿಸಲು ಮತ್ತು ದುಪ್ಪಟ್ಟು ಖರೀದಿ ತಡೆಯಲು ಇಂಟರ್ನೆಟ್ ಅಗತ್ಯವಿದೆ).',
  },
  'sk.offlineAfterMatch': {
    en: 'Connection lost after verification — sale will be saved safely on this device and queued for sync.',
    kn: 'ಪರಿಶೀಲನೆಯ ನಂತರ ಸಂಪರ್ಕ ಕಡಿತಗೊಂಡಿದೆ — ಮಾರಾಟವನ್ನು ಈ ಸಾಧನದಲ್ಲಿ ಸುರಕ್ಷಿತವಾಗಿ ಉಳಿಸಿ ಸಿಂಕ್‌ಗಾಗಿ ಸರದಿಯಲ್ಲಿಡಲಾಗುವುದು.',
  },
  'sk.offlineNote': {
    en: 'Protects mid-sale receipts during Wi-Fi drops while blocking unverified offline bypasses.',
    kn: 'ವೈ-ಫೈ ಕಡಿತದ ಸಮಯದಲ್ಲಿ ಮಾರಾಟದ ರಸೀದಿಗಳನ್ನು ರಕ್ಷಿಸುತ್ತದೆ ಮತ್ತು ಪರಿಶೀಲಿಸದ ಆಫ್‌ಲೈನ್ ಮಾರಾಟವನ್ನು ತಡೆಯುತ್ತದೆ.',
  },
  'sk.savedOfflineBadge': { en: 'Saved Offline · Pending Sync', kn: 'ಆಫ್‌ಲೈನ್‌ನಲ್ಲಿ ಉಳಿಸಲಾಗಿದೆ · ಸಿಂಕ್ ಬಾಕಿ ಇದೆ' },

  // Govt / Excise Admin Portal Tabs
  'adm.overview': { en: 'Overview & Map', kn: 'ಅವಲೋಕನ ಮತ್ತು ನಕ್ಷೆ' },
  'adm.eventApprovals': { en: 'Event Limit Approvals', kn: 'ಈವೆಂಟ್ ಮಿತಿ ಅನುಮೋದನೆಗಳು' },
  'adm.alerts': { en: 'Risk Alerts', kn: 'ಅಪಾಯದ ಎಚ್ಚರಿಕೆಗಳು' },
  'adm.shops': { en: 'Shops & Compliance', kn: 'ಅಂಗಡಿಗಳು ಮತ್ತು ಅನುಸರಣೆ' },
  'adm.transactions': { en: 'Transactions', kn: 'ವಹಿವಾಟುಗಳು' },
  'adm.forecasts': { en: 'Demand Forecast', kn: 'ಬೇಡಿಕೆ ಮುನ್ಸೂಚನೆ' },
  'adm.referrals': { en: 'Referrals Summary', kn: 'ಶಿಫಾರಸುಗಳ ಸಾರಾಂಶ' },
  'adm.disputes': { en: 'Disputes', kn: 'ತಕರಾರುಗಳು' },
  'adm.policy': { en: 'Demo Policy', kn: 'ಡೆಮೊ ನೀತಿ' },
  'adm.audit': { en: 'Audit Logs', kn: 'ಆಡಿಟ್ ಲಾಗ್‌ಗಳು' },

  // Healthcare Portal Tabs
  'hc.overview': { en: 'Aggregated Trends', kn: 'ಸಮಗ್ರ ಪ್ರವೃತ್ತಿಗಳು' },
  'hc.areas': { en: 'Area Cohorts', kn: 'ಪ್ರದೇಶದ ಗುಂಪುಗಳು' },
  'hc.planning': { en: 'Demand Planning', kn: 'ಬೇಡಿಕೆ ಯೋಜನೆ' },
  'hc.referrals': { en: 'Referral Management', kn: 'ಶಿಫಾರಸು ನಿರ್ವಹಣೆ' },
  'hc.resources': { en: 'Support Directory', kn: 'ಸಹಾಯ ಸೇವೆಗಳ ಪಟ್ಟಿ' },
  'hc.audit': { en: 'Access Audit Log', kn: 'ಪ್ರವೇಶ ಆಡಿಟ್ ಲಾಗ್' },

  // Home / Landing Page
  'landing.brandSubtitle': { en: 'Civic Prototype', kn: 'ಸಿವಿಕ್ ಮೂಲಮಾದರಿ' },
  'landing.nav.portals': { en: 'Portals', kn: 'ಪೋರ್ಟಲ್‌ಗಳು' },
  'landing.nav.ai': { en: 'AI & Analytics', kn: 'AI ಮತ್ತು ವಿಶ್ಲೇಷಣೆ' },
  'landing.nav.trust': { en: 'Privacy & Trust', kn: 'ಗೌಪ್ಯತೆ ಮತ್ತು ನಂಬಿಕೆ' },
  'landing.nav.faq': { en: 'FAQs', kn: 'ಸಾಮಾನ್ಯ ಪ್ರಶ್ನೆಗಳು' },
  'landing.nav.launchDemo': { en: 'Launch Demo', kn: 'ಡೆಮೊ ಪ್ರಾರಂಭಿಸಿ' },

  'landing.hero.badge': {
    en: 'Civic Regulation & Support Platform · Bengaluru & Karnataka',
    kn: 'ನಾಗರಿಕ ನಿಯಂತ್ರಣ ಮತ್ತು ಬೆಂಬಲ ವೇದಿಕೆ · ಬೆಂಗಳೂರು ಮತ್ತು ಕರ್ನಾಟಕ',
  },
  'landing.hero.titleBefore': {
    en: 'Responsible regulation, built for ',
    kn: 'ಜವಾಬ್ದಾರಿಯುತ ನಿಯಂತ್ರಣ, ',
  },
  'landing.hero.titleHighlight': { en: 'transparency', kn: 'ಪಾರದರ್ಶಕತೆ' },
  'landing.hero.titleAfter': {
    en: ' and public trust.',
    kn: ' ಮತ್ತು ಸಾರ್ವಜನಿಕ ನಂಬಿಕೆಗಾಗಿ ನಿರ್ಮಿಸಲಾಗಿದೆ.',
  },
  'landing.hero.subtitle': {
    en: 'CiviTrack unifies simulated identity verification, configurable common limits, explainable AI/ML anomaly monitoring, demand forecasting, and voluntary support — across four distinct role portals.',
    kn: 'CiviTrack ಸಿಮ್ಯುಲೇಟೆಡ್ ಗುರುತಿನ ಪರಿಶೀಲನೆ, ಬದಲಾಯಿಸಬಹುದಾದ ಸಾಮಾನ್ಯ ಮಿತಿಗಳು, ವಿವರಿಸಬಹುದಾದ AI/ML ಅಸಹಜತೆ ಮೇಲ್ವಿಚಾರಣೆ, ಬೇಡಿಕೆ ಮುನ್ಸೂಚನೆ ಮತ್ತು ಸ್ವಯಂಪ್ರೇರಿತ ಬೆಂಬಲವನ್ನು ನಾಲ್ಕು ಪ್ರತ್ಯೇಕ ಪೋರ್ಟಲ್‌ಗಳ ಮೂಲಕ ಒಗ್ಗೂಡಿಸುತ್ತದೆ.',
  },
  'landing.hero.ctaPrimary': { en: 'Explore the 4 Portals', kn: '4 ಪೋರ್ಟಲ್‌ಗಳನ್ನು ಅನ್ವೇಷಿಸಿ' },
  'landing.hero.ctaSecondary': { en: 'How Our AI Works', kn: 'ನಮ್ಮ AI ಹೇಗೆ ಕಾರ್ಯನಿರ್ವಹಿಸುತ್ತದೆ' },
  'landing.hero.disclaimer': {
    en: 'Disclaimer: Uses fictional demo data only. No real Aadhaar numbers, biometrics, or government integrations.',
    kn: 'ಹಕ್ಕು ನಿರಾಕರಣೆ: ಕಾಲ್ಪನಿಕ ಡೆಮೊ ಡೇಟಾವನ್ನು ಮಾತ್ರ ಬಳಸಲಾಗುತ್ತದೆ. ಯಾವುದೇ ನಿಜವಾದ ಆಧಾರ್ ಸಂಖ್ಯೆಗಳು, ಬಯೋಮೆಟ್ರಿಕ್ಸ್ ಅಥವಾ ಸರ್ಕಾರಿ ಸಂಪರ್ಕಗಳಿಲ್ಲ.',
  },

  'landing.preview.weeklyAllowance': { en: 'Weekly Allowance', kn: 'ಸಾಪ್ತಾಹಿಕ ಮಿತಿ' },
  'landing.preview.demo': { en: 'Demo', kn: 'ಡೆಮೊ' },
  'landing.preview.mlLeft': { en: '/ 540 ml left', kn: '/ 540 ml ಉಳಿದಿದೆ' },
  'landing.preview.advisoryTitle': { en: 'Rule-Based Advisory · Review', kn: 'ನಿಯಮ-ಆಧಾರಿತ ಸಲಹೆ · ಪರಿಶೀಲನೆ' },
  'landing.preview.advisoryRoute': {
    en: 'Indiranagar → Whitefield (~11.9 km in 22 min)',
    kn: 'ಇಂದಿರಾನಗರ → ವೈಟ್‌ಫೀಲ್ಡ್ (22 ನಿಮಿಷಗಳಲ್ಲಿ ~11.9 ಕಿ.ಮೀ)',
  },
  'landing.preview.advisoryNote': {
    en: 'Sale allowed · queued for human review',
    kn: 'ಮಾರಾಟಕ್ಕೆ ಅನುಮತಿ · ಮಾನವ ಪರಿಶೀಲನೆಗೆ ಸರದಿಯಲ್ಲಿದೆ',
  },

  'landing.strip.zeroAadhaar': { en: 'Zero Real Aadhaar', kn: 'ನಿಜವಾದ ಆಧಾರ್ ಇಲ್ಲ' },
  'landing.strip.hitl': { en: 'Human-in-the-Loop AI', kn: 'ಮಾನವ ಪರಿಶೀಲನೆಯ AI' },
  'landing.strip.commonCaps': { en: 'Common Policy Caps', kn: 'ಸಾಮಾನ್ಯ ನೀತಿ ಮಿತಿಗಳು' },
  'landing.strip.anonHealth': { en: 'Anonymised Healthcare', kn: 'ಅನಾಮಧೇಯ ಆರೋಗ್ಯ ಸೇವೆ' },
  'landing.strip.simData': { en: 'Simulated Karnataka Data', kn: 'ಸಿಮ್ಯುಲೇಟೆಡ್ ಕರ್ನಾಟಕ ಡೇಟಾ' },

  'landing.portals.eyebrow': { en: 'Role-Based Architecture', kn: 'ಪಾತ್ರ-ಆಧಾರಿತ ವಿನ್ಯಾಸ' },
  'landing.portals.heading': {
    en: 'Four focused portals, one verifiable backend.',
    kn: 'ನಾಲ್ಕು ಕೇಂದ್ರೀಕೃತ ಪೋರ್ಟಲ್‌ಗಳು, ಒಂದೇ ಪರಿಶೀಲಿಸಬಹುದಾದ ಬ್ಯಾಕೆಂಡ್.',
  },
  'landing.portals.subtitle': {
    en: 'Every permission is enforced server-side with Express and JWT role verification — never just hidden buttons in the interface.',
    kn: 'ಪ್ರತಿಯೊಂದು ಅನುಮತಿಯನ್ನೂ Express ಮತ್ತು JWT ಪಾತ್ರ ಪರಿಶೀಲನೆಯೊಂದಿಗೆ ಸರ್ವರ್ ಬದಿಯಲ್ಲಿ ಜಾರಿಗೊಳಿಸಲಾಗುತ್ತದೆ — ಕೇವಲ ಇಂಟರ್‌ಫೇಸ್‌ನಲ್ಲಿ ಬಟನ್‌ಗಳನ್ನು ಮರೆಮಾಡುವುದಿಲ್ಲ.',
  },
  'landing.portals.previewHeader': { en: 'CiviTrack Preview', kn: 'CiviTrack ಪೂರ್ವವೀಕ್ಷಣೆ' },
  'landing.portals.simulated': { en: 'Simulated', kn: 'ಸಿಮ್ಯುಲೇಟೆಡ್' },
  'landing.portals.roleScope': { en: 'Role Scope', kn: 'ಪಾತ್ರದ ವ್ಯಾಪ್ತಿ' },
  'landing.portals.accessCheck': { en: 'Access Check', kn: 'ಪ್ರವೇಶ ಪರಿಶೀಲನೆ' },
  'landing.portals.stackNote': {
    en: 'Connected live to Node.js/Express, an in-memory JavaScript store, and explainable JavaScript analytics modules for demonstration.',
    kn: 'ಪ್ರದರ್ಶನಕ್ಕಾಗಿ Node.js/Express, ಇನ್-ಮೆಮೊರಿ JavaScript ಸ್ಟೋರ್ ಮತ್ತು ವಿವರಿಸಬಹುದಾದ JavaScript ವಿಶ್ಲೇಷಣಾ ಮಾಡ್ಯೂಲ್‌ಗಳಿಗೆ ಲೈವ್ ಆಗಿ ಸಂಪರ್ಕಿಸಲಾಗಿದೆ.',
  },

  'landing.portal.citizen.label': { en: 'Citizen', kn: 'ನಾಗರಿಕ' },
  'landing.portal.citizen.badge': { en: 'Citizen Portal', kn: 'ನಾಗರಿಕ ಪೋರ್ಟಲ್' },
  'landing.portal.citizen.cta': { en: 'Open Citizen Demo', kn: 'ನಾಗರಿಕ ಡೆಮೊ ತೆರೆಯಿರಿ' },
  'landing.portal.citizen.headline': {
    en: 'Full clarity over your own allowance, alerts & voluntary caps.',
    kn: 'ನಿಮ್ಮ ಸ್ವಂತ ಮಿತಿ, ಎಚ್ಚರಿಕೆಗಳು ಮತ್ತು ಸ್ವಯಂಪ್ರೇರಿತ ಮಿತಿಗಳ ಮೇಲೆ ಸಂಪೂರ್ಣ ಸ್ಪಷ್ಟತೆ.',
  },
  'landing.portal.citizen.summary': {
    en: 'Citizens view remaining daily, weekly, and monthly limits, inspect a 30-day purchase log, challenge suspicious flags, and opt into confidential support whenever they choose.',
    kn: 'ನಾಗರಿಕರು ಉಳಿದ ದೈನಂದಿನ, ಸಾಪ್ತಾಹಿಕ ಮತ್ತು ಮಾಸಿಕ ಮಿತಿಗಳನ್ನು ನೋಡಬಹುದು, 30 ದಿನಗಳ ಖರೀದಿ ದಾಖಲೆಯನ್ನು ಪರಿಶೀಲಿಸಬಹುದು, ಅನುಮಾನಾಸ್ಪದ ಗುರುತುಗಳನ್ನು ಪ್ರಶ್ನಿಸಬಹುದು ಮತ್ತು ಬೇಕಾದಾಗ ಗೌಪ್ಯ ಬೆಂಬಲವನ್ನು ಆಯ್ಕೆ ಮಾಡಬಹುದು.',
  },
  'landing.portal.citizen.p1': {
    en: '30-day personal history with plain-English alert explanations',
    kn: 'ಸರಳ ವಿವರಣೆಯ ಎಚ್ಚರಿಕೆಗಳೊಂದಿಗೆ 30 ದಿನಗಳ ವೈಯಕ್ತಿಕ ಇತಿಹಾಸ',
  },
  'landing.portal.citizen.p2': {
    en: 'Voluntary lower personal caps (never above common policy)',
    kn: 'ಸ್ವಯಂಪ್ರೇರಿತ ಕಡಿಮೆ ವೈಯಕ್ತಿಕ ಮಿತಿಗಳು (ಸಾಮಾನ್ಯ ನೀತಿಗಿಂತ ಎಂದಿಗೂ ಹೆಚ್ಚಲ್ಲ)',
  },
  'landing.portal.citizen.p3': {
    en: 'One-click transaction disputes and privacy toggles',
    kn: 'ಒಂದೇ ಕ್ಲಿಕ್‌ನಲ್ಲಿ ವಹಿವಾಟು ತಕರಾರುಗಳು ಮತ್ತು ಗೌಪ್ಯತೆ ನಿಯಂತ್ರಣಗಳು',
  },

  'landing.portal.shopkeeper.label': { en: 'Shopkeeper', kn: 'ಅಂಗಡಿಯವರು' },
  'landing.portal.shopkeeper.badge': { en: 'Shopkeeper Portal', kn: 'ಅಂಗಡಿಯವರ ಪೋರ್ಟಲ್' },
  'landing.portal.shopkeeper.cta': { en: 'Open Shopkeeper Demo', kn: 'ಅಂಗಡಿಯವರ ಡೆಮೊ ತೆರೆಯಿರಿ' },
  'landing.portal.shopkeeper.headline': {
    en: 'Fast, privacy-safe purchase verification at the counter.',
    kn: 'ಕೌಂಟರ್‌ನಲ್ಲಿ ವೇಗವಾದ, ಗೌಪ್ಯತೆ-ಸುರಕ್ಷಿತ ಖರೀದಿ ಪರಿಶೀಲನೆ.',
  },
  'landing.portal.shopkeeper.summary': {
    en: 'Designed around a prominent Quick Verify action. Shopkeepers see eligibility and remaining allowance buckets — never a citizen’s cross-shop personal history.',
    kn: 'ತ್ವರಿತ ಪರಿಶೀಲನಾ ಕ್ರಿಯೆಯ ಸುತ್ತ ವಿನ್ಯಾಸಗೊಳಿಸಲಾಗಿದೆ. ಅಂಗಡಿಯವರು ಅರ್ಹತೆ ಮತ್ತು ಉಳಿದ ಮಿತಿಗಳನ್ನು ಮಾತ್ರ ನೋಡುತ್ತಾರೆ — ನಾಗರಿಕರ ಇತರ ಅಂಗಡಿಗಳ ವೈಯಕ್ತಿಕ ಇತಿಹಾಸವನ್ನು ಎಂದಿಗೂ ನೋಡುವುದಿಲ್ಲ.',
  },
  'landing.portal.shopkeeper.p1': {
    en: 'Simulated CiviTrack ID verification in under 2 seconds',
    kn: '2 ಸೆಕೆಂಡುಗಳ ಒಳಗೆ ಸಿಮ್ಯುಲೇಟೆಡ್ CiviTrack ID ಪರಿಶೀಲನೆ',
  },
  'landing.portal.shopkeeper.p2': {
    en: 'Automatic stock deduction & low-stock alerts',
    kn: 'ಸ್ವಯಂಚಾಲಿತ ಸ್ಟಾಕ್ ಕಡಿತ ಮತ್ತು ಕಡಿಮೆ-ಸ್ಟಾಕ್ ಎಚ್ಚರಿಕೆಗಳು',
  },
  'landing.portal.shopkeeper.p3': {
    en: 'Advisory warnings never auto-block or punish customers',
    kn: 'ಸಲಹಾ ಎಚ್ಚರಿಕೆಗಳು ಗ್ರಾಹಕರನ್ನು ಸ್ವಯಂಚಾಲಿತವಾಗಿ ತಡೆಯುವುದಿಲ್ಲ ಅಥವಾ ಶಿಕ್ಷಿಸುವುದಿಲ್ಲ',
  },

  'landing.portal.admin.label': { en: 'Government Admin', kn: 'ಸರ್ಕಾರಿ ಆಡಳಿತ' },
  'landing.portal.admin.badge': { en: 'Government Admin Portal', kn: 'ಸರ್ಕಾರಿ ಆಡಳಿತ ಪೋರ್ಟಲ್' },
  'landing.portal.admin.cta': { en: 'Open Government Admin Demo', kn: 'ಸರ್ಕಾರಿ ಆಡಳಿತ ಡೆಮೊ ತೆರೆಯಿರಿ' },
  'landing.portal.admin.headline': {
    en: 'Regional oversight, demand forecasting & human-reviewed alerts.',
    kn: 'ಪ್ರಾದೇಶಿಕ ಮೇಲ್ವಿಚಾರಣೆ, ಬೇಡಿಕೆ ಮುನ್ಸೂಚನೆ ಮತ್ತು ಮಾನವ-ಪರಿಶೀಲಿತ ಎಚ್ಚರಿಕೆಗಳು.',
  },
  'landing.portal.admin.summary': {
    en: 'Monitor Karnataka and Bengaluru zones, review flagged proxy or anomaly alerts with contributing factors, adjust common demo policy settings, and audit every action.',
    kn: 'ಕರ್ನಾಟಕ ಮತ್ತು ಬೆಂಗಳೂರು ವಲಯಗಳನ್ನು ಮೇಲ್ವಿಚಾರಣೆ ಮಾಡಿ, ಕಾರಣವಾದ ಅಂಶಗಳೊಂದಿಗೆ ಪ್ರಾಕ್ಸಿ ಅಥವಾ ಅಸಹಜತೆ ಎಚ್ಚರಿಕೆಗಳನ್ನು ಪರಿಶೀಲಿಸಿ, ಸಾಮಾನ್ಯ ಡೆಮೊ ನೀತಿಗಳನ್ನು ಹೊಂದಿಸಿ ಮತ್ತು ಪ್ರತಿಯೊಂದು ಕ್ರಿಯೆಯನ್ನು ಆಡಿಟ್ ಮಾಡಿ.',
  },
  'landing.portal.admin.p1': {
    en: 'Interactive zone analytics & 14-day simulated forecasts',
    kn: 'ಸಂವಾದಾತ್ಮಕ ವಲಯ ವಿಶ್ಲೇಷಣೆ ಮತ್ತು 14 ದಿನಗಳ ಸಿಮ್ಯುಲೇಟೆಡ್ ಮುನ್ಸೂಚನೆಗಳು',
  },
  'landing.portal.admin.p2': {
    en: 'Human-in-the-loop alert clearing & dispute resolution',
    kn: 'ಮಾನವ ಪರಿಶೀಲನೆಯ ಎಚ್ಚರಿಕೆ ವಿಲೇವಾರಿ ಮತ್ತು ತಕರಾರು ಪರಿಹಾರ',
  },
  'landing.portal.admin.p3': {
    en: 'Versioned common policy limits with immutable audit logs',
    kn: 'ಬದಲಾಯಿಸಲಾಗದ ಆಡಿಟ್ ಲಾಗ್‌ಗಳೊಂದಿಗೆ ಆವೃತ್ತಿಗೊಳಿಸಿದ ಸಾಮಾನ್ಯ ನೀತಿ ಮಿತಿಗಳು',
  },

  'landing.portal.healthcare.label': { en: 'Healthcare & Support', kn: 'ಆರೋಗ್ಯ ಮತ್ತು ಸಹಾಯ' },
  'landing.portal.healthcare.badge': { en: 'Healthcare & Support Portal', kn: 'ಆರೋಗ್ಯ ಮತ್ತು ಸಹಾಯ ಪೋರ್ಟಲ್' },
  'landing.portal.healthcare.cta': { en: 'Open Healthcare & Support Demo', kn: 'ಆರೋಗ್ಯ ಮತ್ತು ಸಹಾಯ ಡೆಮೊ ತೆರೆಯಿರಿ' },
  'landing.portal.healthcare.headline': {
    en: 'Anonymised public-health trends — zero identifiable histories.',
    kn: 'ಅನಾಮಧೇಯ ಸಾರ್ವಜನಿಕ ಆರೋಗ್ಯ ಪ್ರವೃತ್ತಿಗಳು — ಯಾವುದೇ ಗುರುತಿಸಬಹುದಾದ ಇತಿಹಾಸಗಳಿಲ್ಲ.',
  },
  'landing.portal.healthcare.summary': {
    en: 'Public-health teams plan voluntary outreach using district and age-band aggregates only. Small cohorts below 5 distinct citizens are suppressed at the API level.',
    kn: 'ಸಾರ್ವಜನಿಕ ಆರೋಗ್ಯ ತಂಡಗಳು ಜಿಲ್ಲೆ ಮತ್ತು ವಯೋಮಾನದ ಒಟ್ಟು ಅಂಕಿಅಂಶಗಳನ್ನು ಮಾತ್ರ ಬಳಸಿ ಸ್ವಯಂಪ್ರೇರಿತ ಸೇವೆಗಳನ್ನು ಯೋಜಿಸುತ್ತವೆ. 5 ಕ್ಕಿಂತ ಕಡಿಮೆ ನಾಗರಿಕರ ಸಣ್ಣ ಗುಂಪುಗಳನ್ನು API ಮಟ್ಟದಲ್ಲಿ ಮರೆಮಾಡಲಾಗುತ್ತದೆ.',
  },
  'landing.portal.healthcare.p1': {
    en: 'Strict aggregate-only APIs with minimum cohort suppression',
    kn: 'ಕನಿಷ್ಠ ಗುಂಪು ಮರೆಮಾಚುವಿಕೆಯೊಂದಿಗೆ ಕಟ್ಟುನಿಟ್ಟಾದ ಸಮಗ್ರ-ಮಾತ್ರ APIಗಳು',
  },
  'landing.portal.healthcare.p2': {
    en: 'Anonymous voluntary referral demand by area',
    kn: 'ಪ್ರದೇಶವಾರು ಅನಾಮಧೇಯ ಸ್ವಯಂಪ್ರೇರಿತ ಶಿಫಾರಸು ಬೇಡಿಕೆ',
  },
  'landing.portal.healthcare.p3': {
    en: 'Demand planning without linking back to individuals',
    kn: 'ವ್ಯಕ್ತಿಗಳಿಗೆ ಸಂಪರ್ಕ ಕಲ್ಪಿಸದೆ ಬೇಡಿಕೆ ಯೋಜನೆ',
  },

  'landing.ai.eyebrow': { en: 'Honest, Explainable Intelligence', kn: 'ಪ್ರಾಮಾಣಿಕ, ವಿವರಿಸಬಹುದಾದ ಬುದ್ಧಿಮತ್ತೆ' },
  'landing.ai.heading': {
    en: 'Clear separation between trained ML, rules & statistics.',
    kn: 'ತರಬೇತಿ ಪಡೆದ ML, ನಿಯಮಗಳು ಮತ್ತು ಅಂಕಿಅಂಶಗಳ ನಡುವೆ ಸ್ಪಷ್ಟ ಪ್ರತ್ಯೇಕತೆ.',
  },
  'landing.ai.subtitle': {
    en: 'We never slap an “AI” badge on black-box guesses. Every alert stores its exact method type, contributing factors, and simulated-data caveat.',
    kn: 'ನಾವು ಅಸ್ಪಷ್ಟ ಊಹೆಗಳಿಗೆ “AI” ಹಣೆಪಟ್ಟಿಯನ್ನು ಅಂಟಿಸುವುದಿಲ್ಲ. ಪ್ರತಿಯೊಂದು ಎಚ್ಚರಿಕೆಯೂ ತನ್ನ ನಿಖರವಾದ ವಿಧಾನ, ಕಾರಣವಾದ ಅಂಶಗಳು ಮತ್ತು ಸಿಮ್ಯುಲೇಟೆಡ್-ಡೇಟಾ ಸೂಚನೆಯನ್ನು ಸಂಗ್ರಹಿಸುತ್ತದೆ.',
  },
  'landing.ai.m1.tag': { en: 'Transparent Rule-Based Checks', kn: 'ಪಾರದರ್ಶಕ ನಿಯಮ-ಆಧಾರಿತ ತಪಾಸಣೆಗಳು' },
  'landing.ai.m1.title': { en: 'Unusual Purchase Detection', kn: 'ಅಸಹಜ ಖರೀದಿ ಪತ್ತೆ' },
  'landing.ai.m1.desc': {
    en: 'Evaluates purchase size, amount, hour, weekend context, and ratio vs. recent average to surface statistical outliers with plain-English deviations.',
    kn: 'ಸರಳ ವಿವರಣೆಯೊಂದಿಗೆ ಅಂಕಿಅಂಶಗಳ ವ್ಯತ್ಯಾಸಗಳನ್ನು ತೋರಿಸಲು ಖರೀದಿ ಪ್ರಮಾಣ, ಮೊತ್ತ, ಸಮಯ, ವಾರಾಂತ್ಯ ಮತ್ತು ಇತ್ತೀಚಿನ ಸರಾಸರಿಯ ಅನುಪಾತವನ್ನು ಮೌಲ್ಯಮಾಪನ ಮಾಡುತ್ತದೆ.',
  },
  'landing.ai.m2.tag': { en: 'Deterministic Rule Engine', kn: 'ನಿರ್ದಿಷ್ಟ ನಿಯಮ ಎಂಜಿನ್' },
  'landing.ai.m2.title': { en: 'Proxy & Geo-Jump Detection', kn: 'ಪ್ರಾಕ್ಸಿ ಮತ್ತು ಭೌಗೋಳಿಕ-ಜಂಪ್ ಪತ್ತೆ' },
  'landing.ai.m2.desc': {
    en: 'Computes Haversine GPS distance and elapsed minutes between purchases — flagging impossible travel (e.g., >8 km in 30 min) or rapid bursts for review.',
    kn: 'ಖರೀದಿಗಳ ನಡುವಿನ Haversine GPS ದೂರ ಮತ್ತು ಸಮಯವನ್ನು ಲೆಕ್ಕಹಾಕುತ್ತದೆ — ಅಸಾಧ್ಯವಾದ ಪ್ರಯಾಣ (ಉದಾ: 30 ನಿಮಿಷಗಳಲ್ಲಿ >8 ಕಿ.ಮೀ) ಅಥವಾ ತ್ವರಿತ ಖರೀದಿಗಳನ್ನು ಪರಿಶೀಲನೆಗಾಗಿ ಗುರುತಿಸುತ್ತದೆ.',
  },
  'landing.ai.m3.tag': { en: 'Statistical Baseline', kn: 'ಸಾಂಖ್ಯಿಕ ಆಧಾರರೇಖೆ' },
  'landing.ai.m3.title': { en: 'Behavioural & Early-Warning', kn: 'ನಡವಳಿಕೆ ಮತ್ತು ಮುನ್ನೆಚ್ಚರಿಕೆ' },
  'landing.ai.m3.desc': {
    en: 'Compares the last 14 days against a prior 60-day rolling baseline to spot gradual shifts. Framed strictly as optional wellness check-ins — never diagnoses.',
    kn: 'ಕ್ರಮೇಣ ಬದಲಾವಣೆಗಳನ್ನು ಗುರುತಿಸಲು ಕಳೆದ 14 ದಿನಗಳನ್ನು ಹಿಂದಿನ 60 ದಿನಗಳ ಆಧಾರರೇಖೆಗೆ ಹೋಲಿಸುತ್ತದೆ. ಇದು ಐಚ್ಛಿಕ ಕ್ಷೇಮ ತಪಾಸಣೆ ಮಾತ್ರ — ರೋಗನಿರ್ಣಯವಲ್ಲ.',
  },
  'landing.ai.m4.tag': { en: 'Statistical Baseline · Pure JS', kn: 'ಸಾಂಖ್ಯಿಕ ಆಧಾರರೇಖೆ · ಶುದ್ಧ JS' },
  'landing.ai.m4.title': { en: 'Area Demand Forecasting', kn: 'ಪ್ರದೇಶದ ಬೇಡಿಕೆ ಮುನ್ಸೂಚನೆ' },
  'landing.ai.m4.desc': {
    en: 'Blends day-of-week averages with trailing 7-day rolling and lag values per Bengaluru zone, reporting holdout MAE/RMSE backtest metrics on simulated data.',
    kn: 'ಬೆಂಗಳೂರು ವಲಯವಾರು ವಾರದ ದಿನದ ಸರಾಸರಿ ಮತ್ತು ಕಳೆದ 7 ದಿನಗಳ ಮೌಲ್ಯಗಳನ್ನು ಸಂಯೋಜಿಸುತ್ತದೆ ಮತ್ತು ಸಿಮ್ಯುಲೇಟೆಡ್ ಡೇಟಾದಲ್ಲಿ MAE/RMSE ಮಾಪನಗಳನ್ನು ವರದಿ ಮಾಡುತ್ತದೆ.',
  },

  'landing.trust.eyebrow': { en: 'Non-Negotiable Safeguards', kn: 'ರಾಜಿಯಾಗದ ಸುರಕ್ಷತಾ ಕ್ರಮಗಳು' },
  'landing.trust.heading': {
    en: 'Privacy, fairness & ethics enforced in code.',
    kn: 'ಕೋಡ್‌ನಲ್ಲಿಯೇ ಜಾರಿಗೊಳಿಸಲಾದ ಗೌಪ್ಯತೆ, ನ್ಯಾಯಸಮ್ಮತತೆ ಮತ್ತು ನೈತಿಕತೆ.',
  },
  'landing.trust.c1.title': { en: 'Zero Real Aadhaar or Biometrics', kn: 'ನಿಜವಾದ ಆಧಾರ್ ಅಥವಾ ಬಯೋಮೆಟ್ರಿಕ್ಸ್ ಇಲ್ಲ' },
  'landing.trust.c1.body': {
    en: 'Uses fictional CiviTrack IDs and anonymous tokens (e.g., CTK-89F2-BLR) only. No UIDAI or government integration.',
    kn: 'ಕಾಲ್ಪನಿಕ CiviTrack IDಗಳು ಮತ್ತು ಅನಾಮಧೇಯ ಟೋಕನ್‌ಗಳನ್ನು (ಉದಾ: CTK-89F2-BLR) ಮಾತ್ರ ಬಳಸುತ್ತದೆ. UIDAI ಅಥವಾ ಸರ್ಕಾರಿ ಸಂಪರ್ಕವಿಲ್ಲ.',
  },
  'landing.trust.c2.title': { en: 'Common, Non-Discriminatory Limits', kn: 'ಸಾಮಾನ್ಯ, ತಾರತಮ್ಯರಹಿತ ಮಿತಿಗಳು' },
  'landing.trust.c2.body': {
    en: 'Purchase caps are configurable demo policy settings — never derived from income, BPL/APL status, caste, or welfare eligibility.',
    kn: 'ಖರೀದಿ ಮಿತಿಗಳು ಬದಲಾಯಿಸಬಹುದಾದ ಡೆಮೊ ನೀತಿಗಳಾಗಿವೆ — ಆದಾಯ, BPL/APL ಸ್ಥಿತಿ, ಜಾತಿ ಅಥವಾ ಕಲ್ಯಾಣ ಅರ್ಹತೆಯನ್ನು ಎಂದಿಗೂ ಆಧರಿಸಿರುವುದಿಲ್ಲ.',
  },
  'landing.trust.c3.title': { en: 'Healthcare Privacy by Design', kn: 'ವಿನ್ಯಾಸದಿಂದಲೇ ಆರೋಗ್ಯ ಗೌಪ್ಯತೆ' },
  'landing.trust.c3.body': {
    en: 'Healthcare roles can never query individual citizen histories. All aggregates suppress cohorts below 5 distinct citizens.',
    kn: 'ಆರೋಗ್ಯ ಪಾತ್ರಗಳು ವೈಯಕ್ತಿಕ ನಾಗರಿಕರ ಇತಿಹಾಸವನ್ನು ಎಂದಿಗೂ ಪ್ರಶ್ನಿಸಲಾರವು. 5 ಕ್ಕಿಂತ ಕಡಿಮೆ ನಾಗರಿಕರ ಗುಂಪುಗಳನ್ನು ಎಲ್ಲಾ ಅಂಕಿಅಂಶಗಳಿಂದ ಮರೆಮಾಡಲಾಗುತ್ತದೆ.',
  },
  'landing.trust.c4.title': { en: 'Human Review & Right to Dispute', kn: 'ಮಾನವ ಪರಿಶೀಲನೆ ಮತ್ತು ತಕರಾರು ಹಕ್ಕು' },
  'landing.trust.c4.body': {
    en: 'AI flags never trigger automatic punishment. Every alert defaults to pending_review and citizens can dispute any transaction.',
    kn: 'AI ಗುರುತುಗಳು ಎಂದಿಗೂ ಸ್ವಯಂಚಾಲಿತ ಶಿಕ್ಷೆಗೆ ಕಾರಣವಾಗುವುದಿಲ್ಲ. ಪ್ರತಿಯೊಂದು ಎಚ್ಚರಿಕೆಯೂ ಪರಿಶೀಲನೆಗೆ ಬಾಕಿ ಸ್ಥಿತಿಗೆ ಹೋಗುತ್ತದೆ ಮತ್ತು ನಾಗರಿಕರು ಯಾವುದೇ ವಹಿವಾಟನ್ನು ಪ್ರಶ್ನಿಸಬಹುದು.',
  },
  'landing.trust.c5.title': { en: 'Append-Only Redacted Audit Trail', kn: 'ಸೇರಿಸಬಹುದಾದ-ಮಾತ್ರ ಸುರಕ್ಷಿತ ಆಡಿಟ್ ದಾಖಲೆ' },
  'landing.trust.c5.body': {
    en: 'Every policy edit, alert review, and login event is logged immutably while automatically redacting secrets and 12-digit ID patterns.',
    kn: 'ರಹಸ್ಯ ಮಾಹಿತಿ ಮತ್ತು 12-ಅಂಕಿಯ ID ಮಾದರಿಗಳನ್ನು ಸ್ವಯಂಚಾಲಿತವಾಗಿ ಮರೆಮಾಡುತ್ತಾ ಪ್ರತಿಯೊಂದು ನೀತಿ ಬದಲಾವಣೆ, ಎಚ್ಚರಿಕೆ ಪರಿಶೀಲನೆ ಮತ್ತು ಲಾಗಿನ್ ಘಟನೆಯನ್ನು ಬದಲಾಯಿಸಲಾಗದಂತೆ ದಾಖಲಿಸಲಾಗುತ್ತದೆ.',
  },
  'landing.trust.c6.title': { en: 'Strictly Voluntary Support', kn: 'ಸಂಪೂರ್ಣ ಸ್ವಯಂಪ್ರೇರಿತ ಬೆಂಬಲ' },
  'landing.trust.c6.body': {
    en: 'Wellness tips are opt-in, dismissible, and never presented as medical diagnoses. Anonymous referrals store zero citizen IDs.',
    kn: 'ಕ್ಷೇಮ ಸಲಹೆಗಳು ಐಚ್ಛಿಕವಾಗಿರುತ್ತವೆ, ರದ್ದುಗೊಳಿಸಬಹುದಾಗಿದೆ ಮತ್ತು ಎಂದಿಗೂ ವೈದ್ಯಕೀಯ ರೋಗನಿರ್ಣಯಗಳಲ್ಲ. ಅನಾಮಧೇಯ ಶಿಫಾರಸುಗಳು ಯಾವುದೇ ನಾಗರಿಕ IDಯನ್ನು ಸಂಗ್ರಹಿಸುವುದಿಲ್ಲ.',
  },

  'landing.faq.eyebrow': { en: 'Frequently Asked Questions', kn: 'ಸಾಮಾನ್ಯ ಪ್ರಶ್ನೆಗಳು' },
  'landing.faq.heading': { en: 'How CiviTrack works safely', kn: 'CiviTrack ಸುರಕ್ಷಿತವಾಗಿ ಹೇಗೆ ಕಾರ್ಯನಿರ್ವಹಿಸುತ್ತದೆ' },
  'landing.faq.q1': {
    en: 'Does CiviTrack connect to real Aadhaar or government databases?',
    kn: 'CiviTrack ನಿಜವಾದ ಆಧಾರ್ ಅಥವಾ ಸರ್ಕಾರಿ ಡೇಟಾಬೇಸ್‌ಗಳಿಗೆ ಸಂಪರ್ಕ ಹೊಂದಿದೆಯೇ?',
  },
  'landing.faq.a1': {
    en: 'No. CiviTrack is a completely fictional, simulated demo platform. All identities, masked references, shops, maps, statistics, and forecasts are synthetic demo data.',
    kn: 'ಇಲ್ಲ. CiviTrack ಸಂಪೂರ್ಣವಾಗಿ ಕಾಲ್ಪನಿಕ, ಸಿಮ್ಯುಲೇಟೆಡ್ ಡೆಮೊ ವೇದಿಕೆಯಾಗಿದೆ. ಎಲ್ಲಾ ಗುರುತುಗಳು, ಮರೆಮಾಡಿದ ಉಲ್ಲೇಖಗಳು, ಅಂಗಡಿಗಳು, ನಕ್ಷೆಗಳು, ಅಂಕಿಅಂಶಗಳು ಮತ್ತು ಮುನ್ಸೂಚನೆಗಳು ಕೃತಕ ಡೆಮೊ ಡೇಟಾವಾಗಿವೆ.',
  },
  'landing.faq.q2': {
    en: 'Can an automated flag block or punish a citizen?',
    kn: 'ಸ್ವಯಂಚಾಲಿತ ಗುರುತು ನಾಗರಿಕರನ್ನು ತಡೆಯಬಹುದೇ ಅಥವಾ ಶಿಕ್ಷಿಸಬಹುದೇ?',
  },
  'landing.faq.a2': {
    en: 'Never. All rule-based anomaly and proxy flags are strictly advisory. Purchases still complete and queue a pending review alert for human review, and citizens can dispute any transaction.',
    kn: 'ಎಂದಿಗೂ ಇಲ್ಲ. ಎಲ್ಲಾ ನಿಯಮ-ಆಧಾರಿತ ಅಸಹಜತೆ ಮತ್ತು ಪ್ರಾಕ್ಸಿ ಗುರುತುಗಳು ಕೇವಲ ಸಲಹಾತ್ಮಕವಾಗಿರುತ್ತವೆ. ಖರೀದಿಗಳು ಪೂರ್ಣಗೊಳ್ಳುತ್ತವೆ ಮತ್ತು ಮಾನವ ಪರಿಶೀಲನೆಗಾಗಿ ಪರಿಶೀಲನೆ ಬಾಕಿ ಎಚ್ಚರಿಕೆ ದಾಖಲಾಗುತ್ತದೆ ಹಾಗೂ ನಾಗರಿಕರು ಯಾವುದೇ ವಹಿವಾಟನ್ನು ಪ್ರಶ್ನಿಸಬಹುದು.',
  },
  'landing.faq.q3': {
    en: 'Are the daily, weekly, and monthly limits medical or legal recommendations?',
    kn: 'ದೈನಂದಿನ, ಸಾಪ್ತಾಹಿಕ ಮತ್ತು ಮಾಸಿಕ ಮಿತಿಗಳು ವೈದ್ಯಕೀಯ ಅಥವಾ ಕಾನೂನು ಶಿಫಾರಸುಗಳೇ?',
  },
  'landing.faq.a3': {
    en: 'No. They are illustrative, configurable demo policy settings managed by the Govt / Excise Admin portal. Citizens may voluntarily choose lower personal limits, never higher.',
    kn: 'ಇಲ್ಲ. ಅವು ಸರ್ಕಾರಿ / ಅಬಕಾರಿ ಆಡಳಿತ ಪೋರ್ಟಲ್‌ನಿಂದ ನಿರ್ವಹಿಸಲ್ಪಡುವ ಮಾದರಿ ಡೆಮೊ ನೀತಿ ಸೆಟ್ಟಿಂಗ್‌ಗಳಾಗಿವೆ. ನಾಗರಿಕರು ಸ್ವಯಂಪ್ರೇರಿತವಾಗಿ ಕಡಿಮೆ ವೈಯಕ್ತಿಕ ಮಿತಿಗಳನ್ನು ಆಯ್ಕೆ ಮಾಡಬಹುದು, ಹೆಚ್ಚಿನ ಮಿತಿಗಳನ್ನು ಎಂದಿಗೂ ಅಲ್ಲ.',
  },
  'landing.faq.q4': {
    en: 'Can healthcare workers see who bought alcohol?',
    kn: 'ಮದ್ಯ ಖರೀದಿಸಿದವರು ಯಾರು ಎಂದು ಆರೋಗ್ಯ ಕಾರ್ಯಕರ್ತರು ನೋಡಬಹುದೇ?',
  },
  'landing.faq.a4': {
    en: 'No. At the backend API and database levels, healthcare accounts only receive anonymised group aggregates and anonymous referral counts with small-cohort suppression.',
    kn: 'ಇಲ್ಲ. ಬ್ಯಾಕೆಂಡ್ API ಮತ್ತು ಡೇಟಾಬೇಸ್ ಮಟ್ಟದಲ್ಲಿ, ಆರೋಗ್ಯ ಖಾತೆಗಳು ಸಣ್ಣ-ಗುಂಪು ಮರೆಮಾಚುವಿಕೆಯೊಂದಿಗೆ ಅನಾಮಧೇಯ ಗುಂಪು ಅಂಕಿಅಂಶಗಳು ಮತ್ತು ಅನಾಮಧೇಯ ಶಿಫಾರಸು ಸಂಖ್ಯೆಗಳನ್ನು ಮಾತ್ರ ಪಡೆಯುತ್ತವೆ.',
  },

  'landing.footer.description': {
    en: 'Civic Regulation & Support Platform using fictional simulated Karnataka / Bengaluru data. Never stores real Aadhaar numbers or biometrics, and makes no claim of government or UIDAI integration.',
    kn: 'ಕಾಲ್ಪನಿಕ ಸಿಮ್ಯುಲೇಟೆಡ್ ಕರ್ನಾಟಕ / ಬೆಂಗಳೂರು ಡೇಟಾವನ್ನು ಬಳಸುವ ನಾಗರಿಕ ನಿಯಂತ್ರಣ ಮತ್ತು ಬೆಂಬಲ ವೇದಿಕೆ. ನಿಜವಾದ ಆಧಾರ್ ಸಂಖ್ಯೆಗಳು ಅಥವಾ ಬಯೋಮೆಟ್ರಿಕ್ಸ್ ಅನ್ನು ಎಂದಿಗೂ ಸಂಗ್ರಹಿಸುವುದಿಲ್ಲ ಮತ್ತು ಸರ್ಕಾರಿ ಅಥವಾ UIDAI ಸಂಪರ್ಕದ ಯಾವುದೇ ಹಕ್ಕು ಮಂಡಿಸುವುದಿಲ್ಲ.',
  },
  'landing.footer.portals': { en: 'Portals', kn: 'ಪೋರ್ಟಲ್‌ಗಳು' },
  'landing.footer.aiMl': { en: 'Rules & Analytics', kn: 'ನಿಯಮಗಳು ಮತ್ತು ವಿಶ್ಲೇಷಣೆ' },
  'landing.footer.privacy': { en: 'Privacy', kn: 'ಗೌಪ್ಯತೆ' },
  'landing.footer.launchDemo': { en: 'Launch Demo →', kn: 'ಡೆಮೊ ಪ್ರಾರಂಭಿಸಿ →' },
};

// Shared enum & dynamic label translators
const STATUS_KN: Record<string, string> = {
  completed: 'ಪೂರ್ಣಗೊಂಡಿದೆ',
  active: 'ಸಕ್ರಿಯ',
  inactive: 'ನಿಷ್ಕ್ರಿಯ',
  cleared: 'ತೆರವುಗೊಳಿಸಲಾಗಿದೆ',
  resolved: 'ಪರಿಹರಿಸಲಾಗಿದೆ',
  flagged: 'ಗುರುತಿಸಲಾಗಿದೆ',
  pending_review: 'ಪರಿಶೀಲನೆಗೆ ಬಾಕಿ',
  'pending review': 'ಪರಿಶೀಲನೆಗೆ ಬಾಕಿ',
  under_review: 'ಪರಿಶೀಲನೆಯಲ್ಲಿದೆ',
  open: 'ತೆರೆದಿದೆ',
  medium: 'ಮಧ್ಯಮ',
  low: 'ಕಡಿಮೆ',
  high: 'ಹೆಚ್ಚು',
  escalated: 'ಮುನ್ನಡೆಸಲಾಗಿದೆ',
  disputed: 'ತಕರಾರಿನಲ್ಲಿದೆ',
  refunded_dispute: 'ಮರುಪಾವತಿಸಿದ ತಕರಾರು',
  rejected: 'ತಿರಸ್ಕರಿಸಲಾಗಿದೆ',
  revoked: 'ರದ್ದುಗೊಳಿಸಲಾಗಿದೆ',
  suspended: 'ಅಮಾನತುಗೊಳಿಸಲಾಗಿದೆ',
  approved: 'ಅನುಮೋದಿಸಲಾಗಿದೆ',
  'more proof requested': 'ಹೆಚ್ಚಿನ ಪುರಾವೆ ಕೇಳಲಾಗಿದೆ',
  requested: 'ವಿನಂತಿಸಲಾಗಿದೆ',
  acknowledged: 'ಸ್ವೀಕರಿಸಲಾಗಿದೆ',
  in_progress: 'ಪ್ರಗತಿಯಲ್ಲಿದೆ',
  support_offered: 'ಸಹಾಯ ನೀಡಲಾಗಿದೆ',
  needs_more_help: 'ಹೆಚ್ಚಿನ ಸಹಾಯ ಅಗತ್ಯ',
  confirmed_received: 'ಸ್ವೀಕೃತಿ ದೃಢಪಟ್ಟಿದೆ',
  confirmed: 'ದೃಢಪಟ್ಟಿದೆ',
  closed: 'ಮುಚ್ಚಲಾಗಿದೆ',
  withdrawn: 'ಹಿಂಪಡೆಯಲಾಗಿದೆ',
  verified: 'ಪರಿಶೀಲಿಸಲಾಗಿದೆ',
  unverified: 'ಪರಿಶೀಲಿಸಿಲ್ಲ',
  healthy: 'ಉತ್ತಮ',
  watchlist: 'ಗಮನ ಪಟ್ಟಿ',
  pending_sync: 'ಸಿಂಕ್ ಬಾಕಿ',
  synced: 'ಸಿಂಕ್ ಆಗಿದೆ',
  failed: 'ವಿಫಲವಾಗಿದೆ',
  passed: 'ಉತ್ತೀರ್ಣ',
  pass: 'ಉತ್ತೀರ್ಣ',
  fail: 'ವಿಫಲ',
  eligible: 'ಅರ್ಹರು',
  not_eligible: 'ಅರ್ಹರಲ್ಲ',
  blocked: 'ನಿರ್ಬಂಧಿಸಲಾಗಿದೆ',
  expired: 'ಅವಧಿ ಮೀರಿದೆ',
  upcoming: 'ಮುಂಬರುವ',
  manual_review: 'ಮಾನವ ಪರಿಶೀಲನೆ',
  alt_id: 'ಪರ್ಯಾಯ ID',
  anonymous: 'ಅನಾಮಧೇಯ',
  confidential: 'ಗೌಪ್ಯ',
  demo_verified: 'ಡೆಮೊ ಪರಿಶೀಲಿತ',
};

const ROLE_KN: Record<string, string> = {
  government_admin: 'ಸರ್ಕಾರಿ / ಅಬಕಾರಿ ಆಡಳಿತ',
  shopkeeper: 'ಅಂಗಡಿಯವರು',
  healthcare: 'ಸಾರ್ವಜನಿಕ ಆರೋಗ್ಯ',
  citizen: 'ನಾಗರಿಕ',
  system: 'ಸಿಸ್ಟಮ್',
  anonymous: 'ಅನಾಮಧೇಯ',
  requester: 'ವಿನಂತಿದಾರರು',
  healthcare_team: 'ಆರೋಗ್ಯ ತಂಡ',
};

const EVENT_TYPE_KN: Record<string, string> = {
  'Family Function': 'ಕುಟುಂಬ ಸಮಾರಂಭ',
  Housewarming: 'ಗೃಹಪ್ರವೇಶ',
  'Wedding Reception': 'ವಿವಾಹ ಆರತಕ್ಷತೆ',
  'Birthday Gathering': 'ಹುಟ್ಟುಹಬ್ಬದ ಕೂಟ',
  Anniversary: 'ವಾರ್ಷಿಕೋತ್ಸವ',
  'Festival Gathering': 'ಹಬ್ಬದ ಕೂಟ',
  'Private Dinner / Gathering': 'ಖಾಸಗಿ ಭೋಜನ / ಕೂಟ',
  'Corporate Social': 'ಕಾರ್ಪೊರೇಟ್ ಸಮಾರಂಭ',
  'Other Private Event': 'ಇತರ ಖಾಸಗಿ ಕಾರ್ಯಕ್ರಮ',
};

const DISPUTE_REASON_KN: Record<string, string> = {
  'Not my purchase': 'ನನ್ನ ಖರೀದಿ ಅಲ್ಲ',
  "Bill amount, time, or shop details don't match":
    'ಬಿಲ್ ಮೊತ್ತ, ಸಮಯ ಅಥವಾ ಮಳಿಗೆಯ ವಿವರಗಳು ಹೊಂದಿಕೆಯಾಗುತ್ತಿಲ್ಲ',
  'Wrong quantity / ml': 'ತಪ್ಪಾದ ಪ್ರಮಾಣ / ml',
  'Wrong amount charged': 'ತಪ್ಪಾದ ಮೊತ್ತ ವಿಧಿಸಲಾಗಿದೆ',
  'Duplicate entry': 'ದುಪ್ಪಟ್ಟು ದಾಖಲೆ',
  'Wrong shop / location': 'ತಪ್ಪಾದ ಅಂಗಡಿ / ಸ್ಥಳ',
  'Flagged unfairly / false alert': 'ಅನ್ಯಾಯವಾಗಿ ಗುರುತಿಸಲಾಗಿದೆ / ತಪ್ಪು ಎಚ್ಚರಿಕೆ',
  'Other': 'ಇತರೆ',
};

const DISTRICT_KN: Record<string, string> = {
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
};

const ZONE_KN: Record<string, string> = {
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
  Statewide: 'ರಾಜ್ಯಾದ್ಯಂತ',
  'All Zones': 'ಎಲ್ಲಾ ವಲಯಗಳು',
};

const SUPPORT_CATEGORY_KN: Record<string, string> = {
  helpline: 'ಸಹಾಯವಾಣಿ',
  counselling: 'ಸಮಾಲೋಚನೆ',
  peer_support: 'ಸಹಚರ ಬೆಂಬಲ',
  self_help: 'ಸ್ವಯಂ ಸಹಾಯ',
  de_addiction: 'ವ್ಯಸನ ಮುಕ್ತಿ ಬೆಂಬಲ',
};

const SERVICE_MODE_KN: Record<string, string> = {
  phone: 'ಫೋನ್',
  in_person: 'ನೇರ ಭೇಟಿ',
  online: 'ಆನ್‌ಲೈನ್',
  hybrid: 'ಮಿಶ್ರ (ಹೈಬ್ರಿಡ್)',
  self_guided: 'ಸ್ವಯಂ ಮಾರ್ಗದರ್ಶಿತ',
};

const COST_TYPE_KN: Record<string, string> = {
  free: 'ಉಚಿತ',
  low_cost: 'ಕಡಿಮೆ ವೆಚ್ಚ',
  free_and_paid: 'ಉಚಿತ ಮತ್ತು ಪಾವತಿ ಆಯ್ಕೆಗಳು',
};

const SUPPORT_TOPIC_KN: Record<string, string> = {
  general_wellness_info: 'ಸಾಮಾನ್ಯ ಕ್ಷೇಮ ಮಾಹಿತಿ',
  moderation_tips: 'ಮಿತಬಳಕೆ ಮತ್ತು ನಿಯಂತ್ರಣ ಸಲಹೆಗಳು',
  counselling_inquiry: 'ಐಚ್ಛಿಕ ಸಮಾಲೋಚನೆ ವಿಚಾರಣೆ',
  peer_group_info: 'ಸಹಚರ ಬೆಂಬಲ ಗುಂಪಿನ ವಿವರಗಳು',
  urgent_helpline_guidance: 'ತುರ್ತು ಸಹಾಯವಾಣಿ ಮಾರ್ಗದರ್ಶನ',
  self_limit_coaching: 'ಸ್ವಯಂಪ್ರೇರಿತ ಮಿತಿ ಮಾರ್ಗದರ್ಶನ',
  other_support: 'ಇತರ ಸ್ವಯಂಪ್ರೇರಿತ ಬೆಂಬಲ',
};

const FOLLOW_UP_TOPIC_KN: Record<string, string> = {
  status_check: 'ಸ್ಥಿತಿ ನವೀಕರಣ ಕೇಳಿ',
  schedule_change: 'ಆದ್ಯತೆಯ ಸಮಯ ಬದಲಾಯಿಸಿ',
  need_different_service: 'ಪರ್ಯಾಯ ಸೇವೆ ಕೇಳಿ',
  additional_guidance: 'ಹೆಚ್ಚುವರಿ ಮಾರ್ಗದರ್ಶನ ಕೇಳಿ',
  other: 'ಇತರ ಅನಾಮಧೇಯ ನವೀಕರಣ',
};

const TIME_WINDOW_KN: Record<string, string> = {
  anytime: 'ಯಾವುದೇ ಸಮಯ',
  morning: 'ಬೆಳಿಗ್ಗೆ',
  afternoon: 'ಮಧ್ಯಾಹ್ನ',
  evening: 'ಸಂಜೆ',
};

const ALT_ID_KN: Record<string, string> = {
  'Driving Licence': 'ಚಾಲನಾ ಪರವಾನಗಿ (DL)',
  Passport: 'ಪಾಸ್‌ಪೋರ್ಟ್',
  'Voter ID (EPIC)': 'ಮತದಾರರ ಗುರುತಿನ ಚೀಟಿ (EPIC)',
  'State Govt Photo ID': 'ರಾಜ್ಯ ಸರ್ಕಾರಿ ಫೋಟೋ ID',
};

const PACK_WORD_KN: Array<[RegExp, string]> = [
  [/\bMild Beer\b/gi, 'ಮೈಲ್ಡ್ ಬಿಯರ್'],
  [/\bStrong Beer\b/gi, 'ಸ್ಟ್ರಾಂಗ್ ಬಿಯರ್'],
  [/\bSpirits\b/gi, 'ಸ್ಪಿರಿಟ್ಸ್'],
  [/\bWine\b/gi, 'ವೈನ್'],
  [/\bQuarter\b/gi, 'ಕ್ವಾರ್ಟರ್'],
  [/\bHalf\b/gi, 'ಹಾಫ್'],
  [/\bFull\b/gi, 'ಫುಲ್'],
  [/\bNip\b/gi, 'ನಿಪ್'],
  [/\bCan\b/gi, 'ಕ್ಯಾನ್'],
  [/\bBottle\b/gi, 'ಬಾಟಲಿ'],
  [/\bDrink\b/gi, 'ಪಾನೀಯ'],
  [/\bCustom\b/gi, 'ಕಸ್ಟಮ್'],
];

export function translateStatus(value: string | null | undefined, lang: LanguageCode): string {
  const raw = String(value || '').trim();
  if (!raw) return '—';
  if (lang !== 'kn') return raw.replace(/_/g, ' ');
  const key = raw.toLowerCase();
  return STATUS_KN[key] || STATUS_KN[key.replace(/\s+/g, '_')] || STATUS_KN[key.replace(/_/g, ' ')] || raw.replace(/_/g, ' ');
}

export function translateRole(role: string | null | undefined, lang: LanguageCode): string {
  const raw = String(role || 'system').trim();
  const enFallback: Record<string, string> = {
    government_admin: 'Govt / Excise Admin',
    shopkeeper: 'Shopkeeper',
    healthcare: 'Public Health',
    citizen: 'Citizen',
    system: 'System',
    anonymous: 'Anonymous',
    requester: 'Requester',
    healthcare_team: 'Healthcare Team',
  };
  if (lang !== 'kn') return enFallback[raw] || raw.replace(/_/g, ' ');
  return ROLE_KN[raw] || raw.replace(/_/g, ' ');
}

export function translateEventType(value: string | null | undefined, lang: LanguageCode): string {
  const raw = String(value || '').trim();
  if (lang !== 'kn') return raw;
  return EVENT_TYPE_KN[raw] || raw;
}

export function translateDisputeReason(value: string | null | undefined, lang: LanguageCode): string {
  const raw = String(value || '').trim();
  if (lang !== 'kn') return raw;
  return DISPUTE_REASON_KN[raw] || raw;
}

export function translateDistrict(value: string | null | undefined, lang: LanguageCode): string {
  const raw = String(value || '').trim();
  if (!raw) return lang === 'kn' ? 'ತಿಳಿಸಲು ಇಷ್ಟವಿಲ್ಲ' : 'Prefer not to say';
  if (lang !== 'kn') return raw;
  return DISTRICT_KN[raw] || raw;
}

export function translateZone(value: string | null | undefined, lang: LanguageCode): string {
  const raw = String(value || '').trim();
  if (!raw) return '—';
  if (lang !== 'kn') return raw;
  // Support combined strings like "Indiranagar, Bengaluru"
  if (raw.includes(', Bengaluru')) {
    const z = raw.replace(', Bengaluru', '').trim();
    return `${ZONE_KN[z] || z}, ಬೆಂಗಳೂರು`;
  }
  return ZONE_KN[raw] || raw;
}

export function translateSupportCategory(value: string | null | undefined, lang: LanguageCode): string {
  const raw = String(value || '').trim();
  if (lang !== 'kn') return raw.replace(/_/g, ' ');
  return SUPPORT_CATEGORY_KN[raw] || raw.replace(/_/g, ' ');
}

export function translateServiceMode(value: string | null | undefined, lang: LanguageCode): string {
  const raw = String(value || '').trim();
  if (lang !== 'kn') return raw.replace(/_/g, ' ');
  return SERVICE_MODE_KN[raw] || raw.replace(/_/g, ' ');
}

export function translateCostType(value: string | null | undefined, lang: LanguageCode): string {
  const raw = String(value || '').trim();
  if (lang !== 'kn') return raw.replace(/_/g, ' ');
  return COST_TYPE_KN[raw] || raw.replace(/_/g, ' ');
}

export function translateSupportTopic(value: string | null | undefined, lang: LanguageCode): string {
  const raw = String(value || '').trim();
  if (lang !== 'kn') return raw.replace(/_/g, ' ');
  return SUPPORT_TOPIC_KN[raw] || raw.replace(/_/g, ' ');
}

export function translateFollowUpTopic(value: string | null | undefined, lang: LanguageCode): string {
  const raw = String(value || '').trim();
  if (lang !== 'kn') return raw.replace(/_/g, ' ');
  return FOLLOW_UP_TOPIC_KN[raw] || raw.replace(/_/g, ' ');
}

export function translateTimeWindow(value: string | null | undefined, lang: LanguageCode): string {
  const raw = String(value || '').trim().toLowerCase();
  if (lang !== 'kn') return String(value || '').trim();
  return TIME_WINDOW_KN[raw] || String(value || '').trim();
}

export function translateAgeBand(value: string | null | undefined, lang: LanguageCode): string {
  const raw = String(value || '').trim();
  if (!raw) return lang === 'kn' ? 'ಬಿಡಿ / ನೀಡಿಲ್ಲ' : 'Skip / Not provided';
  if (raw === 'prefer_not_to_say') return lang === 'kn' ? 'ತಿಳಿಸಲು ಇಷ್ಟವಿಲ್ಲ' : 'Prefer not to say';
  return raw;
}

export function translateAltId(value: string | null | undefined, lang: LanguageCode): string {
  const raw = String(value || '').trim();
  if (lang !== 'kn') return raw;
  return ALT_ID_KN[raw] || raw;
}

export function translateOffsetTag(offset: number, lang: LanguageCode): string {
  if (lang === 'kn') {
    if (offset === 0) return 'ದಿನ 0';
    return offset > 0 ? `ದಿನ +${offset}` : `ದಿನ ${offset}`;
  }
  if (offset === 0) return 'Day 0';
  return offset > 0 ? `Day +${offset}` : `Day ${offset}`;
}

export function translateVerificationLabel(label: string | null | undefined, lang: LanguageCode): string {
  const raw = String(label || '').trim();
  if (lang !== 'kn') return raw;
  if (/demo verified/i.test(raw)) return 'ಡೆಮೊ ಪರಿಶೀಲಿತ';
  if (/unverified/i.test(raw)) return 'ಪರಿಶೀಲಿಸಿಲ್ಲ (ಡೆಮೊ)';
  return raw;
}

export function translatePackText(text: string | null | undefined, lang: LanguageCode): string {
  const raw = String(text || '');
  if (lang !== 'kn' || !raw) return raw;
  let out = raw;
  for (const [regex, kn] of PACK_WORD_KN) {
    out = out.replace(regex, kn);
  }
  out = out.replace(/\bml spirits eq\./gi, 'ml ಸ್ಪಿರಿಟ್ಸ್ ಸಮಾನ');
  out = out.replace(/\beq\./gi, 'ಸಮಾನ');
  return out;
}

export function translateShopName(name: string | null | undefined, lang: LanguageCode): string {
  return localizeShopName(name, lang);
}

export function translateSupportText(text: string | null | undefined, lang: LanguageCode): string {
  return localizeSupportResource(text, lang);
}

export function translateBackendMessage(text: string | null | undefined, lang: LanguageCode): string {
  return localizeRecordText(text, lang);
}

interface LanguageContextValue {
  lang: LanguageCode;
  setLang: (next: LanguageCode) => void;
  toggleLang: () => void;
  t: (key: string, fallback?: string) => string;
  tr: (en: string, kn: string) => string;
}

const LanguageContext = createContext<LanguageContextValue | null>(null);

export function LanguageProvider({ children }: { children: React.ReactNode }) {
  const [lang, setLangState] = useState<LanguageCode>(() => {
    try {
      const saved = localStorage.getItem(LANG_KEY);
      return saved === 'kn' ? 'kn' : 'en';
    } catch {
      return 'en';
    }
  });

  const setLang = useCallback((next: LanguageCode) => {
    const clean: LanguageCode = next === 'kn' ? 'kn' : 'en';
    setLangState(clean);
    try {
      localStorage.setItem(LANG_KEY, clean);
    } catch {
      // Ignore restricted storage errors
    }
  }, []);

  const toggleLang = useCallback(() => {
    setLang(lang === 'en' ? 'kn' : 'en');
  }, [lang, setLang]);

  const t = useCallback(
    (key: string, fallback?: string) => {
      const entry = TRANSLATIONS[key];
      if (entry) return entry[lang] || entry.en;
      return fallback ?? key;
    },
    [lang]
  );

  const tr = useCallback(
    (en: string, kn: string) => (lang === 'kn' ? kn : en),
    [lang]
  );

  const value = useMemo(
    () => ({ lang, setLang, toggleLang, t, tr }),
    [lang, setLang, toggleLang, t, tr]
  );

  return React.createElement(LanguageContext.Provider, { value }, children);
}

export function useLanguage(): LanguageContextValue {
  const ctx = useContext(LanguageContext);
  if (!ctx) {
    return {
      lang: 'en',
      setLang: () => {},
      toggleLang: () => {},
      t: (key: string, fallback?: string) => TRANSLATIONS[key]?.en ?? fallback ?? key,
      tr: (en: string) => en,
    };
  }
  return ctx;
}
