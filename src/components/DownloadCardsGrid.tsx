import React from 'react';
import { DownloadTask } from '../types';
import { formatBytes, formatEta, formatSpeed } from '../utils';
import { getFileTypeBadgeStyle } from '../utils/fileTypeBadge';
import { handleSpotlightMove } from '../utils/spotlight';
import { useI18n } from '../i18n';
import {
  Play,
  Pause,
  Trash2,
  ExternalLink,
  Folder,
  BarChart2,
} from 'lucide-react';

interface DownloadCardsGridProps {
  tasks: DownloadTask[];
  selectedIds: Set<string>;
  justCompletedIds?: Set<string>;
  isBulkDeleting: boolean;
  onToggleSelect: (id: string) => void;
  onSelectTask: (task: DownloadTask) => void;
  onPause: (id: string) => void;
  onResume: (id: string) => void;
  onDelete: (id: string) => void;
  onOpenFile: (path: string) => void;
  onOpenFolder: (path: string) => void;
  onOpenContextMenu: (e: React.MouseEvent, task: DownloadTask) => void;
}

export const DownloadCardsGrid: React.FC<DownloadCardsGridProps> = ({
  tasks,
  selectedIds,
  justCompletedIds,
  isBulkDeleting,
  onToggleSelect,
  onSelectTask,
  onPause,
  onResume,
  onDelete,
  onOpenFile,
  onOpenFolder,
  onOpenContextMenu,
}) => {
  const { t, language } = useI18n();

  const renderStatusPill = (status: string, error?: string) => {
    switch (status) {
      case 'downloading':
        return (
          <span
            data-status="downloading"
            className="octoheft-accent-pill inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-semibold border"
          >
            <span className="relative flex h-1.5 w-1.5 shrink-0" aria-hidden="true">
              <span className="octoheft-status-dot-downloading absolute inline-flex h-full w-full rounded-full opacity-75 animate-ping motion-reduce:animate-none" />
              <span className="octoheft-status-dot-downloading relative inline-flex h-1.5 w-1.5 rounded-full" />
            </span>
            <span>{t('status.downloading')}</span>
          </span>
        );
      case 'connecting':
        return (
          <span
            data-status="connecting"
            className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-cyan-500/[0.10] text-cyan-700 border border-cyan-500/20"
          >
            <span className="octoheft-status-dot-connecting h-1.5 w-1.5 rounded-full shrink-0" aria-hidden="true" />
            <span>{t('status.connecting')}</span>
          </span>
        );
      case 'completed':
        return (
          <span
            data-status="completed"
            className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-500/[0.10] text-emerald-700 border border-emerald-500/20"
          >
            <span className="octoheft-status-dot-completed h-1.5 w-1.5 rounded-full shrink-0" aria-hidden="true" />
            <span>{t('status.completed')}</span>
          </span>
        );
      case 'paused':
        return (
          <span
            data-status="paused"
            className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-amber-500/[0.10] text-amber-800 border border-amber-500/22"
          >
            <span className="octoheft-status-dot-paused h-1.5 w-1.5 rounded-full shrink-0" aria-hidden="true" />
            <span>{t('status.paused')}</span>
          </span>
        );
      case 'error':
        return (
          <span
            data-status="error"
            className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-rose-500/[0.10] text-rose-700 border border-rose-500/22"
            title={error || t('status.downloadFailed')}
          >
            <span className="octoheft-status-dot-error h-1.5 w-1.5 rounded-full shrink-0" aria-hidden="true" />
            <span>{t('status.error')}</span>
          </span>
        );
      default:
        return (
          <span
            data-status={status}
            className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-medium bg-slate-500/[0.08] text-slate-600 border border-slate-500/18"
          >
            <span className="octoheft-status-dot-queued h-1.5 w-1.5 rounded-full shrink-0" aria-hidden="true" />
            <span>{t('status.queued')}</span>
          </span>
        );
    }
  };

  return (
    <div className="flex-1 min-w-0 min-h-0 overflow-y-auto p-3.5">
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
        {tasks.map((task) => {
          const segments = Array.isArray(task.segments) ? task.segments : [];
          const percent =
            task.total_size > 0
              ? Math.min(100, Math.floor((task.downloaded_bytes / task.total_size) * 100))
              : task.status === 'completed'
                ? 100
                : 0;
          const isSelected = selectedIds.has(task.id);
          const isDownloading = task.status === 'downloading';
          const isJustCompleted = Boolean(justCompletedIds?.has(task.id));
          const badgeStyle = getFileTypeBadgeStyle(task.file_name, task.category);

          return (
            <article
              key={task.id}
              onMouseMove={handleSpotlightMove}
              onDoubleClick={() => onSelectTask(task)}
              onContextMenu={(e) => onOpenContextMenu(e, task)}
              className={`octoheft-download-card octoheft-spotlight-card group relative overflow-hidden flex flex-col justify-between gap-3 rounded-xl border p-3.5 shadow-sm transition-all duration-150 cursor-pointer ${
                isSelected
                  ? 'ring-1 ring-[var(--accent-primary)] octoheft-accent-row-selected'
                  : ''
              } ${isDownloading ? 'octoheft-card-downloading' : ''} ${isJustCompleted ? 'completion-sheen' : ''}`}
            >
              {/* Header: Checkbox + Colored Badge + File Name & URL */}
              <div className="flex items-start gap-2.5 min-w-0">
                <input
                  type="checkbox"
                  checked={isSelected}
                  disabled={isBulkDeleting}
                  onClick={(e) => e.stopPropagation()}
                  onDoubleClick={(e) => e.stopPropagation()}
                  onChange={() => onToggleSelect(task.id)}
                  aria-label={t('table.selectItem', {
                    name: task.file_name || 'download.bin',
                  })}
                  className="mt-2 h-3.5 w-3.5 shrink-0 rounded border-slate-300 dark:border-slate-600 cursor-pointer disabled:cursor-not-allowed disabled:opacity-50"
                />

                <div
                  className={`flex h-[34px] w-[34px] shrink-0 items-center justify-center rounded-lg border font-mono font-bold uppercase leading-none select-none ${
                    badgeStyle.label.length >= 4 ? 'text-[9.5px] tracking-tighter' : 'text-[10.5px] tracking-tight'
                  } ${badgeStyle.containerClass} ${badgeStyle.iconClass}`}
                >
                  <span aria-hidden="true">{badgeStyle.label}</span>
                </div>

                <div className="min-w-0 flex-1">
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onSelectTask(task);
                    }}
                    title={task.file_name || 'download.bin'}
                    className="block w-full text-start text-[13px] font-sans font-semibold tracking-[-0.01em] antialiased text-slate-900 dark:text-slate-100 group-hover:text-sky-700 dark:group-hover:text-cyan-300 transition-colors truncate"
                  >
                    {task.file_name || 'download.bin'}
                  </button>
                  <div
                    className="mt-0.5 text-xs font-sans text-slate-500 dark:text-slate-400 truncate"
                    title={task.url}
                    dir="ltr"
                  >
                    {task.url || ''}
                  </div>
                </div>
              </div>

              {/* Status & Enlarged Segmented Progress */}
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  {renderStatusPill(task.status, task.error_message)}
                  <div className="flex items-center gap-1.5 text-[11px] font-sans tabular-nums shrink-0">
                    <span className="text-[11px] text-slate-500 dark:text-slate-400 whitespace-nowrap shrink-0">
                      {segments.length > 1
                        ? t('table.chunksCount', { count: segments.length })
                        : t('table.singleStream')}
                    </span>
                    <span className="font-semibold text-slate-800 dark:text-slate-100 whitespace-nowrap shrink-0">
                      {percent}%
                    </span>
                  </div>
                </div>

                <div
                  className={`h-2.5 w-full bg-slate-200 dark:bg-slate-800 rounded-full overflow-hidden flex gap-[1.5px] p-[1.5px] transition-shadow duration-150 ${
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
                            className={`h-full rounded-full ${
                              seg.status === 'completed'
                                ? 'bg-emerald-500/90'
                                : sIdx % 2 === 0
                                  ? 'octoheft-accent-bar'
                                  : 'octoheft-accent-bar-alt'
                            } ${segActive ? 'octoheft-chunk-shimmer octoheft-chunk-active-glow' : ''}`}
                          />
                        </div>
                      );
                    })
                  ) : (
                    <div
                      style={{ width: `${percent}%` }}
                      className={`h-full rounded-full transition-all ${
                        task.status === 'completed'
                          ? 'bg-emerald-500/90'
                          : 'octoheft-accent-bar'
                      } ${isDownloading ? 'octoheft-chunk-shimmer octoheft-chunk-active-glow' : ''}`}
                    />
                  )}
                </div>
              </div>

              {/* Footer Metrics & Hover Quick Actions */}
              <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-200/70 dark:border-white/[0.06]">
                <div className="flex items-center gap-3 text-[11px] font-sans tabular-nums min-w-0">
                  <div className="min-w-0">
                    <span className="block text-[9px] uppercase tracking-[0.08em] text-slate-400 dark:text-slate-500 font-sans">
                      {t('table.colSize')}
                    </span>
                    <span className="text-slate-700 dark:text-slate-200 font-medium">
                      {task.total_size > 0
                        ? formatBytes(task.total_size, 1, language)
                        : formatBytes(task.downloaded_bytes, 1, language)}
                    </span>
                  </div>
                  <div className="min-w-0">
                    <span className="block text-[9px] uppercase tracking-[0.08em] text-slate-400 dark:text-slate-500 font-sans">
                      {t('table.colSpeed')}
                    </span>
                    <span
                      className={
                        isDownloading
                          ? 'accent-neon font-semibold'
                          : 'text-slate-400 dark:text-slate-500'
                      }
                    >
                      {isDownloading ? formatSpeed(task.speed, language) : '--'}
                    </span>
                  </div>
                  <div className="min-w-0">
                    <span className="block text-[9px] uppercase tracking-[0.08em] text-slate-400 dark:text-slate-500 font-sans">
                      {t('table.colEta')}
                    </span>
                    <span className="text-slate-600 dark:text-slate-300">
                      {isDownloading ? formatEta(task.eta_seconds) : '--'}
                    </span>
                  </div>
                </div>

                {/* Quick Hover Actions */}
                <div
                  className="flex items-center gap-0.5 shrink-0 opacity-40 group-hover:opacity-100 group-focus-within:opacity-100 transition-opacity duration-150"
                  onClick={(e) => e.stopPropagation()}
                >
                  {isDownloading ? (
                    <button
                      type="button"
                      onClick={() => onPause(task.id)}
                      title={t('table.pauseTitle')}
                      aria-label={t('table.pauseTitle')}
                      className="p-1.5 rounded-lg text-slate-500 dark:text-slate-400 hover:text-amber-700 dark:hover:text-amber-300 hover:bg-amber-50 dark:hover:bg-amber-950/50 transition-all duration-150 active:scale-[0.98]"
                    >
                      <Pause className="h-3.5 w-3.5" />
                    </button>
                  ) : task.status !== 'completed' ? (
                    <button
                      type="button"
                      onClick={() => onResume(task.id)}
                      title={t('table.resumeTitle')}
                      aria-label={t('table.resumeTitle')}
                      className="p-1.5 rounded-lg text-slate-500 dark:text-slate-400 hover:text-sky-700 dark:hover:text-cyan-300 hover:bg-sky-50 dark:hover:bg-sky-950/60 transition-all duration-150 active:scale-[0.98]"
                    >
                      <Play className="h-3.5 w-3.5" />
                    </button>
                  ) : null}

                  {task.status === 'completed' && (
                    <>
                      <button
                        type="button"
                        onClick={() => onOpenFile(task.save_path)}
                        title={t('table.openFileTitle')}
                        aria-label={t('table.openFileTitle')}
                        className="p-1.5 rounded-lg text-slate-500 dark:text-slate-400 hover:text-sky-700 dark:hover:text-cyan-300 hover:bg-sky-50 dark:hover:bg-sky-950/60 transition-all duration-150 active:scale-[0.98]"
                      >
                        <ExternalLink className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onOpenFolder(task.save_path)}
                        title={t('table.openFolderTitle')}
                        aria-label={t('table.openFolderTitle')}
                        className="p-1.5 rounded-lg text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-700/70 transition-all duration-150 active:scale-[0.98]"
                      >
                        <Folder className="h-3.5 w-3.5" />
                      </button>
                    </>
                  )}

                  <button
                    type="button"
                    onClick={() => onSelectTask(task)}
                    title={t('table.inspectTitle')}
                    aria-label={t('table.inspectTitle')}
                    className="p-1.5 rounded-lg text-slate-500 dark:text-slate-400 hover:text-sky-700 dark:hover:text-cyan-300 hover:bg-sky-50 dark:hover:bg-sky-950/60 transition-all duration-150 active:scale-[0.98]"
                  >
                    <BarChart2 className="h-3.5 w-3.5" />
                  </button>

                  <button
                    type="button"
                    onClick={() => onDelete(task.id)}
                    title={t('table.deleteTitle')}
                    aria-label={t('table.deleteTitle')}
                    className="p-1.5 rounded-lg text-slate-500 dark:text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-500/10 dark:hover:bg-rose-500/15 transition-all duration-150 active:scale-[0.98]"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            </article>
          );
        })}
      </div>
    </div>
  );
};
