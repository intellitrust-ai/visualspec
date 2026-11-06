# Requirements

Questo documento deriva dalla [proposal](./proposal.md), che ne descrive gli obiettivi.
Il formato dei documenti letti dall'applicazione è definito in [format.md](./format.md); qui è descritto il
comportamento dell'applicazione. Questo documento rispetta quel formato e può quindi essere usato come caso di prova.

---

## Requisito 1 - L'applicazione è in grado di leggere e visualizzare graficamente un documento dei requisiti
- **Priorità:** alta
- **Stato:** ✅ accettato

L'applicazione deve essere in grado di leggere e individuare la struttura di un documento dei requisiti scritto in
linguaggio naturale (come esemplificato nella proposal) e deve essere in grado di visualizzare graficamente
i diversi requisiti utilizzando rappresentazioni grafiche appropriate per facilitare la comprensione e l'analisi.
Il formato riconosciuto è quello definito in [format.md](./format.md), sezioni 2 e 3.

---

## Requisito 1.1 - L'applicazione riconosce la struttura del documento dei requisiti
- **Priorità:** alta
- **Stato:** 🟡 proposto

L'applicazione individua i requisiti secondo [format.md](./format.md), sezioni 3.1 e 3.2.
- Il preambolo viene mostrato come descrizione del documento e non genera nodi.
- Una sezione di livello 2 il cui titolo non è un titolo di requisito viene ignorata nel grafo e segnalata come
  avviso (Requisito 14).

---

## Requisito 1.2 - L'applicazione mostra gli attributi dei requisiti
- **Priorità:** alta
- **Stato:** 🟡 proposto

L'applicazione legge il blocco di attributi di ogni requisito ([format.md](./format.md), sezioni 2.2 e 3.3).
- Priorità e stato vengono riconosciuti ignorando emoji e formattazione, ma sono mostrati così come sono scritti.
- Un valore non riconosciuto per priorità o stato viene mostrato così com'è e segnalato come avviso.
- Gli attributi con altri nomi vengono conservati e mostrati nel dettaglio del requisito.

---

## Requisito 1.3 - L'applicazione usa l'identificatore e la gerarchia dei requisiti
- **Priorità:** alta
- **Stato:** 🟡 proposto

L'applicazione usa l'identificatore `Req-N` ([format.md](./format.md), sezione 3.4) per i riferimenti
(Requisito 9) e per ricordare il layout (Requisito 5.1), e ricava dalla numerazione la gerarchia dei requisiti
(Requisito 3.2).
Due requisiti con lo stesso numero vengono segnalati come avviso; nel grafo viene mostrato solo il primo.

---

## Requisito 2 - L'applicazione è in grado di leggere e visualizzare graficamente uno o più documenti ADR
- **Priorità:** alta
- **Stato:** ✅ accettato

L'applicazione deve essere in grado di leggere e individuare la struttura di uno o più documenti ADR scritti in
linguaggio naturale (come esemplificato nella proposal) e deve essere in grado di visualizzare graficamente
i diversi ADR utilizzando rappresentazioni grafiche appropriate per facilitare la comprensione e l'analisi.
Se un ADR contiene più decisioni verrà usata una rappresentazione grafica per ogni decisione
(vedi Requisiti 3.1 e 4). Il formato riconosciuto è quello definito in [format.md](./format.md), sezioni 2 e 4.

---

## Requisito 2.1 - L'applicazione riconosce la struttura degli ADR
- **Priorità:** alta
- **Stato:** 🟡 proposto

L'applicazione individua titolo, identificatore e sezioni di ogni ADR secondo [format.md](./format.md),
sezioni 1, 4.1 e 4.3. I file della cartella degli ADR il cui nome non inizia con un numero di ADR vengono ignorati
senza avvisi. Vengono segnalati come avviso (Requisito 14):
- un file di ADR senza titolo di livello 1;
- un numero nel titolo diverso da quello nel nome del file (vale il numero del nome del file);
- due ADR con lo stesso numero (nel grafo viene mostrato solo il primo trovato);
- un ulteriore titolo di livello 1 nel file, che viene trattato come titolo di livello 2.

