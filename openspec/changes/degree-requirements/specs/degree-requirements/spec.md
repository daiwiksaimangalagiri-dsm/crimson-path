# Spec Delta

## Purpose

Plans and tracks the classes an IU Bloomington degree actually requires, using requirements collected from the 2026–27 bulletins.

## ADDED Requirements

### Requirement: Requirements come from the 2026–27 bulletins
The system SHALL hold the 2026–27 requirements for IU Bloomington majors, minors and certificates, collected from the College of Arts and Sciences bulletin program pages, the Luddy bulletin, the Kelley undergraduate bulletin, and the Education, Music, O'Neill and Public Health bulletins. Each program SHALL record its name, type, degree, school, source link, total credits, and its requirement groups. A group SHALL be one of: all of these courses, a number of courses from a list, a number of credit hours from a list, or a rule that can't be reduced to a course list, kept as the bulletin's text. A 100–499 level course a bulletin lists but IU's course API lacks SHALL be added to the catalog with the bulletin's title, credits and description. Only courses in CrimsonPath's catalog SHALL be planned from a group; a listed course missing from the catalog SHALL be kept and reported, not dropped silently. Programs read from PDF bulletins SHALL be used only after they pass a hand check against the PDF. Rules about grades, GPA, residency or level totals SHALL be kept as notes shown with the program, not as requirements to plan.

#### Scenario: A choose-one group
- **WHEN** the Economics BA lists "Fundamentals of Economics I. One (1) course: ECON-B 251, ECON-E 251, ECON-S 251"
- **THEN** the collected Economics BA has a group needing 1 course from those three

#### Scenario: A rule without a course list
- **WHEN** a bulletin requirement says something like "one additional 300-level course in the department" with no list
- **THEN** the group keeps that text and is marked as needing an advisor check

#### Scenario: Re-collecting
- **WHEN** the collect command runs again on unchanged bulletins
- **THEN** the requirements file comes out the same

### Requirement: Quiz programs are matched to their requirements
The system SHALL match each major and minor offered in the quiz to its collected program, preferring a program with at least one requirement it can plan. A major or minor with no match SHALL keep the department-based picks the planner uses today, and the Progress view SHALL say its requirements aren't in CrimsonPath yet.

#### Scenario: Matched major
- **WHEN** a student picks Informatics in the quiz
- **THEN** the planner uses the Informatics BS requirements from the Luddy bulletin

#### Scenario: Unmatched major
- **WHEN** a student's major has no collected program
- **THEN** the plan picks major classes by department as before, and Progress says the requirements aren't in CrimsonPath yet

### Requirement: The planner places required classes first
For a matched major, the system SHALL fill each semester in this order: classes the counselor named, then required major classes, then required minor classes, then GenEd gaps and interest classes, up to the student's load and never past graduation. For each group it SHALL plan only as many courses or credits as the group needs, skipping groups already met by classes taken or named by the counselor. Within a group it SHALL prefer the course that best matches the student's interests, and across groups it SHALL plan lower-level courses earlier. It SHALL spread required classes so every group fits by the graduation term, while leaving each semester room for the GenEd classes it needs so every GenEd area is still covered by graduation; when they can't all fit, it SHALL plan as many as fit and list the rest under "Ask your advisor". Groups kept as text SHALL be listed under "Ask your advisor". Honors-only courses SHALL be chosen only for Hutton Honors students.

#### Scenario: Required classes come before electives
- **WHEN** an Informatics student who has taken nothing builds a roadmap
- **THEN** INFO-I 101, INFO-I 201, INFO-I 210 and INFO-I 211 are in the plan, before any interest class in the same semester

#### Scenario: Choose one, not all
- **WHEN** a group needs one course from INFO-I 202, INFO-I 222 and INFO-I 224
- **THEN** exactly one of them is planned

#### Scenario: Already taken
- **WHEN** the student has taken INFO-I 101
- **THEN** INFO-I 101 isn't planned and its group counts as met

#### Scenario: GenEd still fits
- **WHEN** an Informatics sophomore with a Business minor and no English Composition builds a roadmap
- **THEN** every GenEd area is covered by graduation, and required classes that no longer fit are listed under Ask your advisor

#### Scenario: Too little time
- **WHEN** a senior graduating next term still has more required credits than fit
- **THEN** the plan holds what fits and the rest are listed under "Ask your advisor"

### Requirement: Requirements stay behind the plan, viewable on request
The system SHALL use a program's requirements to choose classes, and each required class SHALL say which requirement it meets in its reason. The Progress view SHALL show a "Major requirements" section (and "Minor requirements" when the student has a minor) collapsed, with a Show button that reveals each group's name, what it needs, and whether it's met (classes taken), planned (with the semester) or open (with how much is left), groups kept as text marked "Check with your advisor", and a link to the bulletin page with its year (the lead asked on 2026-12-02 for them collapsed, like the counselor's suggestions). Requirements that need an advisor, and required classes that didn't fit, SHALL still appear under Ask your advisor. A major without collected requirements SHALL say they aren't in CrimsonPath yet.

#### Scenario: Collapsed until asked for
- **WHEN** an Informatics student opens Progress
- **THEN** the Major requirements section shows only "Show N requirements", and selecting it lists the groups, with INFO-I 101 under the core as taken and INFO-I 201 as planned with its semester
