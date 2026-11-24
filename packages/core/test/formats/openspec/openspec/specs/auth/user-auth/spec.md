# User Authentication Specification

## Purpose
How users sign in and how their sessions are kept.

## Requirements

### Requirement: User login
The system SHALL authenticate users with an email address and a password.

#### Scenario: Valid credentials
- **WHEN** a user submits a known email and the right password
- **THEN** a session is created

#### Scenario: Wrong password
- **WHEN** a user submits a wrong password
- **THEN** the login is refused

### Requirement: Session expiry
The system SHALL end a session after 30 minutes without activity.

#### Scenario: Idle session
- **WHEN** a session has been idle for 30 minutes
- **THEN** the next request asks the user to sign in again

### Requirement: Password reset
The system SHALL let users reset a forgotten password by email.

#### Scenario: Reset link
- **WHEN** a user asks to reset the password
- **THEN** a single-use link is sent to their email

### Requirement: Legacy API tokens
The system SHALL accept the API tokens issued before version 2.