Le sezioni con altri nomi vengono conservate e mostrate nel dettaglio dell'ADR.

---

## Requisito 2.2 - L'applicazione riconosce le decisioni di un ADR nei formati previsti
- **Priorità:** alta
- **Stato:** 🟡 proposto

L'applicazione individua le decisioni di ogni ADR e i loro identificatori, addendum compresi, in tutti i formati
di [format.md](./format.md), sezione 4.4. Identificatori di decisione duplicati vengono segnalati come avviso; viene
mostrata solo la prima decisione con quell'identificatore. Un ADR senza decisioni riconoscibili viene mostrato senza
elenco delle decisioni, senza avvisi.

---

## Requisito 2.3 - L'applicazione mostra gli attributi degli ADR
- **Priorità:** media
- **Stato:** 🟡 proposto

L'applicazione legge il blocco di attributi di ogni ADR ([format.md](./format.md), sezione 4.2) con le stesse regole
del Requisito 1.2 per lo stato e per gli attributi con altri nomi.

---

## Requisito 3 - Una vista grafica unica visualizza i requisiti e i documenti ADR
- **Priorità:** alta
- **Stato:** ✅ accettato

Requisiti e ADR stanno nella stessa vista grafica (vista principale), con link fra i due tipi di documento.
I singoli requisiti e ciascun ADR sono visualizzati come nodi.
Ci sono dei link fra i nodi quando un requisito è correlato a un ADR o viceversa, secondo i riferimenti definiti nel
Requisito 9.

---

## Requisito 3.1 - I nodi mostrano identificatore, titolo e attributi principali
- **Priorità:** alta
- **Stato:** 🟡 proposto

Come nei diagrammi dei requisiti SysML citati dalla proposal:
- il nodo di un requisito mostra identificatore, titolo, priorità e stato. Priorità e stato sono resi anche in modo
  visivo (es. colore o badge), e i requisiti rifiutati o deprecati sono distinguibili a colpo d'occhio;
- il nodo di un ADR mostra identificatore, titolo, stato e un compartimento con l'elenco delle sue decisioni
  (identificatore e titolo o inizio del testo). In questo modo ogni decisione ha una rappresentazione anche nella
  vista principale.

I riferimenti che puntano a una decisione o partono da una decisione sono collegati, nella vista principale, alla
riga della decisione nel compartimento del nodo dell'ADR.

---

## Requisito 3.2 - La gerarchia dei requisiti è visibile nella vista principale
- **Priorità:** media
- **Stato:** 🟡 proposto

La relazione padre-figlio tra requisiti (Requisito 1.3) è mostrata come collegamento di contenimento, con uno stile
distinto da quello dei riferimenti.

---

## Requisito 4 - Ogni ADR con più decisioni ha una vista di dettaglio dedicata
- **Priorità:** alta
- **Stato:** 🟡 proposto

Per ogni ADR con più di una decisione è disponibile una vista di dettaglio dedicata, che permette di visualizzare le
decisioni in modo più chiaro e di navigare tra di esse in modo più efficiente.
- La vista di dettaglio mostra le decisioni come nodi, collegati dai riferimenti tra decisioni dello stesso ADR.
- I requisiti, gli ADR e le decisioni di altri ADR referenziati sono mostrati come nodi di collegamento, che portano
  all'elemento referenziato (nella vista principale o nella vista di dettaglio dell'altro ADR).
- La vista di dettaglio si apre dal nodo dell'ADR nella vista principale ed è sempre possibile tornare indietro.

---

## Requisito 5 - Il posizionamento dei nodi nella vista grafica è deciso dall'utente
- **Priorità:** alta
- **Stato:** ✅ accettato

