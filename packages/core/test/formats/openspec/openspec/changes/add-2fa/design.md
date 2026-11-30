## Context
Users sign in with email and password only.

## Goals / Non-Goals
- Goals: a second factor that works offline.
- Non-Goals: hardware keys.

## Decisions

### Use TOTP instead of SMS
Authenticator apps work offline and avoid SMS costs.

### Store recovery codes hashed
Recovery codes are shown once and stored as hashes, like passwords.

## Risks / Trade-offs
- Users who lose their device need the recovery codes.
