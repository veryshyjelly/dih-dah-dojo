## ADDED Requirements

### Requirement: Delayed observations
Progress SHALL show independent recognition follow-ups at matched speed under the current policy, separately for each input profile, without updating learner state.

#### Scenario: Missing follow-up
- **WHEN** a baseline reaches a day, week or month window without a matching independent trial
- **THEN** coverage shows the missing observation rather than assigning an incorrect answer

### Requirement: Daily plan
The practice launcher SHALL prioritize due recognition, order remaining guided modes by the selected goal and identify completed blocks for the current profile's local day.

#### Scenario: Copying completed today
- **WHEN** the learner selects radio work but copying is the only completed guided mode today
- **THEN** recognition appears first and radio exchange practice is offered separately

### Requirement: Targeted contrast
Manual contrast SHALL prioritize recurring recognition substitutions between introduced symbols and not contribute to guided evidence.

#### Scenario: Two known sounds
- **WHEN** a learner opens a contrast round
- **THEN** each sound occurs ten times in shuffled order and touch offers exactly those two responses
