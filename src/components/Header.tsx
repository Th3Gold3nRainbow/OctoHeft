import React, { useState, useRef, useEffect, useCallback, useId, useMemo } from 'react';
import ReactDOM from 'react-dom';
import {
  Plus,
  Play,
  Pause,
  Gauge,
  Activity,
  Search,
  Layers,
  Calendar,
  FolderArchive,
  Settings,
  Sun,
  Moon,
  Clipboard,
  ClipboardCheck,
  Sparkles,
} from 'lucide-react';
import { invoke } from '@tauri-apps/api/core';
import { formatSpeed } from '../utils';
import { formatDisplayVersion } from '../utils/version';
import { useI18n } from '../i18n';
import { useTheme, ThemeMode } from '../hooks/useTheme';
import { UpdateInfo } from '../types';
import { WindowControls } from './WindowControls';
import { Tooltip } from './Tooltip';

interface HeaderProps {
  totalSpeed: number;
  activeCount: number;
  theme?: ThemeMode;
  onCycleTheme?: () => void;
  isWindowMaximized?: boolean;
  clipboardMonitorActive?: boolean;
  onToggleClipboardMonitor?: () => void;
  onClipboardMonitorChanged?: (active: boolean) => void;
  updateInfo?: UpdateInfo | null;
  onOpenUpdateModal?: () => void;
  onOpenAddModal: () => void;
  onOpenBatchModal: () => void;
  onOpenSchedulerModal: () => void;
  onOpenZipPreviewModal: () => void;
  onOpenSettingsModal: () => void;
  onResumeAll: () => void;
  onPauseAll: () => void;
  onSetGlobalSpeedLimit: (limit: number) => void;
  searchQuery: string;
  onSearchChange: (q: string) => void;
}

const POPOVER_WIDTH = 256;
const POPOVER_ESTIMATED_HEIGHT = 210;
const MINI_SPARK_SAMPLES = 22;
const MINI_SPARK_W = 44;
const MINI_SPARK_H = 16;

