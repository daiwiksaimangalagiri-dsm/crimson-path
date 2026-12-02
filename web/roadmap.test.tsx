// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { catalog } from "../shared/catalog.ts";
import { keywordRanker } from "../shared/match.ts";
import { PlanSchema } from "../shared/schemas.ts";
import { nextDeadline, Planner } from "./Planner.tsx";
import reqFile from "./public/requirements.json" with { type: "json" };
import clubsFile from "./public/clubs.json" with { type: "json" };
import { clubKeywordRanker, type Club } from "../shared/clubs.ts";

// The meaning model isn't loaded in tests; keyword matching stands in for it.
vi.mock("./semantic.ts", () => ({
  getRanker: () => Promise.resolve(keywordRanker(catalog)),
  getClubRanker: (clubs: Club[]) => Promise.resolve(clubKeywordRanker(clubs)),
}));
// requirements.json is a static file the browser fetches; tests serve the real one.
vi.stubGlobal("fetch", (url: string) => url.endsWith("requirements.json") ? Promise.resolve(new Response(JSON.stringify(reqFile)))
  : url.endsWith("clubs.json") ? Promise.resolve(new Response(JSON.stringify(clubsFile)))
  : Promise.reject(new Error(`Unexpected fetch in tests: ${url}`)));

const profile = { year: "Junior", school: "Luddy School of Informatics, Computing, and Engineering", major: "Informatics", gradTerm: "Spring 2028", summer: ["Internship or job"], interests: ["UX & design"], goal: "A full-time job", credits: "14–15 (typical)", learn: ["Hands-on projects"], priorCredits: "None", genedDone: [], language: "Spanish", avoid: [], honors: "No", time: "5–10", taken: [], takenOther: [] };
const plan = PlanSchema.parse({ profile_summary: "Tailored.", suggestions: [], ask_advisor: [], semesters: [
  { term: "Spring 2027", items: [{ type: "class", origin: "counselor", name: "X", code: "INFO-I 201", deadline: "Before Spring 2027 classes begin (Jan 11, 2027)", reason: "r", fit: "", credits: "4", offered: "" }] }] });

afterEach(() => { cleanup(); localStorage.clear(); });
const click = (name: string | RegExp) => fireEvent.click(screen.getByRole("button", { name }));
const code = (c: string) => screen.queryByText(c, { selector: ".code" });
const mount = () => render(<Planner profile={profile} onRetake={vi.fn()} onEditTaken={vi.fn()} />);

async function build() {
  mount();
  click("Try sample notes");
  click(/^Build my roadmap/);
  await screen.findByRole("textbox", { name: "Roadmap name" });
}

