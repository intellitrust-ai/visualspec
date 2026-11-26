# Requisito 21 - L'applicazione supporta il formato architecture-centric
- **Priorità:** alta
- **Stato:** 🟢 implementato
- **Deriva da:** [Req-20](./REQ-20-formati-di-documentazione.md)
- **Correlato:** [Req-1](./REQ-01-lettura-dei-requisiti.md), [Req-2](./REQ-02-lettura-delle-decisioni-architetturali.md), [Req-9](./REQ-09-riferimenti-incrociati.md), [Req-17](./REQ-17-cambiamenti.md)

Il formato architecture-centric è quello nato con l'applicazione, descritto da [format-archcentric.md](../format-archcentric.md). Mette al
centro le decisioni architetturali e il loro legame con i requisiti:
- i requisiti sono numerati e gerarchici (`Req-1.2`), in un unico file o in un file per requisito con i suoi figli;
- gli ADR raccolgono decisioni numerate (`ADR-001/D2`), scritte in quattro forme, con addendum;
- i piani dicono quali requisiti, ADR e decisioni realizzano;
- requisiti, ADR, decisioni e piani si citano a vicenda con link e identificatori nel testo, e si legano con relazioni
  tipizzate negli attributi (`Soddisfa`, `Presuppone`, `Realizza`, ...);
- stato, priorità e data sono attributi scritti nei documenti.

I Requisiti 1 (requisiti), 2 (decisioni architetturali), 9 (riferimenti) e 17 (cambiamenti) descrivono in generale
come l'applicazione legge un formato; i figli di questo requisito li precisano per questo formato. L'applicazione può
usarlo per entrambe le categorie di un progetto, come quando era l'unico formato, oppure per una sola
(Requisito 20.2): ad esempio per le decisioni architetturali, scritte come ADR, di un progetto che scrive le
specifiche in OpenSpec.

Nei nodi (Requisito 3.1) l'intestazione è l'identificatore (`Req-1.2`, `ADR-001`, `D2`, `PLAN-1`), il modo in cui
gli elementi di questo formato si citano; il titolo segue.

Il riconoscimento (Requisito 20.3) avviene dalla cartella delle specifiche e dai file di requisito, ADR e piano
descritti in [format-archcentric.md](../format-archcentric.md), sezione 1; per gli ADR nella forma `NNNN-*.md`, che altri formati di ADR
usano, anche dal blocco di attributi dopo il titolo (sezione 4.2). Un progetto che usava l'applicazione prima del Requisito 20 si
apre e si mostra esattamente come prima, layout compreso.

---

## Requisito 21.1 - L'applicazione riconosce la struttura dei documenti dei requisiti
- **Priorità:** alta
- **Stato:** 🟢 implementato

Precisa il Requisito 1.1. L'applicazione individua i requisiti secondo [format-archcentric.md](../format-archcentric.md), sezioni 3.1, 3.2 e
3.6; i requisiti possono essere scritti in un unico documento o in un file per requisito.
- Nel file unico `requirements.md`, il preambolo viene mostrato come descrizione del documento e non genera nodi, e
  una sezione di livello 2 il cui titolo non è un titolo di requisito viene ignorata nel grafo e segnalata come
  avviso (Requisito 14).
- Nella cartella `requirements/` ogni file contiene un requisito e i suoi figli. Vengono segnalati come avviso: un
  file di requisito senza titolo di livello 1; un numero nel titolo di livello 1 diverso da quello nel nome del file
  (vale il numero del nome del file); un ulteriore titolo di livello 1 nel file (trattato come titolo di livello 2);
  un titolo di livello 2 che non è un titolo di requisito (ignorato nel grafo); un figlio il cui numero non inizia
  con quello del requisito principale del file (viene letto comunque, con la gerarchia ricavata dal suo numero).

---

## Requisito 21.2 - L'applicazione legge gli attributi dei requisiti
- **Priorità:** alta
- **Stato:** 🟢 implementato

Precisa il Requisito 1.2. L'applicazione legge il blocco di attributi di ogni requisito ([format-archcentric.md](../format-archcentric.md),
sezioni 2.2 e 3.3): priorità e stato sono scritti nei documenti, con i valori di [format-archcentric.md](../format-archcentric.md),
sezione 2.4.

---

## Requisito 21.3 - L'applicazione usa l'identificatore e la gerarchia dei requisiti
- **Priorità:** alta
- **Stato:** 🟢 implementato

Precisa il Requisito 1.3. L'identificatore di un requisito è `Req-N` ([format-archcentric.md](../format-archcentric.md), sezione 3.4), e la
gerarchia dei requisiti si ricava dalla numerazione. Di due requisiti con lo stesso numero, nello stesso file o in
file diversi, nel grafo viene mostrato solo il primo, cercando prima in `requirements.md`, poi nella cartella
`requirements/`, poi in `analysis/` e poi in `intents/` ([format-archcentric.md](../format-archcentric.md), sezione 1), in ordine di nome.

---

