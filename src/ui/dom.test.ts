import { expect, it } from "vitest";
import { h } from "./dom.ts";

it("adds text as text, whatever it contains", () => {
  const element = h("p", {}, "<b>x</b>", h("em", {}, "y"));
  expect(element.textContent).toBe("<b>x</b>y");
  expect(element.querySelector("b")).toBeNull();
  expect(element.children).toHaveLength(1);
});

it("sets attributes and leaves out the empty ones", () => {
  const button = h("button", {
    type: "button",
    class: "keep",
    tabindex: -1,
    disabled: true,
    hidden: false,
    title: undefined,
    id: null,
  });
  expect(
    Object.fromEntries([...button.attributes].map(({ name, value }) => [name, value])),
  ).toEqual({ type: "button", class: "keep", tabindex: "-1", disabled: "" });
});
