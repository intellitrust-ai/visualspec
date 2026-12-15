# PLAN 1 - Prima versione pubblicabile
- **Stato:** 🟢 implementato
- **Data:** 2026-11-07
- **Realizza:** Req-1.\*, Req-2.\*, Req-3.\*, Req-4.\*, Req-5.\*, Req-6.\*, Req-7.\*, Req-8.\*, Req-9.\*, Req-10.\*, Req-11.\*, Req-12.\*, Req-13.\*, Req-14.\*, Req-15.\*, Req-16.\*, Req-17.\*, Req-18.\*, Req-19.\*,
  Req-21.1, Req-21.2, Req-21.3, Req-21.4, Req-21.5, Req-21.6, Req-21.7, Req-21.8, Req-21.9,
  [ADR-1](../decisions/ADR-001-posizionamento-nodi-tramite-annotazioni.md), [ADR-2](../decisions/ADR-002-server-locale-e-browser.md), [ADR-3](../decisions/ADR-003-libreria-diagrammi-jointjs.md), [ADR-4](../decisions/ADR-004-diagrammi-con-archyne-incorporato.md), [ADR-5](../decisions/ADR-005-typescript-node-angular.md), [ADR-6](../decisions/ADR-006-lettura-dei-documenti.md), [ADR-7](../decisions/ADR-007-layout-automatico.md), [ADR-8](../decisions/ADR-008-aggiornamento-automatico.md), [ADR-9](../decisions/ADR-009-distribuzione.md), [ADR-10](../decisions/ADR-010-struttura-del-repository.md), [ADR-11](../decisions/ADR-011-componenti-del-client.md)

Questo piano ordina il lavoro per passare dallo scheletro del repository (ADR-010) a una prima versione pubblicabile.
Le tappe seguono le dipendenze tra le parti: prima il nucleo, che non dipende da nient'altro, poi il server che lo
espone, poi il client che lo mostra, infine le funzioni che scrivono (layout, diagrammi) e la distribuzione.

> Nota (2026-11-21): quando questo piano è stato scritto il formato architecture-centric era l'unico. I Requisiti 1,
> 2, 9 e 17 sono stati poi resi indipendenti dal formato (Requisito 20), e ciò che descrivevano di questo formato è
> passato nei Requisiti da 21.1 a 21.9. Questo piano li realizza solo per il formato architecture-centric: il
> supporto di più formati non fa parte di questo piano.

Ogni tappa termina con il codice provato e i documenti aggiornati (vedi "Regole comuni"). Le dimensioni sono relative
(S piccola, M media, L grande) e servono solo a confrontare le tappe tra loro.

## Prima di iniziare: azioni del PO

Alcuni passi dipendono da azioni che solo il PO può fare. Nessuna blocca le prime tappe.

| Azione | Serve per | Tappa |
|---|---|---|
| ~~Portare a ✅ accettato gli ADR già approvati~~ fatto: ADR-001…010 accettati | Sapere su quali decisioni si costruisce | subito |
| ~~Creare un tag del fork di archyne e la release con i pacchetti compilati~~ fatto: `intellitrust-1.5.0-alpha.1.1`, con SysML, la correzione del caricamento incorporato e `pan=drag` (ADR-004 D6) | Editor dei diagrammi e `archyne-render` | 7 |
| ~~Rendere pubblico il repository, creare l'organizzazione npm `intellitrust-ai`, configurare la pubblicazione~~ fatto: il pacchetto è `@intellitrust-ai/visualspec`, con il workflow di rilascio come editore fidato (ADR-009 D4) | Pubblicazione | 8 |

## Tappa 0 - Scheletro ✅

Fatta: workspace, quattro pacchetti, server con token e controlli di Host e Origin, client Angular senza zone.js,
ESLint con i confini tra pacchetti, Vitest, Playwright, CI e pubblicazione (ADR-010).

## Tappa 1 - Lettura dei documenti (nucleo) · L ✅

Fatta: `packages/core/src/read/`, con i test in `packages/core/test/`.

