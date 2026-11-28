# Modello concettuale

Questo documento descrive i concetti del dominio di VisualSpec e le loro relazioni, indipendentemente dalle scelte
tecnologiche. Deriva dai [requisiti](./) e dal [formato dei documenti](../format-archcentric.md), e verrà aggiornato
man mano che gli ADR prendono decisioni.

## 1. Visione d'insieme

VisualSpec trasforma i documenti di un progetto in viste grafiche, in quattro passi:

1. **lettura**: i documenti vengono letti dall'adattatore del formato del progetto (sezione 2), e scomposti in
   elementi (requisiti, ADR, decisioni, piani, ...) e in riferimenti grezzi, cioè i punti del testo che citano un
   altro elemento;
2. **risoluzione**: i riferimenti vengono collegati agli elementi che indicano e diventano relazioni;
3. **proiezione**: elementi e relazioni diventano nodi e collegamenti di una vista (la vista di una cartella, di un
   documento, di un elemento, o la vista d'insieme);
4. **disposizione**: a ogni nodo e collegamento viene applicato il layout salvato, oppure un layout automatico se non
   ce n'è uno.

Ogni anomalia incontrata in questi passi produce un avviso. Quando un documento cambia, i quattro passi vengono
ripetuti; il layout salvato resta valido perché è legato agli identificatori degli elementi.

I documenti sono di sola lettura (Requisito 12): elementi, riferimenti, relazioni e viste sono interamente ricavati
dai documenti. Lo stato che l'applicazione conserva e scrive è il layout e, quando l'utente sceglie il formato, le
impostazioni; scrive inoltre i diagrammi del modello, che però non interpreta.

```mermaid
flowchart LR
  Documenti[("Documenti del progetto<br>nel suo formato, altri markdown")]
  Lettura["1. Lettura"]
  Grezzi["Elementi e riferimenti grezzi"]
  Risoluzione["2. Risoluzione"]
  Relazioni["Elementi e relazioni"]
  Proiezione["3. Proiezione"]
  Viste["Nodi e collegamenti di una vista"]
  Disposizione["4. Disposizione"]
  Layout[("visualspec.layout")]
  Disegno["Vista disegnata"]
  Avvisi["Avvisi"]

  Documenti --> Lettura --> Grezzi --> Risoluzione --> Relazioni --> Proiezione --> Viste --> Disposizione --> Disegno
  Layout --> Disposizione
  Disposizione -. "spostamenti dell'utente" .-> Layout
  Lettura -.-> Avvisi
  Risoluzione -.-> Avvisi
```

## 2. Progetto e documenti

**Progetto**: la cartella scelta dall'utente (Requisiti 7 e 8). Un solo progetto è aperto alla volta. Contiene i
documenti del suo formato, gli altri documenti markdown e i file di diagramma, il layout, le impostazioni se
l'utente ha scelto il formato, e gli avvisi correnti.

**Formato**: un modo di scrivere la documentazione, con le sue regole su file, struttura, identificatori e riferimenti
(Requisito 20). Il formato descritto finora, quello di [format-archcentric.md](../format-archcentric.md), è il **formato architecture-centric**
(Requisito 21); un altro è **OpenSpec** (Requisito 22). Ogni formato è letto da un **adattatore**, che riconosce se il
progetto contiene documenti nel suo formato, **rivendica** i file che gli appartengono e ne ricava elementi,
riferimenti grezzi e regole di risoluzione (ADR-012 D1). L'adattatore dà anche la **descrizione del formato**: i tipi
di elemento e di relazione, gli stati, gli attributi e gli avvisi del formato, con i loro nomi (sezione 3; ADR-012
D3).

**Formato del progetto**: un progetto è letto da un solo adattatore (Requisito 20.2), riconosciuto all'apertura dai
percorsi e dal contenuto dei documenti; se il riconoscimento è ambiguo lo sceglie l'utente, e la scelta è salvata
nelle **impostazioni** del progetto, che prevalgono sul riconoscimento (Requisito 20.3). Ogni adattatore ha la sua
**cartella del formato**: la cartella delle specifiche per il formato architecture-centric, `openspec/` per OpenSpec.

**Cartella**: una cartella della cartella del formato, che contiene cartelle e documenti. Una cartella può essere essa
stessa un elemento: la cartella di una capability o di una change di OpenSpec.

**Documento**: un file del progetto letto dall'applicazione, identificato dal suo percorso relativo alla cartella.
È un **documento del formato**, che l'adattatore rivendica e da cui ricava elementi (sotto), oppure un **altro
documento markdown**, che non contiene elementi ma si consulta nella vista documento (Requisito 4.3).

Nel formato architecture-centric i documenti stanno nella cartella delle specifiche ([format-archcentric.md](../format-archcentric.md),
sezione 1), anche in sottocartelle delle cartelle dei requisiti, degli ADR e dei piani, e sono di tre tipi:
- un **documento dei requisiti**: il file unico `requirements.md`, con tutti i requisiti, oppure un file della
  cartella `requirements/`, con un requisito e i suoi figli;
- un **documento ADR**: un file della cartella `decisions/`, con un solo ADR, oppure il file unico `decisions.md`,
  con tutti gli ADR;
- un **documento di piano**: un file della cartella `plans/`, con un solo piano.

I documenti di OpenSpec (Requisito 22) stanno nella cartella `openspec/`, o nel progetto stesso se lo si apre da
quella cartella: un **documento di specifica**
(`specs/<capability>/spec.md`), con una capability e i suoi requisiti; i documenti di un **cambiamento** in corso o
archiviato (`proposal.md`, `design.md`, `tasks.md`); i **documenti delta** (`specs/<capability>/spec.md` dentro un
cambiamento), che non contengono elementi ma dichiarano i requisiti che il cambiamento aggiunge, modifica, rimuove o
rinomina.

```mermaid
classDiagram
  direction LR

  class Progetto {
    cartella
  }
  class Formato {
    nome
  }
  class Adattatore
  class DescrizioneDelFormato["Descrizione del formato"]
  class Cartella {
    percorso
  }
  class Documento {
    percorso
  }
  class Elemento {
    identificatore
    tipo
    intestazione
  }
  class Impostazioni {
    formato scelto
  }

  Progetto "1" --> "1" Adattatore : formato del progetto
  Progetto "1" *-- "0..1" Impostazioni
  Impostazioni ..> Adattatore : sceglie
  Adattatore "1" --> "1" Formato : legge
  Adattatore "1" --> "1" DescrizioneDelFormato : dà
  Adattatore "1" --> "*" Documento : rivendica
  Progetto "1" *-- "1" Cartella : cartella del formato
  Cartella "1" *-- "*" Cartella
  Cartella "1" *-- "*" Documento
  Documento "1" *-- "*" Elemento
  Cartella "0..1" -- "0..1" Elemento : è
```

**Diagramma**: un diagramma Mermaid del progetto (Requisito 15). È un **file di diagramma** (`.mermaid`) oppure
un **blocco di diagramma** dentro un documento ([format-archcentric.md](../format-archcentric.md), sezione 2.1), identificato dal documento e
dal numero d'ordine del blocco nel documento. L'applicazione non lo interpreta: lo passa così com'è all'editor dei
diagrammi e ne salva le modifiche (ADR-004). Non contiene elementi e non partecipa alla lettura, alla risoluzione e
alla proiezione descritte in questo documento: un blocco di diagramma è codice, e modificarlo non cambia gli
elementi del documento che lo contiene.

## 3. Elementi

**Elemento**: ciò che diventa un nodo. Ha:
- un **identificatore** stabile, unico nel progetto. Nel formato architecture-centric è ricavato solo da numeri
  (`Req-1.2`, `ADR-001`, `ADR-001/D2`; format-archcentric.md, sezione 5); nei formati senza identificatori l'adattatore lo
  costruisce dalla struttura, con un prefisso che lo distingue dagli altri formati (in OpenSpec `cap:auth#user-login`,
  `change:add-2fa`; ADR-014 D3);
- un **tipo**, uno di quelli che la descrizione del formato elenca (sotto), e uno **stato**, se il formato lo prevede;
- un'**intestazione**: ciò che il nodo mostra in testa per riconoscere e citare l'elemento (Requisito 3.1). Ogni
  formato la sceglie: nel formato architecture-centric è l'identificatore (`Req-1.2`, `ADR-001`, `D2`), in OpenSpec
  un nome breve. L'identificatore resta la chiave dell'elemento anche quando non si mostra;
- un **titolo** e un **testo** in markdown;
- al più un **contenitore**: l'elemento che lo contiene (sezione 4, contenimento);
- un insieme di **attributi**;
- un'**origine**: documento e intervallo di righe da cui è stato letto, usata dagli avvisi e dalla navigazione.

Due elementi sono lo stesso elemento se e solo se hanno lo stesso identificatore.

**Tipo e legame**: il tipo di un elemento è uno dei tipi del suo formato (requisito, ADR, piano, capability,
change, ...), con il suo nome. La descrizione del formato dice, per ogni tipo, quali tipi può contenere e con quale
**legame** (Requisito 20.1, ADR-012 D2):
- **autonomo**: l'elemento contenuto ha un nodo proprio in ogni vista, come un requisito figlio di un altro;
- **parte**: l'elemento contenuto esiste solo dentro il suo contenitore, come una decisione di un ADR, e fuori dalle
  viste in cui il contenitore è interno lo rappresenta il contenitore (sezione 5).

Un elemento con figli autonomi è un **gruppo**, uno con parti un **contenitore di parti**, uno senza figli una
**foglia**: non sono proprietà scritte sull'elemento, ma conseguenze del suo tipo. Notazione, filtri e regole delle
viste dipendono dalla struttura e dalla descrizione, mai dal nome di un tipo.

| Formato | Tipo | Contiene | Legame |
|---|---|---|---|
| architecture-centric | requisito | requisiti | autonomo |
| architecture-centric | ADR | decisioni | parte |
| architecture-centric | decisione, piano | niente | |
| OpenSpec | capability | requisiti | autonomo |
| OpenSpec | change | decisioni di design | parte |
| OpenSpec | requisito, decisione di design | niente | |

**Stato**: uno dei valori di stato del formato, con il suo nome e un **tono** (proposto, accettato, in corso,
concluso, rifiutato, deprecato, superato) che ne decide il colore e se il nodo appare spento.

**Termini del formato e testo dell'autore** (Requisito 18): i nomi dei tipi, degli stati, dei tipi di relazione e
degli attributi che il formato riconosce sono termini del formato, mostrati nella lingua dell'interfaccia anche quando
l'autore li ha scritti in un'altra; titoli, testo e attributi non riconosciuti sono testo dell'autore, mostrato come è
scritto.

Gli elementi descritti qui sotto sono quelli del formato architecture-centric, seguiti da quelli di OpenSpec.

**Requisito**: un elemento del documento dei requisiti. Ha un **numero** (es. `1.2`), una **priorità** e uno
**stato** (riconosciuti dagli attributi) e al più un **padre**: il requisito esistente con il prefisso di numero più
lungo (format-archcentric.md, sezione 3.4). La relazione padre-figlio è ricavata dai numeri, non da un riferimento.

**ADR**: l'elemento che corrisponde a un ADR. Ha un **numero** (dal nome del file, oppure dal titolo in
`decisions.md`), uno **stato** e un
insieme ordinato di **sezioni**. Un ADR è **superato** se il suo stato è `superato` oppure se è la destinazione di una
relazione `Sostituisce` o l'origine di una relazione `Superato da` (format-archcentric.md, sezione 6.3).

