import React, { useEffect, useId, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  X,
  FolderArchive,
  Terminal,
  Video,
  FileText,
  Music,
  File,
  Play,
  Pause,
  Trash2,
  ExternalLink,
  Folder,
  Copy,
  Check,
  Activity,
  CheckCircle2,
  AlertCircle,
  Clock,
  Shield,
} from 'lucide-react';
import { DownloadTask } from '../types';
import { formatBytes, formatEta, formatSpeed } from '../utils';
import { getFileTypeBadgeStyle, FileBadgeKind } from '../utils/fileTypeBadge';
import { useI18n } from '../i18n';
import { useToast } from '../context/ToastContext';

interface DownloadInspectorDrawerProps {
  task: DownloadTask | null;
  onClose: () => void;
  onPause: (id: string) => void;
  onResume: (id: string) => void;
  onDelete: (id: string) => void;
  onOpenFile: (path: string) => void;
  onOpenFolder: (path: string) => void;
  onOpenAdvancedModal?: (id: string) => void;
}

const MAX_SPEED_SAMPLES = 30;

function renderDrawerIcon(kind: FileBadgeKind, iconClass: string) {
  const cls = `h-4 w-4 ${iconClass}`;
  switch (kind) {
    case 'archive':
      return <FolderArchive className={cls} aria-hidden="true" />;
    case 'program':
      return <Terminal className={cls} aria-hidden="true" />;
    case 'video':
      return <Video className={cls} aria-hidden="true" />;
    case 'document':
      return <FileText className={cls} aria-hidden="true" />;
    case 'audio':
      return <Music className={cls} aria-hidden="true" />;
    default:
      return <File className={cls} aria-hidden="true" />;
  }
}