Obiettivo: dal testo dei file al **documento letto**, con avvisi, secondo [format-archcentric.md](./format-archcentric.md). Solo `core`.

- Scoperta dei file: dato l'elenco dei percorsi, trovare la cartella delle specifiche e riconoscere requisiti
  (`requirements.md`, `requirements/REQ-*.md`), ADR (`decisions.md`, `decisions/`, `adr/`), altri markdown e file di
  diagramma (format-archcentric.md, sezione 1; Requisito 8.1). Funzione pura: l'elenco lo fornirà il server.
- Regole comuni: blocchi di attributi con righe di continuazione, separatori, valori di stato (format-archcentric.md, sezione 2).
- Requisiti, nel file unico e in un file per requisito: titoli, identificatori con i numeri normalizzati, gerarchia
  per prefisso anche tra file diversi, attributi; avvisi per duplicati tra forme e titoli non riconosciuti
  (format-archcentric.md, sezione 3; Requisiti 1.1, 1.2, 1.3).
- ADR, in un file per ADR e in `decisions.md` con i titoli abbassati di un livello: numero, attributi, sezioni con i
  sinonimi, i quattro formati di decisione, addendum che continuano la numerazione (format-archcentric.md, sezione 4; Requisiti
  2.1, 2.2, 2.3).
- Piani della cartella `plans/`: numero, intestazione con `Realizza` e gli altri attributi (format-archcentric.md, sezione 7;
  Requisito 17).
- Riferimenti tramite link anche verso i file di requisito, verso `decisions.md` con le sue ancore e verso i piani
  (format-archcentric.md, sezione 6.1).
- Riferimenti grezzi: link (solo la destinazione), identificatori nel testo con le regole su `Dn`, attributi di
  relazione (format-archcentric.md, sezione 6), cercati solo nei token di testo e nei link (ADR-006 D1).
- Avvisi con file e riga, lettura che non lancia mai eccezioni (Requisito 14; ADR-006 D3).

Verifica:
- casi di prova: i documenti di `spec/`, gli esempi della proposal estratti dai blocchi di codice, un caso costruito
  per ogni avviso (ADR-006 D5);
- un risultato atteso salvato per `spec/` (test di non regressione);
- lettura degli ADR di SAFE come prova realistica, in sola lettura e solo se presenti sulla macchina: non si
  copiano nel repository.

## Tappa 2 - Risoluzione e proiezione (nucleo) · M ✅

Fatta: `packages/core/src/resolve/` e `packages/core/src/project/`, i tipi delle viste in `packages/protocol`, con i test
in `packages/core/test/` (il grafo sintetico è in `test/synthetic.ts`).

Obiettivo: dal progetto letto alle **viste** di model.md, sezione 5. Solo `core`.

- Risoluzione: normalizzazione degli identificatori, riferimenti risolti e non risolti con avvisi, relazioni
  tipizzate con i tipi noti e i sinonimi, la relazione tipizzata che nasconde la citazione, ADR superati (Requisiti
  9, 9.1, 9.2, 9.3).
- Proiezione delle viste `requirements`, `Req-N` (un file di requisito), `ADR-NNN`, `PLAN-N` e `all`: nodi esterni in ingresso e in uscita, ADR esterni come
  nodo unico con l'etichetta delle decisioni, collegamenti uniti con il loro numero, contenimenti (Requisiti 3, 3.1,
  3.2, 4, 4.1, 4.2).
- Filtri e citazioni nascoste per impostazione predefinita, insieme ai nodi esterni collegati solo da citazioni
  (Requisito 11).
- Ricerca testuale su identificatore, titolo e testo (Requisito 11).
- I tipi delle viste entrano in `protocol`: sono il contratto della tappa 3.

Verifica: test di proiezione su `spec/` (le viste di ADR-004 e di PLAN-1 come test di non regressione) e sul grafo
sintetico di 350 elementi, misurandone il tempo (Requisito 16).

## Tappa 3 - Server in sola lettura · M ✅

