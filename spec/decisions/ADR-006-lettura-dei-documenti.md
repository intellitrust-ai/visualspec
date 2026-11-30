# ADR 006 - I documenti sono letti solo nel server, con markdown-it

- **Stato:** ✅ accettato
- **Data:** 2026-11-07
- **Soddisfa:** [Req-14](../requirements/REQ-14-documenti-non-conformi.md)
- **Correlato:** [Req-1](../requirements/REQ-01-lettura-dei-requisiti.md), [Req-2](../requirements/REQ-02-lettura-delle-decisioni-architetturali.md), [Req-4.3](../requirements/REQ-04-viste-dei-documenti.md#req-4.3), [Req-9](../requirements/REQ-09-riferimenti-incrociati.md), [Req-10](../requirements/REQ-10-consultazione-e-navigazione.md), [Req-11](../requirements/REQ-11-ricerca-e-filtri.md), [Req-13](../requirements/REQ-13-aggiornamento-automatico.md), [Req-16](../requirements/REQ-16-documenti-di-grandi-dimensioni.md)
- **Presuppone:** [ADR-2](./ADR-002-server-locale-e-browser.md), [ADR-4](./ADR-004-diagrammi-con-archyne-incorporato.md), [ADR-5](./ADR-005-typescript-node-angular.md)

## Contesto

La lettura trasforma i file del progetto in elementi, riferimenti e avvisi; la risoluzione collega i riferimenti agli
elementi; la proiezione ricava le viste (model.md, sezione 1). Il formato dei documenti è definito in
[format-archcentric.md](../format-archcentric.md).

Vincoli che riguardano la lettura:
- **il markdown serve a due scopi**: costruire il modello (elementi, riferimenti, blocchi di diagramma) e mostrare i
  documenti nella vista documento, con i diagrammi al loro posto e i riferimenti cliccabili (Requisito 4.3). I due usi
  devono essere d'accordo su cosa è un blocco, quale numero ha e dove sono i riferimenti, anche perché il server
  riscrive i blocchi per numero (ADR-004 D3);
- **il codice non è interpretato** (format-archcentric.md, sezione 2.1): ciò che conta come codice deve coincidere con ciò che la
  vista documento mostra come codice, compresi i casi meno ovvi (blocchi delimitati da `~~~`, blocchi dentro un
  elenco, codice inline con più apici inversi);
- **la lettura è tollerante** e ogni anomalia diventa un avviso con file e riga (Requisito 14);
- i documenti cambiano mentre l'applicazione è aperta (Requisito 13), e devono restare gestibili almeno 300
  requisiti e 50 ADR (Requisito 16).

## Opzioni considerate

Su **dove** leggere il markdown e calcolare le viste:

**Proiezione nel client.** Il server legge e risolve, e invia al client tutto il progetto letto; il client calcola le
viste e, per la vista documento, rilegge il markdown grezzo per renderlo. Cambiare vista o filtro non richiede
richieste al server, ma il markdown viene analizzato in due posti, che devono restare identici, e una parte del nucleo
gira anche nel browser.

**Tutto nel server.** Il server legge, risolve e proietta, e invia al client viste già calcolate e documenti già resi
in HTML. Ogni cambio di vista o di filtro è una richiesta, ma il server è sulla stessa macchina (ADR-002) e il costo è
di pochi millisecondi. Il markdown si legge in un solo posto e il client resta semplice.

Su **come** leggere il markdown:

**Lettore scritto da noi, riga per riga.** Controllo completo e nessuna dipendenza, ma deve riprodurre da solo le
regole di CommonMark su blocchi di codice, elenchi e titoli; ogni differenza rispetto al rendering è un errore.

**markdown-it** (MIT). Lettore CommonMark che produce una sequenza di token, ognuno con le righe di origine (`map`), e
che produce anche l'HTML a partire dagli stessi token. Si estende con regole proprie.

**remark** (unified, MIT). Albero sintattico completo con riga e colonna di ogni nodo, ma per produrre l'HTML servono
altri pacchetti dell'ecosistema (rehype): più grande e più frammentato del necessario.

Il PO ha scelto di tenere tutto nel server il 2026-11-07.

## Decisioni

### D1. Il markdown si legge solo nel server, con markdown-it

Il nucleo (ADR-005 D1) gira solo nel server e contiene un'unica configurazione di markdown-it, usata sia per
costruire il modello sia per produrre l'HTML:
- CommonMark con le estensioni per tabelle e testo barrato (come su GitHub). I documenti delle specifiche usano molte
  tabelle, che senza l'estensione sarebbero mostrate come testo con i caratteri `|`. L'HTML scritto nei documenti è
  riconosciuto solo per un insieme ristretto di tag (D6); il resto è testo;
- titoli, blocchi di attributi, decisioni e riferimenti si ricavano dai token, mai dal testo grezzo. I riferimenti si
  cercano solo nei token di testo e nelle destinazioni dei link, quindi il codice (blocchi e inline) è escluso per
  costruzione;
- i blocchi di diagramma sono i token `fence` con info string `mermaid`, numerati nell'ordine del documento;
- l'HTML è prodotto dagli stessi token letti per il modello: i riferimenti diventano link con l'identificatore
  dell'elemento citato, e i blocchi di diagramma diventano segnaposto con il loro numero (D2). Ciò che la vista
  documento mostra come cliccabile è quindi esattamente ciò che la lettura ha registrato come riferimento.

Il client non legge mai markdown.

### D2. Il server invia viste come JSON e documenti come HTML

Il server legge, risolve e proietta. Al client invia:
- **la vista richiesta** (model.md, sezione 5), con i parametri della consultazione (vista, opzioni della vista
  d'insieme, filtri): nodi con i dati da disegnare, collegamenti con tipo, numero e decisioni, e il layout salvato
  della vista (ADR-001);
- **il documento richiesto**, per la vista documento: l'HTML del documento con i riferimenti marcati e un segnaposto
  per ogni blocco di diagramma, e il testo Mermaid di ogni blocco. Il client inserisce l'HTML, disegna ogni diagramma
  al posto del suo segnaposto con `archyne-render` (ADR-004 D5) e gestisce i clic sui riferimenti;
- **il dettaglio di un elemento** (Requisito 10): attributi, testo reso in HTML come per i documenti, relazioni in
  ingresso e in uscita;
- **l'elenco dei file** con gli stati degli ADR e gli avvisi di ogni file (Requisiti 4 e 14), e i **risultati di una
  ricerca** (Requisito 11).

Il client fa da solo solo ciò che non richiede il nucleo: disegnare i nodi ricevuti, evidenziare i nodi collegati a
quello selezionato usando i collegamenti già ricevuti, gestire l'editor dei diagrammi. Le modifiche del layout e dei
blocchi di diagramma tornano al server (ADR-001, ADR-004 D3).

Il formato di queste risposte è il contratto tra server e client: i suoi tipi TypeScript stanno in un modulo condiviso
dalle due parti, che contiene solo tipi e nessuna logica.

### D3. La lettura è per documento, la risoluzione è sull'intero progetto

- La **lettura** di un documento è una funzione pura (percorso e testo in ingresso, documento letto in uscita): non
  vede gli altri documenti e non lancia mai eccezioni. Ogni anomalia diventa un avviso con il percorso e la riga presa
  dalla `map` del token.
- Il server tiene in memoria il documento letto di ogni file. Quando un file cambia, rilegge solo quel file.
- La **risoluzione** riparte ogni volta dall'insieme dei documenti letti: con le dimensioni del Requisito 16 costa
  pochi millisecondi, e così non serve tenere traccia di cosa invalida cosa.
- La **proiezione** si calcola alla richiesta di una vista, dal progetto risolto in memoria.

### D4. Testo, codifica e fine riga

- I file sono letti come UTF-8. Un BOM iniziale viene ignorato; una sequenza non valida produce un avviso, e il
  carattere viene sostituito.
- Un file che non si riesce a leggere (permessi, file rimosso durante la lettura) produce un avviso e resta
  nell'elenco senza elementi: il resto del progetto si apre comunque (Requisito 14).
- Per la lettura i fine riga `\r\n` sono trattati come `\n`, e i numeri di riga restano quelli del file.
- Per la scrittura di un blocco (ADR-004 D3) il server lavora sul testo originale: sostituisce le righe del blocco
  indicate dalla `map` e usa per le righe nuove lo stesso fine riga del file, così il resto resta identico byte per
  byte.

### D5. I documenti di spec/ e gli esempi della proposal sono i casi di prova

I test del nucleo usano:
- i documenti di `spec/`, che seguono il formato che definiscono (CLAUDE.md);
- gli esempi di documento della proposal, estratti dai suoi blocchi di codice;
- casi costruiti per ogni avviso dei Requisiti 1.x, 2.x, 9.3 e 14.

Un test di non regressione confronta il progetto letto da `spec/` con un risultato atteso salvato, da aggiornare
quando i documenti cambiano. Il nucleo non dipende dal file system: i test gli passano i testi direttamente.

### D6. L'HTML dei documenti: pochi tag, ricostruiti dal server

Un documento può usare un insieme ristretto dei tag HTML che ammette GitHub, quelli utili a impaginare il testo e le
tabelle (format-archcentric.md, sezione 2.1): `br`, `b`, `strong`, `i`, `em`, `sub`, `sup`, `ins`, `del`, `s`; `details` e
`summary`; `table`, `caption`, `thead`, `tbody`, `tfoot`, `tr`, `th`, `td`; `ul`, `ol`, `li`. Gli attributi ammessi
sono `open` su `details`, `colspan`, `rowspan` e `align` su `th` e `td`, `start` su `ol`, con valori controllati
(numeri, allineamenti noti). Il riferimento per la scelta dei tag è l'elenco della libreria html-pipeline, che GitHub
ha usato per ripulire l'HTML dei documenti; immagini, link HTML, titoli HTML e tag generici (`div`, `span`) non sono
ammessi.

Il filtro è nel nucleo, quindi nel server, sui token di markdown-it (`html: true`):
- **riconoscimento**: le regole `html_inline` e `html_block` di markdown-it accettano un tag solo se il suo nome è
  ammesso (o è un commento); altrimenti la riga resta markdown e il tag diventa testo, come senza HTML. Così il
  modello e la vista documento vedono lo stesso testo;
- **ricostruzione**: nell'HTML prodotto un tag ammesso non è mai copiato dal documento, ma riscritto con il nome in
  minuscolo e i soli attributi ammessi. Nei blocchi HTML il testo tra i tag è codificato, i tag non ammessi diventano
  testo e i commenti spariscono;
- **chiusura**: i tag aperti si seguono su tutto il documento. Un tag ammesso lasciato aperto viene chiuso alla fine
  del testo in cui è scritto (paragrafo, cella, titolo) se è in linea; se lo apre un blocco HTML, alla fine della
  voce di elenco o della citazione che contiene il blocco, oppure del documento. Una chiusura scritta in un paragrafo
  chiude anche un tag aperto da un blocco HTML, come su GitHub (`<details>` con il corpo in markdown e `</details>`
  in fondo all'ultimo paragrafo); una chiusura senza apertura diventa testo. Così l'HTML del documento non può
  contenere quello che il server aggiunge dopo, come i link dei riferimenti e i segnaposto dei diagrammi;
- **struttura**: un paragrafo che contiene un tag di blocco (`<details>`, `<table>`, `<ul>`...) diventa un `div`,
  perché un `<p>` non lo può contenere; un `<li>` fuori da un elenco HTML resta testo, perché chiuderebbe la voce
  dell'elenco markdown che lo contiene. L'estratto di un elemento (il pannello di dettaglio) parte con i tag di
  blocco aperti prima di esso: le loro chiusure si tolgono, senza diventare testo.

Gli attributi che il server usa per marcare il documento (`class`, `data-*`, D2 e model.md delle decisioni, sezione 4)
non sono mai ammessi: nell'HTML che arriva al client sono solo quelli prodotti dal nucleo.

## Conseguenze

- Il client non contiene logica del formato: cambiare il formato cambia solo il nucleo e i suoi test (CLAUDE.md).
- Ogni cambio di vista, filtro o ricerca è una richiesta al server. In locale il ritardo è trascurabile; va comunque
  misurato con il grafo grande dei prototipi, insieme alle prestazioni del trascinamento (ADR-005 D3).
- L'HTML dei documenti arriva dal server, che ammette dall'autore solo i tag di D6, ricostruiti: il client lo
  inserisce dopo averlo ripulito, come previsto da ADR-005, come seconda protezione.
- Il testo dentro un blocco HTML non è markdown (CommonMark): i riferimenti scritti lì non compaiono nel modello né
  nel grafo. È lo stesso comportamento di GitHub; format-archcentric.md, sezione 2.1, spiega come lasciare markdown dentro un tag
  con le righe vuote.
- Ammettere altri tag (immagini, link HTML) è una nuova decisione: per le immagini servono le regole sugli indirizzi
  esterni e un modo per servire i file della cartella.
- Il layout automatico dei nodi senza posizione salvata (ELK) non è deciso qui: lo decide l'ADR sul layout
  automatico, che sceglierà se calcolarlo nel server o nel client.
- Il protocollo con cui il server avvisa il client dei cambiamenti è deciso nell'ADR sull'aggiornamento automatico.