**Sezione**: una parte di un ADR introdotta da un titolo di livello 2. Ha un **tipo** (contesto, opzioni,
decisioni, conseguenze, addendum, altra), un titolo e un testo. Le sezioni non sono elementi: non hanno identificatore
e non diventano nodi, ma vengono mostrate nel dettaglio dell'ADR.

**Decisione**: un elemento contenuto in un ADR, con un **numero** `n` unico nell'ADR (identificatore `ADR-NNN/Dn`).
Appartiene a una sezione (la sezione delle decisioni, un addendum, oppure è essa stessa una sezione `## Dn`).
Un ADR può non avere decisioni riconoscibili.

**Piano**: l'elemento che corrisponde a un documento di piano (format-archcentric.md, sezione 7). Ha un **numero** (dal nome del
file, identificatore `PLAN-N`), uno **stato** e un testo libero. Le relazioni della sua intestazione, in particolare
`Realizza`, lo legano ai requisiti, agli ADR e alle decisioni che realizza; i riferimenti del testo sono sue citazioni.
Le parti del testo (es. le tappe) non sono elementi.

**Capability** (OpenSpec): l'elemento di un documento di specifica, che è anche la sua cartella. Contiene i requisiti scritti nel
documento e, nella sua capability, quelli aggiunti da cambiamenti in corso; il suo testo è lo scopo (`## Purpose`).

