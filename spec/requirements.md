# Requirements

Questo documento deriva dalla [proposal](./proposal.md), che ne descrive gli obiettivi.
Il formato dei documenti letti dall'applicazione è definito qui (Requisiti 1.1-1.3, 2.1-2.3 e 9.1-9.2); gli esempi
della proposal lo rispettano. Il documento stesso rispetta il formato descritto nei Requisiti 1.1, 1.2 e 1.3, e può quindi essere usato come
esempio e come caso di prova per l'applicazione.
Valori di stato usati: 🟡 proposto, ✅ accettato, ❌ rifiutato, ⚪ deprecato.

---

## Requisito 1 - L'applicazione è in grado di leggere e visualizzare graficamente un documento dei requisiti
- **Priorità:** alta
- **Stato:** ✅ accettato

L'applicazione deve essere in grado di leggere e individuare la struttura di un documento dei requisiti scritto in
linguaggio naturale (come esemplificato nella proposal) e deve essere in grado di visualizzare graficamente
i diversi requisiti utilizzando rappresentazioni grafiche appropriate per facilitare la comprensione e l'analisi.
Il formato riconosciuto è precisato nei Requisiti 1.1, 1.2 e 1.3.

---

## Requisito 1.1 - Il documento dei requisiti è un file markdown con un titolo di livello 2 per ogni requisito
- **Priorità:** alta
- **Stato:** 🟡 proposto

Il documento dei requisiti è un unico file `requirements.md` in formato markdown (per la posizione vedi Requisito 8.1).

- Il titolo di livello 1 è il titolo del documento. Il testo tra il titolo di livello 1 e il primo requisito è un
  preambolo: viene mostrato come descrizione del documento, ma non genera nodi.
- Ogni requisito inizia con un titolo di livello 2 della forma `## Requisito N - Titolo` oppure
  `## Requirement N - Titolo`, dove il separatore tra numero e titolo può essere `-`, `.` oppure `:`.
- `N` è un numero oppure una sequenza di numeri separati da punti (`1`, `1.2`, `3.1.4`).
- Spazi in eccesso e un eventuale punto finale nel titolo vengono ignorati.
- Un titolo di livello 2 che non rispetta questa forma non è un requisito: la sua sezione viene ignorata nel grafo e
  segnalata come avviso (Requisito 14).
- Il requisito comprende tutto il contenuto fino al titolo di livello 2 successivo. I titoli di livello 3 o inferiore
  fanno parte della descrizione.