## Requisito 21.4 - L'applicazione riconosce la struttura degli ADR
- **Priorità:** alta
- **Stato:** 🟢 implementato

Precisa il Requisito 2.1: i registri di decisioni di questo formato sono gli ADR. L'applicazione individua titolo,
identificatore e sezioni di ogni ADR secondo [format-archcentric.md](../format-archcentric.md), sezioni 1, 4.1, 4.3 e 4.5. Gli ADR possono
essere scritti in un file per ADR o tutti in un unico documento. I file della cartella `decisions/` il cui nome non
inizia con un numero di ADR non sono ADR e non producono avvisi: sono trattati come altri documenti markdown
(Requisito 4.3). Vengono segnalati come avviso (Requisito 14):
- un file di ADR senza titolo di livello 1;
- un numero nel titolo diverso da quello nel nome del file (vale il numero del nome del file);
- un ulteriore titolo di livello 1 in un file di ADR, che viene trattato come titolo di livello 2;
- in `decisions.md`, un titolo di livello 2 che non è il titolo di un ADR con il suo numero, che viene ignorato nel
  grafo;
- due ADR con lo stesso numero, nella stessa forma o in forme diverse: nel grafo viene mostrato solo il primo,
  cercando prima in `decisions.md`, poi nella cartella `decisions/`, poi in `design/` e poi in `adr/`
  ([format-archcentric.md](../format-archcentric.md), sezione 1), in ordine di nome.

Le sezioni con altri nomi vengono conservate e mostrate nel dettaglio dell'ADR.

---

## Requisito 21.5 - L'applicazione riconosce le decisioni di un ADR nelle forme previste
- **Priorità:** alta
- **Stato:** 🟢 implementato

Precisa il Requisito 2.2. L'applicazione individua le decisioni di ogni ADR e i loro identificatori, addendum
compresi, in tutte le forme di [format-archcentric.md](../format-archcentric.md), sezioni 4.4 e 4.5. Un elenco numerato della sezione delle
decisioni che non riprende la numerazione dell'elenco precedente viene segnalato come avviso, e le sue voci non sono
decisioni.

---

## Requisito 21.6 - L'applicazione legge gli attributi degli ADR
- **Priorità:** media
- **Stato:** 🟢 implementato

Precisa il Requisito 2.3. L'applicazione legge il blocco di attributi di ogni ADR ([format-archcentric.md](../format-archcentric.md),
sezione 4.2) con le stesse regole del Requisito 21.2 per lo stato.

---

## Requisito 21.7 - L'applicazione legge i piani
- **Priorità:** media
- **Stato:** 🟢 implementato

Precisa il Requisito 17: i cambiamenti di questo formato sono i piani. L'applicazione legge i piani della cartella
`plans/` secondo [format-archcentric.md](../format-archcentric.md), sezione 7, e li mostra come elementi, con le relazioni della loro
intestazione (in particolare `Realizza`) e le citazioni del loro testo. Il testo di un piano è libero: le sue parti
(ad esempio le tappe) non sono elementi.

I file della cartella `plans/` il cui nome non inizia con un numero di piano non sono piani e non producono avvisi:
sono trattati come altri documenti markdown (Requisito 4.3). Vengono segnalati come avviso (Requisito 14):
- un file di piano senza titolo di livello 1;
- un numero nel titolo diverso da quello nel nome del file (vale il numero del nome del file);
- due piani con lo stesso numero (nel grafo viene mostrato solo il primo, cercando prima nella cartella `plans/`, poi in
  `implementation/` e poi in `tasks/`, in ordine di nome del file; [format-archcentric.md](../format-archcentric.md), sezione 1).

Stato e data vengono riconosciuti come per gli ADR (Requisito 21.6); gli altri attributi, come `Branch`, vengono
mostrati così come sono scritti.

---

## Requisito 21.8 - L'applicazione riconosce i riferimenti nelle forme del formato
- **Priorità:** alta
- **Stato:** 🟢 implementato

Precisa il Requisito 9.1. L'applicazione riconosce i riferimenti scritti come link markdown e come identificatori nel
testo, secondo [format-archcentric.md](../format-archcentric.md), sezioni 6.1 e 6.2, ignorando quelli dentro il codice (sezione 2.1). Gli
identificatori nel testo indicano solo elementi di questo formato; verso un altro formato vale solo il link markdown
per percorso (Requisito 20.4).

---

## Requisito 21.9 - L'applicazione ricava le relazioni tipizzate dagli attributi
- **Priorità:** alta
- **Stato:** 🟢 implementato

Precisa il Requisito 9.2. Il tipo di una relazione è il nome dell'attributo di relazione che contiene il riferimento
([format-archcentric.md](../format-archcentric.md), sezione 6.3); i riferimenti nel testo sono citazioni.
- Un ADR sostituito da un altro (`Sostituisce`, `Sostituito da`, o stato `superato`) è mostrato come superato.
- Un riferimento `Req-N.*` in un attributo di relazione produce una relazione verso il requisito `Req-N` e una verso
  ciascuno dei suoi discendenti esistenti.
