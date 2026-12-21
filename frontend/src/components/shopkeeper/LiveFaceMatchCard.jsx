import React, { useEffect, useRef, useState } from 'react';
import {
  Camera,
  CameraOff,
  CheckCircle2,
  Info,
  Lock,
  RotateCcw,
  ScanFace,
  ShieldAlert,
  ShieldCheck,
  Trash2,
  AlertTriangle,
} from 'lucide-react';

function PortraitPlaceholder({ status }) {
  const stroke =
    status === 'match'
      ? '#15803D'
      : status === 'mismatch'
        ? '#B91C1C'
        : status === 'low_light'
          ? '#B45309'
          : '#64748B';

  return (
    <div className="flex h-full w-full flex-col items-center justify-center bg-[#F2F1EB] px-4 text-center dark:bg-charcoal-900">
      <svg
        width="88"
        height="88"
        viewBox="0 0 88 88"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
      >
        <circle cx="44" cy="44" r="40" fill="#E6E4DC" className="dark:fill-charcoal-800" />
        <circle cx="44" cy="34" r="13" fill="none" stroke={stroke} strokeWidth="2.2" />
        <path
          d="M21 67C23.5 55.5 32.5 49 44 49C55.5 49 64.5 55.5 67 67"
          stroke={stroke}
          strokeWidth="2.2"
          strokeLinecap="round"
        />
      </svg>
      <span className="mt-2 text-[11px] font-medium text-charcoal-600/80 dark:text-sage-300/75">
        Live camera preview unavailable — using RAM-only placeholder frame
      </span>
    </div>
  );
}