Fatta: il rendering HTML in `packages/core/src/render/`, il dettaglio e l'elenco dei file in
`packages/core/src/project/`, l'adattatore, il progetto e il selettore in `packages/server/src/project/`, le API in
`packages/server/src/http/api.ts`, i tipi delle risposte in `packages/protocol`, l'end-to-end in `e2e/api.spec.ts`.

Obiettivo: il server legge una cartella e risponde alle richieste di ADR-006 D2.

- Adattatore per il file system: elenco dei file, lettura UTF-8 con il BOM ignorato (ADR-006 D4), nessun percorso
  fuori dal progetto (ADR-002 D3).
- Selettore delle cartelle quando il comando è avviato senza cartella (ADR-002 D2).
- API: elenco dei file con stati e avvisi, vista, documento in HTML (riferimenti marcati, segnaposto numerati dei
  diagrammi, testo Mermaid dei blocchi), dettaglio di un elemento, ricerca.
- Rendering HTML nel nucleo, con la stessa configurazione di markdown-it della lettura (ADR-006 D1).

Verifica: test delle API su cartelle temporanee; prove di sicurezza (percorsi fuori dal progetto, token, Host,
Origin); end-to-end con `spec/` come progetto.

## Tappa 4 - Client: guscio e vista grafica · L ✅

Fatta: il guscio in `packages/client/src/app/` (`app.ts`, l'elenco dei file in `files/`, la navigazione sulla
cronologia del browser in `navigation.ts`, il selettore delle cartelle in `project/`), la vista grafica in
`packages/client/src/app/graph/` (notazione, layout ELK nel web worker, JointJS dietro il confine di `diagram.ts`),
gli end-to-end in `e2e/navigation.spec.ts` e la misura in `e2e/performance.spec.ts`, sul grafo sintetico servito da
`e2e/synthetic-server.ts`. Misura del 2026-11-10: trascinando il nodo più collegato della vista d'insieme del grafo
sintetico (350 nodi, 609 collegamenti) si hanno circa 60 fotogrammi al secondo; il primo disegno richiede circa
1,4 s. La misura va ripetuta nella tappa 5 con il pannello di dettaglio aperto.

Dopo la prova della tappa: la rotella del mouse ingrandisce e riduce la vista grafica (Shift + rotella la sposta), e
l'interfaccia è in italiano e in inglese con un selettore (Requisito 18), con i testi del client in
`packages/client/src/app/i18n.ts`. Restano in italiano gli avvisi, che il nucleo scrive già come testo: si traducono
nella tappa 5. In cima all'elenco dei file, separate dai file, ci sono ora la vista d'insieme e le viste di tutti i
requisiti, di tutte le decisioni (`decisions`) e di tutti i piani (`plans`), con un'icona per categoria ripetuta sui
file riconosciuti di quella categoria (Requisiti 4, 4.1 e 4.4).

Obiettivo: consultare il progetto nel browser, in sola lettura.

- Guscio con i componenti di Spartan UI (ADR-011): elenco dei file a sinistra (Requisito 4), selettore Grafo / Documento, apertura della vista
  d'insieme con le sue opzioni.
- Componente JointJS dietro il confine di ADR-003 D3, con la notazione semplice valutata nel prototipo
  (Requisito 3.1): identificatore in testa, stato a colori, tipi di relazione distinti dal colore e dall'etichetta
  (Requisito 9.2).
- Layout automatico con ELK in un web worker, viste automatiche non salvate (ADR-007 D1 e D2).
- Navigazione: clic su un nodo esterno, ritorno alla vista precedente, evidenziazione dei nodi collegati (Requisiti 4
  e 10).

**Controllo delle prestazioni, da fare appena la vista grafica disegna il grafo grande.** Trascinare il nodo più
collegato del grafo sintetico con il pannello di dettaglio aperto. L'obiettivo è 60 fotogrammi al secondo, con i
collegamenti instradati come in ADR-003 D2 e gli eventi di JointJS fuori dal rilevamento dei cambiamenti di Angular
(ADR-005 D3). Se non si raggiunge, si rivedono questi ADR prima di proseguire.

