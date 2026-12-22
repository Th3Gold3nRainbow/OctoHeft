import React, { useCallback, useEffect, useRef, useState } from 'react';
import { invoke } from '@tauri-apps/api/core';
import { DownloadCategory, DownloadTask } from '../types';
import { formatBytes, formatEta, formatSpeed } from '../utils';
import { getFileTypeBadgeStyle, FileBadgeKind } from '../utils/fileTypeBadge';
import {
  INTERNAL_TASK_REORDER_MIME,
  isInternalRowDragActive,
  setInternalRowDragActive,
} from '../utils/dragState';
import { DownloadContextMenu } from './DownloadContextMenu';
import { DownloadCardsGrid } from './DownloadCardsGrid';
import { Tooltip } from './Tooltip';
import { useToast } from '../context/ToastContext';
import { useI18n } from '../i18n';
import {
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
  BarChart2,
  CheckCircle2,
  ChevronUp,
  ChevronDown,
  GripVertical,
  Search,
  LayoutList,
  LayoutGrid,
  Download,
  Plus,
  RotateCcw,
  Layers,
  List,
  AlignJustify,
} from 'lucide-react';

export type DownloadViewMode = 'table' | 'cards';
export const VIEW_MODE_STORAGE_KEY = 'octoheft-view-mode';

export type TableDensity = 'comfortable' | 'compact';
export const TABLE_DENSITY_STORAGE_KEY = 'octoheft_table_density';

function readInitialViewMode(): DownloadViewMode {
  try {
    const raw = window.localStorage.getItem(VIEW_MODE_STORAGE_KEY);
    return raw === 'cards' ? 'cards' : 'table';
  } catch {
    return 'table';
  }
}

function readInitialTableDensity(): TableDensity {
  try {
    const raw = window.localStorage.getItem(TABLE_DENSITY_STORAGE_KEY);
    return raw === 'compact' ? 'compact' : 'comfortable';
  } catch {
    return 'comfortable';
  }
}

interface DownloadTableProps {
  tasks: DownloadTask[];
  activeCategory?: DownloadCategory;
  activeStatus?: string;
  searchQuery?: string;
  selectedIds: Set<string>;
  justCompletedIds?: Set<string>;
  onToggleSelect: (id: string) => void;
  onToggleSelectAllVisible: () => void;
  completedCount: number;
  onDeleteCompleted: () => void;
  isBulkDeleting?: boolean;
  onSelectTask: (task: DownloadTask) => void;
  onPause: (id: string) => void;
  onResume: (id: string) => void;
  onDelete: (id: string) => void;
  onOpenFile: (path: string) => void;
  onOpenFolder: (path: string) => void;
  onReorderTask?: (id: string, newIndex: number) => void;
  onMoveTaskUp?: (id: string) => void;
  onMoveTaskDown?: (id: string) => void;
  onOpenAddModal?: () => void;
  onOpenOctoMedia?: () => void;
  onOpenBatchModal?: () => void;
  onResetFilters?: () => void;
}

