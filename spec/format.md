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
  Il nome del file ha la forma `ADR-NNN-descrizione.md`, ad esempio `ADR-001-autenticazione.md`.

```
progetto/
└── spec/
    ├── requirements.md
    └── adr/
        ├── ADR-001-autenticazione.md
        └── ADR-002-autenticazione-due-fattori.md
```

## 2. Regole comuni

### 2.1 Markdown

Tutti i documenti sono in markdown. Il contenuto dei blocchi di codice delimitati (```` ``` ````) e del codice inline
(`` `...` ``) non viene mai interpretato: titoli, attributi e riferimenti scritti lì sono solo testo.
Questo permette di riportare esempi del formato dentro i documenti stessi.

### 2.2 Blocco di attributi

Requisiti e ADR possono avere un blocco di attributi, subito dopo il titolo dell'elemento. Ogni attributo occupa una
riga nella forma:

```markdown
- **Nome:** valore
```

Il blocco termina alla prima riga che non ha questa forma. Una riga vuota tra il blocco e il testo che segue è
facoltativa ma consigliata. I nomi degli attributi non distinguono tra maiuscole e minuscole e possono essere scritti
in italiano o in inglese.
Un valore può essere preceduto da un'emoji e scritto in grassetto: emoji e formattazione non contano per riconoscerlo.

### 2.3 Valori di stato

L'attributo `Stato` / `Status`, comune a requisiti e ADR, ha uno di questi valori:

| Italiano | Inglese | Emoji consigliata |
|---|---|---|
| proposto | proposed | 🟡 |
| accettato | accepted | ✅ |
| rifiutato | rejected | ❌ |
| deprecato | deprecated | ⚪ |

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
- Il separatore tra numero e titolo è `-`, `.` oppure `:`.
- Spazi in eccesso e un eventuale punto finale del titolo non contano.

### 3.3 Attributi e testo

Dopo il titolo c'è il blocco di attributi (sezione 2.2), poi il testo descrittivo in markdown libero.

| Attributo | Valori |
|---|---|
| `Priorità` / `Priority` | `alta`, `media`, `bassa` (`high`, `medium`, `low`) |
| `Stato` / `Status` | vedi sezione 2.3 |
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

Ogni file ADR inizia con un unico titolo di livello 1:

```markdown
# ADR NNN - Titolo
```

- Tra `ADR` e il numero c'è uno spazio o un `-`; il separatore tra numero e titolo è `-`, `.` oppure `:`.
- Il numero deve coincidere con quello del nome del file.
- L'identificatore dell'ADR è `ADR-NNN`. Il numero è un valore numerico: `ADR-1`, `ADR 1` e `ADR-001` indicano lo
  stesso ADR.

### 4.2 Attributi

Dopo il titolo può esserci il blocco di attributi (sezione 2.2).

| Attributo | Valori |
|---|---|
| `Stato` / `Status` | vedi sezione 2.3 |
| `Data` / `Date` | data della decisione, nella forma `AAAA-MM-GG` |
| `Decisore` / `Decider` | chi ha preso la decisione |
| attributi di relazione | vedi sezione 6.3 |

Sono ammessi altri attributi con qualunque nome.

### 4.3 Sezioni

Dopo gli attributi, l'ADR è diviso in sezioni di livello 2, nell'ordine:

| Sezione | Nomi ammessi |
|---|---|
| Contesto | `Contesto`, `Context` |
| Opzioni considerate | `Opzioni considerate`, `Considered options` |
| Decisioni | `Decisione`, `Decisioni`, `Decision`, `Decisions` |
| Conseguenze | `Conseguenze`, `Consequences` |

Tutte e quattro le sezioni sono previste. Sono ammesse altre sezioni di livello 2 con qualunque nome.

### 4.4 Decisioni

La sezione delle decisioni contiene una o più decisioni, scritte in uno di questi tre modi.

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

**Sottosezioni**: ogni titolo di livello 3 `### Dn. Titolo` oppure `### Dn - Titolo` è una decisione con
identificatore `Dn`, che comprende il testo fino al titolo di livello 3 successivo.

```markdown
## Decisioni

### D1. Il secondo fattore è un codice temporaneo (TOTP)
Il codice è generato da un'app di autenticazione.

### D2 - Il secondo fattore viene richiesto prima dell'emissione del token
La richiesta avviene dopo la verifica delle credenziali.
```

Se la sezione contiene sottosezioni `### Dn`, vale il terzo modo. Gli identificatori delle decisioni devono essere
unici nell'ADR. L'identificatore completo di una decisione è `ADR-NNN/Dn` (es. `ADR-002/D1`).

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
| `ADR-NNN/Dn` | la decisione `Dn` di quell'ADR |
| `Dn` | la decisione `Dn` dello stesso ADR (solo all'interno di un ADR) |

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
| `Sostituisce` | `Supersedes` | l'ADR sostituisce quello citato, che diventa superato |

È ammesso qualunque altro nome: la relazione prende quel nome.

Un attributo di relazione vale solo nel blocco di attributi: un testo in grassetto come `**Presuppone:**` scritto
altrove non è un attributo. I riferimenti scritti nel testo, fuori dagli attributi, sono citazioni: relazioni senza
tipo.
