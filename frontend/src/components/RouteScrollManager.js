import { useLayoutEffect, useRef } from 'react';
import { useLocation, useNavigationType } from 'react-router-dom';

const moveTo = (x, y) => window.scrollTo({ left: x, top: y, behavior: 'instant' });

export default function RouteScrollManager() {
  const location = useLocation();
  const navigationType = useNavigationType();
  const current = useRef(location);
  const initialized = useRef(false);
  const positions = useRef(new Map());

  useLayoutEffect(() => {
    const previousRestoration = window.history.scrollRestoration;
    window.history.scrollRestoration = 'manual';
    const save = () => {
      const map = positions.current;
      map.set(current.current.key, { x: window.scrollX, y: window.scrollY });
      if (map.size > 100) map.delete(map.keys().next().value);
    };
    window.addEventListener('scroll', save, { passive: true });
    return () => {
      window.removeEventListener('scroll', save);
      window.history.scrollRestoration = previousRestoration;
    };
  }, []);

  useLayoutEffect(() => {
    const firstRender = !initialized.current;
    initialized.current = true;
    const previous = current.current;
    current.current = location;
    const changedPage = previous.pathname !== location.pathname;
    const changedAnchor = previous.hash !== location.hash;
    const restored = navigationType === 'POP' ? positions.current.get(location.key) : null;
    const sameUrlPush = navigationType === 'PUSH' && !changedPage &&
      previous.search === location.search && previous.hash === location.hash;
    let frame;
    let observer;
    let timeout;
    let cancelled = false;

    const stop = () => {
      cancelled = true;
      if (frame) window.cancelAnimationFrame(frame);
      observer?.disconnect();
      if (timeout) window.clearTimeout(timeout);
      for (const event of ['pointerdown', 'touchstart', 'wheel', 'keydown']) {
        window.removeEventListener(event, stop);
      }
    };
    const listenForInput = () => {
      for (const event of ['pointerdown', 'touchstart', 'wheel', 'keydown']) {
        window.addEventListener(event, stop, { passive: true });
      }
      timeout = window.setTimeout(stop, 2500);
    };

    if (restored) {
      const restore = () => {
        if (cancelled) return;
        moveTo(restored.x, restored.y);
        if (window.scrollY >= restored.y - 1) stop();
      };
      // Pages may load their content after the route has rendered.
      frame = window.requestAnimationFrame(() => {
        restore();
        if (!cancelled && typeof ResizeObserver !== 'undefined') {
          observer = new ResizeObserver(restore);
          observer.observe(document.body);
          listenForInput();
        }
      });
    } else if (location.hash && (firstRender || changedPage || changedAnchor || sameUrlPush)) {
      let id;
      try { id = decodeURIComponent(location.hash.slice(1)); } catch { id = location.hash.slice(1); }
      const findAnchor = () => {
        if (cancelled) return;
        const target = document.getElementById(id);
        if (target) {
          target.scrollIntoView({ block: 'start', behavior: 'instant' });
          stop();
          return true;
        }
        return false;
      };
      frame = window.requestAnimationFrame(() => {
        if (!findAnchor() && typeof MutationObserver !== 'undefined') {
          observer = new MutationObserver(findAnchor);
          observer.observe(document.body, { childList: true, subtree: true });
          listenForInput();
        }
      });
    } else if (changedPage || changedAnchor || sameUrlPush || firstRender) {
      // Reset immediately, then once after layout in case a viewport was unlocked.
      moveTo(0, 0);
      frame = window.requestAnimationFrame(() => { if (!cancelled) moveTo(0, 0); });
    }
    return stop;
  }, [location, navigationType]);

  return null;
}
