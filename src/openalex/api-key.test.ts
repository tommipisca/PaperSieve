import { beforeEach, expect, it, vi } from "vitest";
import { readApiKey, removeApiKey, saveApiKey } from "./api-key.ts";

beforeEach(() => {
  localStorage.clear();
});

it("saves, reads and removes a key", () => {
  expect(readApiKey(localStorage)).toBeNull();
  expect(saveApiKey(localStorage, "  test-key \n")).toBe(true);
  expect(readApiKey(localStorage)).toBe("test-key");
  removeApiKey(localStorage);
  expect(readApiKey(localStorage)).toBeNull();
});

it.each(["", "   ", "two words", "caffè"])("refuses %j, which no header could carry", (key) => {
  expect(saveApiKey(localStorage, key)).toBe(false);
  expect(readApiKey(localStorage)).toBeNull();
});

it("reports a key it could not store", () => {
  vi.spyOn(Storage.prototype, "setItem").mockImplementationOnce(() => {
    throw new DOMException("full", "QuotaExceededError");
  });
  expect(saveApiKey(localStorage, "test-key")).toBe(false);
  expect(saveApiKey(null, "test-key")).toBe(false);
  expect(readApiKey(null)).toBeNull();
});