export const DownloadTable: React.FC<DownloadTableProps> = ({
  tasks,
  activeCategory = 'all',
  activeStatus = 'all',
  searchQuery = '',
  selectedIds,
  justCompletedIds,
  onToggleSelect,
  onToggleSelectAllVisible,
  completedCount,
  onDeleteCompleted,
  isBulkDeleting = false,
  onSelectTask,
  onPause,
  onResume,
  onDelete,
  onOpenFile,
  onOpenFolder,
  onReorderTask,
  onMoveTaskUp,
  onMoveTaskDown,
  onOpenAddModal,
  onOpenOctoMedia,
  onOpenBatchModal,
  onResetFilters,
}) => {
  const { t, language } = useI18n();
  const { toast } = useToast();
  const [viewMode, setViewModeState] = useState<DownloadViewMode>(readInitialViewMode);
  const [tableDensity, setTableDensityState] = useState<TableDensity>(readInitialTableDensity);
  const [draggedTaskId, setDraggedTaskId] = useState<string | null>(null);

  const setViewMode = useCallback((mode: DownloadViewMode) => {
    setViewModeState(mode);
    try {
      window.localStorage.setItem(VIEW_MODE_STORAGE_KEY, mode);
    } catch {
      // Ignore storage persistence errors
    }
  }, []);

  const toggleTableDensity = useCallback(() => {
    setTableDensityState((prev) => {
      const next: TableDensity = prev === 'compact' ? 'comfortable' : 'compact';
      try {
        window.localStorage.setItem(TABLE_DENSITY_STORAGE_KEY, next);
      } catch {
        // Ignore storage persistence errors
      }
      return next;
    });
  }, []);
  const [dragOverIndex, setDragOverIndex] = useState<number | null>(null);
  const [contextMenu, setContextMenu] = useState<{
    taskId: string;
    x: number;
    y: number;
  } | null>(null);
  const tableRef = useRef<HTMLTableElement | null>(null);
  const selectAllRef = useRef<HTMLInputElement | null>(null);
  const outboundDragInFlightRef = useRef(false);

  const closeContextMenu = useCallback(() => {
    setContextMenu(null);
  }, []);

  const handleCopyUrl = useCallback(
    async (url: string) => {
      if (!url) return;
      try {
        await navigator.clipboard.writeText(url);
        toast.success(t('toast.urlCopied'), url);
      } catch (err) {
        console.error('Failed to copy URL:', err);
        toast.error(t('toast.urlCopyFailed'));
      }
    },
    [toast, t]
  );

  useEffect(() => {
    return () => {
      setInternalRowDragActive(false);
      document.documentElement.classList.remove('is-file-dragging');
    };
  }, []);

  const startOutboundFileDrag = (e: React.DragEvent, task: DownloadTask) => {
    if (task.status !== 'completed' || !task.save_path) return;
    e.preventDefault();
    e.stopPropagation();
    if (outboundDragInFlightRef.current) return;
    outboundDragInFlightRef.current = true;
    document.documentElement.classList.add('is-file-dragging');
    invoke('start_file_drag', { filePath: task.save_path })
      .catch((err) => {
        console.error('Failed starting Windows outbound file drag:', err);
      })
      .finally(() => {
        outboundDragInFlightRef.current = false;
        document.documentElement.classList.remove('is-file-dragging');
      });
  };

  const renderBadgeIcon = (kind: FileBadgeKind, iconClass: string) => {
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
  };

  const getStatusBadge = (status: string, error?: string) => {
    switch (status) {
      case 'downloading':
        return (
          <span
            data-status="downloading"
            className="octoheft-accent-pill inline-flex items-center gap-1.5 max-w-full px-2.5 py-0.5 rounded-full text-[11px] font-semibold border"
          >
            <span className="relative flex h-1.5 w-1.5 shrink-0" aria-hidden="true">
              <span className="octoheft-status-dot-downloading absolute inline-flex h-full w-full rounded-full opacity-75 animate-ping motion-reduce:animate-none" />
              <span className="octoheft-status-dot-downloading relative inline-flex h-1.5 w-1.5 rounded-full" />
            </span>
            <span className="truncate">{t('status.downloading')}</span>
          </span>
        );
      case 'connecting':
        return (
          <span
            data-status="connecting"
            className="inline-flex items-center gap-1.5 max-w-full px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-cyan-500/[0.10] text-cyan-700 border border-cyan-500/20"
          >
            <span className="octoheft-status-dot-connecting h-1.5 w-1.5 rounded-full shrink-0" aria-hidden="true" />
            <span className="truncate">{t('status.connecting')}</span>
          </span>
        );
      case 'completed':
        return (
          <span
            data-status="completed"
            className="inline-flex items-center gap-1.5 max-w-full px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-500/[0.10] text-emerald-700 border border-emerald-500/20"
          >
            <span className="octoheft-status-dot-completed h-1.5 w-1.5 rounded-full shrink-0" aria-hidden="true" />
            <span className="truncate">{t('status.completed')}</span>
          </span>
        );
      case 'paused':
        return (
          <span
            data-status="paused"
            className="inline-flex items-center gap-1.5 max-w-full px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-amber-500/[0.10] text-amber-800 border border-amber-500/22"
          >
            <span className="octoheft-status-dot-paused h-1.5 w-1.5 rounded-full shrink-0" aria-hidden="true" />
            <span className="truncate">{t('status.paused')}</span>
          </span>
        );
      case 'error':
        return (
          <span
            data-status="error"
            className="inline-flex items-center gap-1.5 max-w-full px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-rose-500/[0.10] text-rose-700 border border-rose-500/22"
            title={error || t('status.downloadFailed')}
          >
            <span className="octoheft-status-dot-error h-1.5 w-1.5 rounded-full shrink-0" aria-hidden="true" />
            <span className="truncate">{t('status.error')}</span>
          </span>
        );
      default:
        return (
          <span
            data-status={status}
            className="inline-flex items-center gap-1.5 max-w-full px-2.5 py-0.5 rounded-full text-[11px] font-medium bg-slate-500/[0.08] text-slate-600 border border-slate-500/18"
          >
            <span className="octoheft-status-dot-queued h-1.5 w-1.5 rounded-full shrink-0" aria-hidden="true" />
            <span className="truncate">{t('status.queued')}</span>
          </span>
        );
    }
  };

  const safeTasks = Array.isArray(tasks) ? tasks : [];
  const selectedCount = selectedIds.size;
  const visibleSelectedCount = safeTasks.reduce(
    (acc, tk) => (selectedIds.has(tk.id) ? acc + 1 : acc),
    0
  );
  const allVisibleSelected = safeTasks.length > 0 && visibleSelectedCount === safeTasks.length;
  const someVisibleSelected =
    visibleSelectedCount > 0 && visibleSelectedCount < safeTasks.length;

  useEffect(() => {
    if (selectAllRef.current) {
      selectAllRef.current.indeterminate = someVisibleSelected;
    }
  }, [someVisibleSelected]);

  useEffect(() => {
    const tableEl = tableRef.current;
    if (!tableEl) return;

    const labels = tableEl.querySelectorAll<HTMLElement>('.downloads-single-line');
    const updateTruncation = () => {
      labels.forEach((el) => {
        el.classList.toggle('is-truncated', el.scrollWidth > el.clientWidth);
      });
    };

    updateTruncation();
    if (typeof ResizeObserver === 'undefined') return;

    const observer = new ResizeObserver((entries) => {
      for (const { target } of entries) {
        if (target instanceof HTMLElement) {
          target.classList.toggle('is-truncated', target.scrollWidth > target.clientWidth);
        }
      }
    });
    labels.forEach((el) => observer.observe(el));

    return () => observer.disconnect();
  }, [safeTasks]);

  const actionBar = (
    <div className="octoheft-subcard flex flex-wrap items-center justify-between gap-2 px-3.5 py-2 border-b border-slate-200/90 dark:border-slate-800 bg-slate-50/75 dark:bg-slate-900/75 shrink-0">
      <div className="flex items-center gap-2.5 min-w-0">
        <label
          className={`inline-flex items-center gap-2 text-xs font-medium select-none ${safeTasks.length === 0 || isBulkDeleting
              ? 'text-slate-400 dark:text-slate-500 cursor-not-allowed'
              : 'text-slate-600 dark:text-slate-300 cursor-pointer'
            }`}
        >
          <input
            ref={selectAllRef}
            type="checkbox"
            checked={allVisibleSelected}
            disabled={safeTasks.length === 0 || isBulkDeleting}
            onChange={onToggleSelectAllVisible}
            aria-label={t('table.selectAll')}
            className="h-3.5 w-3.5 rounded border-slate-300 dark:border-slate-600 cursor-pointer disabled:cursor-not-allowed disabled:opacity-50"
          />
          <span>{t('table.selectAll')}</span>
        </label>
        {selectedCount > 0 && (
          <span className="octoheft-accent-pill inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-sans font-semibold border tabular-nums">
            {t('table.selectedCount', { count: selectedCount })}
          </span>
        )}
      </div>

      <div className="flex items-center gap-2 shrink-0">
        {/* Segmented Table / Cards View Switcher */}
        <div
          role="group"
          aria-label={t('table.viewModeLabel')}
          className="inline-flex items-center rounded-lg border border-slate-200/90 dark:border-white/[0.08] bg-white/80 dark:bg-black/25 p-0.5"
        >
          <button
            type="button"
            onClick={() => setViewMode('table')}
            aria-pressed={viewMode === 'table'}
            title={t('table.viewTable')}
            aria-label={t('table.viewTable')}
            className={`inline-flex items-center justify-center h-6 w-7 rounded-md transition-all duration-150 active:scale-[0.98] ${
              viewMode === 'table'
                ? 'octoheft-accent-pill border shadow-sm'
                : 'border border-transparent text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            <LayoutList className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={() => setViewMode('cards')}
            aria-pressed={viewMode === 'cards'}
            title={t('table.viewCards')}
            aria-label={t('table.viewCards')}
            className={`inline-flex items-center justify-center h-6 w-7 rounded-md transition-all duration-150 active:scale-[0.98] ${
              viewMode === 'cards'
                ? 'octoheft-accent-pill border shadow-sm'
                : 'border border-transparent text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            <LayoutGrid className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>

        {/* Table Density Toggle (Comfortable / Compact — persisted in octoheft_table_density) */}
        {viewMode === 'table' && (
          <Tooltip
            content={
              tableDensity === 'compact'
                ? t('table.densityCompactTooltip')
                : t('table.densityComfortableTooltip')
            }
          >
            <button
              type="button"
              onClick={toggleTableDensity}
              aria-pressed={tableDensity === 'compact'}
              aria-label={
                tableDensity === 'compact'
                  ? t('table.densityCompactTooltip')
                  : t('table.densityComfortableTooltip')
              }
              className={`inline-flex items-center justify-center h-7 w-7 rounded-lg border transition-all duration-150 active:scale-[0.98] ${
                tableDensity === 'compact'
                  ? 'octoheft-accent-pill shadow-sm'
                  : 'border-slate-200/90 dark:border-white/[0.08] bg-white/80 dark:bg-black/25 text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:border-slate-300 dark:hover:border-white/20'
              }`}
            >
              {tableDensity === 'compact' ? (
                <AlignJustify className="h-3.5 w-3.5" aria-hidden="true" />
              ) : (
                <List className="h-3.5 w-3.5" aria-hidden="true" />
              )}
            </button>
          </Tooltip>
        )}

        <button
          type="button"
          onClick={onDeleteCompleted}
          disabled={completedCount === 0 || isBulkDeleting}
          className="inline-flex items-center gap-1.5 h-7 px-2.5 rounded-lg text-xs font-medium border transition-all duration-150 active:scale-[0.98] whitespace-nowrap tabular-nums disabled:opacity-45 disabled:cursor-not-allowed disabled:active:scale-100 enabled:bg-white enabled:dark:bg-slate-800/90 enabled:text-slate-700 enabled:dark:text-slate-200 enabled:border-slate-200/90 enabled:dark:border-slate-700 enabled:hover:bg-rose-50 enabled:dark:hover:bg-rose-500/15 enabled:hover:text-rose-700 enabled:dark:hover:text-rose-300 enabled:hover:border-rose-200 enabled:dark:hover:border-rose-500/30 disabled:bg-white/70 disabled:dark:bg-slate-800/60 disabled:text-slate-400 disabled:dark:text-slate-500 disabled:border-slate-200/80 disabled:dark:border-slate-700/80"
        >
          <CheckCircle2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span>
            {completedCount > 0
              ? t('table.deleteCompletedCount', { count: completedCount })
              : t('table.deleteCompleted')}
          </span>
        </button>
      </div>
    </div>
  );

  if (safeTasks.length === 0) {
    const trimmedSearch = searchQuery.trim();
    const hasFilter =
      activeCategory !== 'all' || activeStatus !== 'all' || trimmedSearch.length > 0;

    const filterBadges: string[] = [];
    if (activeCategory !== 'all') {
      const catKey = `sidebar.category.${activeCategory}` as Parameters<typeof t>[0];
      filterBadges.push(t(catKey));
    }
    if (activeStatus !== 'all') {
      const stKey = `sidebar.status.${activeStatus}` as Parameters<typeof t>[0];
      filterBadges.push(t(stKey));
    }
    if (trimmedSearch) {
      filterBadges.push(`“${trimmedSearch}”`);
    }

    const emptyTitle = trimmedSearch
      ? t('table.emptySearchTitle')
      : hasFilter
        ? t('table.emptyFilterTitle')
        : t('table.emptyQueueTitle');

    const emptyIcon = (() => {
      if (trimmedSearch) {
        return <Search className="h-6 w-6 octoheft-accent-primary" aria-hidden="true" />;
      }
      if (activeStatus === 'downloading') {
        return <Download className="h-6 w-6 octoheft-accent-primary" aria-hidden="true" />;
      }
      if (activeStatus === 'paused') {
        return <Pause className="h-6 w-6 text-amber-500 dark:text-amber-400" aria-hidden="true" />;
      }
      if (activeStatus === 'completed') {
        return <CheckCircle2 className="h-6 w-6 text-emerald-500 dark:text-emerald-400" aria-hidden="true" />;
      }
      if (activeCategory !== 'all') {
        const badge = getFileTypeBadgeStyle(undefined, activeCategory);
        return renderBadgeIcon(badge.kind, `${badge.iconClass} !h-6 !w-6`);
      }
      return <Download className="h-6 w-6 octoheft-accent-primary" aria-hidden="true" />;
    })();

    const emptyIconBoxClass =
      hasFilter && activeCategory !== 'all' && !trimmedSearch && activeStatus === 'all'
        ? getFileTypeBadgeStyle(undefined, activeCategory).containerClass
        : 'bg-white/90 dark:bg-[#0c0d12] border-slate-200/90 dark:border-white/[0.1]';

    return (
      <div className="flex-1 min-w-0 min-h-0 flex flex-col">
        {actionBar}
        <div
          key={`empty-${viewMode}-${activeCategory}-${activeStatus}`}
          className="octoheft-view-enter flex-1 flex flex-col items-center justify-center p-10 text-center select-none bg-white/40 dark:bg-transparent"
        >
          <div className="relative mb-4">
            <div aria-hidden="true" className="octoheft-empty-halo-ring" />
            <div
              style={{
                boxShadow: '0 0 28px -6px rgba(var(--accent-rgb), 0.45)',
              }}
              className={`relative z-[1] flex h-14 w-14 items-center justify-center rounded-2xl border transition-colors duration-150 ${emptyIconBoxClass}`}
            >
              {emptyIcon}
            </div>
          </div>

          <h3 className="text-display-gradient text-lg sm:text-xl">
            {emptyTitle}
          </h3>

          {hasFilter && (
            <div className="mt-2.5 flex flex-wrap items-center justify-center gap-1.5">
              {filterBadges.map((label) => (
                <span
                  key={label}
                  className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-sans bg-slate-100 dark:bg-white/[0.05] text-slate-600 dark:text-slate-300 border border-slate-200/80 dark:border-white/[0.08]"
                >
                  {label}
                </span>
              ))}
            </div>
          )}

          <p className="text-xs text-slate-500 dark:text-[#94a3b8] max-w-md mt-2 leading-relaxed">
            {t('table.emptySubtitle')}
          </p>

          <div className="mt-5 flex flex-wrap items-center justify-center gap-2.5">
            {onOpenAddModal && (
              <button
                type="button"
                onClick={onOpenAddModal}
                className="octoheft-btn-accent inline-flex items-center gap-1.5 px-4 py-2 rounded-full text-xs font-semibold border transition-all duration-150 active:scale-[0.98]"
              >
                <Plus className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>{t('header.addUrl')}</span>
              </button>
            )}

            {onOpenOctoMedia && (
              <button
                type="button"
                onClick={onOpenOctoMedia}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full text-xs font-medium border border-slate-200/90 dark:border-white/[0.1] bg-white/85 dark:bg-white/[0.04] text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/[0.09] hover:border-slate-300 dark:hover:border-white/20 transition-all duration-150 active:scale-[0.98]"
              >
                <Video className="h-3.5 w-3.5 octoheft-accent-primary shrink-0" aria-hidden="true" />
                <span>{t('sidebar.viewOctoMedia')}</span>
              </button>
            )}

            {onOpenBatchModal && (
              <button
                type="button"
                onClick={onOpenBatchModal}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full text-xs font-medium border border-slate-200/90 dark:border-white/[0.1] bg-white/85 dark:bg-white/[0.04] text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/[0.09] hover:border-slate-300 dark:hover:border-white/20 transition-all duration-150 active:scale-[0.98]"
              >
                <Layers className="h-3.5 w-3.5 octoheft-accent-primary shrink-0" aria-hidden="true" />
                <span>{t('header.batch')}</span>
              </button>
            )}

            {hasFilter && onResetFilters && (
              <button
                type="button"
                onClick={onResetFilters}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full text-xs font-medium border border-slate-200 dark:border-white/10 bg-white/80 dark:bg-white/[0.04] text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/[0.09] hover:border-slate-300 dark:hover:border-white/20 transition-all duration-150 active:scale-[0.98]"
              >
                <RotateCcw className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>{t('table.resetFilters')}</span>
              </button>
            )}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="flex-1 min-w-0 min-h-0 flex flex-col">
      {actionBar}
      <div
        key={`${viewMode}-${activeCategory}-${activeStatus}`}
        className="octoheft-view-enter flex-1 min-w-0 min-h-0 flex flex-col"
      >
      {viewMode === 'cards' ? (
        <DownloadCardsGrid
          tasks={safeTasks}
          selectedIds={selectedIds}
          justCompletedIds={justCompletedIds}
          isBulkDeleting={isBulkDeleting}
          onToggleSelect={onToggleSelect}
          onSelectTask={onSelectTask}
          onPause={onPause}
          onResume={onResume}
          onDelete={onDelete}
          onOpenFile={onOpenFile}
          onOpenFolder={onOpenFolder}
          onOpenContextMenu={(e, task) => {
            e.preventDefault();
            setContextMenu({
              taskId: task.id,
              x: e.clientX,
              y: e.clientY,
            });
          }}
        />
      ) : (
        <div
          tabIndex={0}
          role="region"
          aria-labelledby="downloads-table-caption"
          className="downloads-table-wrapper flex-1 min-w-0 min-h-0 overflow-y-auto overflow-x-hidden focus-visible:outline focus-visible:outline-2 focus-visible:outline-[var(--accent-primary)] focus-visible:-outline-offset-2"
        >
        <table
          ref={tableRef}
          data-density={tableDensity}
          className="downloads-table text-start text-xs"
          style={
            {
              '--col-order': `"${t('table.colOrder').replace(/"/g, '\\"')}"`,
              '--col-size': `"${t('table.colSize').replace(/"/g, '\\"')}"`,
              '--col-progress': `"${t('table.colProgress').replace(/"/g, '\\"')}"`,
              '--col-speed': `"${t('table.colSpeed').replace(/"/g, '\\"')}"`,
              '--col-eta': `"${t('table.colEta').replace(/"/g, '\\"')}"`,
              '--col-status': `"${t('table.colStatus').replace(/"/g, '\\"')}"`,
              '--col-actions': `"${t('table.colActions').replace(/"/g, '\\"')}"`,
            } as React.CSSProperties
          }
        >
          <caption id="downloads-table-caption" className="visually-hidden">
            {t('sidebar.viewDownloads')} ({safeTasks.length})
          </caption>
          <colgroup>
            <col className="downloads-col-order" />
            <col className="downloads-col-file" />
            <col className="downloads-col-size" />
            <col className="downloads-col-progress" />
            <col className="downloads-col-speed" />
            <col className="downloads-col-eta" />
            <col className="downloads-col-status" />
            <col className="downloads-col-actions" />
          </colgroup>
          <thead className="bg-slate-50/95 dark:bg-slate-900/95 backdrop-blur-md text-slate-500 dark:text-slate-400 font-semibold uppercase tracking-[0.08em] text-[10px] select-none">
            <tr>
              <th scope="col" className="py-3 px-1.5 text-center border-b border-slate-200 dark:border-slate-700 bg-slate-50/95 dark:bg-slate-900/95">
                {t('table.colOrder')}
              </th>
              <th scope="col" className="py-3 px-2.5 text-start border-b border-slate-200 dark:border-slate-700 bg-slate-50/95 dark:bg-slate-900/95">
                {t('table.colFileName')}
              </th>
              <th scope="col" className="py-3 px-2 text-end border-b border-slate-200 dark:border-slate-700 bg-slate-50/95 dark:bg-slate-900/95">
                {t('table.colSize')}
              </th>
              <th scope="col" className="py-3 px-2 text-start border-b border-slate-200 dark:border-slate-700 bg-slate-50/95 dark:bg-slate-900/95">
                {t('table.colProgress')}
              </th>
              <th scope="col" className="py-3 px-2 text-end border-b border-slate-200 dark:border-slate-700 bg-slate-50/95 dark:bg-slate-900/95">
                {t('table.colSpeed')}
              </th>
              <th scope="col" className="py-3 px-2 text-end border-b border-slate-200 dark:border-slate-700 bg-slate-50/95 dark:bg-slate-900/95">
                {t('table.colEta')}
              </th>
              <th scope="col" className="py-3 px-2 text-center border-b border-slate-200 dark:border-slate-700 bg-slate-50/95 dark:bg-slate-900/95">
                {t('table.colStatus')}
              </th>
              <th scope="col" className="py-3 px-2 text-end border-b border-slate-200 dark:border-slate-700 bg-slate-50/95 dark:bg-slate-900/95">
                {t('table.colActions')}
              </th>
            </tr>
          </thead>
          <tbody>
            {safeTasks.map((task, idx) => {
              const segments = Array.isArray(task.segments) ? task.segments : [];
              const percent =
                task.total_size > 0
                  ? Math.min(100, Math.floor((task.downloaded_bytes / task.total_size) * 100))
                  : 0;

              const isDragOver = dragOverIndex === idx;
              const isSelected = selectedIds.has(task.id);
              const isDownloading = task.status === 'downloading';
              const isJustCompleted = Boolean(justCompletedIds?.has(task.id));
              const isCompletedDragReady =
                task.status === 'completed' && Boolean(task.save_path && task.save_path.trim());
              const badgeStyle = getFileTypeBadgeStyle(task.file_name, task.category);

              return (
                <tr
                  key={task.id}
                  draggable={true}
                  data-outbound-drag={isCompletedDragReady ? 'true' : undefined}
                  title={isCompletedDragReady ? t('table.dragOutTitle') : undefined}
                  onDragStart={(e) => {
                    if (isCompletedDragReady) {
                      startOutboundFileDrag(e, task);
                      return;
                    }
                    setInternalRowDragActive(true);
                    setDraggedTaskId(task.id);
                    e.dataTransfer.setData(INTERNAL_TASK_REORDER_MIME, task.id);
                    e.dataTransfer.setData('text/plain', task.id);
                  }}
                  onDragEnd={() => {
                    setInternalRowDragActive(false);
                    setDraggedTaskId(null);
                    setDragOverIndex(null);
                  }}
                  onDragOver={(e) => {
                    if (!isInternalRowDragActive()) return;
                    e.preventDefault();
                    if (dragOverIndex !== idx) setDragOverIndex(idx);
                  }}
                  onDragLeave={() => {
                    if (dragOverIndex === idx) setDragOverIndex(null);
                  }}
                  onDrop={(e) => {
                    if (!isInternalRowDragActive()) return;
                    e.preventDefault();
                    e.stopPropagation();
                    setDragOverIndex(null);
                    const srcId =
                      e.dataTransfer.getData(INTERNAL_TASK_REORDER_MIME) ||
                      e.dataTransfer.getData('text/plain') ||
                      draggedTaskId;
                    if (srcId && onReorderTask) {
                      onReorderTask(srcId, idx);
                    }
                    setDraggedTaskId(null);
                    setInternalRowDragActive(false);
                  }}
                  onContextMenu={(e) => {
                    e.preventDefault();
                    setContextMenu({
                      taskId: task.id,
                      x: e.clientX,
                      y: e.clientY,
                    });
                  }}
                  onDoubleClick={() => onSelectTask(task)}
                  className={`group transition-colors duration-150 ${isCompletedDragReady ? 'cursor-grab active:cursor-grabbing' : 'cursor-pointer'
                    } ${isDragOver
                      ? 'octoheft-accent-row-selected ring-1 ring-inset ring-[var(--accent-primary)]'
                      : isSelected
                        ? 'octoheft-accent-row-selected'
                        : isDownloading
                          ? 'octoheft-row-downloading hover:bg-slate-900/[0.03] dark:hover:bg-white/[0.03]'
                          : 'hover:bg-slate-900/[0.03] dark:hover:bg-white/[0.03]'
                    } ${isDownloading && (isSelected || isDragOver) ? 'octoheft-row-downloading' : ''} ${isJustCompleted ? 'completion-sheen' : ''}`}
                >
                  {/* Reorder / Priority Controls */}
                  <td
                    data-col="order"
                    className="py-2.5 px-1.5 text-center align-middle whitespace-nowrap"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <div className="flex items-center justify-center gap-0.5">
                      <div
                        draggable={true}
                        onDragStart={(e) => {
                          e.stopPropagation();
                          setInternalRowDragActive(true);
                          setDraggedTaskId(task.id);
                          e.dataTransfer.setData(INTERNAL_TASK_REORDER_MIME, task.id);
                          e.dataTransfer.setData('text/plain', task.id);
                        }}
                        onDragEnd={() => {
                          setInternalRowDragActive(false);
                          setDraggedTaskId(null);
                          setDragOverIndex(null);
                        }}
                        style={{
                          touchAction: 'none',
                          WebkitUserSelect: 'none',
                          userSelect: 'none',
                        }}
                        className="cursor-grab active:cursor-grabbing text-slate-400 dark:text-slate-500 hover:text-slate-700 dark:hover:text-slate-200 transition-colors p-0.5"
                        title={t('table.dragTitle')}
                      >
                        <GripVertical className="h-3.5 w-3.5" />
                      </div>
                      <div className="flex flex-col">
                        <button
                          type="button"
                          onClick={() => onMoveTaskUp && onMoveTaskUp(task.id)}
                          disabled={idx === 0}
                          title={t('table.moveUpTitle')}
                          aria-label={t('table.moveUpTitle')}
                          className="text-slate-400 dark:text-slate-500 hover:text-sky-600 dark:hover:text-cyan-400 disabled:opacity-25 transition-colors p-0.5"
                        >
                          <ChevronUp className="h-3 w-3" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onMoveTaskDown && onMoveTaskDown(task.id)}
                          disabled={idx === safeTasks.length - 1}
                          title={t('table.moveDownTitle')}
                          aria-label={t('table.moveDownTitle')}
                          className="text-slate-400 dark:text-slate-500 hover:text-sky-600 dark:hover:text-cyan-400 disabled:opacity-25 transition-colors p-0.5"
                        >
                          <ChevronDown className="h-3 w-3" />
                        </button>
                      </div>
                    </div>
                  </td>

                  {/* File Name & Icon */}
                  <th
                    scope="row"
                    className="downloads-cell-file py-2.5 px-2.5 text-start font-normal align-middle min-w-0"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <input
                        type="checkbox"
                        checked={isSelected}
                        disabled={isBulkDeleting}
                        draggable={false}
                        onClick={(e) => e.stopPropagation()}
                        onDoubleClick={(e) => e.stopPropagation()}
                        onMouseDown={(e) => e.stopPropagation()}
                        onDragStart={(e) => {
                          e.preventDefault();
                          e.stopPropagation();
                        }}
                        onChange={() => onToggleSelect(task.id)}
                        aria-label={t('table.selectItem', {
                          name: task.file_name || 'download.bin',
                        })}
                        className="h-3.5 w-3.5 shrink-0 rounded border-slate-300 dark:border-slate-600 cursor-pointer disabled:cursor-not-allowed disabled:opacity-50"
                      />
                      <div
                        draggable={isCompletedDragReady}
                        onDragStart={(e) => {
                          if (isCompletedDragReady) {
                            startOutboundFileDrag(e, task);
                          }
                        }}
                        title={isCompletedDragReady ? t('table.dragOutTitle') : undefined}
                        style={
                          isCompletedDragReady
                            ? {
                              touchAction: 'none',
                              WebkitUserSelect: 'none',
                              userSelect: 'none',
                            }
                            : undefined
                        }
                        className={`downloads-ext-badge flex h-[34px] w-[34px] shrink-0 items-center justify-center rounded-lg border font-mono font-bold uppercase leading-none select-none transition-all duration-150 ${
                          badgeStyle.label.length >= 4 ? 'text-[9.5px] tracking-tighter' : 'text-[10.5px] tracking-tight'
                        } ${badgeStyle.containerClass} ${badgeStyle.iconClass} ${isCompletedDragReady
                            ? 'cursor-grab active:cursor-grabbing group-hover:shadow-sm'
                            : ''
                          }`}
                      >
                        <span aria-hidden="true">{badgeStyle.label}</span>
                      </div>
                      <div className="min-w-0 flex-1 overflow-hidden">
                        <div className="flex items-center gap-1.5 min-w-0">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              onSelectTask(task);
                            }}
                            aria-label={task.file_name || 'download.bin'}
                            className="downloads-single-line flex-1 min-w-[72px] font-sans font-semibold tracking-[-0.01em] antialiased text-slate-900 dark:text-slate-100 group-hover:text-sky-700 dark:group-hover:text-cyan-300 transition-colors cursor-pointer"
                          >
                            <span>{task.file_name || 'download.bin'}</span>
                          </button>
                          {task.media_info && (
                            <span className="px-1.5 py-0.5 rounded text-[10px] font-sans tabular-nums font-bold tracking-wider bg-indigo-50 dark:bg-indigo-950/70 text-indigo-700 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-500/40 shrink-0 max-w-[82px] truncate">
                              {task.media_info.protocol}
                              {task.media_info.video_resolution
                                ? ` • ${task.media_info.video_resolution}`
                                : ''}
                            </span>
                          )}
                        </div>
                        <div className="downloads-row-url text-xs font-sans text-slate-500 dark:text-slate-400 truncate min-w-0" dir="ltr">
                          {task.url || ''}
                        </div>
                      </div>
                    </div>
                  </th>

                  {/* Size */}
                  <td
                    data-col="size"
                    className="py-2.5 px-2 whitespace-nowrap font-sans tabular-nums text-slate-800 dark:text-slate-200 text-end align-middle"
                  >
                    <div className="min-w-0 text-end">
                      <div className="font-medium">{formatBytes(task.downloaded_bytes)}</div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400">
                        {t('table.ofTotal', { total: formatBytes(task.total_size) })}
                      </div>
                    </div>
                  </td>

                  {/* Progress Bar & Multi-chunk preview */}
                  <td data-col="progress" className="py-2.5 px-2 whitespace-nowrap align-middle">
                    <div className="downloads-progress-inner min-w-0 w-full">
                      <div className="flex justify-between items-center gap-2 text-[11px] mb-1 font-sans tabular-nums">
                        <span className="font-semibold text-slate-800 dark:text-slate-100 whitespace-nowrap shrink-0">
                          {percent}%
                        </span>
                        <span className="text-[11px] text-slate-500 dark:text-slate-400 whitespace-nowrap shrink-0">
                          {segments.length > 1
                            ? t('table.chunksCount', { count: segments.length })
                            : t('table.singleStream')}
                        </span>
                      </div>
                      <div
                        className={`h-2 w-full bg-slate-200 dark:bg-slate-800 rounded-full overflow-hidden flex gap-[1px] p-[1px] transition-shadow duration-150 ${isDownloading ? 'octoheft-progress-active-track' : ''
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
                                className="h-full bg-slate-100 dark:bg-slate-700 rounded-full overflow-hidden relative"
                              >
                                <div
                                  style={{ width: `${segDonePct}%` }}
                                  className={`h-full rounded-full ${seg.status === 'completed'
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
                            className={`h-full rounded-full transition-all ${task.status === 'completed'
                                ? 'bg-emerald-500/90'
                                : 'octoheft-accent-bar'
                              } ${isDownloading ? 'octoheft-chunk-shimmer octoheft-chunk-active-glow' : ''}`}
                          />
                        )}
                      </div>
                    </div>
                  </td>

                  {/* Speed */}
                  <td
                    data-col="speed"
                    className="py-2.5 px-2 whitespace-nowrap font-sans tabular-nums font-medium text-end align-middle"
                  >
                    {task.status === 'downloading' ? (
                      <span className="accent-neon inline-block min-w-[84px] text-end text-sky-700 dark:text-cyan-300 font-semibold tabular-nums">
                        {formatSpeed(task.speed, language)}
                      </span>
                    ) : (
                      <span className="inline-block min-w-[84px] text-end text-slate-400 dark:text-slate-500">
                        --
                      </span>
                    )}
                  </td>

                  {/* ETA */}
                  <td
                    data-col="eta"
                    className="py-2.5 px-2 whitespace-nowrap font-sans tabular-nums text-slate-600 dark:text-slate-300 text-end align-middle"
                  >
                    <span className="tabular-nums">{task.status === 'downloading' ? formatEta(task.eta_seconds) : '--'}</span>
                  </td>

                  {/* Status */}
                  <td
                    data-col="status"
                    className="py-2.5 px-2 whitespace-nowrap text-center align-middle"
                  >
                    {getStatusBadge(task.status, task.error_message)}
                  </td>

                  {/* Actions */}
                  <td
                    data-col="actions"
                    className="py-2.5 px-1.5 sm:px-2 whitespace-nowrap text-end align-middle"
                  >
                    <div
                      className="flex items-center justify-end gap-0.5 shrink-0 opacity-40 group-hover:opacity-100 group-focus-within:opacity-100 transition-opacity duration-150"
                      onClick={(e) => e.stopPropagation()}
                    >
                      {task.status === 'downloading' ? (
                        <button
                          type="button"
                          onClick={() => onPause(task.id)}
                          title={t('table.pauseTitle')}
                          aria-label={t('table.pauseTitle')}
                          className="p-1 rounded-lg text-slate-500 dark:text-slate-400 hover:text-amber-700 dark:hover:text-amber-300 hover:bg-amber-50 dark:hover:bg-amber-950/50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-[var(--accent-primary)] focus-visible:-outline-offset-1 transition-all duration-150 active:scale-[0.98]"
                        >
                          <Pause className="h-4 w-4" />
                        </button>
                      ) : task.status !== 'completed' ? (
                        <button
                          type="button"
                          onClick={() => onResume(task.id)}
                          title={t('table.resumeTitle')}
                          aria-label={t('table.resumeTitle')}
                          className="p-1 rounded-lg text-slate-500 dark:text-slate-400 hover:text-sky-700 dark:hover:text-cyan-300 hover:bg-sky-50 dark:hover:bg-sky-950/60 focus-visible:outline focus-visible:outline-2 focus-visible:outline-[var(--accent-primary)] focus-visible:-outline-offset-1 transition-all duration-150 active:scale-[0.98]"
                        >
                          <Play className="h-4 w-4" />
                        </button>
                      ) : null}

                      {task.status === 'completed' && (
                        <>
                          <button
                            type="button"
                            onClick={() => onOpenFile(task.save_path)}
                            title={t('table.openFileTitle')}
                            aria-label={t('table.openFileTitle')}
                            className="p-1 rounded-lg text-slate-500 dark:text-slate-400 hover:text-sky-700 dark:hover:text-cyan-300 hover:bg-sky-50 dark:hover:bg-sky-950/60 focus-visible:outline focus-visible:outline-2 focus-visible:outline-[var(--accent-primary)] focus-visible:-outline-offset-1 transition-all duration-150 active:scale-[0.98]"
                          >
                            <ExternalLink className="h-4 w-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => onOpenFolder(task.save_path)}
                            title={t('table.openFolderTitle')}
                            aria-label={t('table.openFolderTitle')}
                            className="p-1 rounded-lg text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-700/70 focus-visible:outline focus-visible:outline-2 focus-visible:outline-[var(--accent-primary)] focus-visible:-outline-offset-1 transition-all duration-150 active:scale-[0.98]"
                          >
                            <Folder className="h-4 w-4" />
                          </button>
                        </>
                      )}

                      <button
                        type="button"
                        onClick={() => onSelectTask(task)}
                        title={t('table.inspectTitle')}
                        aria-label={t('table.inspectTitle')}
                        className="p-1 rounded-lg text-slate-500 dark:text-slate-400 hover:text-sky-700 dark:hover:text-cyan-300 hover:bg-sky-50 dark:hover:bg-sky-950/60 focus-visible:outline focus-visible:outline-2 focus-visible:outline-[var(--accent-primary)] focus-visible:-outline-offset-1 transition-all duration-150 active:scale-[0.98]"
                      >
                        <BarChart2 className="h-4 w-4" />
                      </button>

                      <button
                        type="button"
                        onClick={() => onDelete(task.id)}
                        title={t('table.deleteTitle')}
                        aria-label={t('table.deleteTitle')}
                        className="p-1 rounded-lg text-slate-500 dark:text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-500/10 dark:hover:bg-rose-500/15 focus-visible:outline focus-visible:outline-2 focus-visible:outline-[var(--accent-primary)] focus-visible:-outline-offset-1 transition-all duration-150 active:scale-[0.98]"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      )}
      </div>

      <DownloadContextMenu
        task={
          contextMenu
            ? safeTasks.find((tk) => tk.id === contextMenu.taskId) ?? null
            : null
        }
        position={contextMenu ? { x: contextMenu.x, y: contextMenu.y } : null}
        onClose={closeContextMenu}
        onOpenFile={onOpenFile}
        onOpenFolder={onOpenFolder}
        onPause={onPause}
        onResume={onResume}
        onCopyUrl={handleCopyUrl}
        onInspect={onSelectTask}
        onDelete={onDelete}
      />
    </div>
  );
};