export function LiveFaceMatchCard({
  methodTab,
  step1Complete,
  scenario,
  matchState, // 'idle' | 'scanning' | 'match' | 'mismatch' | 'low_light'
  onRunMatch,
  onReset,
}) {
  const videoRef = useRef(null);
  const streamRef = useRef(null);
  const [cameraActive, setCameraActive] = useState(false);
  const [cameraBlocked, setCameraBlocked] = useState(false);

  const isAltId = methodTab === 'alt_id';
  const isNoCredential = scenario === 'no_id';
  const isMinor = scenario === 'minor';
  const locked = !step1Complete || isNoCredential || isMinor;

  const stopStream = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    setCameraActive(false);
  };

  useEffect(() => {
    if (isAltId || locked) {
      stopStream();
      return undefined;
    }
    let cancelled = false;

    async function startCamera() {
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        setCameraBlocked(true);
        return;
      }
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: { width: { ideal: 640 }, height: { ideal: 480 }, facingMode: 'user' },
          audio: false,
        });
        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
        }
        setCameraActive(true);
        setCameraBlocked(false);
      } catch {
        if (!cancelled) {
          setCameraActive(false);
          setCameraBlocked(true);
        }
      }
    }

    startCamera();
    return () => {
      cancelled = true;
      stopStream();
    };
  }, [isAltId, locked, methodTab, scenario]);

  const frameBorderClass =
    matchState === 'match'
      ? 'border-emerald-600 shadow-[0_0_0_3px_rgba(22,163,74,0.18)]'
      : matchState === 'mismatch'
        ? 'border-red-600 shadow-[0_0_0_3px_rgba(220,38,38,0.18)]'
        : matchState === 'low_light'
          ? 'border-amber-500 shadow-[0_0_0_3px_rgba(245,158,11,0.2)]'
          : 'border-white/80 border-dashed';

  const completed = matchState === 'match' || matchState === 'mismatch' || matchState === 'low_light';

  return (
    <section className="rounded-2xl border border-[#E5E3DA] bg-white p-5 shadow-soft dark:border-charcoal-700 dark:bg-charcoal-900">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-sm font-extrabold tracking-tight text-[#0B3423] dark:text-cream-50">
            Step 2 · In-Memory 1:1 Live Face Match
          </h2>
          <p className="mt-0.5 text-xs text-charcoal-600 dark:text-sage-300">
            Compares live camera frame against the signed credential photo inside RAM only.
          </p>
        </div>
        {!isAltId && !locked && (
          <span className="inline-flex items-center gap-1 rounded-full border border-[#E5E3DA] bg-[#FAF9F5] px-2.5 py-1 text-[11px] font-semibold text-charcoal-600 dark:border-charcoal-700 dark:bg-charcoal-800 dark:text-sage-200">
            {cameraActive ? (
              <>
                <Camera className="h-3 w-3 text-emerald-600" />
                Live Camera
              </>
            ) : (
              <>
                <CameraOff className="h-3 w-3 text-charcoal-500" />
                {cameraBlocked ? 'Placeholder Frame' : 'Starting...'}
              </>
            )}
          </span>
        )}
      </div>

      {/* Physical Alt ID Info State */}
      {isAltId ? (
        <div className="mt-4 flex items-start gap-3 rounded-xl border border-[#E5E3DA] bg-[#FAF9F5] p-4 text-xs text-charcoal-700 dark:border-charcoal-700 dark:bg-charcoal-800/70 dark:text-sage-200">
          <Info className="mt-0.5 h-4 w-4 shrink-0 text-[#0B3423] dark:text-marigold-300" />
          <div>
            <div className="font-bold text-[#0B3423] dark:text-cream-50">
              Automated face match unavailable for un-scanned physical ID — visual check logged.
            </div>
            <p className="mt-1 text-charcoal-600 dark:text-sage-300">
              Confirm visual age check in Step 1 above. Zero camera images or ID scans are captured.
            </p>
          </div>
        </div>
      ) : locked ? (
        <div className="mt-4 flex flex-col items-center justify-center rounded-xl border border-dashed border-[#D6D3C8] bg-[#FAF9F5] px-6 py-10 text-center dark:border-charcoal-700 dark:bg-charcoal-800/40">
          <Lock className="h-5 w-5 text-charcoal-400" />
          <p className="mt-2 text-xs font-bold text-charcoal-700 dark:text-sage-200">
            {isNoCredential
              ? 'Step 2 locked — no valid credential presented.'
              : isMinor && step1Complete
                ? 'Step 2 skipped — Under 21 credential blocked at Step 1.'
                : 'Complete Step 1 to unlock in-memory face match.'}
          </p>
          <p className="mt-1 text-[11px] text-charcoal-500 dark:text-sage-300/70">
            Signed photo is only loaded into volatile RAM during an active verification.
          </p>
        </div>
      ) : (
        <div className="mt-4 space-y-3">
          {/* Camera / Placeholder Viewport */}
          <div className="relative h-[220px] w-full overflow-hidden rounded-xl border border-[#E5E3DA] bg-[#F2F1EB] dark:border-charcoal-700 dark:bg-charcoal-950">
            <video
              ref={videoRef}
              autoPlay
              muted
              playsInline
              className={`h-full w-full object-cover ${cameraActive ? 'block' : 'hidden'} ${
                matchState === 'low_light' ? 'brightness-50 contrast-75' : ''
              }`}
            />
            {!cameraActive && <PortraitPlaceholder status={matchState} />}

            {/* Dim overlay for low-light simulation */}
            {matchState === 'low_light' && cameraActive && (
              <div className="pointer-events-none absolute inset-0 bg-amber-950/35" />
            )}

            {/* Clean rectangular face-guide frame */}
            <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
              <div
                className={`h-[156px] w-[132px] rounded-2xl border-2 transition-all duration-300 ${frameBorderClass}`}
              />
            </div>

            {matchState === 'scanning' && (
              <div className="absolute inset-x-0 bottom-3 flex justify-center">
                <span className="rounded-full bg-[#0B3423]/90 px-3 py-1 text-[11px] font-semibold text-white">
                  Checking liveness &amp; 1:1 match in RAM...
                </span>
              </div>
            )}
          </div>

          {/* Liveness Status Chip */}
          {matchState === 'match' && (
            <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-bold text-emerald-800 dark:border-emerald-900/60 dark:bg-emerald-950/40 dark:text-emerald-200">
              <CheckCircle2 className="h-4 w-4 shrink-0" />
              Liveness: Real Person ✓
            </div>
          )}
          {matchState === 'mismatch' && (
            <div className="flex items-center gap-2 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs font-bold text-red-800 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-200">
              <ShieldAlert className="h-4 w-4 shrink-0" />
              Liveness Failed — Photo/Video Suspected
            </div>
          )}
          {matchState === 'low_light' && (
            <div className="flex items-center gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs font-bold text-amber-900 dark:border-amber-900/60 dark:bg-amber-950/40 dark:text-amber-200">
              <AlertTriangle className="h-4 w-4 shrink-0" />
              Low Confidence — Dim Lighting / Retry or Use Backup ID
            </div>
          )}

          {/* RAM Purge Bar */}
          {completed && (
            <div className="flex items-center gap-2 rounded-xl border border-[#D8E2DC] bg-[#F1F5F2] px-3 py-2 text-[11px] font-semibold text-[#0B3423] dark:border-charcoal-700 dark:bg-charcoal-800 dark:text-sage-200">
              <Trash2 className="h-3.5 w-3.5 shrink-0" />
              {matchState === 'match'
                ? 'Matched in RAM · Signed photo & DOB discarded (0 bytes stored)'
                : 'Check cleared from RAM · Signed photo & frame discarded (0 bytes stored)'}
            </div>
          )}

          {/* Controls */}
          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              disabled={matchState === 'scanning'}
              onClick={onRunMatch}
              className="inline-flex flex-1 items-center justify-center gap-2 rounded-full bg-[#0B3423] px-5 py-2.5 text-xs font-bold text-white transition hover:bg-[#134631] disabled:cursor-not-allowed disabled:opacity-50 dark:bg-marigold-400 dark:text-charcoal-950 dark:hover:bg-marigold-300"
            >
              <ScanFace className="h-4 w-4" />
              {matchState === 'scanning'
                ? 'Matching in RAM...'
                : matchState === 'low_light'
                  ? 'Retry Live Match'
                  : 'Run Live Match'}
            </button>
            <button
              type="button"
              onClick={onReset}
              className="inline-flex items-center justify-center gap-1.5 rounded-full border border-[#D6D3C8] bg-white px-4 py-2.5 text-xs font-semibold text-charcoal-700 transition hover:bg-[#F3F2EC] dark:border-charcoal-600 dark:bg-charcoal-800 dark:text-sage-200 dark:hover:bg-charcoal-700"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Reset / Next Customer
            </button>
          </div>
        </div>
      )}

      {(isAltId || locked) && (
        <div className="mt-3 flex items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-charcoal-500 dark:text-sage-300/75">
            <ShieldCheck className="h-3.5 w-3.5 text-[#0B3423] dark:text-sage-300" />
            0 bytes biometric data stored
          </span>
          <button
            type="button"
            onClick={onReset}
            className="inline-flex items-center gap-1.5 rounded-full border border-[#D6D3C8] bg-white px-3.5 py-1.5 text-xs font-semibold text-charcoal-700 transition hover:bg-[#F3F2EC] dark:border-charcoal-600 dark:bg-charcoal-800 dark:text-sage-200"
          >
            <RotateCcw className="h-3 w-3" />
            Reset / Next Customer
          </button>
        </div>
      )}
    </section>
  );
}
