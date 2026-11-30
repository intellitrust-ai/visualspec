# Il formato architecture-centric

Questo documento definisce il **formato architecture-centric**: il formato dei requisiti, degli ADR e dei piani nato
con VisualSpec, che mette al centro le decisioni architetturali e il loro legame con i requisiti (Requisito 21).
È rivolto a chi scrive i documenti; il comportamento dell'applicazione, compreso quello davanti a documenti non
conformi, è descritto nei [requisiti](./requirements/).
Gli esempi completi sono nella [proposal](./proposal.md).

VisualSpec legge anche altri formati di documentazione (Requisito 20), ad esempio OpenSpec (Requisito 22); ognuno è
descritto da un documento a parte, non da questo. Un progetto può usare il formato architecture-centric per tutti i
suoi documenti, oppure solo per le decisioni architetturali (gli ADR), con le specifiche scritte in un altro formato
(sezione 1).

Versione del formato: 1.

## 1. Organizzazione dei file

I documenti stanno nella **cartella delle specifiche**: la sottocartella `spec/` del progetto, oppure la cartella del
progetto stessa se `spec/` non esiste. Le posizioni che seguono sono relative a questa cartella.

**Requisiti**, in una o in entrambe queste forme:
- un unico file `requirements.md`, con tutti i requisiti (sezione 3);
- una cartella `requirements/` con un file per ogni requisito insieme ai suoi figli, il cui nome inizia con
  l'identificatore del requisito: `REQ-N-descrizione.md`, ad esempio `REQ-1-autenticazione.md`, che contiene anche
  `Req-1.1`, `Req-1.2` e così via (sezione 3.6).

**ADR**, in una o più di queste forme:
- un unico file `decisions.md`, con tutti gli ADR (sezione 4.5);
- una cartella `decisions/` con un file per ADR, il cui nome inizia con il numero dell'ADR in una di
  queste forme:
  - `ADR-NNN-descrizione.md`, ad esempio `ADR-001-autenticazione.md`;
  - `NNNN-descrizione.md`, ad esempio `0001-autenticazione.md`.

Le forme si possono usare insieme, ad esempio durante il passaggio da un file unico a una cartella: i requisiti e gli
ADR di tutte le forme presenti vengono letti insieme.

**Piani**: una cartella `plans/` con un file per piano, il cui nome inizia con l'identificatore del piano:
`PLAN-N-descrizione.md`, ad esempio `PLAN-1-prima-versione.md` (sezione 7).

Le cartelle dei requisiti, degli ADR e dei piani si possono chiamare anche in altri modi:

| Cartella | Altri nomi |
|---|---|
| `requirements/` | `analysis/`, `intents/` |
| `decisions/` | `design/`, `adr/` |
| `plans/` | `implementation/`, `tasks/` |

I nomi delle cartelle non distinguono maiuscole e minuscole. In questo documento e nei requisiti, `requirements/`,
`decisions/` e `plans/` indicano anche le cartelle con gli altri nomi.

**Uso per una sola categoria.** Requisiti e piani formano la categoria delle *specifiche*, gli ADR quella delle
*decisioni architetturali* (Requisito 20.2). Se il progetto scrive le specifiche in un altro formato, di questo documento valgono solo le parti
sugli ADR: i file `requirements.md`, `requirements/` e `plans/` della cartella delle specifiche, se ci sono, sono altri
documenti markdown. Lo stesso vale, al contrario, se le decisioni architetturali sono scritte in un altro formato.

**Altri documenti markdown**: tutti gli altri file `*.md` della cartella delle specifiche e delle sue sottocartelle,
escluse quelle nascoste (il cui nome inizia con `.`) e le cartelle `node_modules`, che contengono le dipendenze di un
progetto e non i suoi documenti. Lo sono anche i file delle cartelle `requirements/`,
`decisions/` e `plans/` il cui nome non inizia con un identificatore, ad esempio un `model.md` con il modello di analisi
o un registro delle modifiche. Possono contenere testo libero e diagrammi (sezione 2.1); oltre a questo, la loro
struttura non è definita da questo documento.

