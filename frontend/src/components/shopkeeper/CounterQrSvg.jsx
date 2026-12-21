import React, { useEffect, useMemo, useState } from 'react';
import { RefreshCw } from 'lucide-react';

const GRID_SIZE = 21;

function hashString(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i += 1) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function buildQrMatrix(seedStr) {
  const matrix = Array.from({ length: GRID_SIZE }, () => Array(GRID_SIZE).fill(false));
  const reserved = Array.from({ length: GRID_SIZE }, () => Array(GRID_SIZE).fill(false));

  const placeFinder = (r0, c0) => {
    for (let r = -1; r <= 7; r += 1) {
      for (let c = -1; c <= 7; c += 1) {
        const rr = r0 + r;
        const cc = c0 + c;
        if (rr < 0 || rr >= GRID_SIZE || cc < 0 || cc >= GRID_SIZE) continue;
        reserved[rr][cc] = true;
        if (r === -1 || r === 7 || c === -1 || c === 7) {
          matrix[rr][cc] = false;
        } else {
          const outer = r === 0 || r === 6 || c === 0 || c === 6;
          const inner = r >= 2 && r <= 4 && c >= 2 && c <= 4;
          matrix[rr][cc] = outer || inner;
        }
      }
    }
  };

  placeFinder(0, 0);
  placeFinder(0, GRID_SIZE - 7);
  placeFinder(GRID_SIZE - 7, 0);

  for (let i = 8; i < GRID_SIZE - 8; i += 1) {
    reserved[6][i] = true;
    matrix[6][i] = i % 2 === 0;
    reserved[i][6] = true;
    matrix[i][6] = i % 2 === 0;
  }

  let s = hashString(seedStr) || 1;
  const nextBit = () => {
    s ^= s << 13;
    s ^= s >>> 17;
    s ^= s << 5;
    return ((s >>> 0) % 100) < 52;
  };

  for (let r = 0; r < GRID_SIZE; r += 1) {
    for (let c = 0; c < GRID_SIZE; c += 1) {
      if (!reserved[r][c]) {
        matrix[r][c] = nextBit();
      }
    }
  }
  return matrix;
}

export function CounterQrSvg({ terminalId = 'TRM-IND-01', approved = false }) {
  const [secondsLeft, setSecondsLeft] = useState(60);
  const [epoch, setEpoch] = useState(() => Math.floor(Date.now() / 60000));

  useEffect(() => {
    const id = setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          setEpoch((e) => e + 1);
          return 60;
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(id);
  }, []);

  const matrix = useMemo(
    () => buildQrMatrix(`${terminalId}-OVSE-NONCE-${epoch}`),
    [terminalId, epoch]
  );

  const handleRefresh = () => {
    setEpoch((e) => e + 1);
    setSecondsLeft(60);
  };

  const progress = (secondsLeft / 60) * 100;

  return (
    <div className="flex flex-col items-center gap-3 rounded-xl border border-[#E5E3DA] bg-[#FAF9F5] p-4 dark:border-charcoal-700 dark:bg-charcoal-900/70">
      <div className="relative rounded-xl border border-[#E5E3DA] bg-white p-3 shadow-sm dark:border-charcoal-600">
        <svg
          width="156"
          height="156"
          viewBox={`-1 -1 ${GRID_SIZE + 2} ${GRID_SIZE + 2}`}
          role="img"
          aria-label="Mock rotating OVSE counter QR code"
          className={`transition-opacity ${approved ? 'opacity-40' : 'opacity-100'}`}
        >
          <rect x="-1" y="-1" width={GRID_SIZE + 2} height={GRID_SIZE + 2} fill="#FFFFFF" />
          {matrix.map((row, r) =>
            row.map((filled, c) =>
              filled ? (
                <rect
                  key={`${r}-${c}`}
                  x={c}
                  y={r}
                  width="1"
                  height="1"
                  fill="#0B3423"
                />
              ) : null
            )
          )}
        </svg>
        {approved && (
          <div className="absolute inset-0 flex items-center justify-center rounded-xl bg-white/75 backdrop-blur-[1px]">
            <span className="rounded-full bg-[#0B3423] px-3 py-1 text-[11px] font-bold text-white">
              Presentation Received
            </span>
          </div>
        )}
      </div>

      <div className="w-full max-w-[200px] space-y-1.5">
        <div className="flex items-center justify-between text-[11px] font-semibold text-charcoal-600 dark:text-sage-300">
          <span className="tabular-nums">Refreshes in {secondsLeft}s</span>
          <button
            type="button"
            onClick={handleRefresh}
            className="inline-flex items-center gap-1 text-[#0B3423] hover:underline dark:text-marigold-300"
            title="Rotate counter QR nonce"
          >
            <RefreshCw className="h-3 w-3" />
            Rotate
          </button>
        </div>
        <div className="h-1 w-full overflow-hidden rounded-full bg-[#E5E3DA] dark:bg-charcoal-700">
          <div
            className="h-full rounded-full bg-[#0B3423] transition-all duration-1000 dark:bg-marigold-400"
            style={{ width: `${progress}%` }}
          />
        </div>
      </div>
    </div>
  );
}