**Decisione di design** (OpenSpec): una decisione della sezione `## Decisions` del `design.md` di un
cambiamento, che la contiene (`change:<nome>/Dn`). È scritta nelle forme delle decisioni di un ADR (format-archcentric.md,
sezione 4.4), oppure come titolo senza numero, numerato nell'ordine del documento.

**Requisito di OpenSpec**: un `### Requirement:` di una capability, riconosciuto dal nome. Ha uno
**stato** ricavato dalla posizione: in vigore se è nella specifica, proposto se è aggiunto da un cambiamento in
corso (Requisito 22.3). Gli **scenari** fanno parte del suo testo e non sono elementi. Un requisito modificato da un
cambiamento in corso ha anche un **testo proposto**, quello scritto nella delta, che si legge accanto al testo
corrente (Requisito 22.2).

**Change** (OpenSpec): un cambiamento in corso o archiviato, che è anche la sua cartella, con il titolo e il testo della sua
proposta, uno **stato** ricavato (proposta, in corso, archiviata) e un **avanzamento**: i compiti completati su
quelli di `tasks.md`. Contiene le **decisioni** del suo design, se ne ha. Lo stesso cambiamento ha lo stesso
identificatore in corso e in archivio.

**Attributo**: una coppia nome-valore del blocco di attributi di un elemento. Conserva il **valore** così come è
scritto e, per gli attributi noti (priorità, stato), il **valore riconosciuto**. Un attributo il cui valore contiene
riferimenti è un **attributo di relazione**. I formati senza attributi (come OpenSpec) ricavano lo stato in altro modo.

