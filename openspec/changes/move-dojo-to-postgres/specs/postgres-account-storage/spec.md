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

### Requirement: Account-bound operations and consistent retries
The API SHALL bind reset and deletion to the confirmed account, reset to the confirmed generation, and permanent deletion to recent authentication. Continuation pages SHALL require the original generation. Block retries SHALL preserve the original application outcome.

#### Scenario: Account or generation changes
- **WHEN** a confirmation targets another account or a reset or page request carries a stale generation
- **THEN** the API rejects the request and the client discards incomplete page sets before restarting reads

#### Scenario: Block acknowledgement is lost
- **WHEN** a block is resubmitted under an existing ID
- **THEN** matching bytes and profile return the original applied or extra-practice status without changing progress and different bytes or profile are rejected

### Requirement: Bounded operational failures
Production startup SHALL check schema compatibility without applying migrations. Database waits and engine jobs SHALL have deadlines. The service SHALL distinguish temporary evaluation failures from invalid data.

#### Scenario: An evaluator times out
- **WHEN** a worker exits after its replacement has begun work
- **THEN** only jobs of the retiring worker fail and the API signals temporary unavailability rather than invalid training evidence

#### Scenario: Browser release precedes the account API
- **WHEN** the session endpoint does not advertise guarded account operations
- **THEN** the updated browser withholds reset, deletion and full account restore and export until the API update is available
