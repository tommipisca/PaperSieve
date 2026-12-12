import { need } from "./dom.ts";

/** Tells screen readers about a change that happens away from their focus. */
export function announce(message: string): void {
  const region = need("#announcer", HTMLElement);
  // An unchanged text is not read again, so a repeated message gets a trailing
  // space, which is not spoken.
  region.textContent = region.textContent === message ? `${message} ` : message;
}
