import { Href, router } from "expo-router";

/**
 * One press, one screen.
 *
 * A phone delivers a second press to the same control long before a screen has had time to draw,
 * so the same route was pushed twice or three times and the merchant had to go back through the
 * copies. Every navigation goes through here: a repeat of the same destination inside the window
 * below is the same press and is dropped. A different destination is never held back, and the same
 * destination is allowed again once the window has passed.
 */
const WINDOW_MS = 700;

let lastKey = "";
let lastAt = 0;

function keyOf(method: string, href: Href | null): string {
  return `${method}:${href === null ? "" : typeof href === "string" ? href : JSON.stringify(href)}`;
}

/** True when this press is the first one for that destination inside the window. */
function claim(method: string, href: Href | null): boolean {
  const key = keyOf(method, href);
  const now = Date.now();
  if (key === lastKey && now - lastAt < WINDOW_MS) return false;
  lastKey = key;
  lastAt = now;
  return true;
}

export function push(href: Href) {
  if (claim("push", href)) router.push(href);
}

export function replace(href: Href) {
  if (claim("replace", href)) router.replace(href);
}

export function dismissTo(href: Href) {
  if (claim("dismissTo", href)) router.dismissTo(href);
}

export function back() {
  if (claim("back", null)) router.back();
}
