import { z } from "zod";
import { ClubPickSchema } from "./clubs.ts";

// Single source of truth for data shapes shared by web/ and server/.

export const CourseRowSchema = z.tuple([z.string(), z.string(), z.string(), z.string(), z.string(), z.string()]);

export type Course = {
  code: string;
  title: string;
  credits: string;
  offered: string;
  attributes: string;
  description: string;
  dept: string;
};

export const ProfileSchema = z.object({
  year: z.string().min(1),
  school: z.string().min(1).max(200),
  major: z.string().min(1).max(200),
  minor: z.string().max(200).optional(),
  gradTerm: z.string().min(1).max(40),
  summer: z.array(z.string().max(100)).max(2),
  interests: z.array(z.string().max(100)).max(3),
  goal: z.string().min(1),
  credits: z.string().min(1),
  learn: z.array(z.string().max(100)).max(2),
  // Added 2026-11-28; profiles saved before then get these defaults instead of failing to load.
  priorCredits: z.string().max(40).catch("None"),
  genedDone: z.array(z.string().max(60)).max(8).catch([]),
  language: z.string().max(60).catch("No language classes"),
  avoid: z.array(z.string().max(60)).max(3).catch([]),
  honors: z.string().max(60).catch("No"),
  time: z.string().min(1),
  extra: z.string().max(2000).optional(),
  taken: z.array(z.string().max(20)).max(200).default([]),
  takenOther: z.array(z.string().max(20)).max(200).default([]),
  takenDone: z.boolean().optional(),
  // Optional; only used to greet the student. Stays in their browser like every other answer.
  name: z.string().trim().max(60).optional().catch(undefined),
});
export type Profile = z.infer<typeof ProfileSchema>;

const CourseBriefSchema = z.object({ code: z.string(), title: z.string(), credits: z.string(), offered: z.string(), gened: z.array(z.string()).default([]) });
export type CourseBrief = z.infer<typeof CourseBriefSchema>;

export const DetectedSchema = z.object({
  mentioned: z.string(),
  status: z.enum(["found", "similar", "not_in_catalog", "not_a_code"]),
  course: CourseBriefSchema.optional(),
  candidates: z.array(CourseBriefSchema).optional(),
});
export type Detected = z.infer<typeof DetectedSchema>;
export type Lookup = Omit<Detected, "mentioned">;

const str = z.string().catch("");

// The AI's answer is untrusted: missing fields become defaults, then plan.ts checks every class.
export const PlanItemSchema = z.object({
  type: z.string().catch("class"),
  origin: z.enum(["counselor", "suggested"]).catch("suggested"),
  name: str,
  code: str,
  deadline: str,
  reason: str,
  fit: str,
  credits: str,
  offered: str,
  gened: z.array(z.string()).catch([]),
});
export type PlanItem = z.infer<typeof PlanItemSchema>;

export const AdvisorItemSchema = z.object({ need: z.string(), why: z.string() });
export type AdvisorItem = z.infer<typeof AdvisorItemSchema>;

export const PlanSchema = z.object({
  profile_summary: str,
  suggestions: z.array(z.string()).catch([]),
  semesters: z.array(z.object({ term: str, items: z.array(PlanItemSchema).catch([]) })).catch([]),
  ask_advisor: z.array(AdvisorItemSchema).catch([]),
  clubs: z.array(ClubPickSchema).catch([]), // roadmaps saved before clubs existed have none
});
export type Plan = z.infer<typeof PlanSchema>;

export const ModeSchema = z.enum(["notes", "interests"]);
export type Mode = z.infer<typeof ModeSchema>;

export const RoadmapRequestSchema = z.object({
  mode: ModeSchema,
  text: z.string().trim().min(1).max(8000),
  profile: ProfileSchema,
});
export type RoadmapRequest = z.infer<typeof RoadmapRequestSchema>;

export const ChatMessageSchema = z.object({ role: z.enum(["user", "ai"]), text: z.string().max(8000) });
export type ChatMessage = z.infer<typeof ChatMessageSchema>;

export const ChatRequestSchema = z.object({
  message: z.string().trim().min(1).max(8000),
  profile: ProfileSchema,
  mode: ModeSchema,
  text: z.string().max(8000),
  detected: z.array(DetectedSchema).max(50),
  plan: PlanSchema,
  history: z.array(ChatMessageSchema).max(8),
});
export type ChatRequest = z.infer<typeof ChatRequestSchema>;

// The student's course map: a tree of classes they pick from; picking a class grows related ones.
export const MapNodeSchema = z.object({ code: z.string(), parent: z.string(), picked: z.boolean(), why: z.string() });
export type MapNode = z.infer<typeof MapNodeSchema>;
export const CourseMapSchema = z.object({ nodes: z.array(MapNodeSchema).max(200), dismissed: z.array(z.string()).max(500) });
export type CourseMap = z.infer<typeof CourseMapSchema>;

// A roadmap kept in the browser so the student can come back and keep changing it.
export const SavedRoadmapSchema = z.object({
  id: z.string(),
  name: z.string().max(80),
  savedAt: z.string(),
  builtAt: z.string().optional(), // older saves have none; they fall back to savedAt
  mode: ModeSchema,
  text: z.string(),
  detected: z.array(DetectedSchema),
  plan: PlanSchema,
  chat: z.array(ChatMessageSchema).catch([]),
  map: CourseMapSchema.optional().catch(undefined),
});
export type SavedRoadmap = z.infer<typeof SavedRoadmapSchema>;

export const RoadmapResponseSchema = z.object({ plan: PlanSchema, detected: z.array(DetectedSchema) });
export type RoadmapResponse = z.infer<typeof RoadmapResponseSchema>;

export const ChatResponseSchema = z.object({ reply: z.string(), plan: PlanSchema.nullable() });
export type ChatResponse = z.infer<typeof ChatResponseSchema>;

export const ErrorCodeSchema = z.enum(["invalid_request", "no_api_key", "bad_api_key", "rate_limited", "ai_unreadable", "ai_unavailable"]);
export type ErrorCode = z.infer<typeof ErrorCodeSchema>;
export const ErrorResponseSchema = z.object({ error: z.object({ code: ErrorCodeSchema, message: z.string() }) });


export const TermSchema = z.object({ term: z.string(), dates: z.string(), short: z.string() });

export const ProgramsSchema = z.object({
  collectedAt: z.string(),
  sources: z.array(z.string()),
  majors: z.array(z.object({ name: z.string(), degrees: z.array(z.string()), school: z.string(), url: z.string() })),
  minors: z.array(z.object({ name: z.string(), school: z.string(), url: z.string() })),
});
export type Programs = z.infer<typeof ProgramsSchema>;
