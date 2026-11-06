# Modello concettuale

Questo documento descrive i concetti del dominio di VisualSpec e le loro relazioni, indipendentemente dalle scelte
tecnologiche. Deriva dai [requisiti](./requirements.md) e dal [formato dei documenti](./format.md), e verrà aggiornato
man mano che gli ADR prendono decisioni.

## 1. Visione d'insieme

VisualSpec trasforma i documenti di un progetto in viste grafiche, in quattro passi:

1. **lettura**: i documenti vengono letti e scomposti in elementi (requisiti, ADR, decisioni) e in riferimenti
   grezzi, cioè i punti del testo che citano un altro elemento;
2. **risoluzione**: i riferimenti vengono collegati agli elementi che indicano e diventano relazioni;
3. **proiezione**: elementi e relazioni diventano nodi e collegamenti di una vista (la vista principale o la vista di
   dettaglio di un ADR);
4. **disposizione**: a ogni nodo e collegamento viene applicato il layout salvato, oppure un layout automatico se non
   ce n'è uno.

Ogni anomalia incontrata in questi passi produce un avviso. Quando un documento cambia, i quattro passi vengono
ripetuti; il layout salvato resta valido perché è legato agli identificatori degli elementi.

I documenti sono di sola lettura (Requisito 12): elementi, riferimenti, relazioni e viste sono interamente ricavati
dai documenti. L'unico stato che l'applicazione conserva e scrive è il layout.

```mermaid
classDiagram
direction LR

class Progetto {
  cartella
}
class Documento {
  <<astratto>>
  percorso
}
class DocumentoRequisiti
class DocumentoADR
class Elemento {
  <<astratto>>
  identificatore
  titolo
  testo
  origine
}
class Requisito {
  numero
  priorità
  stato
}
class ADR {
  numero
  stato
  superato
}
class Decisione {
  numero
}
class Sezione {
  tipo
  titolo
  testo
}
class Attributo {
  nome
  valore
  valoreRiconosciuto
}
class Riferimento {
  forma
  destinazione
  posizione
}
class Relazione {
  tipo
}
class Vista {
  identificatore
}
class Nodo
class Collegamento
class Layout
class Avviso {
  tipo
  messaggio
  posizione
}

Progetto "1" *-- "0..1" DocumentoRequisiti
Progetto "1" *-- "*" DocumentoADR
Progetto "1" *-- "1" Layout
Progetto "1" *-- "*" Avviso
Documento <|-- DocumentoRequisiti
Documento <|-- DocumentoADR
DocumentoRequisiti "1" *-- "*" Requisito
DocumentoADR "1" *-- "1" ADR
ADR "1" *-- "*" Sezione
ADR "1" *-- "*" Decisione
Elemento <|-- Requisito
Elemento <|-- ADR
Elemento <|-- Decisione
Elemento "1" *-- "*" Attributo
Elemento "1" *-- "*" Riferimento
Requisito "0..1" -- "*" Requisito : padre
Riferimento "*" --> "0..1" Elemento : risolto in
Relazione "*" --> "1" Elemento : origine
Relazione "*" --> "1" Elemento : destinazione
Relazione "1" o-- "1..*" Riferimento : derivata da
Vista "1" *-- "*" Nodo
Vista "1" *-- "*" Collegamento
Nodo "*" --> "1" Elemento : rappresenta
Collegamento "*" --> "1" Relazione : rappresenta
Layout "1" *-- "*" Vista : disposizione di
```

## 2. Progetto e documenti

**Progetto**: la cartella scelta dall'utente (Requisiti 7 e 8). Un solo progetto è aperto alla volta. Contiene al
più un documento dei requisiti, zero o più documenti ADR, il layout e gli avvisi correnti.

**Documento**: un file del progetto letto dall'applicazione, identificato dal suo percorso relativo alla cartella.
È un documento dei requisiti (`requirements.md`) oppure un documento ADR (un file della cartella `adr/` il cui nome
inizia con un numero di ADR). La posizione dei documenti è definita in [format.md](./format.md), sezione 1.

## 3. Elementi

**Elemento**: ciò che diventa un nodo. Ha:
- un **identificatore** stabile, ricavato solo da numeri (`Req-1.2`, `ADR-001`, `ADR-001/D2`; format.md, sezione 5);
- un **titolo** e un **testo** in markdown;
- un insieme di **attributi**;
- un'**origine**: documento e intervallo di righe da cui è stato letto, usata dagli avvisi e dalla navigazione.

Due elementi sono lo stesso elemento se e solo se hanno lo stesso identificatore.

**Requisito**: un elemento del documento dei requisiti. Ha un **numero** (es. `1.2`), una **priorità** e uno
**stato** (riconosciuti dagli attributi) e al più un **padre**: il requisito esistente con il prefisso di numero più
lungo (format.md, sezione 3.4). La relazione padre-figlio è ricavata dai numeri, non da un riferimento.

**ADR**: l'elemento che corrisponde a un documento ADR. Ha un **numero** (dal nome del file), uno **stato** e un
insieme ordinato di **sezioni**. Un ADR è **superato** se il suo stato è `superato` oppure se è la destinazione di una
relazione `Sostituisce` o l'origine di una relazione `Superato da` (format.md, sezione 6.3).

