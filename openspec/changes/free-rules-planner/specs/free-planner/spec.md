# Spec Delta

## Purpose

Builds and changes roadmaps without an API key, using fixed rules over the catalog and meaning-based matching that runs in the browser.

## ADDED Requirements

### Requirement: Roadmaps are built by rules without an API key
The system SHALL build the roadmap in the browser from the profile, classes taken, and counselor notes or interests, with no API key or server. It SHALL plan from the next term through the graduation term, include summer terms only when the student chose summer classes, and fill each semester up to the student's load in this order: classes the counselor named, two major classes, one class for an uncovered GenEd area, one interest class, one minor class, then major and interest classes. It SHALL stop adding classes once taken and planned credits reach 120, and SHALL run the plan checks on the result.

#### Scenario: Counselor notes
- **WHEN** the notes name INFO-I 201 and CSCI-C 200, mention BUS-M 999 and a UX club, and the student took INFO-I 101
- **THEN** INFO-I 201 and CSCI-C 200 open the first semester as counselor's picks, INFO-I 101 isn't planned, and BUS-M 999 and the UX club are under Ask your advisor

#### Scenario: Code with several matches
- **WHEN** the notes mention a code that matches more than one catalog class
- **THEN** Ask your advisor lists the code with the matching classes and asks which one the counselor meant

#### Scenario: Level and load
- **WHEN** a sophomore with a 15-credit load builds a roadmap
- **THEN** no suggested class in their first year of the plan is 300-level or higher, and no semester goes over 15 credits

#### Scenario: Keeping things to a minimum
- **WHEN** the student wants heavy math and lots of coding kept to a minimum
- **THEN** no suggested class outside a needed GenEd area has calculus or programming in its title

#### Scenario: Credit brought in
- **WHEN** a freshman graduating Spring 2030 brings 30 or more credits and has taken a 4-credit class
- **THEN** the plan holds at most 86 credits

#### Scenario: Finished GenEds and language
- **WHEN** the student finished A&H and S&H and chose French
- **THEN** no class is added to cover A&H or S&H, and World Languages is covered by a French class

#### Scenario: No language
- **WHEN** the student chose no language classes
- **THEN** no class is added to cover World Languages

#### Scenario: Med, law or grad school
- **WHEN** the student is aiming for med, dental or health school
- **THEN** biology, chemistry and health classes rank higher, and a research or methods class appears near the end of the plan

### Requirement: Interests are matched by meaning
The system SHALL rank classes by how close their title and description are in meaning to the student's interests and text, using a model that runs in the browser. If the model can't load, it SHALL fall back to word matching and the build SHALL still succeed. Each suggested class SHALL say what it matched.

#### Scenario: Different words, same meaning
- **WHEN** the student asks for "the psychology of athletes"
- **THEN** a sport psychology class is suggested

#### Scenario: Model unavailable
- **WHEN** the model download fails
- **THEN** the roadmap is built with word matching and no error is shown

### Requirement: Chat changes the plan by phrase rules
The system SHALL answer chat messages without AI: add a class on a topic or GenEd area (to a named semester or the lightest one), move a named class to a semester, drop a named class, swap a class for a lower-level one in the same GenEd area or department, make semesters lighter by removing a suggested class, and answer why, credits, GenEd and graduation questions. It SHALL reply with what it can do when it doesn't recognize a message. Changes SHALL be saved like any other edit.

#### Scenario: Move a class
- **WHEN** the student types "move CSCI-C 200 to fall 2027"
- **THEN** CSCI-C 200 appears in Fall 2027 and not in its old semester

#### Scenario: Add by topic
- **WHEN** the student types "add a photography class in spring 2028"
- **THEN** a photography class they haven't taken is added to Spring 2028

#### Scenario: Unrecognized message
- **WHEN** the student types "tell me a joke"
- **THEN** the plan doesn't change and the reply lists the supported requests

### Requirement: Semesters show as tabs
The system SHALL show the roadmap one semester at a time, with a tab for each semester that shows its credits and a load meter against the student's target. The first semester SHALL open by default; a chat change SHALL open the semester it changed. Tabs SHALL work with the arrow, Home and End keys. Printing SHALL show every semester. On phones the roadmap SHALL appear above the profile and input once it exists.

#### Scenario: Pick a semester
- **WHEN** the student selects the Fall 2028 tab
- **THEN** only Fall 2028's classes show, with its dates and credit load

#### Scenario: Chat adds a class
- **WHEN** the student types "add a photography class in fall 2027"
- **THEN** the Fall 2027 tab opens and shows the new class

#### Scenario: Over the target
- **WHEN** a semester's credits exceed the student's target
- **THEN** its tab and its panel say so in crimson

#### Scenario: Topic courses
- **WHEN** a counselor's code matches several catalog classes that share one code
- **THEN** Ask your advisor lists that code once

### Requirement: Course map
The system SHALL offer a Course map view next to Semesters: a left-to-right tree of cards, each showing the course code, credits and title, starting from the student, with branches for the counselor's picks and the suggested classes (up to 10). The whole map SHALL show those two levels, with a count on any class that has grown more. Selecting a class SHALL focus the map on it: only that class and what grew from it stay on the map, and a path above the map (You, branch, class) SHALL step back up; Show whole map returns to the start. On narrow screens the map SHALL show as an indented outline. Selecting a class that isn't picked SHALL pick it; picking a class SHALL grow up to 3 related classes from it (by meaning), up to 5 levels deep and 120 classes. Unpicking SHALL remove classes that grew from it unless something further out was picked. Not for me SHALL remove a class and offer one closer to the student's picks. More like my picks SHALL add 3 classes matching everything picked so far. The map SHALL show the picked count, credits and GenEd areas, save with the roadmap, and Make my picks a roadmap SHALL add a new saved roadmap of only the picked classes, keeping each class's semester when it was already planned and putting new ones in the lightest semester.

#### Scenario: Pick a class
- **WHEN** the student selects INFO-I 201 on the map
- **THEN** it shows as picked, 3 related classes grow from it, the other classes leave the view, and the path reads You, Counselor's picks, INFO-I 201

#### Scenario: Step back
- **WHEN** the student chooses Show whole map
- **THEN** every class from the first two levels is back, and INFO-I 201 shows +3 for the classes that grew from it

#### Scenario: Dismiss a class
- **WHEN** the student chooses Not for me on a class
- **THEN** it leaves the map, isn't offered again, and another class matching their picks takes its place

#### Scenario: Build from picks
- **WHEN** the student picks INFO-I 201 and three related classes and chooses Make my picks a roadmap
- **THEN** a new saved roadmap opens with those four classes, INFO-I 201 in its original semester, and the earlier roadmap stays in Saved roadmaps
