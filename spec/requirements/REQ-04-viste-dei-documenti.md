# Requisito 4 - Ogni cartella e ogni documento del progetto ha una vista dedicata, scelta da un elenco dei file
- **Priorità:** alta
- **Stato:** 🟢 implementato

Un progetto può avere molti documenti, anche lunghi: per questo la navigazione è organizzata per file.
- Una volta scelta la cartella, a sinistra c'è sempre l'elenco dei file del progetto riconosciuti, organizzato per
  cartelle come nel progetto: i documenti riconosciuti dal formato del progetto (Requisito 20; per il formato
  architecture-centric, [format-archcentric.md](../format-archcentric.md), sezione 1), gli altri documenti markdown e i file di diagramma.
- In cima all'elenco, separata dai file, c'è la vista d'insieme (Requisito 3).
- Un'icona distingue le cartelle, i documenti che contengono elementi, gli altri documenti markdown e i file di
  diagramma. L'icona di un documento che contiene elementi ha il colore del tipo del suo elemento principale, così si
  vede come è stato riconosciuto ogni file.
- Per ogni file che contiene un elemento principale (un requisito con i suoi figli, un ADR, un piano, una capability,
  una change) l'elenco mostra intestazione, titolo e stato; per una cartella che è un elemento (una capability o una
  change di OpenSpec), li mostra la cartella. Un file con più elementi principali, come `decisions.md` nel formato
  architecture-centric, li mostra sotto di sé, ciascuno selezionabile come un file. I file con avvisi (Requisito 14)
  sono segnalati. L'elenco si può filtrare per testo.
- Selezionando una voce si apre la sua vista. Una cartella con elementi ha la sua vista grafica (Requisito 4.2), che
  si apre selezionandola. Gli elementi principali, in qualunque formato e forma siano scritti, hanno due viste, tra
  cui l'utente passa con un selettore **Grafo / Documento**: si apre per prima la vista grafica (Requisiti 4.1 e
  4.2), e la vista documento (Requisito 4.3) è a un clic. Per un ADR di `decisions.md` la vista documento mostra
  `decisions.md` nel punto in cui inizia l'ADR. Quando l'elemento è una cartella (una change di OpenSpec), la vista
  grafica si apre dalla cartella, e i documenti dentro di essa che non hanno una vista propria, come la proposta e i
  compiti, si aprono come documenti, con il selettore che porta al grafo dell'elemento. Gli altri documenti markdown,
  e i documenti del formato di cui il formato non legge il contenuto (le delta di una change archiviata), hanno solo
  la vista documento; i file di diagramma si aprono nell'editor dei diagrammi (Requisito 15).
- La vista grafica di una cartella, di un documento o di un elemento mostra i suoi elementi e, come **nodi esterni**
  di aspetto attenuato (es. grigio), gli elementi in relazione con essi, sia in uscita sia in ingresso
  (Requisito 4.4).
- Selezionando un nodo esterno si apre la sua vista grafica, con l'elemento selezionato. La vista si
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

## Requisito 4.1 - La vista di un elemento mostra l'elemento e ciò che contiene
- **Priorità:** alta
- **Stato:** 🟢 implementato

La vista di un elemento mostra il suo nodo e i nodi degli elementi che contiene, a ogni livello, legati dal
contenimento (Requisito 3.2): un ADR con le sue decisioni, un requisito con i suoi figli, una capability con i suoi
requisiti, una change con le sue decisioni di design. Un elemento che non contiene niente, come un piano, è il solo
nodo interno. I riferimenti tra elementi della vista sono collegamenti tra i loro nodi.

---

## Requisito 4.2 - La vista di una cartella o di un documento riunisce i suoi elementi
- **Priorità:** alta
- **Stato:** 🟢 implementato

- La vista di una cartella mostra gli elementi dei documenti della cartella e delle sue sottocartelle, con le loro
  parti: la cartella `decisions/` mostra tutti gli ADR con le loro decisioni, una sua sottocartella solo i suoi ADR;
  la cartella `specs/` di OpenSpec tutte le capability con i loro requisiti, `changes/` tutte le change.
- La vista di un documento che contiene più elementi, come `requirements.md` o `decisions.md` nel formato
  architecture-centric, mostra tutti i suoi elementi.
- Un documento che non contiene elementi ma dichiara relazioni, come la delta di una change di OpenSpec, ha come
  vista quella delle relazioni che dichiara: gli elementi a cui vanno sono interni, quelli da cui partono sono nodi
  esterni.
- Un documento che contiene un solo elemento, e una cartella che è un elemento, aprono la vista dell'elemento
  (Requisito 4.1). Una cartella senza elementi non ha vista grafica.
- Un documento che contiene solo le parti di un elemento descritto in un altro documento, come il design di una
  change di OpenSpec con le sue decisioni, mostra le parti e il loro contenitore, senza le relazioni del contenitore.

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

## Requisito 4.4 - I nodi esterni mostrano con chi la vista è in relazione
- **Priorità:** media
- **Stato:** 🟢 implementato

I nodi esterni di una vista sono gli elementi in relazione con i suoi elementi interni, in un verso o nell'altro: ad
esempio, nella vista di un requisito, gli ADR che lo soddisfano e i piani che lo realizzano, perché la relazione è in
ingresso. Così da ogni elemento si vede cosa lo riguarda.
- Una parte esterna non ha un nodo proprio: la rappresenta il nodo dell'elemento che la contiene, con l'intestazione
  della parte come etichetta del collegamento (un riferimento a `ADR-004/D2` va al nodo di `ADR-004`, con `D2`).
- Il formato può chiedere che anche altri elementi esterni siano rappresentati da ciò che li contiene, quando la vista
  sarebbe altrimenti illeggibile: nella vista di una change di OpenSpec i requisiti che la change tocca sono
  rappresentati dalla loro capability (Requisito 22.4), e nel formato architecture-centric un riferimento
  `Req-N.*` (Requisito 21.9) è un solo collegamento verso il nodo di `Req-N`, con il numero dei discendenti come
  etichetta (es. "+ 4 figli").
- Più collegamenti dello stesso tipo verso un nodo che ne rappresenta altri si uniscono in uno solo, con il loro
  numero.
- Selezionando un nodo che rappresenta altri elementi si apre la vista del documento in cui sono scritte le relazioni
  che rappresenta, se sono tutte nello stesso documento (dal nodo di una capability, nella vista di una change, si
  apre la delta della change per quella capability), altrimenti la vista dell'elemento.
