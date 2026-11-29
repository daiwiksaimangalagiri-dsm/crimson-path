// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { catalog } from "../shared/catalog.ts";
import { keywordRanker } from "../shared/match.ts";
import { PlanSchema } from "../shared/schemas.ts";
import { nextDeadline, Planner } from "./Planner.tsx";

// The meaning model isn't loaded in tests; keyword matching stands in for it.
vi.mock("./semantic.ts", () => ({ getRanker: () => Promise.resolve(keywordRanker(catalog)) }));

const profile = { year: "Junior", school: "Luddy School of Informatics, Computing, and Engineering", major: "Informatics", gradTerm: "Spring 2028", summer: ["Internship or job"], interests: ["UX & design"], goal: "A full-time job", credits: "14–15 (typical)", learn: ["Hands-on projects"], priorCredits: "None", genedDone: [], language: "Spanish", avoid: [], honors: "No", time: "5–10", taken: [], takenOther: [] };
const plan = PlanSchema.parse({ profile_summary: "Tailored.", suggestions: [], ask_advisor: [], semesters: [
  { term: "Spring 2027", items: [{ type: "class", origin: "counselor", name: "X", code: "INFO-I 201", deadline: "Before Spring 2027 classes begin (Jan 11, 2027)", reason: "r", fit: "", credits: "4", offered: "" }] }] });

afterEach(() => { cleanup(); localStorage.clear(); });

async function build() {
  render(<Planner profile={profile} onRetake={vi.fn()} onEditTaken={vi.fn()} />);
  fireEvent.click(screen.getByRole("button", { name: "Try sample notes" }));
  fireEvent.click(screen.getByRole("button", { name: "Build my roadmap" }));
  await screen.findByText(/Built from your counselor's notes/);
}

describe("roadmap", () => {
  it("doesn't build from an empty box", () => {
    render(<Planner profile={profile} onRetake={vi.fn()} onEditTaken={vi.fn()} />);
    fireEvent.click(screen.getByRole("button", { name: "Build my roadmap" }));
    expect(screen.getByText(/Your roadmap will appear here/)).toBeTruthy();
    expect(document.activeElement).toBe(screen.getByRole("textbox", { name: "Counselor notes" }));
  });

  it("builds a free roadmap with the counselor's picks and flags unknown codes", async () => {
    await build();
    expect(screen.getByText("INFO-I 201", { selector: ".code" })).toBeTruthy();
    expect(screen.getByText("INFO-H 400")).toBeTruthy(); // not in the catalog, so Ask your advisor
  });

  it("answers chat with phrase rules and keeps the change", async () => {
    await build();
    fireEvent.click(screen.getByRole("button", { name: "Why these classes?" }));
    expect(await screen.findByText(/INFO-I 201: Your counselor named this class/)).toBeTruthy();
    fireEvent.change(screen.getByRole("textbox", { name: "Your question or change" }), { target: { value: "drop CSCI-C 200" } });
    fireEvent.click(screen.getByRole("button", { name: "Send" }));
    expect(await screen.findByText("Removed CSCI-C 200 from your plan.")).toBeTruthy();
    expect(screen.queryByText("CSCI-C 200", { selector: ".code" })).toBeNull();
  });

  it("saves the roadmap, reopens it after a reload, and keeps edits", async () => {
    await build();
    expect(screen.getByRole("button", { name: /^Informatics roadmap/ })).toBeTruthy(); // listed under Saved roadmaps
    fireEvent.change(screen.getByRole("textbox", { name: "Roadmap name" }), { target: { value: "My UX plan" } });
    fireEvent.click(screen.getByRole("button", { name: "Remove INFO-I 201 from this plan" }));
    cleanup();

    render(<Planner profile={profile} onRetake={vi.fn()} onEditTaken={vi.fn()} />);
    expect(screen.getByRole("textbox", { name: "Roadmap name" })).toHaveProperty("value", "My UX plan");
    expect(screen.queryByText("INFO-I 201", { selector: ".code" })).toBeNull();

    fireEvent.click(screen.getByRole("button", { name: "Delete My UX plan" }));
    expect(screen.getByText(/Your roadmap will appear here/)).toBeTruthy();
    expect(localStorage.getItem("crimsonpath_roadmaps_v1")).toBe("[]");
  });

  it("grows the course map from picks and turns picks into a new roadmap", async () => {
    await build();
    fireEvent.click(screen.getByRole("radio", { name: "Course map" }));
    expect(screen.getByRole("button", { name: /^CSCI-C 200 / })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: /^INFO-I 201 /, pressed: false }));
    await screen.findByRole("button", { name: /^INFO-I 201 .*, picked$/, pressed: true });
    // Focused on the pick: its path and the 3 related classes that grew from it; other classes step aside.
    expect(screen.getAllByRole("button", { pressed: false })).toHaveLength(3);
    expect(screen.queryByRole("button", { name: /^CSCI-C 200 / })).toBeNull();
    expect(screen.getByRole("navigation", { name: "Map path" }).textContent).toBe("YouCounselor's picksINFO-I 201Show whole map");
    expect(screen.queryByText("Suggested for you", { selector: ".branch" })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Show whole map" }));
    expect(screen.getByRole("button", { name: /^CSCI-C 200 / })).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: "Make my picks a roadmap" }));
    expect(await screen.findByText(/^Your own roadmap: 1 class you picked/)).toBeTruthy();
    expect(screen.getByRole("textbox", { name: "Roadmap name" })).toHaveProperty("value", expect.stringMatching(/^My course map/));
    expect(screen.getAllByRole("button", { name: /Delete/ })).toHaveLength(2); // both roadmaps saved
  });

  it("counts days to the next dated deadline", () => {
    expect(nextDeadline(plan, new Date("2026-11-25T00:00:00"))?.days).toBe(47);
  });
});
