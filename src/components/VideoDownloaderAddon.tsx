import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { invoke } from '@tauri-apps/api/core';
import {
  AlertCircle,
  Clapperboard,
  ClipboardPaste,
  Cookie,
  Cpu,
  Download,
  ExternalLink,
  Film,
  FolderOpen,
  HardDriveDownload,
  Link2,
  Loader2,
  Music,
  Pause,
  Play,
  RefreshCw,
  RotateCcw,
  Search,
  Sparkles,
  Wrench,
  X,
} from 'lucide-react';
import type {
  AppSettings,
  CategoryRoutes,
  DownloadTask,
  OmnigetFormatOption,
  OmnigetMediaInfo,
  OmnigetToolsStatus,
  VideoGrabberPayload,
} from '../types';
import { formatBytes, formatEta, formatSpeed } from '../utils';
import { handleDelegatedSpotlightMove, handleSpotlightMove } from '../utils/spotlight';
import { useI18n } from '../i18n';

interface VideoDownloaderAddonProps {
  grabSignal: { payload: VideoGrabberPayload; seq: number } | null;
  appSettings: AppSettings;
  tasks: DownloadTask[];
  onClearMedia?: () => void;
  onTaskStarted: (task: DownloadTask) => void;
  onInspectTask: (taskId: string) => void;
  onPauseTask: (taskId: string) => void;
  onResumeTask: (taskId: string) => void;
  onOpenFolder: (path: string) => void;
}

function normalizeUrlValidation(
  raw: string,
  t: ReturnType<typeof useI18n>['t']
): string | null {
  const trimmed = raw.trim();
  if (!trimmed) {
    return t('videoAddon.urlErrorEmpty');
  }
  const lower = trimmed.toLowerCase();
  if (lower.startsWith('blob:')) {
    return t('videoAddon.urlErrorScheme');
  }
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return t('videoAddon.urlErrorScheme');
    }
    return null;
  } catch {
    return t('videoAddon.urlErrorScheme');
  }
}

