import React, { useEffect, useMemo, useState } from 'react';
import { AddDownloadRequest } from '../types';
import {
  X,
  Download,
  Sliders,
  Globe,
  FolderArchive,
  Film,
  Folder,
  FolderOpen,
  ClipboardCheck,
  ClipboardPaste,
} from 'lucide-react';
import { useI18n } from '../i18n';
import { invoke } from '@tauri-apps/api/core';

interface AddDownloadModalProps {
  isOpen: boolean;
  initialUrl?: string;
  initialFileName?: string;
  initialHeaders?: Record<string, string>;
  defaultDownloadDir?: string;
  defaultConnections?: number;
  useCategorySubfolders?: boolean;
  capturedFromClipboard?: boolean;
  isMediaUrl?: boolean;
  onClose: () => void;
  onSubmit: (req: AddDownloadRequest, startImmediately: boolean) => void;
  onInspectZip?: (url: string) => void;
  onStartMediaStream?: (url: string) => void;
  onOpenInOctoMedia?: (url: string) => void;
}

function inferCategorySubfolder(targetUrl: string, targetFileName: string): string {
  const target = (targetFileName || targetUrl || '').split('?')[0].split('#')[0];
  const lastDot = target.lastIndexOf('.');
  if (lastDot === -1 || lastDot === target.length - 1) return '';
  const ext = target.slice(lastDot + 1).toLowerCase();

  if (['zip', 'rar', '7z', 'tar', 'gz', 'bz2', 'xz', 'iso', 'img', 'z', 'tgz', 'cab'].includes(ext)) {
    return 'Compressed';
  }
  if (['exe', 'msi', 'apk', 'bin', 'dmg', 'deb', 'rpm', 'appimage', 'bat', 'cmd', 'ps1'].includes(ext)) {
    return 'Programs';
  }
  if (['mp4', 'mkv', 'avi', 'mov', 'webm', 'flv', 'wmv', 'm4v', '3gp', 'ts', 'm2ts', 'm3u8', 'mpd'].includes(ext)) {
    return 'Video';
  }
  if (['mp3', 'flac', 'wav', 'aac', 'ogg', 'm4a', 'wma', 'opus', 'aiff'].includes(ext)) {
    return 'Audio';
  }
  if (['pdf', 'doc', 'docx', 'xls', 'xlsx', 'ppt', 'pptx', 'txt', 'epub', 'csv', 'rtf'].includes(ext)) {
    return 'Documents';
  }
  return '';
}

