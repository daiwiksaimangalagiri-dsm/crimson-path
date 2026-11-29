// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { getSavedProfile } from "./api.ts";
import { Quiz, Taken } from "./Intake.tsx";
import { Welcome } from "./Welcome.tsx";

afterEach(() => { cleanup(); localStorage.clear(); });
const click = (name: string | RegExp) => fireEvent.click(screen.getByRole("button", { name }));

describe("quiz", () => {
  it("asks for a major before moving on, and limits interests to 3", () => {
    render(<Quiz initial={null} onDone={vi.fn()} />);
    click("Junior");
    click("Kelley School of Business");
    click("Next");
    expect(screen.getByRole("alert").textContent).toBe("Enter your major.");
    fireEvent.change(screen.getByRole("combobox", { name: "Major" }), { target: { value: "My own major" } });
    click("Next");
    click("Spring 2029");
    click("None");
    click("None yet");
    click("Next");
    for (const o of ["Tech & software", "UX & design", "Data & analytics", "Law & policy"]) click(o);
    expect(screen.getByRole("alert").textContent).toBe("Pick up to 3.");
    expect(screen.getByRole("button", { name: "Law & policy" }).getAttribute("aria-pressed")).toBe("false");
  });
});

describe("quiz questions", () => {
  it("asks 16 questions, none about math, and keeps \"none\" answers exclusive", () => {
    const onDone = vi.fn();
    render(<Quiz initial={null} onDone={onDone} />);
    expect(screen.getByText("Question 1 of 16")).toBeTruthy();
    expect(screen.queryByText(/math and coding/i)).toBeNull();
    click("Freshman");
    click("Kelley School of Business");
    fireEvent.change(screen.getByRole("combobox", { name: "Major" }), { target: { value: "Accounting" } });
    click("Next");
    click("Spring 2030");
    click("10–19");
    click("A&H");
    click("World Cultures");
    click("None yet");
    expect(screen.getByRole("button", { name: "A&H" }).getAttribute("aria-pressed")).toBe("false");
    click("English Composition");
    expect(screen.getByRole("button", { name: "None yet" }).getAttribute("aria-pressed")).toBe("false");
    click("Next");
    click("Business & finance");
    click("Next");
    click("Law school");
    click("14–15 (typical)");
    click("Internship or job");
    click("Next");
    click("Spanish");
    click("Lectures & reading");
    click("Next");
    click("Lots of coding");
    click("Next");
    click("Yes");
    click("5–10");
    fireEvent.change(screen.getByRole("textbox", { name: "What job would you love five years from now?" }), { target: { value: "Tax attorney" } });
    click("Continue");
    expect(onDone).toHaveBeenCalledWith(expect.objectContaining({
      priorCredits: "10–19", genedDone: ["English Composition"], goal: "Law school", language: "Spanish", avoid: ["Lots of coding"], honors: "Yes", extra: "Tax attorney",
    }));
  });

  it("loads a profile saved before the new questions", () => {
    localStorage.setItem("crimsonpath_profile_v4", JSON.stringify({ year: "Junior", school: "s", major: "Informatics", gradTerm: "Spring 2028", summer: [], interests: [], goal: "A full-time job", credits: "14–15 (typical)", learn: [], math: "I enjoy them", time: "5–10" }));
    expect(getSavedProfile()).toEqual(expect.objectContaining({ priorCredits: "None", genedDone: [], avoid: [], language: "No language classes", honors: "No" }));
  });
});

describe("welcome", () => {
  it("takes an optional name and says why CrimsonPath helps", () => {
    const onStart = vi.fn();
    render(<Welcome onStart={onStart} />);
    expect(screen.getByRole("complementary", { name: "Why it helps" }).textContent).toMatch(/See the whole path.*Register with confidence.*Find classes you'd love.*Get more from advising/);
    fireEvent.change(screen.getByRole("textbox", { name: /What should we call you/ }), { target: { value: "  Maya " } });
    click(/^Start/);
    expect(onStart).toHaveBeenCalledWith("Maya");
  });
});

describe("editing answers", () => {
  const saved = { year: "Junior", school: "Luddy School of Informatics, Computing, and Engineering", major: "Informatics", gradTerm: "Spring 2028", summer: ["Internship or job"], interests: ["UX & design"], goal: "A full-time job", credits: "14–15 (typical)", learn: ["Hands-on projects"], priorCredits: "None", genedDone: [], language: "Spanish", avoid: [], honors: "No", time: "5–10", taken: ["INFO-I 101"], takenOther: [], takenDone: true };

  it("opens at one question and saves straight back", () => {
    const onSave = vi.fn();
    const onDone = vi.fn();
    render(<Quiz initial={saved} start={7} onDone={onDone} onSave={onSave} />);
    expect(screen.getByText("Question 8 of 16")).toBeTruthy();
    expect(screen.getByRole("heading", { name: "After graduation, what are you aiming for?" })).toBeTruthy();
    click("Law school");
    click("Save and return");
    expect(onSave).toHaveBeenCalledWith(expect.objectContaining({ goal: "Law school", major: "Informatics", taken: ["INFO-I 101"] }));
    expect(onDone).not.toHaveBeenCalled();
  });

  it("has no Save and return for a new student", () => {
    render(<Quiz initial={null} onDone={vi.fn()} />);
    expect(screen.queryByRole("button", { name: "Save and return" })).toBeNull();
  });
});

describe("classes taken", () => {
  const profile = { year: "Junior", school: "Luddy School of Informatics, Computing, and Engineering", major: "Informatics", gradTerm: "Spring 2028", summer: ["Internship"], interests: ["UX & design"], goal: "A full-time job", credits: "14–15 (typical)", learn: ["Hands-on projects"], priorCredits: "None", genedDone: [], language: "Spanish", avoid: [], honors: "No", time: "5–10", taken: [], takenOther: [] };

  it("keeps unknown pasted codes as notes and explains empty pastes", () => {
    const onDone = vi.fn();
    render(<Taken profile={profile} onBack={vi.fn()} onDone={onDone} />);
    fireEvent.click(screen.getByText("Or paste a list of course codes"));
    const box = screen.getByLabelText("Paste course codes");
    fireEvent.change(box, { target: { value: "nothing here" } });
    click("Add from list");
    expect(screen.getByRole("status").textContent).toMatch(/No course codes found/);
    fireEvent.change(box, { target: { value: "INFO-I 101, ABCD-X 999" } });
    click("Add from list");
    expect(screen.getByRole("status").textContent).toMatch(/ABCD-X 999/);
    click("Continue");
    expect(onDone).toHaveBeenCalledWith(expect.objectContaining({ taken: ["INFO-I 101"], takenOther: ["ABCD-X 999"] }));
  });

  it("skip empties the list", () => {
    const onDone = vi.fn();
    render(<Taken profile={{ ...profile, taken: ["INFO-I 101"] }} onBack={vi.fn()} onDone={onDone} />);
    click("I haven't taken any yet");
    expect(onDone).toHaveBeenCalledWith(expect.objectContaining({ taken: [], takenOther: [] }));
  });
});

describe("saved profile", () => {
  it("ignores a corrupt or incomplete profile", () => {
    localStorage.setItem("crimsonpath_profile_v4", "{not json");
    expect(getSavedProfile()).toBeNull();
    localStorage.setItem("crimsonpath_profile_v4", JSON.stringify({ year: "Junior" }));
    expect(getSavedProfile()).toBeNull();
  });
});
