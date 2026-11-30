# ADR 013 - Il formato architecture-centric è il primo adattatore, senza cambiare comportamento

- **Stato:** ✅ accettato
- **Data:** 2026-11-21
- **Soddisfa:** [Req-21](../requirements/REQ-21-formato-architecture-centric.md)
- **Correlato:** [Req-1](../requirements/REQ-01-lettura-dei-requisiti.md), [Req-2](../requirements/REQ-02-lettura-delle-decisioni-architetturali.md), [Req-9](../requirements/REQ-09-riferimenti-incrociati.md), [Req-17](../requirements/REQ-17-cambiamenti.md)
- **Presuppone:** [ADR-1](./ADR-001-posizionamento-nodi-tramite-annotazioni.md), [ADR-6](./ADR-006-lettura-dei-documenti.md), [ADR-12](./ADR-012-formati-di-documentazione.md)

## Contesto

Il formato architecture-centric è quello di [format-archcentric.md](../format-archcentric.md), l'unico letto finora. La sua lettura è già
scritta, provata sui documenti di `spec/` (ADR-006 D5) e usata da progetti con un file di layout. ADR-012 introduce gli
adattatori, i ruoli e la composizione per categoria: questo formato deve diventare un adattatore come gli altri, senza
che chi lo usa se ne accorga (Requisito 21), e deve poter servire anche una sola categoria, ad esempio le decisioni
architetturali di un progetto che scrive le specifiche in OpenSpec.

Da decidere: come si sposta la lettura dietro l'interfaccia, come i suoi elementi si riconducono ai ruoli, quali file
rivendica per ciascuna categoria e come si riconosce.

## Decisioni

### D1. La lettura attuale si sposta dietro l'interfaccia, senza cambiare comportamento

La lettura, la risoluzione e le viste attuali diventano l'adattatore `architecture-centric`. Lo snapshot di `spec/`
(`fixtures.test.ts`) cambia solo per l'aggiunta di ruolo e tipo del formato a ogni elemento e relazione; le prove
end-to-end restano uguali. Le parti che servono anche ad altri formati (attributi, sezioni per nome, forme delle
decisioni di format-archcentric.md, sezione 4.4) passano nel kit comune (ADR-012 D1).

### D2. Ruoli e tipi del formato

| Elemento | Ruolo | Tipo del formato (it / en) |
|---|---|---|
| requisito | `requirement` | requisito / requirement |
| ADR | `record` | ADR / ADR |
| decisione | `decision` | decisione / decision |
| piano | `change` | piano / plan |

Ogni tipo noto di format-archcentric.md (sezione 6.3) ha il ruolo di relazione corrispondente, con un identificatore inglese
qualunque sinonimo si scriva: `Correlato` e `Related` sono `related`, `Presuppone` e `Depends on` sono `depends-on`, e
così via; i nomi non riconosciuti hanno il ruolo `related` e mantengono il loro nome come etichetta. La gerarchia dei requisiti e le decisioni di un ADR sono
`containment`, i riferimenti nel testo `citation`. Il formato non ha elementi con ruolo `group`: un requisito
padre è un requisito.

### D3. File rivendicati per categoria

| Categoria | File (format-archcentric.md, sezione 1) |
|---|---|
| specifiche | `requirements.md`, `requirements/REQ-N-*.md`, `plans/PLAN-N-*.md`, con i sinonimi delle cartelle |
| decisioni architetturali | `decisions.md`, `decisions/` (file `ADR-NNN-*.md` e `NNNN-*.md`), con i sinonimi delle cartelle |

Se l'adattatore serve una sola categoria, i file dell'altra non sono suoi: con OpenSpec per le specifiche, un
`requirements.md` nella cartella delle specifiche è un documento markdown come gli altri (Requisito 4.3). La cartella
delle specifiche resta quella di format-archcentric.md (sezione 1): `spec/`, oppure la cartella del progetto.

### D4. Riconoscimento

Il riconoscimento (ADR-012 D4) guarda i file della D3 nella cartella delle specifiche:

| Categoria | Certo | Possibile |
|---|---|---|
| specifiche | un file `REQ-N-*.md` o `PLAN-N-*.md`, oppure un `requirements.md` con almeno un titolo di requisito (format-archcentric.md, sezione 3.2) | |
| decisioni architetturali | un file `ADR-NNN-*.md`, un `decisions.md` con almeno un titolo di ADR (sezione 4.5), oppure un file `NNNN-*.md` con il blocco di attributi dopo il titolo (sezione 4.2) | file `NNNN-*.md` senza blocco di attributi |

Il blocco di attributi `- **Nome:** valore` è il segno che distingue un ADR di questo formato da uno MADR (front
matter YAML) o nello stile di Nygard (stato in una sezione `## Status`). Un progetto che usava l'applicazione prima
del Requisito 20 ha solo questo adattatore come candidata, certa o possibile, e si apre com'era, senza domande.

### D5. Identificatori e viste invariati

Identificatori (`Req-N`, `ADR-NNN`, `ADR-NNN/Dn`, `PLAN-N`, format-archcentric.md, sezione 5) e identificatori delle viste
(`requirements`, `Req-N`, `ADR-NNN`, `decisions`, `PLAN-N`, `plans`, `all`) non cambiano: il file di layout di un
progetto esistente vale così com'è (ADR-001). Gli altri adattatori usano identificatori che non hanno queste forme
(ADR-012 D3).

### D6. Riferimenti

Dentro i propri file l'adattatore riconosce i riferimenti come oggi (format-archcentric.md, sezione 6): link riconosciuti dal nome
del file, identificatori nel testo, relazioni tipizzate, sottoalberi `Req-N.*`. Un link verso un file rivendicato da
un altro adattatore si risolve con l'indice comune (ADR-012 D5): un ADR può avere
`- **Soddisfa:** [requisito](../openspec/specs/auth/spec.md#user-login)`. Gli identificatori nel testo restano limitati
agli elementi di questo formato.

## Conseguenze

- È la prima tappa di ADR-012: una rifattorizzazione verificata dallo snapshot e dalle prove end-to-end.
- I Requisiti 1, 2, 9 e 17 restano validi così come sono: descrivono la lettura di questo formato.
- Il client smette di dipendere da `ElementKind`: notazione, filtri e icone passano ai ruoli (ADR-012 D2).
- Il formato resta com'è: non si allarga per leggere gli ADR di MADR o nello stile di Nygard, che avranno, se
  serviranno, i propri adattatori (ADR-012 D4).
