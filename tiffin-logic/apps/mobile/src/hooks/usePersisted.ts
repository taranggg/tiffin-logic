import { useCallback, useEffect, useRef, useState } from 'react';
import { readJson, writeJson } from '../services';

/**
 * State that persists under `key`. `ready` is false until the stored value
 * has been read, so screens can avoid flashing the default.
 */
export function usePersisted<T>(key: string | null, fallback: T): [T, (next: T | ((prev: T) => T)) => void, boolean] {
  const [value, setValue] = useState<T>(fallback);
  const [ready, setReady] = useState(false);
  const keyRef = useRef(key);
  keyRef.current = key;
  const fallbackRef = useRef(fallback);

  useEffect(() => {
    let alive = true;
    setReady(false);
    if (!key) {
      setValue(fallbackRef.current);
      setReady(true);
      return;
    }
    void readJson<T>(key, fallbackRef.current).then((v) => {
      if (!alive) return;
      setValue(v);
      setReady(true);
    });
    return () => {
      alive = false;
    };
  }, [key]);

  const update = useCallback((next: T | ((prev: T) => T)) => {
    setValue((prev) => {
      const resolved = typeof next === 'function' ? (next as (p: T) => T)(prev) : next;
      if (keyRef.current) void writeJson(keyRef.current, resolved);
      return resolved;
    });
  }, []);

  return [value, update, ready];
}
