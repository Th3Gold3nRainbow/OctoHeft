import React, { useEffect, useRef } from 'react';
import { Play, Pause, Trash2, X } from 'lucide-react';
import { useI18n } from '../i18n';

interface FloatingSelectionDockProps {
  selectedCount: number;
  resumableCount: number;
  pausableCount: number;
  isBulkDeleting: boolean;
  disableEscapeClear?: boolean;
  onResumeSelected: () => void;
  onPauseSelected: () => void;
  onDeleteSelected: () => void;
  onClearSelection: () => void;
}

export const FloatingSelectionDock: React.FC<FloatingSelectionDockProps> = ({
  selectedCount,
  resumableCount,
  pausableCount,
  isBulkDeleting,
  disableEscapeClear = false,
  onResumeSelected,
  onPauseSelected,
  onDeleteSelected,
  onClearSelection,
}) => {
  const { t } = useI18n();
  const isVisible = selectedCount > 0;
  const lastCountRef = useRef<number>(selectedCount);

  if (selectedCount > 0) {
    lastCountRef.current = selectedCount;
  }

  const displayCount = isVisible ? selectedCount : lastCountRef.current;

  useEffect(() => {
    if (!isVisible || disableEscapeClear) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClearSelection();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isVisible, disableEscapeClear, onClearSelection]);

  return (
    <div
      aria-hidden={!isVisible}
      className={`octoheft-selection-dock-wrap absolute bottom-5 left-1/2 z-[35] -translate-x-1/2 transition-all duration-[260ms] ease-[cubic-bezier(0.34,1.56,0.64,1)] ${
        isVisible
          ? 'opacity-100 translate-y-0 scale-100 pointer-events-auto'
          : 'opacity-0 translate-y-5 scale-95 pointer-events-none'
      }`}
    >
      <div
        role="toolbar"
        aria-label={t('table.selectedCount', { count: displayCount })}
        className="octoheft-selection-dock flex items-center gap-1.5 rounded-full px-3 py-1.5 whitespace-nowrap select-none"
      >
        {/* Selected Counter Pill */}
        <span className="octoheft-accent-pill inline-flex items-center px-2.5 py-1 rounded-full text-[11px] font-sans font-semibold tabular-nums border">
          {t('table.selectedCount', { count: displayCount })}
        </span>

        <span
          aria-hidden="true"
          className="h-4 w-px bg-slate-200/90 dark:bg-white/10 mx-0.5 shrink-0"
        />

        {/* Resume Eligible Selected */}
        <button
          type="button"
          onClick={onResumeSelected}
          disabled={!isVisible || resumableCount === 0 || isBulkDeleting}
          title={t('contextMenu.resume')}
          aria-label={t('contextMenu.resume')}
          className="inline-flex items-center gap-1.5 h-7 px-2.5 rounded-full text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-900/[0.06] dark:hover:bg-white/10 hover:text-slate-950 dark:hover:text-white disabled:opacity-35 disabled:cursor-not-allowed transition-all duration-150 active:scale-[0.98]"
        >
          <Play className="h-3.5 w-3.5 octoheft-accent-primary shrink-0" aria-hidden="true" />
          <span>{t('contextMenu.resume')}</span>
        </button>

        {/* Pause Eligible Selected */}
        <button
          type="button"
          onClick={onPauseSelected}
          disabled={!isVisible || pausableCount === 0 || isBulkDeleting}
          title={t('contextMenu.pause')}
          aria-label={t('contextMenu.pause')}
          className="inline-flex items-center gap-1.5 h-7 px-2.5 rounded-full text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-amber-500/10 hover:text-amber-700 dark:hover:text-amber-300 disabled:opacity-35 disabled:cursor-not-allowed transition-all duration-150 active:scale-[0.98]"
        >
          <Pause className="h-3.5 w-3.5 text-amber-500 dark:text-amber-400 shrink-0" aria-hidden="true" />
          <span>{t('contextMenu.pause')}</span>
        </button>

        {/* Delete Selected (Crimson/Rose) */}
        <button
          type="button"
          onClick={onDeleteSelected}
          disabled={!isVisible || isBulkDeleting}
          title={t('contextMenu.delete')}
          aria-label={t('contextMenu.delete')}
          className="inline-flex items-center gap-1.5 h-7 px-2.5 rounded-full text-xs font-semibold text-[#e11d48] dark:text-[#fb7185] bg-rose-500/10 hover:bg-[#F43F5E]/20 border border-rose-500/25 disabled:opacity-40 disabled:cursor-not-allowed transition-all duration-150 active:scale-[0.98]"
        >
          <Trash2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span>{t('contextMenu.delete')}</span>
        </button>

        <span
          aria-hidden="true"
          className="h-4 w-px bg-slate-200/90 dark:bg-white/10 mx-0.5 shrink-0"
        />

        {/* Clear Selection */}
        <button
          type="button"
          onClick={onClearSelection}
          disabled={!isVisible}
          title={t('common.close')}
          aria-label={t('common.close')}
          className="inline-flex items-center justify-center h-7 w-7 rounded-full text-slate-500 dark:text-slate-400 hover:bg-slate-900/[0.06] dark:hover:bg-white/10 hover:text-slate-900 dark:hover:text-white transition-all duration-150 active:scale-[0.98]"
        >
          <X className="h-3.5 w-3.5" aria-hidden="true" />
        </button>
      </div>
    </div>
  );
};