export const VideoDownloaderAddon: React.FC<VideoDownloaderAddonProps> = ({
  grabSignal,
  appSettings,
  tasks,
  onClearMedia,
  onTaskStarted,
  onInspectTask,
  onPauseTask,
  onResumeTask,
  onOpenFolder,
}) => {
  const { t, language } = useI18n();
  const urlInputRef = useRef<HTMLInputElement | null>(null);
  const lastSeqHandledRef = useRef<number>(0);
  const fetchCounterRef = useRef<number>(0);
  const blurAnnounceTimerRef = useRef<number | null>(null);

  const [toolsStatus, setToolsStatus] = useState<OmnigetToolsStatus | null>(null);
  const [checkingTools, setCheckingTools] = useState(true);
  const [settingUpTools, setSettingUpTools] = useState(false);
  const [toolsError, setToolsError] = useState<string | null>(null);

  const [urlInput, setUrlInput] = useState('');
  const [urlDirty, setUrlDirty] = useState(false);
  const [urlTouched, setUrlTouched] = useState(false);
  const [urlSubmitted, setUrlSubmitted] = useState(false);
  const [urlValidationError, setUrlValidationError] = useState<string | null>(null);

  const [grabContext, setGrabContext] = useState<VideoGrabberPayload | null>(null);
  const [fetching, setFetching] = useState(false);
  const [fetchError, setFetchError] = useState<string | null>(null);
  const [mediaInfo, setMediaInfo] = useState<OmnigetMediaInfo | null>(null);
  const [thumbFailed, setThumbFailed] = useState(false);

  const [selectedFormatId, setSelectedFormatId] = useState<string>('');
  const [customFileName, setCustomFileName] = useState('');
  const [saveDir, setSaveDir] = useState('');
  const [userPickedDir, setUserPickedDir] = useState(false);
  const [routes, setRoutes] = useState<CategoryRoutes | null>(null);

  const [startingDownload, setStartingDownload] = useState(false);
  const [downloadError, setDownloadError] = useState<string | null>(null);
  const [lastStartedTaskId, setLastStartedTaskId] = useState<string | null>(null);
  const [statusAnnouncement, setStatusAnnouncement] = useState('');

  const selectedFormat = useMemo<OmnigetFormatOption | null>(() => {
    if (!mediaInfo || mediaInfo.formats.length === 0) return null;
    return (
      mediaInfo.formats.find((f) => f.id === selectedFormatId) ||
      mediaInfo.formats.find((f) => f.recommended) ||
      mediaInfo.formats[0]
    );
  }, [mediaInfo, selectedFormatId]);

  const computeDefaultDir = useCallback(
    (categoryRoutes: CategoryRoutes | null, audioOnly: boolean): string => {
      if (!categoryRoutes) return appSettings.default_download_dir || '';
      const catKey = audioOnly ? 'audio' : 'video';
      const route = categoryRoutes.routes.find((r) => r.category === catKey);
      if (route?.custom_path && route.custom_path.trim()) {
        return route.custom_path;
      }
      const base = (categoryRoutes.base_download_dir || appSettings.default_download_dir || '').replace(
        /[\\/]+$/,
        ''
      );
      if (!base) return '';
      if (!appSettings.use_category_subfolders || !route?.relative_path) {
        return base;
      }
      const sep = base.includes('/') && !base.includes('\\') ? '/' : '\\';
      return `${base}${sep}${route.relative_path}`;
    },
    [appSettings.default_download_dir, appSettings.use_category_subfolders]
  );

  const refreshTools = useCallback(async () => {
    setCheckingTools(true);
    setToolsError(null);
    try {
      const st = await invoke<OmnigetToolsStatus>('omniget_check_tools');
      setToolsStatus(st);
    } catch (err) {
      setToolsError(String(err));
    } finally {
      setCheckingTools(false);
    }
  }, []);

  useEffect(() => {
    refreshTools();
    invoke<CategoryRoutes>('get_category_routes')
      .then((r) => {
        setRoutes(r);
        setSaveDir((prev) => prev || computeDefaultDir(r, false));
      })
      .catch(console.error);
  }, [refreshTools, computeDefaultDir]);

  useEffect(() => {
    if (!userPickedDir && routes) {
      const next = computeDefaultDir(routes, Boolean(selectedFormat?.audio_only));
      if (next) setSaveDir(next);
    }
  }, [selectedFormat?.audio_only, userPickedDir, routes, computeDefaultDir]);

  const performFetch = useCallback(
    async (targetUrl: string, context: VideoGrabberPayload | null) => {
      const reqSeq = ++fetchCounterRef.current;
      const cleanUrl = targetUrl.trim();
      setFetching(true);
      setFetchError(null);
      setDownloadError(null);
      setThumbFailed(false);

      const useCtx = context && context.url.trim() === cleanUrl ? context : null;
      try {
        const info = await invoke<OmnigetMediaInfo>('omniget_fetch_formats', {
          request: {
            url: cleanUrl,
            candidate_src: useCtx?.candidate_src || null,
            cookies: useCtx?.cookies || null,
            cookie_entries: useCtx?.cookie_entries || null,
            user_agent: useCtx?.user_agent || null,
            referrer: useCtx?.referrer || null,
          },
        });
        if (fetchCounterRef.current !== reqSeq) return;
        setMediaInfo(info);
        const rec = info.formats.find((f) => f.recommended) || info.formats[0];
        setSelectedFormatId(rec ? rec.id : '');
        if (!customFileName.trim() && info.title) {
          setCustomFileName(info.title);
        }
        setStatusAnnouncement(
          t('videoAddon.statusReady', {
            count: info.formats.length,
            title: info.title,
          })
        );
      } catch (err) {
        if (fetchCounterRef.current !== reqSeq) return;
        setFetchError(String(err));
      } finally {
        if (fetchCounterRef.current === reqSeq) {
          setFetching(false);
        }
      }
    },
    [customFileName, t]
  );

  // React cleanly when triggered by the browser extension floating button / popup
  useEffect(() => {
    if (!grabSignal || grabSignal.seq <= lastSeqHandledRef.current) return;
    lastSeqHandledRef.current = grabSignal.seq;
    const payload = grabSignal.payload;
    if (!payload?.url) return;

    setGrabContext(payload);
    setUrlInput(payload.url);
    setCustomFileName(payload.title || '');
    setUrlDirty(false);
    setUrlTouched(false);
    setUrlSubmitted(false);
    setUrlValidationError(null);
    setMediaInfo(null);
    setSelectedFormatId('');
    performFetch(payload.url, payload);
  }, [grabSignal, performFetch]);

  const handleSetupTools = async () => {
    setSettingUpTools(true);
    setToolsError(null);
    try {
      const updated = await invoke<OmnigetToolsStatus>('omniget_ensure_tools');
      setToolsStatus(updated);
    } catch (err) {
      setToolsError(String(err));
    } finally {
      setSettingUpTools(false);
    }
  };

  const handleUrlChange = (value: string) => {
    setUrlInput(value);
    setUrlDirty(true);
    setFetchError(null);
    if (blurAnnounceTimerRef.current !== null) {
      window.clearTimeout(blurAnnounceTimerRef.current);
      blurAnnounceTimerRef.current = null;
    }
    // Clear existing visible error promptly as soon as input becomes valid
    if (urlValidationError) {
      const nextErr = normalizeUrlValidation(value, t);
      if (!nextErr) {
        setUrlValidationError(null);
        setStatusAnnouncement('');
      }
    }
  };

  const handleUrlBlur = () => {
    if (!urlDirty) return;
    setUrlTouched(true);
    const err = normalizeUrlValidation(urlInput, t);
    setUrlValidationError(err);
    if (blurAnnounceTimerRef.current !== null) {
      window.clearTimeout(blurAnnounceTimerRef.current);
      blurAnnounceTimerRef.current = null;
    }
    if (err) {
      // Delay slightly so announcement does not collide with the next focused control
      blurAnnounceTimerRef.current = window.setTimeout(() => {
        setStatusAnnouncement(`${t('videoAddon.errorPrefix')} ${err}`);
      }, 450);
    }
  };

  useEffect(() => {
    return () => {
      if (blurAnnounceTimerRef.current !== null) {
        window.clearTimeout(blurAnnounceTimerRef.current);
      }
    };
  }, []);

  const handleClearMedia = useCallback(() => {
    fetchCounterRef.current += 1;
    if (blurAnnounceTimerRef.current !== null) {
      window.clearTimeout(blurAnnounceTimerRef.current);
      blurAnnounceTimerRef.current = null;
    }
    setFetching(false);
    setFetchError(null);
    setDownloadError(null);
    setUrlInput('');
    setUrlDirty(false);
    setUrlTouched(false);
    setUrlSubmitted(false);
    setUrlValidationError(null);
    setGrabContext(null);
    setMediaInfo(null);
    setSelectedFormatId('');
    setCustomFileName('');
    setThumbFailed(false);
    setLastStartedTaskId(null);
    setStatusAnnouncement(t('videoAddon.statusCleared'));
    onClearMedia?.();
    urlInputRef.current?.focus();
  }, [onClearMedia, t]);

  const handleUrlSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setUrlSubmitted(true);
    const err = normalizeUrlValidation(urlInput, t);
    setUrlValidationError(err);
    if (err) {
      urlInputRef.current?.focus();
      return;
    }
    const matchingCtx =
      grabContext && grabContext.url.trim() === urlInput.trim() ? grabContext : null;
    performFetch(urlInput, matchingCtx);
  };

  const handlePasteFromClipboard = async () => {
    try {
      const text = (await navigator.clipboard.readText()).trim();
      if (!text) return;
      handleUrlChange(text);
      setUrlValidationError(null);
      urlInputRef.current?.focus();
    } catch {
      urlInputRef.current?.focus();
    }
  };

  const handleBrowseFolder = async () => {
    try {
      const chosen = await invoke<string | null>('pick_download_folder', {
        title: t('videoAddon.saveFolderLabel'),
      });
      if (chosen) {
        setSaveDir(chosen);
        setUserPickedDir(true);
      }
    } catch (err) {
      setDownloadError(String(err));
    }
  };

  const handleStartDownload = async () => {
    if (!mediaInfo || !selectedFormat || startingDownload) return;
    setStartingDownload(true);
    setDownloadError(null);

    const useCtx =
      grabContext && grabContext.url.trim() === mediaInfo.url.trim() ? grabContext : null;

    try {
      const task = await invoke<DownloadTask>('omniget_start_download', {
        request: {
          url: mediaInfo.url,
          title: mediaInfo.title,
          format_spec: selectedFormat.format_spec,
          format_id: selectedFormat.id,
          container: selectedFormat.container,
          resolution: selectedFormat.resolution,
          vcodec: selectedFormat.vcodec,
          acodec: selectedFormat.acodec,
          audio_only: selectedFormat.audio_only,
          estimated_bytes: selectedFormat.filesize_bytes ?? null,
          save_dir: saveDir.trim() || null,
          file_name: customFileName.trim() || mediaInfo.title || null,
          cookies: useCtx?.cookies || null,
          cookie_entries: useCtx?.cookie_entries || null,
          user_agent: useCtx?.user_agent || null,
          referrer: useCtx?.referrer || null,
          direct_url: selectedFormat.direct_url || null,
        },
      });
      setLastStartedTaskId(task.id);
      setStatusAnnouncement(t('videoAddon.statusStarted', { file: task.file_name }));
      onTaskStarted(task);
    } catch (err) {
      setDownloadError(String(err));
    } finally {
      setStartingDownload(false);
    }
  };

  const activeOctoMediaTasks = useMemo(() => {
    const ytTasks = tasks.filter((tk) => tk.media_info?.protocol === 'YT-DLP');
    const liveOrRecent = ytTasks.filter(
      (tk) =>
        tk.status === 'downloading' ||
        tk.status === 'connecting' ||
        tk.status === 'paused' ||
        tk.id === lastStartedTaskId
    );
    return liveOrRecent.slice(0, 3);
  }, [tasks, lastStartedTaskId]);

  const showUrlError = Boolean(urlValidationError && (urlTouched || urlSubmitted));
  const urlDescribedBy = showUrlError
    ? 'octomedia-url-hint octomedia-url-error'
    : 'octomedia-url-hint';
  const hasSessionCookies = Boolean(
    grabContext &&
      grabContext.url.trim() === (mediaInfo?.url || urlInput).trim() &&
      (grabContext.cookies || (grabContext.cookie_entries && grabContext.cookie_entries.length > 0))
  );

  return (
    <div className="flex-1 overflow-y-auto p-5 lg:p-6 space-y-5">
      {/* Centralized polite screen-reader announcement region */}
      <div role="status" aria-live="polite" className="visually-hidden">
        {statusAnnouncement}
      </div>

      {/* Compact Single-Row Header + Engine Status Pill */}
      <div
        onMouseMove={handleSpotlightMove}
        className="card-surface octoheft-spotlight-card rounded-2xl border border-slate-200/90 dark:border-white/[0.08] bg-white/90 dark:bg-slate-900/85 backdrop-blur-md px-4 py-3.5 shadow-sm flex flex-wrap lg:flex-nowrap items-center justify-between gap-3"
      >
        <div className="flex items-center gap-3 min-w-0 flex-1">
          <span className="octoheft-accent-pill inline-flex items-center justify-center h-9 w-9 rounded-xl border shrink-0">
            <Clapperboard className="h-[18px] w-[18px]" aria-hidden="true" />
          </span>
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2 min-w-0">
              <h1
                id="octomedia-heading"
                className="text-[15px] font-bold tracking-[-0.02em] text-slate-900 dark:text-slate-100 leading-tight truncate"
              >
                {t('videoAddon.title')}
              </h1>
              <span className="octoheft-accent-pill inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-mono font-bold tracking-wide border shrink-0">
                {t('videoAddon.qualityBadge')}
              </span>
            </div>
            <p className="text-[11.5px] text-slate-500 dark:text-slate-400 truncate mt-0.5">
              {t('videoAddon.subtitle')}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {checkingTools ? (
            <div className="octoheft-subcard inline-flex items-center gap-2 ps-3 pe-1.5 py-1 rounded-full bg-slate-100/90 dark:bg-white/[0.04] text-slate-600 dark:text-slate-300 border border-slate-200/90 dark:border-white/[0.08] text-[11px] font-medium">
              <Loader2 className="h-3 w-3 animate-spin shrink-0" aria-hidden="true" />
              <span className="whitespace-nowrap">{t('videoAddon.checkingTools')}</span>
              <button
                type="button"
                onClick={refreshTools}
                disabled={true}
                aria-label={t('videoAddon.checkingTools')}
                className="inline-flex items-center justify-center h-6 w-6 rounded-full text-slate-400 opacity-50"
              >
                <RefreshCw className="h-3 w-3 animate-spin" aria-hidden="true" />
              </button>
            </div>
          ) : toolsStatus?.ready ? (
            <div className="inline-flex items-center gap-2 ps-3 pe-1.5 py-1 rounded-full bg-emerald-500/[0.08] dark:bg-emerald-500/[0.10] text-emerald-800 dark:text-emerald-300 border border-emerald-500/25 text-[11px] font-medium">
              <span
                className="octoheft-status-dot-completed h-1.5 w-1.5 rounded-full shrink-0"
                aria-hidden="true"
              />
              <span className="font-mono text-[11px] whitespace-nowrap">
                {t('videoAddon.toolsReady', {
                  ytdlp: toolsStatus.ytdlp_version
                    ? `yt-dlp ${toolsStatus.ytdlp_version}`
                    : 'yt-dlp',
                })}
              </span>
              <button
                type="button"
                onClick={refreshTools}
                disabled={checkingTools || settingUpTools}
                title={t('videoAddon.checkingTools')}
                aria-label={t('videoAddon.checkingTools')}
                className="inline-flex items-center justify-center h-6 w-6 rounded-full text-emerald-700 dark:text-emerald-300 hover:bg-emerald-500/15 dark:hover:bg-emerald-500/20 focus-visible:outline focus-visible:outline-2 focus-visible:outline-[var(--accent-primary)] focus-visible:outline-offset-1 transition-colors shrink-0"
              >
                <RefreshCw className="h-3 w-3" aria-hidden="true" />
              </button>
            </div>
          ) : (
            <div className="flex items-center gap-2 flex-wrap">
              <div className="inline-flex items-center gap-2 ps-3 pe-1.5 py-1 rounded-full bg-amber-500/[0.10] text-amber-900 dark:text-amber-300 border border-amber-500/25 text-[11px] font-semibold">
                <span
                  className="octoheft-status-dot-paused h-1.5 w-1.5 rounded-full shrink-0"
                  aria-hidden="true"
                />
                <span className="whitespace-nowrap">{t('videoAddon.toolsMissing')}</span>
                <button
                  type="button"
                  onClick={refreshTools}
                  disabled={checkingTools || settingUpTools}
                  title={t('videoAddon.checkingTools')}
                  aria-label={t('videoAddon.checkingTools')}
                  className="inline-flex items-center justify-center h-6 w-6 rounded-full text-amber-800 dark:text-amber-300 hover:bg-amber-500/15 transition-colors shrink-0"
                >
                  <RefreshCw className="h-3 w-3" aria-hidden="true" />
                </button>
              </div>
              <button
                type="button"
                onClick={handleSetupTools}
                disabled={settingUpTools}
                className="octoheft-btn-accent min-h-[34px] inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-semibold border disabled:opacity-60 focus-visible:outline focus-visible:outline-2 focus-visible:outline-[var(--accent-primary)] focus-visible:outline-offset-2 transition-all active:scale-[0.98]"
              >
                {settingUpTools ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                ) : (
                  <Wrench className="h-3.5 w-3.5" aria-hidden="true" />
                )}
                <span>
                  {settingUpTools ? t('videoAddon.settingUpTools') : t('videoAddon.setupToolsBtn')}
                </span>
              </button>
            </div>
          )}
        </div>
      </div>

      {toolsError && (
        <div
          role="alert"
          className="rounded-xl border border-rose-300 dark:border-rose-500/40 bg-rose-50 dark:bg-rose-950/70 px-4 py-3 text-xs text-rose-900 dark:text-rose-200 flex items-start gap-2"
        >
          <AlertCircle className="h-4 w-4 text-rose-600 dark:text-rose-400 shrink-0 mt-0.5" aria-hidden="true" />
          <span>
            <strong className="font-semibold">{t('videoAddon.errorPrefix')}</strong> {toolsError}
          </span>
        </div>
      )}

      {/* Hero URL Extraction Bar */}
      <form
        noValidate
        aria-labelledby="octomedia-heading"
        onSubmit={handleUrlSubmit}
        onMouseMove={handleSpotlightMove}
        className="card-surface octoheft-spotlight-card rounded-2xl border border-slate-200/90 dark:border-white/[0.08] bg-white/90 dark:bg-slate-900/85 backdrop-blur-md p-4 sm:p-5 shadow-sm space-y-3"
      >
        <div className="flex flex-col gap-2">
          <div className="flex items-center justify-between gap-2">
            <label
              htmlFor="octomedia-url-input"
              className="text-[11px] font-semibold uppercase tracking-[0.08em] text-slate-500 dark:text-slate-400"
            >
              {t('videoAddon.urlLabel')}
            </label>
          </div>

          {/* Unified Modern Hero Input + Theme-Accent Submit */}
          <div
            className={`flex flex-col sm:flex-row items-stretch sm:items-center gap-2 p-1.5 rounded-2xl border transition-all duration-150 ${
              showUrlError
                ? 'border-rose-500/80 bg-rose-50/60 dark:bg-rose-950/35 ring-2 ring-rose-500/20'
                : 'border-slate-200/95 dark:border-white/[0.10] bg-slate-50/90 dark:bg-black/40 focus-within:border-[var(--accent-primary)] focus-within:ring-2 focus-within:ring-[var(--accent-primary)]/20 focus-within:bg-white dark:focus-within:bg-black/55'
            }`}
          >
            <div className="relative flex-1 min-w-0 flex items-center">
              <Link2
                className="ms-2.5 h-4 w-4 text-slate-400 dark:text-slate-500 shrink-0 pointer-events-none"
                aria-hidden="true"
              />
              <input
                ref={urlInputRef}
                id="octomedia-url-input"
                name="media_url"
                type="url"
                dir="ltr"
                required
                spellCheck={false}
                autoCapitalize="none"
                autoCorrect="off"
                enterKeyHint="go"
                placeholder={t('videoAddon.urlPlaceholder')}
                value={urlInput}
                onChange={(e) => handleUrlChange(e.target.value)}
                onBlur={handleUrlBlur}
                aria-describedby={urlDescribedBy}
                aria-invalid={showUrlError ? 'true' : 'false'}
                className="octoheft-hero-input w-full min-h-[42px] bg-transparent border-0 ps-2.5 pe-2 py-2 text-sm font-mono text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none"
              />

              <div className="flex items-center gap-1 pe-1 shrink-0">
                <button
                  type="button"
                  onClick={handlePasteFromClipboard}
                  title={t('videoAddon.pasteBtn')}
                  aria-label={t('videoAddon.pasteBtn')}
                  className="inline-flex items-center gap-1.5 h-8 px-2.5 rounded-xl text-[11px] font-medium border border-slate-200/90 dark:border-white/[0.08] bg-white/90 dark:bg-white/[0.05] text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white hover:border-slate-300 dark:hover:border-white/20 hover:bg-slate-100/80 dark:hover:bg-white/[0.09] transition-all duration-150 active:scale-[0.97]"
                >
                  <ClipboardPaste className="h-3.5 w-3.5 octoheft-accent-primary shrink-0" aria-hidden="true" />
                  <span>{t('videoAddon.pasteBtn')}</span>
                </button>

                {urlInput.length > 0 && (
                  <button
                    type="button"
                    onClick={handleClearMedia}
                    aria-label={t('videoAddon.clearUrlBtn')}
                    title={t('videoAddon.clearUrlBtn')}
                    className="inline-flex items-center justify-center h-8 w-8 rounded-xl text-slate-400 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-200/70 dark:hover:bg-white/[0.08] transition-colors"
                  >
                    <X className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                )}
              </div>
            </div>

            <button
              type="submit"
              disabled={fetching}
              className="octoheft-btn-accent min-h-[42px] inline-flex items-center justify-center gap-2 px-5 py-2 rounded-xl text-xs font-semibold border disabled:opacity-60 focus-visible:outline focus-visible:outline-2 focus-visible:outline-[var(--accent-primary)] focus-visible:outline-offset-2 transition-all duration-150 active:scale-[0.98] shrink-0"
            >
              {fetching ? (
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              ) : (
                <Search className="h-4 w-4" aria-hidden="true" />
              )}
              <span>{fetching ? t('videoAddon.fetchingBtn') : t('videoAddon.fetchBtn')}</span>
            </button>
          </div>

          {/* Supported Platforms Subtle Pills */}
          <div
            id="octomedia-url-hint"
            className="flex flex-wrap items-center gap-1.5 pt-0.5"
          >
            <span className="text-[11px] text-slate-400 dark:text-slate-500 me-1">
              {t('videoAddon.supportedPlatformsLabel')}
            </span>
            {[
              { label: 'YouTube', dot: 'bg-rose-500' },
              { label: 'Twitch', dot: 'bg-violet-500' },
              { label: 'Vimeo', dot: 'bg-sky-500' },
              { label: 'X / Twitter', dot: 'bg-slate-500 dark:bg-slate-300' },
              { label: t('videoAddon.platformDirectStreams'), dot: 'bg-emerald-500' },
            ].map((plat) => (
              <span
                key={plat.label}
                className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10.5px] font-medium bg-slate-100/90 dark:bg-white/[0.04] text-slate-600 dark:text-slate-300 border border-slate-200/80 dark:border-white/[0.07]"
              >
                <span className={`h-1.5 w-1.5 rounded-full ${plat.dot} opacity-80`} aria-hidden="true" />
                <span>{plat.label}</span>
              </span>
            ))}
          </div>

          {showUrlError && (
            <p
              id="octomedia-url-error"
              className="text-xs font-medium text-rose-700 dark:text-rose-300 flex items-center gap-1.5 pt-0.5"
            >
              <AlertCircle
                className="h-3.5 w-3.5 text-rose-600 dark:text-rose-400 shrink-0"
                aria-hidden="true"
              />
              <span>
                <strong className="font-semibold">{t('videoAddon.errorPrefix')}</strong>{' '}
                {urlValidationError}
              </span>
            </p>
          )}
        </div>

        {fetchError && (
          <div
            role="alert"
            className="rounded-xl border border-rose-300 dark:border-rose-500/40 bg-rose-50 dark:bg-rose-950/70 px-3.5 py-2.5 text-xs text-rose-900 dark:text-rose-200 flex items-start gap-2"
          >
            <AlertCircle
              className="h-4 w-4 text-rose-600 dark:text-rose-400 shrink-0 mt-0.5"
              aria-hidden="true"
            />
            <span>
              <strong className="font-semibold">{t('videoAddon.errorPrefix')}</strong> {fetchError}
            </span>
          </div>
        )}
      </form>

      {/* Media Preview + Responsive Format Selection Table (with OLED Skeleton Loader) */}
      {fetching ? (
        <div
          role="status"
          aria-busy="true"
          aria-label={t('videoAddon.loadingFormatsAria')}
          className="card-surface rounded-2xl border border-slate-200/90 dark:border-white/[0.08] bg-white/95 dark:bg-slate-900/90 backdrop-blur-md p-5 shadow-sm space-y-5"
        >
          <span className="visually-hidden">{t('videoAddon.loadingFormatsAria')}</span>

          {/* Skeleton Metadata Header (16:9 Thumbnail + Title & Badges) */}
          <div className="flex flex-col sm:flex-row gap-4 items-start">
            <div className="octoheft-skeleton w-full sm:w-44 aspect-video rounded-xl border border-slate-200/70 dark:border-white/[0.06] shrink-0" />

            <div className="flex-1 min-w-0 w-full space-y-3 pt-0.5">
              <div className="flex items-start justify-between gap-3">
                <div className="flex-1 space-y-2">
                  <div className="octoheft-skeleton h-5 w-4/5 rounded-md" />
                  <div className="octoheft-skeleton h-4 w-2/5 rounded-md" />
                </div>
                <div className="octoheft-skeleton h-9 w-24 rounded-lg shrink-0" />
              </div>

              <div className="flex flex-wrap items-center gap-2 pt-0.5">
                <div className="octoheft-skeleton h-6 w-28 rounded-full" />
                <div className="octoheft-skeleton h-6 w-20 rounded-full" />
                <div className="octoheft-skeleton h-6 w-24 rounded-full" />
              </div>
            </div>
          </div>

          {/* Skeleton Mode / Quick Filter Pills */}
          <div className="flex flex-wrap items-center gap-2">
            <div className="octoheft-skeleton h-8 w-28 rounded-lg" />
            <div className="octoheft-skeleton h-8 w-24 rounded-lg" />
            <div className="octoheft-skeleton h-8 w-24 rounded-lg" />
          </div>

          {/* Skeleton Format Table Rows (Prevents Layout Shift) */}
          <div className="rounded-xl border border-slate-200/80 dark:border-white/[0.07] overflow-hidden">
            <div className="grid grid-cols-12 gap-3 px-4 py-2.5 bg-slate-50/90 dark:bg-white/[0.02] border-b border-slate-200/80 dark:border-white/[0.06]">
              <div className="octoheft-skeleton col-span-4 h-3 w-20 rounded" />
              <div className="octoheft-skeleton col-span-3 h-3 w-16 rounded" />
              <div className="octoheft-skeleton col-span-2 h-3 w-14 rounded" />
              <div className="octoheft-skeleton col-span-3 h-3 w-16 rounded ms-auto" />
            </div>
            <div className="divide-y divide-slate-100 dark:divide-white/[0.05]">
              {[0, 1, 2, 3, 4].map((rowIdx) => (
                <div
                  key={rowIdx}
                  className="grid grid-cols-12 items-center gap-3 px-4 py-3"
                >
                  <div className="col-span-4 flex items-center gap-2.5">
                    <div className="octoheft-skeleton h-4 w-4 rounded-full shrink-0" />
                    <div className="octoheft-skeleton h-4 w-24 rounded-md" />
                    <div className="octoheft-skeleton h-4 w-10 rounded-full" />
                  </div>
                  <div className="col-span-3">
                    <div className="octoheft-skeleton h-3.5 w-24 rounded" />
                  </div>
                  <div className="col-span-2">
                    <div className="octoheft-skeleton h-5 w-12 rounded-md" />
                  </div>
                  <div className="col-span-3 flex justify-end">
                    <div className="octoheft-skeleton h-3.5 w-16 rounded" />
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Skeleton Footer CTA Bar */}
          <div className="flex items-center justify-between gap-3 pt-1">
            <div className="octoheft-skeleton h-4 w-48 rounded" />
            <div className="octoheft-skeleton h-11 w-40 rounded-xl" />
          </div>
        </div>
      ) : mediaInfo ? (
        <div
          onMouseMove={handleSpotlightMove}
          className="card-surface octoheft-spotlight-card octoheft-view-enter rounded-2xl border border-slate-200/90 dark:border-white/[0.08] bg-white/95 dark:bg-slate-900/90 backdrop-blur-md p-5 shadow-sm space-y-5"
        >
          {/* Metadata Header */}
          <div className="flex flex-col sm:flex-row gap-4 items-start">
            <div className="octoheft-subcard w-full sm:w-44 aspect-video rounded-xl overflow-hidden bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-white/[0.08] flex items-center justify-center shrink-0">
              {mediaInfo.thumbnail && !thumbFailed ? (
                <img
                  src={mediaInfo.thumbnail}
                  alt={mediaInfo.title}
                  onError={() => setThumbFailed(true)}
                  className="w-full h-full object-cover"
                />
              ) : (
                <Film className="h-8 w-8 text-slate-400 dark:text-slate-500" aria-hidden="true" />
              )}
            </div>

            <div className="flex-1 min-w-0 space-y-2.5">
              <div className="flex flex-wrap items-start justify-between gap-2.5">
                <h2
                  id="octomedia-media-title"
                  className="text-base font-bold tracking-[-0.02em] text-slate-900 dark:text-slate-100 leading-snug break-words flex-1 min-w-0"
                >
                  {mediaInfo.title}
                </h2>
                <button
                  type="button"
                  onClick={handleClearMedia}
                  className="octoheft-subcard min-h-[34px] inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 hover:bg-rose-50 dark:hover:bg-rose-950/60 hover:text-rose-700 dark:hover:text-rose-300 border border-slate-200 dark:border-white/[0.08] hover:border-rose-200 dark:hover:border-rose-500/40 focus-visible:outline focus-visible:outline-2 focus-visible:outline-[var(--accent-primary)] focus-visible:outline-offset-2 transition-colors shrink-0"
                >
                  <RotateCcw className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span>{t('videoAddon.cancelVideoBtn')}</span>
                </button>
              </div>

              <div className="flex flex-wrap items-center gap-2 text-xs">
                {mediaInfo.uploader && (
                  <span className="octoheft-subcard px-2.5 py-0.5 rounded-full bg-slate-100 dark:bg-white/[0.05] text-slate-800 dark:text-slate-200 border border-slate-200 dark:border-white/[0.08] font-medium text-[11px]">
                    {mediaInfo.uploader}
                  </span>
                )}
                {mediaInfo.extractor && (
                  <span className="octoheft-accent-pill px-2.5 py-0.5 rounded-full border font-semibold uppercase text-[10.5px] font-mono">
                    {mediaInfo.extractor}
                  </span>
                )}
                {mediaInfo.duration_formatted && (
                  <span className="px-2.5 py-0.5 rounded-full bg-violet-500/[0.08] dark:bg-violet-500/[0.12] text-violet-700 dark:text-violet-300 border border-violet-500/20 font-mono tabular-nums text-[11px] font-semibold">
                    {t('videoAddon.durationLabel')}: {mediaInfo.duration_formatted}
                  </span>
                )}
                {hasSessionCookies && (
                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-emerald-500/[0.08] dark:bg-emerald-500/[0.12] text-emerald-800 dark:text-emerald-300 border border-emerald-500/25 text-[11px] font-medium">
                    <Cookie
                      className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400 shrink-0"
                      aria-hidden="true"
                    />
                    {t('videoAddon.browserSessionActive')}
                  </span>
                )}
              </div>
            </div>
          </div>

          {/* Format Picker Table (Sticky headers + @container stacked cards under 600px) */}
          <div
            tabIndex={0}
            role="region"
            aria-labelledby="octomedia-formats-caption"
            className="octomedia-table-wrapper octoheft-subcard rounded-xl border border-slate-200 dark:border-white/[0.08] bg-white dark:bg-slate-900 focus-visible:outline focus-visible:outline-2 focus-visible:outline-[var(--accent-primary)] focus-visible:outline-offset-2"
          >
            <table
              className="octomedia-formats-table text-xs text-start"
              style={
                {
                  '--col-codecs': `"${t('videoAddon.colCodecs').replace(/"/g, '\\"')}"`,
                  '--col-format': `"${t('videoAddon.colContainer').replace(/"/g, '\\"')}"`,
                  '--col-size': `"${t('videoAddon.colSize').replace(/"/g, '\\"')}"`,
                } as React.CSSProperties
              }
            >
              <caption
                id="octomedia-formats-caption"
                className="text-xs font-semibold text-slate-700 dark:text-slate-200 bg-slate-50 dark:bg-slate-800/90 px-4 py-2.5 border-b border-slate-200 dark:border-white/[0.07] text-start"
              >
                {t('videoAddon.tableCaption')} ({mediaInfo.formats.length})
              </caption>
              <thead className="bg-slate-50/95 dark:bg-slate-900 text-[10.5px] uppercase tracking-[0.08em] text-slate-500 dark:text-slate-400 border-b border-slate-200 dark:border-white/[0.07]">
                <tr>
                  <th scope="col" className="px-3 py-2.5 w-14 text-center border-b border-slate-200 dark:border-white/[0.07]">
                    {t('videoAddon.colSelect')}
                  </th>
                  <th scope="col" className="px-3 py-2.5 text-start border-b border-slate-200 dark:border-white/[0.07]">
                    {t('videoAddon.colQuality')}
                  </th>
                  <th scope="col" className="px-3 py-2.5 text-start border-b border-slate-200 dark:border-white/[0.07]">
                    {t('videoAddon.colCodecs')}
                  </th>
                  <th scope="col" className="px-3 py-2.5 text-start border-b border-slate-200 dark:border-white/[0.07]">
                    {t('videoAddon.colContainer')}
                  </th>
                  <th scope="col" className="px-3 py-2.5 text-end border-b border-slate-200 dark:border-white/[0.07]">
                    {t('videoAddon.colSize')}
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-white/[0.05]">
                {mediaInfo.formats.map((fmt) => {
                  const isSelected = selectedFormat?.id === fmt.id;
                  const radioId = `octomedia-fmt-${fmt.id}`;

                  return (
                    <tr
                      key={fmt.id}
                      className={`transition-colors ${
                        isSelected
                          ? 'octomedia-row-selected octoheft-accent-row-selected'
                          : 'bg-white dark:bg-slate-900 hover:bg-slate-50/80 dark:hover:bg-slate-800/70'
                      }`}
                    >
                      <td className="px-3 py-1 text-center align-middle">
                        <div className="min-h-[42px] flex items-center justify-center">
                          <input
                            type="radio"
                            id={radioId}
                            name="octomedia_format"
                            checked={isSelected}
                            onChange={() => setSelectedFormatId(fmt.id)}
                            aria-label={`${fmt.label} ${fmt.container.toUpperCase()}`}
                            className="h-4 w-4 cursor-pointer focus-visible:outline focus-visible:outline-2 focus-visible:outline-[var(--accent-primary)] focus-visible:outline-offset-2"
                          />
                        </div>
                      </td>

                      <th scope="row" className="px-3 py-1 font-medium text-slate-900 dark:text-slate-100 align-middle">
                        <label
                          htmlFor={radioId}
                          className="min-h-[42px] flex items-center flex-wrap gap-2 cursor-pointer py-1"
                        >
                          {fmt.audio_only ? (
                            <Music className="h-4 w-4 text-emerald-600 dark:text-emerald-400 shrink-0" aria-hidden="true" />
                          ) : (
                            <Film className="h-4 w-4 octoheft-accent-primary shrink-0" aria-hidden="true" />
                          )}
                          <span className="font-semibold text-slate-900 dark:text-slate-100">{fmt.label}</span>
                          {fmt.recommended && (
                            <span className="octoheft-accent-pill inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold border">
                              <Sparkles className="h-3 w-3 shrink-0" aria-hidden="true" />
                              {t('videoAddon.recommended')}
                            </span>
                          )}
                          {fmt.audio_only && (
                            <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-500/[0.08] dark:bg-emerald-500/[0.12] text-emerald-700 dark:text-emerald-300 border border-emerald-500/20">
                              {t('videoAddon.audioOnlyBadge')}
                            </span>
                          )}
                        </label>
                      </th>

                      <td data-col="codecs" className="px-3 py-2 text-slate-600 dark:text-slate-300 font-mono text-[11px] align-middle">
                        {fmt.audio_only ? fmt.acodec : `${fmt.vcodec} + ${fmt.acodec}`}
                      </td>

                      <td data-col="format" className="px-3 py-2 align-middle">
                        <span
                          className={`inline-block px-2 py-0.5 rounded-md font-mono text-[10.5px] font-bold uppercase border ${
                            fmt.container === 'mp4' || fmt.container === 'm4a'
                              ? 'bg-slate-100 dark:bg-white/[0.05] text-slate-700 dark:text-slate-200 border-slate-200 dark:border-white/[0.10]'
                              : fmt.container === 'webm' || fmt.container === 'opus'
                              ? 'bg-violet-500/[0.08] dark:bg-violet-500/[0.12] text-violet-700 dark:text-violet-300 border-violet-500/25'
                              : 'bg-amber-500/[0.08] dark:bg-amber-500/[0.12] text-amber-800 dark:text-amber-300 border-amber-500/25'
                          }`}
                        >
                          .{fmt.container}
                        </span>
                      </td>

                      <td
                        data-col="size"
                        className="px-3 py-2 text-end font-mono tabular-nums font-semibold text-slate-800 dark:text-slate-200 align-middle"
                      >
                        {fmt.filesize_bytes && fmt.filesize_bytes > 0
                          ? formatBytes(fmt.filesize_bytes)
                          : t('videoAddon.sizeUnknown')}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* Save Destination & Output Filename + Download Action */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-1">
            <div className="flex flex-col gap-1.5">
              <label htmlFor="octomedia-output-name" className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                {t('videoAddon.fileNameLabel')}
              </label>
              <input
                id="octomedia-output-name"
                name="output_name"
                type="text"
                value={customFileName}
                onChange={(e) => setCustomFileName(e.target.value)}
                placeholder={t('videoAddon.fileNamePlaceholder')}
                className="min-h-[42px] rounded-xl border border-slate-300 dark:border-white/[0.10] bg-white dark:bg-slate-800 px-3.5 py-2 text-xs text-slate-900 dark:text-slate-100 focus:border-[var(--accent-primary)] focus:outline-none focus:ring-2 focus:ring-[var(--accent-primary)]/20 transition-colors"
              />
            </div>

            <div className="flex flex-col gap-1.5">
              <label htmlFor="octomedia-save-dir" className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                {t('videoAddon.saveFolderLabel')}
              </label>
              <div className="flex gap-2">
                <input
                  id="octomedia-save-dir"
                  name="save_dir"
                  type="text"
                  dir="ltr"
                  spellCheck={false}
                  autoCapitalize="none"
                  autoCorrect="off"
                  value={saveDir}
                  onChange={(e) => {
                    setSaveDir(e.target.value);
                    setUserPickedDir(true);
                  }}
                  className="flex-1 min-h-[42px] rounded-xl border border-slate-300 dark:border-white/[0.10] bg-slate-50 dark:bg-slate-800 px-3.5 py-2 text-xs font-mono text-slate-800 dark:text-slate-100 focus:border-[var(--accent-primary)] focus:outline-none focus:ring-2 focus:ring-[var(--accent-primary)]/20 transition-colors"
                />
                <button
                  type="button"
                  onClick={handleBrowseFolder}
                  className="octoheft-subcard min-h-[42px] inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-300 dark:border-white/[0.10] bg-white dark:bg-slate-800 text-xs font-semibold text-slate-800 dark:text-slate-200 hover:border-[var(--accent-border)] hover:bg-slate-50 dark:hover:bg-white/[0.06] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[var(--accent-primary)] focus-visible:outline-offset-2 transition-colors shrink-0"
                >
                  <FolderOpen className="h-4 w-4 text-amber-600 dark:text-amber-400" aria-hidden="true" />
                  <span>{t('videoAddon.browseBtn')}</span>
                </button>
              </div>
            </div>
          </div>

          {downloadError && (
            <div
              role="alert"
              className="rounded-xl border border-rose-300 dark:border-rose-500/40 bg-rose-50 dark:bg-rose-950/70 px-3.5 py-2.5 text-xs text-rose-900 dark:text-rose-200 flex items-start gap-2"
            >
              <AlertCircle
                className="h-4 w-4 text-rose-600 dark:text-rose-400 shrink-0 mt-0.5"
                aria-hidden="true"
              />
              <span>
                <strong className="font-semibold">{t('videoAddon.errorPrefix')}</strong>{' '}
                {downloadError}
              </span>
            </div>
          )}

          <div className="flex justify-end pt-1">
            <button
              type="button"
              onClick={handleStartDownload}
              disabled={startingDownload || !selectedFormat}
              className="octoheft-btn-accent min-h-[44px] inline-flex items-center gap-2 px-6 py-2.5 rounded-xl text-sm font-semibold border disabled:opacity-55 focus-visible:outline focus-visible:outline-2 focus-visible:outline-[var(--accent-primary)] focus-visible:outline-offset-2 transition-all duration-150 active:scale-[0.98]"
            >
              {startingDownload ? (
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              ) : (
                <Download className="h-4 w-4" aria-hidden="true" />
              )}
              <span>
                {startingDownload ? t('videoAddon.startingBtn') : t('videoAddon.downloadBtn')}
              </span>
            </button>
          </div>
        </div>
      ) : (
        /* Modernized v3 Empty State with Luminous Halo & 3 Capability Mini-Cards */
        <div
          onMouseMove={handleDelegatedSpotlightMove}
          className="card-surface octoheft-spotlight-card rounded-2xl border border-slate-200/90 dark:border-white/[0.08] bg-white/85 dark:bg-slate-900/80 backdrop-blur-md px-6 py-10 text-center shadow-sm"
        >
          <div className="flex flex-col items-center">
            <div className="relative mb-4">
              <div aria-hidden="true" className="octoheft-empty-halo-ring" />
              <div
                style={{
                  boxShadow: '0 0 28px -6px rgba(var(--accent-rgb), 0.45)',
                }}
                className="relative z-[1] flex h-14 w-14 items-center justify-center rounded-2xl border border-slate-200/90 dark:border-white/[0.10] bg-white/95 dark:bg-[#0c0d12]"
              >
                <HardDriveDownload
                  className="h-6 w-6 octoheft-accent-primary"
                  aria-hidden="true"
                />
              </div>
            </div>

            <h2 className="text-display-gradient text-lg sm:text-xl">
              {t('videoAddon.emptyTitle')}
            </h2>

            <p className="text-xs text-slate-500 dark:text-[#94a3b8] max-w-md mx-auto mt-2 leading-relaxed">
              {t('videoAddon.emptyDesc')}
            </p>

            {/* 3 Capability Mini-Cards */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 w-full max-w-2xl mt-7 text-start">
              <div className="octoheft-subcard octoheft-spotlight-card rounded-xl border border-slate-200/85 dark:border-white/[0.08] bg-slate-50/80 dark:bg-white/[0.02] p-3.5 flex items-start gap-2.5">
                <span className="octoheft-accent-pill inline-flex items-center justify-center h-8 w-8 rounded-lg border shrink-0">
                  <Film className="h-4 w-4" aria-hidden="true" />
                </span>
                <div className="min-w-0">
                  <div className="text-xs font-semibold text-slate-900 dark:text-slate-100 leading-snug">
                    {t('videoAddon.cap4kTitle')}
                  </div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 leading-snug">
                    {t('videoAddon.cap4kDesc')}
                  </div>
                </div>
              </div>

              <div className="octoheft-subcard octoheft-spotlight-card rounded-xl border border-slate-200/85 dark:border-white/[0.08] bg-slate-50/80 dark:bg-white/[0.02] p-3.5 flex items-start gap-2.5">
                <span className="inline-flex items-center justify-center h-8 w-8 rounded-lg border bg-emerald-500/[0.08] dark:bg-emerald-500/[0.12] border-emerald-500/20 text-emerald-600 dark:text-emerald-400 shrink-0">
                  <Music className="h-4 w-4" aria-hidden="true" />
                </span>
                <div className="min-w-0">
                  <div className="text-xs font-semibold text-slate-900 dark:text-slate-100 leading-snug">
                    {t('videoAddon.capAudioTitle')}
                  </div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 leading-snug">
                    {t('videoAddon.capAudioDesc')}
                  </div>
                </div>
              </div>

              <div className="octoheft-subcard octoheft-spotlight-card rounded-xl border border-slate-200/85 dark:border-white/[0.08] bg-slate-50/80 dark:bg-white/[0.02] p-3.5 flex items-start gap-2.5">
                <span className="inline-flex items-center justify-center h-8 w-8 rounded-lg border bg-violet-500/[0.08] dark:bg-violet-500/[0.12] border-violet-500/20 text-violet-600 dark:text-violet-400 shrink-0">
                  <Cpu className="h-4 w-4" aria-hidden="true" />
                </span>
                <div className="min-w-0">
                  <div className="text-xs font-semibold text-slate-900 dark:text-slate-100 leading-snug">
                    {t('videoAddon.capMuxTitle')}
                  </div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 leading-snug">
                    {t('videoAddon.capMuxDesc')}
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Live OctoMedia Transfers Monitor */}
      {activeOctoMediaTasks.length > 0 && (
        <div
          onMouseMove={handleDelegatedSpotlightMove}
          className="card-surface rounded-2xl border border-slate-200/90 dark:border-white/[0.08] bg-white/90 dark:bg-slate-900/85 backdrop-blur-md p-5 shadow-sm space-y-3"
        >
          <h2 className="text-[11px] font-bold uppercase tracking-[0.08em] text-slate-500 dark:text-slate-400">
            {t('videoAddon.activeTransferTitle')}
          </h2>
          <div className="space-y-3">
            {activeOctoMediaTasks.map((tk) => {
              const pct =
                tk.status === 'completed'
                  ? 100
                  : tk.total_size > 0
                  ? Math.min(100, Math.round((tk.downloaded_bytes / tk.total_size) * 100))
                  : Math.round(tk.media_info?.mux_percent || 0);
              const isRunning = tk.status === 'downloading' || tk.status === 'connecting';

              return (
                <div
                  key={tk.id}
                  className="octoheft-subcard octoheft-spotlight-card rounded-xl border border-slate-200 dark:border-white/[0.08] bg-slate-50/80 dark:bg-slate-800/80 p-3.5 space-y-2.5"
                >
                  <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
                    <div className="min-w-0">
                      <div className="text-xs font-semibold tracking-[-0.02em] text-slate-900 dark:text-slate-100 truncate">
                        {tk.file_name}
                      </div>
                      <div className="text-[11px] font-mono tabular-nums text-slate-600 dark:text-slate-300 flex flex-wrap gap-3 mt-0.5">
                        <span>{t(`status.${tk.status}` as Parameters<typeof t>[0])}</span>
                        {tk.media_info?.video_resolution && (
                          <span className="octoheft-accent-pill px-1.5 rounded text-[10px] font-bold border">
                            {tk.media_info.video_resolution}
                          </span>
                        )}
                        <span>
                          {formatBytes(tk.downloaded_bytes)}
                          {tk.total_size > 0 ? ` / ${formatBytes(tk.total_size)}` : ''} ({pct}%)
                        </span>
                        {isRunning && <span className="tabular-nums">{formatSpeed(tk.speed, language)}</span>}
                        {isRunning && tk.eta_seconds !== null && (
                          <span className="tabular-nums">{formatEta(tk.eta_seconds)}</span>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      {isRunning ? (
                        <button
                          type="button"
                          onClick={() => onPauseTask(tk.id)}
                          className="min-h-[34px] inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-semibold bg-amber-500/[0.10] text-amber-800 dark:text-amber-300 border border-amber-500/25 hover:bg-amber-500/[0.16] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[var(--accent-primary)] focus-visible:outline-offset-2 transition-colors"
                        >
                          <Pause className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>
                            {t('detailModal.pause')}
                            <span className="visually-hidden"> {tk.file_name}</span>
                          </span>
                        </button>
                      ) : tk.status === 'paused' || tk.status === 'error' ? (
                        <button
                          type="button"
                          onClick={() => onResumeTask(tk.id)}
                          className="octoheft-accent-pill min-h-[34px] inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-semibold border hover:brightness-110 focus-visible:outline focus-visible:outline-2 focus-visible:outline-[var(--accent-primary)] focus-visible:outline-offset-2 transition-all"
                        >
                          <Play className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>
                            {t('detailModal.resume')}
                            <span className="visually-hidden"> {tk.file_name}</span>
                          </span>
                        </button>
                      ) : null}

                      <button
                        type="button"
                        onClick={() => onInspectTask(tk.id)}
                        className="octoheft-subcard min-h-[34px] inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-medium bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-200 border border-slate-200 dark:border-white/[0.08] hover:border-[var(--accent-border)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[var(--accent-primary)] focus-visible:outline-offset-2 transition-colors"
                      >
                        <ExternalLink className="h-3.5 w-3.5 octoheft-accent-primary" aria-hidden="true" />
                        <span>
                          {t('videoAddon.viewDetailsBtn')}
                          <span className="visually-hidden"> {tk.file_name}</span>
                        </span>
                      </button>

                      <button
                        type="button"
                        onClick={() => onOpenFolder(tk.save_path)}
                        className="octoheft-subcard min-h-[34px] inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-medium bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-200 border border-slate-200 dark:border-white/[0.08] hover:border-amber-400/40 focus-visible:outline focus-visible:outline-2 focus-visible:outline-[var(--accent-primary)] focus-visible:outline-offset-2 transition-colors"
                      >
                        <FolderOpen className="h-3.5 w-3.5 text-amber-600 dark:text-amber-400" aria-hidden="true" />
                        <span>
                          {t('videoAddon.openFolderBtn')}
                          <span className="visually-hidden"> {tk.file_name}</span>
                        </span>
                      </button>
                    </div>
                  </div>

                  <progress
                    value={pct}
                    max={100}
                    aria-label={`${tk.file_name} (${pct}%)`}
                    className="octoheft-disk-progress w-full"
                  />
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
};
