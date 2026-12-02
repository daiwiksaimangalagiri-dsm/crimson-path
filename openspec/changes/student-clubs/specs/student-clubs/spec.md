# Spec Delta

## Purpose

Suggests IU Bloomington student organizations alongside classes in each roadmap, with their logos.

## ADDED Requirements

### Requirement: Clubs come from beINvolved
The system SHALL hold IU Bloomington's active public student organizations from beINvolved, each with its name, a short summary of at most 200 characters, its categories, a link to its beINvolved page and its logo reference when it has one. Organizations SHALL be matched by meaning with the same model used for classes.

#### Scenario: Collecting
- **WHEN** the club collector runs
- **THEN** every active public organization in the beINvolved listing is saved with its page link, and the count is reported

### Requirement: Roadmaps suggest clubs
Each roadmap SHALL suggest clubs: two in the first semester and one in each later fall or spring semester (none in summer terms), never the same club twice, never past graduation. When the student pasted their interests, the first two suggestions SHALL come from that text when it matches a club well. Clubs SHALL be matched on the student's interests, dream job, major and the notes or interests text. A club named in counselor notes, by its name or by a description such as "a UX club", SHALL be planned first and marked as the counselor's pick, and that note line SHALL NOT also go to Ask your advisor. Each suggestion SHALL say why it fits. Roadmaps saved before clubs existed SHALL load with no clubs.

#### Scenario: Counselor names a kind of club
- **WHEN** the notes say "Join a UX club"
- **THEN** the first semester includes a design or UX club marked as the counselor's pick, and Ask your advisor doesn't list that line

#### Scenario: Interests only
- **WHEN** a student who likes photography builds from interests
- **THEN** a photography or arts club is among the suggestions

### Requirement: Clubs show with their logos, in one list the student can check off
The Semesters view SHALL show every club in the roadmap in one Clubs card below the semester tabs; it SHALL NOT change when the student switches semesters. The Progress view SHALL show the same list. Each club SHALL show a "Joined" checkbox, its logo (loaded from beINvolved's image server without sending a referrer, or its initials when it has no logo or the logo fails to load), its name linking to its beINvolved page, why it fits and the semester it's suggested for. Checking a box SHALL save with the roadmap, and the card SHALL count how many clubs are joined (the lead asked on 2026-12-02 for one list with checkboxes instead of clubs inside each semester).

#### Scenario: Same list on every semester
- **WHEN** the student switches from Spring 2027 to Fall 2027
- **THEN** the Clubs card lists the same clubs

#### Scenario: Marking a club joined
- **WHEN** the student checks the box next to a club and later reopens the roadmap
- **THEN** the box is still checked, on Semesters and on Progress, and the card says "1 of N joined"

#### Scenario: Missing logo
- **WHEN** a club has no logo or its logo fails to load
- **THEN** its initials show in the logo's place

### Requirement: Chat handles clubs
Chat SHALL add a club on a topic ("find a club for photography") or by its full name to a named semester or the semester with the fewest clubs, say so when the club is already in the plan, remove a club by name, list the plan's clubs, describe a club named in a question without adding it, and answer a general question ("which clubs should I join?") with three suggestions from the student's profile without changing the plan. Questions about internships and events SHALL still point to career services.

#### Scenario: Add and remove
- **WHEN** the student types "add a club for photography" and then "drop" with that club's name
- **THEN** the club is added, then removed, and both changes are saved