**Sezione**: una parte di un ADR introdotta da un titolo di livello 2. Ha un **tipo** (contesto, opzioni,
decisioni, conseguenze, addendum, altra), un titolo e un testo. Le sezioni non sono elementi: non hanno identificatore
e non diventano nodi, ma vengono mostrate nel dettaglio dell'ADR.

**Decisione**: un elemento contenuto in un ADR, con un **numero** `n` unico nell'ADR (identificatore `ADR-NNN/Dn`).
Appartiene a una sezione (la sezione delle decisioni, un addendum, oppure è essa stessa una sezione `## Dn`).
Un ADR può non avere decisioni riconoscibili.

**Attributo**: una coppia nome-valore del blocco di attributi di un elemento. Conserva il **valore** così come è
scritto e, per gli attributi noti (priorità, stato), il **valore riconosciuto**. Un attributo il cui valore contiene
riferimenti è un **attributo di relazione**.

## 4. Riferimenti e relazioni

**Riferimento**: un punto del testo o di un attributo di un elemento che cita un altro elemento. Ha:
- una **forma**: link markdown oppure identificatore nel testo (format.md, sezioni 6.1 e 6.2);
- una **destinazione**: l'identificatore citato, già normalizzato (es. `ADR 1` diventa `ADR-001`; `D2` in un ADR
  diventa `ADR-NNN/D2`);
- una **posizione** (documento e riga);
- l'**attributo di relazione** che lo contiene, se c'è.

Un riferimento è **risolto** se la destinazione è un elemento esistente, **non risolto** altrimenti
(Requisito 9.3). Un riferimento di un elemento a se stesso viene scartato.

**Relazione**: un legame orientato tra due elementi, ricavato da uno o più riferimenti risolti con la stessa origine,
la stessa destinazione e lo stesso tipo. Il **tipo** è il nome dell'attributo di relazione (es. `Correlato`,
`Presuppone`), normalizzato per i tipi noti e i loro sinonimi; per i riferimenti nel testo il tipo è **citazione**.

Regole:
- l'origine di una relazione è l'elemento più specifico che contiene il riferimento: una decisione se il riferimento
  è nel testo di una decisione, altrimenti l'ADR o il requisito;
- tra due elementi, una relazione tipizzata nasconde una citazione (Requisito 9.2);
- la gerarchia dei requisiti non è una relazione di questo tipo: è un **contenimento**, rappresentato a parte
  (Requisito 3.2).

## 5. Viste

**Vista**: una rappresentazione grafica di una parte degli elementi. Ha un identificatore:
- `main` per la **vista principale** (Requisito 3), che contiene un nodo per ogni requisito e per ogni ADR;
- `ADR-NNN` per la **vista di dettaglio** di un ADR con più di una decisione (Requisito 4), che contiene un nodo per
  ogni decisione dell'ADR e un nodo di collegamento per ogni elemento esterno in relazione con una di esse.

**Nodo**: la rappresentazione di un elemento in una vista. Nella vista principale il nodo di un ADR ha un
**compartimento** con una riga per ogni sua decisione (Requisito 3.1). Un **nodo di collegamento** rappresenta, in
una vista di dettaglio, un elemento che appartiene a un'altra vista, e porta a quella vista.

**Collegamento**: la rappresentazione di una relazione o di un contenimento in una vista. Nella vista principale un
collegamento che riguarda una decisione si aggancia alla riga della decisione nel compartimento del nodo dell'ADR.
Ogni collegamento ha una **chiave** stabile `origine>tipo>destinazione`, usata dal layout.

## 6. Layout

**Layout**: la disposizione salvata di tutte le viste del progetto (Requisiti 5 e 5.1; formato in ADR-001). Per ogni
vista contiene:
- la **posizione** dei nodi, indicizzata per identificatore dell'elemento;
- la **forma** dei collegamenti (percorso, snodi, punti di ancoraggio), indicizzata per chiave del collegamento.

Il layout può contenere voci di elementi o collegamenti che non esistono più: vengono conservate finché l'utente non
le elimina (Requisito 5.1). I nodi senza posizione salvata ricevono una posizione automatica, senza spostare gli altri.

## 7. Avvisi

**Avviso**: un'anomalia rilevata durante la lettura o la risoluzione (Requisito 14). Ha un **tipo** (es. sezione non
riconosciuta, identificatore duplicato, riferimento non risolto, valore di attributo non riconosciuto), un messaggio,
una posizione (documento e riga) e, se c'è, l'elemento coinvolto. Gli avvisi sono ricalcolati a ogni lettura e non
vengono salvati.

## 8. Stato della consultazione

Ciò che l'utente sta guardando non fa parte dei documenti né del layout, e non viene salvato:
- la **vista corrente** e la cronologia di navigazione tra le viste (Requisito 4);
- l'**elemento selezionato** (Requisito 10);
- la **ricerca** e i **filtri** attivi (Requisito 11).

Dopo una rilettura dei documenti, vista corrente ed elemento selezionato vengono mantenuti se esistono ancora
(Requisito 13).
