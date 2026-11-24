## ADDED Requirements

### Requirement: Two-factor login
The system SHALL ask users with two-factor authentication enabled for a one-time code after the password.

#### Scenario: Valid code
- **WHEN** a user enters a valid one-time code
- **THEN** a session is created

## MODIFIED Requirements

### Requirement: User login
The system SHALL authenticate users with an email address and a password, followed by a one-time code when
two-factor authentication is enabled.

#### Scenario: Valid credentials
- **WHEN** a user submits a known email and the right password
- **THEN** a session is created, or the one-time code is asked
