import React, { useLayoutEffect, useRef, useState } from 'react';
import { Headphones } from 'lucide-react';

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
  const bottom = navRect && navRect.height > 0 && navRect.bottom >= window.innerHeight - 2
    ? navRect.top : window.innerHeight;
  return {
    minX: EDGE, minY: EDGE,
    maxX: Math.max(EDGE, window.innerWidth - element.offsetWidth - EDGE),
    maxY: Math.max(EDGE, bottom - element.offsetHeight - EDGE)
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

export default function DraggableSupportButton({ onOpen }) {
  const button = useRef(null);
  const drag = useRef(null);
  const positionRef = useRef(null);
  const fraction = useRef(null);
  const moved = useRef(false);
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
    return () => {
      window.removeEventListener('resize', update);
      window.visualViewport?.removeEventListener('resize', update);
    };
  }, []);

  const onPointerDown = event => {
    if (!event.isPrimary || event.button !== 0) return;
    const rect = button.current.getBoundingClientRect();
    drag.current = { id: event.pointerId, startX: event.clientX, startY: event.clientY, x: rect.left, y: rect.top };
    moved.current = false;
    event.currentTarget.setPointerCapture?.(event.pointerId);
  };
  const onPointerMove = event => {
    const start = drag.current;
    if (!start || event.pointerId !== start.id) return;
    const dx = event.clientX - start.startX;
    const dy = event.clientY - start.startY;
    if (!moved.current && Math.hypot(dx, dy) < 6) return;
    moved.current = true;
    setDragging(true);
    place(clampPosition(start.x + dx, start.y + dy, getBounds(button.current)));
  };
  const finishDrag = event => {
    if (!drag.current || event.pointerId !== drag.current.id) return;
    drag.current = null;
    if (moved.current) save();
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

  return <button ref={button} type="button"
    className={`fixed z-[90] flex h-14 w-14 touch-none select-none items-center justify-center rounded-full bg-orange-600 text-white shadow-lg hover:bg-orange-700 ${dragging ? 'cursor-grabbing shadow-xl' : 'cursor-grab'} ${position ? '' : 'support-button-default'}`}
    style={position ? { left: position.x, top: position.y } : undefined}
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
    <Headphones className="h-7 w-7 pointer-events-none" />
  </button>;
}
