# Da fare

Il codice della tappa 8 è pronto: file delle licenze, README per npm, pacchetto provato da
`npm pack`, prestazioni misurate. Resta la pubblicazione, che dipende da azioni del PO. Il peso del pacchetto (circa 22 MB da
scaricare, 75 MB installati, quasi tutto archyne) è accettato così com'è (ADR-009).

## 1. Azioni del PO prima della pubblicazione

- [ ] **Rendere pubblico il repository** `intellitrust-ai/visualspec` su GitHub.
  - Serve per la provenienza di npm (`--provenance`, ADR-009 D4): npm rifiuta la provenienza da un repository privato.
  - Prima di farlo, controllare che nella storia non ci siano file da non pubblicare (segreti, documenti di altri
    progetti). I documenti di SAFE non sono mai stati copiati nel repository: le prove li leggono solo da `SAFE_DOCS`.
- [ ] **Riservare il nome `visualspec` su npm** con l'account o l'organizzazione che pubblicherà.
  - Il nome era libero alla data di ADR-009; verificarlo con `npm view visualspec` (deve rispondere 404).
- [ ] **Scegliere come la pipeline si autentica su npm**, poi configurarlo:
  - *con un token* (come prevedono oggi ADR-009 e `.github/workflows/release.yml`): creare su npm un token granulare
    con permesso di pubblicazione sul solo pacchetto `visualspec` e salvarlo nel segreto `NPM_TOKEN` del repository.
    I token granulari scadono: annotarsi la scadenza;
  - *senza token* ("trusted publishing" di npm): su npmjs.com, nelle impostazioni del pacchetto, si indica il
    repository e il file del workflow; la pipeline si autentica con OIDC, la provenienza è automatica e il segreto non
    serve. Il pacchetto deve però esistere già su npm, quindi la prima versione va pubblicata a mano o con un token.
    Se si sceglie questa strada, aggiornare prima ADR-009 D4 e poi `release.yml` (togliere `NODE_AUTH_TOKEN`).

## 1b. Tema dell'editor dei diagrammi (Requisito 19)

archyne segue già il tema di VisualSpec quando il suo tema è "system": dentro l'iframe `prefers-color-scheme` vale il
`color-scheme` di VisualSpec (impostato per ogni tema in `styles.css`), non quello del sistema, e cambia con esso
anche a editor aperto. Ma la scelta di archyne è la chiave `graph:theme` del `localStorage` (condivisa con
VisualSpec, stessa origine), e senza scelta salvata archyne parte **scuro**: un utente nuovo con VisualSpec in tema
chiaro vede l'editor scuro.

- [x] Nel fork (`../archyne`, ramo `custom/embed-follow-host-theme`, commit c8b6d5f, PR https://github.com/intellitrust-ai/archyne/pull/7): incorporato in un
  iframe archyne parte da "system" se non c'è una scelta salvata (`initialChoice` in `src/theme.ts`, con
  `src/theme.test.ts`, README e CHANGELOG). Provato con VisualSpec mettendo la build del fork al posto di
  `dist/archyne`: l'editor parte chiaro o scuro come VisualSpec e lo segue al cambio di tema.
- [x] PR #7 del fork unita in `main-intellitrust`.
- [ ] La release del fork, insieme alle prossime modifiche (non subito).
- [ ] Dopo la release: aggiornare gli URL di `archyne` e `archyne-render` nei due `package.json` (stessa versione) e
  ADR-004 D6, che elenca ciò che il fork aggiunge.
- [ ] Un end-to-end in `e2e/diagrammi.spec.ts` che apre l'editor con VisualSpec in tema chiaro e scuro e controlla
  `data-theme` sulla pagina di archyne. Il contesto della prova va creato **senza** l'emulazione di `colorScheme`
  (`colorScheme: null`), che forzerebbe la preferenza anche nell'iframe.
- [ ] Portare il Requisito 19 a 🟢 implementato e togliere la nota nella tappa 8 del piano.

## 2. Pubblicazione della 0.2.0

Dopo il punto 1. La `0.1.0` non è mai stata pubblicata: la prima versione è la `0.2.0`, con PLAN-2.

- [ ] Unire il ramo `spec-format-generalisation` in `main`.
- [ ] Controllare sul `main` aggiornato che la CI sia verde.
- [ ] Facoltativo: provare la misura sui documenti di SAFE con
  `SAFE_DOCS=/percorso/dei/documenti npm run test:e2e`.