Il primo diagramma mostra i documenti e gli elementi del formato architecture-centric, il secondo quelli di OpenSpec.

```mermaid
classDiagram
  direction LR

  class Progetto {
    cartella
  }
  class Documento {
    <<abstract>>
    percorso
  }
  class DocumentoRequisiti
  class DocumentoADR
  class DocumentoPiano
  class DocumentoMarkdown
  class Diagramma {
    <<abstract>>
  }
  class FileDiagramma {
    percorso
  }
  class BloccoDiagramma {
    numero
  }
  class Elemento {
    <<abstract>>
    identificatore
    titolo
    testo
    posizione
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
  class Piano {
    numero
    stato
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

  Progetto "1" *-- "*" DocumentoRequisiti
  Progetto "1" *-- "*" DocumentoADR
  Progetto "1" *-- "*" DocumentoPiano
  Progetto "1" *-- "*" DocumentoMarkdown
  Progetto "1" *-- "*" FileDiagramma
  Diagramma <|-- FileDiagramma
  Diagramma <|-- BloccoDiagramma
  Documento "1" *-- "*" BloccoDiagramma
  Documento <|-- DocumentoMarkdown
  Documento <|-- DocumentoRequisiti
  Documento <|-- DocumentoADR
  DocumentoRequisiti "1" *-- "1..*" Requisito
  DocumentoADR "1" *-- "1..*" ADR
  DocumentoPiano "1" *-- "1" Piano
  Documento <|-- DocumentoPiano
  ADR "1" *-- "*" Sezione
  ADR "1" *-- "*" Decisione
  Elemento <|-- Requisito
  Elemento <|-- ADR
  Elemento <|-- Decisione
  Elemento <|-- Piano
  Elemento "1" *-- "*" Attributo
  Requisito "0..1" -- "*" Requisito : padre
%% graph:positions {"Progetto":{"x":-204,"y":421},"Documento":{"x":12,"y":638},"DocumentoRequisiti":{"x":292,"y":525},"DocumentoADR":{"x":292,"y":660},"DocumentoPiano":{"x":292,"y":210},"DocumentoMarkdown":{"x":292,"y":287},"Diagramma":{"x":24,"y":24},"FileDiagramma":{"x":-96,"y":132},"BloccoDiagramma":{"x":120,"y":132},"Elemento":{"x":292,"y":360},"Requisito":{"x":542,"y":479},"ADR":{"x":542,"y":614},"Piano":{"x":542,"y":201},"Decisione":{"x":792,"y":403},"Sezione":{"x":792,"y":629},"Attributo":{"x":542,"y":318}}
```

