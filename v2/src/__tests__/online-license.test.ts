import { test, expect } from "bun:test";
import { apiOrigin } from "../online-license";

test("the sign-in address is turned into the account server's origin", () => {
  expect(apiOrigin("https://ayonroy09-rxpad.royayon01.workers.dev/auth")).toBe(
    "https://ayonroy09-rxpad.royayon01.workers.dev",
  );
  expect(apiOrigin("https://ayonroy09-rxpad.royayon01.workers.dev")).toBe(
    "https://ayonroy09-rxpad.royayon01.workers.dev",
  );
  expect(apiOrigin("https://host/base/auth?x=1")).toBe("https://host");
});

test("an unset or malformed address yields no server, so sign-in still works offline", () => {
  expect(apiOrigin(undefined)).toBe("");
  expect(apiOrigin("")).toBe("");
  expect(apiOrigin("not a url")).toBe("");
});
