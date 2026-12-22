import type React from 'react';

/**
 * Lightweight mouse tracker for the OLED Spotlight hover effect.
 * Updates only CSS custom properties (--mouse-x / --mouse-y) directly on the
 * hovered element without triggering React re-renders.
 */
export function handleSpotlightMove(e: React.MouseEvent<HTMLElement>): void {
  const el = e.currentTarget;
  const rect = el.getBoundingClientRect();
  el.style.setProperty('--mouse-x', `${Math.round(e.clientX - rect.left)}px`);
  el.style.setProperty('--mouse-y', `${Math.round(e.clientY - rect.top)}px`);
}

/**
 * Delegated spotlight handler for containers holding multiple `.octoheft-spotlight-card`
 * surfaces (such as SettingsModal) so a single listener drives all cards smoothly.
 */
export function handleDelegatedSpotlightMove(e: React.MouseEvent<HTMLElement>): void {
  const target = e.target as HTMLElement | null;
  const card = target?.closest<HTMLElement>('.octoheft-spotlight-card');
  if (!card) return;
  const rect = card.getBoundingClientRect();
  card.style.setProperty('--mouse-x', `${Math.round(e.clientX - rect.left)}px`);
  card.style.setProperty('--mouse-y', `${Math.round(e.clientY - rect.top)}px`);
}