- [ ] Creare e inviare il tag: `git tag v0.2.0 && git push origin v0.2.0`.
  - La pipeline controlla che il tag coincida con la versione in `packages/server/package.json` (`0.2.0`), poi esegue
    lint, formato, typecheck, test, build ed end-to-end, e pubblica con `npm publish -w visualspec --provenance
    --access public`.
- [ ] Se la pipeline fallisce prima di `npm publish`, si corregge, si cancella il tag (`git tag -d v0.2.0`,
  `git push origin :refs/tags/v0.2.0`) e lo si ricrea. Se fallisce dopo, la versione è già su npm e non si può
  ripubblicare: si passa a `0.2.1`.

## 3. Dopo la pubblicazione

- [ ] Provare il pacchetto dal registro, in una cartella vuota e senza il workspace:
  `npx visualspec@0.2.0 --version`, poi `npx visualspec@0.2.0 <cartella con spec/>`. Controllare nel browser la vista
  d'insieme, la vista documento con un diagramma disegnato e l'apertura dell'editor dei diagrammi.
- [ ] Controllare la pagina npm: README leggibile, link funzionanti, provenienza indicata, `THIRD-PARTY-NOTICES.md`
  presente tra i file.
- [ ] Controllare che il badge npm del README del repository mostri la versione.
- [ ] Chiudere la tappa 8 di PLAN-1 e la tappa 6 di PLAN-2 e portare i due piani a 🟢 implementato; aggiornare lo stato del progetto in
  CLAUDE.md.
- [ ] Eliminare le sezioni 1–3 di questo file; la sezione 4 resta per la versione successiva.

## 4. Per una prossima versione: modificare il markdown nel browser

L'idea: l'utente modifica i documenti markdown dentro VisualSpec, non solo i diagrammi. L'architettura attuale
regge e va estesa, non cambiata; cambia invece una promessa del prodotto, perché oggi il testo dei documenti non viene
mai modificato (Requisito 12).

### Specifica, prima del codice

