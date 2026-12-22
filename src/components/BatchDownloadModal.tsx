import React, { useState, useEffect } from 'react';
import { QueueConfig } from '../types';
import { X, Layers, Sparkles, CheckCircle2, AlertCircle } from 'lucide-react';
import { invoke } from '@tauri-apps/api/core';
import { useI18n } from '../i18n';

interface BatchDownloadModalProps {
  isOpen: boolean;
  onClose: () => void;
  queues: QueueConfig[];
  onSubmit: (urls: string[], queueId: string | null, startImmediately: boolean) => void;
}

export const BatchDownloadModal: React.FC<BatchDownloadModalProps> = ({
  isOpen,
  onClose,
  queues,
  onSubmit,
}) => {
  const { t } = useI18n();
  const [pattern, setPattern] = useState('https://example.com/files/track_[001-010].mp3');
  const [expandedUrls, setExpandedUrls] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [selectedQueue, setSelectedQueue] = useState<string>('main_queue');
  const [startImmediately, setStartImmediately] = useState(false);

  useEffect(() => {
    if (!isOpen) return;

    if (!pattern.includes('[') || !pattern.includes(']')) {
      setExpandedUrls(pattern.trim() ? [pattern.trim()] : []);
      setError(null);
      return;
    }

    const timer = setTimeout(async () => {
      try {
        const res = await invoke<string[]>('expand_batch_pattern', { pattern: pattern.trim() });
        setExpandedUrls(res);
        setError(null);
      } catch (err) {
        setError(String(err));
        setExpandedUrls([]);
      }
    }, 150);

    return () => clearTimeout(timer);
  }, [pattern, isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (expandedUrls.length === 0) return;

    onSubmit(expandedUrls, selectedQueue === 'none' ? null : selectedQueue, startImmediately);
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/45 dark:bg-black/65 backdrop-blur-sm p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="batch-modal-title"
    >
      <div className="octoheft-modal-glass w-full max-w-xl rounded-2xl border backdrop-blur-xl flex flex-col max-h-[85vh] overflow-hidden">
        {/* Header */}
        <div className="octoheft-subcard flex items-center justify-between border-b border-slate-200 dark:border-white/[0.08] px-6 py-4 bg-slate-50/85 dark:bg-transparent">
          <div className="flex items-center gap-2.5">
            <div className="octoheft-accent-pill flex h-9 w-9 items-center justify-center rounded-xl border">
              <Layers className="h-4 w-4" />
            </div>
            <div>
              <h2 id="batch-modal-title" className="text-display-gradient text-base">
                {t('batchModal.title')}
              </h2>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">{t('batchModal.subtitle')}</p>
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

        {/* Form Body */}
        <form onSubmit={handleSubmit} className="p-6 flex-1 overflow-y-auto space-y-4">
          <div>
            <label
              htmlFor="batch-pattern-input"
              className="block text-xs font-semibold text-slate-800 dark:text-slate-200 mb-1.5 flex items-center gap-1.5"
            >
              <Sparkles className="h-3.5 w-3.5 octoheft-accent-primary" /> {t('batchModal.patternLabel')}
            </label>
            <input
              id="batch-pattern-input"
              type="text"
              required
              dir="ltr"
              autoCapitalize="none"
              spellCheck={false}
              value={pattern}
              onChange={(e) => setPattern(e.target.value)}
              placeholder={t('batchModal.patternPlaceholder')}
              className="w-full rounded-xl bg-white dark:bg-slate-800 border border-slate-300 dark:border-white/[0.10] px-3.5 py-2 text-xs text-slate-900 dark:text-slate-100 font-sans placeholder-slate-400 focus:border-[var(--accent-primary)] focus:outline-none focus:ring-2 focus:ring-[var(--accent-primary)]/20 transition-all"
              autoFocus
            />
            <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1.5">
              {t('batchModal.tipPrefix')}{' '}
              <span className="font-mono text-slate-700 dark:text-slate-200 px-1 py-0.5 rounded bg-slate-100 dark:bg-white/[0.06] font-medium" dir="ltr">[001-020]</span>
              {t('batchModal.tipMiddle')}
              <span className="font-mono text-slate-700 dark:text-slate-200 px-1 py-0.5 rounded bg-slate-100 dark:bg-white/[0.06] font-medium" dir="ltr">[a-f]</span>
              {t('batchModal.tipSuffix')}
            </p>
          </div>

          {error && (
            <div className="p-3 rounded-xl bg-rose-500/[0.09] dark:bg-rose-500/[0.12] border border-rose-500/25 text-rose-700 dark:text-rose-200 text-xs flex items-center gap-2">
              <AlertCircle className="h-4 w-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {/* Expanded Preview */}
          <div>
            <div className="flex items-center justify-between text-xs mb-1.5">
              <span className="font-semibold text-slate-800 dark:text-slate-200 font-sans tabular-nums">
                {t('batchModal.previewTitle', { count: expandedUrls.length })}
              </span>
              {expandedUrls.length > 0 && (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-500/[0.10] text-emerald-700 dark:text-emerald-300 border border-emerald-500/25 text-[10.5px] font-semibold">
                  <CheckCircle2 className="h-3 w-3" /> {t('batchModal.validPattern')}
                </span>
              )}
            </div>
            <div className="octoheft-subcard h-36 rounded-xl bg-slate-50 dark:bg-black/30 border border-slate-200 dark:border-white/[0.08] p-2.5 overflow-y-auto font-sans text-xs text-slate-700 dark:text-slate-200 space-y-1">
              {expandedUrls.length > 0 ? (
                expandedUrls.map((url, i) => (
                  <div key={i} className="flex items-center gap-2 rounded-md px-2 py-1 hover:bg-slate-200/50 dark:hover:bg-white/[0.04] transition-colors" dir="ltr">
                    <span className="text-[10.5px] tabular-nums text-slate-400 dark:text-slate-500 shrink-0 w-7">#{i + 1}</span>
                    <span className="truncate text-slate-700 dark:text-slate-200">{url}</span>
                  </div>
                ))
              ) : (
                <div className="h-full flex items-center justify-center text-slate-400 dark:text-slate-500">
                  {t('batchModal.noUrls')}
                </div>
              )}
            </div>
          </div>

          {/* Queue & Start Options */}
          <div className="grid grid-cols-2 gap-3 pt-1">
            <div>
              <label htmlFor="batch-queue-select" className="block text-xs font-semibold text-slate-800 dark:text-slate-200 mb-1.5">
                {t('batchModal.assignQueue')}
              </label>
              <select
                id="batch-queue-select"
                value={selectedQueue}
                onChange={(e) => setSelectedQueue(e.target.value)}
                className="w-full rounded-xl bg-white dark:bg-slate-800 border border-slate-300 dark:border-white/[0.10] px-3 py-2 text-xs text-slate-900 dark:text-slate-100 focus:border-[var(--accent-primary)] focus:outline-none focus:ring-2 focus:ring-[var(--accent-primary)]/20 transition-colors"
              >
                <option value="none">{t('batchModal.directNoQueue')}</option>
                {queues.map((q) => (
                  <option key={q.id} value={q.id}>
                    {q.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex flex-col justify-end">
              <div className="flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300 h-9">
                <input
                  id="batch-start-immediate"
                  type="checkbox"
                  checked={startImmediately}
                  onChange={(e) => setStartImmediately(e.target.checked)}
                  className="h-4 w-4 rounded border-slate-300 dark:border-slate-600 cursor-pointer"
                />
                <label htmlFor="batch-start-immediate" className="cursor-pointer select-none">
                  {t('batchModal.startImmediately')}
                </label>
              </div>
            </div>
          </div>

          {/* Actions */}
          <div className="pt-3 flex items-center justify-end gap-2 border-t border-slate-200 dark:border-white/[0.08]">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-lg text-xs font-medium text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-white/10 transition-all duration-150 active:scale-[0.98]"
            >
              {t('common.cancel')}
            </button>
            <button
              type="submit"
              disabled={expandedUrls.length === 0}
              className="octoheft-btn-accent px-5 py-2 rounded-lg text-xs font-semibold border disabled:opacity-50 disabled:cursor-not-allowed transition-all duration-150 active:scale-[0.98] tabular-nums"
            >
              {t('batchModal.submit', { count: expandedUrls.length })}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
