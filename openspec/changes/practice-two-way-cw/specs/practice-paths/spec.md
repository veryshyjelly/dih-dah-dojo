## ADDED Requirements

### Requirement: Manual key
Web Tools SHALL offer guest-accessible, unscored straight-key practice. Use the existing alphabet, 1200/WPM ms units, a two-unit mark threshold and two/five-unit gap thresholds. Unknown patterns SHALL stay visible and cannot be sent. Playback MUST terminate on release, interruption, navigation or a safety timeout. Capture is bounded and local.

#### Scenario: Key cancellation
- **WHEN** focus leaves a pressed key before release
- **THEN** stop the sidetone, discard that incomplete mark and retain earlier marks

### Requirement: Rhythm comparison
The trainer SHALL show the keyed and target timing for a practice prompt. Compare durations only when the segment types match and describe estimates as approximate, never as a proficiency score.

#### Scenario: Wrong spacing
- **WHEN** an internal pause splits a character
- **THEN** show the decoded difference rather than calculating a misleading aligned error

#### Scenario: Listen before sending
- **WHEN** a learner plays a practice target
- **THEN** use the selected sending speed for both character and spacing clocks, disable sending until playback ends or is stopped, and display new feedback below the key

### Requirement: Keyed exchange
The local conversation SHALL accept decoded CW instead of typed requests or replies on explicit submission. A keyed reply SHALL NOT be replaced with a synthesized outgoing message. Invalid input MUST NOT advance the conversation.

#### Scenario: Keyed request
- **WHEN** the learner keys a supported request and submits it
- **THEN** the operator responds in Morse without changing the original score

### Requirement: Listening beyond a single message
The trainer SHALL offer longer connected listening followed by independent comprehension prompts. No visible answers or questions during initial playback. Separate rehearsals from recorded single-message scores.

#### Scenario: Interrupted story
- **WHEN** playback is interrupted before the ending
- **THEN** allow a restart without exposing the answers or adding evidence

### Requirement: Adaptive conditions
Radio rounds SHALL optionally vary signal conditions from independent first-copy outcomes only. Retain the actual generated condition for replay and recorded activity. Do not couple automatic interference increases to automatic pace increases.

#### Scenario: Help is neutral
- **WHEN** a learner replays or reveals a caller
- **THEN** that assisted answer cannot contribute to advancing conditions