- [ ] Un requisito nuovo sulla modifica dei documenti nel browser.
- [ ] Rivedere il Requisito 12 (documenti non modificati): oggi l'applicazione scrive solo `visualspec.layout`, i file
  `.mermaid` e il contenuto dei blocchi ` ```mermaid `.
- [ ] Un ADR nuovo che decide l'editor e l'anteprima, ed estende ADR-004 D3 dai blocchi di diagramma ai documenti.
- [ ] Aggiornare CLAUDE.md, che oggi dice "Document text is never modified".

### Cosa abbiamo già e si riusa

- La scrittura sicura dell'editor dei diagrammi (ADR-004 D3): si scrive solo se il testo è ancora quello di
  partenza, altrimenti 409 e l'utente sceglie tra il disco e la sua versione. Vale uguale per un documento intero o per
  un solo elemento.
- Le proprie scritture riconosciute dall'hash e la rilettura incrementale (ADR-008, circa 25 ms sul grafo sintetico):
  dopo un salvataggio grafo, elenco dei file, avvisi e ricerca si aggiornano da soli, anche nelle altre schede.
- Token, cookie e controlli su Host e Origin (ADR-002 D3) coprono già le scritture; il server scrive solo i file che il
  nucleo riconosce come documenti del progetto.
- L'editor dei diagrammi come modello di editor dentro il guscio: uscita che salva, conflitti, cambiamenti esterni.

### Il flusso: l'editor riceve il testo, non l'HTML

L'HTML che il server produce serve a leggere (vista documento, anteprima); per modificare il client riceve il testo
markdown originale, con una chiamata diversa. È già così per i diagrammi: la vista documento riceve da
`/api/document` l'HTML con i segnaposto, l'editor riceve da `/api/diagram?path=…&block=N` il testo Mermaid, archyne
modifica quel testo e `PUT /api/diagram` lo rimanda con il testo di partenza. Per il markdown:

1. **Apertura**: il client chiede il testo del documento (es. `GET /api/source?path=…`) e riceve il markdown così
   com'è sul disco; CodeMirror lo carica.
2. **Scrittura**: l'utente modifica il testo nel browser. CodeMirror lo evidenzia con il suo analizzatore (Lezer)
   solo per l'aspetto; non costruisce il modello. L'ADR deve dire esplicitamente che questa evidenziazione non
   contraddice ADR-006 (il client non legge il markdown per il modello).
3. **Anteprima**: dopo una breve pausa di scrittura il client manda il testo non salvato a `POST /api/render`; il
   server lo legge con lo stesso markdown-it e restituisce HTML marcato e avvisi, come `/api/document`, senza
   scrivere. L'anteprima accanto all'editor mostra quell'HTML.
4. **Salvataggio**: `PUT` con il testo nuovo e quello di partenza; il server controlla che il file non sia cambiato,
   lo scrive ripristinando ritorni a capo e BOM, rilegge il modello e avvisa le schede (grafo, elenco e avvisi si
   aggiornano).

Il legame tra testo e HTML è il numero di riga, che c'è già:

- l'HTML ha `data-line` sui blocchi: gli scorrimenti di editor e anteprima si tengono allineati;
- gli avvisi del server hanno la riga: CodeMirror li mostra in margine, sulla riga giusta;
- un clic su un elemento dell'anteprima (`data-element`) porta l'editor alla sua riga.

Con l'anteprima dal vivo (sotto) lo stile è dentro l'editor e non usa l'HTML del server: le decorazioni si
costruiscono sull'albero di Lezer nel browser. Per rendere cliccabili i riferimenti senza leggere markdown nel client,
`/api/render` può restituire anche l'elenco dei riferimenti trovati, con la posizione nel testo e l'elemento a cui
portano: il server resta l'unico a decidere cos'è un riferimento, il client li decora soltanto.

### Scelte da fare nell'ADR

- [ ] **Editor del testo, non WYSIWYG.** Proposta: CodeMirror 6 (MIT) con l'evidenziazione del markdown, affiancato
  all'anteprima. Un WYSIWYG (ProseMirror, TipTap, Milkdown) riscrive il markdown a modo suo (liste, tabelle, a capo,
  blocchi di attributi `- **Stato:** …`) anche dove l'utente non ha toccato nulla: differenze rumorose in git e
  documenti che possono non rispettare più `format-archcentric.md`, contro il principio di ADR-004 D3 (ogni byte non modificato
  resta com'è). Il motivo: questi editor non modificano il testo ma un albero del documento; il markdown è letto
  all'apertura e rigenerato al salvataggio, e tutto ciò che l'albero non rappresenta (a capo dentro i paragrafi, `-`
  o `*`, numerazione, escape, allineamento delle tabelle, HTML) va perso o normalizzato.
- [ ] **Possibilità: anteprima dal vivo di CodeMirror**, come in Obsidian, dopo l'editor con anteprima affiancata.
  Il testo resta il markdown originale, ma l'editor nasconde i simboli e mostra lo stile dove non c'è il cursore
  (titoli grandi, grassetto senza asterischi, link come link), con le decorazioni di CodeMirror sul testo. Sembra
  quasi WYSIWYG, ma il file contiene solo ciò che l'utente digita, quindi non c'è il problema della riscrittura. Da
  valutare:
  - quanto lavoro richiede: le decorazioni per titoli, enfasi, link e liste sono semplici, mentre tabelle, blocchi di
    attributi e diagrammi disegnati dentro il testo lo sono meno;
  - se i riferimenti (`Req-N`, `ADR-N`) diventano cliccabili anche nell'editor, con gli identificatori presi
    dall'anteprima del server, senza leggere markdown nel client (ADR-006);
  - se l'anteprima affiancata resta disponibile come alternativa.
- [ ] **Anteprima nel server.** Proposta: `POST /api/render` riceve il testo non salvato e restituisce l'HTML marcato e
  gli avvisi, senza scrivere; il client lo chiama dopo una breve pausa di scrittura. Resta un solo lettore del markdown
  (ADR-006 invariato) e l'anteprima mostra esattamente ciò che il modello vedrà: riferimenti cliccabili, riferimenti
  non risolti, segnaposto dei diagrammi. L'alternativa è eseguire il nucleo nel browser (possibile, perché non usa API
  di Node né del DOM: ADR-005 D1), ma contraddice ADR-006 e duplica il lettore; ha senso solo se l'anteprima dal server
  risultasse lenta.
- [ ] **Cosa si modifica.** Prima il file intero, dalla vista documento. Poi, eventualmente, un solo elemento dal
  pannello di dettaglio: serve che il nucleo conosca anche la riga di fine di ogni elemento (oggi conosce l'inizio).
- [ ] **Fedeltà dei byte.** CodeMirror lavora con `\n`: al salvataggio il server rimette i ritorni a capo e il BOM
  originali del file, come fa già `replaceDiagramBlock`.
- [ ] **Identificatori che cambiano.** Rinominare un titolo (`## Requisito 4.3` → `4.4`) lascia orfane le voci del
  layout e rende non risolti i riferimenti degli altri documenti. Oggi succede già con un editor esterno: le voci
  orfane sono gestite (ADR-001 D4) e i riferimenti diventano avvisi. Più avanti l'editor potrebbe proporre di
  aggiornarli.
