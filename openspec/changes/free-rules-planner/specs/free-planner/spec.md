# Spec Delta

## Purpose

Builds and changes roadmaps without an API key, using fixed rules over the catalog and meaning-based matching that runs in the browser.

## ADDED Requirements

### Requirement: Roadmaps are built by rules without an API key
The system SHALL build the roadmap in the browser from the profile, classes taken, and counselor notes or interests, with no API key or server. It SHALL plan from the next term through the graduation term and never past it; a saved roadmap that runs past the graduation term (because the student moved it earlier) SHALL move those classes into the remaining semesters, lightest first, when it opens, include summer terms only when the student chose summer classes, and fill each semester up to the student's load in this order: classes the counselor named, two major classes, one class for an uncovered GenEd area, one interest class, one minor class, then major and interest classes. It SHALL stop adding classes once taken and planned credits reach 120, and SHALL run the plan checks on the result.

#### Scenario: Counselor notes
- **WHEN** the notes name INFO-I 201 and CSCI-C 200, mention BUS-M 999 and a UX club, and the student took INFO-I 101
- **THEN** INFO-I 201 and CSCI-C 200 open the first semester as counselor's picks, INFO-I 101 isn't planned, and BUS-M 999 and the UX club are under Ask your advisor

#### Scenario: Every GenEd area fits
- **WHEN** a sophomore with five semesters left still needs six GenEd areas
- **THEN** the plan spreads them over the semesters (two in one semester if needed) so every area is covered by graduation

#### Scenario: Counselor named a taken class
- **WHEN** the notes name INFO-I 101 and the student took it
- **THEN** it doesn't take up room in the first semester, and Ask your advisor says it was already taken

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
The system SHALL answer chat messages without AI: add a class on a topic or GenEd area (to a named semester or the lightest one), add a class by its code, add a class from its last reply ("add the first one", "add it"), move a named class to a semester, drop a named class, swap a class for a lower-level one in the same GenEd area or department, make semesters lighter by removing a suggested class or heavier by adding an interest class, suggest three classes for a career ("to become a data analyst"), describe a class by its code, name the hardest or lightest semester, list what to take first, judge the workload against the student's credit target, answer why, credits, GenEd and graduation questions, reply to greetings, and point internship, club and minor questions to career services, the advisor or Your answers. It SHALL NOT add or move a class past the graduation term, and SHALL say why. It SHALL reply with what it can do when it doesn't recognize a message. Changes SHALL be saved like any other edit.

#### Scenario: Move a class
- **WHEN** the student types "move CSCI-C 200 to fall 2027"
- **THEN** CSCI-C 200 appears in Fall 2027 and not in its old semester

#### Scenario: Add by topic
- **WHEN** the student types "add a photography class in spring 2028"
- **THEN** a photography class they haven't taken is added to Spring 2028

#### Scenario: Follow up on a suggestion
- **WHEN** the student asks "what should I take to become a data analyst?" and then types "add the second one"
- **THEN** the second class from the reply is added to the plan

#### Scenario: Nothing past graduation
- **WHEN** a student graduating Spring 2028 types "add a class in fall 2029"
- **THEN** the plan doesn't change and the reply says Fall 2029 is after graduation

#### Scenario: Unrecognized message
- **WHEN** the student types "tell me a joke"
- **THEN** the plan doesn't change and the reply lists the supported requests

