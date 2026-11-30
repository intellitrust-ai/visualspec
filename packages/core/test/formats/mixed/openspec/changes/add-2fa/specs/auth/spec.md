## ADDED Requirements

### Requirement: Two-factor login
The system SHALL ask for a one-time code after the password.

#### Scenario: Code required
- **WHEN** the password is right
- **THEN** the system asks for the code

## MODIFIED Requirements

### Requirement: User login
The system SHALL let a registered user sign in with email, password and, if enabled, a one-time code.
