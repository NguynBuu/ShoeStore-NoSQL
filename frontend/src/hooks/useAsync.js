import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { getVersion, subscribe } from '@/services/db';

export function useDbVersion() {
  return useSyncExternalStore(subscribe, getVersion, getVersion);
}

/**
 * Runs an async service call and re-runs it when `deps` change (showing loading) or when the
 * shared mock store changes (silent refresh, keeps current data on screen).
 */
export function useAsync(fn, deps) {
  const version = useDbVersion();
  const [state, setState] = useState({
    data: undefined,
    loading: true,
    error: null,
  });
  const [nonce, setNonce] = useState(0);
  const key = JSON.stringify(deps);
  const lastKey = useRef(null);
  const fnRef = useRef(fn);
  fnRef.current = fn;

  useEffect(() => {
    let alive = true;
    const changed = lastKey.current !== key;
    lastKey.current = key;
    if (changed) setState((s) => ({ ...s, loading: true, error: null }));
    fnRef.current().then(
      (data) => alive && setState({ data, loading: false, error: null }),
      (error) => alive && setState((s) => ({ data: changed ? undefined : s.data, loading: false, error })),
    );
    return () => {
      alive = false;
    };
  }, [key, version, nonce]);

  const reload = useCallback(() => {
    lastKey.current = null;
    setNonce((n) => n + 1);
  }, []);

  return { ...state, reload };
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