### Requirement: App shell
The roadmap SHALL sit in an app shell with a left sidebar, a top bar, the current view and a class details panel. The sidebar SHALL hold the roadmap switcher (saved roadmaps, delete, New roadmap), the views (Semesters, Course map, Progress), the assistant chat and the profile. The sidebar SHALL collapse to an icon rail with its toggle or the [ key, and remember that choice in the browser. The top bar SHALL show breadcrumbs for the roadmap, view and semester or course map path, the credits so far and planned out of 120, and a command menu (⌘K or Ctrl+K) that switches views, opens saved roadmaps and runs actions. Selecting a class SHALL open its details beside the view, with its semester (movable for planned classes), credits, GenEd areas, source, deadline, reason and description, and its actions. The 1, 2 and 3 keys SHALL switch views and Escape SHALL close the top layer. View changes SHALL animate where the browser supports view transitions, and every animation SHALL stop when the student asks for reduced motion. On narrow screens the sidebar SHALL open as a drawer from a menu button and class details as a bottom sheet. With no roadmap yet, the view SHALL show the roadmap composer; New roadmap SHALL open it in a dialog. Counselor's picks SHALL be marked in IU Crimson and suggested classes in blue everywhere they appear (semester rows, course map cards, legends). The student SHALL be able to rename the open roadmap from its title (with a Rename button beside it), any saved roadmap from Rename in the roadmap switcher, and the open roadmap from the command menu; a name left blank SHALL become "Untitled roadmap". The CrimsonPath mark SHALL be an "I" (for Indiana) with straight top and bottom bars and a squiggly stem, used in the app header, the sidebar and the browser tab. The app SHALL open in light mode with a white background whatever the computer's setting, and SHALL offer a light/dark toggle (sidebar, welcome and quiz header, and the command menu) that is remembered in the browser and applied before the page draws. Each GenEd area SHALL have its own muted color, shown on its tags and in GenEd lists, always next to the area's name. The Semesters view and the command menu SHALL offer Print or save as PDF, which prints every semester without the sidebar, panels or overview. The profile dialog (Your answers) SHALL list every quiz answer with an Edit button that opens the quiz at that question (classes taken opens the classes-taken step); while editing, Save and return SHALL save and go straight back to the roadmap. Saved roadmaps keep the plans they were built with; new roadmaps use the updated answers. The profile dialog and the command menu SHALL offer Start over, which returns to the welcome screen with every answer and roadmap kept. In the Progress view, the points picked out of the counselor notes or pasted interests SHALL show collapsed, with the date the roadmap was built in the section header and a Show button that reveals them. Opening the site with `?start` SHALL show the welcome screen and a blank quiz, removing `?start` from the address so a reload doesn't restart; saved answers and roadmaps stay until the new quiz is finished.

#### Scenario: Collapse the sidebar
- **WHEN** the student presses [
- **THEN** the sidebar shrinks to an icon rail and the plan widens, and pressing [ again restores it

#### Scenario: Jump with the command menu
- **WHEN** the student presses ⌘K, types "progress" and presses Enter
- **THEN** the Progress view opens with credits, GenEd areas, advisor questions and the counselor's suggestions

#### Scenario: Move a class from its details
- **WHEN** the student selects INFO-I 201 and picks Fall 2027 in its Semester field
- **THEN** INFO-I 201 moves to Fall 2027 and that semester opens

#### Scenario: Edit one answer
- **WHEN** the student opens Your answers, chooses Edit goal, picks Grad school and chooses Save and return
- **THEN** the roadmap opens again and Your answers shows Grad school (master's or PhD)

#### Scenario: Start link
- **WHEN** someone opens the site with `?start`
- **THEN** the welcome screen shows, the quiz starts blank at question 1, and the address no longer has `?start`

#### Scenario: Rename a saved roadmap
- **WHEN** the student chooses Rename on a roadmap in the switcher and types "Plan B"
- **THEN** that roadmap opens with its name selected, and the switcher lists it as Plan B

#### Scenario: Choose dark mode
- **WHEN** a student whose computer is set to dark opens the app
- **THEN** it shows in light mode; after they choose Switch to dark mode it turns dark, and stays dark after a reload

#### Scenario: Start over
- **WHEN** a returning student opens their profile and chooses Start over
- **THEN** the welcome screen shows, the quiz opens with their earlier answers, and finishing it returns to their saved roadmap

#### Scenario: Phone
- **WHEN** the screen is 375px wide
- **THEN** the sidebar is hidden behind a menu button, and selecting a class opens a bottom sheet

### Requirement: Semesters show as tabs
The Semesters view SHALL show the roadmap one semester at a time, with a tab for each semester that shows its credits and a load meter against the student's target. The first semester SHALL open by default; a chat change SHALL open the semester it changed. Tabs SHALL work with the arrow, Home and End keys. Classes SHALL show as rows with code, title, the reason it was planned, GenEd tags and credits. Views SHALL use the full width of the page. When there is room (880px of content or more), a column beside the classes SHALL show every semester with its credits against the target (selecting one opens it), credit progress and GenEd coverage; on narrower screens that column SHALL move below the classes. A count of advisor questions SHALL link to the Progress view. Printing SHALL show every semester.

#### Scenario: Pick a semester
- **WHEN** the student selects the Fall 2028 tab
- **THEN** only Fall 2028's classes show, with its dates and credit load, and the breadcrumb ends in Fall 2028

#### Scenario: Chat adds a class
- **WHEN** the student types "add a photography class in fall 2027"
- **THEN** the Fall 2027 tab opens and shows the new class

#### Scenario: Wide screen
- **WHEN** the sidebar is collapsed on a 1280px screen
- **THEN** the classes and the All semesters, Credits and GenEd areas column fill the width, and each class shows why it was planned

#### Scenario: Over the target
- **WHEN** a semester's credits exceed the student's target
- **THEN** its tab and its header flag it

#### Scenario: Topic courses
- **WHEN** a counselor's code matches several catalog classes that share one code
- **THEN** Ask your advisor lists that code once

### Requirement: Course map
The system SHALL offer a Course map view: a map of cards, each showing a course code, credits and title. The whole map SHALL show the student at the center with the counselor's picks and up to 10 suggested classes split evenly to the left and right, and a +N count on any class that has grown more. The map SHALL scale to fit the view (scrolling only below 55%). Selecting a class SHALL focus the map on it: only that class and what grew from it stay on the map, the top bar breadcrumb SHALL show the path (Course map, then each class above it), and selecting Course map in the breadcrumb or Show whole map returns to the start. Selecting a class that isn't picked SHALL pick it; picking a class SHALL grow up to 3 related classes from it (by meaning), up to 5 levels deep and 120 classes. Unpicking SHALL remove classes that grew from it unless something further out was picked. Not for me SHALL remove a class and offer one closer to the student's picks. More like my picks SHALL add 3 classes matching everything picked so far. The map SHALL show the picked count, credits and GenEd areas, save with the roadmap, and Make my picks a roadmap SHALL add a new saved roadmap of only the picked classes, keeping each class's semester when it was already planned and putting new ones in the lightest semester.

#### Scenario: Pick a class
- **WHEN** the student selects INFO-I 201 on the map
- **THEN** it shows as picked, 3 related classes grow from it, the other classes leave the view, the breadcrumb ends in Course map, INFO-I 201, and its details open with Unpick

#### Scenario: Step back
- **WHEN** the student chooses Show whole map
- **THEN** every class from the first two levels is back, and INFO-I 201 shows +3 for the classes that grew from it

#### Scenario: Dismiss a class
- **WHEN** the student chooses Not for me on a class
- **THEN** it leaves the map, isn't offered again, and another class matching their picks takes its place

#### Scenario: Build from picks
- **WHEN** the student picks INFO-I 201 and three related classes and chooses Make my picks a roadmap
- **THEN** a new saved roadmap opens with those four classes, INFO-I 201 in its original semester, and the earlier roadmap stays in Saved roadmaps