```mermaid
classDiagram
  direction LR

  class Progetto {
    cartella
  }
  class DocumentoSpecifica["Documento di specifica"] {
    percorso
  }
  class DocumentoCambiamento["Documenti di un cambiamento"] {
    proposal.md
    design.md
    tasks.md
  }
  class DocumentoDelta["Documento delta"] {
    percorso
  }
  class Elemento {
    <<abstract>>
    identificatore
    tipo
    intestazione
  }
  class Capability {
    percorso
  }
  class RequisitoOpenSpec["Requisito di OpenSpec"] {
    nome
    stato
  }
  class Change {
    nome
    stato
    avanzamento
  }
  class DecisioneDiDesign["Decisione di design"] {
    numero
  }

  Progetto "1" *-- "*" DocumentoSpecifica
  Progetto "1" *-- "*" DocumentoCambiamento
  DocumentoCambiamento "1" *-- "*" DocumentoDelta
  DocumentoSpecifica "1" *-- "1" Capability
  DocumentoCambiamento "1" *-- "1" Change
  Capability "1" *-- "*" RequisitoOpenSpec
  Change "1" *-- "*" DecisioneDiDesign
  DocumentoDelta ..> RequisitoOpenSpec : aggiunge, modifica, rimuove, rinomina
  Elemento <|-- Capability
  Elemento <|-- RequisitoOpenSpec
  Elemento <|-- Change
  Elemento <|-- DecisioneDiDesign
```

## 4. Riferimenti e relazioni

**Riferimento**: un punto del testo o di un attributo di un elemento che cita un altro elemento. Ha:
- una **forma**: link markdown oppure identificatore nel testo (format-archcentric.md, sezioni 6.1 e 6.2), oppure un legame dato
  dalla struttura dei documenti, come un requisito in un documento delta di OpenSpec;
- una **destinazione**: l'identificatore citato, già normalizzato (es. `ADR 1` diventa `ADR-001`; `D2` in un ADR
  diventa `ADR-NNN/D2`);
- una **posizione** (documento e riga), che per un legame strutturale può essere in un altro documento dell'elemento
  (la delta di un cambiamento);
- l'**attributo di relazione** che lo contiene, se c'è.

La destinazione può essere anche un **sottoalbero** di requisiti (`Req-N.*`, solo negli attributi di relazione;
format-archcentric.md, sezione 6.3): la risoluzione lo espande in una relazione verso `Req-N` e una verso ogni suo discendente.

Un riferimento è **risolto** se la destinazione è un elemento esistente, **non risolto** altrimenti
(Requisito 9.3). Un riferimento di un elemento a se stesso viene scartato.

**Relazione**: un legame orientato tra due elementi, ricavato da uno o più riferimenti risolti con la stessa origine,
la stessa destinazione e lo stesso tipo. Il **tipo** è il nome dell'attributo di relazione (es. `Correlato`,
`Presuppone`), normalizzato per i tipi noti e i loro sinonimi; per i riferimenti nel testo il tipo è **citazione**.

Regole:
- l'origine di una relazione è l'elemento più specifico che contiene il riferimento: una decisione se il riferimento
  è nel testo di una decisione, altrimenti l'ADR o il requisito;
- una relazione tipizzata nasconde una citazione tra gli stessi elementi (Requisito 9.2). La regola si applica nelle
  viste, ai collegamenti tra due nodi (sezione 5): le relazioni restano tutte, e il dettaglio di un elemento elenca
  sempre le sue citazioni;
- il legame tra un elemento e il suo contenitore non è una relazione di questo tipo: è un **contenimento**,
  rappresentato a parte (Requisito 3.2). Sono contenimenti la gerarchia dei requisiti, le decisioni di un ADR, i
  requisiti di una capability e le decisioni di design di un cambiamento.

