import { FIELDS } from "../openalex/fields.ts";
import { PAGE_SIZE } from "../search/search.ts";
import { h, need } from "./dom.ts";

need("#field", HTMLSelectElement).append(
  ...FIELDS.map(({ id, label }) => h("option", { value: id }, label)),
);

need("#strip", HTMLElement).append(
  h(
    "div",
    { class: "holes", "aria-hidden": "true" },
    ...Array.from({ length: PAGE_SIZE }, () => h("span", { class: "hole" })),
  ),
);
