import React, { createContext, useCallback, useContext, useMemo, useState } from 'react';

export type LanguageCode = 'en' | 'kn';

const LANG_KEY = 'civitrack_lang';

const TRANSLATIONS: Record<string, { en: string; kn: string }> = {
  // Global chrome & portals
  'app.demoBanner': {
    en: 'Simulated hackathon demo data only · No real Aadhaar or government integration · Limits are illustrative demo policy settings',
    kn: 'ಸಿಮ್ಯುಲೇಟೆಡ್ ಹ್ಯಾಕಥಾನ್ ಡೆಮೊ ಡೇಟಾ ಮಾತ್ರ · ಯಾವುದೇ ನಿಜವಾದ ಆಧಾರ್ ಅಥವಾ ಸರ್ಕಾರಿ ಸಂಪರ್ಕವಿಲ್ಲ · ಮಿತಿಗಳು ಮಾದರಿ ನೀತಿಗಳಾಗಿವೆ',
  },
  'app.shopkeeperBanner': {
    en: 'Simulated hackathon demo data only · Mock Aadhaar App Offline QR (OVSE) & Secure QR verification · Zero biometric or ID data stored',
    kn: 'ಸಿಮ್ಯುಲೇಟೆಡ್ ಡೆಮೊ ಡೇಟಾ ಮಾತ್ರ · ನಕಲಿ ಆಧಾರ್ ಆಪ್ ಆಫ್‌ಲೈನ್ QR ಮತ್ತು ಸೆಕ್ಯೂರ್ QR ಪರಿಶೀಲನೆ · ಯಾವುದೇ ಬಯೋಮೆಟ್ರಿಕ್ ಅಥವಾ ID ಸಂಗ್ರಹವಿಲ್ಲ',
  },
  'app.exciseBanner': {
    en: 'Independent State Excise / Govt Admin Review Portal (Demo) · Shopkeepers cannot view proofs or approve customer limits.',
    kn: 'ಸ್ವತಂತ್ರ ರಾಜ್ಯ ಅಬಕಾರಿ / ಸರ್ಕಾರಿ ಆಡಳಿತ ಪರಿಶೀಲನಾ ಪೋರ್ಟಲ್ (ಡೆಮೊ) · ಅಂಗಡಿಯವರು ಪುರಾವೆಗಳನ್ನು ನೋಡಲು ಅಥವಾ ಮಿತಿ ಅನುಮೋದಿಸಲು ಸಾಧ್ಯವಿಲ್ಲ.',
  },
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
  'sk.backOnlineSynced': {
    en: 'Back Online — Synced',
    kn: 'ಆನ್‌ಲೈನ್‌ಗೆ ಮರಳಿದೆ — ಸಿಂಕ್ ಆಗಿದೆ',
  },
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
};

interface LanguageContextValue {
  lang: LanguageCode;
  setLang: (next: LanguageCode) => void;
  toggleLang: () => void;
  t: (key: string, fallback?: string) => string;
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

  const value = useMemo(
    () => ({ lang, setLang, toggleLang, t }),
    [lang, setLang, toggleLang, t]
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
    };
  }
  return ctx;
}