Le relazioni sono quindi di tre specie: il **contenimento**, la **citazione** e la **relazione tipizzata**, che ha
uno dei tipi di relazione del formato (i tipi noti di format-archcentric.md, sezione 6.3; le operazioni delle delta di
OpenSpec), con il suo nome e il suo colore. Un tipo che il formato non riconosce è un tipo a sé, con il nome scritto
come etichetta. In OpenSpec ogni requisito di un documento delta produce una relazione tipizzata dal cambiamento al
requisito, con il tipo dell'operazione: `adds`, `modifies`, `removes`, `renames` (Requisito 22.2); una delta che
riguarda un requisito inesistente è un riferimento non risolto. Le delta di un cambiamento archiviato sono già
applicate alle specifiche e non danno relazioni (ADR-014 D4).

```mermaid
classDiagram
  direction LR

  class Elemento {
    <<abstract>>
    identificatore
  }
  class Riferimento {
    forma
    destinazione
    posizione
    attributoDiRelazione
  }
  class Relazione {
    tipo
  }
  class Contenimento
  class Avviso {
    tipo
    parametri
    posizione
  }

  Elemento "1" *-- "*" Riferimento : contiene
  Riferimento "*" --> "0..1" Elemento : risolto in
  Relazione "*" --> "1" Elemento : origine
  Relazione "*" --> "1" Elemento : destinazione
  Relazione "1" o-- "1..*" Riferimento : derivata da
  Contenimento "*" --> "1" Elemento : contenitore
  Contenimento "*" --> "1" Elemento : contenuto
  Avviso "*" --> "0..1" Elemento : riguarda
%% graph:positions {"Elemento":{"x":512,"y":235},"Riferimento":{"x":144,"y":106},"Relazione":{"x":144,"y":324},"Contenimento":{"x":504,"y":444},"Avviso":{"x":852,"y":218}}
```

## 5. Viste

**Vista**: una rappresentazione grafica di una parte degli elementi. Le viste sono le stesse in ogni formato: ogni
contenitore ha la sua (Requisiti 3 e 4, ADR-012 D5), con un identificatore:
- `all` per la **vista d'insieme** (Requisito 3), la vista della cartella del formato: un nodo per ogni elemento che
  non è una parte, secondo le opzioni scelte. Le opzioni non cambiano l'identificatore: la vista ha un solo layout;
- `dir:<percorso>` per la **vista di una cartella** (Requisito 4.2): gli elementi dei documenti della cartella e
  delle sue sottocartelle, con le loro parti (`dir:decisions`, `dir:specs`);
- `doc:<percorso>` per la **vista di un documento** (Requisito 4.2) che contiene più elementi principali
  (`requirements.md`, `decisions.md`), oppure che dichiara relazioni per elementi di altri documenti, come una delta di
  OpenSpec: gli elementi a cui vanno le relazioni sono interni, quelli da cui partono esterni; oppure che contiene solo
  le parti di un elemento di un altro documento, come il design di una change: le parti e il loro contenitore, senza le
  relazioni del contenitore;
- l'identificatore dell'elemento per la **vista di un elemento** (Requisito 4.1): l'elemento e ciò che contiene, a
  ogni livello (`Req-1`, `ADR-001`, `PLAN-1`, `cap:auth`, `change:add-2fa`). Una parte non ha una vista propria.

Nei due primi casi il percorso è relativo alla cartella del formato, codificato come in un indirizzo, perché il file di
layout separa i campi con gli spazi. Un documento con un solo elemento principale e una cartella che è un elemento
aprono la vista dell'elemento; una cartella senza elementi non ha vista. Un documento senza vista propria che non
contiene elementi, o solo quello della cartella in cui sta, si apre come documento. Un elemento sta nella cartella del suo
contenitore più esterno, e un elemento che è una cartella sta nella sua. Le viste grafiche contengono anche i nodi esterni. La vista documento (Requisito 4.3) non è una
vista di questo tipo: mostra il testo del file e non ha nodi né layout.

