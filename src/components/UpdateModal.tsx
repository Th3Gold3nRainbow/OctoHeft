import React, { useState, useEffect } from 'react';
import { UpdateInfo, UpdateProgressPayload } from '../types';
import {
  X,
  Sparkles,
  Download,
  CheckCircle2,
  AlertCircle,
  ExternalLink,
  Loader2,
  ArrowRight,
} from 'lucide-react';
import { invoke } from '@tauri-apps/api/core';
import { listen } from '@tauri-apps/api/event';
import { useI18n } from '../i18n';
import { formatBytes } from '../utils';
import { formatDisplayVersion } from '../utils/version';
import { handleDelegatedSpotlightMove } from '../utils/spotlight';

interface UpdateModalProps {
  isOpen: boolean;
  onClose: () => void;
  updateInfo: UpdateInfo | null;
}

export const UpdateModal: React.FC<UpdateModalProps> = ({
  isOpen,
  onClose,
  updateInfo,
}) => {
  const { t, language } = useI18n();
  const [isDownloading, setIsDownloading] = useState(false);
  const [isReady, setIsReady] = useState(false);
  const [progress, setProgress] = useState<UpdateProgressPayload | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) {
      setIsDownloading(false);
      setIsReady(false);
      setProgress(null);
      setErrorMessage(null);
      return;
    }

    let unlisten: (() => void) | null = null;
    listen<UpdateProgressPayload>('update://progress', (event) => {
      const payload = event.payload;
      if (!payload) return;
      setProgress(payload);

      if (payload.status === 'downloading') {
        setIsDownloading(true);
      } else if (payload.status === 'ready') {
        setIsDownloading(false);
        setIsReady(true);
      } else if (payload.status === 'error') {
        setIsDownloading(false);
        setErrorMessage(payload.error_message || t('update.error', { error: 'Unknown' }));
      }
    }).then((unsub) => {
      unlisten = unsub;
    }).catch(console.error);

    return () => {
      if (unlisten) unlisten();
    };
  }, [isOpen, t]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      // Disallow escape while downloading
      if (e.key === 'Escape' && !isDownloading) {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, isDownloading, onClose]);

  if (!isOpen || !updateInfo || !updateInfo.available) return null;

  const displayCurrentVersion = formatDisplayVersion(updateInfo.current_version);
  const displayLatestVersion = formatDisplayVersion(updateInfo.latest_version);

  const handleStartUpdate = async () => {
    const url = updateInfo.download_url;
    if (!url) {
      window.open('https://github.com/Th3Gold3nRainbow/OctoHeft/releases/latest', '_blank', 'noopener,noreferrer');
      return;
    }

    setIsDownloading(true);
    setErrorMessage(null);
    setProgress({
      downloaded_bytes: 0,
      total_bytes: null,
      percent: 0,
      status: 'downloading',
      error_message: null,
    });

    try {
      await invoke('install_app_update');
    } catch (err) {
      setIsDownloading(false);
      setErrorMessage(String(err));
    }
  };

  const handleManualLaunch = async () => {
    try {
      await invoke('launch_app_update');
    } catch (err) {
      setErrorMessage(String(err));
    }
  };

  const percentClamped = Math.min(100, Math.max(0, Math.round(progress?.percent || 0)));

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/45 dark:bg-black/65 backdrop-blur-sm p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="update-modal-title"
    >
      <div
        onMouseMove={handleDelegatedSpotlightMove}
        className="octoheft-modal-glass w-full max-w-lg rounded-2xl border backdrop-blur-xl flex flex-col max-h-[85vh] overflow-hidden"
      >
        {/* Header */}
        <div className="octoheft-subcard flex items-center justify-between border-b border-slate-200 dark:border-white/[0.08] px-6 py-4 bg-slate-50/85 dark:bg-transparent">
          <div className="flex items-center gap-2.5">
            <div className="octoheft-accent-pill flex h-9 w-9 items-center justify-center rounded-xl border">
              <Sparkles className="h-4 w-4" />
            </div>
            <div>
              <h2 id="update-modal-title" className="text-base font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                <span className="text-display-gradient">{t('update.modalTitle')}</span>
                <span className="octoheft-accent-pill text-[11px] px-2 py-0.5 rounded-full font-sans tabular-nums font-bold border">
                  {displayLatestVersion}
                </span>
              </h2>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                {t('update.modalSubtitle')}
              </p>
            </div>
          </div>
          <button
            type="button"
            disabled={isDownloading}
            onClick={onClose}
            aria-label={t('common.close')}
            className={`rounded-lg p-1.5 transition-all duration-150 active:scale-[0.98] ${
              isDownloading
                ? 'opacity-30 cursor-not-allowed text-slate-400'
                : 'text-slate-500 dark:text-slate-400 hover:bg-slate-200/70 dark:hover:bg-white/10 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Modal Body */}
        <div className="p-6 flex-1 overflow-y-auto space-y-4 text-xs">
          {/* Version Comparison Cards */}
          <div className="grid grid-cols-2 gap-3">
            <div className="octoheft-subcard octoheft-spotlight-card p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-white/[0.08]">
              <span className="text-[10.5px] uppercase tracking-[0.06em] font-semibold text-slate-500 dark:text-slate-400 block mb-1">
                {t('update.currentVersion')}
              </span>
              <span className="font-sans tabular-nums text-sm font-semibold text-slate-700 dark:text-slate-300">
                {displayCurrentVersion}
              </span>
            </div>

            <div className="octoheft-subcard octoheft-spotlight-card octoheft-accent-pill p-3.5 rounded-xl border">
              <span className="text-[10.5px] uppercase tracking-[0.06em] font-semibold opacity-90 block mb-1">
                {t('update.latestVersion')}
              </span>
              <div className="flex items-center gap-2 font-sans tabular-nums text-sm font-bold">
                <span>{displayLatestVersion}</span>
                <span className="relative flex h-2 w-2 shrink-0" aria-hidden="true">
                  <span className="octoheft-status-dot-downloading absolute inline-flex h-full w-full rounded-full opacity-75 animate-ping motion-reduce:animate-none" />
                  <span className="octoheft-status-dot-downloading relative inline-flex h-2 w-2 rounded-full" />
                </span>
              </div>
            </div>
          </div>

          {/* Release Notes */}
          {updateInfo.release_notes && (
            <div className="space-y-1.5">
              <label className="font-semibold text-slate-800 dark:text-slate-200 block">
                {t('update.releaseNotes')}
              </label>
              <div className="octoheft-subcard max-h-40 overflow-y-auto rounded-xl p-3.5 bg-slate-50 dark:bg-black/30 border border-slate-200 dark:border-white/[0.08] font-sans text-xs text-slate-700 dark:text-slate-300 leading-relaxed whitespace-pre-wrap select-text">
                {updateInfo.release_notes}
              </div>
            </div>
          )}

          {/* Download Progress State */}
          {(isDownloading || isReady) && (
            <div className="space-y-2 pt-2">
              <div className="flex items-center justify-between font-medium">
                <span className="text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
                  {isDownloading ? (
                    <>
                      <Loader2 className="h-3.5 w-3.5 animate-spin octoheft-accent-primary" />
                      <span>{t('update.downloading', { percent: percentClamped })}</span>
                    </>
                  ) : (
                    <>
                      <CheckCircle2 className="h-3.5 w-3.5 text-emerald-500 dark:text-emerald-400" />
                      <span className="text-emerald-600 dark:text-emerald-400 font-semibold">
                        {t('update.launching')}
                      </span>
                    </>
                  )}
                </span>
                <span className="font-sans tabular-nums text-slate-600 dark:text-slate-400">
                  {progress?.total_bytes
                    ? `${formatBytes(progress.downloaded_bytes, 1, language)} / ${formatBytes(progress.total_bytes, 1, language)}`
                    : `${percentClamped}%`}
                </span>
              </div>

              {/* Progress Bar Track */}
              <div className="w-full h-2 bg-slate-200 dark:bg-slate-800 rounded-full overflow-hidden">
                <div
                  className={`h-full rounded-full transition-all duration-200 ${
                    isReady ? 'bg-emerald-500' : 'octoheft-accent-bar octoheft-chunk-shimmer'
                  }`}
                  style={{ width: `${percentClamped}%` }}
                />
              </div>
            </div>
          )}

          {/* Ready Confirmation Banner */}
          {isReady && (
            <div className="p-3.5 rounded-xl bg-emerald-500/[0.09] dark:bg-emerald-500/[0.12] border border-emerald-500/25 text-emerald-800 dark:text-emerald-200 flex items-start gap-2.5">
              <CheckCircle2 className="h-4 w-4 mt-0.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
              <div className="space-y-1">
                <div className="font-semibold text-xs">{t('update.readyPrompt')}</div>
                <button
                  type="button"
                  onClick={handleManualLaunch}
                  className="inline-flex items-center gap-1 text-[11px] underline font-medium hover:text-emerald-900 dark:hover:text-emerald-100"
                >
                  <span>{t('update.launching')}</span>
                  <ArrowRight className="h-3 w-3" />
                </button>
              </div>
            </div>
          )}

          {/* Error Banner */}
          {errorMessage && (
            <div className="p-3 rounded-xl bg-rose-500/[0.09] dark:bg-rose-500/[0.12] border border-rose-500/25 text-rose-700 dark:text-rose-200 text-xs flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <AlertCircle className="h-4 w-4 shrink-0" />
                <span>{errorMessage}</span>
              </div>
              <button
                type="button"
                onClick={handleStartUpdate}
                className="px-2.5 py-1 rounded-lg bg-rose-600 text-white font-medium hover:bg-rose-700 transition-colors shrink-0"
              >
                {t('update.retry')}
              </button>
            </div>
          )}
        </div>

        {/* Modal Footer */}
        <div className="octoheft-subcard border-t border-slate-200 dark:border-white/[0.08] px-6 py-3.5 bg-slate-50/85 dark:bg-transparent flex items-center justify-between gap-3">
          <a
            href="https://github.com/Th3Gold3nRainbow/OctoHeft/releases/latest"
            target="_blank"
            rel="noreferrer"
            className="text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white flex items-center gap-1.5 transition-colors text-xs"
          >
            <ExternalLink className="h-3.5 w-3.5" />
            <span>{t('update.viewOnGitHub')}</span>
          </a>

          <div className="flex items-center gap-2">
            {!isReady && (
              <button
                type="button"
                disabled={isDownloading}
                onClick={onClose}
                className="px-3.5 py-2 rounded-lg font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-white/10 transition-all duration-150 active:scale-[0.98] disabled:opacity-40 disabled:cursor-not-allowed text-xs"
              >
                {t('update.cancel')}
              </button>
            )}

            {!isReady && (
              <button
                type="button"
                disabled={isDownloading}
                onClick={handleStartUpdate}
                className="octoheft-btn-accent px-4 py-2 rounded-lg text-xs font-semibold border flex items-center gap-1.5 transition-all duration-150 active:scale-[0.98] disabled:opacity-50 disabled:cursor-not-allowed tabular-nums"
              >
                {isDownloading ? (
                  <>
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    <span>{t('update.downloading', { percent: percentClamped })}</span>
                  </>
                ) : (
                  <>
                    <Download className="h-3.5 w-3.5" />
                    <span>{t('update.downloadAndInstall', { version: displayLatestVersion })}</span>
                  </>
                )}
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
