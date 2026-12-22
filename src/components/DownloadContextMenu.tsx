import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { invoke } from '@tauri-apps/api/core';
import {
  ExternalLink,
  Folder,
  Pause,
  Play,
  Copy,
  BarChart2,
  Trash2,
  Calendar,
  ChevronRight,
  Check,
} from 'lucide-react';
import { DownloadTask, QueueConfig } from '../types';
import { useI18n } from '../i18n';
import { useToast } from '../context/ToastContext';

interface DownloadContextMenuProps {
  task: DownloadTask | null;
  position: { x: number; y: number } | null;
  onClose: () => void;
  onOpenFile: (path: string) => void;
  onOpenFolder: (path: string) => void;
  onPause: (id: string) => void;
  onResume: (id: string) => void;
  onCopyUrl: (url: string) => void;
  onInspect: (task: DownloadTask) => void;
  onDelete: (id: string) => void;
}

const VIEWPORT_PADDING = 8;

export const DownloadContextMenu: React.FC<DownloadContextMenuProps> = ({
  task,
  position,
  onClose,
  onOpenFile,
  onOpenFolder,
  onPause,
  onResume,
  onCopyUrl,
  onInspect,
  onDelete,
}) => {
  const { t } = useI18n();
  const { toast } = useToast();
  const menuRef = useRef<HTMLDivElement | null>(null);
  const [coords, setCoords] = useState<{ left: number; top: number } | null>(null);
  const [queues, setQueues] = useState<QueueConfig[]>([]);
  const [isQueueMenuOpen, setIsQueueMenuOpen] = useState(false);
  const [submenuFlipLeft, setSubmenuFlipLeft] = useState(false);

  useEffect(() => {
    if (!task || !position) {
      setIsQueueMenuOpen(false);
      return;
    }
    let active = true;
    invoke<QueueConfig[]>('get_queues')
      .then((res) => {
        if (active) {
          setQueues(Array.isArray(res) ? res : []);
        }
      })
      .catch(() => {
        if (active) setQueues([]);
      });
    return () => {
      active = false;
    };
  }, [task, position]);

  useLayoutEffect(() => {
    if (!task || !position) {
      setCoords(null);
      return;
    }

    const clamp = () => {
      const el = menuRef.current;
      const vw = window.innerWidth;
      const vh = window.innerHeight;
      const rect = el?.getBoundingClientRect();
      const width = rect?.width || 224;
      const height = rect?.height || 260;

      const left = Math.max(
        VIEWPORT_PADDING,
        Math.min(position.x, vw - width - VIEWPORT_PADDING)
      );
      const top = Math.max(
        VIEWPORT_PADDING,
        Math.min(position.y, vh - height - VIEWPORT_PADDING)
      );

      setSubmenuFlipLeft(left + width + 206 > vw - VIEWPORT_PADDING);
      setCoords({ left, top });
    };

    clamp();
    // Re-clamp on next frame in case fonts/layout settle slightly
    const raf = window.requestAnimationFrame(clamp);
    return () => window.cancelAnimationFrame(raf);
  }, [task, position]);

  useEffect(() => {
    if (!task || !position) return;

    const handlePointerDown = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        onClose();
      }
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
        return;
      }

      if (e.key === ' ' && task.status !== 'completed') {
        e.preventDefault();
        onClose();
        if (task.status === 'downloading') {
          onPause(task.id);
        } else {
          onResume(task.id);
        }
        return;
      }

      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'c' && task.url && task.url.trim()) {
        e.preventDefault();
        onClose();
        onCopyUrl(task.url);
        return;
      }

      if (e.key === 'Delete') {
        e.preventDefault();
        onClose();
        onDelete(task.id);
      }
    };

    const handleScroll = () => onClose();
    const handleBlur = () => onClose();
    const handleResize = () => onClose();

    document.addEventListener('mousedown', handlePointerDown, true);
    window.addEventListener('keydown', handleKeyDown, true);
    window.addEventListener('scroll', handleScroll, true);
    window.addEventListener('blur', handleBlur);
    window.addEventListener('resize', handleResize);

    return () => {
      document.removeEventListener('mousedown', handlePointerDown, true);
      window.removeEventListener('keydown', handleKeyDown, true);
      window.removeEventListener('scroll', handleScroll, true);
      window.removeEventListener('blur', handleBlur);
      window.removeEventListener('resize', handleResize);
    };
  }, [task, position, onClose, onPause, onResume, onCopyUrl, onDelete]);

  if (!task || !position || typeof document === 'undefined') return null;

  const isCompleted = task.status === 'completed';
  const isDownloading = task.status === 'downloading';
  const hasSavePath = Boolean(task.save_path && task.save_path.trim());
  const hasUrl = Boolean(task.url && task.url.trim());

  const runAndClose = (fn: () => void) => {
    onClose();
    fn();
  };

  const handleToggleQueueAssignment = async (queue: QueueConfig) => {
    const isAssigned = Array.isArray(queue.task_ids) && queue.task_ids.includes(task.id);
    onClose();
    try {
      if (isAssigned) {
        await invoke('remove_task_from_queue', {
          queueId: queue.id,
          taskId: task.id,
        });
        toast.info(t('contextMenu.removedFromQueue', { queue: queue.name }));
      } else {
        await invoke('add_task_to_queue', {
          queueId: queue.id,
          taskId: task.id,
        });
        toast.success(t('contextMenu.addedToQueue', { queue: queue.name }));
      }
    } catch (err) {
      toast.error(t('contextMenu.queueActionError', { error: String(err) }));
    }
  };

  const itemClass =
    'w-full flex items-center justify-between gap-2 px-3 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-900/[0.06] dark:hover:bg-white/[0.08] hover:text-slate-950 dark:hover:text-white focus-visible:outline-none focus-visible:bg-slate-900/[0.08] dark:focus-visible:bg-white/[0.1] transition-colors duration-100 text-start rounded-lg';

  const kbdClass =
    'inline-flex items-center px-1.5 py-0.5 rounded border border-slate-200/90 dark:border-white/[0.10] bg-slate-100/90 dark:bg-white/[0.05] text-[10px] font-sans font-medium text-slate-400 dark:text-slate-400 leading-none shrink-0';

  return createPortal(
    <div
      ref={menuRef}
      role="menu"
      aria-label={task.file_name || 'download.bin'}
      onContextMenu={(e) => e.preventDefault()}
      style={{
        position: 'fixed',
        left: coords ? coords.left : position.x,
        top: coords ? coords.top : position.y,
        visibility: coords ? 'visible' : 'hidden',
      }}
      className="octoheft-context-menu z-[60] w-[240px] rounded-xl border border-slate-200/90 dark:border-white/[0.10] bg-white/92 dark:bg-[#0c0d12]/88 backdrop-blur-xl p-1.5 text-slate-900 dark:text-slate-100 shadow-2xl shadow-slate-900/15 dark:shadow-black/65 select-none"
    >
      {/* File Title Header */}
      <div className="px-2.5 py-1.5 mb-1 border-b border-slate-200/80 dark:border-white/[0.08]">
        <div
          className="text-[11px] font-semibold tracking-[-0.01em] text-slate-600 dark:text-slate-300 truncate"
          title={task.file_name}
        >
          {task.file_name || 'download.bin'}
        </div>
      </div>

      {/* Open File (Completed only) */}
      {isCompleted && hasSavePath && (
        <button
          type="button"
          role="menuitem"
          onClick={() => runAndClose(() => onOpenFile(task.save_path))}
          className={itemClass}
        >
          <span className="flex items-center gap-2.5 min-w-0">
            <ExternalLink className="h-3.5 w-3.5 octoheft-accent-primary shrink-0" aria-hidden="true" />
            <span className="truncate">{t('contextMenu.openFile')}</span>
          </span>
        </button>
      )}

      {/* Show in Folder */}
      {hasSavePath && (
        <button
          type="button"
          role="menuitem"
          onClick={() => runAndClose(() => onOpenFolder(task.save_path))}
          className={itemClass}
        >
          <span className="flex items-center gap-2.5 min-w-0">
            <Folder className="h-3.5 w-3.5 text-amber-500 dark:text-amber-400 shrink-0" aria-hidden="true" />
            <span className="truncate">{t('contextMenu.showInFolder')}</span>
          </span>
        </button>
      )}

      {/* Pause / Resume */}
      {isDownloading ? (
        <button
          type="button"
          role="menuitem"
          onClick={() => runAndClose(() => onPause(task.id))}
          className={itemClass}
        >
          <span className="flex items-center gap-2.5 min-w-0">
            <Pause className="h-3.5 w-3.5 text-amber-500 dark:text-amber-400 shrink-0" aria-hidden="true" />
            <span className="truncate">{t('contextMenu.pause')}</span>
          </span>
          <kbd className={kbdClass}>Space</kbd>
        </button>
      ) : !isCompleted ? (
        <button
          type="button"
          role="menuitem"
          onClick={() => runAndClose(() => onResume(task.id))}
          className={itemClass}
        >
          <span className="flex items-center gap-2.5 min-w-0">
            <Play className="h-3.5 w-3.5 octoheft-accent-primary shrink-0" aria-hidden="true" />
            <span className="truncate">{t('contextMenu.resume')}</span>
          </span>
          <kbd className={kbdClass}>Space</kbd>
        </button>
      ) : null}

      {/* Copy URL */}
      {hasUrl && (
        <button
          type="button"
          role="menuitem"
          onClick={() => runAndClose(() => onCopyUrl(task.url))}
          className={itemClass}
        >
          <span className="flex items-center gap-2.5 min-w-0">
            <Copy className="h-3.5 w-3.5 text-slate-500 dark:text-slate-300 shrink-0" aria-hidden="true" />
            <span className="truncate">{t('contextMenu.copyUrl')}</span>
          </span>
          <kbd className={kbdClass}>Ctrl+C</kbd>
        </button>
      )}

      {/* Details / Stats */}
      <button
        type="button"
        role="menuitem"
        onClick={() => runAndClose(() => onInspect(task))}
        className={itemClass}
      >
        <span className="flex items-center gap-2.5 min-w-0">
          <BarChart2 className="h-3.5 w-3.5 octoheft-accent-primary shrink-0" aria-hidden="true" />
          <span className="truncate">{t('contextMenu.details')}</span>
        </span>
      </button>

      {/* Queue / Scheduler Submenu */}
      <div
        className="relative"
        onMouseEnter={() => setIsQueueMenuOpen(true)}
        onMouseLeave={() => setIsQueueMenuOpen(false)}
      >
        <button
          type="button"
          role="menuitem"
          aria-haspopup="menu"
          aria-expanded={isQueueMenuOpen}
          onClick={() => setIsQueueMenuOpen((prev) => !prev)}
          className={itemClass}
        >
          <span className="flex items-center gap-2.5 min-w-0">
            <Calendar className="h-3.5 w-3.5 text-violet-500 dark:text-violet-400 shrink-0" aria-hidden="true" />
            <span className="truncate">{t('contextMenu.queue')}</span>
          </span>
          <ChevronRight
            className="h-3.5 w-3.5 text-slate-400 shrink-0 rtl:rotate-180"
            aria-hidden="true"
          />
        </button>

        {isQueueMenuOpen && (
          <div
            role="menu"
            aria-label={t('contextMenu.queue')}
            className={`octoheft-context-menu absolute top-0 z-[70] w-[198px] rounded-xl border border-slate-200/90 dark:border-white/[0.10] bg-white/95 dark:bg-[#0c0d12]/95 backdrop-blur-xl p-1.5 text-slate-900 dark:text-slate-100 shadow-2xl shadow-slate-900/15 dark:shadow-black/65 ${
              submenuFlipLeft ? 'end-full me-1' : 'start-full ms-1'
            }`}
          >
            {queues.length === 0 ? (
              <div className="px-3 py-2 text-[11px] text-slate-400 italic select-none">
                {t('contextMenu.noQueues')}
              </div>
            ) : (
              <div className="max-h-52 overflow-y-auto space-y-0.5">
                {queues.map((q) => {
                  const isAssigned = Array.isArray(q.task_ids) && q.task_ids.includes(task.id);
                  return (
                    <button
                      key={q.id}
                      type="button"
                      role="menuitemcheckbox"
                      aria-checked={isAssigned}
                      onClick={() => handleToggleQueueAssignment(q)}
                      className="w-full flex items-center justify-between gap-2 px-2.5 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-900/[0.06] dark:hover:bg-white/[0.08] hover:text-slate-950 dark:hover:text-white rounded-lg transition-colors text-start"
                    >
                      <span className="truncate">{q.name}</span>
                      {isAssigned && (
                        <Check
                          className="h-3.5 w-3.5 text-emerald-500 dark:text-emerald-400 shrink-0"
                          aria-hidden="true"
                        />
                      )}
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Separator */}
      <div className="my-1.5 border-t border-slate-200/80 dark:border-white/[0.08]" role="separator" />

      {/* Delete */}
      <button
        type="button"
        role="menuitem"
        onClick={() => runAndClose(() => onDelete(task.id))}
        className="w-full flex items-center justify-between gap-2 px-3 py-2 text-xs font-medium text-rose-600 dark:text-rose-400 hover:bg-rose-500/10 dark:hover:bg-rose-500/15 hover:text-rose-700 dark:hover:text-rose-300 focus-visible:outline-none focus-visible:bg-rose-500/15 transition-colors duration-100 text-start rounded-lg"
      >
        <span className="flex items-center gap-2.5 min-w-0">
          <Trash2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span className="truncate">{t('contextMenu.delete')}</span>
        </span>
        <kbd className="inline-flex items-center px-1.5 py-0.5 rounded border border-rose-500/25 bg-rose-500/10 text-[10px] font-sans font-medium text-rose-500 dark:text-rose-300 leading-none shrink-0">
          Del
        </kbd>
      </button>
    </div>,
    document.body
  );
};
