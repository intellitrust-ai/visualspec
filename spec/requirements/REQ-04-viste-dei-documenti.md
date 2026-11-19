# Requisito 4 - Ogni documento del progetto ha una vista dedicata, scelta da un elenco dei file
- **Priorità:** alta
- **Stato:** 🟢 implementato

Un progetto può avere molti ADR, anche lunghi: per questo la navigazione è organizzata per file.
- Una volta scelta la cartella, a sinistra c'è sempre l'elenco dei file del progetto riconosciuti, organizzato per
  cartelle come nel progetto: i documenti dei requisiti, gli ADR, i piani, gli altri documenti markdown e i file di
  diagramma ([format.md](../format.md), sezione 1).
- In cima all'elenco, separate dai file, ci sono le viste che riuniscono gli elementi di tutti i file, in
  quest'ordine: la vista d'insieme (Requisito 3), la vista dei requisiti (Requisito 4.2), la vista delle decisioni
  (Requisito 4.1) e la vista dei piani (Requisito 4.4). Ciascuna compare solo se il progetto ha elementi di quel tipo.
- Ogni voce ha un'icona della sua categoria: la stessa icona contrassegna la vista che riunisce una categoria e i
  file che l'applicazione ha riconosciuto di quella categoria (requisiti, ADR, piani), così si vede come è stato
  classificato ogni file. Gli altri documenti markdown e i file di diagramma hanno un'icona propria.
- Per ogni file di ADR, di requisito e di piano l'elenco mostra numero, titolo e stato. Sotto `decisions.md` l'elenco mostra i
  suoi ADR, ciascuno selezionabile come un file di ADR. I file con avvisi (Requisito 14) sono segnalati. L'elenco si
  può filtrare per testo.
- Selezionando una voce si apre la sua vista. I requisiti, gli ADR e i piani, in qualunque forma siano scritti, hanno
  due viste, tra cui l'utente passa con un selettore **Grafo / Documento**: si apre per prima la vista grafica (Requisiti
  4.1 e 4.2), e la vista documento (Requisito 4.3) è a un clic. Per un file di requisito la vista grafica è quella del
  requisito e dei suoi figli (Requisito 4.2); per un ADR di `decisions.md` la vista documento mostra `decisions.md`
  nel punto in cui inizia l'ADR. Gli altri documenti markdown hanno solo la vista documento; i file di diagramma si
  aprono nell'editor dei diagrammi (Requisito 15).
- La vista grafica di un documento mostra i suoi elementi e, come **nodi esterni** di aspetto attenuato (es. grigio), gli
  elementi di altri documenti in relazione con essi, sia in uscita sia in ingresso. Un ADR esterno è un unico nodo:
  i riferimenti a una sua decisione sono collegati al suo nodo, con l'identificatore della decisione come etichetta.
  Allo stesso modo, le relazioni nate da un unico riferimento `Req-N.*` (Requisito 9.2) verso requisiti esterni sono
  mostrate come un solo collegamento verso il nodo di `Req-N`, con il numero dei discendenti come etichetta
  (es. "+ 4 figli").
- Selezionando un nodo esterno si apre la vista grafica del suo documento, con l'elemento selezionato. La vista si
  presenta come aprendola dall'elenco dei file: con l'inquadratura in cui l'utente l'ha lasciata (Requisito 5), e se
  l'elemento resta fuori scorre quanto basta a mostrarlo. Se l'utente non l'ha mai spostata, si presenta intera; solo
  se è così grande che intera non si leggerebbe, si centra sull'elemento.
- È sempre possibile tornare alla vista precedente.

---

## Requisito 4.1 - La vista di un ADR mostra le sue decisioni
- **Priorità:** alta
- **Stato:** 🟢 implementato

La vista di un ADR mostra il nodo dell'ADR e un nodo per ogni sua decisione, legata all'ADR da un collegamento di
contenimento. I riferimenti tra decisioni dello stesso ADR sono collegamenti tra i loro nodi. I nodi esterni sono i
requisiti e gli altri ADR in relazione con l'ADR o con le sue decisioni (Requisito 4).

La vista delle decisioni riunisce allo stesso modo tutti gli ADR del progetto, in qualunque forma siano scritti,
ciascuno con le sue decisioni. I nodi esterni sono i requisiti e i piani in relazione con gli ADR o con le loro
decisioni.

---

## Requisito 4.2 - Le viste dei requisiti mostrano i requisiti e la loro gerarchia
- **Priorità:** alta
- **Stato:** 🟢 implementato

La vista dei requisiti mostra un nodo per ogni requisito del progetto, in qualunque forma sia scritto, con la
gerarchia (Requisito 3.2). I nodi esterni sono gli ADR in relazione con i requisiti, in particolare quelli che li
citano (Requisito 4).

La vista di un file di requisito (cartella `requirements/`) mostra il requisito principale del file e i suoi figli,
legati dalla gerarchia, come la vista di un ADR mostra le sue decisioni (Requisito 4.1). I nodi esterni sono gli
altri requisiti e gli ADR in relazione con i requisiti del file.

---

## Requisito 4.3 - La vista documento mostra un file markdown con i suoi diagrammi
- **Priorità:** alta
- **Stato:** 🟢 implementato

La vista documento mostra il file markdown reso come testo formattato, nell'ordine del file.
- I diagrammi ([format.md](../format.md), sezione 2.1) sono disegnati al loro posto. Ciascuno ha un comando per
  modificarlo nell'editor dei diagrammi (Requisito 15).
- I riferimenti riconosciuti (Requisito 9.1), sia link sia identificatori nel testo, portano all'elemento citato.
- Nei documenti dei requisiti e degli ADR, da un elemento della vista documento si passa allo stesso elemento nella
  vista grafica, e viceversa.

---

## Requisito 4.4 - La vista di un piano mostra ciò che il piano realizza
- **Priorità:** media
- **Stato:** 🟢 implementato

La vista di un piano (Requisito 17) mostra il nodo del piano e, come nodi esterni, i requisiti, gli ADR e gli altri
piani in relazione con esso: in particolare quelli che il piano realizza. Come per gli ADR esterni (Requisito 4), i
riferimenti a una decisione sono collegati al nodo del suo ADR, con l'identificatore della decisione come etichetta,
e un riferimento `Req-N.*` appare come un solo nodo `Req-N` con il numero dei discendenti (Requisito 4).

La vista dei piani riunisce allo stesso modo tutti i piani del progetto, con i requisiti e gli ADR in relazione con
essi come nodi esterni.

Nelle viste dei requisiti e degli ADR, i piani che li realizzano compaiono come nodi esterni, perché la relazione
`Realizza` è in ingresso: così da un requisito o da un ADR si vede quale piano lo realizza.
