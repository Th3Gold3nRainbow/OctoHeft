import React, { useCallback, useEffect, useRef, useState } from 'react';
import ReactDOM from 'react-dom';

interface TooltipProps {
  content: React.ReactNode;
  children: React.ReactNode;
  placement?: 'bottom' | 'top';
  delayMs?: number;
  disabled?: boolean;
  className?: string;
}

export const Tooltip: React.FC<TooltipProps> = ({
  content,
  children,
  placement = 'bottom',
  delayMs = 100,
  disabled = false,
  className = 'inline-flex',
}) => {
  const triggerRef = useRef<HTMLSpanElement | null>(null);
  const timerRef = useRef<number | null>(null);
  const [visible, setVisible] = useState(false);
  const [coords, setCoords] = useState<{ top: number; left: number; actualPlacement: 'bottom' | 'top' }>({
    top: 0,
    left: 0,
    actualPlacement: placement,
  });

  const clearTimer = useCallback(() => {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  const computeCoords = useCallback(() => {
    const el = triggerRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const gap = 8;
    const vw = window.innerWidth;
    const vh = window.innerHeight;

    let actualPlacement: 'bottom' | 'top' = placement;
    if (placement === 'bottom' && rect.bottom + 42 > vh) {
      actualPlacement = 'top';
    } else if (placement === 'top' && rect.top - 42 < 0) {
      actualPlacement = 'bottom';
    }

    const centerX = rect.left + rect.width / 2;
    const clampedX = Math.max(76, Math.min(vw - 76, centerX));
    const top = actualPlacement === 'bottom' ? rect.bottom + gap : rect.top - gap;

    setCoords({ top, left: clampedX, actualPlacement });
  }, [placement]);

  const show = useCallback(() => {
    if (disabled || !content) return;
    clearTimer();
    timerRef.current = window.setTimeout(() => {
      computeCoords();
      setVisible(true);
    }, delayMs);
  }, [disabled, content, clearTimer, computeCoords, delayMs]);

  const hide = useCallback(() => {
    clearTimer();
    setVisible(false);
  }, [clearTimer]);

  useEffect(() => {
    return () => clearTimer();
  }, [clearTimer]);

  useEffect(() => {
    if (disabled && visible) {
      setVisible(false);
    }
  }, [disabled, visible]);

  return (
    <span
      ref={triggerRef}
      onMouseEnter={show}
      onMouseLeave={hide}
      onFocus={show}
      onBlur={hide}
      onMouseDown={hide}
      className={className}
    >
      {children}
      {visible &&
        content &&
        ReactDOM.createPortal(
          <div
            role="tooltip"
            style={{
              position: 'fixed',
              top: `${coords.top}px`,
              left: `${coords.left}px`,
              transform:
                coords.actualPlacement === 'bottom'
                  ? 'translate(-50%, 0)'
                  : 'translate(-50%, -100%)',
              zIndex: 60,
            }}
            className="octoheft-tooltip pointer-events-none select-none whitespace-nowrap rounded-lg px-2.5 py-1 text-[11px] font-medium leading-tight tracking-normal"
          >
            {content}
          </div>,
          document.body
        )}
    </span>
  );
};
