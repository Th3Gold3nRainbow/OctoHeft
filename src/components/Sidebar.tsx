import React, { useCallback, useState } from 'react';
import { DiskSpaceStats, DownloadCategory, DownloadTask } from '../types';
import { formatBytes } from '../utils';
import { formatDisplayVersion } from '../utils/version';
import { useAppVersion } from '../hooks/useAppVersion';
import { useI18n } from '../i18n';
import { Tooltip } from './Tooltip';
import {
  FolderArchive,
  Terminal,
  Video,
  FileText,
  Music,
  Layers,
  ArrowDownCircle,
  CheckCircle2,
  PauseCircle,
  Clapperboard,
  ListChecks,
  HardDrive,
  ArrowUpRight,
  PanelLeftClose,
  PanelLeftOpen,
} from 'lucide-react';

export const SIDEBAR_COLLAPSED_STORAGE_KEY = 'octoheft_sidebar_collapsed';

function readInitialSidebarCollapsed(): boolean {
  try {
    return window.localStorage.getItem(SIDEBAR_COLLAPSED_STORAGE_KEY) === 'true';
  } catch {
    return false;
  }
}

interface SidebarProps {
  activeView: 'downloads' | 'octomedia';
  onSelectView: (view: 'downloads' | 'octomedia') => void;
  currentCategory: DownloadCategory;
  onSelectCategory: (cat: DownloadCategory) => void;
  currentStatus: string;
  onSelectStatus: (status: string) => void;
  tasks: DownloadTask[];
  diskStats: DiskSpaceStats | null;
  sessionDownloadedBytes: number;
  onOpenDownloadsFolder?: () => void;
}

