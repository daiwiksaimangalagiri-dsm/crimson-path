# Program audit (2026-12-02)

`node scripts/collect/requirements.ts` now audits every collected program and writes the flags to `scripts/collect/raw/audit.txt`. A flag marks a pattern that usually means the parser misread a page: a requirement with nothing to plan, a sentence or a bare course code used as a title, course codes inside a written requirement, an "all of" list over 12 courses, a need larger than its options, required credits far above what the program needs, a repeated requirement, or a note that is only a label.

**Before:** 84 of 382 programs flagged (155 flags). **After:** 48 programs (53 flags). Every remaining flag was looked at; see below.

## Fixed (patterns that repeated)

- **Course codes as titles** (37 flags, Luddy certificates and minors). A single required course took its own code as the title; it's now under the section heading or "Required courses".
- **Categories inside one choice** (College majors and minors such as Anthropology, Game Design, Theatre, Public Relations). "One course from two of the four subfields", "Three courses from one of the following focal areas", and "Two additional courses:" over several category lists were read as "all of" every listed course. Now they're one choice over the categories (or, for "from one area", the first area).
- **Topic headings inside a choice** (Luddy minors: Animal-Computer Interaction, Virtual Reality). "Select one course from the following" followed by topic headings became one required group per topic (about 126 required credits for a 15-credit minor). The topics now stay inside the one choice.
- **"X OR approved course … including:"** (Luddy Data Science minor). These now read as one choice of the named course or the listed alternatives; the minor matches the bulletin's five requirements.
- **"As necessary to complete remaining requirements"** electives are now a written requirement for the advisor instead of "all of" every listed course (Italian, Pre-Professional Clinical Health).
- **Credit totals with "total"** ("9 total credits") were missed, so Kelley's International Business electives became "all of" 13 courses. Now 9 credit hours from the list.
- **Policy lines as section titles** in the PDF programs ("A minimum grade of C- is required in each …", "… Management. Graduation requirements include"). Rules and sentence fragments no longer become headings, and label-only lines ("Admission", "GPA Requirement") no longer become notes.
- **Dietetics** (shipped) counted the "Additional Electives (if needed)" list as required and titled its admission courses with a numbered sentence; both fixed. It no longer exceeds a major's credits.
- **Matching an empty program.** The quiz's Environmental Science matched the College's pointer page, which lists no courses, instead of O'Neill's Environmental Science with 16 requirement groups. Matching now prefers a program that has something to plan; a quiz program whose only match has nothing to plan counts as unmatched (two majors and two minors moved there: the Individualized Major and Minor, the Bachelor of Liberal Studies, and the Water Resources minor).

## Left as they are (checked, correct)

- **Kelley I-Core prerequisites, "all of" 15 courses** (20 Kelley majors) and **Computer Engineering's core, "all of" 13 courses**: both really are required lists.
- **No plannable requirement** for the Individualized Major and Minor, the Bachelor of Liberal Studies, the College's Environmental Science pointers and the B.S./M.S. in Earth Science and Secondary Education: their bulletin pages hold no course lists. They show the "not in CrimsonPath yet" note.
- **"Needs N credits from fewer"** for Biotechnology, Interior Design, Computer Engineering, Musical Theatre, New Media and Pre-Veterinary capstones and studios: the listed courses are variable-credit ("1–6"), counted at their minimum by the audit. The planner plans them.

## Left for a person (not fixed)

- **Psychology BA and BS, Clinical Psychological Science:** "Research Methods I" shows its Option Two (for ASURE students) as a title; the requirement may plan the ASURE option.
- **Earth Science BS, Geography BS, Fashion Design BA, Computer Science BS, Computer Science minor:** a written requirement contains course codes ("one concentration", "45 hours including the core"), so it shows as an advisor check instead of a list.
- **English BA, Folklore and Ethnomusicology BA, Psychology BS, Computer Engineering:** a requirement repeats; the second copy shows as open on Progress.
- **Business Intelligence and Data Science:** one title reads "Students may choose one of the following*".
- **Liberal Arts and Management certificate:** about 43 required credits, likely a choice read as "all of".
- **Luddy's Data Science Sports Analytics minor** (for Sport Marketing majors) lists a prerequisite path per department; not in the quiz, so it doesn't affect plans.
