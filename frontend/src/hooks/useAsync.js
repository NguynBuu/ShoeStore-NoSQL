import { useCallback, useEffect, useRef, useState } from 'react';

/** Run a request for the current dependency key and discard/cancel stale responses. */
export function useAsync(fn, deps) {
  const key = JSON.stringify(deps);
  const [nonce, setNonce] = useState(0);
  const [state, setState] = useState({ key: null, nonce: -1, data: undefined, error: null });
  const fnRef = useRef(fn);
  fnRef.current = fn;

  useEffect(() => {
    const controller = new AbortController();
    Promise.resolve().then(() => fnRef.current(controller.signal)).then(
      (data) => { if (!controller.signal.aborted) setState({ key, nonce, data, error: null }); },
      (error) => { if (!controller.signal.aborted) setState({ key, nonce, data: undefined, error }); },
    );
    return () => controller.abort();
  }, [key, nonce]);

  const reload = useCallback(() => setNonce((n) => n + 1), []);
  const loading = state.key !== key || state.nonce !== nonce;
  return { data: loading ? undefined : state.data, error: loading ? null : state.error, loading, reload };
}

export function useDebounce(value, ms = 300) {
  const [v, setV] = useState(value);
  useEffect(() => {
    const t = setTimeout(() => setV(value), ms);
    return () => clearTimeout(t);
  }, [value, ms]);
  return v;
}

export function useDocumentTitle(title) {
  useEffect(() => {
    document.title = title ? `${title} · ShoeStore` : 'ShoeStore — Khám phá phong cách qua từng bước chân';
  }, [title]);
}

export function useClickOutside(onOutside, active = true) {
  const ref = useRef(null);
  useEffect(() => {
    if (!active) return;
    const handler = (e) => {
      if (ref.current && !ref.current.contains(e.target)) onOutside();
    };
    const esc = (e) => e.key === 'Escape' && onOutside();
    document.addEventListener('mousedown', handler);
    document.addEventListener('keydown', esc);
    return () => {
      document.removeEventListener('mousedown', handler);
      document.removeEventListener('keydown', esc);
    };
  }, [onOutside, active]);
  return ref;
}
