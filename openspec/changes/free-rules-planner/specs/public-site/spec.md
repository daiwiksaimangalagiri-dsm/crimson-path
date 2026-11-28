# Spec Delta

## Purpose

Publishes CrimsonPath as a free public website.

## ADDED Requirements

### Requirement: The site is published free from main
The system SHALL build the app as static files and publish them to GitHub Pages on every push to `main`, only after `npm run check` passes. The published site SHALL need no API key, account or server.

#### Scenario: Push to main
- **WHEN** a commit lands on `main` and the checks pass
- **THEN** the site at `https://daiwiksaimangalagiri-dsm.github.io/crimson-path/` serves that commit

#### Scenario: Checks fail
- **WHEN** the checks fail
- **THEN** the site keeps serving the previous version
