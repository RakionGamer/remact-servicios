'use client';

import * as React from 'react';
import { createPortal } from 'react-dom';

interface ActiveTooltip {
  id: number;
  text: string;
  targetRect: {
    left: number;
    top: number;
    bottom: number;
    width: number;
  };
}

interface TooltipCoords {
  id: number;
  left: number;
  top: number;
  placement: 'top' | 'bottom';
  arrowLeft: number;
}

const MAX_TOOLTIP_WIDTH = 340;
const VIEWPORT_PADDING = 12;
const EXIT_DURATION_MS = 100;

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
  const [coords, setCoords] = React.useState<TooltipCoords | null>(null);
  const [isClosing, setIsClosing] = React.useState(false);

  const tooltipRef = React.useRef<HTMLDivElement | null>(null);
  const activeElRef = React.useRef<HTMLElement | null>(null);
  const suppressedTitlesRef = React.useRef<Array<{ el: HTMLElement; title: string }>>([]);
  const closeTimerRef = React.useRef<number | null>(null);
  const nextIdRef = React.useRef(1);

  const cancelCloseTimer = React.useCallback(() => {
    if (closeTimerRef.current !== null) {
      window.clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }
  }, []);

  const restoreTitles = React.useCallback(() => {
    for (const item of suppressedTitlesRef.current) {
      if (item.el.isConnected && !item.el.hasAttribute('title')) {
        item.el.setAttribute('title', item.title);
      }
    }
    suppressedTitlesRef.current = [];
  }, []);

  const clearTooltip = React.useCallback(
    (immediate = false) => {
      cancelCloseTimer();
      activeElRef.current = null;
      restoreTitles();

      if (immediate) {
        setIsClosing(false);
        setTooltip(null);
        setCoords(null);
        return;
      }

      setIsClosing(true);
      closeTimerRef.current = window.setTimeout(() => {
        closeTimerRef.current = null;
        setIsClosing(false);
        setTooltip(null);
        setCoords(null);
      }, EXIT_DURATION_MS);
    },
    [cancelCloseTimer, restoreTitles]
  );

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

    setCoords({ id: tooltip.id, left: clampedLeft, top, placement, arrowLeft });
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

      cancelCloseTimer();
      setIsClosing(false);
      suppressNativeTitles(el);
      activeElRef.current = el;

      const rect = el.getBoundingClientRect();
      const id = nextIdRef.current++;
      setTooltip({
        id,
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
          clearTooltip(false);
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
      clearTooltip(false);
    };

    const handleDismiss = () => {
      if (activeElRef.current) {
        clearTooltip(true);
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
      cancelCloseTimer();
      restoreTitles();
    };
  }, [cancelCloseTimer, clearTooltip, restoreTitles]);

  if (!tooltip) return null;

  const isPositioned = coords !== null && coords.id === tooltip.id;

  return createPortal(
    <div
      ref={tooltipRef}
      role="tooltip"
      style={{
        position: 'fixed',
        left: isPositioned ? coords.left : -9999,
        top: isPositioned ? coords.top : -9999,
        maxWidth: MAX_TOOLTIP_WIDTH,
        visibility: isPositioned ? 'visible' : 'hidden',
      }}
      className="pointer-events-none z-[120] w-fit"
    >
      <div
        key={isPositioned ? `${tooltip.id}-visible` : `${tooltip.id}-measure`}
        data-side={isPositioned ? coords.placement : 'top'}
        data-state={isClosing ? 'closed' : 'delayed-open'}
        style={
          isPositioned
            ? {
                transformOrigin: `${coords.arrowLeft}px ${
                  coords.placement === 'top' ? '100%' : '0%'
                }`,
              }
            : undefined
        }
        className={`relative w-fit rounded-md bg-foreground px-3 py-1.5 text-xs text-background shadow-md whitespace-pre-wrap break-words leading-relaxed ${
          isPositioned
            ? isClosing
              ? 'animate-out fade-out-0 zoom-out-95 fill-mode-forwards duration-100'
              : 'animate-in fade-in-0 zoom-in-95 data-[side=top]:slide-in-from-bottom-2 data-[side=bottom]:slide-in-from-top-2 duration-150'
            : ''
        }`}
      >
        <p>{tooltip.text}</p>
        {isPositioned && (
          <span
            aria-hidden="true"
            style={{ left: coords.arrowLeft }}
            className={`pointer-events-none absolute -translate-x-1/2 size-2.5 rotate-45 rounded-[2px] bg-foreground ${
              coords.placement === 'top' ? '-bottom-1' : '-top-1'
            }`}
          />
        )}
      </div>
    </div>,
    document.body
  );
}