describe("roadmap", () => {
  it("starts with the composer and doesn't build from an empty box", () => {
    mount();
    expect(screen.getByRole("heading", { name: "Build your first roadmap" })).toBeTruthy();
    click(/^Build my roadmap/);
    expect(document.activeElement).toBe(screen.getByRole("textbox", { name: "Counselor notes" }));
    expect(screen.queryByRole("textbox", { name: "Roadmap name" })).toBeNull();
  });

  it("builds a roadmap, opens class details, and lists advisor questions under Progress", async () => {
    await build();
    expect(code("INFO-I 201")).toBeTruthy();
    expect(screen.getByRole("navigation", { name: "Breadcrumb" }).textContent).toMatch(/SemestersSpring 2027$/);
    fireEvent.click(code("INFO-I 201") ?? document.body);
    expect(screen.getByRole("complementary", { name: "Class details" }).textContent).toMatch(/Your counselor named this class/);
    fireEvent.change(screen.getByRole("combobox", { name: "Move to semester" }), { target: { value: "Fall 2027" } });
    expect(screen.getByRole("tab", { name: /Fall 2027/, selected: true })).toBeTruthy();
    expect(screen.getByRole("navigation", { name: "Breadcrumb" }).textContent).toMatch(/Fall 2027$/);
    expect(screen.getByRole("tabpanel", { name: /Fall 2027/ }).textContent).toContain("INFO-I 201");
    click(/^Progress/);
    // The UX club line became a club: it's under Clubs, not Ask your advisor.
    expect(within(screen.getByRole("region", { name: "Ask your advisor" })).queryByText(/Join a UX club/)).toBeNull();
    expect(within(screen.getByRole("region", { name: "Clubs" })).getByText(/Your counselor suggested a UX club/)).toBeTruthy();
  });

  it("lists every club on one card that stays put across semesters, with joined checkboxes that save", async () => {
    await build();
    const card = () => screen.getByRole("region", { name: "Clubs" });
    const names = () => within(card()).getAllByRole("link").map((a) => a.textContent);
    const all = names();
    expect(all.length).toBe(4); // three semesters to Spring 2028: two to start, then one a semester
    expect(screen.getByRole("tabpanel", { name: /Spring 2027/ }).querySelector(".club")).toBeNull(); // not inside a semester
    fireEvent.click(screen.getByRole("tab", { name: /Fall 2027/ }));
    expect(names()).toEqual(all); // switching semesters doesn't change the list
    const first = within(card()).getAllByRole("listitem")[0] ?? card();
    expect(within(first).getByRole("link").getAttribute("href")).toMatch(/^https:\/\/beinvolved\.indiana\.edu\/organization\//);
    const img = first.querySelector("img");
    if (img) { expect(img.getAttribute("referrerpolicy")).toBe("no-referrer"); fireEvent.error(img); }
    expect(first.querySelector(".club-logo")?.textContent ?? "").toMatch(/^[A-Z0-9?]{0,2}$/);
    const box = within(first).getByRole("checkbox", { name: /^Joined / });
    expect((box as HTMLInputElement).checked).toBe(false);
    fireEvent.click(box);
    expect(within(card()).getByText(/1 of \d+ joined/)).toBeTruthy();
    // Saved: a fresh mount shows it checked, and Progress shows the same.
    cleanup();
    mount();
    const again = within(await screen.findByRole("region", { name: "Clubs" })).getAllByRole("checkbox")[0];
    expect((again as HTMLInputElement).checked).toBe(true);
    click(/^Progress/);
    expect((within(screen.getByRole("region", { name: "Clubs" })).getAllByRole("checkbox")[0] as HTMLInputElement).checked).toBe(true);
  });

  it("plans from the major's requirements and keeps them collapsed under Progress", async () => {
    await build();
    // Spring 2027 is full of counselor classes, so required classes start later: look across every semester.
    const panels = screen.getAllByRole("tabpanel", { hidden: true }).map((p) => p.textContent ?? "").join(" ");
    expect(panels).toMatch(/Required for your Informatics major/);
    click(/^Progress/);
    // Collapsed until asked for, like the counselor's suggestions.
    const section = await screen.findByRole("region", { name: "Major requirements" });
    const reveal = section.querySelector("details");
    expect(reveal?.open).toBe(false);
    fireEvent.click(within(section).getByText(/^Show \d+ requirements?$/));
    expect(reveal?.open).toBe(true);
    expect(section.textContent).toMatch(/All of INFO-I 101/);
  });

  it("collapses the counselor's suggestions under Progress, dated, until revealed", async () => {
    await build();
    click(/^Progress/);
    const today = new Date().toLocaleDateString("en-US", { month: "short", day: "numeric" });
    const section = screen.getByRole("region", { name: "What your counselor suggested" });
    expect(section.textContent).toContain(`From ${today}`);
    const reveal = section.querySelector("details");
    expect(reveal?.open).toBe(false);
    fireEvent.click(screen.getByText(/^Show \d+ suggestions?$/));
    expect(reveal?.open).toBe(true);
  });

  it("collapses pasted interests under Progress too", async () => {
    mount();
    fireEvent.click(screen.getByRole("tab", { name: /My interests/ }));
    click("Try a sample");
    click(/^Build my roadmap/);
    await screen.findByRole("textbox", { name: "Roadmap name" });
    click(/^Progress/);
    const section = screen.getByRole("region", { name: "What you're interested in" });
    expect(section.textContent).toMatch(/From \w{3} \d+/);
    expect(section.querySelector("details")?.open).toBe(false);
    expect(screen.getByText(/^Show \d+ points?$/)).toBeTruthy();
  });

  it("answers in the assistant and keeps the change", async () => {
    await build();
    click("Why these classes?");
    expect(await screen.findByText(/INFO-I 201: Your counselor named this class/)).toBeTruthy();
    fireEvent.change(screen.getByRole("textbox", { name: "Your question or change" }), { target: { value: "drop CSCI-C 200" } });
    click("Send");
    expect(await screen.findByText("Removed CSCI-C 200 from your plan.")).toBeTruthy();
    expect(code("CSCI-C 200")).toBeNull();
  });

  it("saves the roadmap, reopens it after a reload, and keeps edits", async () => {
    await build();
    click("Switch roadmap");
    expect(screen.getByRole("menuitem", { name: /^Informatics roadmap/ })).toBeTruthy();
    click("Switch roadmap");
    fireEvent.change(screen.getByRole("textbox", { name: "Roadmap name" }), { target: { value: "My UX plan" } });
    fireEvent.click(code("INFO-I 201") ?? document.body);
    click("Remove INFO-I 201 from this plan");
    cleanup();

    mount();
    expect(screen.getByRole("textbox", { name: "Roadmap name" })).toHaveProperty("value", "My UX plan");
    expect(code("INFO-I 201")).toBeNull();

    click("Switch roadmap");
    click("Delete My UX plan");
    expect(screen.getByRole("heading", { name: "Build your first roadmap" })).toBeTruthy();
    expect(localStorage.getItem("crimsonpath_roadmaps_v1")).toBe("[]");
  });

  it("grows the course map from picks, shows the path in the breadcrumb, and makes a new roadmap", async () => {
    await build();
    click(/^Course map/);
    expect(screen.getByRole("button", { name: /^CSCI-C 200 / })).toBeTruthy();
    click(/^INFO-I 201 .*not picked$/);
    await screen.findByRole("button", { name: /^INFO-I 201 .*, picked$/, pressed: true });
    // Focused on the pick: it and the 3 related classes that grew from it; other classes step aside.
    expect(screen.getAllByRole("button", { pressed: false })).toHaveLength(3);
    expect(screen.queryByRole("button", { name: /^CSCI-C 200 / })).toBeNull();
    expect(screen.getByRole("navigation", { name: "Breadcrumb" }).textContent).toMatch(/Course mapINFO-I 201$/);
    expect(screen.getByRole("button", { name: "Unpick" })).toBeTruthy(); // class details opened beside the map
    click("Show whole map");
    expect(screen.getByRole("button", { name: /^CSCI-C 200 / })).toBeTruthy();

    click("Make my picks a roadmap");
    expect(await screen.findByText(/^Your own roadmap: 1 class you picked/)).toBeTruthy();
    expect(screen.getByRole("textbox", { name: "Roadmap name" })).toHaveProperty("value", expect.stringMatching(/^My course map/));
    click("Switch roadmap");
    expect(screen.getAllByRole("button", { name: /^Delete / })).toHaveLength(2); // both roadmaps saved
  });

  it("renames a roadmap from the title, the switcher and ⌘K", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    await build();
    const title = screen.getByRole("textbox", { name: "Roadmap name" });
    click("Rename this roadmap");
    expect(document.activeElement).toBe(title);
    fireEvent.change(title, { target: { value: "" } });
    fireEvent.blur(title);
    expect(title).toHaveProperty("value", "Untitled roadmap"); // never left blank

    click("Switch roadmap");
    click("Rename Untitled roadmap");
    vi.advanceTimersByTime(300);
    expect(document.activeElement).toBe(screen.getByRole("textbox", { name: "Roadmap name" }));
    fireEvent.change(screen.getByRole("textbox", { name: "Roadmap name" }), { target: { value: "Plan B" } });
    click("Switch roadmap");
    expect(screen.getByRole("menuitem", { name: /^Plan B/ })).toBeTruthy();
    click("Switch roadmap");

    fireEvent.keyDown(window, { key: "k", metaKey: true });
    fireEvent.change(screen.getByRole("combobox"), { target: { value: "rename" } });
    fireEvent.keyDown(screen.getByRole("combobox"), { key: "Enter" });
    vi.advanceTimersByTime(300);
    expect(document.activeElement).toBe(screen.getByRole("textbox", { name: "Roadmap name" }));
    vi.useRealTimers();
  });

  it("runs commands from ⌘K", async () => {
    await build();
    fireEvent.keyDown(window, { key: "k", metaKey: true });
    const input = screen.getByRole("combobox");
    fireEvent.change(input, { target: { value: "progress" } });
    fireEvent.keyDown(input, { key: "Enter" });
    expect(screen.queryByRole("dialog", { name: "Command menu" })).toBeNull();
    expect(screen.getByRole("heading", { name: "GenEd areas" })).toBeTruthy();
  });

  it("greets the student by name and lets them change it", () => {
    const onRename = vi.fn();
    render(<Planner profile={{ ...profile, name: "Maya Chen" }} onRetake={vi.fn()} onEditTaken={vi.fn()} onRename={onRename} />);
    expect(screen.getByRole("heading", { name: "Maya Chen, build your first roadmap" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Your profile" }).textContent).toContain("MCMaya Chen");
    click("Your profile");
    const field = screen.getByRole("textbox", { name: "Name" });
    fireEvent.change(field, { target: { value: "Maya" } });
    fireEvent.blur(field);
    expect(onRename).toHaveBeenCalledWith("Maya");
  });

  it("edits one answer from the profile", () => {
    const onEditAnswer = vi.fn();
    const onEditTaken = vi.fn();
    render(<Planner profile={profile} onRetake={vi.fn()} onEditTaken={onEditTaken} onEditAnswer={onEditAnswer} />);
    click("Your profile");
    expect(screen.getByRole("dialog", { name: "Your answers" }).textContent).toContain("A full-time job");
    click("Edit goal");
    expect(onEditAnswer).toHaveBeenCalledWith("goal");
    click("Your profile");
    click("Edit classes taken");
    expect(onEditTaken).toHaveBeenCalledOnce();
  });

  it("goes back to the welcome screen from the profile", () => {
    const onStartOver = vi.fn();
    render(<Planner profile={profile} onRetake={vi.fn()} onEditTaken={vi.fn()} onStartOver={onStartOver} />);
    click("Your profile");
    click("Start over");
    expect(onStartOver).toHaveBeenCalledOnce();
  });

  it("counts days to the next dated deadline", () => {
    expect(nextDeadline(plan, new Date("2026-11-25T00:00:00"))?.days).toBe(47);
  });
});
