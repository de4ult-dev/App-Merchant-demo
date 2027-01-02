import { RefObject, useCallback, useEffect, useRef, useState } from "react";
import type { FlatList } from "react-native";

import { useLatest } from "../../lib/useLatest";

const RETRY_MS = 50;
const TRIES = 14;
/** The flash waits for the screen's own slide to finish. */
const FLASH_DELAY_MS = 350;
const FLASH_MS = 1700;

/**
 * Takes the list to a row and flashes it. Rows differ in height and the far ones are not measured
 * yet, so a miss goes near the row, lets it draw, and lands on it.
 */
export function useJump(list: RefObject<FlatList | null>, indexOf: (id: string) => number) {
  const [flashId, setFlashId] = useState<string | null>(null);
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  const missed = useRef<{ index: number; averageItemLength: number } | null>(null);
  const find = useLatest(indexOf);
  const clear = () => { timers.current.forEach(clearTimeout); timers.current = []; };
  useEffect(() => clear, []);

  const flash = useCallback((id: string, delay: number) => {
    timers.current.push(setTimeout(() => setFlashId(id), delay), setTimeout(() => setFlashId(null), delay + FLASH_MS));
  }, []);

  const land = useCallback((id: string, animated: boolean, done: () => void) => {
    const attempt = (smooth: boolean, tries: number) => {
      const index = find.current(id);
      if (index < 0 || tries === 0) return done();
      missed.current = null;
      list.current?.scrollToIndex({ index, animated: smooth, viewPosition: 0.5 });
      const miss = missed.current as { index: number; averageItemLength: number } | null;
      if (!miss) return done();
      list.current?.scrollToOffset({ offset: miss.averageItemLength * miss.index, animated: false });
      timers.current.push(setTimeout(() => attempt(false, tries - 1), RETRY_MS));
    };
    attempt(animated, TRIES);
  }, [list, find]);

  /** Tapping a quote: slide to the message it answers. */
  const jump = useCallback((id: string) => {
    clear();
    setFlashId(null);
    if (find.current(id) < 0) return;
    land(id, true, () => flash(id, FLASH_DELAY_MS));
  }, [land, flash, find]);

  /** Opening the thread on a row: be there already, with no scroll to watch. */
  const place = useCallback((id: string, done: () => void) => {
    clear();
    land(id, false, () => {
      // Once more after the rows around it have drawn.
      timers.current.push(setTimeout(() => land(id, false, () => { done(); flash(id, FLASH_DELAY_MS); }), RETRY_MS));
    });
  }, [land, flash]);

  const onScrollToIndexFailed = useCallback((info: { index: number; averageItemLength: number }) => { missed.current = info; }, []);
  return { flashId, jump, place, onScrollToIndexFailed };
}
