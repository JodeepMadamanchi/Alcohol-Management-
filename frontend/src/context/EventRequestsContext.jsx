import React, { createContext, useCallback, useContext, useMemo, useState } from 'react';
import { formatMl } from '../utils/volumeDisplay';

export const UNIFIED_CITIZEN_TOKEN = 'CTK-89F2-BLR';

/** Returns current real-world calendar date in IST as 'YYYY-MM-DD'. */
export function getCurrentIstIsoDate() {
  return new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
}

/** Pure calendar math on 'YYYY-MM-DD' strings (timezone-safe). */
export function addDaysToIso(isoDate, days) {
  const parts = String(isoDate || getCurrentIstIsoDate()).split('-').map(Number);
  if (parts.length !== 3 || parts.some((n) => !Number.isFinite(n))) return getCurrentIstIsoDate();
  const dt = new Date(Date.UTC(parts[0], parts[1] - 1, parts[2] + Number(days || 0)));
  const y = dt.getUTCFullYear();
  const m = String(dt.getUTCMonth() + 1).padStart(2, '0');
  const d = String(dt.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function diffDaysIso(targetIso, baseIso) {
  const p1 = String(targetIso || '').split('-').map(Number);
  const p2 = String(baseIso || '').split('-').map(Number);
  if (p1.length !== 3 || p2.length !== 3) return 0;
  const t1 = Date.UTC(p1[0], p1[1] - 1, p1[2]);
  const t2 = Date.UTC(p2[0], p2[1] - 1, p2[2]);
  return Math.round((t1 - t2) / 86400000);
}

/** Returns ISO timestamp combining given 'YYYY-MM-DD' with fixed IST HH:MM clock time. */
export function buildIstTimestamp(isoDate, istHour, istMinute = 0) {
  const hh = String(istHour).padStart(2, '0');
  const mm = String(istMinute).padStart(2, '0');
  return new Date(`${isoDate}T${hh}:${mm}:00+05:30`).toISOString();
}

/** Checks if current real-world IST clock falls inside Karnataka CL-2 10:00 AM – 10:30 PM hours. */
export function getCurrentIstCounterStamp(activeDemoDate) {
  const now = new Date();
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Kolkata',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).formatToParts(now);
  const hour = Number(parts.find((p) => p.type === 'hour')?.value ?? 14);
  const minute = Number(parts.find((p) => p.type === 'minute')?.value ?? 0);
  const totalMins = hour * 60 + minute;
  const isLegalHours = totalMins >= 600 && totalMins <= 1350; // 10:00 AM – 10:30 PM IST
  const iso = new Date(
    `${activeDemoDate || getCurrentIstIsoDate()}T${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}:00+05:30`
  ).toISOString();
  return {
    iso,
    isSimulatedCounterTime: !isLegalHours,
    counterTimeLabel: isLegalHours ? null : 'Simulated Counter Time',
  };
}

export function getTodayIsoDate() {
  return getCurrentIstIsoDate();
}

export function getNextIsoDate(isoDate) {
  return addDaysToIso(isoDate, 1);
}

export function formatDisplayDate(isoDate) {
  if (!isoDate) return '';
  const parts = String(isoDate).split('-').map(Number);
  if (parts.length !== 3 || parts.some((n) => !Number.isFinite(n))) return isoDate;
  const dt = new Date(Date.UTC(parts[0], parts[1] - 1, parts[2]));
  return dt.toLocaleDateString('en-IN', {
    timeZone: 'UTC',
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

export function formatShortDayMonth(isoDate) {
  if (!isoDate) return '';
  const parts = String(isoDate).split('-').map(Number);
  if (parts.length !== 3 || parts.some((n) => !Number.isFinite(n))) return isoDate;
  const dt = new Date(Date.UTC(parts[0], parts[1] - 1, parts[2]));
  return dt.toLocaleDateString('en-IN', {
    timeZone: 'UTC',
    day: 'numeric',
    month: 'short',
  });
}

export function getApprovedVaultStatus(approvedDate, activeDemoDateOrMode) {
  if (!approvedDate) return 'expired';
  // Support legacy 'event_day' / 'next_day' callers while preferring explicit YYYY-MM-DD activeDemoDate
  if (activeDemoDateOrMode === 'next_day') return 'expired';
  if (activeDemoDateOrMode === 'event_day') {
    const today = getCurrentIstIsoDate();
    if (approvedDate < today) return 'expired';
    if (approvedDate === today) return 'active';
    return 'upcoming';
  }
  const refDate = activeDemoDateOrMode || getCurrentIstIsoDate();
  if (approvedDate < refDate) return 'expired';
  if (approvedDate === refDate) return 'active';
  return 'upcoming';
}

export function getEventBannerStatusText(approvedDate, activeDemoDate) {
  if (!approvedDate) return 'expired';
  if (approvedDate === activeDemoDate) return 'is now live';
  if (approvedDate > activeDemoDate) return `scheduled for ${formatDisplayDate(approvedDate)}`;
  return `expired (${formatDisplayDate(approvedDate)} is before active demo date)`;
}

function makeInitialEventRequests(baseDemoDate) {
  const day0 = baseDemoDate;
  const dayMinus1 = addDaysToIso(baseDemoDate, -1);
  const dayPlus5 = addDaysToIso(baseDemoDate, 5);
  return [
    {
      refId: 'EVT-SIM-204',
      token: UNIFIED_CITIZEN_TOKEN,
      eventType: 'Family Function',
      dayOffset: 5,
      eventDate: dayPlus5,
      adultGuests: 28,
      venueArea: 'Indiranagar, Bengaluru',
      requestedUnits: 50.0,
      explanation:
        'Hosting a private 21+ family anniversary dinner at a booked banquet hall. Requesting a temporary one-day limit (1,500 ml / 2 Full bottles) for adult guests while keeping permanent daily, weekly, and monthly caps unchanged.',
      proofs: {
        invitation: {
          name: 'family-anniversary-invite-demo.pdf',
          type: 'application/pdf',
          sizeLabel: '420 KB',
          isDemo: true,
          previewUrl: null,
        },
        venue: {
          name: 'indiranagar-hall-booking-receipt-demo.pdf',
          type: 'application/pdf',
          sizeLabel: '610 KB',
          isDemo: true,
          previewUrl: null,
        },
        supporting: {
          name: 'catering-host-declaration-demo.pdf',
          type: 'application/pdf',
          sizeLabel: '285 KB',
          isDemo: true,
          previewUrl: null,
        },
      },
      status: 'Pending Review',
      approvedDailyCap: null,
      approvedDate: null,
      checklistVerified: false,
      reviewerNote: '',
      submittedAt: buildIstTimestamp(day0, 12, 15),
      reviewedAt: null,
    },
    {
      refId: 'EVT-SIM-201',
      token: UNIFIED_CITIZEN_TOKEN,
      eventType: 'Housewarming',
      dayOffset: 0,
      eventDate: day0,
      adultGuests: 22,
      venueArea: 'Indiranagar, Bengaluru',
      requestedUnits: 25.0,
      explanation:
        'Small family housewarming dinner for 22 adult guests at home. Requesting a temporary one-day allowance (750 ml / 1 Full bottle); permanent caps stay unchanged.',
      proofs: {
        invitation: {
          name: 'housewarming-invite-demo.pdf',
          type: 'application/pdf',
          sizeLabel: '380 KB',
          isDemo: true,
          previewUrl: null,
        },
        venue: {
          name: 'indiranagar-residence-proof-demo.pdf',
          type: 'application/pdf',
          sizeLabel: '540 KB',
          isDemo: true,
          previewUrl: null,
        },
        supporting: null,
      },
      status: 'Approved',
      approvedDailyCap: 25.0,
      approvedDate: day0,
      checklistVerified: true,
      reviewerNote: `Verified invitation date, residence proof, and guest count (21+). Approved ${formatMl(25.0)} (1 Full bottle) valid for ${formatDisplayDate(day0)} only.`,
      submittedAt: buildIstTimestamp(dayMinus1, 17, 45),
      reviewedAt: buildIstTimestamp(day0, 10, 0),
    },
  ];
}

function makeInitialEventNotifications(baseDemoDate) {
  return [
    {
      id: 'evt-note-seed-201',
      title: 'Approved: EVT-SIM-201',
      message: `Approved: EVT-SIM-201 boosted your daily cap to ${formatMl(25.0)} (1 Full bottle) for ${formatDisplayDate(baseDemoDate)} only.`,
      is_read: false,
      created_at: buildIstTimestamp(baseDemoDate, 10, 0),
      is_event_notification: true,
    },
  ];
}

const EventRequestsContext = createContext(null);

export function EventRequestsProvider({ children }) {
  const [baseDemoDate] = useState(() => getCurrentIstIsoDate());
  const [activeDemoDate, setActiveDemoDateState] = useState(() => getCurrentIstIsoDate());
  const [eventRequests, setEventRequests] = useState(() => makeInitialEventRequests(baseDemoDate));
  const [eventNotifications, setEventNotifications] = useState(() =>
    makeInitialEventNotifications(baseDemoDate)
  );
  // Synced with primary token's active-day usage (3.0 u = 90 ml nip)
  const [dailyUsedUnits, setDailyUsedUnits] = useState(3.0);

  const terminalDateMode = activeDemoDate > baseDemoDate ? 'next_day' : 'event_day';

  const setActiveDemoDate = useCallback(
    (iso) => {
      if (!iso || !/^\d{4}-\d{2}-\d{2}$/.test(iso)) return;
      setActiveDemoDateState(iso);
    },
    []
  );

  const setDemoDateOffset = useCallback(
    (offsetDays) => {
      setActiveDemoDateState(addDaysToIso(baseDemoDate, offsetDays));
    },
    [baseDemoDate]
  );

  const setTerminalDateMode = useCallback(
    (mode) => {
      setActiveDemoDateState(mode === 'next_day' ? addDaysToIso(baseDemoDate, 1) : baseDemoDate);
    },
    [baseDemoDate]
  );

  const resetDemoDate = useCallback(() => {
    setActiveDemoDateState(baseDemoDate);
  }, [baseDemoDate]);

  const syncDailyUsed = useCallback((used) => {
    const num = Number(used);
    if (Number.isFinite(num) && num >= 0) {
      setDailyUsedUnits(Math.round(num * 10) / 10);
    }
  }, []);

  const pushNotification = useCallback(
    (title, message) => {
      const stamp = getCurrentIstCounterStamp(activeDemoDate);
      setEventNotifications((prev) => [
        {
          id: `evt-note-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          title,
          message,
          is_read: false,
          created_at: stamp.iso,
          is_event_notification: true,
        },
        ...prev,
      ]);
    },
    [activeDemoDate]
  );

  const submitEventRequest = useCallback(
    ({ eventType, eventDate, adultGuests, venueArea, requestedUnits, explanation, proofs }) => {
      const nextNum =
        Math.max(
          204,
          ...eventRequests.map((r) => Number(String(r.refId).split('-').pop()) || 204)
        ) + 1;
      const refId = `EVT-SIM-${nextNum}`;
      const stamp = getCurrentIstCounterStamp(activeDemoDate);
      const record = {
        refId,
        token: UNIFIED_CITIZEN_TOKEN,
        eventType,
        dayOffset: diffDaysIso(eventDate, baseDemoDate),
        eventDate,
        adultGuests: Number(adultGuests),
        venueArea: venueArea.trim(),
        requestedUnits: Math.round(Number(requestedUnits) * 10) / 10,
        explanation: explanation.trim(),
        proofs,
        status: 'Pending Review',
        approvedDailyCap: null,
        approvedDate: null,
        checklistVerified: false,
        reviewerNote: '',
        submittedAt: stamp.iso,
        reviewedAt: null,
      };
      setEventRequests((prev) => [record, ...prev]);
      pushNotification(
        `Event Request Submitted (${refId})`,
        `Your 1-day limit request for ${formatMl(record.requestedUnits)} on ${formatDisplayDate(
          eventDate
        )} is now Pending Review.`
      );
      return record;
    },
    [eventRequests, pushNotification, activeDemoDate, baseDemoDate]
  );

  const reviewEventRequest = useCallback(
    (refId, { decision, approvedUnits, reviewerNote }) => {
      const trimmedNote = String(reviewerNote || '').trim();
      const stamp = getCurrentIstCounterStamp(activeDemoDate);
      let updatedRecord = null;

      setEventRequests((prev) =>
        prev.map((req) => {
          if (req.refId !== refId) return req;
          if (decision === 'Approved') {
            const cap =
              Number.isFinite(Number(approvedUnits)) && Number(approvedUnits) > 0
                ? Math.round(Number(approvedUnits) * 10) / 10
                : req.requestedUnits;
            updatedRecord = {
              ...req,
              status: 'Approved',
              approvedDailyCap: cap,
              approvedDate: req.eventDate,
              checklistVerified: true,
              reviewerNote:
                trimmedNote || 'All 3 proof checks verified by independent human reviewer (demo).',
              reviewedAt: stamp.iso,
            };
            return updatedRecord;
          }
          if (decision === 'More Proof Requested') {
            updatedRecord = {
              ...req,
              status: 'More Proof Requested',
              approvedDailyCap: null,
              approvedDate: null,
              checklistVerified: false,
              reviewerNote:
                trimmedNote || 'Please attach a clearer venue receipt matching the event date.',
              reviewedAt: stamp.iso,
            };
            return updatedRecord;
          }
          updatedRecord = {
            ...req,
            status: 'Rejected',
            approvedDailyCap: null,
            approvedDate: null,
            checklistVerified: false,
            reviewerNote:
              trimmedNote || 'Request could not be verified with the submitted proofs.',
            reviewedAt: stamp.iso,
          };
          return updatedRecord;
        })
      );

      if (updatedRecord) {
        if (decision === 'Approved') {
          const isFuture = updatedRecord.approvedDate > activeDemoDate;
          const isPast = updatedRecord.approvedDate < activeDemoDate;
          pushNotification(
            `Approved: ${updatedRecord.refId}`,
            isFuture
              ? `Approved: ${updatedRecord.refId} (${formatMl(
                  updatedRecord.approvedDailyCap
                )}) is scheduled for ${formatDisplayDate(
                  updatedRecord.approvedDate
                )} only (activates on that date in Verify Customer).`
              : isPast
                ? `Approved: ${updatedRecord.refId} (${formatMl(
                    updatedRecord.approvedDailyCap
                  )}) is expired for active demo date ${formatDisplayDate(activeDemoDate)}.`
                : `Approved: ${updatedRecord.refId} (${formatMl(
                    updatedRecord.approvedDailyCap
                  )}) is now live for ${formatDisplayDate(updatedRecord.approvedDate)} only.`
          );
        } else if (decision === 'More Proof Requested') {
          pushNotification(
            `More Proof Requested (${updatedRecord.refId})`,
            `Reviewer note: ${updatedRecord.reviewerNote}`
          );
        } else {
          pushNotification(
            `Event Request Rejected (${updatedRecord.refId})`,
            `Reviewer note: ${updatedRecord.reviewerNote}`
          );
        }
      }

      return updatedRecord;
    },
    [pushNotification, activeDemoDate]
  );

  const revokeEventApproval = useCallback(
    (refId, reason) => {
      const cleaned = String(reason || '').trim();
      const stamp = getCurrentIstCounterStamp(activeDemoDate);
      let updatedRecord = null;
      setEventRequests((prev) =>
        prev.map((req) => {
          if (req.refId !== refId) return req;
          updatedRecord = {
            ...req,
            status: 'Revoked',
            approvedDailyCap: null,
            approvedDate: null,
            checklistVerified: false,
            reviewerNote:
              cleaned || 'Approval revoked by Govt / Excise Admin (demo).',
            reviewedAt: stamp.iso,
          };
          return updatedRecord;
        })
      );
      if (updatedRecord) {
        pushNotification(
          `Approval Revoked (${updatedRecord.refId})`,
          `Temporary event approval was revoked by Govt / Excise Admin. Reason: ${updatedRecord.reviewerNote}`
        );
      }
      return updatedRecord;
    },
    [pushNotification, activeDemoDate]
  );

  const resetEventDemoState = useCallback(() => {
    const freshBase = getCurrentIstIsoDate();
    setEventRequests(makeInitialEventRequests(freshBase));
    setEventNotifications(makeInitialEventNotifications(freshBase));
    setActiveDemoDateState(freshBase);
  }, []);

  const markEventNotificationRead = useCallback((id) => {
    setEventNotifications((prev) =>
      prev.map((n) => (n.id === id ? { ...n, is_read: true } : n))
    );
  }, []);

  const markAllEventNotificationsRead = useCallback(() => {
    setEventNotifications((prev) => prev.map((n) => ({ ...n, is_read: true })));
  }, []);

  // Privacy-safe summary exposed to the Shopkeeper Verify Customer screen ONLY
  // (NEVER exposes invitation image, venue receipt, event reason, venue, or guest details)
  const latestApprovedBoost = useMemo(() => {
    const approvedList = eventRequests.filter(
      (r) => r.token === UNIFIED_CITIZEN_TOKEN && r.status === 'Approved' && r.approvedDailyCap
    );
    if (approvedList.length === 0) return null;
    const exactMatch = approvedList.find((r) => r.approvedDate === activeDemoDate);
    const approved = exactMatch || approvedList[0];
    return {
      refId: approved.refId,
      approvedDate: approved.approvedDate,
      approvedDailyCap: approved.approvedDailyCap,
      isActive: approved.approvedDate === activeDemoDate,
      isExpired: approved.approvedDate < activeDemoDate,
      isUpcoming: approved.approvedDate > activeDemoDate,
    };
  }, [eventRequests, activeDemoDate]);

  const activeTodayApproved = useMemo(() => {
    return (
      eventRequests.find(
        (r) =>
          r.token === UNIFIED_CITIZEN_TOKEN &&
          r.status === 'Approved' &&
          r.approvedDailyCap &&
          r.approvedDate === activeDemoDate
      ) || null
    );
  }, [eventRequests, activeDemoDate]);

  const demoDayOffset = diffDaysIso(activeDemoDate, baseDemoDate);

  const value = useMemo(
    () => ({
      unifiedToken: UNIFIED_CITIZEN_TOKEN,
      baseDemoDate,
      activeDemoDate,
      demoDayOffset,
      setActiveDemoDate,
      setDemoDateOffset,
      resetDemoDate,
      eventRequests,
      eventNotifications,
      terminalDateMode,
      setTerminalDateMode,
      dailyUsedUnits,
      syncDailyUsed,
      activeTodayApproved,
      latestApprovedBoost,
      submitEventRequest,
      reviewEventRequest,
      revokeEventApproval,
      resetEventDemoState,
      markEventNotificationRead,
      markAllEventNotificationsRead,
    }),
    [
      baseDemoDate,
      activeDemoDate,
      demoDayOffset,
      setActiveDemoDate,
      setDemoDateOffset,
      resetDemoDate,
      eventRequests,
      eventNotifications,
      terminalDateMode,
      setTerminalDateMode,
      dailyUsedUnits,
      syncDailyUsed,
      activeTodayApproved,
      latestApprovedBoost,
      submitEventRequest,
      reviewEventRequest,
      revokeEventApproval,
      resetEventDemoState,
      markEventNotificationRead,
      markAllEventNotificationsRead,
    ]
  );

  return (
    <EventRequestsContext.Provider value={value}>{children}</EventRequestsContext.Provider>
  );
}

export function useEventRequests() {
  const ctx = useContext(EventRequestsContext);
  if (!ctx) {
    throw new Error('useEventRequests must be used within EventRequestsProvider');
  }
  return ctx;
}
