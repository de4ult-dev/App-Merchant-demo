import { useLayoutEffect, useRef } from "react";

/** The newest value, for handlers that must not change when it does. Read it in handlers and effects only. */
export function useLatest<T>(value: T) {
  const ref = useRef(value);
  useLayoutEffect(() => {
    ref.current = value;
  });
  return ref;
}
