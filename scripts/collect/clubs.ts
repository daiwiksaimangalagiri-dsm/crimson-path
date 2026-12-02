// Collects IU Bloomington student organizations from beINvolved into web/public/clubs.json, and their meaning
// vectors into web/public/club-vectors.bin (int8, clubs.json order, same model as course vectors).
// Run: node scripts/collect/clubs.ts   (public listing, no login; downloads the ~25MB model once)
import { mkdirSync, writeFileSync } from "node:fs";
import { pipeline } from "@huggingface/transformers";
import { z } from "zod";
import { clubText, ClubsFileSchema, type Club } from "../../shared/clubs.ts";
import { DIMS, MODEL } from "../../shared/match.ts";

const UA = { "user-agent": "CrimsonPath prototype data collector" };
const SITE = "https://beinvolved.indiana.edu";
const SEARCH = `${SITE}/api/discovery/search/organizations`;

const Page = z.object({
  "@odata.count": z.number(),
  value: z.array(z.object({
    Id: z.string(), Name: z.string(), WebsiteKey: z.string(), Summary: z.string().nullish(), Description: z.string().nullish(),
    ProfilePicture: z.string().nullish(), CategoryNames: z.array(z.string()).nullish(), Status: z.string(), Visibility: z.string().nullish(),
  })),
});

const text = (html: string) => html.replace(/<[^>]+>/g, " ").replace(/&nbsp;/g, " ").replace(/&amp;/g, "&").replace(/&mdash;/g, "—").replace(/&#39;|&rsquo;/g, "'").replace(/\s+/g, " ").trim();
const clip = (s: string) => (s.length <= 200 ? s : `${s.slice(0, 197).replace(/\s+\S*$/, "")}…`);

const clubs: Club[] = [];
let total = 0;
for (let skip = 0; skip === 0 || skip < total; skip += 100) {
  const res = await fetch(`${SEARCH}?orderBy%5B0%5D=UpperName%20asc&top=100&skip=${skip}`, { headers: UA });
  if (!res.ok) throw new Error(`beINvolved listing (skip ${skip}) failed with ${res.status}`);
  const page = Page.parse(await res.json());
  total = page["@odata.count"];
  for (const o of page.value) {
    if (o.Status !== "Active" || (o.Visibility && o.Visibility !== "Public")) continue;
    const summary = clip(text(o.Summary || o.Description || ""));
    clubs.push({ id: o.Id, name: o.Name.trim(), summary, categories: o.CategoryNames ?? [], url: `${SITE}/organization/${o.WebsiteKey}`, logo: o.ProfilePicture ?? "" });
  }
}
if (clubs.length < 500) throw new Error(`Only ${clubs.length} clubs collected; the beINvolved listing may have changed`);
clubs.sort((a, b) => a.name.localeCompare(b.name) || a.id.localeCompare(b.id));

const embed = await pipeline("feature-extraction", MODEL, { dtype: "q8" });
const vectors = new Int8Array(clubs.length * DIMS);
for (let i = 0; i < clubs.length; i += 64) {
  const out = await embed(clubs.slice(i, i + 64).map(clubText), { pooling: "mean", normalize: true });
  if (!(out.data instanceof Float32Array)) throw new Error("The model returned an unexpected tensor type");
  out.data.forEach((x, k) => { vectors[i * DIMS + k] = Math.round(x * 127); });
}

mkdirSync("web/public", { recursive: true });
const file = ClubsFileSchema.parse({ collectedAt: new Date().toISOString().slice(0, 10), source: SEARCH, clubs });
writeFileSync("web/public/clubs.json", `${JSON.stringify(file)}\n`);
writeFileSync("web/public/club-vectors.bin", vectors);
console.log(JSON.stringify({ listed: total, active: clubs.length, withLogo: clubs.filter((c) => c.logo).length, kb: Math.round(JSON.stringify(file).length / 1024) }));
