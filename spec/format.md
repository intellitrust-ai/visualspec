# Formato dei documenti

Questo documento definisce il formato del documento dei requisiti e degli ADR letti da VisualSpec.
È rivolto a chi scrive i documenti; il comportamento dell'applicazione, compreso quello davanti a documenti non
conformi, è descritto in [requirements.md](./requirements.md).
Gli esempi completi sono nella [proposal](./proposal.md).

Versione del formato: 1.

## 1. Organizzazione dei file

In una cartella di progetto:
- il documento dei requisiti è un unico file `requirements.md`, nella cartella del progetto oppure nella sua
  sottocartella `spec/`;
- ogni ADR è un file distinto nella cartella `adr/` accanto a `requirements.md` (quindi di solito `spec/adr/`).
  Il nome del file inizia con il numero dell'ADR, in una di queste forme:
  - `ADR-NNN-descrizione.md`, ad esempio `ADR-001-autenticazione.md`;
  - `NNNN-descrizione.md`, ad esempio `0001-autenticazione.md`.

  Gli altri file della cartella `adr/` (es. un registro delle modifiche) non sono ADR: sono altri documenti
  markdown, come quelli del punto seguente.
- gli altri documenti markdown sono tutti i file `*.md` nella cartella di `requirements.md` e nelle sue
  sottocartelle, escluse quelle nascoste (il cui nome inizia con `.`). Possono contenere testo libero e diagrammi
  (sezione 2.1); oltre a questo, la loro struttura non è definita da questo documento.