**File di diagramma**: i file `*.mermaid` nelle stesse cartelle. Ognuno contiene un diagramma in sintassi
[Mermaid](https://mermaid.js.org/); il contenuto non è definito da questo documento.

Due esempi:

```
progetto/                                progetto/
└── spec/                                └── spec/
    ├── requirements.md                      ├── requirements/
    ├── model.md                             │   ├── REQ-1-autenticazione.md
    ├── model/                               │   ├── REQ-2-ricerca.md
    │   ├── analisi.mermaid                  │   ├── model.md
    │   └── design.mermaid                   │   └── dominio.mermaid
    ├── adr/                                 ├── decisions.md
    │   ├── ADR-001-autenticazione.md        ├── decisions/
    │   └── ADR-002-due-fattori.md           │   └── model.md
    └── plans/                               └── plans/
        └── PLAN-1-prima-versione.md             ├── PLAN-1-prima-versione.md
                                                 └── PLAN-2-ricerca-avanzata.md
```

## 2. Regole comuni

### 2.1 Markdown

Tutti i documenti sono in markdown. Il contenuto dei blocchi di codice delimitati (```` ``` ````) e del codice inline
(`` `...` ``) non viene mai interpretato: titoli, attributi e riferimenti scritti lì sono solo testo.
Questo permette di riportare esempi del formato dentro i documenti stessi.

Un blocco di codice delimitato la cui info string è `mermaid` (```` ```mermaid ````) è un **diagramma**: in qualunque
documento markdown, compresi i documenti dei requisiti e degli ADR, l'applicazione lo disegna e permette di
modificarlo. Anche il suo contenuto non viene interpretato come parte del formato.

Nel testo si può usare un piccolo insieme di tag HTML, tra quelli che ammette anche GitHub:
- a capo e stile: `<br>`, `<b>`, `<strong>`, `<i>`, `<em>`, `<sub>`, `<sup>`, `<ins>`, `<del>`, `<s>`;
- sezioni a scomparsa: `<details>` (con `open`) e `<summary>`;
- tabelle: `<table>`, `<caption>`, `<thead>`, `<tbody>`, `<tfoot>`, `<tr>`, `<th>` e `<td>` (con `colspan`,
  `rowspan` e `align`);
- elenchi: `<ul>`, `<ol>` (con `start`) e `<li>`.

Gli altri attributi vengono tolti; gli altri tag, i tag scritti in modo non valido, le chiusure senza apertura e un
`<li>` fuori da `<ul>` o `<ol>` sono mostrati come testo. I commenti (`<!-- ... -->`) non vengono mostrati, nemmeno
nel valore di un attributo.

Un tag usato dentro una riga (`Req-1<br>Req-2`, `H<sub>2</sub>O`) lascia il resto della riga in markdown: i
riferimenti che contiene restano riferimenti. Una riga che **inizia** con uno dei tag di blocco (`<details>`,
`<summary>`, `<table>`, `<tr>`, `<td>`, `<ul>`, `<li>`...) apre invece un blocco HTML, che arriva fino alla prima riga
vuota: il testo al suo interno non è markdown, quindi niente formattazione e niente riferimenti. Per scrivere markdown
dentro un tag di blocco si lascia una riga vuota dopo il tag di apertura e una prima di quello di chiusura, come su
GitHub:

```markdown
<details>
<summary>Dettagli</summary>

Questa decisione dipende da Req-2.

</details>
```

### 2.2 Blocco di attributi

Requisiti, ADR, piani e decisioni scritte come titolo (sezione 4.4) possono avere un blocco di attributi, subito
dopo il titolo dell'elemento. Ogni attributo inizia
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

L'attributo `Stato` / `Status`, comune a requisiti, ADR e piani, ha uno di questi valori:

| Valore | Sinonimi | Emoji consigliata |
|---|---|---|
| proposto | proposed, bozza, draft | 🟡 |
| accettato | accepted, deciso | ✅ |
| in corso | in progress | 🔵 |
| implementato | implemented, completato, completed, done | 🟢 |
| rifiutato | rejected | ❌ |
| deprecato | deprecated | ⚪ |
| superato | superseded | ⛔ |

Lo stato è la prima di queste parole che compare nel valore; il testo che segue (date, motivazioni, link) è un
commento. Ad esempio `✅ **Accettato** dal PO il 2026-10-27, da implementare` vale `accettato`.
`in corso` indica un elemento in lavorazione, ad esempio un piano di cui si sta realizzando una parte.
Se lo stato è `superato`, i riferimenti scritti nel valore indicano gli elementi che sostituiscono quello che ha
l'attributo, come una relazione `Sostituito da` (sezione 6.3): ad esempio
`⛔ Superato il 2026-10-27 da [ADR-0034](./0034-fatturazione.md)`.

## 3. Requisiti

I requisiti si scrivono tutti in un unico file `requirements.md` (sezioni da 3.1 a 3.5), oppure uno per file
nella cartella `requirements/` (sezione 3.6). Identificatori e gerarchia sono gli stessi nelle due forme.

### 3.1 Struttura del file unico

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
che può quindi cambiare senza effetti sui riferimenti. Ogni numero deve essere unico nel progetto, anche tra file e
forme diverse.

Ogni parte del numero è un valore numerico: `1.2`, `01.02` e `001.2` sono lo stesso numero, quindi `Req-1.2`,
`REQ-01.02` e `Requisito 1.2` indicano lo stesso requisito.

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

### 3.6 Un file per requisito, con i suoi figli

Nella cartella `requirements/` ogni file `REQ-N-descrizione.md` contiene il requisito `Req-N` e i suoi figli, a
qualunque profondità (`Req-N.1`, `Req-N.2`, `Req-N.2.1`, ...). È lo stesso rapporto che c'è tra un ADR e le sue
decisioni: i figli di un requisito vivono nel file del padre.
- Il numero del requisito principale è quello del nome del file (`REQ-1-...` è `Req-1`); `REQ` può essere scritto
  anche `Req` o `req`.
- Il file inizia con un unico titolo di livello 1, il titolo del requisito principale, con o senza il numero:
  `# Requisito N - Titolo` oppure `# Titolo`. Se il numero c'è, deve coincidere con quello del nome del file.
- Seguono il blocco di attributi e il testo del requisito principale (sezione 3.3).
- Ogni figlio inizia con un titolo di livello 2 nella forma della sezione 3.2 (`## Requisito N.1 - Titolo`) e
  comprende tutto il contenuto fino al titolo di livello 2 successivo, con il suo blocco di attributi e il suo testo.
  Come nel file unico, ogni titolo di livello 2 deve essere un requisito, e i titoli di livello 3 o inferiore fanno
  parte del testo.
- Il numero di ogni figlio deve iniziare con il numero del requisito principale: in `REQ-1-...md` non può stare
  `Req-2.1`.

La gerarchia si ricava dai numeri come nel file unico (sezione 3.4).

```markdown
# Requisito 1 - Il sistema prevede l'accesso con autenticazione tramite credenziali
- **Priorità:** alta
- **Stato:** ✅ accettato

Il sistema deve permettere agli utenti di autenticarsi utilizzando credenziali valide.

## Requisito 1.1 - Il sistema blocca l'accesso dopo ripetuti tentativi falliti
- **Priorità:** media
- **Stato:** 🟡 proposto

Dopo cinque tentativi falliti l'accesso resta bloccato per quindici minuti.

## Requisito 1.2 - Il sistema deve garantire la sicurezza delle credenziali memorizzate
- **Priorità:** alta
- **Stato:** 🟡 proposto

Le credenziali memorizzate devono essere protette da accessi non autorizzati.
```

## 4. ADR

Gli ADR si scrivono uno per file nella cartella `decisions/` (sezioni da 4.1 a 4.4), oppure tutti in un unico
file `decisions.md` (sezione 4.5).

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
L'elenco può essere interrotto da altro contenuto, ad esempio un blocco di codice non rientrato: un elenco numerato
successivo nella stessa sezione continua le decisioni se la sua prima voce riprende la numerazione (dopo `2.` viene
`3.`); un elenco che non la riprende non contiene decisioni.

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
- se l'ADR contiene titoli `Dn` fuori dagli addendum, le decisioni sono solo quelle; altrimenti valgono l'elenco
  numerato o il testo libero della sezione delle decisioni, più le decisioni degli addendum;
- un ADR senza decisioni riconoscibili è comunque un ADR, ma non ha un elenco di decisioni;
- gli identificatori delle decisioni sono unici nell'intero ADR, addendum compresi;
- una decisione scritta come titolo (sottosezione o sezione) può avere, subito dopo il titolo, un blocco di attributi
  (sezione 2.2), ad esempio con le relazioni della decisione (`- **Soddisfa:** [Req-1](...)`); le decisioni scritte
  come voce di elenco o come testo libero non hanno attributi;
- l'identificatore completo di una decisione è `ADR-NNN/Dn` (es. `ADR-002/D1`).

### 4.5 Tutti gli ADR in un unico file

Il file `decisions.md` è organizzato come il file unico dei requisiti (sezione 3.1):
- inizia con un titolo di livello 1, il titolo del documento, seguito da un eventuale preambolo;
- ogni ADR inizia con un titolo di livello 2 e comprende tutto il contenuto fino al titolo di livello 2 successivo.
  Ogni titolo di livello 2 deve essere un ADR;
- il titolo di un ADR contiene sempre il numero, perché non c'è un nome di file da cui ricavarlo:
  `## ADR NNN - Titolo` (con le regole della sezione 4.1 su `ADR`, numero e separatore);
- gli ADR possono essere separati da righe orizzontali `---`.

Dentro un ADR valgono le sezioni 4.2, 4.3 e 4.4 con **tutti i titoli abbassati di un livello**: le sezioni sono
titoli di livello 3 (`### Contesto`, `### Decisioni`), le decisioni scritte come sottosezioni sono titoli di livello 4
(`#### D1 - ...`) e quelle scritte come sezioni sono titoli di livello 3 (`### D1 - ...`).

```markdown
# Decisioni architetturali

## ADR 001 - Autenticazione tramite token
- **Stato:** ✅ accettato
- **Soddisfa:** [Req-1](./requirements.md#req-1)

### Contesto
Il sistema deve autenticare gli utenti (Requisito 1).

### Decisioni

#### D1. Si usa l'autenticazione basata su token
I token hanno una scadenza breve.

---

## ADR 002 - Autenticazione a due fattori
- **Stato:** 🟡 proposto
- **Presuppone:** [ADR-1](#adr-1)

### Decisione
Si aggiunge un secondo fattore dopo la verifica delle credenziali (ADR-001 D1).
```

## 5. Riepilogo degli identificatori

| Elemento | Identificatore | Esempio |
|---|---|---|
| Requisito | `Req-N` | `Req-1.2` |
| ADR | `ADR-NNN` | `ADR-001` |
| Decisione | `ADR-NNN/Dn` | `ADR-002/D1` |
| Piano | `PLAN-N` | `PLAN-1` |

Gli identificatori derivano solo dai numeri: rinumerare un elemento ne cambia l'identificatore, cambiarne il titolo no.

## 6. Riferimenti

Un riferimento collega l'elemento in cui è scritto (requisito, ADR, decisione o piano) a un altro elemento. Sono ammessi
riferimenti in entrambe le direzioni tra qualunque coppia di elementi.

### 6.1 Link markdown

```markdown
[Req-5](../requirements.md#req-5)
[Req-5](../requirements/REQ-05-ricerca.md)
[Req-5.2](../requirements/REQ-05-ricerca.md#req-5.2)
[ADR-1](./ADR-001-autenticazione.md)
[ADR-1 D2](./ADR-001-autenticazione.md#d2)
[ADR-1](../decisions.md#adr-1)
[ADR-1 D2](../decisions.md#adr-1-d2)
```

- Conta solo la destinazione del link: il testo del link non viene interpretato.
- Un link a `requirements.md` con ancora `#req-N` indica il requisito `Req-N`.
- Un link al file di un requisito (`REQ-N-...md`) indica il suo requisito principale; con ancora `#req-N.x` indica
  il requisito figlio `Req-N.x` scritto in quel file.
- Un link al file di un ADR indica l'ADR; con ancora `#dn` indica la sua decisione `Dn`. Un file nella forma
  `ADR-NNN-...md` è un ADR ovunque si trovi; un file nella forma `NNNN-...md` è un ADR solo se sta in una cartella
  `decisions/` (o con uno dei suoi altri nomi, sezione 1), ricavata dal percorso del link a partire dal file in cui è scritto: `./0018-...md` scritto in
  un ADR di `adr/`, oppure `../adr/0018-...md`. Un link a `../docs/01-introduzione.md` non è un riferimento.
- Un link a `decisions.md` con ancora `#adr-NNN` indica l'ADR; con ancora `#adr-NNN-dn` la sua decisione `Dn`.
- Un link al file di un piano (`PLAN-N-...md`) indica il piano.
- Un link con la sola ancora (`#req-N`, `#adr-NNN`, `#adr-NNN-dn`, `#dn`) si riferisce al file in cui è scritto; in
  `decisions.md`, `#dn` indica la decisione `Dn` dell'ADR in cui è scritto il link.
- Il file di destinazione è riconosciuto dal nome, non dal percorso relativo; del percorso conta solo la cartella
  che contiene i file di ADR nella forma `NNNN-...md`.
- Un link a un documento di un altro formato usato nel progetto (Requisito 20.4) è riconosciuto dal percorso
  relativo, e l'ancora ha il significato che le dà quel formato: ad esempio
  `[accesso](../../openspec/specs/auth/spec.md#user-login)` indica il requisito `User login` di OpenSpec. È l'unica
  forma di riferimento verso un altro formato: gli identificatori nel testo (sezione 6.2) indicano solo elementi di
  questo formato.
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
| `PLAN-N`, `Piano N`, `Plan N` | il piano `PLAN-N` |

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

Fanno eccezione gli attributi con un valore riconosciuto, `Stato`, `Priorità` e `Data` (e i loro nomi inglesi), che
non sono mai attributi di relazione. I riferimenti nel valore dello stato sono relazioni `Sostituito da` se lo stato è
`superato` (sezione 2.4); negli altri casi, come quelli scritti nella priorità o nella data, sono citazioni.

```markdown
- **Correlato:** [Req-1](../requirements.md#req-1), [Req-1.2](../requirements.md#req-1.2)
- **Presuppone:** [ADR-1](./ADR-001-autenticazione.md)
```

**Un requisito con tutti i suoi discendenti.** In un attributo di relazione, `Req-N.*` indica il requisito `Req-N`
e tutti i suoi discendenti, a qualunque profondità (`Req-N.1`, `Req-N.2`, `Req-N.2.1`, ...): la relazione vale per
ciascuno di essi. I discendenti sono quelli che esistono al momento della lettura, quindi un figlio aggiunto in
seguito è compreso senza modificare l'attributo.

```markdown
- **Realizza:** Req-4.*, [ADR-4](../adr/ADR-004-diagrammi.md)
```

- La forma è solo testuale (`Req-N.*`, senza distinzione tra maiuscole e minuscole): un link indica sempre un singolo
  elemento (sezione 6.1).
- Vale solo negli attributi di relazione. Nel testo, fuori dagli attributi, `Req-4.*` è una citazione del solo
  `Req-4`.
- Se `Req-N` non esiste il riferimento non è risolto, anche se esistono requisiti con numeri che iniziano per `N`.
- Consiglio: con più sottoalberi nello stesso valore, scrivere l'asterisco come `\*` (`Req-1.\*, Req-2.\*`). Per il
  markdown due `*` nella stessa riga possono aprire e chiudere un corsivo: VisualSpec riconosce comunque i sottoalberi,
  ma un visualizzatore markdown mostrerebbe il testo tra i due asterischi in corsivo e senza gli asterischi.

Tipi con significato definito:

| Italiano | Inglese | Significato |
|---|---|---|
| `Correlato` | `Related` | relazione generica tra due elementi |
| `Presuppone` | `Depends on` | l'elemento dipende da quello citato |
| `Soddisfa` | `Satisfies` | l'ADR o la decisione realizza il requisito citato |
| `Realizza` | `Implements` | il piano realizza i requisiti, gli ADR e le decisioni citati |
| `Deriva da` | `Derives from`, `Derived from` | il requisito è ricavato da quello citato |
| `Raffina` | `Refines` | l'elemento precisa quello citato, senza aggiungere nuove richieste |
| `Sostituisce`, `Supera` | `Supersedes`, `Supersede` | l'ADR sostituisce quello citato, che diventa superato |
| `Sostituito da`, `Superato da`, `Superata da` | `Superseded by` | l'ADR è sostituito da quello citato, ed è superato |

È ammesso qualunque altro nome: la relazione prende quel nome (es. `Implementa`, `Superato in parte da`). Solo le relazioni della tabella rendono superato un ADR.

Un attributo di relazione vale solo nel blocco di attributi: un testo in grassetto come `**Presuppone:**` scritto
altrove non è un attributo. I riferimenti scritti nel testo, fuori dagli attributi, sono citazioni: relazioni senza
tipo.

## 7. Piani

Un piano descrive come realizzare una parte del software: la prima versione, oppure un cambiamento successivo, che
si sviluppa in un branch con le sue modifiche a requisiti e ADR e il suo piano.

### 7.1 File e titolo

Ogni piano è un file `PLAN-N-descrizione.md` nella cartella `plans/` (sezione 1).
- Il numero del piano è quello del nome del file (`PLAN-1-...` è `PLAN-1`); `PLAN` può essere scritto anche `Plan` o
  `plan`. Il numero è un valore numerico: `PLAN-1` e `PLAN-001` indicano lo stesso piano.
- Il file inizia con un unico titolo di livello 1, con o senza il numero: `# PLAN N - Titolo` oppure `# Titolo`. Se il
  numero c'è, deve coincidere con quello del nome del file. Tra `PLAN` e il numero c'è uno spazio o un `-`, e il
  separatore tra numero e titolo è uno di quelli della sezione 2.3.

### 7.2 Intestazione

Dopo il titolo c'è il blocco di attributi (sezione 2.2), che riporta i requisiti e le decisioni coinvolti.

| Attributo | Valori |
|---|---|
| `Stato` / `Status` | vedi sezione 2.4 |
| `Data` / `Date` | data del piano, nella forma `AAAA-MM-GG` |
| `Branch` | facoltativo: il branch in cui si sviluppa il cambiamento |
| `Realizza` / `Implements` | i requisiti, gli ADR e le decisioni che il piano realizza (sezione 6.3) |
| altri attributi di relazione | vedi sezione 6.3, ad esempio `Presuppone` per un piano che dipende da un altro |

Sono ammessi altri attributi con qualunque nome.

### 7.3 Contenuto

Dopo l'intestazione il contenuto è libero: le sue sezioni non hanno un significato definito e non sono elementi. I
riferimenti scritti nel testo sono citazioni del piano (sezione 6.2).

```markdown
# PLAN 2 - Ricerca avanzata
- **Stato:** 🔵 in corso
- **Data:** 2026-12-01
- **Branch:** feature/ricerca-avanzata
- **Realizza:** [Req-11](../requirements.md#req-11), [ADR-6 D2](../adr/ADR-006-lettura-dei-documenti.md#d2)
- **Presuppone:** [PLAN-1](./PLAN-1-prima-versione.md)

## Tappa 1 - Indice del testo
...
```
