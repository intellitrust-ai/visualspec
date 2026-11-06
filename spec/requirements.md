# Requirements

## Requisito 1 - L'applicazione è in grado di leggere e visualizzare graficamente un documento dei requisiti 
- **Priorità:** alta
- **Stato:** ✅ accettato

L'applicazione deve essere in grado di leggere e individuare la struttura di un documento dei requisiti scritto in 
linguaggio naturale (come esemplificato nella proposal) e deve essere in grado di visualizzare graficamente 
i diversi requisiti utilizzando rappresentazioni grafiche appropriate per facilitare la comprensione e l'analisi.

---

## Requisito 1.1 - Il formato riconosciuto per il documento dei requisiti è il markdown con titoli di livello 2 per i singoli requisiti
- **Priorità:** alta
- **Stato:** ✅ accettato

Il documento dei requisiti è scritto in formato markdown.
I singoli requisiti sono titoli markdown di livello 2, di solito iniziano con '## Requisito N' o '## Requirement N' 
e segue un punto o un '-'. Seguono una serie di attributi (es. priorità, stato, ecc.) e poi un testo descrittivo.
Per un esempio di documento dei requisiti, vedere la proposal.

---

## Requisito 2 - L'applicazione è in grado di leggere e visualizzare graficamente uno o più documenti ADR
- **Priorità:** alta
- **Stato:** ✅ accettato

L'applicazione deve essere in grado di leggere e individuare la struttura di uno o più documenti ADR scritti in
linguaggio naturale (come esemplificato nella proposal) e deve essere in grado di visualizzare graficamente
i diversi ADR utilizzando rappresentazioni grafiche appropriate per facilitare la comprensione e l'analisi.
Se un ADR contiene più decisioni verrà usata una rappresentazione grafica per ogni decisione.

---

## Requisito 2.1 - Il formato riconosciuto per i documenti ADR è il markdown con titoli di livello 1 per i singoli ADR
- **Priorità:** alta
- **Stato:** ✅ accettato

Ogni singolo documento ADR è scritto in formato markdown. Il titolo del documento ADR è un titolo markdown di livello 1, 
di solito inizia con '# ADR N' o '# Decisione N'
Per un esempio di documento ADR, vedere la proposal.
Se un documento ADR contiene più decisioni, abbiamo un titolo di livello 1 che riporta il numero e titolo dell'ADR, 
e poi le decisioni, che possono essere espresse in uno dei seguenti formati (tutti riconosciuti):
1. un titolo di livello 2 per ogni decisione, che riporta il numero e il titolo della decisione e di solito inizia con
   '## Decisione N' o '## Decision N' seguito da un punto o un '-';
2. un elenco numerato ('1.', '2.', ...) all'interno di un'unica sezione '## Decisione';
3. righe che iniziano con 'Dn' seguito da un punto o un '-' (es. 'D1.', 'D2 -') all'interno di un'unica sezione 
   '## Decisione'.

---

## Requisito 3 - Una vista grafica unica visualizza i requisiti e i documenti ADR
- **Priorità:** alta
- **Stato:** ✅ accettato

Requisiti e ADR stanno nella stessa vista grafica, con link fra i due tipi di documento. 
I singoli requisiti e ciascun ADR sono visualizzati come nodi.
Ci sono dei link fra i nodi dei requisiti e i nodi degli ADR, quando un requisito è correlato a un ADR o viceversa.

---

## Requisito 4 - I documenti ADR più grandi avranno una vista di dettaglio dedicata
- **Priorità:** alta
- **Stato:** ✅ accettato

Per i documenti ADR più grandi, con molte decisioni, sarà disponibile una vista di dettaglio dedicata, che permetterà
di visualizzare le decisioni in modo più chiaro e di navigare tra di esse in modo più efficiente. 
La vista di dettaglio mostrerà le decisioni come nodi. In tale vista se ci sono riferimenti a decisioni di ADR esterni 
esse verranno visualizzate come link all'ADR che le contiene.

---

## Requisito 5 - Il posizionamento dei nodi nella vista grafica è deciso dall'utente
- **Priorità:** alta
- **Stato:** ✅ accettato

Il posizionamento dei nodi nella vista grafica all'inizio è automatico, ma l'utente può spostare i nodi a piacere.
Come fa il software https://github.com/archyne/archyne un file (locale alla cartella con requisiti e ADR) viene utilizzato
per ricordare le posizioni dei nodi decise dall'utente nella vista grafica.
Lo stesso file viene utilizzato per ricordare il formato e gli snodi delle frecce che collegano i nodi così come il loro
punto di ancoraggio.

---

## Requisito 6 - L'applicazione è standalone, non richiede autenticazione
- **Priorità:** alta
- **Stato:** ✅ accettato

Il sistema non ha autenticazione, è un tool che gira localmente e legge dal disco del computer dell'utente. 
Non richiede credenziali, non ha login, non ha account, non ha server di backend.

---

## Requisito 7 - L'applicazione supporta un progetto alla volta
- **Priorità:** alta
- **Stato:** ✅ accettato

L'applicazione deve essere in grado di gestire un solo progetto alla volta, garantendo che tutte le operazioni 
siano eseguite nel contesto del progetto corrente.

---

## Requisito 8 - Il progetto corrisponde a una cartella
- **Priorità:** alta
- **Stato:** ✅ accettato

L'applicazione alla partenza chiede all'utente di selezionare una cartella, che diventa il progetto corrente.