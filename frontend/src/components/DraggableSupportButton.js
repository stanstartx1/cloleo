import React, { useLayoutEffect, useRef, useState } from 'react';
import SupportAvatar from './SupportAvatar';
import { createPortal } from 'react-dom';

const STORAGE_KEY = 'cloleo_support_position';
const EDGE = 8;

export function clampPosition(x, y, bounds) {
  return {
    x: Math.min(bounds.maxX, Math.max(bounds.minX, x)),
    y: Math.min(bounds.maxY, Math.max(bounds.minY, y))
  };
}

function getBounds(element) {
  const nav = document.querySelector('.mobile-bottom-nav');
  const navRect = nav?.getBoundingClientRect();
  const viewport = window.visualViewport;
  const left = viewport?.offsetLeft || 0;
  const top = viewport?.offsetTop || 0;
  const right = left + (viewport?.width || window.innerWidth);
  const visibleBottom = top + (viewport?.height || window.innerHeight);
  const bottom = navRect && navRect.height > 0 && navRect.top < visibleBottom &&
    navRect.bottom >= visibleBottom - 2 ? navRect.top : visibleBottom;
  const minX = left + EDGE;
  const minY = top + EDGE;
  return {
    minX, minY,
    maxX: Math.max(minX, right - element.offsetWidth - EDGE),
    maxY: Math.max(minY, bottom - element.offsetHeight - EDGE)
  };
}

function fromFraction(point, bounds) {
  return clampPosition(
    bounds.minX + point.x * (bounds.maxX - bounds.minX),
    bounds.minY + point.y * (bounds.maxY - bounds.minY),
    bounds
  );
}

function toFraction(point, bounds) {
  return {
    x: (point.x - bounds.minX) / (bounds.maxX - bounds.minX || 1),
    y: (point.y - bounds.minY) / (bounds.maxY - bounds.minY || 1)
  };
}

export default function DraggableSupportButton({ onOpen, routeKey }) {
  const button = useRef(null);
  const drag = useRef(null);
  const positionRef = useRef(null);
  const fraction = useRef(null);
  const moved = useRef(false);
  const frame = useRef(null);
  const [position, setPosition] = useState(null);
  const [dragging, setDragging] = useState(false);

  const place = point => {
    positionRef.current = point;
    setPosition(point);
  };

  const save = () => {
    if (!button.current || !positionRef.current) return;
    fraction.current = toFraction(positionRef.current, getBounds(button.current));
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(fraction.current)); } catch {}
  };

  useLayoutEffect(() => {
    const element = button.current;
    setDragging(false);
    try {
      const stored = JSON.parse(localStorage.getItem(STORAGE_KEY));
      if (stored && Number.isFinite(stored.x) && Number.isFinite(stored.y)) {
        fraction.current = { x: Math.min(1, Math.max(0, stored.x)), y: Math.min(1, Math.max(0, stored.y)) };
      }
    } catch {}
    const update = () => {
      if (!element || drag.current) return;
      const bounds = getBounds(element);
      const rect = element.getBoundingClientRect();
      const point = fraction.current ? fromFraction(fraction.current, bounds) : clampPosition(rect.left, rect.top, bounds);
      if (!fraction.current) fraction.current = toFraction(point, bounds);
      place(point);
    };
    update();
    window.addEventListener('resize', update);
    window.visualViewport?.addEventListener('resize', update);
    window.visualViewport?.addEventListener('scroll', update);
    return () => {
      window.removeEventListener('resize', update);
      window.visualViewport?.removeEventListener('resize', update);
      window.visualViewport?.removeEventListener('scroll', update);
      if (frame.current !== null) window.cancelAnimationFrame(frame.current);
      frame.current = null;
      drag.current = null;
      if (element) element.style.transform = '';
    };
  }, [routeKey]);

  const onPointerDown = event => {
    if (!event.isPrimary || event.button !== 0) return;
    const rect = button.current.getBoundingClientRect();
    drag.current = {
      id: event.pointerId, startX: event.clientX, startY: event.clientY,
      x: rect.left, y: rect.top, bounds: getBounds(button.current), latest: null
    };
    moved.current = false;
    event.currentTarget.setPointerCapture?.(event.pointerId);
  };
  const onPointerMove = event => {
    const start = drag.current;
    if (!start || event.pointerId !== start.id) return;
    const samples = event.nativeEvent.getCoalescedEvents?.();
    const sample = samples?.length ? samples[samples.length - 1] : event;
    const dx = sample.clientX - start.startX;
    const dy = sample.clientY - start.startY;
    if (!moved.current && Math.hypot(dx, dy) < 6) return;
    if (!moved.current) {
      moved.current = true;
      setDragging(true);
    }
    start.latest = clampPosition(start.x + dx, start.y + dy, start.bounds);
    if (frame.current !== null) return;
    frame.current = window.requestAnimationFrame(() => {
      frame.current = null;
      if (!drag.current?.latest || !button.current) return;
      const point = drag.current.latest;
      button.current.style.transform = `translate3d(${point.x - start.x}px, ${point.y - start.y}px, 0)`;
    });
  };
  const finishDrag = event => {
    const start = drag.current;
    if (!start || event.pointerId !== start.id) return;
    if (frame.current !== null) {
      window.cancelAnimationFrame(frame.current);
      frame.current = null;
    }
    if (moved.current && start.latest && button.current) {
      const point = clampPosition(start.latest.x, start.latest.y, getBounds(button.current));
      // Commit the final coordinates before clearing the temporary transform.
      button.current.style.left = `${point.x}px`;
      button.current.style.top = `${point.y}px`;
      button.current.style.transform = '';
      place(point);
      save();
    }
    drag.current = null;
    setDragging(false);
  };
  const onKeyDown = event => {
    const direction = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[event.key];
    if (!direction || !positionRef.current) return;
    event.preventDefault();
    const step = event.shiftKey ? 40 : 12;
    const next = clampPosition(positionRef.current.x + direction[0] * step,
      positionRef.current.y + direction[1] * step, getBounds(button.current));
    place(next);
    fraction.current = toFraction(next, getBounds(button.current));
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(fraction.current)); } catch {}
  };

  return createPortal(<button ref={button} type="button"
    className={`fixed z-[110] flex h-14 w-14 touch-none select-none items-center justify-center rounded-full bg-card p-0.5 shadow-lg ring-1 ring-border hover:ring-primary ${dragging ? 'cursor-grabbing shadow-xl' : 'cursor-grab'} ${position ? '' : 'support-button-default'}`}
    style={position ? { left: position.x, top: position.y, willChange: dragging ? 'transform' : undefined } : undefined}
    onPointerDown={onPointerDown} onPointerMove={onPointerMove}
    onPointerUp={finishDrag} onPointerCancel={finishDrag} onLostPointerCapture={finishDrag}
    onKeyDown={onKeyDown} onContextMenu={event => event.preventDefault()}
    onClick={event => {
      if (moved.current && event.detail !== 0) { event.preventDefault(); moved.current = false; return; }
      moved.current = false;
      onOpen();
    }}
    aria-label="Contacter le support Cloléo" aria-keyshortcuts="ArrowUp ArrowDown ArrowLeft ArrowRight"
    title="Support Cloléo · Glissez ou utilisez les flèches pour déplacer">
    <SupportAvatar className="h-full w-full pointer-events-none" />
  </button>, document.body);
}
