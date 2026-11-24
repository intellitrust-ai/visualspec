# Authentication

## Purpose
How users sign in. Sessions follow [ADR-001](../../../spec/decisions/ADR-001-sessioni.md).

## Requirements

### Requirement: User login
The system SHALL let a registered user sign in with email and password.

#### Scenario: Valid credentials
- **WHEN** the user submits valid credentials
- **THEN** a session starts

### Requirement: Session expiry
The system SHALL end a session after 30 minutes without activity, as decided in
[the signed cookie](../../../spec/decisions/ADR-001-sessioni.md#d1). See the [notes](../../../spec/note.md).