export const DownloadInspectorDrawer: React.FC<DownloadInspectorDrawerProps> = ({
  task,
  onClose,
  onPause,
  onResume,
  onDelete,
  onOpenFile,
  onOpenFolder,
  onOpenAdvancedModal,
}) => {
  const { t, language } = useI18n();
  const { toast } = useToast();
  const gradientId = useId();
  const strokeGradientId = `${gradientId}-stroke`;
  const [speedHistory, setSpeedHistory] = useState<number[]>([]);
  const [copiedUrl, setCopiedUrl] = useState(false);

  const taskId = task?.id ?? null;
  const taskSpeed = task?.speed ?? 0;
  const taskDownloaded = task?.downloaded_bytes ?? 0;
  const taskStatus = task?.status ?? 'queued';

  // Reset rolling speed history whenever a different task is inspected
  useEffect(() => {
    setCopiedUrl(false);
    if (!taskId) {
      setSpeedHistory([]);
      return;
    }
    setSpeedHistory(taskStatus === 'downloading' && taskSpeed > 0 ? [taskSpeed] : []);
  }, [taskId]);

  // Append speed samples while active download ticks
  useEffect(() => {
    if (!taskId || taskStatus !== 'downloading') return;
    setSpeedHistory((prev) => {
      const next = [...prev, Math.max(0, taskSpeed)];
      if (next.length > MAX_SPEED_SAMPLES) {
        return next.slice(-MAX_SPEED_SAMPLES);
      }
      return next;
    });
  }, [taskId, taskStatus, taskSpeed, taskDownloaded]);

  // Close on Escape
  useEffect(() => {
    if (!taskId) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [taskId, onClose]);

  const sparkline = useMemo(() => {
    const width = 340;
    const height = 84;
    const padY = 8;
    const samples = speedHistory.length >= 2 ? speedHistory : [];
    if (samples.length < 2) {
      return {
        width,
        height,
        linePath: '',
        areaPath: '',
        peak: taskSpeed,
      };
    }

    const peak = Math.max(...samples, 1);
    const stepX = width / Math.max(1, samples.length - 1);
    const points = samples.map((val, idx) => {
      const x = idx * stepX;
      const ratio = Math.min(1, Math.max(0, val / peak));
      const y = height - padY - ratio * (height - padY * 2);
      return { x, y };
    });

    const linePath = points
      .map((pt, i) => `${i === 0 ? 'M' : 'L'}${pt.x.toFixed(1)},${pt.y.toFixed(1)}`)
      .join(' ');

    const areaPath = `${linePath} L${width},${height} L0,${height} Z`;

    return { width, height, linePath, areaPath, peak };
  }, [speedHistory, taskSpeed]);

  if (!task || typeof document === 'undefined') return null;

  const segments = Array.isArray(task.segments) ? task.segments : [];
  const percent =
    task.total_size > 0
      ? Math.min(100, Math.floor((task.downloaded_bytes / task.total_size) * 100))
      : task.status === 'completed'
        ? 100
        : 0;
  const isCompleted = task.status === 'completed';
  const isDownloading = task.status === 'downloading';
  const hasSavePath = Boolean(task.save_path && task.save_path.trim());
  const badgeStyle = getFileTypeBadgeStyle(task.file_name, task.category);

  const handleCopyUrl = async () => {
    if (!task.url) return;
    try {
      await navigator.clipboard.writeText(task.url);
      setCopiedUrl(true);
      toast.success(t('toast.urlCopied'), task.url);
      window.setTimeout(() => setCopiedUrl(false), 1600);
    } catch (err) {
      console.error('Failed to copy URL:', err);
      toast.error(t('toast.urlCopyFailed'));
    }
  };

  const renderStatusPill = () => {
    switch (task.status) {
      case 'downloading':
        return (
          <span
            data-status="downloading"
            className="octoheft-accent-pill inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-semibold border"
          >
            <span className="relative flex h-2 w-2 shrink-0" aria-hidden="true">
              <span className="octoheft-accent-bar absolute inline-flex h-full w-full rounded-full opacity-75 animate-ping motion-reduce:animate-none" />
              <span className="octoheft-accent-bar relative inline-flex h-2 w-2 rounded-full" />
            </span>
            <span>{t('status.downloading')}</span>
          </span>
        );
      case 'connecting':
        return (
          <span
            data-status="connecting"
            className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-cyan-50 dark:bg-cyan-950/80 text-cyan-700 dark:text-cyan-300 border border-cyan-200 dark:border-cyan-500/40"
          >
            <Clock className="h-3 w-3 animate-spin shrink-0" />
            <span>{t('status.connecting')}</span>
          </span>
        );
      case 'completed':
        return (
          <span
            data-status="completed"
            className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-50 dark:bg-emerald-950/70 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-500/40"
          >
            <CheckCircle2 className="h-3 w-3 shrink-0" />
            <span>{t('status.completed')}</span>
          </span>
        );
      case 'paused':
        return (
          <span
            data-status="paused"
            className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-amber-50 dark:bg-amber-950/70 text-amber-800 dark:text-amber-300 border border-amber-200 dark:border-amber-500/40"
          >
            <Pause className="h-3 w-3 shrink-0" />
            <span>{t('status.paused')}</span>
          </span>
        );
      case 'error':
        return (
          <span
            data-status="error"
            className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-rose-50 dark:bg-rose-950/70 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-500/40"
          >
            <AlertCircle className="h-3 w-3 shrink-0" />
            <span>{t('status.error')}</span>
          </span>
        );
      default:
        return (
          <span
            data-status={task.status}
            className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-medium bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700"
          >
            <span>{t('status.queued')}</span>
          </span>
        );
    }
  };

  return createPortal(
    <div className="fixed inset-0 z-40">
      {/* Dimmed Backdrop */}
      <div
        aria-hidden="true"
        onClick={onClose}
        className="fixed inset-0 bg-slate-950/35 dark:bg-black/50 backdrop-blur-[2px] transition-opacity duration-150"
      />

      {/* Slide-over Panel */}
      <aside
        role="dialog"
        aria-modal="true"
        aria-labelledby="inspector-drawer-title"
        className="octoheft-drawer-surface fixed inset-y-0 right-0 z-40 flex w-[380px] sm:w-[420px] max-w-[100vw] flex-col border-l backdrop-blur-2xl text-slate-900 dark:text-slate-100"
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-3 px-5 py-4 border-b border-slate-200/80 dark:border-white/[0.08]">
          <div className="flex items-start gap-3 min-w-0">
            <div
              className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border ${badgeStyle.containerClass}`}
            >
              {renderDrawerIcon(badgeStyle.kind, badgeStyle.iconClass)}
            </div>
            <div className="min-w-0">
              <div className="text-display-gradient text-[11px] uppercase tracking-[0.06em] mb-0.5">
                {t('contextMenu.details')}
              </div>
              <h2
                id="inspector-drawer-title"
                className="text-sm font-sans font-semibold tracking-[-0.01em] antialiased text-slate-900 dark:text-slate-100 break-words line-clamp-2"
                title={task.file_name}
              >
                {task.file_name || 'download.bin'}
              </h2>
              <div className="mt-1.5 flex items-center gap-2">
                {renderStatusPill()}
                <span className="text-[11px] font-sans font-medium tabular-nums text-slate-500 dark:text-slate-400">
                  {percent}%
                </span>
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label={t('common.close')}
            title={t('common.close')}
            className="rounded-lg p-1.5 text-slate-500 dark:text-slate-400 hover:bg-slate-200/70 dark:hover:bg-white/10 hover:text-slate-900 dark:hover:text-white transition-all duration-150 active:scale-[0.98] shrink-0"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 min-h-0 overflow-y-auto px-5 py-4 space-y-4">
          {/* Live SVG Speed Sparkline */}
          <section className="octoheft-subcard rounded-xl border border-slate-200/80 dark:border-white/[0.08] p-3.5 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-[0.08em] text-slate-500 dark:text-slate-400">
                <Activity className="h-3.5 w-3.5 octoheft-accent-primary" aria-hidden="true" />
                <span>{t('inspector.liveSpeed')}</span>
              </div>
              <div className="flex items-center gap-2 font-sans tabular-nums text-[11px]">
                <span className={isDownloading ? 'accent-neon font-semibold' : 'text-slate-500 dark:text-slate-400'}>
                  {isDownloading ? formatSpeed(task.speed, language) : '--'}
                </span>
                {sparkline.peak > 0 && isDownloading && (
                  <span className="text-[10px] text-slate-400 dark:text-slate-500">
                    {t('speedGraph.peak', { speed: formatSpeed(sparkline.peak, language) })}
                  </span>
                )}
              </div>
            </div>

            <div className="relative h-[84px] w-full overflow-hidden rounded-lg bg-slate-100/80 dark:bg-black/25 border border-slate-200/70 dark:border-white/[0.06]">
              {isDownloading && sparkline.linePath ? (
                <svg
                  viewBox={`0 0 ${sparkline.width} ${sparkline.height}`}
                  preserveAspectRatio="none"
                  className="h-full w-full block"
                  aria-label={t('inspector.liveSpeed')}
                >
                  <defs>
                    <linearGradient id={strokeGradientId} x1="0" y1="0" x2="1" y2="0">
                      <stop offset="0%" stopColor="var(--accent-start)" />
                      <stop offset="50%" stopColor="var(--accent-mid)" />
                      <stop offset="100%" stopColor="var(--accent-end)" />
                    </linearGradient>
                    <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="var(--accent-mid)" stopOpacity="0.32" />
                      <stop offset="100%" stopColor="var(--accent-end)" stopOpacity="0.02" />
                    </linearGradient>
                  </defs>
                  <path d={sparkline.areaPath} fill={`url(#${gradientId})`} />
                  <path
                    d={sparkline.linePath}
                    fill="none"
                    stroke={`url(#${strokeGradientId})`}
                    strokeWidth="2.2"
                    strokeLinejoin="round"
                    strokeLinecap="round"
                  />
                </svg>
              ) : (
                <div className="flex h-full w-full flex-col items-center justify-center text-center px-3">
                  <div className="h-px w-4/5 bg-slate-300/70 dark:bg-white/10 mb-2" />
                  <span className="text-[11px] font-sans text-slate-400 dark:text-slate-500">
                    {isDownloading
                      ? t('inspector.collectingSamples')
                      : isCompleted
                        ? t('inspector.transferComplete')
                        : t('inspector.transferIdle')}
                  </span>
                </div>
              )}
            </div>
          </section>

          {/* Enlarged Segments ("8 chunks") Breakdown */}
          <section className="octoheft-subcard rounded-xl border border-slate-200/80 dark:border-white/[0.08] p-3.5 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[10px] font-bold uppercase tracking-[0.08em] text-slate-500 dark:text-slate-400">
                {t('inspector.segmentsTitle')}
              </span>
              <span className="text-[11px] font-sans tabular-nums text-slate-600 dark:text-slate-300">
                {segments.length > 1
                  ? t('table.chunksCount', { count: segments.length })
                  : t('table.singleStream')}{' '}
                · <strong className="text-slate-900 dark:text-slate-100">{percent}%</strong>
              </span>
            </div>

            {/* Master Segmented Bar */}
            <div
              className={`h-3 w-full bg-slate-200 dark:bg-slate-800 rounded-full overflow-hidden flex gap-[2px] p-[2px] ${
                isDownloading ? 'octoheft-progress-active-track' : ''
              }`}
            >
              {segments.length > 1 ? (
                segments.map((seg, sIdx) => {
                  const segSpan = seg.end_byte - seg.start_byte + 1;
                  const total = task.total_size > 0 ? task.total_size : 1;
                  const segWidthPct = (segSpan / total) * 100;
                  const segDonePct =
                    segSpan > 0
                      ? Math.min(100, Math.max(0, (seg.downloaded / segSpan) * 100))
                      : 0;
                  const segActive = isDownloading && seg.status !== 'completed';

                  return (
                    <div
                      key={seg.id}
                      style={{ width: `${segWidthPct}%` }}
                      className="h-full bg-slate-100 dark:bg-slate-700/80 rounded-full overflow-hidden relative"
                    >
                      <div
                        style={{ width: `${segDonePct}%` }}
                        className={`h-full ${
                          seg.status === 'completed'
                            ? 'bg-emerald-500'
                            : sIdx % 2 === 0
                              ? 'octoheft-accent-bar'
                              : 'octoheft-accent-bar-alt'
                        } ${segActive ? 'octoheft-chunk-shimmer' : ''}`}
                      />
                    </div>
                  );
                })
              ) : (
                <div
                  style={{ width: `${percent}%` }}
                  className={`h-full rounded-full transition-all ${
                    isCompleted ? 'bg-emerald-500' : 'octoheft-accent-bar'
                  } ${isDownloading ? 'octoheft-chunk-shimmer' : ''}`}
                />
              )}
            </div>

            {/* Per-Chunk Mini Grid */}
            {segments.length > 1 && (
              <div className="grid grid-cols-2 gap-2 pt-1">
                {segments.map((seg, idx) => {
                  const span = seg.end_byte - seg.start_byte + 1;
                  const pct =
                    span > 0
                      ? Math.min(100, Math.max(0, Math.round((seg.downloaded / span) * 100)))
                      : seg.status === 'completed'
                        ? 100
                        : 0;
                  const segDone = seg.status === 'completed';

                  return (
                    <div
                      key={seg.id}
                      className="rounded-lg border border-slate-200/70 dark:border-white/[0.06] bg-white/70 dark:bg-black/20 px-2.5 py-1.5 space-y-1"
                    >
                      <div className="flex items-center justify-between text-[10px] font-sans tabular-nums">
                        <span className="text-slate-500 dark:text-slate-400">
                          {t('detailModal.connLabel', { id: idx + 1 })}
                        </span>
                        <span
                          className={
                            segDone
                              ? 'text-emerald-600 dark:text-emerald-400 font-semibold'
                              : 'text-slate-700 dark:text-slate-200 font-semibold'
                          }
                        >
                          {pct}%
                        </span>
                      </div>
                      <div className="h-1.5 w-full rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                        <div
                          style={{ width: `${pct}%` }}
                          className={`h-full rounded-full ${
                            segDone ? 'bg-emerald-500' : 'octoheft-accent-bar'
                          } ${isDownloading && !segDone ? 'octoheft-chunk-shimmer' : ''}`}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          {/* Key Metadata Grid */}
          <section className="octoheft-subcard rounded-xl border border-slate-200/80 dark:border-white/[0.08] p-3.5 space-y-3">
            <span className="block text-[10px] font-bold uppercase tracking-[0.08em] text-slate-500 dark:text-slate-400">
              {t('inspector.metadataTitle')}
            </span>

            <dl className="grid grid-cols-2 gap-2.5 text-xs">
              <div className="rounded-lg bg-white/70 dark:bg-black/20 border border-slate-200/70 dark:border-white/[0.05] px-2.5 py-2">
                <dt className="text-[10px] uppercase tracking-[0.06em] text-slate-500 dark:text-slate-400">
                  {t('table.colSize')}
                </dt>
                <dd className="mt-0.5 font-sans tabular-nums font-semibold text-slate-800 dark:text-slate-100">
                  {formatBytes(task.downloaded_bytes, 1, language)}
                  {task.total_size > 0 && (
                    <span className="text-slate-400 dark:text-slate-500 font-normal">
                      {' / '}
                      {formatBytes(task.total_size, 1, language)}
                    </span>
                  )}
                </dd>
              </div>

              <div className="rounded-lg bg-white/70 dark:bg-black/20 border border-slate-200/70 dark:border-white/[0.05] px-2.5 py-2">
                <dt className="text-[10px] uppercase tracking-[0.06em] text-slate-500 dark:text-slate-400">
                  {t('table.colEta')}
                </dt>
                <dd className="mt-0.5 font-sans tabular-nums font-semibold text-slate-800 dark:text-slate-100">
                  {isDownloading ? formatEta(task.eta_seconds) : '--'}
                </dd>
              </div>

              <div className="rounded-lg bg-white/70 dark:bg-black/20 border border-slate-200/70 dark:border-white/[0.05] px-2.5 py-2">
                <dt className="text-[10px] uppercase tracking-[0.06em] text-slate-500 dark:text-slate-400">
                  {t('inspector.category')}
                </dt>
                <dd className="mt-0.5 font-sans font-medium text-slate-800 dark:text-slate-100 capitalize">
                  {task.category || 'other'}
                </dd>
              </div>

              <div className="rounded-lg bg-white/70 dark:bg-black/20 border border-slate-200/70 dark:border-white/[0.05] px-2.5 py-2">
                <dt className="text-[10px] uppercase tracking-[0.06em] text-slate-500 dark:text-slate-400">
                  {t('detailModal.parallelStreams')}
                </dt>
                <dd className="mt-0.5 font-sans tabular-nums font-medium text-slate-800 dark:text-slate-100">
                  {t('detailModal.connectionsCount', { count: task.connections || 1 })}
                </dd>
              </div>
            </dl>

            {/* Source URL + 1-click Copy */}
            {task.url && (
              <div className="space-y-1">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[10px] font-semibold uppercase tracking-[0.06em] text-slate-500 dark:text-slate-400">
                    {t('inspector.sourceUrl')}
                  </span>
                  <button
                    type="button"
                    onClick={handleCopyUrl}
                    className="inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[11px] font-medium octoheft-accent-pill border transition-all duration-150 active:scale-[0.98]"
                  >
                    {copiedUrl ? (
                      <>
                        <Check className="h-3 w-3" aria-hidden="true" />
                        <span>{t('detailModal.copied')}</span>
                      </>
                    ) : (
                      <>
                        <Copy className="h-3 w-3" aria-hidden="true" />
                        <span>{t('detailModal.copy')}</span>
                      </>
                    )}
                  </button>
                </div>
                <div
                  dir="ltr"
                  className="rounded-lg bg-white/70 dark:bg-black/25 border border-slate-200/70 dark:border-white/[0.06] px-2.5 py-2 font-sans text-xs text-slate-600 dark:text-slate-300 break-all select-text"
                >
                  {task.url}
                </div>
              </div>
            )}

            {/* Save Path */}
            {hasSavePath && (
              <div className="space-y-1">
                <span className="block text-[10px] font-semibold uppercase tracking-[0.06em] text-slate-500 dark:text-slate-400">
                  {t('detailModal.saveLocation')}
                </span>
                <div
                  dir="ltr"
                  className="rounded-lg bg-white/70 dark:bg-black/25 border border-slate-200/70 dark:border-white/[0.06] px-2.5 py-2 font-mono text-[11px] text-slate-700 dark:text-slate-300 break-all select-text"
                >
                  {task.save_path}
                </div>
              </div>
            )}

            {/* Error Message if any */}
            {task.error_message && (
              <div className="rounded-lg border border-rose-300/60 dark:border-rose-500/30 bg-rose-50 dark:bg-rose-950/50 px-3 py-2 text-[11px] font-mono text-rose-700 dark:text-rose-300 break-words">
                {task.error_message}
              </div>
            )}

            {/* Link to Full Integrity / Defender Dialog */}
            {onOpenAdvancedModal && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenAdvancedModal(task.id);
                }}
                className="w-full flex items-center justify-center gap-1.5 rounded-lg border border-slate-200/90 dark:border-white/[0.08] bg-white/70 dark:bg-white/[0.03] hover:bg-slate-100 dark:hover:bg-white/[0.07] px-3 py-2 text-[11px] font-medium text-slate-700 dark:text-slate-300 transition-all duration-150 active:scale-[0.98]"
              >
                <Shield className="h-3.5 w-3.5 octoheft-accent-primary" aria-hidden="true" />
                <span>{t('inspector.openFullDialog')}</span>
              </button>
            )}
          </section>
        </div>

        {/* Bottom Quick Actions Bar */}
        <div className="flex items-center justify-between gap-2 px-5 py-3.5 border-t border-slate-200/80 dark:border-white/[0.08]">
          <div className="flex items-center gap-2 flex-wrap">
            {isCompleted && hasSavePath && (
              <button
                type="button"
                onClick={() => onOpenFile(task.save_path)}
                className="octoheft-btn-accent inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold transition-all duration-150 active:scale-[0.98]"
              >
                <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{t('contextMenu.openFile')}</span>
              </button>
            )}

            {isDownloading ? (
              <button
                type="button"
                onClick={() => onPause(task.id)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-amber-300 dark:border-amber-500/35 bg-amber-50 dark:bg-amber-500/15 px-3 py-1.5 text-xs font-semibold text-amber-800 dark:text-amber-300 hover:bg-amber-100 dark:hover:bg-amber-500/25 transition-all duration-150 active:scale-[0.98]"
              >
                <Pause className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{t('contextMenu.pause')}</span>
              </button>
            ) : !isCompleted ? (
              <button
                type="button"
                onClick={() => onResume(task.id)}
                className="octoheft-btn-accent inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold transition-all duration-150 active:scale-[0.98]"
              >
                <Play className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{t('contextMenu.resume')}</span>
              </button>
            ) : null}

            {hasSavePath && (
              <button
                type="button"
                onClick={() => onOpenFolder(task.save_path)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-white/10 bg-white dark:bg-white/[0.05] px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/10 transition-all duration-150 active:scale-[0.98]"
              >
                <Folder className="h-3.5 w-3.5 text-amber-500 dark:text-amber-400" aria-hidden="true" />
                <span>{t('detailModal.openFolder')}</span>
              </button>
            )}
          </div>

          <button
            type="button"
            onClick={() => {
              onClose();
              onDelete(task.id);
            }}
            title={t('contextMenu.delete')}
            aria-label={t('contextMenu.delete')}
            className="inline-flex items-center gap-1.5 rounded-lg border border-rose-200 dark:border-rose-500/30 bg-rose-50 dark:bg-rose-500/10 px-2.5 py-1.5 text-xs font-medium text-rose-700 dark:text-rose-400 hover:bg-rose-100 dark:hover:bg-rose-500/20 transition-all duration-150 active:scale-[0.98] shrink-0"
          >
            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{t('contextMenu.delete')}</span>
          </button>
        </div>
      </aside>
    </div>,
    document.body
  );
};
