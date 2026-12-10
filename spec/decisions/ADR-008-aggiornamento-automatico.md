# ADR 008 - Aggiornamento automatico con chokidar e WebSocket

- **Stato:** ✅ accettato
- **Data:** 2026-11-07
- **Soddisfa:** [Req-13](../requirements/REQ-13-aggiornamento-automatico.md)
- **Correlato:** [Req-14](../requirements/REQ-14-documenti-non-conformi.md), [Req-16](../requirements/REQ-16-documenti-di-grandi-dimensioni.md)
- **Presuppone:** [ADR-2](./ADR-002-server-locale-e-browser.md), [ADR-4](./ADR-004-diagrammi-con-archyne-incorporato.md), [ADR-6](./ADR-006-lettura-dei-documenti.md), [ADR-7](./ADR-007-layout-automatico.md)

## Contesto

I documenti vengono modificati mentre l'applicazione è aperta, con un editor o con git. Il Requisito 13 chiede che le
viste si aggiornino da sole, mantenendo layout, vista corrente ed elemento selezionato. ADR-002 D6 prevede richieste
HTTP più un canale con cui il server avvisa il client, e rimanda qui la scelta del protocollo.

Da decidere:
- come il server si accorge che un file è cambiato;
- come distingue i cambiamenti fatti da altri da quelli fatti dall'applicazione stessa (layout, diagrammi: ADR-001,
  ADR-004 D3);
- come avvisa il client, e cosa fa il client;
- come restano allineate più schede aperte sullo stesso progetto (ADR-002, conseguenze).

## Opzioni considerate

Per osservare i file:

**`fs.watch` di Node.** Nessuna dipendenza, ma il comportamento cambia tra sistemi operativi, e molti editor salvano
scrivendo un file temporaneo e rinominandolo: ne nascono eventi doppi, eventi di "rinomina" al posto di "modifica", o
eventi persi.

**chokidar** (MIT). Libreria costruita su `fs.watch` che uniforma il comportamento tra sistemi, riconosce i
salvataggi per rinomina, raggruppa gli eventi e può passare al controllo periodico dove gli eventi del sistema non
funzionano (cartelle di rete, volumi di container).

Per avvisare il client:

**Server-Sent Events.** Semplici, nativi del browser, con riconnessione automatica. Però il browser ammette al massimo
sei connessioni HTTP/1.1 aperte verso lo stesso indirizzo, sommando tutte le schede, e ogni scheda ne terrebbe una
sempre aperta. Su `http://127.0.0.1` non si può usare HTTP/2, che toglierebbe il limite. Con cinque o sei schede
aperte, le richieste normali resterebbero in attesa.

**WebSocket.** Non è soggetto a quel limite. Il server richiede una piccola libreria (`ws`, MIT, senza dipendenze);
la riconnessione va scritta da noi.

## Decisioni

### D1. Il server osserva la cartella dei documenti con chokidar

Il server osserva con chokidar la cartella delle specifiche e le sue sottocartelle, escluse quelle nascoste
([format-archcentric.md](../format-archcentric.md), sezione 1). Considera i file `.md` e `.mermaid`. Osserva a parte
`visualspec.layout` e `visualspec.settings` nella cartella del repository (ADR-001 D1), senza scendere nelle sue
cartelle.
- Gli eventi ravvicinati sono raggruppati: il server aspetta che i file restino fermi per un breve intervallo (circa
  200 ms) e poi li tratta insieme. Un `git checkout` che cambia molti file produce un solo aggiornamento.
- Per ogni file cambiato il server rilegge solo quel file (ADR-006 D3). Se un file viene creato o eliminato, ricalcola
  anche quali file sono documenti (format-archcentric.md, sezione 1). Poi risolve di nuovo il progetto.
- L'opzione `--poll` della riga di comando attiva il controllo periodico, per le cartelle in cui gli eventi del sistema
  non arrivano. Se l'osservazione non funziona, il server lo segnala come avviso (Requisito 14) e l'applicazione
  continua senza aggiornamento automatico.

### D2. Le scritture dell'applicazione si riconoscono dal contenuto

Quando il server scrive un file (layout, file di diagramma, blocco di un documento), aggiorna subito il suo stato in
memoria, avvisa i client (D3) e ricorda l'impronta (hash) del contenuto scritto. Quando l'osservatore segnala quel file,
il server lo rilegge: se l'impronta coincide con quella scritta, l'evento viene ignorato. Il confronto sul contenuto
funziona anche se l'evento arriva in ritardo o due volte, a differenza di un intervallo di tempo.

### D3. Il server avvisa i client con un WebSocket

Ogni scheda apre un WebSocket verso il server (`/api/events`). Il server controlla Host, `Origin` e token come per le
richieste HTTP (ADR-002 D3): il token arriva nel cookie di sessione, che il browser manda anche con il WebSocket, e
l'`Origin` è obbligatorio, perché un browser lo manda sempre. Il canale va solo dal server al client: le richieste e
le modifiche continuano a passare da HTTP (ADR-002 D6).

I messaggi sono piccoli e dicono solo cosa è cambiato; i dati si richiedono poi con HTTP. Ognuno contiene un numero di
revisione che cresce a ogni cambiamento:
- `benvenuto`: alla connessione, con la revisione attuale;
- `apertura`: è stato aperto o chiuso un progetto (Requisito 7);
- `progetto`: sono cambiati documenti, con i percorsi dei file toccati;
- `layout`: è cambiato il layout di alcune viste, con i loro identificatori, oppure di tutte (il file cambiato da
  fuori);
- `diagramma`: è cambiato un file di diagramma o un blocco di diagramma, con percorso e numero del blocco.

Ogni scheda manda il proprio identificativo nelle richieste che modificano qualcosa (intestazione
`x-visualspec-tab`); il messaggio di un cambiamento causato da una scheda lo riporta, e quella scheda lo ignora, perché
ha già lo stato aggiornato.

Alla riconnessione, il client confronta la revisione del messaggio `benvenuto` con l'ultima che conosce e, se è
diversa, richiede di nuovo ciò che sta mostrando.

### D4. Il client richiede di nuovo solo ciò che sta mostrando

Alla notifica il client:
- richiede di nuovo la vista o il documento corrente e l'elenco dei file, e mantiene vista corrente ed elemento
  selezionato se esistono ancora (Requisito 13). Se il documento aperto è stato eliminato, lo dice all'utente e torna
  all'elenco dei file;
- non perde il layout: le posizioni sono salvate per identificatore (ADR-001) e gli elementi nuovi sono posizionati
  senza spostare gli altri (ADR-007 D3);
- per un diagramma aperto nell'editor applica ADR-004 D3: lo ricarica se non ci sono modifiche in sospeso,
  altrimenti avvisa l'utente, che sceglie quale versione tenere.

Le notifiche non interrompono un trascinamento in corso: la vista viene aggiornata alla sua fine (ADR-005 D3).

## Conseguenze

- Il server dipende da chokidar e da `ws`.
- Più schede sullo stesso progetto restano allineate, senza limite pratico al loro numero.
- Il raggruppamento degli eventi introduce un ritardo di circa 200 ms tra il salvataggio di un file e l'aggiornamento
  della vista.
- Il layout modificato da altri (ad esempio con un `git pull`) arriva come notifica `layout` e viene applicato come
  quello letto all'avvio.
- La sicurezza del WebSocket va provata con gli stessi test delle richieste HTTP: connessioni senza token o con
  `Origin` estraneo devono essere rifiutate (ADR-002, conseguenze).
