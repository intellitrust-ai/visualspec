# ADR 015 - Il nucleo è una pipeline funzionale, e il formato è una strategia

- **Stato:** ✅ accettato
- **Data:** 2026-11-27
- **Correlato:** [Req-20](../requirements/REQ-20-formati-di-documentazione.md), [Req-21](../requirements/REQ-21-formato-architecture-centric.md), [Req-22](../requirements/REQ-22-formato-openspec.md)
- **Presuppone:** [ADR-5](./ADR-005-typescript-node-angular.md), [ADR-6](./ADR-006-lettura-dei-documenti.md), [ADR-10](./ADR-010-struttura-del-repository.md), [ADR-12](./ADR-012-formati-di-documentazione.md)

## Contesto

Il nucleo (`packages/core`) è già diviso per strati, con confini controllati in automatico (ADR-010 D2): non usa né
Node né DOM, e il server e il client non leggono il markdown (ADR-006). Dentro il nucleo la lettura è una sequenza di
funzioni pure sopra dati che non cambiano: `discoverFiles` → `readDocument` → `readProject` → `resolveProject` →
`projectView`, più `fileList`, `elementDetail` e `search`. Questa forma è facile da provare: lo snapshot dei documenti
di `spec/` fa da rete di sicurezza per ogni modifica.

Il nucleo però è modulare per strati, non per formato. La conoscenza del formato architecture-centric non sta in un
modulo: è distribuita in ogni passo, come `switch` e condizioni sul tipo di elemento o di file:

| Dove | Conoscenza del formato |
|---|---|
| `read/discover.ts`, `read/document.ts` | cartelle e sinonimi, nomi dei file, scelta del lettore per tipo di file |
| `read/requirements.ts`, `adr.ts`, `plans.ts`, `references.ts`, `ids.ts` | sintassi, identificatori, forme dei riferimenti |
| `render/html.ts`, `render/document.ts`, `project/search.ts` | riferimenti marcati nell'HTML, identificatori nel testo cercato |
| `read/project.ts` | ordine dei duplicati, avvisi sull'assenza di requisiti o ADR, gerarchia per numero |
| `resolve/resolve.ts` | espansione di `Req-N.*`, ADR superati, contenimento dei requisiti |
| `project/views.ts` | viste di raccolta, vista di un file di requisito, vista che contiene un elemento |
| `project/files.ts`, `project/detail.ts` | categorie dei file, ADR sotto `decisions.md`, dettaglio per tipo |
| `protocol` | `ElementKind`, `FileKind`, tipi di relazione noti |
| client: `files/file-tree.ts`, `graph/notation.ts`, `i18n.ts` | categorie, icone e notazione per tipo |

Con questa forma, aggiungere un formato (ADR-012, ADR-014) vuol dire aggiungere un ramo a ciascuno di questi punti.
Da decidere: la forma del nucleo che renda il formato un modulo a sé, l'organizzazione delle cartelle e l'interfaccia
tra la parte generica e quella di un formato.

## Opzioni considerate

**Un modello a oggetti** (scartata). Una gerarchia di classi (elementi, documenti, viste) con metodi polimorfici al
posto degli `switch`. Sposta la conoscenza del formato dentro le classi, ma la mescola con i dati, rende più difficili
le prove (stato, costruzione degli oggetti) e non si adatta ai dati che attraversano il confine tra server e client
come JSON (ADR-006 D2).

**Lasciare la pipeline com'è e aggiungere i rami per ogni formato** (scartata). Nessun lavoro preliminare, ma ogni
formato tocca tutti i file della tabella, e i formati si intrecciano.

**Pipeline funzionale con un unico punto polimorfico** (scelta, D1 e D2). La pipeline resta fatta di funzioni pure;
dove oggi c'è un `switch` sul formato, la parte generica chiama l'adattatore del formato, un oggetto che implementa
un'interfaccia (strategy pattern).

## Decisioni

### D1. La pipeline resta funzionale

Lettura, risoluzione e proiezione restano funzioni pure sopra dati che non cambiano, come oggi: un passo riceve il
risultato del precedente e ne produce uno nuovo, senza stato nascosto. Il modello è fatto di tipi (unioni
discriminate dove servono), non di classi. Le classi restano dove c'è uno stato da custodire, come oggi nel server
(`Project`, `Events`).

### D2. Il formato è una strategia: un adattatore che implementa un'interfaccia

Ogni formato è un **adattatore**: un oggetto che implementa l'interfaccia della D4 con funzioni pure, senza
ereditarietà. La parte generica della pipeline non conosce nessun formato: riceve l'adattatore del progetto (ADR-012
D4) e chiama i suoi metodi dove servono le regole del formato; tutto il resto (viste, elenco dei file, dettaglio,
ricerca) lo ricava dalla struttura comune e dalla descrizione del formato (ADR-012 D2, D3). Gli adattatori sono
elencati in un unico punto (`formats/index.ts`): il primo vale quando nessuno è riconosciuto, e l'ordine è quello in
cui si propongono all'utente quando il riconoscimento è ambiguo (ADR-012 D4).

