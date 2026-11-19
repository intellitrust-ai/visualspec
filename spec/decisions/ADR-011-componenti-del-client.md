# ADR 011 - I componenti del client vengono da Spartan UI e da Angular CDK, con Tailwind

- **Stato:** ✅ accettato
- **Data:** 2026-11-12
- **Decisore:** PO
- **Correlato:** [Req-4](../requirements/REQ-04-viste-dei-documenti.md), [Req-16](../requirements/REQ-16-documenti-di-grandi-dimensioni.md), [Req-18](../requirements/REQ-18-lingua-dell-interfaccia.md)
- **Presuppone:** [ADR-5](./ADR-005-typescript-node-angular.md), [ADR-9](./ADR-009-distribuzione.md), [ADR-10](./ADR-010-struttura-del-repository.md)

## Contesto

Il client è un'applicazione Angular (ADR-005 D2). Il guscio usa pochi componenti: albero dei file con filtro,
pulsanti, caselle di scelta, selettore a due o più voci (Grafo / Documento, lingua), etichette, messaggi, indicatore
di caricamento, e poi la ricerca con l'elenco dei risultati, i filtri, il pannello di dettaglio ridimensionabile e la
finestra dei conflitti. Le viste grafiche non usano componenti: sono disegnate con JointJS (ADR-003).

La libreria dei componenti deve:
- avere una licenza compatibile con la distribuzione MIT di VisualSpec (ADR-009 D4), senza chiavi da rinnovare;
- coprire questi componenti con un aspetto sobrio;
- non mettere lavoro nel percorso del trascinamento (ADR-005 D3).

## Opzioni considerate

**PrimeNG.** Copre quasi tutti i componenti del guscio, ma le versioni attuali sono sotto la PrimeUI License,
commerciale: una chiave da rinnovare ogni anno, una licenza da verificare per la ridistribuzione nel pacchetto npm, un
avviso nelle copie installate se la chiave scade. Le versioni ancora con licenza MIT sono vecchie e non seguono
Angular.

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

Il PO ha scelto Spartan UI con l'albero di Angular CDK il 2026-11-12, dopo averne valutato l'aspetto nel client.

## Decisioni

### D1. I componenti del client vengono da Spartan UI, con Tailwind

- I componenti con stile sono quelli *helm* di Spartan, copiati in `packages/client/src/ui/` e importati con
  l'alias `@spartan-ng/helm/<nome>`; il comportamento viene da `@spartan-ng/brain`. Il tema è quello neutro.
- Gli stili si scrivono con Tailwind 4, compilato durante la build del client: nel pacchetto pubblicato c'è solo il
  CSS risultante.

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
| Elenco dei file e pannello di dettaglio ridimensionabili | maniglia nostra (D5) |
| Finestra dei conflitti (tappa 7) | dialog o alert dialog di Spartan |

### D2. L'albero dei file usa Angular CDK, con l'aspetto di Spartan

Spartan non ha un albero. L'elenco dei file usa `CdkTree` con nodi annidati, che porta la struttura, i ruoli e gli
attributi ARIA (`tree`, `treeitem`, `aria-expanded`, `aria-level`, posizione nel gruppo) e la navigazione da
tastiera. Sono codice nostro la selezione (`aria-selected`), l'apertura con clic o con Invio, il filtro e l'aspetto
delle voci, che riprende le classi del menu del sidebar di Spartan. Il componente sidebar di Spartan non si usa:
porta con sé altri componenti e un servizio per gli schermi piccoli che non servono.

Angular Aria non si usa: per un albero con una sola voce selezionata la differenza dal CDK è piccola e non giustifica
un'altra libreria. Resta la soluzione di riserva se l'albero del CDK si rivelasse insufficiente, con la stessa
licenza e lo stesso approccio.

### D3. ⚠️ I componenti *helm* applicano le classi con i binding di Angular, senza osservatori globali

I componenti *helm* originali applicano le classi con una funzione di Spartan, `classes()`, che registra un
`MutationObserver` su tutto il documento: riceve ogni cambio di classe della pagina, compresi quelli degli elementi
di JointJS durante il trascinamento. Nel progetto questa funzione non si usa: ogni componente calcola le sue classi in
un `computed`, fondendo con `hlm()` (`tailwind-merge`) le classi della variante e quelle ricevute dall'input `class`,
e le applica con un binding `[class]` dell'host. Le classi aggiunte allo stesso elemento con `[class.nome]` non
passano da `tailwind-merge`: si usano solo per classi che non entrano in conflitto con quelle di Tailwind.

È un'applicazione di ADR-005 D3: niente lavoro globale che si attivi durante il trascinamento.

### D4. Il codice *helm* è nostro; il generatore di Spartan non è una dipendenza del progetto

- Un componente nuovo si aggiunge con il generatore di Spartan (`@spartan-ng/cli`) eseguito al momento (`npx`, con
  `components.json` nel client) oppure copiandolo a mano dal repository di Spartan. Il generatore, che porta con sé
  molte dipendenze di sviluppo, non resta tra le dipendenze.
- Il codice copiato si adatta alle regole del progetto (TypeScript, ESLint, Prettier, D3). Le icone che i componenti
  prendono da `@ng-icons` si scrivono come SVG nel componente, senza la libreria.
- Un aggiornamento di `@spartan-ng/brain` si verifica con i componenti *helm* già copiati, che non si aggiornano da
  soli.

### D5. Le maniglie dei pannelli sono un componente nostro

L'elenco dei file e il pannello di dettaglio si allargano e si restringono con una maniglia sul loro bordo, lo stesso
componente per entrambi. Il *resizable* di Spartan non si usa: riorganizza la pagina in un gruppo di pannelli con le
proprie proporzioni, mentre qui ogni pannello è una colonna della griglia della pagina con una larghezza in pixel, e
durante il trascinamento la maniglia scrive solo una variabile CSS, senza aggiornare lo stato di Angular (ADR-005
D3). La maniglia ha il ruolo `separator` e si usa anche con i tasti freccia; il doppio clic torna alla larghezza
iniziale, e la larghezza scelta è ricordata dal browser.

## Conseguenze

- Le librerie dei componenti hanno licenza MIT (Spartan UI, Angular CDK, Tailwind, `clsx`, `tailwind-merge`,
  `tw-animate-css`), tranne `class-variance-authority` (Apache-2.0), compatibile con la distribuzione MIT; le icone
  di Lucide scritte nei componenti sono ISC. Le loro licenze vanno nel file delle terze parti del pacchetto
  (ADR-009 D2), insieme a quelle delle altre parti del client, che non sono tutte MIT (es. JointJS, ELK).
- Spartan è un progetto della comunità: se smettesse di essere mantenuto, i componenti *helm* restano nel
  repository e funzionano; dipenderemmo solo da `@spartan-ng/brain`, sostituibile con il CDK o con Angular Aria
  componente per componente.
- I template del client contengono le classi di Tailwind; i colori e le misure comuni vengono dalle variabili del
  tema (`--primary`, `--border`, `--sidebar-*`), non da valori scritti nei componenti.
