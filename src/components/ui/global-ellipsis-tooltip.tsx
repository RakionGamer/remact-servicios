'use client';

import * as React from 'react';
import { createPortal } from 'react-dom';

interface ActiveTooltip {
  text: string;
  targetRect: {
    left: number;
    top: number;
    bottom: number;
    width: number;
  };
}

const MAX_TOOLTIP_WIDTH = 340;
const VIEWPORT_PADDING = 12;

function isElementTruncated(el: HTMLElement): boolean {
  const style = window.getComputedStyle(el);
  const isSingleLineEllipsis =
    style.textOverflow === 'ellipsis' &&
    (style.overflowX === 'hidden' || style.overflow === 'hidden');
  const lineClampValue =
    style.getPropertyValue('-webkit-line-clamp') || style.webkitLineClamp || '';
  const isLineClamp =
    lineClampValue !== 'none' &&
    lineClampValue !== '' &&
    (style.overflowY === 'hidden' || style.overflow === 'hidden');

  if (!isSingleLineEllipsis && !isLineClamp) return false;

  const horizontalOverflow = el.scrollWidth > el.clientWidth + 1;
  const verticalOverflow = el.scrollHeight > el.clientHeight + 1;
  return horizontalOverflow || verticalOverflow;
}

function findTruncatedTarget(start: EventTarget | null): HTMLElement | null {
  if (!(start instanceof HTMLElement)) return null;

  if (
    start.closest('[data-slot="tooltip-trigger"]') ||
    start.closest('[data-sidebar="menu-button"]')
  ) {
    return null;
  }

  let current: HTMLElement | null = start;
  for (let depth = 0; depth < 4 && current && current !== document.body; depth++) {
    if (
      current.hasAttribute('data-no-ellipsis-tooltip') ||
      current.getAttribute('data-slot') === 'tooltip-trigger'
    ) {
      return null;
    }

    if (isElementTruncated(current)) {
      return current;
    }
    current = current.parentElement;
  }

  return null;
}

