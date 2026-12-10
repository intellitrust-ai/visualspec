# ADR 007 - Layout automatico con ELK nel client, e viste fissate alla prima modifica

- **Stato:** ✅ accettato
- **Data:** 2026-11-07
- **Soddisfa:** [Req-5](../requirements/REQ-05-posizionamento-dei-nodi.md), [Req-5.1](../requirements/REQ-05-posizionamento-dei-nodi.md#req-5.1)
- **Correlato:** [Req-3](../requirements/REQ-03-vista-d-insieme.md), [Req-4](../requirements/REQ-04-viste-dei-documenti.md), [Req-16](../requirements/REQ-16-documenti-di-grandi-dimensioni.md)
- **Presuppone:** [ADR-1](./ADR-001-posizionamento-nodi-tramite-annotazioni.md), [ADR-3](./ADR-003-libreria-diagrammi-jointjs.md), [ADR-6](./ADR-006-lettura-dei-documenti.md)

## Contesto

Il Requisito 5 chiede che il posizionamento dei nodi sia all'inizio automatico e poi deciso dall'utente, e che le
scelte dell'utente siano ricordate (nel file `visualspec.layout`, ADR-001). Il Requisito 5.1 chiede che gli elementi
nuovi siano posizionati senza spostare quelli già posizionati, e che una vista si possa riportare al layout
automatico.

Da decidere:
- **dove** si calcola il layout automatico. La dimensione di un nodo dipende dal testo che contiene, e il testo si
  misura con precisione solo dove viene disegnato, cioè nel browser;
- **quando** il layout automatico viene scritto nel file. Se non si scrive mai, a ogni cambiamento dei documenti il
  layout automatico può ricalcolarsi diverso, e i nodi che l'utente non ha spostato cambiano posto. Se si scrive
  subito, basta aprire una vista per modificare il file del progetto, che è versionato con git;
- **come** si posizionano gli elementi nuovi in una vista già sistemata dall'utente. I prototipi hanno mostrato che
  ELK non tiene fermi i nodi già posizionati (ADR-003, conseguenze);
- **come** si disegnano i collegamenti senza forma salvata, senza instradarli tutti con `manhattan`, che sul grafo
  grande richiede 1,7 secondi solo per il primo disegno (ADR-003 D2).

## Opzioni considerate

**Layout nel server.** Il server conosce già la vista (ADR-006 D2), ma dovrebbe stimare la dimensione dei nodi senza
poter misurare il testo: le stime sbagliate producono nodi sovrapposti o troppo distanti.

**Layout nel client, in un web worker.** Il client misura i nodi già disegnati e passa le dimensioni a ELK, che gira
in un web worker per non bloccare l'interfaccia (ADR-003, conseguenze).

Per il salvataggio: **salvare sempre** il layout automatico, **non salvarlo mai**, oppure **salvarlo alla prima
modifica dell'utente** (D2).

## Decisioni

### D1. Il layout automatico si calcola nel client, con ELK in un web worker

Il client riceve la vista con il layout salvato (ADR-006 D2), disegna i nodi, ne misura le dimensioni e calcola con ELK
le posizioni mancanti, in un web worker. Il risultato è deterministico: nodi e collegamenti sono passati a ELK ordinati
per identificatore e per chiave, così gli stessi dati producono lo stesso layout.

Impostazioni di ELK (algoritmo `layered`, percorsi ortogonali):
- la direzione predefinita dipende dalla struttura degli elementi interni della vista (ADR-012 D2), non dal formato:
  - la vista d'insieme: dall'alto in basso;
  - le viste con un contenitore di parti tra gli elementi interni (un ADR, la cartella degli ADR, una change, la
    cartella delle change): da sinistra a destra, con gli elementi interni a sinistra, le parti al centro e i nodi
    esterni a destra. Un elemento con decine di parti o di collegamenti, tutti allo stesso livello, da sinistra a
    destra forma una colonna che si legge scorrendo, invece di una riga molto più larga dello schermo;
  - le altre viste con un elemento interno il cui tipo contiene elementi autonomi, cioè una gerarchia, anche senza
    figli nella vista (la cartella dei requisiti, un requisito, una capability di OpenSpec): dall'alto in basso, così
    la gerarchia scende;
  - le altre (un piano, la cartella dei piani, la delta di una change): da sinistra a destra;
- l'utente può scegliere per ogni vista un'altra direzione (D2), salvata nel file (ADR-001 D2);
- dall'alto in basso e da sinistra a destra, i nodi esterni stanno dopo gli elementi del documento, qualunque sia il
  verso della relazione;
- dal basso verso l'alto, le relazioni tipizzate seguono il loro verso, quindi le frecce salgono: in una vista di un
  ADR, in alto i requisiti che l'ADR soddisfa e gli ADR a cui è correlato, al centro l'ADR, in basso le sue
  decisioni. Il contenimento va dal figlio al padre, così i figli stanno sotto il padre. Con relazioni circolari ELK
  ne inverte qualcuna, e quella freccia scende;
- le citazioni non contano per il layout: sono molte e, se pesassero, disperderebbero i nodi. Contano le relazioni
  tipizzate e i contenimenti.

### D2. Una vista resta automatica finché l'utente non la modifica, poi viene fissata per intero

- **Vista automatica**: nel file non ci sono posizioni né collegamenti della vista, al più la riga con la sua
  direzione e la sua inquadratura (ADR-001 D2), che l'utente può cambiare senza fissare la vista. A ogni apertura il layout viene calcolato da ELK (D1) e non viene scritto nulla. Aprire una vista non modifica mai il file.
- **Prima modifica**: quando l'utente sposta un nodo o modifica un collegamento in una vista automatica, la vista
  viene **fissata**: nel file si salvano le posizioni di tutti i suoi nodi e la forma di tutti i suoi collegamenti,
  compresi gli snodi calcolati da ELK, non solo l'elemento modificato. Da quel momento la vista non cambia più da sola.
- **Comandi**: per ogni vista l'utente sceglie fra quattro modi:
  - **layout manuale**: fissa subito la vista così come è disegnata, come farebbe la prima modifica;
  - **layout automatico** in una delle tre direzioni (D1): toglie dal file le posizioni e i collegamenti della vista,
    che torna automatica e si ridispone con ELK in quella direzione (Requisito 5.1). Le posizioni scelte a mano si
    perdono, e anche l'inquadratura, che si riferiva alla disposizione precedente. La direzione si salva nella riga della vista, solo se è diversa da quella predefinita.

  Il modo attuale è sempre indicato: "manuale" per una vista fissata, la sua direzione per una vista automatica.

Così il file cambia solo per un'azione dell'utente o per un cambiamento dei documenti (D3), e una vista sistemata
appare uguale a chiunque apra il progetto.

### D3. In una vista fissata gli elementi nuovi si posizionano senza spostare gli altri

Quando in una vista fissata compare un nodo senza posizione salvata (un elemento nuovo, o rinumerato), il client lo
posiziona con un algoritmo proprio, senza ELK:
- un requisito figlio va sotto il padre, accanto agli altri figli;
- un nodo con collegamenti verso nodi già posizionati va vicino a loro, sul lato indicato dalla direzione della vista;
  dal basso verso l'alto, sotto i nodi a cui punta, oppure sopra quelli che puntano a lui;
- un nodo senza collegamenti va in una fascia sotto l'area occupata dalla vista;
- partendo da quel punto, si cerca il primo spazio libero che non si sovrapponga ad altri nodi, con un margine.

I nodi nuovi sono trattati in ordine di identificatore, così il risultato è deterministico. I loro collegamenti sono
instradati una volta con `manhattan`. Posizioni e percorsi nuovi vengono salvati subito, perché la vista è fissata.

### D4. I collegamenti hanno sempre una forma, calcolata o salvata

Per rispettare ADR-003 D2 senza instradare tutto con `manhattan`:
- in una vista automatica i collegamenti usano come snodi il percorso ortogonale calcolato da ELK;
- in una vista fissata usano la forma salvata;
- quando l'utente sposta un nodo, i collegamenti ortogonali che lo toccano vengono instradati di nuovo alla fine del
  trascinamento, e la nuova forma viene salvata. Vale il percorso che l'utente vede mentre trascina, con la piega a
  metà strada tra i due nodi, dove le etichette stanno nello spazio libero; se attraversa un altro nodo, vale quello di
  `manhattan`, che lo aggira. `manhattan` da solo piega appena può: i collegamenti che partono da un nodo
  correrebbero tutti accanto ai nodi di destinazione, con le etichette sopra di essi. I collegamenti diretti restano
  diretti: seguono il nodo, con i loro snodi e i loro ancoraggi;
- quando l'utente sposta insieme più nodi selezionati, i collegamenti tra due nodi spostati si spostano interi, con
  i loro snodi, e restano come sono; quelli tra un nodo spostato e uno fermo si comportano come nello spostamento di
  un nodo solo;
- quando l'utente cambia il percorso di un collegamento, la forma si ricalcola subito: un percorso diretto perde gli
  snodi e diventa un segmento solo tra i due ancoraggi, un percorso ortogonale viene instradato di nuovo come alla
  fine di un trascinamento. Gli snodi aggiunti dopo restano.

## Conseguenze

- Il file `visualspec.layout` contiene solo le viste che qualcuno ha sistemato, ma per quelle contiene tutti i nodi e
  tutti i collegamenti: per la vista d'insieme del grafo grande, circa 350 righe di nodi e 470 di collegamenti. Resta un
  file di testo leggibile, con differenze per riga (ADR-001).
- Quando i documenti cambiano, in una vista fissata il file cambia per gli elementi nuovi (D3). La modifica del file
  accompagna quella dei documenti, quindi in git compare insieme ad essa.
- Il layout automatico dipende dalla misura del testo, quindi da caratteri e sistema: due persone possono vedere una
  vista automatica in modo leggermente diverso. Una volta fissata, la vista è uguale per tutti.
- Il posizionamento incrementale (D3) è codice nostro e va provato con casi dedicati: figli aggiunti, elementi senza
  collegamenti, viste dense senza spazio libero vicino.
- ELK (EPL-2.0) e il web worker fanno parte del client; ELK non gira nel server.
