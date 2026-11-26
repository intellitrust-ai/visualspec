# Proposal

## Contesto

Nell'ambito dello sviluppo del software, uno dei processi che si seguono prevede:
- la definizione dei requisiti -> requirements.md
- la costruzione di un modello concettuale (analisi) -> diagrammi *.mermaid
- una serie di decisioni architetturali (ADR) -> spec/adr/*.md
- l'evoluzione del modello per incorporare le decisioni (design) -> diagrammi *.mermaid
- un piano di implementazione -> spec/plans/PLAN-N-*.md

Realizzato il software, ogni cambiamento successivo si sviluppa in un branch, con le sue modifiche ai requisiti e
alle decisioni e il suo piano di implementazione.

I requisiti e gli ADR sono documenti divisi per elementi, mentre il modello è formato da uno o più diagrammi.

Il documento dei requisiti è scritto in linguaggio naturale, e di solito è molto lungo.
È diviso in elementi, ognuno dei quali è un requisito con un identificatore, un titolo, una serie di attributi
(es. priorità, stato) e un testo descrittivo.

Ogni ADR è un documento distinto che descrive una o più decisioni architetturali, con un titolo, il contesto,
le opzioni considerate, le decisioni prese e le loro conseguenze.

Requisiti e ADR si citano a vicenda: un ADR dice a quali requisiti risponde o da quali altri ADR dipende, una decisione
cita altre decisioni, e così via.

Il formato preciso dei documenti è definito in [format-archcentric.md](./format-archcentric.md). Seguono alcuni esempi indicativi.

### Esempio di documento dei requisiti

File `spec/requirements.md`:

```markdown
# Requisiti

## Requisito 1 - Il sistema prevede l'accesso con autenticazione tramite credenziali
- **Priorità:** alta
- **Stato:** ✅ accettato

Il sistema deve permettere agli utenti di autenticarsi utilizzando credenziali valide.
Il sistema deve verificare le credenziali e consentire l'accesso solo se sono corrette.
In caso di credenziali errate, il sistema deve mostrare un messaggio di errore appropriato.
Il sistema deve supportare il recupero delle credenziali.

---

## Requisito 1.2 - Il sistema deve garantire la sicurezza delle credenziali memorizzate
- **Priorità:** alta
- **Stato:** 🟡 proposto

Il sistema deve garantire che le credenziali memorizzate siano protette da accessi non autorizzati e che siano
utilizzate solo per scopi legittimi.

---

## Requisito 2 - Il sistema deve fornire un'interfaccia utente intuitiva
- **Priorità:** media
- **Stato:** ✅ accettato

Il sistema deve avere un'interfaccia utente chiara e facile da usare, con navigazione intuitiva e accesso rapido alle
funzionalità principali.
```

### Esempio di ADR con una sola decisione

File `spec/adr/ADR-001-autenticazione.md`:

```markdown
# ADR 001 - L'autenticazione degli utenti è basata su token

- **Stato:** ✅ accettato
- **Data:** 2026-09-01
- **Correlato:** [Req-1](../requirements.md#req-1), [Req-1.2](../requirements.md#req-1.2)

## Contesto
Il sistema deve garantire l'autenticazione degli utenti in modo sicuro ed efficiente.

## Opzioni considerate
**Autenticazione basata su token**: consente agli utenti di accedere al sistema senza dover inserire le credenziali
ogni volta. Tuttavia, può essere vulnerabile ad attacchi di tipo "man-in-the-middle" se non implementata correttamente.

**Autenticazione basata su sessione**: consente agli utenti di accedere al sistema tramite una sessione temporanea.
Tuttavia, può essere vulnerabile ad attacchi di tipo "session hijacking" se non implementata correttamente.

**Autenticazione basata su OAuth**: consente agli utenti di accedere al sistema tramite un provider di identità
esterno, come Google o Facebook. Tuttavia, può essere complessa da implementare.

## Decisione
Dopo aver valutato le opzioni, si è deciso di utilizzare l'autenticazione basata su token come meccanismo principale
di autenticazione, in quanto offre un buon equilibrio tra funzionalità, scalabilità, sicurezza ed efficienza.

## Conseguenze
- Gli utenti possono accedere al sistema senza dover inserire le credenziali ogni volta.
- Il sistema deve essere protetto da attacchi di tipo "man-in-the-middle" e "session hijacking".
```

### Esempio di ADR con più decisioni

Quando un ADR è corposo, la sezione delle decisioni è divisa in decisioni numerate, sotto forma di elenco numerato
oppure di sottosezioni `### Dn`. Una decisione dello stesso ADR si cita come `D1`, una decisione di un altro ADR come
`ADR-001/D1`.

File `spec/adr/ADR-002-autenticazione-due-fattori.md`, con le decisioni in un elenco numerato:

```markdown
# ADR 002 - Il sistema supporta l'autenticazione a due fattori

- **Stato:** 🟡 proposto
- **Presuppone:** [ADR-1](./ADR-001-autenticazione.md)
- **Correlato:** [Req-1.2](../requirements.md#req-1.2)

## Contesto
Il sistema deve supportare l'autenticazione a due fattori per aumentare la sicurezza degli utenti.

## Decisioni
1. Il secondo fattore è un codice temporaneo (TOTP) generato da un'app di autenticazione.
2. Il secondo fattore viene richiesto dopo la verifica delle credenziali e prima dell'emissione del token.
3. Gli utenti possono generare codici di recupero da usare se perdono l'accesso all'app (vedi D1).

## Conseguenze
- Il flusso di accesso diventa più lungo per gli utenti che attivano il secondo fattore.
```

La stessa sezione, divisa in sottosezioni:

```markdown
## Decisioni

### D1. Il secondo fattore è un codice temporaneo (TOTP)
Il codice è generato da un'app di autenticazione.

### D2 - Il secondo fattore viene richiesto prima dell'emissione del token
La richiesta avviene dopo la verifica delle credenziali, come previsto da ADR-001/D1.

### D3. Gli utenti possono generare codici di recupero
I codici servono se l'utente perde l'accesso all'app (vedi D1).
```

## Problema

I documenti dei requisiti e gli ADR sono di solito molto lunghi, e la loro lettura è difficile.
Inoltre, i requisiti e gli ADR sono divisi in elementi, ma non c'è un modo semplice per navigare tra gli elementi e
trovare le informazioni necessarie.

## Soluzione

Si propone di creare un tool che permetta di navigare tra i requisiti e gli ADR in modo semplice e intuitivo.
Questo tool leggerà i documenti requirements.md e spec/adr/*.md, e li presenterà in un'interfaccia web,
in maniera visuale come fa ad esempio il tool di visualizzazione dei modelli SysML che sono orientati ai requisiti.
Se ci sono rimandi tra requisiti e ADR, il tool li mostrerà in maniera chiara, con link e riferimenti incrociati.
Inoltre, il tool permetterà di visualizzare le relazioni tra i requisiti e gli ADR, in modo da facilitare la comprensione
del contesto e delle decisioni prese.
Il tool permetterà anche di visualizzare e modificare il modello, con i suoi diagrammi UML o SysML (file .mermaid),
così che requisiti, decisioni e modello siano consultabili nello stesso strumento.