### D3. Organizzazione del nucleo

```
packages/core/src/
├── model/            tipi generici: elemento con tipo, intestazione e contenitore, relazione, documento letto,
│                     progetto letto e risolto, descrizione del formato, avvisi
├── kit/              lettura comune sui token di markdown-it: titoli e livelli, blocchi di attributi, sezioni per
│                     nome, elenchi di caselle, link, testo semplice, normalizzazione dei nomi, avvisi
├── formats/
│   ├── adapter.ts    l'interfaccia FormatAdapter e i tipi che usa
│   ├── select.ts     cartelle da elencare, visualspec.settings, riconoscimento e scelta del formato (ADR-012 D4)
│   ├── index.ts      l'elenco degli adattatori
│   ├── architecture-centric/   scoperta, lettura, identificatori, riferimenti, regole di risoluzione, viste
│   └── openspec/
├── pipeline/         i passi generici: read, resolve, viste dei contenitori, files, detail, search; delegano
│                     all'adattatore le regole del formato
├── render/           HTML dei documenti; riconosce i riferimenti con l'adattatore del documento (`references`)
├── layout/           file di layout (invariato)
├── markdown.ts, html.ts, diagrams.ts   invariati
└── index.ts          l'interfaccia pubblica del nucleo verso il server, che non cambia forma
```

### D4. L'interfaccia di un adattatore

```ts
interface FormatAdapter {
  /** Identificatore stabile, usato in visualspec.settings e nella risposta di /api/project. */
  id: FormatId;
  /**
   * La cartella dei suoi documenti, relativa al progetto, data la cartella delle specifiche: la cartella delle
   * specifiche stessa per il formato architecture-centric, `openspec` per OpenSpec. Il server elenca e osserva le
   * cartelle di tutti gli adattatori.
   */
  root(specRoot: string): string;
  /**
   * Quanto è certo che il progetto sia nel suo formato (ADR-012 D4). Riceve i percorsi dei file della sua cartella,
   * relativi a essa, e la struttura dei pochi file che deve leggere: il server ha già i testi in memoria.
   */
  detect(input: DetectInput): Certainty | undefined;
  /**
   * La descrizione del formato (ADR-012 D3): nome, tipi con struttura e aspetto, tipi di relazione, stati, attributi,
   * testi degli avvisi, nella lingua chiesta, dal dizionario del formato. Non dipende dal progetto.
   */
  describe(language: Language): FormatDescription;
  /**
   * Il file è suo? `relative` è il percorso relativo alla sua cartella. Dà il tipo di documento e i dati che servono a
   * leggerlo (ad esempio il numero nel nome del file); niente per un documento markdown qualsiasi.
   */
  claim(relative: string): Omit<FileClaim, 'path'> | undefined;
  /**
   * Legge un documento dalla sua struttura (`Parsed`, del kit: token di markdown-it, righe, titoli): pura, produce
   * elementi, riferimenti grezzi e avvisi (ADR-006 D3). Ogni elemento ha già tipo e intestazione (Requisito 3.1). Gli
   * avvisi li aggiunge a `warnings`, che è della pipeline: un errore imprevisto, che la pipeline trasforma in un
   * avviso, non fa perdere quelli già trovati.
   */
  read(file: FileClaim, parsed: Parsed, warnings: Warning[]): Omit<DocumentContent, 'warnings'>;
  /**
   * Controlli e legami tra i documenti che ha rivendicato: duplicati, contenitori, avvisi di assenza. Completa gli
   * elementi con ciò che dipende da altri documenti (l'avanzamento e lo stato di una change, i legami delle sue delta,
   * la cartella che è un elemento), e può aggiungere elementi che nessun documento definisce da solo (una change
   * senza proposta); ciò che completa lo ricalcola da capo ogni volta.
   */
  link(documents: readonly DocumentContent[]): FormatContent;
  /**
   * Come si riconoscono i riferimenti in un documento letto, riga per riga: gli identificatori in un testo e la
   * destinazione di un link. La lettura e l'HTML della vista documento usano lo stesso riconoscimento, così ciò che
   * si mostra come riferimento è ciò che è stato letto come tale (ADR-006 D1). Riceve il progetto letto: la
   * destinazione di un link può dipendere da altri documenti (l'ancora di un link a una spec di OpenSpec indica un
   * requisito o la capability, ADR-014 D5).
   */
  references(document: DocumentContent, project: ProjectContent): ReferenceScanner;
  /** Gli identificatori di elementi in un testo cercato, anche scritti in forma libera (`adr 4`), per la ricerca. */
  identifiers(text: string): string[];
  /**
   * La relazione scritta in un attributo di un elemento: il suo tipo, oppure una citazione, e se un riferimento a un
   * sottoalbero (`Req-N.*`) vi si espande negli elementi contenuti.
   */
  relation(attribute: string, element: Element): AttributeRelation;
  /** Regole di risoluzione proprie, sulle relazioni già risolte: lo stato effettivo (un ADR superato). */
  resolve(content: ProjectContent, relations: readonly Relation[]): FormatResolution;
}
```

