import { describe, expect, it } from "vitest";
import { clubKeywordRanker, clubText, initials, logoUrl, type Club } from "./clubs.ts";

const clubs: Club[] = [
  { id: "1", name: "Rap Society", summary: "Hip-hop, DJ events and music creation.", categories: ["Performing Arts"], url: "https://beinvolved.indiana.edu/organization/rapsociety", logo: "abc.png" },
  { id: "2", name: "IU Photography Club", summary: "Photo walks and camera workshops.", categories: ["Creative and Performing Arts"], url: "https://beinvolved.indiana.edu/organization/photo", logo: "" },
];

describe("clubs", () => {
  it("builds a logo link only when there is a logo", () => {
    expect(logoUrl(clubs[0]?.logo ?? "")).toBe("https://se-images.campuslabs.com/clink/images/abc.png?preset=small-sq");
    expect(logoUrl("")).toBe("");
  });

  it("makes initials from the name, skipping filler words", () => {
    expect(initials("IU Photography Club")).toBe("PC");
    expect(initials("Rap Society")).toBe("RS");
    expect(initials("The Society of Women Engineers")).toBe("SW");
  });

  it("ranks by words in the name and summary", async () => {
    const s = await clubKeywordRanker(clubs)("I love photography and cameras");
    expect(s[1]).toBeGreaterThan(s[0] ?? 0);
    expect(clubText(clubs[0] as Club)).toContain("rap society");
  });
});
