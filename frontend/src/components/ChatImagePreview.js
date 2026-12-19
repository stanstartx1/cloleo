import React, { useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Eye, Minus, Plus, RotateCcw, X } from 'lucide-react';
import { toAbsoluteMediaUrl } from '../utils/media';

const initialView = { scale: 1, x: 0, y: 0 };
const clamp = (n, min, max) => Math.min(max, Math.max(min, n));
const imageUrl = src => /^(blob:|data:)/i.test(src || '') ? src : toAbsoluteMediaUrl(src);
const midpoint = (a, b) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

export default function ChatImagePreview({ src, alt = 'Image partagée', avatar = false, onImageError }) {
  const [open, setOpen] = useState(false);
  const [view, setView] = useState(initialView);
  const viewRef = useRef(initialView);
  const stage = useRef(null);
  const dialog = useRef(null);
  const trigger = useRef(null);
  const titleId = useId();
  const image = useRef(null);
  const pointers = useRef(new Map());
  const lastTap = useRef(null);
  const lastTouch = useRef(0);
  const gesture = useRef(null);
  const url = imageUrl(src);

  const update = useCallback(next => {
    const scale = clamp(next.scale, 1, 4);
    const area = stage.current;
    const img = image.current;
    const fit = area && img?.naturalWidth && img?.naturalHeight
      ? Math.min(area.clientWidth / img.naturalWidth, area.clientHeight / img.naturalHeight) : 0;
    const width = fit ? img.naturalWidth * fit : 0;
    const height = fit ? img.naturalHeight * fit : 0;
    const maxX = area ? Math.max(0, (width * scale - area.clientWidth) / 2) : 0;
    const maxY = area ? Math.max(0, (height * scale - area.clientHeight) / 2) : 0;
    const result = { scale, x: clamp(next.x, -maxX, maxX), y: clamp(next.y, -maxY, maxY) };
    viewRef.current = result;
    setView(result);
  }, []);

  const zoomAt = useCallback((scale, clientPoint) => {
    const current = viewRef.current;
    const rect = stage.current?.getBoundingClientRect();
    const target = clamp(scale, 1, 4);
    const anchor = rect && clientPoint
      ? { x: clientPoint.x - rect.left - rect.width / 2, y: clientPoint.y - rect.top - rect.height / 2 }
      : { x: 0, y: 0 };
    const ratio = target / current.scale;
    update({ scale: target, x: anchor.x - (anchor.x - current.x) * ratio,
      y: anchor.y - (anchor.y - current.y) * ratio });
  }, [update]);

  useEffect(() => {
    if (!open) return;
    const area = stage.current;
    if (!area) return;
    const wheel = event => {
      event.preventDefault();
      zoomAt(viewRef.current.scale * (event.deltaY < 0 ? 1.2 : 1 / 1.2), { x: event.clientX, y: event.clientY });
    };
    const resize = () => update(viewRef.current);
    area.addEventListener('wheel', wheel, { passive: false });
    window.addEventListener('resize', resize);
    return () => {
      area.removeEventListener('wheel', wheel);
      window.removeEventListener('resize', resize);
    };
  }, [open, update, zoomAt]);

  useLayoutEffect(() => {
    if (!open || !dialog.current) return;
    if (dialog.current.open) return;
    if (typeof dialog.current.showModal === 'function') dialog.current.showModal();
    else dialog.current.setAttribute('open', '');
  }, [open]);

  const close = () => {
    if (typeof dialog.current?.close === 'function' && dialog.current.open) dialog.current.close();
    setOpen(false);
    pointers.current.clear();
    gesture.current = null;
    lastTap.current = null;
    lastTouch.current = 0;
    viewRef.current = initialView;
    setView(initialView);
    trigger.current?.focus();
  };
  const down = event => {
    if (event.pointerType === 'mouse' && event.button !== 0) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    const point = { x: event.clientX, y: event.clientY };
    pointers.current.set(event.pointerId, point);
    if (pointers.current.size === 1) gesture.current = { start: point, moved: false };
    if (pointers.current.size > 1 && gesture.current) gesture.current.moved = true;
  };
  const move = event => {
    const old = pointers.current.get(event.pointerId);
    if (!old) return;
    const point = { x: event.clientX, y: event.clientY };
    const before = [...pointers.current.values()];
    pointers.current.set(event.pointerId, point);
    if (gesture.current && distance(gesture.current.start, point) > 6) gesture.current.moved = true;
    const after = [...pointers.current.values()];
    if (before.length >= 2 && after.length >= 2) {
      const oldDistance = distance(before[0], before[1]);
      if (!oldDistance) return;
      const oldCenter = midpoint(before[0], before[1]);
      const newCenter = midpoint(after[0], after[1]);
      zoomAt(viewRef.current.scale * distance(after[0], after[1]) / oldDistance, oldCenter);
      update({ ...viewRef.current, x: viewRef.current.x + newCenter.x - oldCenter.x,
        y: viewRef.current.y + newCenter.y - oldCenter.y });
    } else if (viewRef.current.scale > 1) {
      update({ ...viewRef.current, x: viewRef.current.x + point.x - old.x, y: viewRef.current.y + point.y - old.y });
    }
  };
  const up = event => {
    if (!pointers.current.has(event.pointerId)) return;
    pointers.current.delete(event.pointerId);
    if (event.type === 'pointerup' && event.pointerType === 'touch' && !gesture.current?.moved && pointers.current.size === 0) {
      lastTouch.current = Date.now();
      const point = { x: event.clientX, y: event.clientY };
      const previous = lastTap.current;
      if (previous && Date.now() - previous.time < 300 && distance(previous.point, point) < 30) {
        zoomAt(viewRef.current.scale > 1 ? 1 : 2, point);
        lastTap.current = null;
      } else lastTap.current = { time: Date.now(), point };
    }
    if (pointers.current.size === 0) gesture.current = null;
  };

  if (!url) return null;
  return <>
      <button ref={trigger} type="button" onClick={() => setOpen(true)} aria-label={`Afficher en plein écran : ${alt}`}
        className={avatar
          ? "relative block h-full w-full overflow-hidden rounded-full focus-visible:outline focus-visible:outline-2 focus-visible:outline-orange-500"
          : "relative mx-auto block max-w-full focus-visible:outline focus-visible:outline-2 focus-visible:outline-orange-500"}>
        <img src={url} alt={alt} loading="lazy" decoding="async"
          onError={onImageError}
          className={avatar ? "block h-full w-full object-cover" : "mx-auto block max-h-48 max-w-[min(70vw,260px)] object-contain sm:max-h-56 sm:max-w-[300px]"} />
        {!avatar && <span aria-hidden="true" className="pointer-events-none absolute inset-0 flex items-center justify-center">
          <span className="flex h-11 w-11 items-center justify-center rounded-full bg-black/60 text-white shadow-md">
            <Eye className="h-5 w-5" />
          </span>
        </span>}
      </button>
    {open && createPortal(
      <dialog ref={dialog} role="dialog" aria-modal="true" aria-labelledby={titleId}
        onCancel={event => { event.preventDefault(); close(); }} onClose={close}
        style={{ width: '100%', maxWidth: 'none', maxHeight: 'none', margin: 0, border: 0, padding: 0 }}
        className="chat-image-dialog fixed inset-0 z-[151] flex flex-col bg-black text-white outline-none"
        onKeyDown={event => {
          if (event.key === '+' || event.key === '=') zoomAt(viewRef.current.scale + 0.5);
          if (event.key === '-') zoomAt(viewRef.current.scale - 0.5);
          if (event.key === '0') update(initialView);
        }}>
        <h2 id={titleId} className="sr-only">Aperçu de l’image</h2>
        <div className="flex shrink-0 items-center justify-between gap-2 px-3 pb-2 pt-[max(0.75rem,env(safe-area-inset-top))]">
          <span className="text-sm font-medium">{avatar ? 'Photo de profil' : 'Image partagée'}</span>
          <button type="button" autoFocus onClick={close} aria-label="Fermer l’aperçu" className="rounded-full bg-white/20 p-3"><X className="h-5 w-5" /></button>
        </div>
        <div ref={stage} data-chat-image-stage className={`relative flex min-h-0 flex-1 touch-none select-none items-center justify-center overflow-hidden ${view.scale > 1 ? 'cursor-grab' : 'cursor-zoom-in'}` }
          onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} onLostPointerCapture={up}
          onDoubleClick={event => { if (Date.now() - lastTouch.current < 500 || event.nativeEvent.sourceCapabilities?.firesTouchEvents) return;
            zoomAt(viewRef.current.scale > 1 ? 1 : 2, { x: event.clientX, y: event.clientY }); }}>
          <img ref={image} src={url} alt={alt} draggable={false} onLoad={() => update(viewRef.current)}
            className="pointer-events-none h-full w-full object-contain"
            style={{ transform: `translate3d(${view.x}px, ${view.y}px, 0) scale(${view.scale})` }} />
        </div>
        <div className="flex shrink-0 items-center justify-center gap-3 px-3 pt-2 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
          <button type="button" aria-label="Réduire" disabled={view.scale <= 1} onClick={() => zoomAt(view.scale - 0.5)} className="rounded-full bg-white/20 p-3 disabled:opacity-40"><Minus className="h-5 w-5" /></button>
          <span className="min-w-12 text-center text-sm">{Math.round(view.scale * 100)} %</span>
          <button type="button" aria-label="Agrandir" disabled={view.scale >= 4} onClick={() => zoomAt(view.scale + 0.5)} className="rounded-full bg-white/20 p-3 disabled:opacity-40"><Plus className="h-5 w-5" /></button>
          <button type="button" aria-label="Réinitialiser le zoom" onClick={() => update(initialView)} className="rounded-full bg-white/20 p-3"><RotateCcw className="h-5 w-5" /></button>
        </div>
      </dialog>, document.body
    )}
  </>;
}
