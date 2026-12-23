## ADDED Requirements

### Requirement: Practice continuity
The daily plan SHALL summarize the last 28 local dates for the selected input profile from completed, uncompromised, automatic recognition and copying blocks, independently of graph limits. It SHALL NOT convert absence into failure.

#### Scenario: Returning after a break
- **WHEN** a learner returns after at least seven local dates without a completed guided block today
- **THEN** the plan offers a short return with no backlog to repay; due reviews still take priority

### Requirement: Block coaching
A synced, completed, uninterrupted guided recognition or copying report SHALL offer a next action based on the evidence available. Unsupported, incomplete and manual results MUST NOT be used to prescribe a change to automatic targets.

#### Scenario: Help was needed
- **WHEN** a guided recognition block has only assisted answers
- **THEN** the learner is advised to try later without examples, not told they have mastered the sounds

### Requirement: Transfer to words
Learners SHALL be able to practice short English words composed exclusively of introduced letters, prioritizing a supported weak sound when possible and keeping word results separate from guided promotion.

#### Scenario: No matches
- **WHEN** the introduced letters cannot form a suitable word
- **THEN** explain the limitation and leave any expansion to the learner

### Requirement: Conversational rehearsal
The local simulator SHALL support choosing requests, hearing and checking stable caller details, repeating a response, and ending a contact. No turn SHALL change the submitted callsign or award additional evidence.

#### Scenario: Request a repeat
- **WHEN** a learner asks a station to repeat a detail
- **THEN** that station sends the same detail and the next caller starts with a fresh conversation

### Requirement: Continuity controls
When browser storage permits, the daily focus SHALL persist locally for the same account generation and input profile, not across a reset. For a return after seven or more calendar days the first daily-plan block SHALL hold at its saved report until the learner acts. Ordinary adaptive practice SHALL retain its existing countdown.

#### Scenario: Keyboard goal on a shared device
- **WHEN** a learner chooses radio on keyboard, switches to a fresh touch profile and then reloads keyboard
- **THEN** touch starts with the default focus and keyboard restores radio without storing activity or an account name in the focus preference
