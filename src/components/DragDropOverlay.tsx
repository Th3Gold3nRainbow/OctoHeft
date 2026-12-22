import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Link2 } from 'lucide-react';
import { useI18n } from '../i18n';
import {
  extractHttpUrlFromDataTransfer,
  isExternalUrlDragEvent,
  setInternalRowDragActive,
} from '../utils/dragState';

interface DragDropOverlayProps {
  onUrlDropped: (url: string) => void;
  onInvalidDrop: () => void;
}

export const DragDropOverlay: React.FC<DragDropOverlayProps> = ({
  onUrlDropped,
  onInvalidDrop,
}) => {
  const { t } = useI18n();
  const [isVisible, setIsVisible] = useState(false);
  const dragCounterRef = useRef(0);
  const onUrlDroppedRef = useRef(onUrlDropped);
  const onInvalidDropRef = useRef(onInvalidDrop);

  useEffect(() => {
    onUrlDroppedRef.current = onUrlDropped;
    onInvalidDropRef.current = onInvalidDrop;
  }, [onUrlDropped, onInvalidDrop]);

  useEffect(() => {
    const resetOverlay = () => {
      dragCounterRef.current = 0;
      setIsVisible(false);
    };

    const handleDragEnter = (e: DragEvent) => {
      if (!isExternalUrlDragEvent(e)) return;
      e.preventDefault();
      dragCounterRef.current += 1;
      setIsVisible(true);
    };

    const handleDragOver = (e: DragEvent) => {
      if (!isExternalUrlDragEvent(e)) return;
      e.preventDefault();
      if (e.dataTransfer) {
        e.dataTransfer.dropEffect = 'copy';
      }
      setIsVisible((prev) => (prev ? prev : true));
    };

    const handleDragLeave = (e: DragEvent) => {
      if (dragCounterRef.current <= 0) return;
      dragCounterRef.current = Math.max(0, dragCounterRef.current - 1);
      // Also close if pointer left the viewport completely
      if (
        dragCounterRef.current === 0 ||
        e.clientX <= 0 ||
        e.clientY <= 0 ||
        e.clientX >= window.innerWidth ||
        e.clientY >= window.innerHeight
      ) {
        resetOverlay();
      }
    };

    const handleDrop = (e: DragEvent) => {
      if (!isExternalUrlDragEvent(e)) {
        resetOverlay();
        return;
      }
      e.preventDefault();
      resetOverlay();

      const extractedUrl = extractHttpUrlFromDataTransfer(e.dataTransfer);
      if (extractedUrl) {
        onUrlDroppedRef.current(extractedUrl);
      } else {
        onInvalidDropRef.current();
      }
    };

    const handleDragEnd = () => {
      setInternalRowDragActive(false);
      resetOverlay();
    };

    const handleBlur = () => {
      setInternalRowDragActive(false);
      resetOverlay();
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        resetOverlay();
      }
    };

    window.addEventListener('dragenter', handleDragEnter);
    window.addEventListener('dragover', handleDragOver);
    window.addEventListener('dragleave', handleDragLeave);
    window.addEventListener('drop', handleDrop);
    window.addEventListener('dragend', handleDragEnd);
    window.addEventListener('blur', handleBlur);
    window.addEventListener('keydown', handleKeyDown);

    return () => {
      window.removeEventListener('dragenter', handleDragEnter);
      window.removeEventListener('dragover', handleDragOver);
      window.removeEventListener('dragleave', handleDragLeave);
      window.removeEventListener('drop', handleDrop);
      window.removeEventListener('dragend', handleDragEnd);
      window.removeEventListener('blur', handleBlur);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, []);

  if (!isVisible || typeof document === 'undefined') return null;

  return createPortal(
    <div
      role="region"
      aria-label={t('dragDrop.title')}
      className="pointer-events-none fixed inset-0 z-[65] flex items-center justify-center p-6 bg-slate-950/35 dark:bg-black/75 backdrop-blur-md transition-opacity duration-150 select-none"
    >
      <div className="octoheft-drop-frame octoheft-modal-glass relative flex w-full max-w-lg flex-col items-center justify-center rounded-3xl border-2 border-dashed bg-white/92 dark:bg-[#0c0d12]/85 px-8 py-12 text-center backdrop-blur-2xl overflow-hidden">
        <div className="relative mb-5">
          <div aria-hidden="true" className="octoheft-empty-halo-ring" />
          <div
            className="octoheft-drop-float relative z-[1] flex h-16 w-16 items-center justify-center rounded-2xl border shadow-lg"
            style={{
              backgroundColor: 'var(--accent-soft)',
              borderColor: 'var(--accent-border)',
              color: 'var(--accent-primary)',
              boxShadow: '0 0 28px -6px rgba(var(--accent-rgb), 0.55)',
            }}
          >
            <Link2 className="h-8 w-8" aria-hidden="true" />
          </div>
        </div>

        <h2 className="text-display-gradient text-lg sm:text-xl">
          {t('dragDrop.title')}
        </h2>
        <p className="mt-2 max-w-sm text-xs leading-relaxed text-slate-600 dark:text-slate-300">
          {t('dragDrop.subtitle')}
        </p>

        <span className="mt-4 inline-flex items-center rounded-full border border-slate-200/90 dark:border-white/10 bg-slate-100/90 dark:bg-white/[0.06] px-3 py-1 font-sans text-[11px] font-medium text-slate-600 dark:text-slate-300">
          {t('dragDrop.hint')}
        </span>
      </div>
    </div>,
    document.body
  );
};
