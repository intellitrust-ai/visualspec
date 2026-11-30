# Requisito 4 - Ogni documento del progetto ha una vista dedicata, scelta da un elenco dei file
- **Priorità:** alta
- **Stato:** 🟢 implementato

Un progetto può avere molti documenti, anche lunghi: per questo la navigazione è organizzata per file.
- Una volta scelta la cartella, a sinistra c'è sempre l'elenco dei file del progetto riconosciuti, organizzato per
  cartelle come nel progetto: i documenti riconosciuti dai formati del progetto (Requisito 20; per il formato
  architecture-centric, [format-archcentric.md](../format-archcentric.md), sezione 1), gli altri documenti markdown e i file di diagramma.
- In cima all'elenco, separate dai file, ci sono le viste che riuniscono gli elementi di tutti i file: per prima la
  vista d'insieme (Requisito 3), poi quelle dei formati del progetto. Per il formato architecture-centric sono, in
  quest'ordine, la vista dei requisiti (Requisito 4.2), la vista delle decisioni (Requisito 4.1) e la vista dei piani
  (Requisito 4.4); per OpenSpec, quelle del Requisito 22.4. Ciascuna compare solo se il progetto ha elementi di quel
  tipo.
- Ogni voce ha un'icona della sua categoria: la stessa icona contrassegna la vista che riunisce una categoria e i
  file che l'applicazione ha riconosciuto di quella categoria (requisiti, registri di decisioni, cambiamenti), così
  si vede come è stato
  classificato ogni file. Gli altri documenti markdown e i file di diagramma hanno un'icona propria.
- Per ogni file che contiene un elemento principale (un gruppo di requisiti, un requisito, un registro di decisioni,
  un cambiamento) l'elenco mostra identificatore, titolo e stato. Un file con più elementi principali, come
  `decisions.md` nel formato architecture-centric, li mostra sotto di sé, ciascuno selezionabile come un file. I file con avvisi (Requisito 14) sono segnalati. L'elenco si
  può filtrare per testo.
- Selezionando una voce si apre la sua vista. Gli elementi principali, in qualunque formato e forma siano scritti,
  hanno due viste, tra cui l'utente passa con un selettore **Grafo / Documento**: si apre per prima la vista grafica (Requisiti
  4.1 e 4.2), e la vista documento (Requisito 4.3) è a un clic. Per un file di requisito la vista grafica è quella del
  requisito e dei suoi figli (Requisito 4.2); per un ADR di `decisions.md` la vista documento mostra `decisions.md`
  nel punto in cui inizia l'ADR. Gli altri documenti markdown hanno solo la vista documento; i file di diagramma si
  aprono nell'editor dei diagrammi (Requisito 15).
- La vista grafica di un documento mostra i suoi elementi e, come **nodi esterni** di aspetto attenuato (es. grigio), gli
  elementi di altri documenti in relazione con essi, sia in uscita sia in ingresso. Un elemento esterno che contiene
  decisioni (un registro di decisioni, un cambiamento) è un unico nodo: i riferimenti a una sua decisione sono
  collegati al suo nodo, con l'identificatore della decisione come etichetta.
  Allo stesso modo, le relazioni nate da un unico riferimento `Req-N.*` (Requisito 21.9) verso requisiti esterni sono
  mostrate come un solo collegamento verso il nodo di `Req-N`, con il numero dei discendenti come etichetta
  (es. "+ 4 figli").
- Selezionando un nodo esterno si apre la vista grafica del suo documento, con l'elemento selezionato. La vista si
  presenta come aprendola dall'elenco dei file: con l'inquadratura in cui l'utente l'ha lasciata (Requisito 5), e se
  l'elemento resta fuori scorre quanto basta a mostrarlo. Se l'utente non l'ha mai spostata, si presenta intera; solo
  se è così grande che intera non si leggerebbe, si centra sull'elemento. Senza un elemento selezionato, una vista
  così grande che intera i nodi si vedrebbero appena si adatta alla sua larghezza o alla sua altezza, se così si
  legge, e parte dall'angolo in alto a sinistra: una lunga colonna di nodi (ad esempio i requisiti toccati da un
  cambiamento) si legge scorrendo.