export const AddDownloadModal: React.FC<AddDownloadModalProps> = ({
  isOpen,
  initialUrl,
  initialFileName,
  initialHeaders,
  defaultDownloadDir,
  defaultConnections = 8,
  useCategorySubfolders = true,
  capturedFromClipboard = false,
  isMediaUrl = false,
  onClose,
  onSubmit,
  onInspectZip,
  onStartMediaStream,
  onOpenInOctoMedia,
}) => {
  const { t } = useI18n();

  // 1. All React hooks unconditionally at the very top (strict Rules of Hooks compliance)
  const [url, setUrl] = useState('');
  const [fileName, setFileName] = useState('');
  const [connections, setConnections] = useState(defaultConnections);
  const [overrideCategorySubfolder, setOverrideCategorySubfolder] =
    useState<boolean>(useCategorySubfolders);
  const [customDownloadDir, setCustomDownloadDir] = useState<string>('');
  const [startImmediately, setStartImmediately] = useState(true);

  const previewTargetDir = useMemo(() => {
    const baseDir = (customDownloadDir || defaultDownloadDir || '').trim();
    if (!baseDir) return '';
    const cleanBase = baseDir.replace(/[\\/]+$/, '');
    if (!overrideCategorySubfolder) {
      return cleanBase;
    }
    const sub = inferCategorySubfolder(url, fileName);
    if (!sub) return cleanBase;
    const sep = cleanBase.includes('/') && !cleanBase.includes('\\') ? '/' : '\\';
    return `${cleanBase}${sep}${sub}`;
  }, [customDownloadDir, defaultDownloadDir, overrideCategorySubfolder, url, fileName]);

  useEffect(() => {
    if (isOpen) {
      if (initialUrl !== undefined) {
        setUrl(initialUrl);
      }
      if (initialFileName !== undefined) {
        setFileName(initialFileName);
      }
      setConnections(defaultConnections);
      setOverrideCategorySubfolder(useCategorySubfolders);
      setCustomDownloadDir(defaultDownloadDir || '');
    } else {
      setUrl('');
      setFileName('');
      setCustomDownloadDir('');
    }
  }, [isOpen, initialUrl, initialFileName, defaultConnections, useCategorySubfolders, defaultDownloadDir]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  const handleBrowseFolder = async () => {
    try {
      const picked = await invoke<string | null>('pick_download_folder', {
        title: t('addModal.saveDirLabel'),
      });
      if (picked) {
        setCustomDownloadDir(picked);
      }
    } catch (err) {
      console.error('Failed to pick folder:', err);
    }
  };

  const handlePasteUrl = async () => {
    try {
      const text = (await navigator.clipboard.readText()).trim();
      if (text) setUrl(text);
    } catch {
      // Ignore clipboard permission errors
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!url.trim()) return;

    const effectiveSaveDir =
      customDownloadDir && customDownloadDir.trim() !== (defaultDownloadDir || '').trim()
        ? previewTargetDir
        : undefined;

    onSubmit(
      {
        url: url.trim(),
        file_name: fileName.trim() || undefined,
        connections,
        use_category_subfolders: overrideCategorySubfolder,
        headers: initialHeaders,
        save_path: effectiveSaveDir,
      },
      startImmediately
    );

    setUrl('');
    setFileName('');
    setCustomDownloadDir('');
    onClose();
  };

  const trimmedLowerUrl = url.trim().toLowerCase();
  const isDirectStreamManifest =
    trimmedLowerUrl.includes('.m3u8') || trimmedLowerUrl.includes('.mpd');
  const showsOctoMediaOffer =
    Boolean(onOpenInOctoMedia) &&
    !isDirectStreamManifest &&
    (isMediaUrl ||
      /(?:youtube\.com|youtu\.be|vimeo\.com|twitch\.tv|dailymotion\.com|tiktok\.com)/i.test(
        url.trim()
      ));

  // Early return strictly AFTER all hooks have executed
  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/40 dark:bg-black/65 backdrop-blur-sm p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="add-download-modal-title"
    >
      <div className="octoheft-modal-glass w-full max-w-lg rounded-2xl border backdrop-blur-xl flex flex-col overflow-hidden">
        <div className="octoheft-subcard flex items-center justify-between border-b border-slate-200 dark:border-white/[0.08] px-6 py-4 bg-slate-50/85 dark:bg-transparent">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="octoheft-accent-pill flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border">
              <Download className="h-4 w-4" />
            </div>
            <div className="flex flex-wrap items-center gap-2 min-w-0">
              <h2 id="add-download-modal-title" className="text-display-gradient text-base">
                {t('addModal.title')}
              </h2>
              {capturedFromClipboard && (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-cyan-50 dark:bg-cyan-950/80 text-cyan-800 dark:text-cyan-300 border border-cyan-200 dark:border-cyan-500/40">
                  <ClipboardCheck className="h-3 w-3 shrink-0" aria-hidden="true" />
                  <span>{t('addModal.clipboardCapturedBadge')}</span>
                </span>
              )}
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={t('common.close')}
            className="rounded-lg p-1.5 text-slate-500 dark:text-slate-400 hover:bg-slate-200/70 dark:hover:bg-white/10 hover:text-slate-900 dark:hover:text-white transition-all duration-150 active:scale-[0.98]"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          <div>
            <label
              htmlFor="add-download-url"
              className="block text-xs font-semibold text-slate-800 dark:text-slate-200 mb-1.5 flex items-center gap-1.5"
            >
              <Globe className="h-3.5 w-3.5 octoheft-accent-primary" /> {t('addModal.urlLabel')}
            </label>
            <div className="flex items-center gap-1.5 rounded-xl border border-slate-300 dark:border-white/[0.10] bg-white dark:bg-black/40 pe-1.5 focus-within:border-[var(--accent-primary)] focus-within:ring-2 focus-within:ring-[var(--accent-primary)]/20 transition-all duration-150">
              <input
                id="add-download-url"
                type="url"
                required
                autoCapitalize="none"
                spellCheck={false}
                dir="ltr"
                placeholder={t('addModal.urlPlaceholder')}
                value={url}
                onChange={(e) => setUrl(e.target.value)}
                className="octoheft-hero-input flex-1 min-w-0 bg-transparent border-0 px-3.5 py-2 text-xs font-sans text-slate-900 dark:text-slate-100 placeholder-slate-400 focus:outline-none"
                autoFocus
              />
              <button
                type="button"
                onClick={handlePasteUrl}
                title={t('videoAddon.pasteBtn')}
                aria-label={t('videoAddon.pasteBtn')}
                className="inline-flex items-center gap-1 h-7 px-2.5 rounded-lg text-[11px] font-medium border border-slate-200/90 dark:border-white/[0.08] bg-slate-50 dark:bg-white/[0.05] text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white hover:border-slate-300 dark:hover:border-white/20 transition-all duration-150 active:scale-[0.97] shrink-0"
              >
                <ClipboardPaste className="h-3 w-3 octoheft-accent-primary shrink-0" aria-hidden="true" />
                <span>{t('videoAddon.pasteBtn')}</span>
              </button>
            </div>

            {url.toLowerCase().includes('.zip') && onInspectZip && (
              <div className="mt-2 p-2.5 rounded-xl bg-amber-50 dark:bg-amber-950/70 border border-amber-200 dark:border-amber-500/40 flex items-center justify-between gap-2 text-xs text-amber-900 dark:text-amber-200">
                <div className="flex items-center gap-2">
                  <FolderArchive className="h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" />
                  <span>{t('addModal.zipDetected')}</span>
                </div>
                <button
                  type="button"
                  onClick={() => onInspectZip(url.trim())}
                  className="px-2.5 py-1 rounded-lg bg-white dark:bg-slate-800 hover:bg-amber-100 dark:hover:bg-amber-900/60 text-amber-900 dark:text-amber-200 border border-amber-300 dark:border-amber-500/40 font-semibold transition-colors shrink-0"
                >
                  {t('addModal.previewZip')}
                </button>
              </div>
            )}

            {isDirectStreamManifest && onStartMediaStream && (
              <div className="mt-2 p-2.5 rounded-xl bg-indigo-50 dark:bg-indigo-950/70 border border-indigo-200 dark:border-indigo-500/40 flex items-center justify-between gap-2 text-xs text-indigo-900 dark:text-indigo-200">
                <div className="flex items-center gap-2">
                  <Film className="h-4 w-4 shrink-0 text-indigo-600 dark:text-indigo-400" />
                  <span>{t('addModal.mediaDetected')}</span>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    onStartMediaStream(url.trim());
                    setUrl('');
                    setFileName('');
                    onClose();
                  }}
                  className="px-2.5 py-1 rounded-lg bg-white dark:bg-slate-800 hover:bg-indigo-100 dark:hover:bg-indigo-900/60 text-indigo-900 dark:text-indigo-200 border border-indigo-300 dark:border-indigo-500/40 font-semibold transition-colors shrink-0"
                >
                  {t('addModal.nativeRemux')}
                </button>
              </div>
            )}

            {showsOctoMediaOffer && onOpenInOctoMedia && (
              <div className="mt-2 p-2.5 rounded-xl octoheft-accent-pill border flex items-center justify-between gap-2 text-xs">
                <div className="flex items-center gap-2 min-w-0">
                  <Film className="h-4 w-4 shrink-0 octoheft-accent-primary" />
                  <span className="truncate">{t('addModal.octoMediaPageDetected')}</span>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    const target = url.trim();
                    setUrl('');
                    setFileName('');
                    onOpenInOctoMedia(target);
                  }}
                  className="octoheft-btn-accent px-2.5 py-1 rounded-lg border font-semibold transition-all active:scale-[0.98] shrink-0"
                >
                  {t('addModal.openOctoMedia')}
                </button>
              </div>
            )}
          </div>

          {previewTargetDir && (
            <div className="space-y-1.5">
              <div className="flex items-center gap-2">
                <div className="octoheft-subcard flex-1 flex items-center gap-2 rounded-lg bg-slate-50/90 dark:bg-slate-800/80 border border-slate-200/80 dark:border-slate-700 px-3 py-2 text-[11px] text-slate-600 dark:text-slate-300 min-w-0">
                  <Folder className="h-3.5 w-3.5 shrink-0 text-amber-600 dark:text-amber-400" aria-hidden="true" />
                  <span className="font-semibold text-slate-700 dark:text-slate-200 shrink-0">
                    {t('addModal.saveDirLabel')}:
                  </span>
                  <code className="font-mono text-slate-700 dark:text-slate-200 truncate" dir="ltr" title={previewTargetDir}>
                    {previewTargetDir}
                  </code>
                </div>
                <button
                  type="button"
                  onClick={handleBrowseFolder}
                  title={t('settings.browseFolder')}
                  aria-label={t('settings.browseFolder')}
                  className="octoheft-subcard px-2.5 py-2 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-white/10 border border-slate-300 dark:border-white/10 text-slate-700 dark:text-slate-200 text-xs font-semibold flex items-center gap-1.5 transition-all duration-150 active:scale-[0.98] shrink-0"
                >
                  <FolderOpen className="h-3.5 w-3.5 text-amber-600 dark:text-amber-400" />
                  <span>{t('settings.browseFolder')}</span>
                </button>
              </div>

              {/* Per-download Category Subfolder Override */}
              <div className="flex items-center justify-between px-1 text-xs">
                <span className="text-[11px] font-medium text-slate-600 dark:text-slate-300">
                  {t('addModal.routingLabel')}
                </span>
                <div
                  role="group"
                  aria-label={t('addModal.routingLabel')}
                  className="inline-flex rounded-lg bg-slate-100 dark:bg-black/30 p-0.5 border border-slate-200 dark:border-white/[0.08] text-[11px]"
                >
                  <button
                    type="button"
                    onClick={() => setOverrideCategorySubfolder(false)}
                    className={`px-2.5 py-1 rounded-md font-medium border transition-colors ${
                      !overrideCategorySubfolder
                        ? 'octoheft-accent-pill shadow-sm font-semibold'
                        : 'border-transparent text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                    }`}
                  >
                    {t('addModal.routingDirect')}
                  </button>
                  <button
                    type="button"
                    onClick={() => setOverrideCategorySubfolder(true)}
                    className={`px-2.5 py-1 rounded-md font-medium border transition-colors ${
                      overrideCategorySubfolder
                        ? 'octoheft-accent-pill shadow-sm font-semibold'
                        : 'border-transparent text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                    }`}
                  >
                    {t('addModal.routingSubfolder')}
                  </button>
                </div>
              </div>
            </div>
          )}

          <div>
            <label htmlFor="add-download-filename" className="block text-xs font-semibold text-slate-800 dark:text-slate-200 mb-1.5">
              {t('addModal.fileNameLabel')}
            </label>
            <input
              id="add-download-filename"
              type="text"
              spellCheck={false}
              placeholder={t('addModal.fileNamePlaceholder')}
              value={fileName}
              onChange={(e) => setFileName(e.target.value)}
              className="w-full rounded-lg bg-white dark:bg-slate-800 border border-slate-300 dark:border-white/10 px-3.5 py-2 text-sm text-slate-900 dark:text-slate-100 placeholder-slate-400 focus:border-[var(--accent-primary)] focus:outline-none focus:ring-2 focus:ring-[var(--accent-primary)]/25 transition-all duration-150"
            />
          </div>

          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label htmlFor="add-download-connections" className="text-xs font-semibold text-slate-800 dark:text-slate-200 flex items-center gap-1.5">
                <Sliders className="h-3.5 w-3.5 octoheft-accent-primary" /> {t('addModal.connectionsLabel')}
              </label>
              <span className="accent-neon text-xs font-sans tabular-nums font-bold">
                {t('addModal.threadsCount', { count: connections })}
              </span>
            </div>
            <input
              id="add-download-connections"
              type="range"
              min="1"
              max="32"
              step="1"
              value={connections}
              onChange={(e) => setConnections(parseInt(e.target.value, 10))}
              className="w-full h-1.5 bg-slate-200 dark:bg-slate-700 rounded-lg appearance-none cursor-pointer"
            />
            <div className="flex justify-between text-[10px] font-sans tabular-nums text-slate-500 dark:text-slate-400 mt-1">
              <span>{t('addModal.singleScale')}</span>
              <span>{t('addModal.optimalScale')}</span>
              <span>{t('addModal.turboScale')}</span>
              <span>{t('addModal.maxScale')}</span>
            </div>
          </div>

          <div className="pt-3 flex items-center justify-between border-t border-slate-200 dark:border-white/[0.08]">
            <div className="flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300">
              <input
                id="add-download-immediate"
                type="checkbox"
                checked={startImmediately}
                onChange={(e) => setStartImmediately(e.target.checked)}
                className="h-4 w-4 rounded border-slate-300 dark:border-slate-600 cursor-pointer"
              />
              <label htmlFor="add-download-immediate" className="cursor-pointer select-none">
                {t('addModal.startImmediately')}
              </label>
            </div>

            <div className="flex gap-2">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 rounded-lg text-xs font-medium text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-white/10 transition-all duration-150 active:scale-[0.98]"
              >
                {t('common.cancel')}
              </button>
              <button
                type="submit"
                className="octoheft-btn-accent px-5 py-2 rounded-lg text-xs font-semibold border transition-all duration-150 active:scale-[0.98]"
              >
                {t('addModal.submit')}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
};