- Le righe orizzontali `---` tra i requisiti sono ammesse e vengono ignorate.
- I titoli contenuti in blocchi di codice delimitati (```` ``` ````) non vengono mai interpretati come struttura.

---

## Requisito 1.2 - Ogni requisito ha un blocco di attributi seguito da un testo descrittivo
- **Priorità:** alta
- **Stato:** 🟡 proposto

Subito dopo il titolo del requisito c'è un elenco di attributi, una riga per attributo, nella forma
`- **Nome:** valore`. L'elenco termina alla prima riga che non ha questa forma; una riga vuota prima del testo
descrittivo è facoltativa. Tutto ciò che segue è il testo descrittivo, in markdown.

Attributi riconosciuti (nomi senza distinzione tra maiuscole e minuscole, in italiano o in inglese):
- `Priorità` / `Priority`: `alta`, `media`, `bassa` (`high`, `medium`, `low`);
- `Stato` / `Status`: `proposto`, `accettato`, `rifiutato`, `deprecato` (`proposed`, `accepted`, `rejected`,
  `deprecated`), eventualmente preceduti da un'emoji. Emoji e formattazione (es. grassetto) vengono ignorate per
  riconoscere il valore, ma il valore viene mostrato così come è scritto;
- gli attributi di relazione definiti nel Requisito 9.2.

Gli attributi con nome non riconosciuto vengono conservati e mostrati nel dettaglio del requisito.
Un valore non riconosciuto per `Priorità` o `Stato` viene mostrato così com'è e segnalato come avviso.

---

## Requisito 1.3 - Ogni requisito ha un identificatore stabile e i requisiti formano una gerarchia
- **Priorità:** alta
- **Stato:** 🟡 proposto

L'identificatore di un requisito è derivato dal suo numero, nella forma `Req-N` (es. `Req-1.2`), e non dipende dal
titolo. È usato per i riferimenti (Requisito 9) e per ricordare il layout (Requisito 5.1).
Due requisiti con lo stesso numero sono un errore segnalato come avviso; nel grafo viene mostrato solo il primo.

La numerazione definisce una gerarchia: il padre di un requisito è il requisito esistente con il prefisso di numero
più lungo. Ad esempio `1.2` è figlio di `1` anche se `1.1` non esiste, come nell'esempio della proposal.

---

## Requisito 2 - L'applicazione è in grado di leggere e visualizzare graficamente uno o più documenti ADR
- **Priorità:** alta
- **Stato:** ✅ accettato

L'applicazione deve essere in grado di leggere e individuare la struttura di uno o più documenti ADR scritti in
linguaggio naturale (come esemplificato nella proposal) e deve essere in grado di visualizzare graficamente
i diversi ADR utilizzando rappresentazioni grafiche appropriate per facilitare la comprensione e l'analisi.
Se un ADR contiene più decisioni verrà usata una rappresentazione grafica per ogni decisione
(vedi Requisiti 3.1 e 4). Il formato riconosciuto è precisato nei Requisiti 2.1, 2.2 e 2.3.

---

## Requisito 2.1 - Ogni ADR è un file markdown con un titolo di livello 1 e sezioni di livello 2
- **Priorità:** alta
- **Stato:** 🟡 proposto

Ogni ADR è un file markdown distinto nella cartella degli ADR (Requisito 8.1).

- Il nome del file ha la forma `ADR-NNN-descrizione.md` (es. `ADR-001-autenticazione.md`).
- Il file inizia con un titolo di livello 1 della forma `# ADR NNN - Titolo`, dove il separatore può essere `-`,
  `.` oppure `:` e tra `ADR` e il numero può esserci uno spazio o un `-`.
- Il numero dell'ADR è quello del titolo. Se non coincide con quello del nome del file viene segnalato un avviso.
- L'identificatore dell'ADR è `ADR-NNN`. Il numero viene confrontato come valore numerico, quindi `ADR-1`, `ADR 1` e
  `ADR-001` indicano lo stesso ADR.
- Dopo il titolo può esserci un blocco di attributi (Requisito 2.3), poi le sezioni di livello 2:
  `Contesto` / `Context`, `Opzioni considerate` / `Considered options`, `Decisione` o `Decisioni` /
  `Decision` o `Decisions`, `Conseguenze` / `Consequences`.
- Le sezioni mancanti vengono segnalate come avviso; le sezioni con altri nomi vengono conservate e mostrate.
- Un ulteriore titolo di livello 1 all'interno del file viene trattato come titolo di livello 2, con un avviso.

---

## Requisito 2.2 - Le decisioni di un ADR sono riconosciute in tre formati
- **Priorità:** alta
- **Stato:** 🟡 proposto

La sezione `Decisione` / `Decisioni` contiene una o più decisioni, espresse in uno dei seguenti formati
(come negli esempi della proposal):
1. **testo libero**: la sezione è un'unica decisione, con identificatore `D1`;
2. **elenco numerato**: ogni voce di primo livello (`1.`, `2.`, ...) è una decisione, con identificatore `Dn` dove `n`
   è il numero della voce;
3. **sottosezioni**: ogni titolo di livello 3 della forma `### Dn. Titolo` o `### Dn - Titolo` è una decisione, che
   comprende il testo fino al titolo di livello 3 successivo.

Se la sezione contiene sottosezioni `### Dn`, vale il formato 3. Identificatori di decisione duplicati vengono
segnalati come avviso.
L'identificatore completo di una decisione è `ADR-NNN/Dn` (es. `ADR-001/D2`).

---

## Requisito 2.3 - Un ADR può avere un blocco di attributi
- **Priorità:** media
- **Stato:** 🟡 proposto

Subito dopo il titolo di livello 1 può esserci un elenco di attributi nella stessa forma dei requisiti
(`- **Nome:** valore`). Attributi riconosciuti:
- `Stato` / `Status`, con gli stessi valori del Requisito 1.2;
- `Data` / `Date`;
- `Decisore` / `Decider`;
- gli attributi di relazione del Requisito 9.2.

Gli altri attributi vengono conservati e mostrati.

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

- Il layout è associato agli identificatori degli elementi (Requisiti 1.3, 2.1 e 2.2), non ai titoli: cambiare il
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

## Requisito 8.1 - Posizione dei documenti nella cartella del progetto
- **Priorità:** alta
- **Stato:** 🟡 proposto

Nella cartella del progetto l'applicazione cerca, secondo le convenzioni della proposal:
- il documento dei requisiti `requirements.md`, prima nella cartella del progetto e poi nella sottocartella `spec/`;
- gli ADR nei file `*.md` della cartella `spec/adr/`, oppure della cartella `adr/` accanto a `requirements.md`.

Se il documento dei requisiti o la cartella degli ADR non vengono trovati, l'applicazione lo segnala e mostra
comunque gli elementi trovati.

---

## Requisito 9 - I riferimenti incrociati tra requisiti, ADR e decisioni sono riconosciuti
- **Priorità:** alta
- **Stato:** 🟡 proposto

La proposal chiede di mostrare in modo chiaro i rimandi tra requisiti e ADR, con link e riferimenti incrociati.
L'applicazione riconosce i riferimenti in tutti i documenti (requisiti e ADR) e li mostra come collegamenti tra i nodi.
Sono ammessi riferimenti tra requisiti, tra requisito e ADR, tra ADR e tra decisioni, in entrambe le direzioni.

---

## Requisito 9.1 - Sintassi dei riferimenti
- **Priorità:** alta
- **Stato:** 🟡 proposto

Un riferimento può essere scritto in due modi.

1. **Link markdown** `[testo](destinazione)`:
   - una destinazione che punta al file dei requisiti con ancora `#req-N` indica il requisito `Req-N`
     (es. `[Req-5](../requirements.md#req-5)`);
   - una destinazione che punta al file di un ADR indica l'ADR (es. `[ADR-1](./ADR-001-autenticazione.md)`);
     con ancora `#dn` indica la decisione `Dn` di quell'ADR;
   - il file di destinazione è riconosciuto dal nome, indipendentemente dal percorso relativo, così un link non
     diventa irrisolto se il percorso relativo è impreciso. Le ancore sono identificatori logici, non le ancore
     generate dai titoli markdown.
2. **Identificatore nel testo**, senza distinzione tra maiuscole e minuscole:
   - `Req-N`, `Requisito N`, `Requirement N`;
   - `ADR-NNN`, `ADR NNN`;
   - `ADR-NNN/Dn` per una decisione di un altro ADR;
   - `Dn` da solo, solo all'interno di un ADR, per una decisione dello stesso ADR (come indicato dalla proposal).

I riferimenti dentro blocchi di codice delimitati o codice inline non vengono riconosciuti.
Un elemento che cita se stesso non genera collegamenti.

---

## Requisito 9.2 - Le relazioni possono essere tipizzate con un attributo
- **Priorità:** alta
- **Stato:** 🟡 proposto

Un attributo il cui valore contiene uno o più riferimenti (separati da virgole) è un attributo di relazione: il nome
dell'attributo diventa il tipo della relazione, che va dall'elemento che contiene l'attributo agli elementi
referenziati. Esempi: `- **Correlato:** [Req-5](../requirements.md#req-5)`, `**Presuppone:** [ADR-1](./ADR-001-autenticazione.md)`.

- Un attributo di relazione è riconosciuto solo nel blocco di attributi dell'elemento. Un attributo in grassetto
  scritto altrove nel testo non è un attributo, e i riferimenti che contiene sono semplici citazioni.
- Tipi con significato noto, in italiano o in inglese: `Correlato` / `Related`, `Presuppone` / `Depends on`,
  `Sostituisce` / `Supersedes`. Un ADR sostituito da un altro è mostrato come superato.
- Qualunque altro nome di attributo produce comunque una relazione, etichettata con il nome dell'attributo.
- I riferimenti trovati nel testo, fuori dagli attributi, producono una relazione generica di citazione.

Il collegamento mostra il tipo della relazione con un'etichetta e uno stile diversi per ogni tipo.
Se tra due elementi esistono sia una relazione tipizzata sia una citazione, viene mostrata solo la relazione tipizzata.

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
