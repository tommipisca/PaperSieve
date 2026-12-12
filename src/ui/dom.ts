export type Attributes = Record<string, string | number | boolean | null | undefined>;

/**
 * Creates an element. Strings become text nodes, so text from outside can never
 * turn into markup. Attributes that are false, null or undefined are left out.
 */
export function h<Tag extends keyof HTMLElementTagNameMap>(
  tag: Tag,
  attributes: Attributes = {},
  ...children: (Node | string)[]
): HTMLElementTagNameMap[Tag] {
  const element = document.createElement(tag);
  for (const [name, value] of Object.entries(attributes)) {
    if (value === false || value === null || value === undefined) continue;
    element.setAttribute(name, value === true ? "" : String(value));
  }
  element.append(...children);
  return element;
}

/** Finds an element the page cannot work without. */
export function need<E extends Element>(
  selector: string,
  type: new () => E,
  root: ParentNode = document,
): E {
  const element = root.querySelector(selector);
  if (!(element instanceof type)) throw new Error(`Missing element: ${selector}`);
  return element;
}