- È sempre possibile tornare alla vista precedente, come la si era lasciata: una vista grafica con la sua
  inquadratura, un documento nel punto in cui lo si stava leggendo, anche se nel frattempo i suoi diagrammi si
  disegnano e cambiano l'altezza della pagina.

---

## Requisito 4.1 - La vista di un registro di decisioni mostra le sue decisioni
- **Priorità:** alta
- **Stato:** 🟢 implementato

La vista di un registro di decisioni (un ADR, nel formato architecture-centric) mostra il nodo del registro e un
nodo per ogni sua decisione, legata al registro da un collegamento di contenimento. I riferimenti tra decisioni dello
stesso registro sono collegamenti tra i loro nodi. I nodi esterni sono i requisiti e gli altri registri in relazione
con il registro o con le sue decisioni (Requisito 4).

La vista delle decisioni riunisce allo stesso modo tutti i registri di decisioni del progetto, in qualunque forma
siano scritti, ciascuno con le sue decisioni. I nodi esterni sono i requisiti e i cambiamenti in relazione con i
registri o con le loro decisioni.

---

## Requisito 4.2 - Le viste dei requisiti mostrano i requisiti e la loro gerarchia
- **Priorità:** alta
- **Stato:** 🟢 implementato

La vista dei requisiti mostra un nodo per ogni requisito del progetto, in qualunque forma sia scritto, con la
gerarchia (Requisito 3.2). I nodi esterni sono i registri di decisioni in relazione con i requisiti, in
particolare quelli che li citano (Requisito 4).

Nel formato architecture-centric, la vista di un file di requisito (cartella `requirements/`) mostra il requisito
principale del file e i suoi figli, legati dalla gerarchia, come la vista di un registro di decisioni mostra le sue
decisioni (Requisito 4.1). I nodi esterni sono gli altri requisiti e i registri di decisioni in relazione con i
requisiti del file.

---

## Requisito 4.3 - La vista documento mostra un file markdown con i suoi diagrammi
- **Priorità:** alta
- **Stato:** 🟢 implementato

La vista documento mostra il file markdown reso come testo formattato, nell'ordine del file.
- I diagrammi ([format-archcentric.md](../format-archcentric.md), sezione 2.1) sono disegnati al loro posto. Ciascuno ha un comando per
  modificarlo nell'editor dei diagrammi (Requisito 15).
- I riferimenti riconosciuti (Requisito 9.1), sia link sia identificatori nel testo, portano all'elemento citato.
- Nei documenti che contengono elementi, da un elemento della vista documento si passa allo stesso elemento nella
  vista grafica, e viceversa.

---

## Requisito 4.4 - La vista di un piano mostra ciò che il piano realizza
- **Priorità:** media
- **Stato:** 🟢 implementato

La vista di un piano (Requisito 21.7) mostra il nodo del piano e, come nodi esterni, i requisiti, i registri di
decisioni e gli altri piani in relazione con esso: in particolare quelli che il piano realizza. Come per i registri
di decisioni esterni (Requisito 4), i riferimenti a una decisione sono collegati al nodo del suo registro, con l'identificatore della decisione come etichetta,
e un riferimento `Req-N.*` appare come un solo nodo `Req-N` con il numero dei discendenti (Requisito 4).

La vista dei piani riunisce allo stesso modo tutti i piani del progetto, con i requisiti e i registri di decisioni
in relazione con essi come nodi esterni.

Nelle viste dei requisiti e dei registri di decisioni, i piani che li realizzano compaiono come nodi esterni, perché
la relazione `Realizza` è in ingresso: così da un requisito o da un registro di decisioni si vede quale piano lo
realizza.