Verifica: test dei componenti; end-to-end di navigazione su `spec/`; la misura di prestazioni registrata in un test
Playwright ripetibile.

## Tappa 5 - Client: vista documento, dettaglio, ricerca e filtri · M ✅

Fatta: la vista documento in `packages/client/src/app/document/`, con l'HTML ripulito da DOMPurify e i clic sui link
in `content/rich-html.ts` (il `DomSanitizer` di Angular toglie gli attributi `data-*` dei riferimenti); il pannello di
dettaglio in `detail/`, la ricerca in `search/`, i filtri in `filters/` e l'elenco degli avvisi in `warnings/`. Gli
avvisi hanno un tipo e dei parametri (`WarningParams` in `packages/protocol`) e il client ne compone il testo in
`i18n.ts`; l'HTML dei documenti segna la riga dei blocchi (`data-line`), così un avviso senza elemento porta al suo
punto del documento, e l'elenco dei file indica i tipi di relazione del progetto per il filtro. Gli end-to-end sono in
`e2e/browsing.spec.ts`, anche su un piccolo progetto con avvisi (`e2e/warnings/`). Misura del 2026-11-14 con il
nodo più collegato selezionato e il pannello di dettaglio aperto: circa 60 fotogrammi al secondo durante il
trascinamento, primo disegno in circa 1,4 s. I diagrammi disegnati nella vista documento e l'editor dei file di
diagramma sono della tappa 7.

- Vista documento: HTML ricevuto dal server, ripulito prima dell'inserimento (ADR-005), riferimenti cliccabili,
  passaggio tra vista documento e vista grafica sullo stesso elemento (Requisito 4.3). I diagrammi qui sono ancora
  segnaposto con il testo Mermaid: si disegnano nella tappa 7.
- Pannello di dettaglio con testo, attributi, relazioni in ingresso e in uscita e citazioni sempre elencate
  (Requisiti 10 e 11).
- Ricerca, filtri, elenco degli avvisi con passaggio all'elemento coinvolto (Requisiti 11 e 14).
- Avvisi nella lingua dell'interfaccia (Requisito 18): il nucleo li descrive con un codice e i loro parametri, e il
  client ne compone il testo. Tutti i testi nuovi della tappa passano dal dizionario di `i18n.ts`.

Verifica: end-to-end dei percorsi principali di consultazione; la misura di `e2e/performance.spec.ts` ripetuta con il
pannello di dettaglio aperto (ADR-005 D3).

## Tappa 6 - Layout salvato e modifica delle frecce · L ✅

Fatta: il file `visualspec.layout` in `packages/core/src/layout/` (lettura, scrittura, voci orfane), la scrittura sul
disco in `packages/server/src/project/project.ts` (in memoria subito, sul disco poco dopo, una scrittura per le
modifiche ravvicinate e in modo atomico) e le API `PUT`/`DELETE /api/layout` e `POST /api/layout/orphans`; nel client
il salvataggio e gli strumenti dei collegamenti in `graph/diagram.ts`, il posizionamento incrementale in
`graph/incremental.ts` e gli ancoraggi in `graph/shapes.ts`. Gli end-to-end, su una copia temporanea di
`e2e/layout/` con il server riavviato dalla prova, sono in `e2e/layout.spec.ts`. Gli ancoraggi si scrivono come lato e
posizione lungo il lato (ADR-001 D2). Il percorso ortogonale usa un router nostro, che passa per gli snodi ad angoli
retti senza aggirare i nodi: il router `orthogonal` di JointJS aggiungeva giri ai percorsi di ELK. Misura del
2026-11-16: circa 59 fotogrammi al secondo durante il trascinamento sul grafo sintetico, primo disegno in circa 1,4 s.

- File `visualspec.layout`: lettura tollerante con avvisi, scrittura deterministica e raggruppata, voci orfane
  conservate e comando per eliminarle (ADR-001; Requisito 5.1).