Il posizionamento dei nodi nella vista grafica all'inizio è automatico, ma l'utente può spostare i nodi a piacere e il
sistema deve ricordare le posizioni dei nodi decise dall'utente nella vista grafica tra un run e l'altro.
Allo stesso modo occorre ricordare il formato e gli snodi delle frecce che collegano i nodi così come il loro
punto di ancoraggio.
Il layout è ricordato separatamente per la vista principale e per ogni vista di dettaglio.

---

## Requisito 5.1 - Il layout salvato resiste all'evoluzione dei documenti
- **Priorità:** alta
- **Stato:** 🟡 proposto

- Il layout è associato agli identificatori degli elementi ([format.md](./format.md), sezione 5), non ai titoli: cambiare il
  titolo o il testo di un elemento non ne cambia la posizione.
- Gli elementi nuovi vengono posizionati automaticamente senza spostare quelli già posizionati dall'utente.
- I dati di layout degli elementi che non esistono più vengono conservati, così un elemento rimosso temporaneamente
  ritrova la sua posizione. L'utente può eliminarli con un comando esplicito.
- L'utente può ripristinare il posizionamento automatico di una vista.

---

## Requisito 6 - L'applicazione è standalone, non richiede autenticazione
- **Priorità:** alta
- **Stato:** ✅ accettato

Il sistema non ha autenticazione, è un tool che gira localmente e legge dal disco del computer dell'utente.
Non richiede credenziali, non ha login, non ha account.
Funziona senza connessione di rete e non invia a servizi esterni il contenuto dei documenti.
L'interfaccia è un'interfaccia web, come indicato dalla proposal.

---

## Requisito 7 - L'applicazione supporta un progetto alla volta
- **Priorità:** alta
- **Stato:** ✅ accettato

L'applicazione deve essere in grado di gestire un solo progetto alla volta, garantendo che tutte le operazioni
siano eseguite nel contesto del progetto corrente.
L'utente può chiudere il progetto corrente e aprirne un altro.

---

## Requisito 8 - Il progetto corrisponde a una cartella
- **Priorità:** alta
- **Stato:** ✅ accettato

L'applicazione alla partenza chiede all'utente di selezionare una cartella, che diventa il progetto corrente.

---

## Requisito 8.1 - L'applicazione trova i documenti nella cartella del progetto
- **Priorità:** alta
- **Stato:** 🟡 proposto

Nella cartella del progetto l'applicazione cerca il documento dei requisiti e gli ADR nelle posizioni definite in
[format.md](./format.md), sezione 1. Se il documento dei requisiti o la cartella degli ADR non vengono trovati,
l'applicazione lo segnala e mostra comunque gli elementi trovati.

---

## Requisito 9 - I riferimenti incrociati tra requisiti, ADR e decisioni sono riconosciuti
- **Priorità:** alta
- **Stato:** 🟡 proposto

La proposal chiede di mostrare in modo chiaro i rimandi tra requisiti e ADR, con link e riferimenti incrociati.
L'applicazione riconosce i riferimenti in tutti i documenti (requisiti e ADR) e li mostra come collegamenti tra i nodi.
Sono ammessi riferimenti tra requisiti, tra requisito e ADR, tra ADR e tra decisioni, in entrambe le direzioni.

---

## Requisito 9.1 - L'applicazione riconosce i riferimenti nelle forme previste
- **Priorità:** alta
- **Stato:** 🟡 proposto

L'applicazione riconosce i riferimenti scritti come link markdown e come identificatori nel testo, secondo
[format.md](./format.md), sezioni 6.1 e 6.2, ignorando quelli dentro il codice (sezione 2.1).

---

## Requisito 9.2 - L'applicazione distingue i tipi di relazione
- **Priorità:** alta
- **Stato:** 🟡 proposto

