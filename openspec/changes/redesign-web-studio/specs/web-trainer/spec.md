## ADDED Requirements

### Requirement: Public signal preview
The studio SHALL play a selected signal at a visitor-selected speed through the
existing renderer on explicit request only, without starting training, changing
practice speeds or writing learner evidence.

#### Scenario: Listen without signing in
- **WHEN** a guest selects a sample and speed and activates Play
- **THEN** the preview uses that text at equal character and effective speeds
- **AND** the guest can stop the signal or let it finish and remain on the studio

#### Scenario: Interrupt a preview
- **WHEN** the visitor changes the sample or speed, opens help or sign-in, leaves the studio, hides the document or starts practice
- **THEN** active playback stops and pending initialization cannot start a late preview

### Requirement: Responsive studio identity
The website SHALL present separate demo and tools actions and four direct practice
destinations, with day and night artwork and keyboard-accessible controls. The
shell, home and launchers SHALL use a locally hosted display typeface while
instrument readings and literal training material retain Monaspace.

#### Scenario: Choose a practice path
- **WHEN** a visitor views the studio at 320px or desktop width in either theme
- **THEN** navigation, preview controls and the four destinations fit without horizontal page scrolling
- **AND** the practice, word, prosign and callsign destinations open their existing launchers
