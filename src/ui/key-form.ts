import { readApiKey, removeApiKey, saveApiKey } from "../openalex/api-key.ts";
import { openStorage } from "../storage.ts";
import { announce } from "./announce.ts";
import { h } from "./dom.ts";

let formCount = 0;

/** Lets visitors search on their own OpenAlex budget. Calls back after the key changes. */
export function createKeyForm(onChange: () => void): HTMLElement {
  formCount += 1;
  const id = `openalex-key-${formCount}`;
  const container = h("div", { class: "key-form" });

  function render(): void {
    const storage = openStorage("localStorage");
    const hasKey = readApiKey(storage) !== null;
    const input = h("input", {
      type: "password",
      id,
      autocomplete: "off",
      "aria-describedby": `${id}-error ${id}-hint`,
    });
    const error = h("p", { class: "error", id: `${id}-error`, hidden: true });
    const form = h(
      "form",
      { novalidate: true },
      h("label", { for: id }, "OpenAlex key"),
      h("div", { class: "key-row" }, input, h("button", { type: "submit" }, "Save key")),
      error,
      h(
        "p",
        { class: "hint", id: `${id}-hint` },
        "Stored in this browser and sent only to OpenAlex. ",
        h("a", { href: "https://openalex.org/settings/api-key" }, "Get a free key"),
      ),
    );
    form.addEventListener("submit", (event) => {
      event.preventDefault();
      if (saveApiKey(storage, input.value)) {
        finish("Key saved");
      } else {
        error.textContent = "Couldn't save this key. Check that you copied all of it.";
        error.hidden = false;
        input.ariaInvalid = "true";
        input.focus();
      }
    });

    const removeButton = h("button", { type: "button", class: "remove-key" }, "Remove key");
    removeButton.addEventListener("click", () => {
      removeApiKey(storage);
      finish("Key removed");
    });
    container.replaceChildren(
      ...(hasKey ? [h("p", {}, "Searches use your key. ", removeButton)] : []),
      form,
    );
  }

  function finish(message: string): void {
    render();
    announce(message);
    // The pressed button is gone: move to the control that undoes the change.
    container.querySelector<HTMLElement>(".remove-key, input")?.focus();
    onChange();
  }

  render();
  return container;
}
