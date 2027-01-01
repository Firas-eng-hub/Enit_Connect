import { useEffect, useState, useSyncExternalStore, type RefObject } from 'react';

const REDUCED_QUERY = '(prefers-reduced-motion: reduce)';

function subscribeReduced(onChange: () => void) {
  const query = window.matchMedia?.(REDUCED_QUERY);
  query?.addEventListener('change', onChange);
  return () => query?.removeEventListener('change', onChange);
}

/** True when the visitor asked the OS for reduced motion. */
export function useReducedMotion(): boolean {
  return useSyncExternalStore(
    subscribeReduced,
    () => !!window.matchMedia?.(REDUCED_QUERY).matches,
    () => false
  );
}

/** Whether an element is on screen. With `once`, it stays true after the first time. */
export function useInView(ref: RefObject<Element | null>, { once = false, threshold = 0 } = {}): boolean {
  // Without IntersectionObserver (jsdom, very old browsers) treat everything as visible.
  const [inView, setInView] = useState(() => typeof IntersectionObserver === 'undefined');

  useEffect(() => {
    const element = ref.current;
    if (!element || typeof IntersectionObserver === 'undefined') return;
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting || !once) setInView(entry.isIntersecting);
        if (entry.isIntersecting && once) observer.disconnect();
      },
      { threshold }
    );
    observer.observe(element);
    return () => observer.disconnect();
  }, [ref, once, threshold]);

  return inView;
}
