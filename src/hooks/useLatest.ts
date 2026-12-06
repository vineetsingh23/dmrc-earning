import { useLayoutEffect, useRef } from 'react';

// a ref that always holds the newest value, for code that runs later (timers, page-leave events)
export function useLatest<Value>(value: Value) {
  const reference = useRef(value);
  useLayoutEffect(() => { reference.current = value; }, [value]);
  return reference;
}
