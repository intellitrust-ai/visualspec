# ADR 001 - Le sessioni sono cookie firmati dal server

- **Stato:** accettato
- **Data:** 2026-11-24
- **Soddisfa:** [accesso](../../openspec/specs/auth/spec.md#requirement-user-login), [scadenza](../../openspec/specs/auth/spec.md#session-expiry)

## Contesto

Gli utenti accedono come descritto dalla [capability](../../openspec/specs/auth/spec.md).

## Decisioni

### D1 - Un cookie firmato

La sessione è un cookie firmato. La change [add-2fa](../../openspec/changes/add-2fa/proposal.md) la estende.
Vedi anche le [note](../note.md).
