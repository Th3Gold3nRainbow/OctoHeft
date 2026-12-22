import React, { useState, useEffect } from 'react';
import { ZipPreviewResult, ZipFileEntry } from '../types';
import { formatBytes } from '../utils';
import { X, FolderArchive, File, Folder, Download, Search, CheckCircle2, AlertCircle, Loader2 } from 'lucide-react';
import { invoke } from '@tauri-apps/api/core';
import { useI18n } from '../i18n';

interface ZipPreviewModalProps {
  isOpen: boolean;
  initialUrl?: string;
  onClose: () => void;
  onDownloadFull: (url: string) => void;
}

export const ZipPreviewModal: React.FC<ZipPreviewModalProps> = ({
  isOpen,
  initialUrl,
  onClose,
  onDownloadFull,
}) => {
  const { t } = useI18n();
  const [url, setUrl] = useState(initialUrl || '');
  const [preview, setPreview] = useState<ZipPreviewResult | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [filterQuery, setFilterQuery] = useState('');
  const [extractingEntry, setExtractingEntry] = useState<string | null>(null);
  const [extractedSuccess, setExtractedSuccess] = useState<string | null>(null);
  const [selectedEntries, setSelectedEntries] = useState<Set<string>>(() => new Set());
  const [extractingBatch, setExtractingBatch] = useState(false);

  useEffect(() => {
    if (initialUrl) {
      setUrl(initialUrl);
      fetchPreview(initialUrl);
    }
  }, [initialUrl, isOpen]);

  useEffect(() => {
    setSelectedEntries(new Set());
  }, [preview?.url]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  const fetchPreview = async (targetUrl: string) => {
    if (!targetUrl.trim()) return;
    setLoading(true);
    setError(null);
    setPreview(null);
    setExtractedSuccess(null);

    try {
      const res = await invoke<ZipPreviewResult>('preview_remote_zip', { url: targetUrl.trim() });
      setPreview(res);
    } catch (err) {
      setError(String(err));
    } finally {
      setLoading(false);
    }
  };

  const handleExtractSingle = async (entry: ZipFileEntry) => {
    if (!preview) return;
    setExtractingEntry(entry.name);
    setExtractedSuccess(null);
    try {
      const savedPath = await invoke<string>('download_zip_entry', {
        url: preview.url,
        entry,
        savePath: null,
      });
      setExtractedSuccess(t('zipModal.extractedPrefix', { path: savedPath }));
    } catch (err) {
      alert(t('zipModal.extractionFailed', { error: String(err) }));
    } finally {
      setExtractingEntry(null);
    }
  };

  const toggleEntrySelected = (name: string) => {
    setSelectedEntries((prev) => {
      const next = new Set(prev);
      if (next.has(name)) next.delete(name);
      else next.add(name);
      return next;
    });
  };

  const handleExtractSelected = async () => {
    if (!preview || selectedEntries.size === 0 || extractingBatch) return;
    const targets = (preview.files || []).filter((f) => !f.is_directory && selectedEntries.has(f.name));
    if (targets.length === 0) return;
    setExtractingBatch(true);
    setExtractedSuccess(null);
    let lastSavedPath = '';
    try {
      for (const entry of targets) {
        setExtractingEntry(entry.name);
        lastSavedPath = await invoke<string>('download_zip_entry', {
          url: preview.url,
          entry,
          savePath: null,
        });
      }
      if (lastSavedPath) {
        setExtractedSuccess(t('zipModal.extractedPrefix', { path: lastSavedPath }));
      }
      setSelectedEntries(new Set());
    } catch (err) {
      alert(t('zipModal.extractionFailed', { error: String(err) }));
    } finally {
      setExtractingEntry(null);
      setExtractingBatch(false);
    }
  };

  if (!isOpen) return null;

  const filteredFiles = (preview?.files || []).filter((f) =>
    f.name.toLowerCase().includes(filterQuery.toLowerCase())
  );
  const selectableFilteredFiles = filteredFiles.filter((f) => !f.is_directory);
  const allFilteredSelected =
    selectableFilteredFiles.length > 0 &&
    selectableFilteredFiles.every((f) => selectedEntries.has(f.name));

  const toggleSelectAllFiltered = () => {
    setSelectedEntries((prev) => {
      const next = new Set(prev);
      if (allFilteredSelected) {
        for (const f of selectableFilteredFiles) next.delete(f.name);
      } else {
        for (const f of selectableFilteredFiles) next.add(f.name);
      }
      return next;
    });
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/45 dark:bg-black/65 backdrop-blur-sm p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="zip-preview-modal-title"
    >
      <div className="octoheft-modal-glass w-full max-w-3xl rounded-2xl border backdrop-blur-xl flex flex-col max-h-[88vh] overflow-hidden">
        {/* Header */}
        <div className="octoheft-subcard flex items-center justify-between border-b border-slate-200 dark:border-white/[0.08] px-6 py-4 bg-slate-50/85 dark:bg-transparent">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-amber-500/[0.10] text-amber-700 dark:text-amber-300 border border-amber-500/25">
              <FolderArchive className="h-4 w-4" />
            </div>
            <div>
              <h2 id="zip-preview-modal-title" className="text-display-gradient text-base">
                {t('zipModal.title')}
              </h2>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                {t('zipModal.subtitle')}
              </p>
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

        {/* URL Input Bar */}
        <div className="octoheft-subcard p-4 border-b border-slate-200 dark:border-white/[0.08] bg-slate-50/60 dark:bg-black/15 flex gap-2">
          <input
            type="url"
            dir="ltr"
            autoCapitalize="none"
            spellCheck={false}
            aria-label={t('zipModal.urlPlaceholder')}
            placeholder={t('zipModal.urlPlaceholder')}
            value={url}
            onChange={(e) => setUrl(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && fetchPreview(url)}
            className="flex-1 rounded-xl bg-white dark:bg-slate-800 border border-slate-300 dark:border-white/[0.10] px-3.5 py-2 text-xs text-slate-900 dark:text-slate-100 font-sans placeholder-slate-400 focus:border-[var(--accent-primary)] focus:outline-none focus:ring-2 focus:ring-[var(--accent-primary)]/20 transition-all"
          />
          <button
            type="button"
            onClick={() => fetchPreview(url)}
            disabled={loading || !url.trim()}
            className="octoheft-btn-accent px-4 py-2 rounded-xl text-xs font-semibold border disabled:opacity-50 transition-all duration-150 active:scale-[0.98] flex items-center gap-1.5 shrink-0"
          >
            {loading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : null}
            <span>{t('zipModal.inspectBtn')}</span>
          </button>
        </div>

        {/* Content View */}
        <div className="flex-1 overflow-y-auto p-6 space-y-4">
          {error && (
            <div className="p-3 rounded-xl bg-rose-500/[0.09] dark:bg-rose-500/[0.12] border border-rose-500/25 text-rose-700 dark:text-rose-200 text-xs flex items-center gap-2">
              <AlertCircle className="h-4 w-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {extractedSuccess && (
            <div className="p-3 rounded-xl bg-emerald-500/[0.09] dark:bg-emerald-500/[0.12] border border-emerald-500/25 text-emerald-800 dark:text-emerald-300 text-xs flex items-center gap-2">
              <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
              <span className="truncate">{extractedSuccess}</span>
            </div>
          )}

          {loading ? (
            <div className="py-16 flex flex-col items-center justify-center text-center">
              <Loader2 className="h-8 w-8 animate-spin octoheft-accent-primary mb-2.5" />
              <p className="text-xs text-slate-800 dark:text-slate-100 font-semibold">{t('zipModal.loadingTitle')}</p>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">{t('zipModal.loadingSubtitle')}</p>
            </div>
          ) : preview ? (
            <div className="space-y-4">
              {/* Archive Stats */}
              <div className="grid grid-cols-3 gap-3 text-xs">
                <div className="octoheft-subcard p-3 rounded-xl bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-white/[0.08]">
                  <span className="text-slate-500 dark:text-slate-400 block text-[10px] font-semibold uppercase tracking-[0.06em]">{t('zipModal.statTotalSize')}</span>
                  <span className="font-bold font-sans tabular-nums text-slate-900 dark:text-slate-100 text-sm mt-0.5 block">
                    {formatBytes(preview.total_archive_size)}
                  </span>
                </div>
                <div className="octoheft-subcard p-3 rounded-xl bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-white/[0.08]">
                  <span className="text-slate-500 dark:text-slate-400 block text-[10px] font-semibold uppercase tracking-[0.06em]">{t('zipModal.statEnclosed')}</span>
                  <span className="font-bold font-sans tabular-nums text-emerald-700 dark:text-emerald-300 text-sm mt-0.5 block">
                    {t('zipModal.entriesCount', { count: preview.entries_count })}
                  </span>
                </div>
                <div className="octoheft-subcard p-3 rounded-xl bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-white/[0.08] flex items-center justify-between gap-2">
                  <div>
                    <span className="text-slate-500 dark:text-slate-400 block text-[10px] font-semibold uppercase tracking-[0.06em]">{t('zipModal.statTransferred')}</span>
                    <span className="accent-neon font-bold font-sans tabular-nums text-sm mt-0.5 block">&lt; 64 KB</span>
                  </div>
                  <span className="text-[10px] px-2 py-0.5 rounded-full bg-emerald-500/[0.10] text-emerald-700 dark:text-emerald-300 border border-emerald-500/25 font-semibold shrink-0">
                    {t('zipModal.fractionOfFile')}
                  </span>
                </div>
              </div>

              {/* Filter Input */}
              <div className="relative">
                <Search className="absolute start-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
                <input
                  type="search"
                  aria-label={t('zipModal.filterPlaceholder')}
                  placeholder={t('zipModal.filterPlaceholder')}
                  value={filterQuery}
                  onChange={(e) => setFilterQuery(e.target.value)}
                  spellCheck={false}
                  className="w-full rounded-xl bg-white dark:bg-slate-800 border border-slate-300 dark:border-white/[0.10] ps-8 pe-3 py-2 text-xs text-slate-900 dark:text-slate-100 placeholder-slate-400 focus:border-[var(--accent-primary)] focus:outline-none focus:ring-2 focus:ring-[var(--accent-primary)]/20 transition-all"
                />
              </div>

              {/* Files Tree Table */}
              <div className="octoheft-subcard rounded-xl border border-slate-200 dark:border-white/[0.08] bg-white dark:bg-slate-900 overflow-hidden max-h-72 overflow-y-auto">
                <table className="w-full text-start text-xs">
                  <thead className="sticky top-0 z-10 bg-slate-50/95 dark:bg-slate-800/95 backdrop-blur-sm border-b border-slate-200 dark:border-white/[0.08] text-[10px] uppercase text-slate-500 dark:text-slate-400 font-semibold tracking-[0.08em]">
                    <tr>
                      <th className="py-2.5 ps-3 pe-1 w-8 text-center">
                        <input
                          type="checkbox"
                          checked={allFilteredSelected}
                          disabled={selectableFilteredFiles.length === 0 || extractingBatch}
                          onChange={toggleSelectAllFiltered}
                          aria-label={t('table.selectAll')}
                          className="h-3.5 w-3.5 rounded border-slate-300 dark:border-slate-600 cursor-pointer disabled:opacity-40"
                        />
                      </th>
                      <th className="py-2.5 px-2.5 text-start">{t('zipModal.colFileName')}</th>
                      <th className="py-2.5 px-3 text-end">{t('zipModal.colSize')}</th>
                      <th className="py-2.5 px-3 text-start">{t('zipModal.colMethod')}</th>
                      <th className="py-2.5 px-3 text-end">{t('zipModal.colAction')}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-white/[0.05] font-sans">
                    {filteredFiles.map((f, i) => {
                      const cleanName = f.name.replace(/\/$/, '');
                      const segments = cleanName.split('/').filter(Boolean);
                      const depth = Math.min(4, Math.max(0, segments.length - 1));
                      const baseName = segments[segments.length - 1] || f.name;
                      const isChecked = selectedEntries.has(f.name);

                      return (
                        <tr
                          key={i}
                          className={`transition-colors ${
                            isChecked
                              ? 'octoheft-accent-row-selected'
                              : 'hover:bg-slate-50 dark:hover:bg-white/[0.03]'
                          }`}
                        >
                          <td className="py-2 ps-3 pe-1 text-center align-middle">
                            {!f.is_directory && (
                              <input
                                type="checkbox"
                                checked={isChecked}
                                disabled={extractingBatch}
                                onChange={() => toggleEntrySelected(f.name)}
                                aria-label={f.name}
                                className="h-3.5 w-3.5 rounded border-slate-300 dark:border-slate-600 cursor-pointer"
                              />
                            )}
                          </td>
                          <td className="py-2 px-2.5 max-w-xs truncate text-slate-800 dark:text-slate-200 align-middle">
                            <div
                              className="flex items-center gap-2 min-w-0"
                              style={{ paddingInlineStart: `${depth * 14}px` }}
                            >
                              {f.is_directory ? (
                                <Folder className="h-3.5 w-3.5 text-amber-600 dark:text-amber-400 shrink-0" />
                              ) : (
                                <File className="h-3.5 w-3.5 octoheft-accent-primary shrink-0" />
                              )}
                              <span
                                className={`truncate ${
                                  f.is_directory
                                    ? 'font-semibold text-slate-900 dark:text-slate-100'
                                    : 'font-medium text-slate-700 dark:text-slate-200'
                                }`}
                                title={f.name}
                              >
                                {baseName}
                              </span>
                            </div>
                          </td>
                          <td className="py-2 px-3 whitespace-nowrap text-end font-sans tabular-nums text-slate-700 dark:text-slate-300 align-middle">
                            {f.is_directory ? '--' : formatBytes(f.uncompressed_size)}
                          </td>
                          <td className="py-2 px-3 whitespace-nowrap text-slate-500 dark:text-slate-400 text-[11px] align-middle">
                            {f.compression_name}
                          </td>
                          <td className="py-2 px-3 whitespace-nowrap text-end align-middle">
                            {!f.is_directory && (
                              <button
                                type="button"
                                onClick={() => handleExtractSingle(f)}
                                disabled={extractingEntry === f.name || extractingBatch}
                                className="octoheft-accent-pill px-2.5 py-1 rounded-lg border disabled:opacity-50 text-[11px] font-semibold transition-all active:scale-[0.97] inline-flex items-center gap-1"
                              >
                                {extractingEntry === f.name ? (
                                  <Loader2 className="h-3 w-3 animate-spin" />
                                ) : (
                                  <Download className="h-3 w-3" />
                                )}
                                <span>{t('zipModal.extractFile')}</span>
                              </button>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          ) : (
            <div className="py-12 text-center text-slate-500 dark:text-slate-400 text-xs">
              {t('zipModal.emptyPrompt')}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="octoheft-subcard flex items-center justify-between border-t border-slate-200 dark:border-white/[0.08] px-6 py-4 bg-slate-50/85 dark:bg-transparent gap-3">
          <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
            {t('zipModal.footerHint')}
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-lg text-xs font-medium text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white hover:bg-slate-200/60 dark:hover:bg-white/10 transition-all duration-150 active:scale-[0.98]"
            >
              {t('common.close')}
            </button>
            {preview && selectedEntries.size > 0 && (
              <button
                type="button"
                onClick={handleExtractSelected}
                disabled={extractingBatch}
                className="octoheft-accent-pill px-4 py-2 rounded-lg text-xs font-semibold border transition-all duration-150 active:scale-[0.98] inline-flex items-center gap-1.5 tabular-nums disabled:opacity-50"
              >
                {extractingBatch ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Download className="h-3.5 w-3.5" />
                )}
                <span>
                  {t('zipModal.extractFile')} ({selectedEntries.size})
                </span>
              </button>
            )}
            {preview && (
              <button
                type="button"
                onClick={() => {
                  onDownloadFull(preview.url);
                  onClose();
                }}
                className="octoheft-btn-accent px-5 py-2 rounded-lg text-xs font-semibold border transition-all duration-150 active:scale-[0.98]"
              >
                {t('zipModal.downloadFull')}
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