L'applicazione ricava il tipo di ogni relazione dagli attributi di relazione ([format.md](./format.md), sezione 6.3);
i riferimenti nel testo sono citazioni senza tipo.
- Il collegamento mostra il tipo della relazione con un'etichetta e uno stile diversi per ogni tipo.
- Un ADR sostituito da un altro (`Sostituisce`) è mostrato come superato.
- Se tra due elementi esistono sia una relazione tipizzata sia una citazione, viene mostrata solo la relazione
  tipizzata.

---

## Requisito 9.3 - I riferimenti non risolti sono segnalati
- **Priorità:** media
- **Stato:** 🟡 proposto

Un riferimento a un elemento che non esiste (requisito, ADR o decisione) non genera un collegamento verso un nodo
inesistente: viene segnalato come avviso (Requisito 14) e mostrato come tale nel dettaglio dell'elemento che lo
contiene.

---

## Requisito 10 - L'utente può consultare il contenuto di un elemento e navigare tra gli elementi collegati
- **Priorità:** alta
- **Stato:** 🟡 proposto

La proposal indica come problema la difficoltà di leggere documenti lunghi e di navigare tra gli elementi.
- Selezionando un nodo si apre un pannello di dettaglio con il testo completo dell'elemento reso in markdown,
  i suoi attributi e l'elenco delle relazioni in ingresso e in uscita, con il loro tipo.
- Ogni relazione nel pannello porta all'elemento collegato, centrandolo nella vista.
- Selezionando un nodo vengono evidenziati i nodi collegati direttamente.
- Dal pannello si può aprire la vista di dettaglio di un ADR (Requisito 4).

---

## Requisito 11 - L'utente può cercare e filtrare gli elementi
- **Priorità:** media
- **Stato:** 🟡 proposto

- Ricerca testuale su identificatore, titolo e testo di requisiti, ADR e decisioni, con evidenziazione dei risultati
  nella vista.
- Filtri per tipo di elemento (requisito, ADR), priorità e stato. Gli elementi esclusi dal filtro vengono nascosti o
  attenuati, senza modificare il layout salvato.

---

## Requisito 12 - L'applicazione non modifica i documenti
- **Priorità:** alta
- **Stato:** 🟡 proposto

L'applicazione è uno strumento di consultazione: non modifica mai il documento dei requisiti né gli ADR.
L'unico dato che scrive nella cartella del progetto è il layout delle viste (Requisito 5, ADR-001).

---

## Requisito 13 - La vista si aggiorna quando i documenti cambiano
- **Priorità:** media
- **Stato:** 🟡 proposto

I documenti vengono modificati mentre l'applicazione è aperta. Quando un documento del progetto viene creato,
modificato o eliminato sul disco, l'applicazione rilegge i documenti e aggiorna le viste senza perdere il layout
(Requisito 5.1), la vista corrente e l'elemento selezionato, se esiste ancora.

---

## Requisito 14 - I documenti non conformi non bloccano l'applicazione
- **Priorità:** alta
- **Stato:** 🟡 proposto

La lettura dei documenti è tollerante: le parti non conformi al formato vengono ignorate o interpretate nel modo più
ragionevole, e non impediscono di visualizzare il resto.
Ogni anomalia (sezione non riconosciuta, identificatore duplicato, riferimento non risolto, sezione mancante, ecc.)
è riportata in un elenco di avvisi con il file e la riga di origine. Dall'avviso si arriva all'elemento coinvolto.

---

## Requisito 15 - Il modello concettuale è fuori dall'ambito dell'applicazione
- **Priorità:** bassa
- **Stato:** 🟡 proposto

La proposal cita il modello concettuale (`model.md`) come parte del processo, ma l'applicazione legge e visualizza
solo il documento dei requisiti e gli ADR. Il file `model.md` viene ignorato.

---

## Requisito 16 - L'applicazione gestisce documenti di grandi dimensioni
- **Priorità:** media
- **Stato:** 🟡 proposto

La proposal indica che i documenti sono di solito molto lunghi. L'applicazione deve restare fluida (caricamento,
spostamento dei nodi, zoom e navigazione) con almeno 300 requisiti e 50 ADR.
