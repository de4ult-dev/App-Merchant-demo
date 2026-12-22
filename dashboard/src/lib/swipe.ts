/**
 * Which page a horizontal swipe lands on, in the order the side menu shows them.
 *
 * The gesture follows what the reader sees, not the direction the code thinks in: in Arabic the
 * menu runs right to left, so a swipe to the left moves to the page that sits to the left of this
 * one - which is the *next* item in the Arabic menu order, the previous one in English. That is
 * what `flip` does here.
 */
export function pageAfterSwipe(
  order: string[],
  current: string,
  deltaX: number,
  lang: "ar" | "en",
): string | null {
  if (Math.abs(deltaX) < 60 || !order.length) return null;
  // A detail page belongs to its section: /merchants/:id sits where /merchants does.
  const here = order.findIndex((path) => current === path || (path !== "/" && current.startsWith(`${path}/`)));
  if (here === -1) return null;
  // In Arabic, a leftward swipe (negative delta) is "the next page" on screen's right-to-left run.
  const forward = lang === "ar" ? deltaX < 0 : deltaX > 0;
  const next = forward ? here + 1 : here - 1;
  return order[next] ?? null;
}