- Vista fissata per intero alla prima modifica, ripristino del layout automatico (ADR-007 D2).
- Posizionamento incrementale degli elementi nuovi in una vista fissata (ADR-007 D3).
- Modifica delle frecce, livello 1: snodi, ancoraggi, percorso diretto od ortogonale, `manhattan` solo alla fine del
  trascinamento (ADR-003 D2; ADR-007 D4; Requisito 5).

Verifica: test del formato del file; casi dedicati al posizionamento incrementale (figli aggiunti, nodi isolati,
viste dense); end-to-end che sposta un nodo, riavvia il server e ritrova la posizione.

## Tappa 7 - Aggiornamento automatico e diagrammi · L ✅

Fatta. L'aggiornamento automatico: l'osservazione in `packages/server/src/project/watch.ts`, la rilettura in
`Project.refresh` (`packages/server/src/project/project.ts`), che rilegge solo i file cambiati e risolve di nuovo il
progetto (circa 25 ms sul grafo sintetico, misura del 2026-11-17), il WebSocket in `packages/server/src/http/events.ts`
e, nel client, `live/live.ts`. I diagrammi: la sostituzione di un blocco in `packages/core/src/diagrams.ts`
(`replaceDiagramBlock`), lettura, scrittura e creazione in `Project` e in `/api/diagram`, archyne servito su
`/archyne/` dal pacchetto `archyne` di npm (ADR-004 D6), l'editor in `packages/client/src/app/diagram/diagram-editor.ts` e
il disegno nella vista documento in `diagram/draw.ts`, con `archyne-render` e Mermaid se non riesce a disegnare. Gli
end-to-end sono in `e2e/refresh.spec.ts` e `e2e/diagrams.spec.ts`.

Aggiornamento automatico (ADR-008):
- osservazione con chokidar, raggruppamento degli eventi, opzione `--poll`;
- riconoscimento delle proprie scritture tramite l'impronta del contenuto;
- WebSocket con token e controllo di Origin, messaggi `project`, `layout`, `diagram`;
- il client richiede di nuovo solo ciò che mostra e mantiene vista e selezione (Requisito 13).

Diagrammi (ADR-004; Requisito 15), con i pacchetti `archyne` e `archyne-render` di npm:
- archyne servito dal server e incorporato in un iframe con il suo protocollo di messaggi;
- file `.mermaid`: apertura, salvataggio, creazione;
- blocchi nei documenti: scrittura per blocco con il controllo sul testo di partenza, fine riga preservati, conflitti
  (ADR-004 D3; ADR-006 D4);
- disegno dei diagrammi nella vista documento con `archyne-render` (ADR-004 D5).

Verifica: end-to-end con modifiche ai file durante l'uso, con più schede aperte, e con conflitti su un blocco; test
che una scrittura di blocco lascia il resto del file identico byte per byte.

## Tappa 8 - Prima versione pubblicata · S ✅

Fatto. Il file delle licenze, `THIRD-PARTY-NOTICES.md`, è scritto dalla build in
`packages/server/scripts/notices.mjs`; i testi delle licenze di Spartan UI e di Lucide, che nessun pacchetto installato
contiene, sono in `packages/server/scripts/licenses/`. Il README per npm è `packages/server/README.md` e la versione è
`0.1.0`. Il pacchetto si è provato installandolo da `npm pack` in una cartella vuota: comando, API, client e archyne
funzionano senza altre dipendenze. Misura del 2026-11-19: sul grafo sintetico circa 60 fotogrammi al secondo durante
il trascinamento, primo disegno in circa 1,4 s; sugli ADR di SAFE (52 ADR, 271 decisioni) circa 59 fotogrammi al
secondo sia nella vista d'insieme sia in quella di tutte le decisioni (323 nodi, 423 collegamenti), primo disegno
sotto il secondo. La misura su SAFE si ripete con `SAFE_DOCS=… npm run test:e2e`. La `0.1.0` non è stata
pubblicata: la prima versione pubblicata è la `0.2.0`, che comprende anche PLAN-2 e PLAN-3, uscita dal tag `v0.2.0`
con la provenienza di npm.

