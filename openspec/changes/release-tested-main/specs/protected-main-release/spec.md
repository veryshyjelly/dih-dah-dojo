## ADDED Requirements

### Requirement: Protected frontend release
The workflow SHALL only publish a frontend after passing checks on the current protected main, when frontend inputs change or an operator dispatches a retry. PR jobs SHALL NOT publish to production.

#### Scenario: Approved application update
- **WHEN** a tested pull request changing web assets merges and main checks pass
- **THEN** production deploys the current build and checks the public frontend and same-origin API

#### Scenario: No web change
- **WHEN** only documentation or CI files change on main
- **THEN** checks still run without a Worker deployment

#### Scenario: Failed or obsolete revision
- **WHEN** the verification fails or main has advanced before publication
- **THEN** the old revision does not deploy
