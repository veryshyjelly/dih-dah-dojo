## ADDED Requirements

### Requirement: Mixed pair practice
The selection policy SHALL allow immediate repeats with two introduced characters, never draw four identical planned characters consecutively in a pair, and retain existing quota and review rules.

#### Scenario: An introduced pair
- **WHEN** a guided recognition plan draws from two symbols
- **THEN** the previous symbol remains eligible for up to three consecutive draws before a switch is required
- **AND** older records retain their original content and session guards on replay

### Requirement: Assisted listening feedback
The web trainer SHALL separate independent answers, assisted answers and new replay requests in recognition feedback without changing saved learner evidence.

#### Scenario: First lesson
- **WHEN** a guest hears K and M then starts the five-slot lesson
- **THEN** each occurs at least twice and disclosed answers remain assisted
- **AND** touch gives two response keys without changing guided input options

#### Scenario: Replay before a correct answer
- **WHEN** a listener requests a replay and answers correctly on retry
- **THEN** the replay itself does not add a miss to the report
- **AND** the retry contributes to assisted answers only

### Requirement: Navigable practice stations
The web app SHALL give each practice launcher a clear goal, theme-aware illustration and readable controls, without using illustrations as answer cues.

#### Scenario: Guest exploring radio activities
- **WHEN** a guest opens the prosign or callsign reference shortcut at phone width
- **THEN** focus moves into the free reference section without requiring authentication
