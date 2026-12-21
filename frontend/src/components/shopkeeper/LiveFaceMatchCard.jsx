import React, { useCallback, useEffect, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import {
  AlertTriangle,
  Camera,
  CheckCircle2,
  Info,
  Lock,
  RotateCcw,
  ScanFace,
  ShieldAlert,
  ShieldCheck,
  Trash2,
  Upload,
} from 'lucide-react';

const LOW_LUMA_THRESHOLD = 42;

function IdlePlaceholder() {
  return (
    <div className="flex h-full w-full flex-col items-center justify-center bg-[#F2F1EB] px-6 text-center dark:bg-charcoal-900">
      <div className="flex h-14 w-14 items-center justify-center rounded-2xl border border-[#E2DFD5] bg-white text-charcoal-500 dark:border-charcoal-700 dark:bg-charcoal-800 dark:text-sage-300">
        <Camera className="h-6 w-6" />
      </div>
      <p className="mt-3 max-w-[280px] text-xs font-semibold leading-relaxed text-charcoal-700 dark:text-sage-200">
        Click <strong>Open Live Camera</strong> or <strong>Take / Upload Selfie</strong> to capture a RAM-only frame.
      </p>
      <p className="mt-1 max-w-[260px] text-[11px] text-charcoal-500 dark:text-sage-300/75">
        No placeholder verification is allowed. A real frame is required to run the match.
      </p>
    </div>
  );
}

function PurgedResultPlaceholder({ matchState }) {
  const title =
    matchState === 'match'
      ? 'Verified — Frame Purged'
      : matchState === 'mismatch'
        ? 'Blocked — Frame Purged'
        : 'Retry Required — Frame Purged';

  const subtitle =
    matchState === 'match'
      ? 'Temporary selfie matched in RAM and immediately cleared (0 bytes retained).'
      : matchState === 'mismatch'
        ? 'Face mismatch or spoof detected. Temporary frame cleared from RAM (0 bytes retained).'
        : 'Dim lighting or uncertain confidence. Upload a clearer selfie or open live camera to retry.';

  const iconClass =
    matchState === 'match'
      ? 'border-[#E2DFD5] bg-white text-[#0B3423] dark:border-charcoal-600 dark:bg-charcoal-800 dark:text-emerald-300'
      : matchState === 'mismatch'
        ? 'border-red-200 bg-white text-red-700 dark:border-red-900/60 dark:bg-charcoal-800 dark:text-red-300'
        : 'border-amber-200 bg-white text-amber-700 dark:border-amber-900/60 dark:bg-charcoal-800 dark:text-amber-300';

  return (
    <div className="flex h-full w-full flex-col items-center justify-center bg-[#F5F4EE] px-6 text-center dark:bg-charcoal-900">
      <div className={`flex h-12 w-12 items-center justify-center rounded-2xl border ${iconClass}`}>
        <Trash2 className="h-5 w-5" />
      </div>
      <p className="mt-3 text-xs font-bold text-[#0B3423] dark:text-cream-50">{title}</p>
      <p className="mt-1 max-w-[290px] text-[11px] leading-relaxed text-charcoal-600 dark:text-sage-300/80">
        {subtitle}
      </p>
    </div>
  );
}

function CornerBrackets({ colorClass }) {
  return (
    <>
      <span className={`absolute -left-0.5 -top-0.5 h-5 w-5 rounded-tl-xl border-l-[3px] border-t-[3px] ${colorClass}`} />
      <span className={`absolute -right-0.5 -top-0.5 h-5 w-5 rounded-tr-xl border-r-[3px] border-t-[3px] ${colorClass}`} />
      <span className={`absolute -bottom-0.5 -left-0.5 h-5 w-5 rounded-bl-xl border-b-[3px] border-l-[3px] ${colorClass}`} />
      <span className={`absolute -bottom-0.5 -right-0.5 h-5 w-5 rounded-br-xl border-b-[3px] border-r-[3px] ${colorClass}`} />
    </>
  );
}

function mapCameraError(err) {
  const name = err?.name || '';
  if (name === 'NotAllowedError' || name === 'SecurityError' || name === 'PermissionDeniedError') {
    return 'Camera blocked by browser or embedded preview sandbox. Open the app in a new tab / allow camera permission, or use Take / Upload Selfie below.';
  }
  if (name === 'NotFoundError' || name === 'DevicesNotFoundError') {
    return 'No webcam detected on this device. Use Take / Upload Selfie below instead.';
  }
  if (name === 'NotReadableError' || name === 'TrackStartError') {
    return 'Camera is already in use by another app. Close it and retry, or use Take / Upload Selfie below.';
  }
  return 'Could not access the camera on this device. Use Take / Upload Selfie below instead.';
}

export function LiveFaceMatchCard({
  methodTab,
  step1Complete,
  scenario,
  simulateLowLight,
  matchState, // 'idle' | 'scanning' | 'match' | 'mismatch' | 'low_light'
  resetToken,
  onStartScan,
  onFinishScan,
  onInvalidateMatch,
  onReset,
}) {
  const videoRef = useRef(null);
  const streamRef = useRef(null);
  const fileInputRef = useRef(null);
  const selfieImgRef = useRef(null);
  const workCanvasRef = useRef(null);
  const timersRef = useRef([]);

  const [cameraActive, setCameraActive] = useState(false);
  const [hasLiveVideoFrame, setHasLiveVideoFrame] = useState(false);
  const [cameraError, setCameraError] = useState('');
  const [cameraErrorDetail, setCameraErrorDetail] = useState('');

  const [selfieUrl, setSelfieUrl] = useState('');
  const [hasUploadedSelfie, setHasUploadedSelfie] = useState(false);

  const [snapshotUrl, setSnapshotUrl] = useState('');
  const [scanStage, setScanStage] = useState(0); // 0 idle, 1 lighting, 2 liveness, 3 matching, 4 done
  const [scanProgress, setScanProgress] = useState(0);
  const [scanLabel, setScanLabel] = useState('');
  const [avgBrightness, setAvgBrightness] = useState(null);
  const [ramCleared, setRamCleared] = useState(false);
  const [hasCompletedRealScan, setHasCompletedRealScan] = useState(false);

  const isAltId = methodTab === 'alt_id';
  const isNoCredential = scenario === 'no_id';
  const isMinor = scenario === 'minor';
  const locked = !step1Complete || isNoCredential || isMinor;

  const hasRealFrame = hasLiveVideoFrame || hasUploadedSelfie;

  const clearTimers = useCallback(() => {
    timersRef.current.forEach((id) => clearTimeout(id));
    timersRef.current = [];
  }, []);

  const wipeBuffers = useCallback(() => {
    const canvas = workCanvasRef.current;
    if (canvas) {
      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.clearRect(0, 0, canvas.width, canvas.height);
      }
      canvas.width = 0;
      canvas.height = 0;
    }
    setSnapshotUrl('');
  }, []);

  const revokeSelfie = useCallback(() => {
    setHasUploadedSelfie(false);
    setSelfieUrl((prev) => {
      if (prev) URL.revokeObjectURL(prev);
      return '';
    });
  }, []);

  const stopCamera = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => {
        track.onended = null;
        track.stop();
      });
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setCameraActive(false);
    setHasLiveVideoFrame(false);
  }, []);

  const fullCleanup = useCallback(() => {
    clearTimers();
    stopCamera();
    revokeSelfie();
    wipeBuffers();
    setCameraError('');
    setCameraErrorDetail('');
    setScanStage(0);
    setScanProgress(0);
    setScanLabel('');
    setAvgBrightness(null);
    setRamCleared(false);
    setHasCompletedRealScan(false);
  }, [clearTimers, stopCamera, revokeSelfie, wipeBuffers]);

  // Reset camera & RAM whenever resetToken increments (Reset button, scenario change, tab switch, sale approved)
  useEffect(() => {
    if (resetToken > 0) {
      fullCleanup();
    }
  }, [resetToken, fullCleanup]);

  // Clean up if card locks or switches to Alt ID
  useEffect(() => {
    if (isAltId || locked) {
      fullCleanup();
    }
  }, [isAltId, locked, fullCleanup]);

  // If parent invalidates matchState back to 'idle', sync local scan flags without clearing cameraError
  useEffect(() => {
    if (matchState === 'idle') {
      setHasCompletedRealScan(false);
      setRamCleared(false);
      setScanStage(0);
      setScanProgress(0);
      setScanLabel('');
      setAvgBrightness(null);
    }
  }, [matchState]);

  // Always clean up hardware streams & canvas buffers on unmount
  useEffect(() => () => {
    clearTimers();
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => {
        track.onended = null;
        track.stop();
      });
      streamRef.current = null;
    }
    const canvas = workCanvasRef.current;
    if (canvas) {
      const ctx = canvas.getContext('2d');
      if (ctx) ctx.clearRect(0, 0, canvas.width, canvas.height);
      canvas.width = 0;
      canvas.height = 0;
    }
  }, [clearTimers]);

  const handleVideoFrameReady = useCallback(() => {
    const video = videoRef.current;
    if (video && streamRef.current && video.readyState >= 2 && video.videoWidth > 0) {
      setHasLiveVideoFrame(true);
    }
  }, []);

  // Explicit click-handler camera open (reliable permission prompt)
  const handleOpenLiveCamera = async () => {
    clearTimers();
    revokeSelfie();
    wipeBuffers();
    setHasCompletedRealScan(false);
    setRamCleared(false);
    setAvgBrightness(null);
    onInvalidateMatch?.();

    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      stopCamera();
      setCameraError(
        'Camera blocked by browser or embedded preview sandbox. Open the app in a new tab / allow camera permission, or use Take / Upload Selfie below.'
      );
      setCameraErrorDetail('UnavailableError: navigator.mediaDevices.getUserMedia is not available in this context.');
      return;
    }

    try {
      stopCamera();
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 480 } },
        audio: false,
      });

      const videoTrack = stream.getVideoTracks()[0];
      if (videoTrack) {
        videoTrack.onended = () => {
          stopCamera();
          wipeBuffers();
          setHasCompletedRealScan(false);
          setRamCleared(false);
          onInvalidateMatch?.();
        };
      }

      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
        if (videoRef.current.readyState >= 2 && videoRef.current.videoWidth > 0) {
          setHasLiveVideoFrame(true);
        }
      }
      setCameraActive(true);
      setCameraError('');
      setCameraErrorDetail('');
    } catch (err) {
      stopCamera();
      setHasCompletedRealScan(false);
      setRamCleared(false);
      setAvgBrightness(null);
      setCameraError(mapCameraError(err));
      const errName = err?.name || 'Error';
      const errMessage = err?.message || String(err || 'Unknown camera error');
      setCameraErrorDetail(`${errName}: ${errMessage}`);
      onInvalidateMatch?.();
    }
  };

  const handleSelfieSelected = (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    clearTimers();
    stopCamera();
    wipeBuffers();
    setCameraError('');
    setCameraErrorDetail('');
    setHasCompletedRealScan(false);
    setRamCleared(false);
    setAvgBrightness(null);
    setHasUploadedSelfie(false);
    onInvalidateMatch?.();
    setSelfieUrl((prev) => {
      if (prev) URL.revokeObjectURL(prev);
      return URL.createObjectURL(file);
    });
  };

  const sampleBrightnessFromCanvas = () => {
    const canvas = workCanvasRef.current;
    if (!canvas) return { ok: false, brightness: null, dataUrl: '' };

    const sourceVideo =
      cameraActive &&
      hasLiveVideoFrame &&
      videoRef.current &&
      videoRef.current.readyState >= 2 &&
      videoRef.current.videoWidth > 0
        ? videoRef.current
        : null;

    const sourceImg =
      !sourceVideo &&
      hasUploadedSelfie &&
      selfieUrl &&
      selfieImgRef.current &&
      selfieImgRef.current.complete &&
      selfieImgRef.current.naturalWidth > 0
        ? selfieImgRef.current
        : null;

    if (!sourceVideo && !sourceImg) {
      return { ok: false, brightness: null, dataUrl: '' };
    }

    const w = 160;
    const h = 120;
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) return { ok: false, brightness: null, dataUrl: '' };

    try {
      ctx.save();
      if (sourceVideo) {
        ctx.translate(w, 0);
        ctx.scale(-1, 1);
        ctx.drawImage(sourceVideo, 0, 0, w, h);
      } else {
        ctx.drawImage(sourceImg, 0, 0, w, h);
      }
      ctx.restore();

      const imgData = ctx.getImageData(0, 0, w, h).data;
      let totalLuma = 0;
      const pixels = w * h;
      for (let i = 0; i < imgData.length; i += 4) {
        totalLuma += 0.299 * imgData[i] + 0.587 * imgData[i + 1] + 0.114 * imgData[i + 2];
      }
      const avg = Math.round(totalLuma / pixels);
      const dataUrl = canvas.toDataURL('image/jpeg', 0.72);
      return { ok: true, brightness: avg, dataUrl };
    } catch {
      return { ok: false, brightness: null, dataUrl: '' };
    }
  };

  const handleRunLiveMatch = () => {
    if (locked || isAltId || matchState === 'scanning' || !hasRealFrame) return;

    // Immediately verify we can capture an actual real frame before starting
    const captured = sampleBrightnessFromCanvas();
    if (!captured.ok) {
      setCameraError('No valid video or selfie frame is ready yet. Open the live camera or upload a selfie first.');
      setHasCompletedRealScan(false);
      onInvalidateMatch?.();
      return;
    }

    clearTimers();
    setRamCleared(false);
    setHasCompletedRealScan(false);
    setSnapshotUrl('');
    setAvgBrightness(captured.brightness);
    onStartScan();

    // Stage 1: 0 - 0.8s
    setScanStage(1);
    setScanProgress(22);
    setScanLabel('Checking framing & lighting...');

    const t1 = setTimeout(() => {
      // Stage 2: 0.8 - 1.7s
      setScanStage(2);
      setScanProgress(62);
      setScanLabel('Running liveness & anti-spoof check...');
    }, 800);

    const t2 = setTimeout(() => {
      // Stage 3: 1.7 - 2.5s — briefly freeze the actual captured frame for verdict overlay
      setScanStage(3);
      setScanProgress(92);
      setScanLabel('Matching against offline VC photo in RAM...');
      if (captured.dataUrl) {
        setSnapshotUrl(captured.dataUrl);
      }
    }, 1700);

    const t3 = setTimeout(() => {
      const dimDetected = captured.brightness !== null && captured.brightness < LOW_LUMA_THRESHOLD;
      let outcome = 'match';
      if (scenario === 'mismatch') {
        outcome = 'mismatch';
      } else if (simulateLowLight || dimDetected) {
        outcome = 'low_light';
      }

      setScanProgress(100);
      setScanStage(4);
      setScanLabel('');
      setHasCompletedRealScan(true);
      onFinishScan(outcome, {
        brightness: captured.brightness,
        dimDetected,
        hasRealFrame: true,
      });

      // Keep the frozen actual frame visible briefly with verdict badge, then wipe RAM & canvas
      const tPurge = setTimeout(() => {
        wipeBuffers();
        if (!streamRef.current) {
          revokeSelfie();
        }
        setRamCleared(true);
      }, 450);
      timersRef.current.push(tPurge);
    }, 2500);

    timersRef.current = [t1, t2, t3];
  };

  const completed =
    hasCompletedRealScan &&
    (matchState === 'match' || matchState === 'mismatch' || matchState === 'low_light');

  // Strict visual states: only render media elements when actually ready
  const showLiveVideo = cameraActive && !snapshotUrl;
  const showLiveVideoReady = showLiveVideo && hasLiveVideoFrame;
  const showSelfie = !cameraActive && Boolean(selfieUrl) && !snapshotUrl;
  const showSelfieReady = showSelfie && hasUploadedSelfie;
  const showSnapshot = Boolean(snapshotUrl);
  const showPurgedCard = completed && ramCleared && !showLiveVideoReady && !showSelfieReady && !showSnapshot;
  const showFaceGuide = showLiveVideoReady || showSelfieReady || showSnapshot;

  // Neutral grey border whenever idle, blocked, or no real completed scan
  const viewportBorderClass = completed
    ? matchState === 'match'
      ? 'border-emerald-600/80'
      : matchState === 'mismatch'
        ? 'border-red-600/80'
        : 'border-amber-500/80'
    : 'border-[#E5E3DA] dark:border-charcoal-700';

  const frameBorderClass = completed
    ? matchState === 'match'
      ? 'border-emerald-500'
      : matchState === 'mismatch'
        ? 'border-red-500'
        : 'border-amber-500'
    : matchState === 'scanning'
      ? 'border-[#0B3423] dark:border-marigold-400'
      : 'border-white/85 border-dashed';

  const bracketColor = completed
    ? matchState === 'match'
      ? 'border-emerald-500'
      : matchState === 'mismatch'
        ? 'border-red-500'
        : 'border-amber-500'
    : 'border-[#0B3423] dark:border-marigold-300';

  const runDisabled = matchState === 'scanning' || !hasRealFrame;

  return (
    <section className="rounded-2xl border border-[#E5E3DA] bg-white p-5 shadow-soft dark:border-charcoal-700 dark:bg-charcoal-900">
      {/* Hidden offscreen canvas used strictly in volatile RAM for brightness sampling & brief snapshot */}
      <canvas ref={workCanvasRef} className="hidden" aria-hidden="true" />
      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        capture="user"
        onChange={handleSelfieSelected}
        className="hidden"
        aria-hidden="true"
      />

      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-sm font-extrabold tracking-tight text-[#0B3423] dark:text-cream-50">
            Step 2 · In-Memory 1:1 Live Face Match
          </h2>
          <p className="mt-0.5 text-xs text-charcoal-600 dark:text-sage-300">
            Demo: Live camera capture is real; identity match against the offline VC photo is simulated in-browser with zero upload.
          </p>
        </div>
        {!isAltId && !locked && cameraActive && hasLiveVideoFrame && (
          <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-[11px] font-bold text-emerald-800 dark:border-emerald-900/60 dark:bg-emerald-950/40 dark:text-emerald-200">
            <span className="h-2 w-2 rounded-full bg-emerald-600" />
            Live Feed
          </span>
        )}
      </div>

      {/* Physical Alt ID Info State */}
      {isAltId && (
        <div className="mt-4 flex items-start gap-3 rounded-xl border border-[#E5E3DA] bg-[#FAF9F5] p-4 text-xs text-charcoal-700 dark:border-charcoal-700 dark:bg-charcoal-800/70 dark:text-sage-200">
          <Info className="mt-0.5 h-4 w-4 shrink-0 text-[#0B3423] dark:text-marigold-300" />
          <div>
            <div className="font-bold text-[#0B3423] dark:text-cream-50">
              Automated face match unavailable for un-scanned physical ID — visual check logged.
            </div>
            <p className="mt-1 text-charcoal-600 dark:text-sage-300">
              Confirm visual 21+ age check in Step 1 above. Zero camera images or ID scans are captured.
            </p>
          </div>
        </div>
      )}

      {/* Locked State */}
      {!isAltId && locked && (
        <div className="mt-4 flex flex-col items-center justify-center rounded-xl border border-dashed border-[#D6D3C8] bg-[#FAF9F5] px-6 py-10 text-center dark:border-charcoal-700 dark:bg-charcoal-800/40">
          <Lock className="h-5 w-5 text-charcoal-400" />
          <p className="mt-2 text-xs font-bold text-charcoal-700 dark:text-sage-200">
            {isNoCredential
              ? 'Step 2 locked — no valid credential presented.'
              : isMinor && step1Complete
                ? 'Step 2 skipped — Minor (Under 21) blocked at Step 1.'
                : 'Complete Step 1 to unlock in-memory live face match.'}
          </p>
          <p className="mt-1 text-[11px] text-charcoal-500 dark:text-sage-300/70">
            Signed photo is only loaded into volatile RAM during an active verification.
          </p>
        </div>
      )}

      {/* Camera / Selfie / Snapshot Workspace — always mounted so videoRef.current is never null */}
      <div className={isAltId || locked ? 'hidden' : 'mt-4 space-y-3'}>
        {/* Camera / Selfie / Snapshot Viewport */}
        <div
          className={`relative h-[240px] w-full overflow-hidden rounded-xl border bg-[#F2F1EB] transition-colors dark:bg-charcoal-950 ${viewportBorderClass}`}
        >
          {/* Always-mounted <video> element; hidden with CSS when inactive */}
          <video
            ref={videoRef}
            autoPlay
            playsInline
            muted
            onLoadedData={handleVideoFrameReady}
            onCanPlay={handleVideoFrameReady}
            onPlaying={handleVideoFrameReady}
            onEmptied={() => setHasLiveVideoFrame(false)}
            className={`h-full w-full scale-x-[-1] object-cover ${showLiveVideo ? 'block' : 'hidden'} ${
              (completed && matchState === 'low_light') || (matchState === 'scanning' && simulateLowLight)
                ? 'brightness-50 contrast-75'
                : ''
            }`}
          />

          {/* Uploaded Selfie Image */}
          {showSelfie && (
            <img
              ref={selfieImgRef}
              src={selfieUrl}
              alt="Temporary selfie held in RAM"
              onLoad={(e) => {
                if (e.currentTarget.naturalWidth > 0) {
                  setHasUploadedSelfie(true);
                }
              }}
              onError={() => {
                revokeSelfie();
                setCameraError('Could not load the selected image file. Please try another photo.');
                setCameraErrorDetail('ImageLoadError: Selected file could not be decoded as an image.');
                onInvalidateMatch?.();
              }}
              className={`h-full w-full object-cover ${
                (completed && matchState === 'low_light') || (matchState === 'scanning' && simulateLowLight)
                  ? 'brightness-50 contrast-75'
                  : ''
              }`}
            />
          )}

          {/* Briefly frozen actual captured frame for verdict overlay */}
          {showSnapshot && (
            <img
              src={snapshotUrl}
              alt="Temporary verification snapshot in RAM"
              className={`h-full w-full object-cover ${
                completed && matchState === 'low_light' ? 'brightness-50 contrast-75' : ''
              }`}
            />
          )}

          {/* Clean Neutral Post-Purge Card (selfie flow after RAM wipe) */}
          {showPurgedCard && <PurgedResultPlaceholder matchState={matchState} />}

          {/* Clean Idle Placeholder (no overlapping guide box or fake badge) */}
          {!showLiveVideoReady && !showSelfieReady && !showSnapshot && !showPurgedCard && (
            <IdlePlaceholder />
          )}

          {/* Low-light tint overlay only on an active frame */}
          {showFaceGuide &&
            ((completed && matchState === 'low_light') || (matchState === 'scanning' && simulateLowLight)) && (
              <div className="pointer-events-none absolute inset-0 bg-amber-950/30" />
            )}

          {/* Face-guide rectangle ONLY when a real video stream, loaded selfie, or frozen snapshot is displayed */}
          {showFaceGuide && (
            <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
              <div className={`relative h-[168px] w-[144px] rounded-2xl border-2 transition-colors duration-200 ${frameBorderClass}`}>
                {(matchState === 'scanning' || completed) && <CornerBrackets colorClass={bracketColor} />}
                {matchState === 'scanning' && (
                  <motion.div
                    initial={{ top: '8%' }}
                    animate={{ top: ['8%', '88%', '8%'] }}
                    transition={{ duration: 1.15, repeat: Infinity, ease: 'easeInOut' }}
                    className="absolute inset-x-2 h-[2px] rounded-full bg-emerald-400 shadow-[0_0_8px_rgba(52,211,153,0.85)]"
                  />
                )}
              </div>
            </div>
          )}

          {/* Live Stage Pill */}
          {matchState === 'scanning' && (
            <div className="absolute inset-x-3 bottom-3 space-y-1.5 rounded-xl bg-[#0B3423]/92 px-3 py-2 text-white backdrop-blur-sm">
              <div className="flex items-center justify-between text-[11px] font-semibold">
                <span>{scanLabel}</span>
                <span className="tabular-nums text-[#C8DBD1]">{scanProgress}%</span>
              </div>
              <div className="h-1 w-full overflow-hidden rounded-full bg-white/20">
                <div
                  className="h-full rounded-full bg-emerald-300 transition-all duration-500"
                  style={{ width: `${scanProgress}%` }}
                />
              </div>
            </div>
          )}

          {/* Verdict Pill top-left — strictly hidden in idle state; shown only after a real scan completes */}
          {completed && (
            <div className="pointer-events-none absolute left-3 top-3">
              <span
                className={`rounded-full px-2.5 py-1 text-[10px] font-extrabold uppercase tracking-wide shadow-sm ${
                  matchState === 'match'
                    ? 'bg-emerald-600 text-white'
                    : matchState === 'mismatch'
                      ? 'bg-red-600 text-white'
                      : 'bg-amber-500 text-white'
                }`}
              >
                {matchState === 'match'
                  ? 'Match Verified'
                  : matchState === 'mismatch'
                    ? 'Liveness Failed'
                    : 'Low Confidence'}
              </span>
            </div>
          )}

          {/* Sampled Brightness Readout (only during or after a real scan) */}
          {avgBrightness !== null && (matchState === 'scanning' || completed) && (
            <div className="pointer-events-none absolute right-3 top-3 rounded-full bg-black/55 px-2.5 py-0.5 text-[10px] font-semibold tabular-nums text-white">
              Avg luma: {avgBrightness}/255
            </div>
          )}
        </div>

        {/* Human-readable camera error banner with exact error name & message */}
        {cameraError && (
          <div className="flex items-start gap-2 rounded-xl border border-amber-300/80 bg-amber-50 px-3 py-2.5 text-xs leading-relaxed text-amber-950 dark:border-amber-800/70 dark:bg-amber-950/35 dark:text-amber-200">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-700 dark:text-amber-400" />
            <div className="min-w-0 space-y-1">
              <p>{cameraError}</p>
              {cameraErrorDetail && (
                <p className="break-words rounded-md bg-amber-100/80 px-2 py-1 font-mono text-[11px] font-semibold text-amber-900 dark:bg-amber-900/40 dark:text-amber-100">
                  {cameraErrorDetail}
                </p>
              )}
            </div>
          </div>
        )}

        {/* Camera & Selfie Capture Buttons */}
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          <button
            type="button"
            onClick={handleOpenLiveCamera}
            disabled={matchState === 'scanning'}
            className="inline-flex items-center justify-center gap-2 rounded-full border border-[#0B3423]/25 bg-white px-4 py-2 text-xs font-bold text-[#0B3423] transition hover:bg-[#F1F5F2] disabled:opacity-50 dark:border-charcoal-600 dark:bg-charcoal-800 dark:text-cream-100 dark:hover:bg-charcoal-700"
          >
            <Camera className="h-3.5 w-3.5" />
            {cameraActive ? 'Restart Live Camera' : 'Open Live Camera'}
          </button>
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            disabled={matchState === 'scanning'}
            className="inline-flex items-center justify-center gap-2 rounded-full border border-[#D6D3C8] bg-white px-4 py-2 text-xs font-semibold text-charcoal-700 transition hover:bg-[#F3F2EC] disabled:opacity-50 dark:border-charcoal-600 dark:bg-charcoal-800 dark:text-sage-200 dark:hover:bg-charcoal-700"
          >
            <Upload className="h-3.5 w-3.5" />
            Take / Upload Selfie
          </button>
        </div>

        {/* Liveness Status Chip — only after a real frame was scanned */}
        {completed && matchState === 'match' && (
          <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-bold text-emerald-800 dark:border-emerald-900/60 dark:bg-emerald-950/40 dark:text-emerald-200">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            Liveness: Real Person ✓
          </div>
        )}
        {completed && matchState === 'mismatch' && (
          <div className="flex items-center gap-2 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs font-bold text-red-800 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-200">
            <ShieldAlert className="h-4 w-4 shrink-0" />
            Liveness Failed — Photo/Video Suspected
          </div>
        )}
        {completed && matchState === 'low_light' && (
          <div className="flex items-center gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs font-bold text-amber-900 dark:border-amber-900/60 dark:bg-amber-950/40 dark:text-amber-200">
            <AlertTriangle className="h-4 w-4 shrink-0" />
            Low Confidence — Dim Lighting / Retry or Use Backup ID
          </div>
        )}

        {/* RAM Purge Confirmation Bar — only after a real frame was scanned & cleared */}
        {completed && ramCleared && (
          <div className="flex items-center gap-2 rounded-xl border border-[#D8E2DC] bg-[#F1F5F2] px-3 py-2 text-[11px] font-semibold text-[#0B3423] dark:border-charcoal-700 dark:bg-charcoal-800 dark:text-sage-200">
            <Trash2 className="h-3.5 w-3.5 shrink-0" />
            Frame matched in RAM · Image &amp; canvas buffer cleared (0 bytes stored)
          </div>
        )}

        {/* Run Match + Reset */}
        <div className="space-y-1.5">
          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              disabled={runDisabled}
              onClick={handleRunLiveMatch}
              className="inline-flex flex-1 items-center justify-center gap-2 rounded-full bg-[#0B3423] px-5 py-2.5 text-xs font-bold text-white transition hover:bg-[#134631] disabled:cursor-not-allowed disabled:bg-[#C8CEC9] disabled:text-charcoal-600 dark:bg-marigold-400 dark:text-charcoal-950 dark:hover:bg-marigold-300 dark:disabled:bg-charcoal-700 dark:disabled:text-sage-400"
            >
              <ScanFace className="h-4 w-4" />
              {matchState === 'scanning'
                ? 'Scanning in RAM...'
                : completed && matchState === 'low_light'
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
          {!hasRealFrame && matchState !== 'scanning' && (
            <p className="text-[11px] font-medium text-charcoal-500 dark:text-sage-300/80">
              Capture a live camera frame or upload a selfie to run the match.
            </p>
          )}
        </div>
      </div>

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