Aggiunto prima della pubblicazione: il tema scuro (Requisito 19). Il servizio è `packages/client/src/app/theme.ts`
(classe `dark` sulla radice, scelta ricordata nel browser, tema del sistema seguito anche mentre la pagina è aperta),
con il selettore accanto a quello della lingua; i colori dei nostri componenti sono variabili `--vs-*` di
`styles.css`, quelli della vista grafica le due tavolozze di `graph/notation.ts` (JointJS scrive i colori come
attributi SVG, dove le variabili CSS non valgono), e i diagrammi della vista documento si disegnano nel tema attuale.
L'editor dei diagrammi segue il tema di VisualSpec: senza una scelta salvata, archyne incorporato parte dal tema del
sistema (dalla versione 1.7.0-alpha.1, ADR-004 D6), e dentro l'iframe la preferenza del sistema è il `color-scheme`
della pagina che lo contiene, che `styles.css` imposta per ogni tema. Lo verifica `e2e/diagrams.spec.ts`.

- File delle licenze di terze parti nel pacchetto (ADR-009 D2), README per npm. Per i componenti del client
  ([ADR-11](../decisions/ADR-011-componenti-del-client.md)) il file comprende Spartan UI (`@spartan-ng/brain` e i
  componenti *helm* copiati in `packages/client/src/ui/`, MIT), Angular CDK (MIT), Tailwind CSS (MIT, solo per il
  CSS generato), `clsx`, `tailwind-merge` e `tw-animate-css` (MIT), `class-variance-authority` (Apache-2.0), le icone di Lucide scritte nei componenti checkbox e spinner e nel selettore del tema (ISC). Per la vista documento comprende DOMPurify (MPL-2.0 o Apache-2.0, a scelta: si usa la Apache-2.0).
- Verifica finale delle prestazioni con il grafo grande e con gli ADR di SAFE (Requisito 16).
- Prova della pipeline di pubblicazione e prima versione su npm (`0.2.0`, con PLAN-2) (ADR-009 D3 e D4).

## Cosa si può fare in parallelo

- Le tappe 1 e 2 (nucleo) e la parte del guscio della tappa 4 sono indipendenti, se il client lavora su risposte di
  prova costruite con i tipi di `protocol`.
- L'aggiornamento automatico (prima metà della tappa 7) dipende solo dalla tappa 3 e può essere anticipato.

## Rischi principali

| Rischio | Dove emerge | Come si affronta |
|---|---|---|
| Trascinamento lento sul grafo grande | Tappa 4 | Misura appena possibile; regole di ADR-003 D2 e ADR-005 D3; se non bastano, si rivedono gli ADR |
| Il posizionamento incrementale produce viste disordinate | Tappa 6 | Casi di prova dedicati; ripristino del layout automatico sempre disponibile |
| Comportamenti di archyne incorporato non previsti (rete, gestione dei file) | Tappa 7 | Prova rapida dell'iframe con il pacchetto, prima del resto della tappa; i difetti trovati si propongono al progetto originale, e nel frattempo si correggono nel fork del PO (ADR-004 D6) |
| Documenti reali che il formato non prevede | Tappa 1 | Prova con gli ADR di SAFE; le differenze si discutono e finiscono in format-archcentric.md |
| Dipendenze in rapida evoluzione (Angular, Spartan UI, Tailwind, TypeScript 7) | Sempre | Versioni fissate nel `package-lock.json`, aggiornamenti pianificati (ADR-005) |

## Regole comuni a ogni tappa

- Test unitari per ogni regola nuova, e almeno un percorso end-to-end per ogni funzione visibile all'utente.
- `npm run lint`, `npm run typecheck`, `npm test` e `npm run test:e2e` verdi prima di chiudere la tappa.
- Se l'implementazione mostra che un requisito o un ADR va cambiato, si cambia prima il documento e poi il codice
  (CLAUDE.md). I requisiti realizzati passano a 🟢 implementato.
- I documenti di `spec/` restano conformi al formato: sono anche casi di prova.
