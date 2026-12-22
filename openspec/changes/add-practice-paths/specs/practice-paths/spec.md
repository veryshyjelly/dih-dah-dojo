## ADDED Requirements

### Requirement: Delayed observations
Progress SHALL show independent recognition follow-ups at matched speed under the current policy, separately for each input profile, without updating learner state.

#### Scenario: Missing follow-up
- **WHEN** a baseline reaches a day, week or month window without a matching independent trial
- **THEN** coverage shows the missing observation rather than assigning an incorrect answer
