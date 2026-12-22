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

### Requirement: Head copy progression
The message studio SHALL offer unscored reflection, phrase detail selection and longer message recall without choices. Learners control pace, repertoire and advancement. The path SHOULD prefer unfamiliar content from a bounded sample using available history.

#### Scenario: Unaided detail
- **WHEN** the learner finishes hearing a message at the third step
- **THEN** the question accepts a typed detail with no suggested answers and ordinary replay and disclosure rules apply

### Requirement: Operator rotation
Callsign rounds SHALL allow optional variations in pitch and character speed with stable replays, respecting effective pace and preserving actual timing in existing records. Rotation is disabled during targeted review.

#### Scenario: Change of station
- **WHEN** a learner advances to the next call with rotation selected
- **THEN** the next station has a different tone and a character speed no slower than its effective speed and no greater than 60 WPM

### Requirement: Simulated contact
After QSO feedback a learner SHALL be able to play a local reply and receive a synthetic RST report. The incoming station SHALL retain the caller's pitch, pace and condition. Rehearsal MUST NOT write a trial or revise first-copy evidence.

#### Scenario: Repeating an incoming report
- **WHEN** the learner requests the report again after hearing their reply
- **THEN** the same report plays, accepting a three-digit response separately from the submitted call
