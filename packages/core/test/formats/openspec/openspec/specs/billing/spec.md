# Billing Specification

## Purpose
Invoices for paying users. Only signed-in users (see [User login](../auth/user-auth/spec.md#user-login)) can see
them.

## Requirements

### Requirement: Invoice generation
The system SHALL generate an invoice at the end of each billing period.

#### Scenario: Monthly invoice
- **WHEN** a monthly billing period ends
- **THEN** an invoice is generated for the period
