import React, { useId } from 'react';
import { formatSpeed } from '../utils';
import { useI18n } from '../i18n';

interface SpeedGraphProps {
  data: number[];
  height?: number;
  maxPoints?: number;
  isActive?: boolean;
}

export const SpeedGraph: React.FC<SpeedGraphProps> = ({
  data,
  height = 76,
  maxPoints = 30,
  isActive,
}) => {
  const { t, language } = useI18n();
  const uid = useId();
  const strokeGradId = `${uid}-speed-stroke`;
  const areaGradId = `${uid}-speed-area`;

  const points = data.slice(-maxPoints);
  const maxVal = Math.max(...points, 1024 * 1024);

  const width = 360;
  const h = height;
  const padTop = 8;
  const padBottom = 5;
  const usableH = Math.max(10, h - padTop - padBottom);

  const xyPoints = points.map((val, idx) => {
    const x = points.length <= 1 ? 0 : (idx / (points.length - 1)) * width;
    const clamped = Math.min(1, Math.max(0, val / maxVal));
    const y = h - padBottom - clamped * usableH;
    return { x, y };
  });

  const coords = xyPoints.map((pt) => `${pt.x.toFixed(1)},${pt.y.toFixed(1)}`);
  const pathData = coords.length > 0 ? `M ${coords.join(' L ')}` : '';
  const areaData =
    coords.length > 0
      ? `M 0,${h} L ${coords.join(' L ')} L ${xyPoints[xyPoints.length - 1].x.toFixed(1)},${h} Z`
      : '';

  const currentSpeed = points[points.length - 1] || 0;
  const liveActive = isActive !== undefined ? isActive : currentSpeed > 0;
  const lastPoint = xyPoints.length > 0 ? xyPoints[xyPoints.length - 1] : null;

  return (
    <div className="octoheft-subcard relative w-full overflow-hidden rounded-xl bg-slate-50/90 dark:bg-slate-800/85 border border-slate-200/90 dark:border-white/[0.08] p-3">
      <div className="flex items-center justify-between mb-1.5">
        <span className="text-[10.5px] font-semibold uppercase tracking-[0.08em] text-slate-500 dark:text-slate-400">
          {t('speedGraph.title')}
        </span>
        <span className="accent-neon inline-block min-w-[84px] text-end text-sm font-bold font-sans tabular-nums">
          {formatSpeed(currentSpeed, language)}
        </span>
      </div>

      <div className="relative w-full" style={{ height: `${h}px` }}>
        <svg
          viewBox={`0 0 ${width} ${h}`}
          className="w-full h-full overflow-visible text-slate-900 dark:text-white"
          preserveAspectRatio="none"
          aria-hidden="true"
        >
          <defs>
            <linearGradient id={strokeGradId} x1="0" y1="0" x2="1" y2="0">
              <stop offset="0%" stopColor="var(--accent-start)" />
              <stop offset="50%" stopColor="var(--accent-mid)" />
              <stop offset="100%" stopColor="var(--accent-end)" />
            </linearGradient>
            <linearGradient id={areaGradId} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="var(--accent-mid)" stopOpacity="0.35" />
              <stop offset="58%" stopColor="var(--accent-end)" stopOpacity="0.11" />
              <stop offset="100%" stopColor="var(--accent-end)" stopOpacity="0" />
            </linearGradient>
          </defs>

          {/* Ultra-discreet horizontal reference gridlines */}
          <line
            x1="0"
            y1={(h * 0.25).toFixed(1)}
            x2={width}
            y2={(h * 0.25).toFixed(1)}
            stroke="currentColor"
            strokeOpacity="0.07"
            strokeWidth="1"
            vectorEffect="non-scaling-stroke"
          />
          <line
            x1="0"
            y1={(h * 0.5).toFixed(1)}
            x2={width}
            y2={(h * 0.5).toFixed(1)}
            stroke="currentColor"
            strokeOpacity="0.07"
            strokeWidth="1"
            vectorEffect="non-scaling-stroke"
          />
          <line
            x1="0"
            y1={(h * 0.75).toFixed(1)}
            x2={width}
            y2={(h * 0.75).toFixed(1)}
            stroke="currentColor"
            strokeOpacity="0.07"
            strokeWidth="1"
            vectorEffect="non-scaling-stroke"
          />

          {areaData && <path d={areaData} fill={`url(#${areaGradId})`} />}
          {pathData && (
            <path
              d={pathData}
              fill="none"
              stroke={`url(#${strokeGradId})`}
              strokeWidth="2.2"
              strokeLinecap="round"
              strokeLinejoin="round"
              vectorEffect="non-scaling-stroke"
            />
          )}
        </svg>

        {/* Glowing pulsing tip dot rendered cleanly in true aspect ratio only when downloading */}
        {liveActive && lastPoint && (
          <span
            aria-hidden="true"
            style={{
              left: `${(lastPoint.x / width) * 100}%`,
              top: `${(lastPoint.y / h) * 100}%`,
            }}
            className="pointer-events-none absolute -translate-x-1/2 -translate-y-1/2 flex h-3 w-3 items-center justify-center"
          >
            <span
              className="octoheft-speed-dot-ping absolute inline-flex h-full w-full rounded-full"
              style={{ backgroundColor: 'var(--accent-end)' }}
            />
            <span
              className="relative inline-flex h-2 w-2 rounded-full ring-2 ring-white/80 dark:ring-black/70"
              style={{
                background: 'var(--accent-gradient)',
                boxShadow: '0 0 10px rgba(var(--accent-rgb), 0.9)',
              }}
            />
          </span>
        )}
      </div>

      <div className="flex justify-between items-center text-[10.5px] text-slate-500 dark:text-slate-400 font-sans tabular-nums mt-1.5">
        <span>{t('speedGraph.thirtySecAgo')}</span>
        <span className="tabular-nums">
          {t('speedGraph.peak', { speed: formatSpeed(maxVal, language) })}
        </span>
        <span>{t('speedGraph.now')}</span>
      </div>
    </div>
  );
};
