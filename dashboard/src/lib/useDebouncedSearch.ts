import { useEffect, useState } from "react";

const DELAY_MS = 300;

/**
 * A search box value plus its trimmed, debounced term. `onTerm` runs when the term settles,
 * e.g. to go back to the first page.
 */
export function useDebouncedSearch(onTerm?: () => void) {
  const [search, setSearch] = useState("");
  const [term, setTerm] = useState("");

  useEffect(() => {
    const next = search.trim();
    if (next === term) return;
    const id = setTimeout(() => {
      setTerm(next);
      onTerm?.();
    }, DELAY_MS);
    return () => clearTimeout(id);
    // onTerm is a callback from the caller's render; only the typed value should restart the timer.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [search, term]);

  return { search, setSearch, term };
}
