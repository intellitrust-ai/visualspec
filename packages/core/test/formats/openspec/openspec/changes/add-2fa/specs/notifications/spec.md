# Spec Delta

## Purpose
Messages sent to users about their account.

## ADDED Requirements

### Requirement: Login alert
The system SHALL email users when their account is used from a new device.

#### Scenario: New device
- **WHEN** a user signs in from a device not seen before
- **THEN** an alert is emailed to them
