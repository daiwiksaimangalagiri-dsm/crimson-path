# PDF hand check

## Second pass (2026-12-02): 49 programs ship

Each PDF now goes through a parser that follows its own layout: bullets that wrap across lines, "The following N courses:" and "N of the following" lists, lettered and roman sub-requirements, "(Select one)" headings, list labels ("List 2:", topic sub-lists), shared degree cores (O'Neill's B.S.P.A., Public Health's core), and headings glued to the line before. Lessons and ensembles taken every semester become "Check with your advisor" items.

Each program below was compared with its PDF section: the instruction lines ("The following five courses", "Two of the following") against the parsed groups, and each section's stated credits ("Public Health Core (15 cr.)") against the parsed total. A program ships only when they agree; small credit gaps from courses missing from the catalog (counted as 3 credits) were accepted.

| School | Ships | Checked against the PDF |
|---|---|---|
| O'Neill | 29 | Majors: Arts Management, Environmental Science, Environmental Management, Human Resource Management, Law and Public Policy, Management, Nonprofit Management and Leadership, Policy Analysis, Public Financial Management, Public Management and Leadership, Healthcare Management and Policy. Minors: Arts Management, Education Policy, Environmental Management, Environmental Science, Environmental Science and Health, Healthcare Management and Policy, Homeland Security, Human Resource Management, Information Systems, Law and Public Policy, Nonprofit Management and Leadership, Policy Studies, Public Financial Management, Public Management and Leadership, Urban Planning and Community Development. Certificates: Healthcare Management and Policy, Public Management and Leadership, Urban Studies |
| Public Health | 17 | Majors: Dietetics, Youth Development, Sport Marketing and Management, Community Health, Environmental Health, Epidemiology, Human Development and Family Studies. Minors: Epidemiology, Event Planning, Exercise Science, Fitness Instruction, Environmental Health, Hospitality Services, Obesity and Health, Public Health, Recreational Sport Management, Youth Development |
| Education | 3 | Elementary Education, Elementary Special Education, Early Childhood Education |
| Music | 0 | See below |

## What still fails

- **Music (none ship).** The core 27 credits parse correctly now, but the music education degrees list their methods courses straight after the core with no heading, and the PDF text runs School of Education codes into Music ones ("EDUC M482" reads as MUS-M 482). Performance degrees are mostly lessons and ensembles taken every semester, which the planner holds once. Shipping these would plan the wrong courses, so Music majors keep department picks.
- **Public Health:** Exercise Science (communications "one course from two of three areas" and in-major electives), Parks, Recreation and the Outdoors (its focus list runs into the next section), Sexual and Reproductive Health and Tourism, Hospitality and Event Management (concentrations and section totals don't match), Nutrition Science, Global Health, Safety Management, Recreational Therapy (cores incomplete), and the Safety, Nutrition, Healthy Aging, Personal Well-Being and Human Sexuality minors.
- **Education:** Secondary Education and World Languages Education are umbrellas over content-area tracks (Mathematics, Chemistry, Spanish…) that the quiz doesn't ask for; Visual Arts Education lists every studio course where the PDF means a selection.
- **O'Neill:** Leadership, Advocacy, and Public Service and Public and Environmental Affairs minors (their "two of the following" list runs into prose).

## First pass (2026-12-01)

The shared line parser couldn't follow wrapped bullets, multi-line degree headings or Music's every-semester lessons, so no PDF program shipped.
