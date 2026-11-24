# Change: Add two-factor authentication

## Why
Passwords alone are too weak for accounts with billing data.

## What Changes
- Add a second factor to the [login](../../specs/auth/user-auth/spec.md#user-login).
- Alert users of new sign-ins.

## Impact
- Affected specs: `auth/user-auth`, `notifications` (new)
