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

### Requirement: Clubs show with their logos
The Semesters view SHALL show each semester's clubs under its classes, and the Progress view SHALL have a Clubs section listing every club with its semester. Each club SHALL show its logo, loaded from beINvolved's image server without sending a referrer, or its initials when it has no logo or the logo fails to load, plus its name linking to its beINvolved page and why it fits.

#### Scenario: Missing logo
- **WHEN** a club has no logo or its logo fails to load
- **THEN** its initials show in the logo's place

### Requirement: Chat handles clubs
Chat SHALL add a club on a topic ("find a club for photography") to a named semester or the semester with the fewest clubs, remove a club by name, and list the plan's clubs. Questions about internships and events SHALL still point to career services.

#### Scenario: Add and remove
- **WHEN** the student types "add a club for photography" and then "drop" with that club's name
- **THEN** the club is added, then removed, and both changes are saved