- [ ] **Aiuti alla scrittura** (facoltativi): completamento dei riferimenti con gli identificatori (da `/api/search`),
  avvisi sulla riga del testo, modelli per un requisito o un ADR nuovo.

### Con più formati (PLAN-2)

I formati non rendono la modifica più difficile: l'editor modifica il testo, non il modello, quindi gli adattatori
restano di sola lettura. Dopo il salvataggio il server rilegge il file con il suo adattatore, come per un editor
esterno.

- **Anteprima.** `readDocument` è pura e lavora un file alla volta, e `references(document, project)` riceve il
  progetto. `/api/render` sostituisce il documento nel progetto in memoria, risolve di nuovo e produce l'HTML con
  l'adattatore del file (scelto dal percorso, come `claim`). Così l'anteprima mostra anche i riferimenti che dipendono
  da altri documenti (ancore OpenSpec, link tra formati) e gli avvisi del documento.
- **Salvataggio.** Il server scrive già solo i documenti riconosciuti dal nucleo, e questi comprendono le cartelle di
  tutti gli adattatori attivi (es. `openspec/`).
- **Riconoscimento del formato.** Una modifica può far cambiare categoria a un file (es. togliere il blocco di
  attributi da un ADR): vale la regola esistente, una candidata nuova durante l'aggiornamento produce un avviso e non
  cambia formato da sola (ADR-012 D4).

Gli aiuti facoltativi chiedono invece qualcosa agli adattatori. Si aggiungono come campi o metodi facoltativi di
`FormatAdapter`, come `represent` (ADR-015 D4):

- [ ] **Modificare un solo elemento:** l'intervallo di righe di ogni elemento, non solo l'inizio. In OpenSpec un
  requisito è una sezione di una spec, una decisione una sezione di `design.md`. Può essere un campo generico del
  modello, ricavato dai titoli nel kit.
- [ ] **Identificatori che cambiano:** in OpenSpec l'identificatore di un requisito nasce dal nome (ADR-014 D3), quindi
  rinominare il titolo lo cambia più spesso che nel formato architecture-centric. Per proporre di aggiornare i
  riferimenti serve un metodo dell'adattatore che dica come si scrive un riferimento a un elemento.
- [ ] **Modelli per un elemento nuovo** (requisito, ADR, change): dipendono dal formato, quindi un altro metodo
  facoltativo dell'adattatore.

### Cosa toccherebbe

- [ ] Server: `GET` e `PUT` del testo sorgente di un documento, con il controllo del testo di partenza;
  `POST /api/render` per l'anteprima.
- [ ] Client: un componente editor accanto alla vista documento (CodeMirror 6), con anteprima, salvataggio e
  conflitti come nell'editor dei diagrammi.
- [ ] Notizie di terze parti: aggiungere CodeMirror se non compare già nell'elenco di Angular
  (`scripts/notices.mjs`).
- [ ] Test end-to-end su una copia della cartella: modifica, anteprima, salvataggio, conflitto con una modifica
  esterna, aggiornamento del grafo.

Il filtro dell'HTML nel server (da fare prima) resta valido anche con l'editor: l'anteprima passa dallo stesso
percorso, e l'autore vede subito quali tag sono ammessi.

## 5. Riprendere da dove si era rimasti: lo stato personale della consultazione

Oggi un documento riaperto dall'elenco dei file riparte dall'inizio, e una vista grafica riaperta perde il nodo
selezionato: il punto di lettura e la selezione si ritrovano solo con Indietro / Avanti, perché sono nello stato delle
voci della cronologia. L'inquadratura delle viste (zoom e origine) è invece in `visualspec.layout` (ADR-001), che è
condiviso e versionato: cambia a ogni spostamento della vista e sporca le differenze in git. Tema, lingua e
larghezze dei pannelli sono nel `localStorage`, che è legato alla porta: il server ne sceglie una libera a ogni avvio
(ADR-002), quindi tra un avvio e l'altro si perdono.

