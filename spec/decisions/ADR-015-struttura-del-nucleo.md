# ADR 015 - Il nucleo è una pipeline funzionale, e il formato è una strategia

- **Stato:** 🟡 proposto (bozza da discutere con il PO)
- **Data:** 2026-11-21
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
ereditarietà. La parte generica della pipeline non conosce nessun formato: riceve gli adattatori attivi (ADR-012 D3)
e chiama i loro metodi nei punti in cui oggi decide in base al tipo di elemento o di file. Gli adattatori sono
elencati in un unico punto (`formats/index.ts`), nell'ordine in cui si propongono all'utente quando il riconoscimento
è ambiguo (ADR-012 D4).

### D3. Organizzazione del nucleo

```
packages/core/src/
├── model/            tipi generici: elemento con ruolo e tipo del formato, relazione con ruolo, documento letto,
│                     progetto letto e risolto, avvisi (oggi read/types.ts e resolve/types.ts)
├── kit/              lettura comune sui token di markdown-it: titoli e livelli, blocchi di attributi, sezioni per
│                     nome, elenchi di caselle, link, testo semplice, normalizzazione dei nomi, avvisi
│                     (oggi in parte read/structure.ts, text.ts, elements.ts, references.ts)
├── formats/
│   ├── adapter.ts    l'interfaccia FormatAdapter e i tipi che usa
│   ├── compose.ts    riconoscimento, categorie, rivendicazione dei file, indice dei percorsi (ADR-012 D3–D5)
│   ├── index.ts      l'elenco degli adattatori
│   ├── architecture-centric/   scoperta, lettura, identificatori, riferimenti, regole di risoluzione, viste
│   └── openspec/
├── pipeline/         i passi generici: read, resolve, project (viste), files, detail, search; delegano agli
│                     adattatori
├── render/           HTML dei documenti; riconosce i riferimenti con l'adattatore del documento (`references`)
├── layout/           file di layout (invariato; legge le rinomine dagli adattatori, ADR-014 D4)
├── markdown.ts, html.ts, diagrams.ts   invariati
└── index.ts          l'interfaccia pubblica del nucleo verso il server, che non cambia forma
```

### D4. L'interfaccia di un adattatore

```ts
interface FormatAdapter {
  /** Identificatore stabile, usato in visualspec.settings e nella risposta di /api/project. */
  id: FormatId;
  /** Le categorie che sa servire (ADR-012 D3). */
  categories: readonly Category[];
  /** Per ogni categoria: 'certo', 'possibile' o niente, dai percorsi e, se servono, dai testi (ADR-012 D4). */
  detect(files: DetectInput, kit: ReadKit): Partial<Record<Category, Evidence>>;
  /** Il file è suo, per le categorie attive? Con il tipo di documento che gli serve per leggerlo. */
  claim(path: string, active: readonly Category[]): FileClaim | undefined;
  /**
   * Legge un documento: pura, non lancia eccezioni, produce elementi, riferimenti grezzi e avvisi (ADR-006 D3).
   * Ogni elemento ha già ruolo, tipo del formato e intestazione (Requisito 3.1).
   */
  read(file: FileClaim, tokens: Token[], kit: ReadKit): DocumentContent;
  /** Controlli e legami tra documenti dello stesso formato: duplicati, gerarchia, avvisi di assenza. */
  link(documents: readonly DocumentContent[]): FormatContent;
  /**
   * Come si riconoscono i riferimenti in un documento letto, riga per riga: gli identificatori in un testo e la
   * destinazione di un link. La lettura e l'HTML della vista documento usano lo stesso riconoscimento, così ciò che
   * si mostra come riferimento è ciò che è stato letto come tale (ADR-006 D1).
   */
  references(document: DocumentContent): ReferenceScanner;
  /** Gli identificatori di elementi in un testo cercato, anche scritti in forma libera (`adr 4`), per la ricerca. */
  identifiers(text: string): string[];
  /** Il tipo e il ruolo di una relazione, dal nome con cui il formato la scrive. */
  relation(name: string): RelationKind;
  /** Regole di risoluzione proprie: riferimenti a più elementi, elementi superati, relazioni dalle delta. */
  resolve(content: ProjectContent, out: RelationSink): void;
  /** Le viste del formato: identificatori, elementi interni, ordine nell'elenco, vista che contiene un elemento. */
  views(project: ResolvedProject): ViewCatalog;
  /** L'elemento indicato da un percorso e un'ancora, per i link tra formati (ADR-012 D5). */
  locate(path: string, anchor: string | undefined): string | undefined;
  /** Rinomine da applicare al layout (ADR-014 D4). */
  renames?(project: ResolvedProject): ReadonlyMap<string, string>;
}
```

I tipi citati (`DetectInput`, `Evidence`, `FileClaim`, `ReadKit`, `FormatContent`, `ReferenceScanner`, `RelationKind`,
`RelationSink`, `ViewCatalog`) stanno in `formats/adapter.ts`. `DetectInput` dà i percorsi e, per un percorso, i token
del suo testo, che il server ha già in memoria: `detect` resta pura, e legge solo i pochi file che le servono.

- L'adattatore può estendere l'elemento del modello con campi propri (ad esempio il numero di un requisito); la
  pipeline usa solo i campi del modello. Il tipo interno del formato non arriva al client, che riceve ruolo, tipo del
  formato e intestazione (ADR-012 D2).
- I metodi entrano nell'interfaccia quando un passo li chiama: `categories`, `detect` e `locate` con la composizione
  dei formati, `renames` con l'adattatore OpenSpec (PLAN-2, tappe 4 e 5).
- L'interfaccia può cambiare finché non è pubblica (ADR-012 D1): il piano che la realizza (PLAN-2, tappa 3) la
  verifica con un prototipo di OpenSpec prima di considerarla stabile.

### D5. Confini tra le cartelle, controllati in automatico

| Cartella | Può usare | Non può usare |
|---|---|---|
| `model/` | `protocol` | tutto il resto |
| `kit/` | `model/`, markdown-it | `formats/`, `pipeline/` |
| `formats/<formato>/` | `model/`, `kit/`, `formats/adapter.ts` | gli altri formati, `pipeline/` |
| `formats/compose.ts`, `formats/index.ts` | `model/`, i formati | `pipeline/` |
| `pipeline/` | `model/`, `formats/adapter.ts`, `formats/compose.ts`, `formats/index.ts` | i singoli formati |

ESLint fa fallire la verifica quando un import viola la tabella, come per i pacchetti (ADR-010 D2).

### D6. Prove

- I passi generici di `pipeline/` si provano con un adattatore finto e minimo, scritto nei test.
- Ogni adattatore ha le sue prove e un progetto di esempio in `packages/core/test/formats/<formato>/`.
- Lo snapshot dei documenti di `spec/` resta la prova di non regressione dell'adattatore architecture-centric: lo
  spostamento del codice non deve cambiarlo.

## Conseguenze

- Il server e il client non cambiano per effetto di questa struttura: il server chiama le stesse funzioni del nucleo,
  e il client riceve ruoli e intestazioni (ADR-012 D2) invece di dedurli dal tipo di elemento.
- Lo spostamento si fa senza cambiare il comportamento, verificato dallo snapshot e dalle prove end-to-end; l'ordine
  del lavoro è nel piano PLAN-2.
- CLAUDE.md va aggiornato con la nuova organizzazione quando lo spostamento è fatto.