export const Header: React.FC<HeaderProps> = ({
  totalSpeed,
  activeCount,
  theme: propTheme,
  onCycleTheme,
  isWindowMaximized,
  clipboardMonitorActive: propClipboardActive,
  onToggleClipboardMonitor,
  onClipboardMonitorChanged,
  updateInfo,
  onOpenUpdateModal,
  onOpenAddModal,
  onOpenBatchModal,
  onOpenSchedulerModal,
  onOpenZipPreviewModal,
  onOpenSettingsModal,
  onResumeAll,
  onPauseAll,
  onSetGlobalSpeedLimit,
  searchQuery,
  onSearchChange,
}) => {
  const { t, dir, language } = useI18n();
  const { theme: hookTheme, cycleTheme: hookCycleTheme } = useTheme();
  const sparkId = useId();
  const sparkStrokeId = `${sparkId}-stroke`;
  const sparkFillId = `${sparkId}-fill`;
  const theme = propTheme ?? hookTheme;
  const cycleTheme = onCycleTheme ?? hookCycleTheme;
  const [speedSamples, setSpeedSamples] = useState<number[]>([]);
  const latestSpeedRef = useRef<number>(totalSpeed);
  latestSpeedRef.current = totalSpeed;
  const [internalClipboardActive, setInternalClipboardActive] = useState<boolean>(
    Boolean(propClipboardActive)
  );
  const clipboardMonitorActive = internalClipboardActive;
  const [speedLimit, setSpeedLimit] = useState<number>(0);

  useEffect(() => {
    if (propClipboardActive !== undefined) {
      setInternalClipboardActive(propClipboardActive);
    }
  }, [propClipboardActive]);

  useEffect(() => {
    let mounted = true;
    invoke<boolean>('get_clipboard_monitor_status')
      .then((status) => {
        if (!mounted) return;
        const active = Boolean(status);
        setInternalClipboardActive(active);
        onClipboardMonitorChanged?.(active);
      })
      .catch(() => {});
    return () => {
      mounted = false;
    };
  }, [onClipboardMonitorChanged]);

  const handleClipboardButtonClick = async () => {
    if (onToggleClipboardMonitor) {
      onToggleClipboardMonitor();
      return;
    }
    const next = !clipboardMonitorActive;
    try {
      const updated = await invoke<boolean>('toggle_clipboard_monitor', {
        enable: next,
      });
      const active = Boolean(updated);
      setInternalClipboardActive(active);
      onClipboardMonitorChanged?.(active);
    } catch (err) {
      console.error('Failed to toggle clipboard monitor:', err);
      if (!('__TAURI_INTERNALS__' in window)) {
        setInternalClipboardActive(next);
        onClipboardMonitorChanged?.(next);
      }
    }
  };
  const [isSpeedMenuOpen, setIsSpeedMenuOpen] = useState(false);
  const [customSliderMb, setCustomSliderMb] = useState<number>(0);
  const [popoverCoords, setPopoverCoords] = useState<{ top: number; left: number }>({
    top: 64,
    left: 12,
  });

  const toolbarRef = useRef<HTMLDivElement | null>(null);
  const speedBtnRef = useRef<HTMLButtonElement | null>(null);
  const speedPopoverRef = useRef<HTMLDivElement | null>(null);

  const speedOptions = [
    { label: t('header.unlimited'), bytes: 0 },
    { label: t('header.mbPerSec', { val: 1 }), bytes: 1024 * 1024 },
    { label: t('header.mbPerSec', { val: 5 }), bytes: 5 * 1024 * 1024 },
    { label: t('header.mbPerSec', { val: 10 }), bytes: 10 * 1024 * 1024 },
    { label: t('header.mbPerSec', { val: 25 }), bytes: 25 * 1024 * 1024 },
    { label: t('header.mbPerSec', { val: 50 }), bytes: 50 * 1024 * 1024 },
  ];

  const updatePopoverPosition = useCallback(() => {
    const btn = speedBtnRef.current;
    if (!btn) return;
    const rect = btn.getBoundingClientRect();
    const preferredLeft = dir === 'rtl' ? rect.left : rect.right - POPOVER_WIDTH;
    const clampedLeft = Math.max(
      12,
      Math.min(window.innerWidth - POPOVER_WIDTH - 12, preferredLeft)
    );
    let top = rect.bottom + 8;
    if (top + POPOVER_ESTIMATED_HEIGHT > window.innerHeight - 12) {
      top = Math.max(12, rect.top - POPOVER_ESTIMATED_HEIGHT - 8);
    }
    setPopoverCoords({ top, left: clampedLeft });
  }, [dir]);

  useEffect(() => {
    const bar = toolbarRef.current;
    if (!bar || 'focusGroup' in HTMLElement.prototype) return;

    const getItems = () =>
      Array.from(bar.querySelectorAll<HTMLButtonElement>('button')).filter((el) => !el.disabled);

    const initialItems = getItems();
    if (initialItems.length > 0) {
      const currentActive = initialItems.find((b) => b.tabIndex === 0) ?? initialItems[0];
      initialItems.forEach((b) => {
        b.tabIndex = b === currentActive ? 0 : -1;
      });
    }

    const handleFocusIn = (e: FocusEvent) => {
      const target = e.target as HTMLElement | null;
      if (!target) return;
      const items = getItems();
      const matched = items.find((b) => b === target || b.contains(target));
      if (!matched) return;
      items.forEach((b) => {
        b.tabIndex = b === matched ? 0 : -1;
      });
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;
      const items = getItems();
      if (items.length === 0) return;

      const active = document.activeElement as HTMLElement | null;
      const idx = items.findIndex((b) => b === active);
      if (idx < 0) return;

      const rtl = getComputedStyle(bar).direction === 'rtl';
      const steps: Record<string, number> = {
        ArrowRight: rtl ? -1 : 1,
        ArrowLeft: rtl ? 1 : -1,
      };

      let nextIdx: number | null = null;
      if (e.key in steps) {
        nextIdx = (idx + steps[e.key] + items.length) % items.length;
      } else if (e.key === 'Home') {
        nextIdx = 0;
      } else if (e.key === 'End') {
        nextIdx = items.length - 1;
      }

      if (nextIdx === null) return;
      e.preventDefault();
      const nextBtn = items[nextIdx];
      items.forEach((b) => {
        b.tabIndex = b === nextBtn ? 0 : -1;
      });
      nextBtn.focus();
    };

    bar.addEventListener('focusin', handleFocusIn);
    bar.addEventListener('keydown', handleKeyDown);
    return () => {
      bar.removeEventListener('focusin', handleFocusIn);
      bar.removeEventListener('keydown', handleKeyDown);
    };
  }, []);

  useEffect(() => {
    if (!isSpeedMenuOpen) return;
    updatePopoverPosition();

    const handleMouseDown = (e: MouseEvent) => {
      const target = e.target as Node;
      if (
        speedBtnRef.current?.contains(target) ||
        speedPopoverRef.current?.contains(target)
      ) {
        return;
      }
      setIsSpeedMenuOpen(false);
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setIsSpeedMenuOpen(false);
        speedBtnRef.current?.focus();
      }
    };

    const handleResize = () => updatePopoverPosition();

    document.addEventListener('mousedown', handleMouseDown);
    document.addEventListener('keydown', handleKeyDown);
    window.addEventListener('resize', handleResize);
    window.addEventListener('scroll', handleResize, true);

    return () => {
      document.removeEventListener('mousedown', handleMouseDown);
      document.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('resize', handleResize);
      window.removeEventListener('scroll', handleResize, true);
    };
  }, [isSpeedMenuOpen, updatePopoverPosition]);

  const handleSelectLimit = (bytes: number) => {
    setSpeedLimit(bytes);
    setCustomSliderMb(Math.round(bytes / (1024 * 1024)));
    onSetGlobalSpeedLimit(bytes);
  };

  const handleSliderChange = (mb: number) => {
    setCustomSliderMb(mb);
    const bytes = mb * 1024 * 1024;
    setSpeedLimit(bytes);
    onSetGlobalSpeedLimit(bytes);
  };

  const currentThemeLabel = theme === 'light' ? t('header.themeLight') : t('header.themeDark');
  const themeTooltip = t('header.themeTitle', { theme: currentThemeLabel });
  const liveStatusTitle = `${t('header.activeCount', { count: activeCount })} · ${formatSpeed(totalSpeed, language)}`;
  const speedLimitLabel =
    speedLimit === 0 ? t('header.unlimited') : formatSpeed(speedLimit, language);

  // Real-time circular buffer for Header mini-sparkline (zero idle CPU when inactive)
  useEffect(() => {
    if (activeCount <= 0 && totalSpeed <= 0) {
      setSpeedSamples((prev) => (prev.length > 0 ? [] : prev));
      return;
    }
    setSpeedSamples((prev) => {
      const next = [...prev, Math.max(0, totalSpeed)];
      return next.length > MINI_SPARK_SAMPLES ? next.slice(-MINI_SPARK_SAMPLES) : next;
    });
  }, [activeCount, totalSpeed]);

  useEffect(() => {
    if (activeCount <= 0) return;
    const id = window.setInterval(() => {
      setSpeedSamples((prev) => {
        const next = [...prev, Math.max(0, latestSpeedRef.current)];
        return next.length > MINI_SPARK_SAMPLES ? next.slice(-MINI_SPARK_SAMPLES) : next;
      });
    }, 450);
    return () => window.clearInterval(id);
  }, [activeCount]);

  const miniSpark = useMemo(() => {
    const isActive = activeCount > 0 || totalSpeed > 0;
    if (!isActive || speedSamples.length === 0) {
      return { isActive: false, linePath: '', areaPath: '', tipX: MINI_SPARK_W - 2, tipY: MINI_SPARK_H / 2 };
    }
    const pts = speedSamples.length === 1 ? [speedSamples[0], speedSamples[0]] : speedSamples;
    const peak = Math.max(...pts, 1024);
    const padY = 2.5;
    const usableW = MINI_SPARK_W - 2.5;
    const stepX = usableW / Math.max(1, pts.length - 1);
    const coords = pts.map((v, idx) => {
      const x = idx * stepX;
      const ratio = Math.min(1, Math.max(0, v / peak));
      const y = MINI_SPARK_H - padY - ratio * (MINI_SPARK_H - padY * 2);
      return { x, y };
    });
    const linePath = coords
      .map((p, idx) => `${idx === 0 ? 'M' : 'L'}${p.x.toFixed(1)},${p.y.toFixed(1)}`)
      .join(' ');
    const last = coords[coords.length - 1];
    const areaPath = `${linePath} L${last.x.toFixed(1)},${MINI_SPARK_H} L0,${MINI_SPARK_H} Z`;
    return { isActive: true, linePath, areaPath, tipX: last.x, tipY: last.y };
  }, [activeCount, totalSpeed, speedSamples]);

  return (
    <header
      data-tauri-drag-region
      className="octoheft-header card-surface border-b border-slate-200/80 dark:border-slate-700/80 bg-white/80 dark:bg-slate-900/85 backdrop-blur-md h-[52px] px-3 shrink-0 select-none flex items-center"
    >
      <div
        ref={toolbarRef}
        role="toolbar"
        aria-label={t('header.toolbarLabel')}
        data-tauri-drag-region
        className="flex items-center gap-2 flex-nowrap w-full h-full min-w-0"
        {...({ focusgroup: 'toolbar wrap' } as Record<string, string>)}
      >
        {/* Left Zone: Elastic Search & Filter */}
        <search className="relative flex-[1_1_160px] min-w-[100px] lg:min-w-[120px] max-w-[260px]">
          <Search
            className="absolute start-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-slate-400 dark:text-slate-400 pointer-events-none"
            aria-hidden="true"
          />
          <input
            type="search"
            aria-label={t('header.searchPlaceholder')}
            placeholder={t('header.searchPlaceholder')}
            value={searchQuery}
            onChange={(e) => onSearchChange(e.target.value)}
            spellCheck={false}
            className="h-8 w-full rounded-lg bg-slate-50/90 dark:bg-slate-800/90 border border-slate-200/90 dark:border-slate-700 ps-8 pe-2.5 text-xs text-slate-900 dark:text-slate-100 placeholder-slate-400 focus:bg-white dark:focus:bg-slate-900 focus:border-[var(--accent-primary)] focus:outline-none focus:ring-2 focus:ring-[var(--accent-primary)]/20 transition-colors"
          />
        </search>

        {/* Center-Left Zone: Live Speed Pill + Primary Action + Global Controls */}
        <div
          role="group"
          aria-label={t('header.transferGroupLabel')}
          className="flex items-center gap-1.5 shrink-0 flex-nowrap whitespace-nowrap"
        >
          <div
            role="status"
            aria-live="off"
            title={liveStatusTitle}
            className={`inline-flex items-center gap-1.5 h-8 px-2.5 rounded-lg border text-xs whitespace-nowrap transition-colors ${
              totalSpeed > 0
                ? 'octoheft-accent-pill'
                : 'octoheft-subcard bg-slate-50/90 dark:bg-slate-800/85 border-slate-200/90 dark:border-slate-700 text-slate-600 dark:text-slate-300'
            }`}
          >
            <Activity
              className={`h-3.5 w-3.5 shrink-0 ${
                totalSpeed > 0
                  ? 'octoheft-accent-primary animate-pulse'
                  : 'text-slate-400 dark:text-slate-400'
              }`}
              aria-hidden="true"
            />
            <span className="xl:hidden font-sans text-[11px] font-semibold tabular-nums text-slate-700 dark:text-slate-200">
              {activeCount}
            </span>
            <span className="hidden xl:inline font-sans tabular-nums text-[10.5px] font-semibold uppercase tracking-[0.06em] text-slate-600 dark:text-slate-300">
              {t('header.activeCount', { count: activeCount })}
            </span>
            <span className="text-slate-300 dark:text-slate-600" aria-hidden="true">
              ·
            </span>
            <span
              className="octoheft-accent-text font-sans tabular-nums font-bold inline-block min-w-[56px] xl:min-w-[74px] text-end"
            >
              {formatSpeed(totalSpeed, language)}
            </span>
            <svg
              width={MINI_SPARK_W}
              height={MINI_SPARK_H}
              viewBox={`0 0 ${MINI_SPARK_W} ${MINI_SPARK_H}`}
              className="hidden sm:block shrink-0 ms-1 overflow-visible"
              aria-hidden="true"
            >
              <defs>
                <linearGradient id={sparkStrokeId} x1="0" y1="0" x2="1" y2="0">
                  <stop offset="0%" stopColor="var(--accent-start)" />
                  <stop offset="50%" stopColor="var(--accent-mid)" />
                  <stop offset="100%" stopColor="var(--accent-end)" />
                </linearGradient>
                <linearGradient id={sparkFillId} x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="var(--accent-mid)" stopOpacity="0.35" />
                  <stop offset="58%" stopColor="var(--accent-end)" stopOpacity="0.11" />
                  <stop offset="100%" stopColor="var(--accent-end)" stopOpacity="0" />
                </linearGradient>
              </defs>
              {miniSpark.isActive && miniSpark.linePath ? (
                <>
                  <path d={miniSpark.areaPath} fill={`url(#${sparkFillId})`} />
                  <path
                    d={miniSpark.linePath}
                    fill="none"
                    stroke={`url(#${sparkStrokeId})`}
                    strokeWidth="1.8"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                  <circle
                    cx={miniSpark.tipX}
                    cy={miniSpark.tipY}
                    r="2.4"
                    fill="var(--accent-end)"
                    opacity="0.35"
                    className="octoheft-speed-dot-ping"
                  />
                  <circle
                    cx={miniSpark.tipX}
                    cy={miniSpark.tipY}
                    r="1.9"
                    fill="var(--accent-end)"
                  />
                </>
              ) : (
                <line
                  x1="1"
                  y1={MINI_SPARK_H / 2}
                  x2={MINI_SPARK_W - 1}
                  y2={MINI_SPARK_H / 2}
                  stroke="currentColor"
                  strokeWidth="1.25"
                  strokeLinecap="round"
                  opacity="0.3"
                />
              )}
            </svg>
          </div>

          <button
            type="button"
            onClick={onOpenAddModal}
            className="octoheft-toolbar-btn octoheft-btn-accent inline-flex items-center gap-1.5 h-8 px-3 rounded-lg text-xs font-semibold border shrink-0 whitespace-nowrap active:scale-[0.98]"
          >
            <Plus className="h-3.5 w-3.5 stroke-[2.5] shrink-0" aria-hidden="true" />
            <span>{t('header.addUrl')}</span>
          </button>

          <div className="inline-flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={onResumeAll}
              title={t('header.resumeAll')}
              aria-label={t('header.resumeAll')}
              className="octoheft-toolbar-btn octoheft-subcard inline-flex items-center justify-center h-8 w-8 rounded-lg bg-white/90 dark:bg-slate-800/90 border border-slate-200/90 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-sky-50 dark:hover:bg-sky-950/60 hover:text-sky-700 dark:hover:text-cyan-300 hover:border-sky-300 dark:hover:border-cyan-500/40 shadow-sm transition-all duration-150 active:scale-[0.98]"
            >
              <Play className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={onPauseAll}
              title={t('header.pauseAll')}
              aria-label={t('header.pauseAll')}
              className="octoheft-toolbar-btn octoheft-subcard inline-flex items-center justify-center h-8 w-8 rounded-lg bg-white/90 dark:bg-slate-800/90 border border-slate-200/90 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-amber-50 dark:hover:bg-amber-950/50 hover:text-amber-700 dark:hover:text-amber-300 hover:border-amber-300 dark:hover:border-amber-500/40 shadow-sm transition-all duration-150 active:scale-[0.98]"
            >
              <Pause className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>
        </div>

        {/* Flexible Draggable Titlebar Spacer */}
        <div
          data-tauri-drag-region
          aria-hidden="true"
          className="flex-1 min-w-[8px] h-full"
        />

        {/* Right Zone: Update Badge + 2 Grouped Utility Pills + Window Controls */}
        <div className="flex items-center gap-1.5 shrink-0 flex-nowrap">
          {updateInfo?.available && onOpenUpdateModal && (
            <Tooltip
              content={t('update.updateAvailableTitle', { version: formatDisplayVersion(updateInfo.latest_version) })}
            >
              <button
                type="button"
                onClick={onOpenUpdateModal}
                aria-label={t('update.updateAvailableTitle', { version: formatDisplayVersion(updateInfo.latest_version) })}
                className="octoheft-toolbar-btn group relative inline-flex items-center gap-1.5 h-8 px-2.5 rounded-lg bg-gradient-to-r from-sky-500/20 via-cyan-500/25 to-sky-500/20 dark:from-sky-500/30 dark:via-cyan-400/35 dark:to-sky-500/30 border border-sky-400/50 dark:border-cyan-400/60 text-sky-700 dark:text-cyan-300 font-semibold text-xs shadow-[0_0_12px_rgba(14,165,233,0.35)] hover:shadow-[0_0_20px_rgba(14,165,233,0.6)] transition-all animate-pulse focus-visible:relative focus-visible:z-10 shrink-0"
              >
                <Sparkles className="h-3.5 w-3.5 text-sky-600 dark:text-cyan-400 shrink-0" aria-hidden="true" />
                <span className="hidden xl:inline whitespace-nowrap font-medium">
                  {t('update.badgeText', { version: formatDisplayVersion(updateInfo.latest_version) })}
                </span>
                <span className="relative flex h-2 w-2 shrink-0">
                  <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-cyan-400 opacity-75" />
                  <span className="relative inline-flex rounded-full h-2 w-2 bg-cyan-500" />
                </span>
              </button>
            </Tooltip>
          )}

          {/* Group 1: Controls, Queues & Tools */}
          <div
            role="group"
            aria-label={t('header.utilitiesGroupLabel')}
            className="card-surface inline-flex items-center flex-nowrap h-8 rounded-lg bg-white/85 dark:bg-slate-800/90 backdrop-blur-md border border-slate-200/90 dark:border-slate-700 shadow-sm whitespace-nowrap shrink-0"
          >
            {/* Speed Limiter Portal Popover Trigger */}
            <Tooltip
              content={`${t('header.speedLimiter')}: ${speedLimitLabel}`}
              disabled={isSpeedMenuOpen}
            >
              <button
                ref={speedBtnRef}
                type="button"
                aria-haspopup="dialog"
                aria-expanded={isSpeedMenuOpen}
                aria-label={`${t('header.speedLimiter')}: ${speedLimitLabel}`}
                onClick={() => setIsSpeedMenuOpen((prev) => !prev)}
                className={`octoheft-toolbar-btn rounded-s-lg inline-flex items-center justify-center gap-1.5 h-8 text-xs font-medium whitespace-nowrap border-e border-slate-200/80 dark:border-slate-700/80 focus-visible:relative focus-visible:z-10 ${
                  speedLimit > 0 ? 'px-2' : 'w-8 xl:w-auto xl:px-2.5'
                } ${
                  isSpeedMenuOpen || speedLimit > 0
                    ? 'octoheft-accent-pill'
                    : 'text-slate-700 dark:text-slate-200 hover:bg-slate-100/80 dark:hover:bg-slate-700/70 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                <Gauge className="h-3.5 w-3.5 octoheft-accent-primary shrink-0" aria-hidden="true" />
                {speedLimit > 0 ? (
                  <span className="font-mono tabular-nums text-[11px] font-semibold">
                    {speedLimitLabel}
                  </span>
                ) : (
                  <span className="hidden xl:inline tabular-nums">
                    {speedLimitLabel}
                  </span>
                )}
              </button>
            </Tooltip>

            {isSpeedMenuOpen &&
              ReactDOM.createPortal(
                <div
                  ref={speedPopoverRef}
                  role="dialog"
                  aria-label={t('header.speedLimiter')}
                  style={{
                    position: 'fixed',
                    top: `${popoverCoords.top}px`,
                    left: `${popoverCoords.left}px`,
                    width: `${POPOVER_WIDTH}px`,
                    zIndex: 99999,
                  }}
                  className="card-surface rounded-xl bg-white/95 dark:bg-slate-900/95 backdrop-blur-xl border border-slate-200 dark:border-slate-700 shadow-2xl shadow-slate-900/15 dark:shadow-black/50 p-3.5 text-xs space-y-3"
                >
                  <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-700/80 pb-2">
                    <span className="font-semibold text-slate-800 dark:text-slate-100">
                      {t('header.speedLimiter')}
                    </span>
                    <span className="octoheft-accent-text font-mono tabular-nums font-bold">
                      {speedLimit === 0
                        ? t('header.unlimited')
                        : t('header.mbPerSec', { val: customSliderMb })}
                    </span>
                  </div>

                  <div>
                    <input
                      type="range"
                      min="0"
                      max="50"
                      step="1"
                      aria-label={t('header.speedLimiter')}
                      value={customSliderMb}
                      onChange={(e) => handleSliderChange(parseInt(e.target.value, 10))}
                      className="w-full h-1.5 bg-slate-200 dark:bg-slate-700 rounded-lg appearance-none cursor-pointer"
                    />
                    <div className="flex justify-between text-[10px] font-mono tabular-nums text-slate-500 dark:text-slate-400 mt-1">
                      <span>{t('header.zeroUnlimited')}</span>
                      <span>{t('header.mbPerSec', { val: 25 })}</span>
                      <span>{t('header.mbPerSec', { val: 50 })}</span>
                    </div>
                  </div>

                  <div className="grid grid-cols-3 gap-1.5 pt-1">
                    {speedOptions.map((opt) => (
                      <button
                        type="button"
                        key={opt.bytes}
                        onClick={() => handleSelectLimit(opt.bytes)}
                        className={`px-1.5 py-1.5 rounded-lg text-[11px] font-mono tabular-nums font-medium transition-colors border ${
                          speedLimit === opt.bytes
                            ? 'octoheft-btn-accent font-semibold'
                            : 'octoheft-subcard bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-700'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>,
                document.body
              )}

            <Tooltip content={t('header.batchTitle')}>
              <button
                type="button"
                onClick={onOpenBatchModal}
                aria-label={t('header.batch')}
                className="octoheft-toolbar-btn inline-flex items-center justify-center h-8 w-8 text-sky-600 dark:text-sky-400 hover:bg-sky-50 dark:hover:bg-sky-950/60 hover:text-sky-700 dark:hover:text-cyan-300 border-e border-slate-200/80 dark:border-slate-700/80 transition-all duration-150 active:scale-[0.98] focus-visible:relative focus-visible:z-10"
              >
                <Layers className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </Tooltip>

            <Tooltip content={t('header.schedulerTitle')}>
              <button
                type="button"
                onClick={onOpenSchedulerModal}
                aria-label={t('header.scheduler')}
                className="octoheft-toolbar-btn inline-flex items-center justify-center h-8 w-8 text-indigo-600 dark:text-indigo-400 hover:bg-indigo-50 dark:hover:bg-indigo-950/60 hover:text-indigo-700 dark:hover:text-indigo-300 border-e border-slate-200/80 dark:border-slate-700/80 transition-all duration-150 active:scale-[0.98] focus-visible:relative focus-visible:z-10"
              >
                <Calendar className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </Tooltip>

            <Tooltip content={t('header.zipPreviewTitle')}>
              <button
                type="button"
                onClick={onOpenZipPreviewModal}
                aria-label={t('header.zipPreview')}
                className="octoheft-toolbar-btn inline-flex items-center justify-center h-8 w-8 text-amber-600 dark:text-amber-400 hover:bg-amber-50 dark:hover:bg-amber-950/50 hover:text-amber-700 dark:hover:text-amber-300 border-e border-slate-200/80 dark:border-slate-700/80 transition-all duration-150 active:scale-[0.98] focus-visible:relative focus-visible:z-10"
              >
                <FolderArchive className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </Tooltip>

            {/* Clipboard Monitor Toggle */}
            <Tooltip content={t('header.clipboardMonitorTitle')}>
              <button
                type="button"
                aria-pressed={clipboardMonitorActive}
                onClick={handleClipboardButtonClick}
                aria-label={t('header.clipboardMonitor')}
                data-clipboard-monitor={clipboardMonitorActive ? 'active' : 'inactive'}
                className="octoheft-toolbar-btn rounded-e-lg relative inline-flex items-center justify-center h-8 w-8 text-slate-600 dark:text-slate-300 hover:bg-sky-50/80 dark:hover:bg-sky-950/60 hover:text-sky-700 dark:hover:text-cyan-300 transition-all duration-150 active:scale-[0.98] focus-visible:relative focus-visible:z-10 shrink-0"
              >
                <span className="relative inline-flex items-center justify-center">
                  {clipboardMonitorActive ? (
                    <ClipboardCheck
                      className="h-3.5 w-3.5 drop-shadow-[0_0_6px_rgba(var(--accent-rgb),0.65)]"
                      aria-hidden="true"
                    />
                  ) : (
                    <Clipboard className="h-3.5 w-3.5" aria-hidden="true" />
                  )}
                  {clipboardMonitorActive && (
                    <span
                      className="octoheft-accent-bar absolute -top-1 -end-1 h-2 w-2 rounded-full ring-2 ring-white dark:ring-slate-800 shadow-[0_0_6px_rgba(var(--accent-rgb),0.95)]"
                      aria-hidden="true"
                    />
                  )}
                </span>
              </button>
            </Tooltip>
          </div>

          {/* Fine Vertical Separator Between Tools and Appearance/Settings */}
          <span
            aria-hidden="true"
            className="mx-0.5 h-4 w-px bg-slate-300/80 dark:bg-white/[0.12] shrink-0"
          />

          {/* Group 2: Appearance & Settings */}
          <div
            role="group"
            aria-label={t('header.settings')}
            className="card-surface inline-flex items-center flex-nowrap h-8 rounded-lg bg-white/85 dark:bg-slate-800/90 backdrop-blur-md border border-slate-200/90 dark:border-slate-700 shadow-sm whitespace-nowrap shrink-0"
          >
            {/* 2-Way Theme Toggle Button (Light <-> Dark) */}
            <Tooltip content={themeTooltip}>
              <button
                type="button"
                onClick={cycleTheme}
                aria-label={themeTooltip}
                data-theme-toggle={theme}
                className="octoheft-toolbar-btn rounded-s-lg inline-flex items-center justify-center h-8 w-8 border-e border-slate-200/80 dark:border-slate-700/80 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700/70 transition-all duration-150 active:scale-[0.98] focus-visible:relative focus-visible:z-10 shrink-0"
              >
                {theme === 'light' ? (
                  <Sun className="h-3.5 w-3.5 text-amber-500" aria-hidden="true" />
                ) : (
                  <Moon className="h-3.5 w-3.5 text-blue-400" aria-hidden="true" />
                )}
              </button>
            </Tooltip>

            <Tooltip content={t('header.settingsTitle')}>
              <button
                type="button"
                onClick={onOpenSettingsModal}
                aria-label={t('header.settings')}
                className="octoheft-toolbar-btn rounded-e-lg inline-flex items-center justify-center h-8 w-8 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700/70 hover:text-slate-900 dark:hover:text-white transition-all duration-150 active:scale-[0.98] focus-visible:relative focus-visible:z-10 shrink-0"
              >
                <Settings className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </Tooltip>
          </div>

          <WindowControls isMaximized={Boolean(isWindowMaximized)} />
        </div>
      </div>
    </header>
  );
};