**Nodo**: la rappresentazione di un elemento in una vista. Gli elementi della vista sono **interni**; le parti di un
elemento interno sono interne, tranne nella vista d'insieme. Un **nodo esterno** rappresenta un elemento non interno
in relazione (in uscita o in ingresso) con un elemento interno, e porta alla vista del suo contenitore più esterno, in
cui è interno (Requisito 4.4). Una parte
esterna non ha un nodo proprio: la rappresenta il nodo del suo contenitore (l'ADR, o la change per una decisione di
design). Allo stesso modo la descrizione del formato può chiedere che un elemento esterno sia rappresentato dal suo
contenitore, quando un elemento interno è di un certo tipo: nelle viste in cui una change è interna un requisito
esterno è rappresentato dalla sua capability. Un nodo che rappresenta altri elementi porta alla vista del documento in
cui sono scritte le relazioni che rappresenta, se sono tutte in uno: nella vista di una change, il nodo di una
capability porta alla vista della delta. Un nodo che rappresenta più elementi è escluso da un filtro sugli elementi
(Requisito 11) solo se lo sono tutti.

**Collegamento**: la rappresentazione in una vista di una o più relazioni, oppure di un contenimento. Ogni relazione
è proiettata sui nodi che rappresentano la sua origine e la sua destinazione, oppure, se un estremo è una parte
senza nodo nella vista, sul nodo del suo contenitore, o sul contenitore che lo rappresenta come elemento esterno. Le relazioni dello stesso tipo proiettate sugli stessi due nodi
formano un solo collegamento, che ne indica il numero; se riguardano parti senza nodo, ne indica le
intestazioni. Le relazioni nate da uno stesso riferimento `Req-N.*` verso requisiti esterni sono proiettate sul nodo
di `Req-N`, e il collegamento indica il numero dei discendenti. Un contenimento è un collegamento quando l'elemento e
il suo contenitore hanno entrambi un nodo nella vista: la gerarchia dei requisiti, un ADR con le sue decisioni, una
capability con i suoi requisiti, una change con le sue decisioni di design.
Ogni collegamento ha una **chiave** stabile `origine>tipo>destinazione`, formata con gli identificatori dei due nodi
e usata dal layout. Nella chiave il tipo è scritto senza spazi: per i tipi noti è il loro identificatore inglese
(`related`, `depends-on`, `satisfies`, `implements`, `derives-from`, `refines`, `supersedes`, `superseded-by`), qualunque
sinonimo sia stato usato; per gli altri è il nome dell'attributo in minuscolo, con gli spazi sostituiti da `-`; le
citazioni sono `citation` e i contenimenti `containment`. Un attributo non riconosciuto il cui nome darebbe uno di
questi tipi, o un tipo delle delta di OpenSpec (es. `Citation`, oppure `Superseded-by` scritto con il trattino), prende
il prefisso `attribute-` (`attribute-citation`, `attribute-superseded-by`): resta una relazione tipizzata con
l'etichetta scritta e il colore di `related`, distinta dalle relazioni di quel tipo.

Tra due nodi, un collegamento tipizzato nasconde il collegamento di citazione, in qualunque direzione
(Requisito 9.2). Il confronto è tra i nodi, non tra gli elementi: se D1 di un ADR esterno ha una relazione `Correlato`
verso un requisito e D2 dello stesso ADR lo cita soltanto, entrambe sono proiettate sul nodo dell'ADR e la
citazione è nascosta, perché il collegamento tipizzato mostra già il legame tra i due nodi. Conta solo un collegamento
tipizzato che resta nella vista dopo i filtri (sotto): se un filtro sui tipi di relazione lo toglie, la citazione
torna visibile, quando le citazioni sono mostrate.

**Opzioni della vista** (Requisiti 3 e 11): la vista d'insieme sceglie quali tipi di elemento contiene, tra quelli
che non sono parti; una parte segue l'elemento che la contiene. Tutte le viste ricevono i filtri della consultazione.
I filtri sui collegamenti (citazioni, nascoste per impostazione predefinita; relazioni in ingresso; tipi di relazione;
nodi esterni) tolgono collegamenti dalla vista, e con essi i nodi esterni che restano senza collegamenti. I filtri
sugli elementi (tipo, stato, attributi filtrabili) non tolgono nodi: li marcano come esclusi, e il client li nasconde
o li attenua. Nessun filtro cambia l'identificatore della vista né il suo layout. I tipi, gli stati e gli attributi
filtrabili sono quelli della descrizione del formato; una parte vale, per tipo e per stato, come l'elemento che la
contiene. I filtri per stato e per attributo hanno anche il valore **non indicato**, per gli elementi senza un valore
riconosciuto; un filtro per attributo riguarda solo i tipi che hanno l'attributo.

