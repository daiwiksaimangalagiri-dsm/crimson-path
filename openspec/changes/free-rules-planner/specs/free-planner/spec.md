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

#### Scenario: Avoiding math
- **WHEN** the student said they'd rather avoid math and coding
- **THEN** no suggested class has calculus or programming in its title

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

### Requirement: Long plans read top to bottom
The system SHALL show plans with more than 4 semesters as a vertical path at every screen width.

#### Scenario: Freshman plan
- **WHEN** a plan has 7 semesters
- **THEN** every semester is visible without scrolling sideways