export function GlobalEllipsisTooltip() {
  const [tooltip, setTooltip] = React.useState<ActiveTooltip | null>(null);
  const [coords, setCoords] = React.useState<{
    left: number;
    top: number;
    placement: 'top' | 'bottom';
    arrowLeft: number;
  } | null>(null);

  const tooltipRef = React.useRef<HTMLDivElement | null>(null);
  const activeElRef = React.useRef<HTMLElement | null>(null);
  const suppressedTitlesRef = React.useRef<Array<{ el: HTMLElement; title: string }>>([]);

  const restoreTitles = React.useCallback(() => {
    for (const item of suppressedTitlesRef.current) {
      if (item.el.isConnected && !item.el.hasAttribute('title')) {
        item.el.setAttribute('title', item.title);
      }
    }
    suppressedTitlesRef.current = [];
  }, []);

  const clearTooltip = React.useCallback(() => {
    activeElRef.current = null;
    restoreTitles();
    setTooltip(null);
    setCoords(null);
  }, [restoreTitles]);

  React.useLayoutEffect(() => {
    if (!tooltip || !tooltipRef.current) return;

    const tipRect = tooltipRef.current.getBoundingClientRect();
    const { targetRect } = tooltip;
    const targetCenterX = targetRect.left + targetRect.width / 2;

    const rawLeft = targetCenterX - tipRect.width / 2;
    const clampedLeft = Math.min(
      Math.max(rawLeft, VIEWPORT_PADDING),
      window.innerWidth - VIEWPORT_PADDING - tipRect.width
    );

    const spaceAbove = targetRect.top;
    const placement: 'top' | 'bottom' =
      spaceAbove >= tipRect.height + 16 ? 'top' : 'bottom';
    const top =
      placement === 'top'
        ? targetRect.top - tipRect.height - 8
        : targetRect.bottom + 8;

    const arrowLeft = Math.min(
      Math.max(targetCenterX - clampedLeft, 12),
      tipRect.width - 12
    );

    setCoords({ left: clampedLeft, top, placement, arrowLeft });
  }, [tooltip]);

  React.useEffect(() => {
    const suppressNativeTitles = (el: HTMLElement) => {
      restoreTitles();
      let cur: HTMLElement | null = el;
      for (let i = 0; i < 3 && cur && cur !== document.body; i++) {
        const t = cur.getAttribute('title');
        if (t !== null) {
          suppressedTitlesRef.current.push({ el: cur, title: t });
          cur.removeAttribute('title');
        }
        cur = cur.parentElement;
      }
    };

    const getFullText = (el: HTMLElement): string => {
      const explicit = el.getAttribute('data-full-text');
      if (explicit && explicit.trim()) return explicit.trim();
      const titleAttr = el.getAttribute('title');
      if (titleAttr && titleAttr.trim()) return titleAttr.trim();
      return (el.innerText || el.textContent || '').replace(/\s+/g, ' ').trim();
    };

    const showForElement = (el: HTMLElement) => {
      const text = getFullText(el);
      if (!text) return;

      suppressNativeTitles(el);
      activeElRef.current = el;

      const rect = el.getBoundingClientRect();
      setTooltip({
        text,
        targetRect: {
          left: rect.left,
          top: rect.top,
          bottom: rect.bottom,
          width: rect.width,
        },
      });
    };

    const handleMouseOver = (e: MouseEvent) => {
      const target = findTruncatedTarget(e.target);
      if (!target) {
        if (
          activeElRef.current &&
          !(e.target instanceof Node && activeElRef.current.contains(e.target))
        ) {
          clearTooltip();
        }
        return;
      }

      if (activeElRef.current === target) return;
      showForElement(target);
    };

    const handleMouseOut = (e: MouseEvent) => {
      const current = activeElRef.current;
      if (!current) return;
      const related = e.relatedTarget as Node | null;
      if (related && current.contains(related)) return;
      clearTooltip();
    };

    const handleDismiss = () => {
      if (activeElRef.current) {
        clearTooltip();
      }
    };

    document.addEventListener('mouseover', handleMouseOver, true);
    document.addEventListener('mouseout', handleMouseOut, true);
    document.addEventListener('scroll', handleDismiss, true);
    document.addEventListener('mousedown', handleDismiss, true);
    document.addEventListener('keydown', handleDismiss, true);
    window.addEventListener('resize', handleDismiss);

    return () => {
      document.removeEventListener('mouseover', handleMouseOver, true);
      document.removeEventListener('mouseout', handleMouseOut, true);
      document.removeEventListener('scroll', handleDismiss, true);
      document.removeEventListener('mousedown', handleDismiss, true);
      document.removeEventListener('keydown', handleDismiss, true);
      window.removeEventListener('resize', handleDismiss);
      restoreTitles();
    };
  }, [clearTooltip, restoreTitles]);

  if (!tooltip) return null;

  return createPortal(
    <div
      ref={tooltipRef}
      role="tooltip"
      style={{
        position: 'fixed',
        left: coords ? coords.left : -9999,
        top: coords ? coords.top : -9999,
        maxWidth: MAX_TOOLTIP_WIDTH,
        visibility: coords ? 'visible' : 'hidden',
      }}
      className="pointer-events-none z-[120] w-fit rounded-md bg-foreground px-3 py-1.5 text-xs text-background shadow-md whitespace-pre-wrap break-words leading-relaxed"
    >
      <p>{tooltip.text}</p>
      {coords && (
        <span
          aria-hidden="true"
          style={{ left: coords.arrowLeft }}
          className={`pointer-events-none absolute -translate-x-1/2 size-2.5 rotate-45 rounded-[2px] bg-foreground ${
            coords.placement === 'top' ? '-bottom-1' : '-top-1'
          }`}
        />
      )}
    </div>,
    document.body
  );
}
