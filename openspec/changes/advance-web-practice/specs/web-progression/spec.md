## ADDED Requirements

### Requirement: Short visits count
The web trainer SHALL preserve only the introduction qualification counter across session starts, while keeping the one-introduction-per-session limit and independent evidence criteria. A new web lesson SHALL teach a missing K M U R E S sound first, then prioritize letters, digits and punctuation in that order with pattern separation within each remaining tier.

#### Scenario: Short practice sessions
- **WHEN** two completed guided recognition blocks at the same character speed each contain at least eight independent responses with at least 90% correct, on different visits
- **THEN** the next eligible recognition block begins with the new sound, requires a teaching acknowledgement and retains the old sounds in the pool

### Requirement: Visible next step
The web trainer SHALL show the current alphabet, next character and qualification status. It SHALL offer continuing locally after the demo, with no account upload, no demo credit and separate keyboard and touch checkpoints.

#### Scenario: New visitor
- **WHEN** a visitor finishes the five-sound lesson
- **THEN** they can start guided practice without signing in, see why assisted answers do not advance the gate, and resume a saved checkpoint on this browser

### Requirement: Automatic keying
Sending and local contacts SHALL default to two paddles with automatic one/three-unit marks and a one-unit minimum gap, hold to repeat, squeeze to alternate, and a manual straight-key option.

#### Scenario: Loss of focus
- **WHEN** the window loses focus during an automatic run
- **THEN** cancel further marks and stop the tone without scoring the attempt

### Requirement: Existing accounts can advance
The service SHALL recover qualifying current-policy recognition credit at session start from the latest 16 applied guided records on the newest page for the same owner, input, alphabet and speed, without double counting or crossing a failed eligible block. While sounds remain, earned introduction credit SHALL take priority over upward speed momentum after a lesson. The report SHALL hold and offer a new session when the next sound is ready.

#### Scenario: Existing account with lost credit
- **WHEN** an older account has two qualifying K/M visits but a zeroed counter
- **THEN** starting practice offers U and subsequent fast qualifying work earns R at the same speed for a fresh session, without transferring credit to touch or rewriting history
