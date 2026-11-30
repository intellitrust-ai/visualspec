# ADR 015 - Il nucleo è una pipeline funzionale, e il formato è una strategia

- **Stato:** ✅ accettato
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
│                     progetto letto e risolto, avvisi
├── kit/              lettura comune sui token di markdown-it: titoli e livelli, blocchi di attributi, sezioni per
│                     nome, elenchi di caselle, link, testo semplice, normalizzazione dei nomi, avvisi
├── formats/
│   ├── adapter.ts    l'interfaccia FormatAdapter e i tipi che usa
│   ├── compose.ts    riconoscimento, categorie, rivendicazione dei file, indice dei percorsi (ADR-012 D3–D5)
│   ├── index.ts      l'elenco degli adattatori
│   ├── architecture-centric/   scoperta, lettura, identificatori, riferimenti, regole di risoluzione, viste
│   └── openspec/
├── pipeline/         i passi generici: read, resolve, project (viste), files, detail, search; delegano agli
│                     adattatori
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
  /** Il nome del formato, da mostrare (`OpenSpec`): è un nome proprio, uguale nelle due lingue. */
  name: string;
  /** Le categorie che sa servire (ADR-012 D3). */
  categories: readonly FormatCategory[];
  /**
   * La cartella dei suoi documenti, relativa al progetto, data la cartella delle specifiche: la cartella delle
   * specifiche stessa per il formato architecture-centric, `openspec` per OpenSpec. Il server elenca e osserva le
   * cartelle di tutti gli adattatori.
   */
  root(specRoot: string): string;
  /**
   * Quanto è certo, per ciascuna categoria, che il progetto contenga documenti nel suo formato (ADR-012 D4). Riceve i
   * percorsi dei file della sua cartella, relativi a essa, e la struttura dei pochi file che deve leggere: il server ha
   * già i testi in memoria.
   */
  detect(input: DetectInput): Partial<Record<FormatCategory, Certainty>>;
  /**
   * Il file è suo, per le categorie in cui è attivo? `relative` è il percorso relativo alla sua cartella. Dà il tipo di
   * documento e i dati che servono a leggerlo (ad esempio il numero nel nome del file); niente per un documento
   * markdown qualsiasi.
   */
  claim(relative: string, categories: ReadonlySet<FormatCategory>): Omit<FileClaim, 'path'> | undefined;
  /**
   * Legge un documento dalla sua struttura (`Parsed`, del kit: token di markdown-it, righe, titoli): pura, produce
   * elementi, riferimenti grezzi e avvisi (ADR-006 D3). Ogni elemento ha già ruolo, tipo del formato e intestazione
   * (Requisito 3.1). Gli avvisi li aggiunge a `warnings`, che è della pipeline: un errore imprevisto, che la pipeline
   * trasforma in un avviso, non fa perdere quelli già trovati.
   */
  read(file: FileClaim, parsed: Parsed, warnings: Warning[]): Omit<DocumentContent, 'warnings'>;
  /**
   * Controlli e legami tra i documenti del formato, per le categorie in cui è attivo: duplicati, contenitori, avvisi
   * di assenza. Riceve i documenti che ha rivendicato. Completa gli elementi con ciò che dipende da altri documenti
   * (l'avanzamento e lo stato di una change, i legami delle sue delta), e può aggiungere elementi che nessun
   * documento definisce da solo (una change senza proposta); ciò che completa lo ricalcola da capo ogni volta.
   */
  link(documents: readonly DocumentContent[], categories: ReadonlySet<FormatCategory>): FormatContent;
  /**
   * Come si riconoscono i riferimenti in un documento letto, riga per riga: gli identificatori in un testo e la
   * destinazione di un link. La lettura e l'HTML della vista documento usano lo stesso riconoscimento, così ciò che
   * si mostra come riferimento è ciò che è stato letto come tale (ADR-006 D1). Riceve il progetto letto: la
   * destinazione di un link può dipendere da altri documenti (l'ancora di un link a una spec di OpenSpec indica un
   * requisito o la capability, ADR-014 D5).
   */
  references(document: DocumentContent, project: ProjectContent): ReferenceScanner;
  /**
   * L'elemento indicato da un link scritto in un documento di un altro formato (ADR-012 D5): il percorso del file,
   * relativo al progetto, e l'ancora; niente se il link non indica un elemento.
   */
  locate(path: string, anchor: string, project: ProjectContent): string | undefined;
  /** Gli identificatori di elementi in un testo cercato, anche scritti in forma libera (`adr 4`), per la ricerca. */
  identifiers(text: string): string[];
  /**
   * La relazione scritta in un attributo di un elemento: tipo, nome e ruolo, e se un riferimento a un sottoalbero
   * (`Req-N.*`) vi si espande negli elementi contenuti.
   */
  relation(attribute: string, element: Element): AttributeRelation;
  /** Regole di risoluzione proprie, sulle relazioni già risolte: gli elementi superati. */
  resolve(content: ProjectContent, relations: readonly Relation[]): FormatResolution;
  /**
   * Le viste del formato: identificatori nell'ordine dell'elenco, viste di raccolta con i ruoli dei loro elementi e
   * il loro nome nelle due lingue, elementi interni di una vista, vista che contiene un elemento, il nodo che
   * rappresenta un elemento esterno quando non è il suo, e come ogni file compare nell'elenco dei file.
   */
  views(project: ResolvedProject): ViewCatalog;
}
```

I tipi dell'interfaccia (`DetectInput`, `FormatContent`, `ReferenceScanner`, `AttributeRelation`,
`FormatResolution`, `ViewCatalog`) stanno in `formats/adapter.ts`; quelli del modello (`FileClaim`,
`DocumentContent`, `ProjectContent`, `Element`, `Relation`, `ResolvedProject`) in `model/`; categorie e certezze
(`FormatCategory`, `Certainty`) nel protocollo, perché arrivano al client. La pipeline sa quali adattatori hanno letto
un progetto e li ritrova dal suo contenuto: ogni file rivendicato porta l'identificatore del suo formato, e un
elemento appartiene al formato del file in cui è scritto.

- L'adattatore può estendere l'elemento, il documento e il file del modello con campi propri (ad esempio il numero
  di un requisito); la pipeline usa solo i campi del modello. Il tipo interno del formato non arriva al client, che
  riceve ruolo, tipo del formato e intestazione (ADR-012 D2). Il contenitore di un elemento (il padre di un
  requisito, l'ADR di una decisione) è il campo generico `parent`: contenimenti, discendenti e dettaglio lo usano.
- La vista d'insieme (`all`) e il modo in cui una decisione senza nodo proprio è rappresentata dal suo registro sono
  regole generiche, per ruolo: la vista d'insieme comprende gli elementi di tutti gli adattatori attivi, tranne i
  ruoli che l'utente esclude, e una decisione segue il suo contenitore. Le opzioni della vista d'insieme sono quindi
  ruoli, e il client le propone con le viste di raccolta dei formati attivi, con il loro nome. Quali elementi
  contiene ogni altra vista lo dice l'adattatore, e anche, se serve, da quale nodo è rappresentato un elemento
  esterno, e quale vista quel nodo apre (`represent` del catalogo): in OpenSpec, nelle viste delle change, un
  requisito esterno è rappresentato dalla sua capability, che apre la vista della delta (ADR-014 D7). Il nodo che
  rappresenta altri elementi è sempre esterno, e i collegamenti dello stesso tipo verso di esso si uniscono con il
  loro numero, come per le decisioni.
- Un riferimento grezzo è un link, un identificatore nel testo, oppure un **legame strutturale**: un legame che il
  formato ricava dalla posizione dei documenti, come una delta di OpenSpec (ADR-014 D5). Un riferimento può portare la
  sua relazione (tipo, nome e ruolo), quando non nasce da un attributo né è una citazione, e il file in cui è scritto,
  quando non è quello del suo elemento: la delta è un file della change, e la relazione nasce lì.
- Un link verso un file markdown che il formato del documento non riconosce resta un **riferimento per percorso**: il
  kit lo registra con il percorso del file e l'ancora, e la risoluzione lo affida a `locate` dell'adattatore che
  rivendica quel file, se è un altro formato (ADR-012 D5). Se nessun altro formato rivendica il file, o il link non
  indica un elemento, non è un riferimento: resta un link a un documento, come prima. La vista documento riconosce
  questi link allo stesso modo.
- Il tipo di file (`FileKind`) di un documento rivendicato da un formato diverso da quello architecture-centric è
  `document`: il tipo del documento nel formato resta nell'adattatore, come il tipo interno degli elementi.
- La pipeline usa i campi generici anche dove il formato architecture-centric non ne ha bisogno: l'avanzamento di un
  elemento (`progress`) va nei nodi e nel dettaglio, e la ricerca trova un elemento anche dalla sua intestazione,
  l'unico nome breve di un formato senza identificatori da scrivere (Requisito 22.1).
- I metodi entrano nell'interfaccia quando un passo li chiama. L'adattatore OpenSpec completo (PLAN-2, tappa 5) non
  ha chiesto metodi nuovi, ma campi generici del modello:
  - il nome di una relazione del formato nelle due lingue (`names`, come l'etichetta del tipo del formato), che va
    nei collegamenti, nel dettaglio e nel filtro per tipo di relazione; senza, il client usa il nome del ruolo per i
    tipi noti e il nome scritto per gli altri;
  - il modo di mostrare la destinazione di un riferimento (`label`), quando l'identificatore è sintetico: lo usano
    l'avviso e il dettaglio di un riferimento non risolto. Negli avvisi che un adattatore scrive, i parametri nominano
    l'elemento con la sua intestazione, non con l'identificatore sintetico, che non si mostra;
  - i testi che un cambiamento propone per un elemento (`proposals`: il cambiamento e il punto del file in cui è
    scritto il testo), che il pannello di dettaglio mostra accanto al testo corrente. Il dettaglio riceve quindi il
    modo di leggere il testo di ogni file, non solo quello del documento dell'elemento;
  - il numero delle decisioni contenute, sul nodo di un registro come su quello di un cambiamento.
- L'interfaccia può cambiare finché non è pubblica (ADR-012 D1). Un prototipo dell'adattatore OpenSpec (PLAN-2,
  tappa 3), molto diverso dal formato architecture-centric, l'ha verificata, e la composizione dei formati (tappa 4)
  l'ha completata: le differenze che hanno richiesto sono quelle dei punti precedenti.

### D5. Confini tra le cartelle, controllati in automatico

| Cartella | Può usare | Non può usare |
|---|---|---|
| `model/` | `protocol` | tutto il resto |
| `kit/` | `model/`, markdown-it | `formats/`, `pipeline/` |
| `formats/<formato>/` | `model/`, `kit/`, `formats/adapter.ts` | gli altri formati, `formats/index.ts`, `pipeline/`, `render/`, `layout/` |
| `formats/adapter.ts`, `formats/compose.ts`, `formats/index.ts` | `model/`, `kit/`, i formati | `pipeline/` |
| `pipeline/`, `render/`, `layout/` | `model/`, `kit/`, `formats/adapter.ts`, `formats/compose.ts`, `formats/index.ts`, `pipeline/` | i singoli formati |

Tutte le cartelle possono usare i moduli comuni del nucleo (`markdown.ts`, `html.ts`, `diagrams.ts`). ESLint fa
fallire la verifica quando un import viola la tabella, come per i pacchetti (ADR-010 D2).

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
