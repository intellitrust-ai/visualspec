# ADR 011 - I componenti del client vengono da Spartan UI e da Angular CDK, con Tailwind

- **Stato:** ✅ accettato
- **Data:** 2026-11-12
- **Decisore:** PO
- **Correlato:** [Req-4](../requirements.md#req-4), [Req-16](../requirements.md#req-16), [Req-18](../requirements.md#req-18)
- **Presuppone:** [ADR-5](./ADR-005-typescript-node-angular-primeng.md), [ADR-9](./ADR-009-distribuzione.md), [ADR-10](./ADR-010-struttura-del-repository.md)
- **Sostituisce:** [ADR-5 D4](./ADR-005-typescript-node-angular-primeng.md#d4)
- **Sostituisce in parte:** [ADR-5 D2](./ADR-005-typescript-node-angular-primeng.md#d2)

## Contesto

ADR-005 D2 sceglie PrimeNG per i componenti del client. L'addendum del 2026-11-10 di ADR-005 ha rilevato che PrimeNG
22 è sotto la PrimeUI License, commerciale, e ADR-005 D4 lo usa con una chiave Community valida fino al 2027-10-27.
La chiave va rinnovata ogni anno, ogni versione pubblicata deve contenerne una valida per tutto il tempo in cui verrà
usata, e resta da verificare che la licenza permetta di includere PrimeNG nel pacchetto npm di VisualSpec, che è
distribuito con licenza MIT (ADR-009 D4).

Il guscio usa pochi componenti. Alla fine della tappa 4 di [PLAN-1](../plans/PLAN-1-prima-versione.md) sono: albero
dei file con filtro, pulsanti, caselle di scelta, selettore a due o più voci (Grafo / Documento, lingua), etichette,
messaggi, indicatore di caricamento. Le tappe successive aggiungono la ricerca con l'elenco dei risultati, i filtri,
il pannello di dettaglio ridimensionabile (tappa 5) e la finestra dei conflitti (tappa 7). Le viste grafiche non
usano componenti: sono disegnate con JointJS (ADR-003).

Serve quindi una libreria con licenza compatibile con MIT, che copra questi componenti, con un aspetto sobrio, e che
non metta lavoro nel percorso del trascinamento (ADR-005 D3).

## Opzioni considerate

**Restare con PrimeNG e la chiave** (ADR-005 D4). Nessun lavoro subito, ma la licenza commerciale resta: rinnovo
annuale, verifica della ridistribuzione, avviso nelle copie installate se la chiave scade.

**Una versione di PrimeNG ancora con licenza MIT.** Vuol dire fermarsi a una versione vecchia, non allineata ad
Angular 22 e senza aggiornamenti.

**Angular Material**, con Angular CDK. Componenti completi e mantenuti dal gruppo di Angular, licenza MIT. L'aspetto
è quello di Material Design, riconoscibile anche con un tema sobrio (densità, forme, colori neutri): renderlo neutro
vuol dire lavorare contro il suo sistema di design. Non ha un pannello ridimensionabile.

**Angular CDK e Angular Aria, con CSS nostro.** Componenti senza stile (headless) del gruppo di Angular, licenza MIT:
Aria copre albero, listbox, combobox, menu, schede, barra degli strumenti; il CDK sovrapposizioni, finestre, albero,
tastiera. L'aspetto è tutto da disegnare, e non ci sono pannello ridimensionabile, pulsanti, caselle ed etichette
pronti.

**Spartan UI, con Tailwind.** L'equivalente per Angular di shadcn/ui, licenza MIT: una libreria senza stile
(`@spartan-ng/brain`, basata sul CDK e scritta con i signals) e componenti con stile (*helm*) che non si installano
ma si copiano nel progetto, dove diventano codice nostro. Aspetto sobrio e moderno, già pronto. Copre pulsanti,
caselle, selettori, etichette, messaggi, indicatore di caricamento, combobox, finestre e pannelli ridimensionabili;
**non ha un albero**. Richiede Tailwind 4. È un progetto della comunità, giovane ma attivo.

Scartata: NG-ZORRO (licenza MIT, ma con il sistema di design di Ant Design e molto più ampia del necessario).

## Prova

La scelta di Spartan è stata provata il 2026-11-12 nel branch `prova/spartan-ui`: l'elenco dei file è stato rifatto
con l'albero del CDK e l'aspetto del menu del sidebar di Spartan, i selettori della lingua e Grafo / Documento con il
`toggle-group` di Spartan; il resto è rimasto PrimeNG. Esiti:
- i test unitari e quelli end-to-end passano, compresa una prova nuova dell'albero da tastiera e del filtro;
- il trascinamento del nodo più collegato del grafo grande resta a circa 59,5 fotogrammi al secondo, come prima;
- l'albero del CDK imposta da solo i ruoli e gli attributi ARIA (`tree`, `treeitem`, `aria-expanded`, `aria-level`,
  posizione nel gruppo) e la navigazione da tastiera; la selezione (`aria-selected`) e l'apertura di un file con
  Invio sono codice nostro;
- il codice *helm* generato non rispetta tutte le nostre regole di TypeScript (import di soli tipi con
  `verbatimModuleSyntax`) e va adattato;
- il generatore di Spartan (`@spartan-ng/cli`) aggiunge molte dipendenze di sviluppo, tra cui Nx, con avvisi di
  `npm audit` solo in queste ultime;
- i componenti *helm* applicano le classi con una funzione (`classes()`) che registra un unico `MutationObserver` su
  tutto il documento: riceve ogni cambio di classe della pagina, compresi quelli degli elementi di JointJS. Nella
  misura non costa nulla di visibile, ma è lavoro globale vicino al percorso del trascinamento;
- Tailwind e PrimeNG convivono durante la migrazione: il reset di Tailwind è in un layer CSS a priorità più bassa.

Il PO ha valutato l'aspetto della prova e ha accettato questo ADR il 2026-11-12.

## Decisioni

### D1. I componenti del client vengono da Spartan UI, con Tailwind; PrimeNG si toglie

- I componenti con stile sono quelli *helm* di Spartan, copiati in `packages/client/src/ui/` e importati con
  l'alias `@spartan-ng/helm/<nome>`; il comportamento viene da `@spartan-ng/brain`. Il tema è quello neutro.
- Gli stili si scrivono con Tailwind 4, compilato durante la build del client: nel pacchetto pubblicato c'è solo il
  CSS risultante.
- PrimeNG, i suoi temi, la chiave di licenza (`license.ts`) e l'opzione `license` di `providePrimeNG` si tolgono.
  Angular resta, come in ADR-005 D2.

Corrispondenza con i componenti di oggi e delle prossime tappe:

| Uso | Componente |
|---|---|
| Elenco dei file | albero del CDK (D2) |
| Pulsanti (Indietro, zoom) | `hlmBtn` |
| Grafo / Documento, lingua | `hlm-toggle-group` |
| Contenuto della vista d'insieme, filtri | checkbox di Spartan |
| Stato, avvisi | badge di Spartan |
| Messaggi di errore | alert di Spartan |
| Caricamento | spinner di Spartan |
| Ricerca (tappa 5) | combobox o autocomplete di Spartan |
| Pannello di dettaglio ridimensionabile (tappa 5) | resizable di Spartan |
| Finestra dei conflitti (tappa 7) | dialog o alert dialog di Spartan |

### D2. L'albero dei file usa Angular CDK, con l'aspetto di Spartan

Spartan non ha un albero. L'elenco dei file usa `CdkTree` con nodi annidati, che porta la struttura, i ruoli ARIA e
la tastiera; sono codice nostro la selezione, l'apertura con clic o con Invio, il filtro e l'aspetto delle voci, che
riprende le classi del menu del sidebar di Spartan. Il componente sidebar di Spartan non si usa: porta con sé altri
componenti e un servizio per gli schermi piccoli che non servono.

Angular Aria non si usa: per un albero con una sola voce selezionata la differenza dal CDK è piccola e non giustifica
un'altra libreria. Resta la soluzione di riserva se l'albero del CDK si rivelasse insufficiente, con la stessa
licenza e lo stesso approccio.

### D3. ⚠️ I componenti *helm* applicano le classi con i binding di Angular, senza osservatori globali

La funzione `classes()` di Spartan, con il suo `MutationObserver` su tutto il documento, si sostituisce in
`packages/client/src/ui/utils`: ogni componente calcola le sue classi in un `computed`, fondendo con `hlm()`
(`tailwind-merge`) le classi della variante e quelle ricevute dall'input `class`, e le applica con un binding
`[class]` dell'host. Le classi aggiunte allo stesso elemento con `[class.nome]` non passano da `tailwind-merge`: si
usano solo per classi che non entrano in conflitto con quelle di Tailwind.

È un'applicazione di ADR-005 D3: niente lavoro globale che si attivi durante il trascinamento. La misura di ADR-005
D3 si ripete dopo la migrazione.

### D4. Il codice *helm* è nostro; il generatore di Spartan non è una dipendenza del progetto

- Un componente nuovo si aggiunge con il generatore di Spartan eseguito al momento (`npx`, con `components.json` nel
  client) oppure copiandolo a mano dal repository di Spartan. Il generatore non resta tra le dipendenze.
- Il codice copiato si adatta alle regole del progetto (TypeScript, ESLint, Prettier, D3) e si mantiene come il resto
  del client.
- Un aggiornamento di `@spartan-ng/brain` si verifica con i componenti *helm* già copiati, che non si aggiornano da
  soli.

## Conseguenze

- Il client non ha più componenti con licenza commerciale: tutte le librerie incluse sono MIT, tranne
  `class-variance-authority` (Apache-2.0), compatibile con la distribuzione MIT. Le loro licenze vanno nel file delle
  terze parti del pacchetto (ADR-009 D2).
- Scompaiono le azioni del PO sulla licenza PrimeUI ([PLAN-1](../plans/PLAN-1-prima-versione.md)) e il rischio
  dell'avviso nelle copie installate.
- La migrazione si fa prima della tappa 5 di PLAN-1, così i componenti nuovi nascono già con Spartan.
- Una volta accettato questo ADR vanno aggiornati: ADR-005 (un addendum che rimanda qui per ADR-005 D2 e ADR-005 D4), ADR-009 D2
  (elenco delle parti incluse), ADR-010 D2 (librerie che il client può usare) e PLAN-1 (azione del PO, tappa 4,
  rischi).
- Spartan è un progetto della comunità: se smettesse di essere mantenuto, i componenti *helm* restano nel
  repository e funzionano; dipenderemmo solo da `@spartan-ng/brain`, sostituibile con il CDK o con Angular Aria
  componente per componente.
- I template del client contengono le classi di Tailwind; i colori e le misure comuni vengono dalle variabili del
  tema (`--primary`, `--border`, `--sidebar-*`), non da valori scritti nei componenti.
