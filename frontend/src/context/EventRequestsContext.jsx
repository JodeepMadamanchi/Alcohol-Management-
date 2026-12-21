import React, { createContext, useCallback, useContext, useMemo, useState } from 'react';

export const UNIFIED_CITIZEN_TOKEN = 'CTK-89F2-BLR';
export const DEMO_TODAY_ISO = '2026-12-21';

export function getTodayIsoDate() {
  return DEMO_TODAY_ISO;
}

export function getNextIsoDate(isoDate) {
  if (!isoDate) return '';
  const parts = String(isoDate).split('-').map(Number);
  if (parts.length !== 3 || parts.some((n) => !Number.isFinite(n))) return isoDate;
  const dt = new Date(parts[0], parts[1] - 1, parts[2] + 1);
  const y = dt.getFullYear();
  const m = String(dt.getMonth() + 1).padStart(2, '0');
  const d = String(dt.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function formatDisplayDate(isoDate) {
  if (!isoDate) return '';
  const parts = String(isoDate).split('-').map(Number);
  if (parts.length !== 3 || parts.some((n) => !Number.isFinite(n))) return isoDate;
  const dt = new Date(parts[0], parts[1] - 1, parts[2]);
  return dt.toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

function makeInitialEventRequests() {
  return [
    {
      refId: 'EVT-SIM-204',
      token: UNIFIED_CITIZEN_TOKEN,
      eventType: 'Family Function',
      eventDate: '2026-12-26',
      adultGuests: 28,
      venueArea: 'Indiranagar, Bengaluru',
      requestedUnits: 12.0,
      explanation:
        'Hosting a private 21+ family anniversary dinner at a booked banquet hall. Requesting a temporary one-day limit for adult guests while keeping permanent daily, weekly, and monthly caps unchanged.',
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
      submittedAt: new Date(Date.now() - 25 * 60 * 1000).toISOString(),
      reviewedAt: null,
    },
    {
      refId: 'EVT-SIM-201',
      token: UNIFIED_CITIZEN_TOKEN,
      eventType: 'Housewarming',
      eventDate: '2026-12-21',
      adultGuests: 22,
      venueArea: 'Indiranagar, Bengaluru',
      requestedUnits: 10.0,
      explanation:
        'Small family housewarming dinner for 22 adult guests at home. Requesting a temporary one-day allowance; permanent caps stay unchanged.',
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
      approvedDailyCap: 10.0,
      approvedDate: '2026-12-21',
      checklistVerified: true,
      reviewerNote:
        'Verified invitation date, residence proof, and guest count (21+). Approved 10.0 u valid for 21 Dec 2026 only.',
      submittedAt: new Date(Date.now() - 6 * 3600 * 1000).toISOString(),
      reviewedAt: new Date(Date.now() - 4 * 3600 * 1000).toISOString(),
    },
  ];
}

function makeInitialEventNotifications() {
  return [
    {
      id: 'evt-note-seed-201',
      title: 'Approved: EVT-SIM-201',
      message:
        'Approved: EVT-SIM-201 boosted your daily cap to 10.0 u for 21 Dec 2026 only.',
      is_read: false,
      created_at: new Date(Date.now() - 4 * 3600 * 1000).toISOString(),
      is_event_notification: true,
    },
  ];
}

const EventRequestsContext = createContext(null);

export function EventRequestsProvider({ children }) {
  const [eventRequests, setEventRequests] = useState(makeInitialEventRequests);
  const [eventNotifications, setEventNotifications] = useState(makeInitialEventNotifications);
  const [terminalDateMode, setTerminalDateMode] = useState('event_day'); // 'event_day' | 'next_day'

  const pushNotification = useCallback((title, message) => {
    setEventNotifications((prev) => [
      {
        id: `evt-note-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        title,
        message,
        is_read: false,
        created_at: new Date().toISOString(),
        is_event_notification: true,
      },
      ...prev,
    ]);
  }, []);

  const submitEventRequest = useCallback(
    ({ eventType, eventDate, adultGuests, venueArea, requestedUnits, explanation, proofs }) => {
      const nextNum =
        Math.max(
          204,
          ...eventRequests.map((r) => Number(String(r.refId).split('-').pop()) || 204)
        ) + 1;
      const refId = `EVT-SIM-${nextNum}`;
      const record = {
        refId,
        token: UNIFIED_CITIZEN_TOKEN,
        eventType,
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
        submittedAt: new Date().toISOString(),
        reviewedAt: null,
      };
      setEventRequests((prev) => [record, ...prev]);
      pushNotification(
        `Event Request Submitted (${refId})`,
        `Your 1-day limit request for ${record.requestedUnits.toFixed(1)} u on ${formatDisplayDate(
          eventDate
        )} is now Pending Review.`
      );
      return record;
    },
    [eventRequests, pushNotification]
  );

  const reviewEventRequest = useCallback(
    (refId, { decision, approvedUnits, reviewerNote }) => {
      const trimmedNote = String(reviewerNote || '').trim();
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
              reviewedAt: new Date().toISOString(),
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
              reviewedAt: new Date().toISOString(),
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
            reviewedAt: new Date().toISOString(),
          };
          return updatedRecord;
        })
      );

      if (decision === 'Approved') {
        setTerminalDateMode('event_day');
      }

      if (updatedRecord) {
        if (decision === 'Approved') {
          pushNotification(
            `Approved: ${updatedRecord.refId}`,
            `Approved: ${updatedRecord.refId} boosted your daily cap to ${updatedRecord.approvedDailyCap.toFixed(
              1
            )} u for ${formatDisplayDate(updatedRecord.approvedDate)} only.`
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
    [pushNotification]
  );

  const markEventNotificationRead = useCallback((id) => {
    setEventNotifications((prev) =>
      prev.map((n) => (n.id === id ? { ...n, is_read: true } : n))
    );
  }, []);

  // Privacy-safe summary exposed to the Shopkeeper Verify Customer screen ONLY
  // (NEVER exposes invitation image, venue receipt, event reason, venue, or guest details)
  const latestApprovedBoost = useMemo(() => {
    const approvedList = eventRequests.filter(
      (r) => r.token === UNIFIED_CITIZEN_TOKEN && r.status === 'Approved' && r.approvedDailyCap
    );
    if (approvedList.length === 0) return null;
    // Prefer today's pre-approved event (21 Dec 2026), otherwise most recently approved
    const approved =
      approvedList.find((r) => r.approvedDate === DEMO_TODAY_ISO) || approvedList[0];
    return {
      refId: approved.refId,
      approvedDate: approved.approvedDate,
      approvedDailyCap: approved.approvedDailyCap,
      isActive: terminalDateMode === 'event_day',
      isExpired: terminalDateMode === 'next_day',
    };
  }, [eventRequests, terminalDateMode]);

  const value = useMemo(
    () => ({
      unifiedToken: UNIFIED_CITIZEN_TOKEN,
      eventRequests,
      eventNotifications,
      terminalDateMode,
      setTerminalDateMode,
      latestApprovedBoost,
      submitEventRequest,
      reviewEventRequest,
      markEventNotificationRead,
    }),
    [
      eventRequests,
      eventNotifications,
      terminalDateMode,
      latestApprovedBoost,
      submitEventRequest,
      reviewEventRequest,
      markEventNotificationRead,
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