Decisioni del PO (2026-11-26):
- lo stato personale si salva tramite il server in un file del progetto, `visualspec.state` (nome da confermare),
  accanto a `visualspec.layout` e `visualspec.settings`;
- contiene: per ogni documento il punto di lettura, per ogni vista grafica l'inquadratura e l'ultimo nodo
  selezionato, e le preferenze dell'interfaccia (tema, lingua, larghezze dell'elenco dei file e del pannello di
  dettaglio);
- zoom e origine escono da `visualspec.layout`.

Prima i documenti (CLAUDE.md: si cambia prima il documento, poi il codice):
- [ ] Un nuovo ADR-016, lo stato personale della consultazione: cosa contiene, il file, il formato (JSON tollerante
  come `visualspec.settings`), chi lo scrive (solo il server, con scritture raggruppate come il layout, ADR-001 D3),
  più schede aperte sullo stesso progetto (il server unisce per chiave: vince l'ultima scrittura di ogni voce), un
  limite al numero di voci (le meno recenti si tolgono), le voci di documenti e viste che non esistono più.
  Decidere se si consiglia di escluderlo da git (README, `visualspec init`?): è personale, ma l'applicazione non
  tocca `.gitignore`.
- [ ] ADR-001: l'inquadratura esce dalla riga della vista (`"zoom"`, `"origin"`), togliere la conseguenza "è
  condivisa con chi apre il progetto"; le righe esistenti si leggono senza avvisi e perdono zoom e origine alla
  prossima scrittura. Controllare anche ADR-007 (D2, la riga della vista con direzione e inquadratura).
- [ ] ADR-002: tema, lingua e larghezze non dipendono più dalla porta (ricordarlo dove si parla della porta libera).
- [ ] Requisiti: Req-4 (riaprendo un documento o una vista dall'elenco dei file si riprende da dove la si era
  lasciata; una destinazione esplicita, come un riferimento, un risultato di ricerca, un avviso o un elemento del
  pannello di dettaglio, vale più del punto ricordato), Req-5 (l'inquadratura ricordata non è più nel layout),
  Req-10 (la selezione ricordata), Req-12 (il file nuovo tra quelli che l'applicazione scrive, e quando: aprire un
  progetto senza toccare niente non lo scrive), Req-18 e Req-19 (lingua e tema ricordati per il progetto).
- [ ] `requirements/model.md`: lo stato personale accanto a layout e impostazioni.

Poi il codice:
- [ ] Core: lettura e scrittura tollerante di `visualspec.state` (come `parseSettings`/`serializeSettings`), con
  prove; `layout/` non scrive più `zoom`/`origin` e li ignora in lettura.
- [ ] Server: `Project` legge il file all'apertura, `GET /api/state` e `PUT /api/state` (una o più voci, unite per
  chiave), scrittura raggruppata e atomica, hash delle proprie scritture per l'aggiornamento automatico (ADR-008);
  `View.frame` non arriva più dal layout. Prove in `server/test`.
- [ ] Client:
  - all'apertura di un documento o di una vista senza destinazione esplicita (elenco dei file, selettore Grafo /
    Documento) si usano il punto di lettura, l'inquadratura e la selezione ricordati; Indietro / Avanti continuano a
    usare lo stato delle voci della cronologia;
  - si salvano lasciando un luogo e, con un ritardo, durante la lettura e i gesti sulla vista (come ora l'inquadratura
    nel layout), non a ogni evento (ADR-005 D3);
  - tema, lingua e larghezze: il `localStorage` resta come copia per partire subito senza lampi di tema (lo script
    in `index.html`), ma il valore del progetto vince quando arriva; senza progetto aperto (scelta della cartella)
    vale il `localStorage`.
- [ ] Prove end-to-end su una copia della cartella: riaprire un documento dall'elenco dei file e ritrovare il punto;
  riaprire un ADR e ritrovare la decisione selezionata e l'inquadratura; riavviare il server su un'altra porta e
  ritrovare tema, lingua, punto e inquadratura; `visualspec.layout` non cambia spostando la vista.
- [ ] CLAUDE.md e i due README (il file nuovo).
