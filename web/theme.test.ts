// @vitest-environment jsdom
import { afterEach, describe, expect, it } from "vitest";
import { applyTheme, readTheme } from "./theme.ts";

afterEach(() => { localStorage.clear(); delete document.documentElement.dataset.theme; });

describe("theme", () => {
  it("is light unless the student picks dark, and remembers the choice", () => {
    expect(readTheme()).toBe("light");
    applyTheme("dark");
    expect(document.documentElement.dataset.theme).toBe("dark");
    expect(readTheme()).toBe("dark");
    applyTheme("light");
    expect(readTheme()).toBe("light");
  });
});