- i file di diagramma sono i file `*.mermaid` nelle stesse cartelle. Ognuno contiene un diagramma in sintassi
  [Mermaid](https://mermaid.js.org/); il contenuto non è definito da questo documento.

```
progetto/
└── spec/
    ├── requirements.md
    ├── model.md
    ├── model/
    │   ├── analisi.mermaid
    │   └── design.mermaid
    └── adr/
        ├── ADR-001-autenticazione.md
        └── ADR-002-autenticazione-due-fattori.md
```

## 2. Regole comuni

### 2.1 Markdown

Tutti i documenti sono in markdown. Il contenuto dei blocchi di codice delimitati (```` ``` ````) e del codice inline
(`` `...` ``) non viene mai interpretato: titoli, attributi e riferimenti scritti lì sono solo testo.
Questo permette di riportare esempi del formato dentro i documenti stessi.

Un blocco di codice delimitato la cui info string è `mermaid` (```` ```mermaid ````) è un **diagramma**: in qualunque
documento markdown, compresi il documento dei requisiti e gli ADR, l'applicazione lo disegna e permette di
modificarlo. Anche il suo contenuto non viene interpretato come parte del formato.

### 2.2 Blocco di attributi

Requisiti e ADR possono avere un blocco di attributi, subito dopo il titolo dell'elemento. Ogni attributo inizia
una voce di elenco nella forma:

```markdown
- **Nome:** valore
```

Un valore lungo può continuare sulle righe successive, rientrate di almeno due spazi:

```markdown
- **Correlato:** [ADR-0018](./0018-ciclo-vita-organizzazione.md),
  [ADR-0013](./0013-superadmin-via-clerk-staff-org.md) (staff di piattaforma)
```

Il blocco termina alla prima riga che non è né un attributo né la continuazione di un attributo. Una riga vuota tra il blocco e il testo che segue è
facoltativa ma consigliata. I nomi degli attributi non distinguono tra maiuscole e minuscole e possono essere scritti
in italiano o in inglese.
Un valore può essere preceduto da un'emoji e scritto in grassetto: emoji e formattazione non contano per riconoscerlo.

### 2.3 Separatori nei titoli

Nei titoli di requisiti, ADR e decisioni, il separatore tra numero e titolo è uno tra `-`, `–`, `—`, `.` e `:`.
Le emoji e i marcatori tra il numero e il separatore o subito dopo il separatore (es. `### D8 🆕 — Titolo`,
`### D3 — 🔴 Titolo`) non fanno parte del numero.

### 2.4 Valori di stato

L'attributo `Stato` / `Status`, comune a requisiti e ADR, ha uno di questi valori:

| Valore | Sinonimi | Emoji consigliata |
|---|---|---|
| proposto | proposed, bozza, draft | 🟡 |
| accettato | accepted, deciso | ✅ |
| implementato | implemented | 🟢 |
| rifiutato | rejected | ❌ |
| deprecato | deprecated | ⚪ |
| superato | superseded | ⛔ |

Lo stato è la prima di queste parole che compare nel valore; il testo che segue (date, motivazioni, link) è un
commento. Ad esempio `✅ **Accettato** dal PO il 2026-10-27, da implementare` vale `accettato`.
`implementato` e `superato` hanno senso soprattutto per gli ADR.

## 3. Documento dei requisiti

### 3.1 Struttura

- Il documento inizia con un titolo di livello 1, il titolo del documento.
- Il testo tra il titolo di livello 1 e il primo requisito è un preambolo, che descrive il documento.
- Ogni requisito inizia con un titolo di livello 2 e comprende tutto il contenuto fino al titolo di livello 2
  successivo. I titoli di livello 3 o inferiore fanno parte del testo del requisito.
- I requisiti possono essere separati da righe orizzontali `---`.
- Ogni titolo di livello 2 deve essere un requisito: un titolo di livello 2 di altra forma non è un requisito.

### 3.2 Titolo di un requisito

```markdown
## Requisito N - Titolo
```

- La parola iniziale è `Requisito` oppure `Requirement`.
- `N` è un numero oppure una sequenza di numeri separati da punti: `1`, `1.2`, `3.1.4`.
- Il separatore tra numero e titolo è uno di quelli della sezione 2.3.
- Spazi in eccesso e un eventuale punto finale del titolo non contano.

### 3.3 Attributi e testo

Dopo il titolo c'è il blocco di attributi (sezione 2.2), poi il testo descrittivo in markdown libero.

| Attributo | Valori |
|---|---|
| `Priorità` / `Priority` | `alta`, `media`, `bassa` (`high`, `medium`, `low`) |
| `Stato` / `Status` | vedi sezione 2.4 |
| attributi di relazione | vedi sezione 6.3 |

Sono ammessi altri attributi con qualunque nome.

### 3.4 Identificatore e gerarchia

L'identificatore di un requisito è `Req-N`, dove `N` è il numero del titolo (es. `Req-1.2`). Non dipende dal titolo,
che può quindi cambiare senza effetti sui riferimenti. Ogni numero deve essere unico nel documento.

La numerazione definisce una gerarchia: il padre di un requisito è il requisito esistente con il prefisso di numero
più lungo. `1.2` è figlio di `1` anche se `1.1` non esiste.

### 3.5 Esempio

```markdown
# Requisiti

## Requisito 1 - Il sistema prevede l'accesso con autenticazione tramite credenziali
- **Priorità:** alta
- **Stato:** ✅ accettato

Il sistema deve permettere agli utenti di autenticarsi utilizzando credenziali valide.

---

## Requisito 1.2 - Il sistema deve garantire la sicurezza delle credenziali memorizzate
- **Priorità:** alta
- **Stato:** 🟡 proposto

Le credenziali memorizzate devono essere protette da accessi non autorizzati.
```

## 4. ADR

### 4.1 Titolo e identificatore

Ogni file ADR inizia con un unico titolo di livello 1, con o senza il numero dell'ADR:

```markdown
# ADR NNN - Titolo
# Titolo
```

- Il numero dell'ADR è quello del nome del file (sezione 1). Nel titolo è facoltativo; se c'è, deve coincidere.
- Tra `ADR` e il numero c'è uno spazio o un `-`; il separatore tra numero e titolo è uno di quelli della
  sezione 2.3.
- L'identificatore dell'ADR è `ADR-NNN`. Il numero è un valore numerico: `ADR-1`, `ADR 1`, `ADR-001` e `ADR-0001`
  indicano lo stesso ADR.

### 4.2 Attributi

Dopo il titolo può esserci il blocco di attributi (sezione 2.2).

| Attributo | Valori |
|---|---|
| `Stato` / `Status` | vedi sezione 2.4 |
| `Data` / `Date` | data della decisione, nella forma `AAAA-MM-GG` |
| `Decisore` / `Decider` | chi ha preso la decisione |
| attributi di relazione | vedi sezione 6.3 |

Sono ammessi altri attributi con qualunque nome.

### 4.3 Sezioni

Dopo gli attributi, l'ADR è diviso in sezioni di livello 2. Le sezioni con un significato definito sono:

| Sezione | Nomi ammessi |
|---|---|
| Contesto | `Contesto`, `Context` |
| Opzioni considerate | `Opzioni`, `Opzioni considerate`, `Alternative considerate`, `Alternative scartate`, `Alternativa scartata`, `Considered options`, `Alternatives` |
| Decisioni | `Decisione`, `Decisioni`, `Decision`, `Decisions` |
| Conseguenze | `Conseguenze`, `Consequences` |
| Addendum | qualunque titolo che inizia con `Addendum` |

- Il nome può essere preceduto da un numero (`## 1. Contesto`) e seguito da altro testo
  (`## Decisione (proposta, non ancora vincolante)`).
- Tutte le sezioni sono facoltative e possono comparire in qualunque ordine. Sono ammesse altre sezioni di livello 2
  con qualunque nome.
- Un addendum è una sezione aggiunta dopo l'accettazione dell'ADR, che lo aggiorna. Le decisioni nuove che introduce
  si scrivono come titoli `### Dn` (sezione 4.4) e **continuano la numerazione** dell'ADR: se l'ADR ha le decisioni
  da D1 a D7, il primo addendum inizia da D8.

### 4.4 Decisioni

Le decisioni di un ADR sono scritte in uno di questi quattro modi.

**Testo libero**: la sezione intera è un'unica decisione, con identificatore `D1`.

```markdown
## Decisione
Si utilizza l'autenticazione basata su token.
```

**Elenco numerato**: ogni voce di primo livello è una decisione; la voce `n.` ha identificatore `Dn`.

```markdown
## Decisioni
1. Il secondo fattore è un codice temporaneo (TOTP).
2. Il secondo fattore viene richiesto prima dell'emissione del token.
```

**Sottosezioni**: ogni titolo di livello 3 `### Dn - Titolo` (con uno dei separatori della sezione 2.3) è una
decisione con identificatore `Dn`, che comprende il testo fino al titolo successivo di livello 3 o superiore.
Le sottosezioni stanno nella sezione delle decisioni o in un addendum.

```markdown
## Decisioni

### D1. Il secondo fattore è un codice temporaneo (TOTP)
Il codice è generato da un'app di autenticazione.

### D2 - Il secondo fattore viene richiesto prima dell'emissione del token
La richiesta avviene dopo la verifica delle credenziali.
```

**Sezioni**: ogni titolo di livello 2 `## Dn - Titolo` è una decisione, che comprende il testo fino al titolo di
livello 2 successivo. In questo caso la sezione delle decisioni non serve.

```markdown
## Contesto
...

## D1 — La linea `5.0.0-beta.x`, pinnata esatta
...

## D2 — Corpo e step sono due mondi
...
```

Regole comuni:
- se l'ADR contiene titoli `Dn` (di livello 2 o 3), le decisioni sono solo quelle; altrimenti valgono l'elenco
  numerato o il testo libero della sezione delle decisioni;
- un ADR senza decisioni riconoscibili è comunque un ADR, ma non ha un elenco di decisioni;
- gli identificatori delle decisioni sono unici nell'intero ADR, addendum compresi;
- l'identificatore completo di una decisione è `ADR-NNN/Dn` (es. `ADR-002/D1`).

## 5. Riepilogo degli identificatori

| Elemento | Identificatore | Esempio |
|---|---|---|
| Requisito | `Req-N` | `Req-1.2` |
| ADR | `ADR-NNN` | `ADR-001` |
| Decisione | `ADR-NNN/Dn` | `ADR-002/D1` |

Gli identificatori derivano solo dai numeri: rinumerare un elemento ne cambia l'identificatore, cambiarne il titolo no.

## 6. Riferimenti

Un riferimento collega l'elemento in cui è scritto (requisito, ADR o decisione) a un altro elemento. Sono ammessi
riferimenti in entrambe le direzioni tra qualunque coppia di elementi.

### 6.1 Link markdown

```markdown
[Req-5](../requirements.md#req-5)
[ADR-1](./ADR-001-autenticazione.md)
[ADR-1 D2](./ADR-001-autenticazione.md#d2)
```

- Conta solo la destinazione del link: il testo del link non viene interpretato.
- Un link al file dei requisiti con ancora `#req-N` indica il requisito `Req-N`.
- Un link al file di un ADR indica l'ADR; con ancora `#dn` indica la sua decisione `Dn`.
- Il file di destinazione è riconosciuto dal nome, non dal percorso relativo.
- Le ancore sono identificatori logici, non le ancore che i visualizzatori markdown generano dai titoli: in un
  visualizzatore markdown il link apre il file giusto, ma non salta all'elemento.

### 6.2 Identificatori nel testo

Senza distinzione tra maiuscole e minuscole:

| Forma | Indica |
|---|---|
| `Req-N`, `Requisito N`, `Requirement N` | il requisito `Req-N` |
| `ADR-NNN`, `ADR NNN` | l'ADR |
| `ADR-NNN/Dn`, `ADR-NNN Dn` | la decisione `Dn` di quell'ADR |
| `Dn` | la decisione `Dn` dello stesso ADR (solo all'interno di un ADR) |

`Dn` da solo indica **sempre** una decisione dello stesso ADR. Per una decisione di un altro ADR va scritto
l'identificatore completo, anche subito dopo un link: si scrive `ADR-0034 D18`, non `[ADR-0034](./0034-...md) D18`.
Un elenco dopo un identificatore non estende l'ADR: in `ADR-0034 D10, D17` solo D10 è dell'ADR-0034, mentre D17 è
dello stesso ADR. Si scrive `ADR-0034 D10, ADR-0034 D17`.
Per citare un `Dn` che non è una decisione di un ADR (es. la decisione di un piano), lo si scrive come codice inline:
`` `D11` del piano`` non è un riferimento. Allo stesso modo un numero di ADR scritto come codice inline
(`` `0016` ``) non è un riferimento (sezione 2.1).

Le forme al plurale ("Requisiti 1.1 e 1.2") non sono riconosciute: scrivere un identificatore per ogni elemento
("Requisito 1.1 e Requisito 1.2").
Un elemento che cita se stesso non crea un riferimento.

### 6.3 Relazioni tipizzate

Un attributo il cui valore contiene uno o più riferimenti è un attributo di relazione: il nome dell'attributo è il tipo
della relazione, dall'elemento che contiene l'attributo verso gli elementi citati. Più riferimenti si separano con
virgole; l'eventuale testo intorno ai riferimenti non conta.

```markdown
- **Correlato:** [Req-1](../requirements.md#req-1), [Req-1.2](../requirements.md#req-1.2)
- **Presuppone:** [ADR-1](./ADR-001-autenticazione.md)
```

Tipi con significato definito:

| Italiano | Inglese | Significato |
|---|---|---|
| `Correlato` | `Related` | relazione generica tra due elementi |
| `Presuppone` | `Depends on` | l'elemento dipende da quello citato |
| `Soddisfa` | `Satisfies` | l'ADR o la decisione realizza il requisito citato |
| `Deriva da` | `Derives from`, `Derived from` | il requisito è ricavato da quello citato |
| `Raffina` | `Refines` | l'elemento precisa quello citato, senza aggiungere nuove richieste |
| `Sostituisce`, `Supera` | `Supersedes`, `Supersede` | l'ADR sostituisce quello citato, che diventa superato |
| `Sostituito da`, `Superato da`, `Superata da` | `Superseded by` | l'ADR è sostituito da quello citato, ed è superato |

È ammesso qualunque altro nome: la relazione prende quel nome (es. `Implementa`, `Superato in parte da`). Solo le relazioni della tabella rendono superato un ADR.

Un attributo di relazione vale solo nel blocco di attributi: un testo in grassetto come `**Presuppone:**` scritto
altrove non è un attributo. I riferimenti scritti nel testo, fuori dagli attributi, sono citazioni: relazioni senza
tipo.