I tipi dell'interfaccia (`DetectInput`, `FormatContent`, `ReferenceScanner`, `AttributeRelation`,
`FormatResolution`) stanno in `formats/adapter.ts`; quelli del modello (`FileClaim`, `DocumentContent`,
`ProjectContent`, `Element`, `Relation`, `ResolvedProject`) in `model/`; la descrizione del formato
(`FormatDescription`) e la certezza (`Certainty`) nel protocollo, perché arrivano al client.

- L'adattatore può estendere l'elemento, il documento e il file del modello con campi propri (ad esempio il numero
  di un requisito); la pipeline usa solo i campi del modello. Il tipo interno del formato non arriva al client, che
  riceve tipo, intestazione, stato, attributi e la descrizione che li spiega (ADR-012 D3). Il contenitore di un
  elemento è il campo generico `parent`; la cartella che è un elemento è il campo generico `folder`.
- Le viste non sono dell'adattatore: la pipeline le costruisce per ogni contenitore (ADR-012 D5), con il contenimento
  dai percorsi e da `parent`, i legami e le rappresentazioni dalla descrizione, le relazioni dalla risoluzione. Le
  regole che un formato ha in più restano nelle sue relazioni: in un piano, `Req-N.*` si espande nei discendenti di
  `Req-N`, e nelle viste si raccoglie su `Req-N` (ADR-013 D2).
- Un riferimento grezzo è un link, un identificatore nel testo, oppure un **legame strutturale**: un legame che il
  formato ricava dalla posizione dei documenti, come una delta di OpenSpec (ADR-014 D5). Un riferimento può portare il
  suo tipo di relazione, quando non nasce da un attributo né è una citazione, e il file in cui è scritto, quando non è
  quello del suo elemento: la delta è un file della change, e la relazione nasce lì. Il file in cui è scritta una
  relazione decide anche la vista che apre il nodo che la rappresenta (ADR-012 D5).
- Un link verso un file markdown che il formato non riconosce come elemento resta un link a un documento.
- La pipeline usa i campi generici anche dove un formato non ne ha bisogno: l'avanzamento di un elemento va nei nodi e
  nel dettaglio, e la ricerca trova un elemento anche dalla sua intestazione, l'unico nome breve di un formato senza
  identificatori da scrivere (Requisito 22.1).
- Il modello ha anche:
  - il modo di mostrare la destinazione di un riferimento (`label`), quando l'identificatore è sintetico: lo usano
    l'avviso e il dettaglio di un riferimento non risolto. Negli avvisi che un adattatore scrive, i parametri nominano
    l'elemento con la sua intestazione, non con l'identificatore sintetico, che non si mostra;
  - i testi che un cambiamento propone per un elemento (`proposals`: il cambiamento e il punto del file in cui è
    scritto il testo), che il pannello di dettaglio mostra accanto al testo corrente. Il dettaglio riceve quindi il
    modo di leggere il testo di ogni file, non solo quello del documento dell'elemento.
- I metodi entrano nell'interfaccia quando un passo li chiama. L'interfaccia può cambiare finché non è pubblica
  (ADR-012 D1); l'hanno verificata due formati molto diversi, architecture-centric e OpenSpec.

### D5. Confini tra le cartelle, controllati in automatico

| Cartella | Può usare | Non può usare |
|---|---|---|
| `model/` | `protocol` | tutto il resto |
| `kit/` | `model/`, markdown-it | `formats/`, `pipeline/` |
| `formats/<formato>/` | `model/`, `kit/`, `formats/adapter.ts` | gli altri formati, `formats/index.ts`, `pipeline/`, `render/`, `layout/` |
| `formats/adapter.ts`, `formats/select.ts`, `formats/index.ts` | `model/`, `kit/`, i formati | `pipeline/` |
| `pipeline/`, `render/`, `layout/` | `model/`, `kit/`, `formats/adapter.ts`, `formats/select.ts`, `formats/index.ts`, `pipeline/` | i singoli formati |

Tutte le cartelle possono usare i moduli comuni del nucleo (`markdown.ts`, `html.ts`, `diagrams.ts`). ESLint fa
fallire la verifica quando un import viola la tabella, come per i pacchetti (ADR-010 D2).

### D6. Prove

- I passi generici di `pipeline/` si provano con un adattatore finto e minimo, scritto nei test.
- Ogni adattatore ha le sue prove e un progetto di esempio in `packages/core/test/formats/<formato>/`.
- Lo snapshot dei documenti di `spec/` resta la prova di non regressione dell'adattatore architecture-centric: lo
  spostamento del codice non deve cambiarlo.

## Conseguenze

- Il server chiama le funzioni del nucleo senza conoscere i formati, e il client riceve la struttura, le intestazioni e
  la descrizione del formato (ADR-012 D2, D3) invece di dedurle dal tipo di elemento.
- Ogni spostamento di codice si verifica con lo snapshot e con le prove end-to-end; l'ordine del lavoro è nei piani
  PLAN-2 e PLAN-3.
- CLAUDE.md descrive l'organizzazione del nucleo, e si aggiorna con essa.
