## ADDED Requirements

### Requirement: Controlled account database migration
Dojo SHALL refuse an unverified production database and SHALL migrate all auth, epoch, language, profile and block records without changing identities, order or binary content.

#### Scenario: Verified copy
- **WHEN** a complete, consistent SQLite snapshot is imported to a prepared empty Dojo database
- **THEN** all rows are verified, cursor sequences advance beyond existing values, and only a committed migration enables cluster startup

#### Scenario: Retry or invalid source
- **WHEN** the destination is populated, or an input is corrupt or inconsistent
- **THEN** the import fails without replacing data or marking a partial copy ready

### Requirement: Concurrent progress safety
Dojo SHALL serialize final writes per owner and keep epoch, revision, restore and duplicate checks atomic.

#### Scenario: Competing saves
- **WHEN** two requests apply the same block or revision
- **THEN** progress is applied at most once and the other result remains a duplicate or conflict

#### Scenario: Reset during validation
- **WHEN** progress is reset during evaluation or a restore preview is stale
- **THEN** stale work cannot repopulate the reset history or overwrite newer progress