export const Sidebar: React.FC<SidebarProps> = ({
  activeView,
  onSelectView,
  currentCategory,
  onSelectCategory,
  currentStatus,
  onSelectStatus,
  tasks,
  diskStats,
  sessionDownloadedBytes,
  onOpenDownloadsFolder,
}) => {
  const { t, language } = useI18n();
  const appVersion = useAppVersion();
  const [collapsed, setCollapsed] = useState<boolean>(readInitialSidebarCollapsed);

  const toggleCollapsed = useCallback(() => {
    setCollapsed((prev) => {
      const next = !prev;
      try {
        window.localStorage.setItem(SIDEBAR_COLLAPSED_STORAGE_KEY, next ? 'true' : 'false');
      } catch {
        // Ignore storage errors
      }
      return next;
    });
  }, []);

  const categories: { id: DownloadCategory; label: string; icon: React.ReactNode }[] = [
    { id: 'all', label: t('sidebar.category.all'), icon: <Layers className="h-4 w-4" /> },
    {
      id: 'compressed',
      label: t('sidebar.category.compressed'),
      icon: <FolderArchive className="h-4 w-4" />,
    },
    { id: 'programs', label: t('sidebar.category.programs'), icon: <Terminal className="h-4 w-4" /> },
    { id: 'video', label: t('sidebar.category.video'), icon: <Video className="h-4 w-4" /> },
    {
      id: 'documents',
      label: t('sidebar.category.documents'),
      icon: <FileText className="h-4 w-4" />,
    },
    { id: 'audio', label: t('sidebar.category.audio'), icon: <Music className="h-4 w-4" /> },
  ];

  const statuses = [
    {
      id: 'all',
      label: t('sidebar.status.all'),
      icon: <Layers className="h-4 w-4 text-slate-500 dark:text-slate-400 shrink-0" />,
    },
    {
      id: 'downloading',
      label: t('sidebar.status.downloading'),
      icon: <ArrowDownCircle className="h-4 w-4 octoheft-accent-primary shrink-0" />,
    },
    {
      id: 'completed',
      label: t('sidebar.status.completed'),
      icon: <CheckCircle2 className="h-4 w-4 text-emerald-600 dark:text-emerald-400 shrink-0" />,
    },
    {
      id: 'paused',
      label: t('sidebar.status.paused'),
      icon: <PauseCircle className="h-4 w-4 text-amber-600 dark:text-amber-400 shrink-0" />,
    },
  ];

  const safeTasks = Array.isArray(tasks) ? tasks : [];

  const getCategoryCount = (cat: DownloadCategory) => {
    if (cat === 'all') return safeTasks.length;
    return safeTasks.filter((tk) => tk.category === cat).length;
  };

  const getStatusCount = (st: string) => {
    if (st === 'all') return safeTasks.length;
    return safeTasks.filter((tk) => tk.status === st).length;
  };

  const maybeWrapTooltip = (label: string, node: React.ReactElement) => {
    if (!collapsed) return node;
    return (
      <Tooltip content={label} placement="bottom" className="block w-full">
        {node}
      </Tooltip>
    );
  };

  return (
    <aside
      data-collapsed={collapsed ? 'true' : 'false'}
      className={`card-surface relative z-10 ${
        collapsed ? 'w-[68px] px-2 py-3' : 'w-56 p-3'
      } transition-[width,padding] duration-200 ease-out motion-reduce:transition-none bg-slate-100/90 dark:bg-slate-900/90 backdrop-blur-md border-e border-slate-200/80 dark:border-slate-800 dark:border-t dark:border-t-white/[0.07] flex flex-col gap-2.5 min-h-0 shrink-0 select-none`}
    >
      <div
        aria-hidden="true"
        className="octoheft-logo-glow pointer-events-none absolute inset-x-0 top-0 h-36"
      />

      {/* Brand Header + Collapse Toggle */}
      <div
        data-tauri-drag-region
        className={`relative z-10 flex items-center ${
          collapsed ? 'flex-col gap-2 px-0' : 'justify-between gap-2 px-2'
        } pt-0.5 shrink-0`}
      >
        <div data-tauri-drag-region className="flex items-center gap-2.5 min-w-0">
          <div data-tauri-drag-region className="relative shrink-0">
            <span
              aria-hidden="true"
              className="octoheft-brand-icon-halo pointer-events-none absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 h-14 w-14 rounded-full"
            />
            <img
              src="./octoheft-logo.png"
              alt="OctoHeft"
              width={34}
              height={34}
              draggable={false}
              className="relative z-10 h-8 w-8 rounded-lg drop-shadow-sm object-contain pointer-events-none"
            />
          </div>
          {!collapsed && (
            <div data-tauri-drag-region className="min-w-0">
              <span
                data-tauri-drag-region
                className="font-bold text-sm tracking-[-0.02em] text-slate-900 dark:text-slate-100 flex items-center gap-1.5 whitespace-nowrap"
              >
                <span data-tauri-drag-region className="text-display-gradient text-[15px]">
                  OctoHeft
                </span>
                <span
                  data-tauri-drag-region
                  className="octoheft-accent-pill text-[10px] font-sans tabular-nums tracking-normal px-1.5 py-0.5 rounded border font-semibold whitespace-nowrap shrink-0"
                >
                  {formatDisplayVersion(appVersion)}
                </span>
              </span>
              <p
                data-tauri-drag-region
                className="text-[11px] text-slate-500 dark:text-slate-400 truncate"
              >
                {t('sidebar.subtitle')}
              </p>
            </div>
          )}
        </div>

        <Tooltip
          content={collapsed ? t('sidebar.expandSidebar') : t('sidebar.collapseSidebar')}
          placement="bottom"
        >
          <button
            type="button"
            onClick={toggleCollapsed}
            aria-label={collapsed ? t('sidebar.expandSidebar') : t('sidebar.collapseSidebar')}
            aria-expanded={!collapsed}
            className="inline-flex items-center justify-center h-7 w-7 rounded-lg text-slate-400 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-200/70 dark:hover:bg-white/[0.08] transition-all duration-150 active:scale-[0.96] shrink-0"
          >
            {collapsed ? (
              <PanelLeftOpen className="h-3.5 w-3.5 rtl:rotate-180" aria-hidden="true" />
            ) : (
              <PanelLeftClose className="h-3.5 w-3.5 rtl:rotate-180" aria-hidden="true" />
            )}
          </button>
        </Tooltip>
      </div>

      <div className="sidebar-scroll relative z-10 flex-1 min-h-0 overflow-y-auto space-y-3 px-0.5">
        {/* Workspace View Switcher */}
        <div>
          {!collapsed && (
            <span className="px-2 text-[10px] font-bold uppercase tracking-[0.08em] text-slate-500 dark:text-slate-400 mb-1.5 block">
              {t('sidebar.workspace')}
            </span>
          )}
          <nav aria-label={t('sidebar.workspace')} className="space-y-0.5 p-0.5">
            {maybeWrapTooltip(
              safeTasks.length > 0
                ? `${t('sidebar.viewDownloads')} (${safeTasks.length})`
                : t('sidebar.viewDownloads'),
              <button
                type="button"
                aria-current={activeView === 'downloads' ? 'page' : undefined}
                aria-label={t('sidebar.viewDownloads')}
                onClick={() => onSelectView('downloads')}
                className={`w-full flex items-center ${
                  collapsed ? 'justify-center px-0' : 'justify-between px-2.5'
                } py-1 min-h-[30px] rounded-lg text-xs transition-all duration-150 active:scale-[0.98] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[var(--accent-primary)] focus-visible:outline-offset-2 ${
                  activeView === 'downloads'
                    ? 'octoheft-subcard octoheft-accent-nav-active font-semibold shadow-sm border'
                    : 'border border-transparent text-slate-700 dark:text-slate-300 font-medium hover:bg-white/80 dark:hover:bg-[#242429] hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                <span className="flex items-center gap-2.5 min-w-0">
                  <ListChecks
                    className={`h-4 w-4 shrink-0 ${
                      activeView === 'downloads'
                        ? 'octoheft-accent-primary'
                        : 'text-slate-500 dark:text-slate-400'
                    }`}
                    aria-hidden="true"
                  />
                  {!collapsed && <span className="truncate">{t('sidebar.viewDownloads')}</span>}
                </span>
                {!collapsed && safeTasks.length > 0 && (
                  <span className="text-[10px] font-sans tabular-nums px-1.5 py-0.5 rounded-full bg-slate-200/80 dark:bg-slate-800 text-slate-700 dark:text-slate-300 shrink-0">
                    {safeTasks.length}
                  </span>
                )}
              </button>
            )}

            {maybeWrapTooltip(
              `${t('sidebar.viewOctoMedia')} (${t('sidebar.octoMediaBadge')})`,
              <button
                type="button"
                aria-current={activeView === 'octomedia' ? 'page' : undefined}
                aria-label={t('sidebar.viewOctoMedia')}
                onClick={() => onSelectView('octomedia')}
                className={`w-full flex items-center ${
                  collapsed ? 'justify-center px-0' : 'justify-between px-2.5'
                } py-1 min-h-[30px] rounded-lg text-xs transition-all duration-150 active:scale-[0.98] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[var(--accent-primary)] focus-visible:outline-offset-2 ${
                  activeView === 'octomedia'
                    ? 'octoheft-subcard octoheft-accent-nav-active font-semibold shadow-sm border'
                    : 'border border-transparent text-slate-700 dark:text-slate-300 font-medium hover:bg-white/80 dark:hover:bg-[#242429] hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                <span className="flex items-center gap-2.5 min-w-0">
                  <Clapperboard
                    className={`h-4 w-4 shrink-0 ${
                      activeView === 'octomedia'
                        ? 'octoheft-accent-primary'
                        : 'octoheft-accent-primary opacity-80'
                    }`}
                    aria-hidden="true"
                  />
                  {!collapsed && <span className="truncate">{t('sidebar.viewOctoMedia')}</span>}
                </span>
                {!collapsed && (
                  <span className="octoheft-accent-pill text-[10px] font-sans tabular-nums px-1.5 py-0.5 rounded border font-bold shrink-0">
                    {t('sidebar.octoMediaBadge')}
                  </span>
                )}
              </button>
            )}
          </nav>
        </div>

        {collapsed && <div className="h-px bg-slate-200/80 dark:bg-white/[0.06] mx-1.5" />}

        {/* Categories Section */}
        <div>
          {!collapsed && (
            <span className="px-2 text-[10px] font-bold uppercase tracking-[0.08em] text-slate-500 dark:text-slate-400 mb-1.5 block">
              {t('sidebar.categories')}
            </span>
          )}
          <nav aria-label={t('sidebar.categories')} className="space-y-0.5 p-0.5">
            {categories.map((cat) => {
              const count = getCategoryCount(cat.id);
              const isActive = activeView === 'downloads' && currentCategory === cat.id;

              return (
                <React.Fragment key={cat.id}>
                  {maybeWrapTooltip(
                    count > 0 ? `${cat.label} (${count})` : cat.label,
                    <button
                      type="button"
                      aria-label={cat.label}
                      onClick={() => {
                        onSelectCategory(cat.id);
                        onSelectView('downloads');
                      }}
                      className={`w-full flex items-center ${
                        collapsed ? 'justify-center px-0' : 'justify-between px-2.5'
                      } py-1 min-h-[30px] rounded-lg text-xs transition-all duration-150 active:scale-[0.98] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[var(--accent-primary)] focus-visible:outline-offset-2 ${
                        isActive
                          ? 'octoheft-subcard octoheft-accent-nav-active font-semibold shadow-sm border'
                          : 'border border-transparent text-slate-600 dark:text-slate-300 font-medium hover:bg-white/80 dark:hover:bg-[#242429] hover:text-slate-900 dark:hover:text-white'
                      }`}
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span
                          className={`shrink-0 ${
                            isActive
                              ? 'octoheft-accent-primary'
                              : 'text-slate-500 dark:text-slate-400'
                          }`}
                        >
                          {cat.icon}
                        </span>
                        {!collapsed && <span className="truncate">{cat.label}</span>}
                      </div>
                      {!collapsed && count > 0 && (
                        <span
                          className={`text-[10px] font-sans tabular-nums px-1.5 py-0.5 rounded-full shrink-0 ${
                            isActive
                              ? 'octoheft-accent-pill border font-semibold'
                              : 'bg-slate-200/80 dark:bg-slate-800 text-slate-700 dark:text-slate-300'
                          }`}
                        >
                          {count}
                        </span>
                      )}
                    </button>
                  )}
                </React.Fragment>
              );
            })}
          </nav>
        </div>

        {collapsed && <div className="h-px bg-slate-200/80 dark:bg-white/[0.06] mx-1.5" />}

        {/* Status Filters */}
        <div>
          {!collapsed && (
            <span className="px-2 text-[10px] font-bold uppercase tracking-[0.08em] text-slate-500 dark:text-slate-400 mb-1.5 block">
              {t('sidebar.status')}
            </span>
          )}
          <nav aria-label={t('sidebar.status')} className="space-y-0.5 p-0.5">
            {statuses.map((st) => {
              const count = getStatusCount(st.id);
              const isActive = activeView === 'downloads' && currentStatus === st.id;

              return (
                <React.Fragment key={st.id}>
                  {maybeWrapTooltip(
                    count > 0 ? `${st.label} (${count})` : st.label,
                    <button
                      type="button"
                      aria-label={st.label}
                      onClick={() => {
                        onSelectStatus(st.id);
                        onSelectView('downloads');
                      }}
                      className={`w-full flex items-center ${
                        collapsed ? 'justify-center px-0' : 'justify-between px-2.5'
                      } py-1 min-h-[30px] rounded-lg text-xs transition-all duration-150 active:scale-[0.98] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[var(--accent-primary)] focus-visible:outline-offset-2 ${
                        isActive
                          ? 'octoheft-subcard octoheft-accent-nav-active font-semibold shadow-sm border'
                          : 'border border-transparent text-slate-600 dark:text-slate-300 font-medium hover:bg-white/70 dark:hover:bg-[#242429] hover:text-slate-900 dark:hover:text-white'
                      }`}
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span className="shrink-0">{st.icon}</span>
                        {!collapsed && <span className="truncate">{st.label}</span>}
                      </div>
                      {!collapsed && count > 0 && (
                        <span className="text-[10px] font-sans tabular-nums px-1.5 py-0.5 rounded-full bg-slate-200/80 dark:bg-slate-800 text-slate-700 dark:text-slate-300 shrink-0">
                          {count}
                        </span>
                      )}
                    </button>
                  )}
                </React.Fragment>
              );
            })}
          </nav>
        </div>
      </div>

      {/* Live Smart Storage & Session Stats Widget */}
      {(() => {
        const usedPercent = diskStats
          ? Math.min(100, Math.max(0, Math.round(diskStats.used_percent * 10) / 10))
          : null;
        const freePercent =
          diskStats && diskStats.total_bytes > 0
            ? (diskStats.available_bytes / diskStats.total_bytes) * 100
            : usedPercent !== null
              ? Math.max(0, 100 - usedPercent)
              : null;

        const roundedPercent = usedPercent !== null ? Math.round(usedPercent) : 0;
        const diskHealth: 'normal' | 'warning' | 'critical' =
          freePercent === null
            ? 'normal'
            : freePercent < 5
              ? 'critical'
              : freePercent < 15
                ? 'warning'
                : 'normal';

        const barFill =
          usedPercent === null
            ? undefined
            : diskHealth === 'critical'
              ? 'linear-gradient(90deg, #dc2626 0%, #f43f5e 100%)'
              : diskHealth === 'warning'
                ? 'linear-gradient(90deg, #d97706 0%, #fbbf24 100%)'
                : 'var(--accent-gradient, linear-gradient(90deg, var(--accent-end, #2563eb) 0%, var(--accent-mid, #7c3aed) 52%, var(--accent-start, #f43f5e) 100%))';

        const driveIconClass =
          diskHealth === 'critical'
            ? 'text-rose-500 dark:text-rose-400'
            : diskHealth === 'warning'
              ? 'text-amber-500 dark:text-amber-400'
              : 'octoheft-accent-primary';

        const percentTextClass =
          diskHealth === 'critical'
            ? 'text-rose-600 dark:text-rose-400 font-semibold'
            : diskHealth === 'warning'
              ? 'text-amber-600 dark:text-amber-400 font-semibold'
              : 'text-slate-500 dark:text-slate-400';

        const isClickable = Boolean(onOpenDownloadsFolder && diskStats?.target_path);

        const compactTooltip = diskStats
          ? `${t('sidebar.diskFree', {
              drive: diskStats.drive_label,
              free: formatBytes(diskStats.available_bytes, 1, language),
            })} (${roundedPercent}%) · ${t('sidebar.sessionLabel')} ${formatBytes(
              sessionDownloadedBytes,
              1,
              language
            )}`
          : t('sidebar.diskChecking');

        if (collapsed) {
          const compactInner = (
            <>
              <HardDrive className={`h-4 w-4 mx-auto ${driveIconClass}`} aria-hidden="true" />
              <progress
                className={`octoheft-disk-progress w-full ${
                  diskHealth === 'critical' ? 'octoheft-disk-progress-alert' : ''
                }`}
                max={100}
                value={usedPercent ?? 0}
                aria-label={compactTooltip}
                style={barFill ? ({ '--progress-bar-fill': barFill } as React.CSSProperties) : undefined}
              />
            </>
          );

          return (
            <Tooltip content={compactTooltip} placement="top" className="block shrink-0">
              {isClickable ? (
                <button
                  type="button"
                  onClick={onOpenDownloadsFolder}
                  aria-label={compactTooltip}
                  className="octoheft-disk-card octoheft-disk-card-interactive relative z-10 w-full shrink-0 p-2 rounded-xl border shadow-sm space-y-1.5 cursor-pointer focus-visible:outline focus-visible:outline-2 focus-visible:outline-[var(--accent-primary)] focus-visible:outline-offset-2"
                >
                  {compactInner}
                </button>
              ) : (
                <div className="octoheft-disk-card relative z-10 w-full shrink-0 p-2 rounded-xl border shadow-sm space-y-1.5">
                  {compactInner}
                </div>
              )}
            </Tooltip>
          );
        }

        const widgetContent = (
          <>
            <div className="flex items-center gap-1.5 min-w-0">
              <HardDrive
                className={`h-3.5 w-3.5 shrink-0 ${driveIconClass}`}
                aria-hidden="true"
              />
              <span className="font-sans tabular-nums text-[11px] font-semibold text-slate-800 dark:text-slate-100 truncate">
                {diskStats
                  ? t('sidebar.diskFree', {
                      drive: diskStats.drive_label,
                      free: formatBytes(diskStats.available_bytes, 1, language),
                    })
                  : t('sidebar.diskChecking')}
              </span>
              {isClickable && (
                <ArrowUpRight
                  className="h-3 w-3 ms-auto shrink-0 text-slate-400 dark:text-slate-400 opacity-0 group-hover:opacity-100 group-focus-visible:opacity-100 transition-opacity duration-150"
                  aria-hidden="true"
                />
              )}
            </div>

            {diskStats ? (
              <progress
                className={`octoheft-disk-progress w-full ${
                  diskHealth === 'critical' ? 'octoheft-disk-progress-alert' : ''
                }`}
                max={100}
                value={usedPercent ?? 0}
                aria-label={t('sidebar.diskUsageLabel', {
                  drive: diskStats.drive_label,
                  percent: roundedPercent,
                })}
                style={barFill ? ({ '--progress-bar-fill': barFill } as React.CSSProperties) : undefined}
              />
            ) : (
              <progress
                className="octoheft-disk-progress w-full"
                aria-label={t('sidebar.storageTitle')}
              />
            )}

            <div className="flex items-center justify-between gap-2 text-[10.5px] text-slate-600 dark:text-slate-300 pt-0.5">
              <span className="truncate font-medium">
                {t('sidebar.sessionLabel')}{' '}
                <span className="accent-neon font-sans tabular-nums font-semibold">
                  {formatBytes(sessionDownloadedBytes, 1, language)}
                </span>
              </span>
              {usedPercent !== null && (
                <span className={`font-sans tabular-nums shrink-0 ${percentTextClass}`}>
                  {roundedPercent}%
                </span>
              )}
            </div>
          </>
        );

        if (isClickable) {
          return (
            <Tooltip
              content={t('detailModal.openFolder')}
              placement="top"
              className="block shrink-0"
            >
              <button
                type="button"
                onClick={onOpenDownloadsFolder}
                aria-label={t('detailModal.openFolder')}
                className="octoheft-disk-card octoheft-disk-card-interactive group relative z-10 w-full text-start shrink-0 p-3 rounded-xl border shadow-sm text-[11px] text-slate-700 dark:text-slate-200 space-y-2 cursor-pointer focus-visible:outline focus-visible:outline-2 focus-visible:outline-[var(--accent-primary)] focus-visible:outline-offset-2"
              >
                {widgetContent}
              </button>
            </Tooltip>
          );
        }

        return (
          <div className="octoheft-disk-card relative z-10 shrink-0 p-3 rounded-xl border shadow-sm text-[11px] text-slate-700 dark:text-slate-200 space-y-2">
            {widgetContent}
          </div>
        );
      })()}
    </aside>
  );
};