## 6. Layout

**Layout**: la disposizione salvata di tutte le viste del progetto (Requisiti 5 e 5.1; formato in ADR-001). Per ogni
vista contiene:
- la **posizione** dei nodi, indicizzata per identificatore dell'elemento;
- la **forma** dei collegamenti (percorso, snodi, punti di ancoraggio), indicizzata per chiave del collegamento;
- la **direzione** del layout automatico, se l'utente ne ha scelta una diversa da quella predefinita;
- l'**inquadratura** con cui l'utente ha lasciato la vista: lo zoom e il punto del diagramma in alto a sinistra.

Il layout può contenere voci di elementi o collegamenti che non esistono più: vengono conservate finché l'utente non
le elimina (Requisito 5.1). I nodi senza posizione salvata ricevono una posizione automatica, senza spostare gli altri.

```mermaid
classDiagram
  direction LR

  class Vista {
    identificatore
  }
  class TipoVista {
    <<enumeration>>
    insieme
    cartella
    documento
    elemento
  }
  class Nodo {
    esterno
  }
  class Collegamento {
    chiave
    tipo
    numero
    parti
  }
  class Elemento {
    <<abstract>>
  }
  class Relazione
  class Contenimento
  class Layout
  class LayoutVista {
    direzione
    inquadratura
  }
  class PosizioneNodo {
    x
    y
  }
  class FormaCollegamento {
    percorso
    snodi
    ancoraggi
  }
  class StatoConsultazione {
    vistaCorrente
    opzioniVistaInsieme
    cronologia
    elementoSelezionato
    ricerca
    filtri
  }

  Vista ..> TipoVista
  Vista "1" *-- "*" Nodo
  Vista "1" *-- "*" Collegamento
  Nodo "*" --> "1" Elemento : rappresenta
  Collegamento "*" --> "2" Nodo : estremi
  Collegamento "*" --> "0..*" Relazione : rappresenta
  Collegamento "*" --> "0..1" Contenimento : rappresenta
  Layout "1" *-- "*" LayoutVista
  LayoutVista "1" *-- "*" PosizioneNodo
  LayoutVista "1" *-- "*" FormaCollegamento
  LayoutVista ..> Vista : identificatore
  PosizioneNodo ..> Nodo : identificatore elemento
  FormaCollegamento ..> Collegamento : chiave
  StatoConsultazione --> Vista : vistaCorrente
```

## 7. Avvisi

**Avviso**: un'anomalia rilevata durante la lettura o la risoluzione (Requisito 14). Ha un **tipo** (es. sezione non
riconosciuta, identificatore duplicato, riferimento non risolto, valore di attributo non riconosciuto, impostazioni
non valide, formato diverso da quello salvato), i
**parametri** che lo descrivono (es. l'identificatore duplicato e dove è definito la prima volta), una posizione
(documento e riga) e, se c'è, l'elemento coinvolto. Il testo dell'avviso si compone dal tipo e dai parametri nella
lingua dell'interfaccia (Requisito 18): quello degli avvisi propri di un formato viene dalla descrizione del formato. Gli avvisi sono ricalcolati a ogni lettura e non vengono salvati.

## 8. Stato della consultazione

Ciò che l'utente sta guardando non fa parte dei documenti né del layout, e non viene salvato:
- la **vista corrente** (una cartella, un documento, un elemento, un diagramma o la vista d'insieme con le sue
  opzioni) e la cronologia di
  navigazione tra le viste (Requisito 4);
- l'**elemento selezionato** (Requisito 10);
- la **ricerca** e i **filtri** attivi (Requisito 11).

Dopo una rilettura dei documenti, vista corrente ed elemento selezionato vengono mantenuti se esistono ancora
(Requisito 13).
