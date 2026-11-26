# Modello concettuale

Questo documento descrive i concetti del dominio di VisualSpec e le loro relazioni, indipendentemente dalle scelte
tecnologiche. Deriva dai [requisiti](./) e dal [formato dei documenti](../format-archcentric.md), e verrà aggiornato
man mano che gli ADR prendono decisioni.

## 1. Visione d'insieme

VisualSpec trasforma i documenti di un progetto in viste grafiche, in quattro passi:

1. **lettura**: i documenti vengono letti, ciascuno dall'adattatore del suo formato (sezione 2), e scomposti in
   elementi (requisiti, ADR, decisioni, piani, ...) e in riferimenti grezzi, cioè i punti del testo che citano un
   altro elemento;
2. **risoluzione**: i riferimenti vengono collegati agli elementi che indicano e diventano relazioni;
3. **proiezione**: elementi e relazioni diventano nodi e collegamenti di una vista (la vista di un documento o la
   vista d'insieme);
4. **disposizione**: a ogni nodo e collegamento viene applicato il layout salvato, oppure un layout automatico se non
   ce n'è uno.

Ogni anomalia incontrata in questi passi produce un avviso. Quando un documento cambia, i quattro passi vengono
ripetuti; il layout salvato resta valido perché è legato agli identificatori degli elementi.

I documenti sono di sola lettura (Requisito 12): elementi, riferimenti, relazioni e viste sono interamente ricavati
dai documenti. Lo stato che l'applicazione conserva e scrive è il layout e, quando l'utente sceglie i formati, le
impostazioni; scrive inoltre i diagrammi del modello, che però non interpreta.

```mermaid
flowchart LR
  Documenti[("Documenti del progetto<br>di ciascun formato, altri markdown")]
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
documenti di ciascun formato, gli altri documenti markdown e i file di diagramma, il layout, le impostazioni se
l'utente ha scelto i formati, e gli avvisi correnti.

**Documento**: un file del progetto letto dall'applicazione, identificato dal suo percorso relativo alla cartella.
È un **documento di un formato**, che un adattatore rivendica e da cui ricava elementi (sotto), oppure un **altro
documento markdown**, che non contiene elementi ma si consulta nella vista documento (Requisito 4.3).

Nel formato architecture-centric i documenti stanno nella cartella delle specifiche ([format-archcentric.md](../format-archcentric.md),
sezione 1) e sono di tre tipi:
- un **documento dei requisiti**: il file unico `requirements.md`, con tutti i requisiti, oppure un file della
  cartella `requirements/`, con un requisito e i suoi figli;
- un **documento ADR**: un file della cartella `decisions/`, con un solo ADR, oppure il file unico `decisions.md`,
  con tutti gli ADR;
- un **documento di piano**: un file della cartella `plans/`, con un solo piano.

**Formato**: un modo di scrivere la documentazione, con le sue regole su file, struttura, identificatori e riferimenti
(Requisito 20). Il formato descritto finora, quello di [format-archcentric.md](../format-archcentric.md), è il **formato architecture-centric**
(Requisito 21); un altro è **OpenSpec** (Requisito 22). Ogni formato è letto da un **adattatore**, che riconosce se il
progetto contiene documenti nel suo formato, **rivendica** i file che gli appartengono e ne ricava elementi,
riferimenti grezzi, regole di risoluzione e viste (ADR-012 D1).

**Categoria**: una parte della documentazione che un progetto scrive in un solo formato (Requisito 20.2). Le
categorie sono due: le **specifiche** (requisiti, gruppi di requisiti, cambiamenti e le decisioni di design che fanno
parte di un cambiamento) e le **decisioni architetturali** (registri di decisioni, come gli ADR, e le loro
decisioni). Ogni categoria ha al più un adattatore attivo; uno stesso adattatore
può servirle entrambe. L'adattatore di ogni categoria è riconosciuto all'apertura del progetto dai percorsi e dal
contenuto dei documenti; se il riconoscimento è ambiguo lo sceglie l'utente, e la scelta è salvata nelle
**impostazioni** del progetto, che prevalgono sul riconoscimento (Requisito 20.3). Il progetto è l'unione degli
elementi letti dagli adattatori attivi, e i documenti sono quelli che essi rivendicano, più gli altri documenti
markdown e i diagrammi. Le categorie servono a comporre gli adattatori e non compaiono nell'interfaccia, che mostra le
collezioni e i tipi di ciascun formato.

I documenti di OpenSpec (Requisito 22) stanno nella cartella `openspec/`, o nel progetto stesso se lo si apre da
quella cartella: un **documento di specifica**
(`specs/<capability>/spec.md`), con una capability e i suoi requisiti; i documenti di un **cambiamento** in corso o
archiviato (`proposal.md`, `design.md`, `tasks.md`); i **documenti delta** (`specs/<capability>/spec.md` dentro un
cambiamento), con i requisiti che il cambiamento aggiunge, modifica, rimuove o rinomina.

```mermaid
classDiagram
  direction LR

  class Progetto {
    cartella
  }
  class Categoria {
    <<enumeration>>
    specifiche
    decisioniArchitetturali
  }
  class Formato {
    nome
  }
  class Adattatore
  class Documento {
    percorso
  }
  class Elemento {
    identificatore
    ruolo
    tipoDelFormato
    intestazione
  }
  class Impostazioni {
    adattatore scelto per categoria
  }

  Progetto "1" *-- "2" Categoria
  Progetto "1" *-- "0..1" Impostazioni
  Impostazioni ..> Categoria : sceglie l'adattatore
  Categoria "*" --> "0..1" Adattatore : attivo
  Adattatore "1" --> "1" Formato : legge
  Adattatore "1" --> "*" Documento : rivendica
  Documento "1" *-- "*" Elemento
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
- un **ruolo** e un **tipo del formato** (sotto);
- un'**intestazione**: ciò che il nodo mostra in testa per riconoscere e citare l'elemento (Requisito 3.1). Ogni
  formato la sceglie: nel formato architecture-centric è l'identificatore (`Req-1.2`, `ADR-001`, `D2`), in OpenSpec
  un nome breve. L'identificatore resta la chiave dell'elemento anche quando non si mostra;
- un **titolo** e un **testo** in markdown;
- al più un **contenitore**: l'elemento che lo contiene (sezione 4, contenimento);
- un insieme di **attributi**;
- un'**origine**: documento e intervallo di righe da cui è stato letto, usata dagli avvisi e dalla navigazione.

Due elementi sono lo stesso elemento se e solo se hanno lo stesso identificatore.

**Ruolo**: ciò che un elemento è, indipendentemente dal formato (Requisito 20.1, ADR-012 D2). I ruoli sono un insieme
chiuso: **gruppo** (raggruppa requisiti senza esserlo), **requisito**, **registro di decisioni** (raccoglie decisioni
architetturali, come un ADR), **decisione**, **cambiamento** (una modifica pianificata o realizzata). Notazione, colori, filtri e regole delle viste dipendono dal ruolo. Il **tipo del
formato** è il nome che il formato dà all'elemento (piano, capability, change, ...), nelle due lingue
dell'interfaccia; si mostra, ma non cambia il comportamento.

| Formato | Gruppo | Requisito | Registro di decisioni | Decisione | Cambiamento |
|---|---|---|---|---|---|
| architecture-centric | — | requisito | ADR | decisione di un ADR | piano |
| OpenSpec | capability | requisito | — | decisione di design di una change | change |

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

**Capability** (OpenSpec, ruolo gruppo): l'elemento di un documento di specifica. Contiene i requisiti scritti nel
documento e, nella sua capability, quelli aggiunti da cambiamenti in corso; il suo testo è lo scopo (`## Purpose`).

**Decisione di design** (OpenSpec, ruolo decisione): una decisione della sezione `## Decisions` del `design.md` di un
cambiamento, che la contiene (`change:<nome>/Dn`). È scritta nelle forme delle decisioni di un ADR (format-archcentric.md,
sezione 4.4), oppure come titolo senza numero, numerato nell'ordine del documento.

**Requisito di OpenSpec** (ruolo requisito): un `### Requirement:` di una capability, riconosciuto dal nome. Ha uno
**stato** ricavato dalla posizione: implementato se è nella specifica, proposto se è aggiunto da un cambiamento in
corso (Requisito 22.3). Gli **scenari** fanno parte del suo testo e non sono elementi. Un requisito modificato da un
cambiamento in corso ha anche un **testo proposto**, quello scritto nella delta, che si legge accanto al testo
corrente (Requisito 22.2).

**Change** (OpenSpec, ruolo cambiamento): un cambiamento in corso o archiviato, con il titolo e il testo della sua
proposta, uno **stato** ricavato (proposto, in corso, implementato) e un **avanzamento**: i compiti completati su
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
    ruolo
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

Come gli elementi, le relazioni hanno un **ruolo**, da un insieme chiuso: i tipi noti di format-archcentric.md (sezione 6.3),
`citation` e `modifies`, il legame tra un cambiamento e un elemento che cambia; i tipi non noti hanno il ruolo
`related`. Il colore del collegamento dipende dal ruolo, l'etichetta dal tipo. In OpenSpec ogni requisito di un
documento delta produce una relazione di ruolo `modifies` dal cambiamento al requisito, con il tipo dell'operazione:
`adds`, `modifies`, `removes`, `renames` (Requisito 22.2); una delta che riguarda un requisito inesistente è un
riferimento non risolto. Le delta di un cambiamento archiviato sono già applicate alle specifiche e non danno
relazioni (ADR-014 D4).

I riferimenti tra documenti di formati diversi sono solo link markdown, risolti con un **indice dei percorsi** a cui
contribuiscono tutti gli adattatori: ogni adattatore dice quale elemento corrisponde a un suo file e a un'ancora
(Requisito 20.4, ADR-012 D5). Le altre forme di riferimento valgono solo tra documenti dello stesso formato.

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

**Vista**: una rappresentazione grafica di una parte degli elementi. Ha un identificatore:
- `requirements` per la **vista dei requisiti** (Requisito 4.2): un nodo per ogni requisito del progetto;
- `Req-N` per la **vista di un file di requisito** (Requisito 4.2): un nodo per il requisito principale del file e
  uno per ogni suo figlio scritto nello stesso file;
- `ADR-NNN` per la **vista di un ADR** (Requisito 4.1): un nodo per l'ADR e uno per ogni sua decisione;
- `decisions` per la **vista delle decisioni** (Requisito 4.1): un nodo per ogni ADR del progetto e uno per ogni sua
  decisione;
- `PLAN-N` per la **vista di un piano** (Requisito 4.4): un nodo per il piano;
- `plans` per la **vista dei piani** (Requisito 4.4): un nodo per ogni piano del progetto;
- `all` per la **vista d'insieme** (Requisito 3): un nodo per ogni requisito, ADR e piano, secondo le opzioni
  scelte. Le decisioni non hanno nodi. Le opzioni non cambiano l'identificatore: la vista ha un solo layout.

Queste sono le viste del formato architecture-centric. Ogni adattatore dichiara le sue; quelle di OpenSpec
(Requisito 22.4) sono:
- `capabilities` per la **vista delle capability**: ogni capability con i suoi requisiti;
- `cap:<percorso>` per la **vista di una capability**: la capability, i suoi requisiti e, come nodi esterni, i
  cambiamenti che li toccano;
- `changes` per la **vista dei cambiamenti**: ogni cambiamento con le sue decisioni;
- `change:<nome>` per la **vista di un cambiamento**: il cambiamento, le sue decisioni e, come nodi esterni, le
  capability che tocca;
- `change:<nome>/specs/<percorso>` per la **vista di una delta** di un cambiamento in corso: il cambiamento, la
  capability e i requisiti che la delta tocca.

La vista d'insieme `all` comprende gli elementi di tutti gli adattatori attivi, scelti per ruolo. Le viste sono
quindi di tre tipi: la vista d'insieme; le **viste di raccolta**, che riuniscono gli elementi di un ruolo di tutti i
documenti (`requirements`, `decisions`, `plans`, `capabilities`, `changes`) e stanno in cima all'elenco dei file; le
**viste di un documento**.

Le viste grafiche dei documenti contengono anche i nodi esterni. La vista documento (Requisito 4.3) non è una
vista di questo tipo: mostra il testo del file e non ha nodi né layout.

**Nodo**: la rappresentazione di un elemento in una vista. Un **nodo esterno** rappresenta, nella vista di un
documento, un elemento di un altro documento in relazione (in uscita o in ingresso) con un elemento della vista, e
porta alla vista del suo documento. Una decisione esterna non ha un nodo proprio: la rappresenta il nodo del suo
contenitore (l'ADR, o il cambiamento per una decisione di design), che è sempre un unico nodo anche quando la
relazione riguarda una sua decisione. Allo stesso modo un adattatore può far rappresentare un elemento esterno dal
nodo di un altro, purché esterno alla vista: nelle viste dei cambiamenti di OpenSpec un requisito esterno è
rappresentato dalla sua capability, il cui nodo, nella vista di un cambiamento, porta alla vista della delta. Un nodo
che rappresenta più elementi è escluso da un filtro sugli elementi (Requisito 11) solo se lo sono tutti.

**Collegamento**: la rappresentazione in una vista di una o più relazioni, oppure di un contenimento. Ogni relazione
è proiettata sui nodi che rappresentano la sua origine e la sua destinazione, oppure, se un estremo è una decisione
senza nodo nella vista, sul nodo del suo contenitore, o sul nodo che l'adattatore sceglie per un elemento esterno. Le relazioni dello stesso tipo proiettate sugli stessi due nodi
formano un solo collegamento, che ne indica il numero; se riguardano decisioni senza nodo, ne indica gli
identificatori. Le relazioni nate da uno stesso riferimento `Req-N.*` verso requisiti esterni sono proiettate sul nodo
di `Req-N`, e il collegamento indica il numero dei discendenti. Un contenimento è un collegamento quando l'elemento e
il suo contenitore hanno entrambi un nodo nella vista: la gerarchia dei requisiti, un ADR con le sue decisioni, una
capability con i suoi requisiti, un cambiamento con le sue decisioni di design.
Ogni collegamento ha una **chiave** stabile `origine>tipo>destinazione`, formata con gli identificatori dei due nodi
e usata dal layout. Nella chiave il tipo è scritto senza spazi: per i tipi noti è il loro identificatore inglese
(`related`, `depends-on`, `satisfies`, `implements`, `derives-from`, `refines`, `supersedes`, `superseded-by`), qualunque
sinonimo sia stato usato; per gli altri è il nome dell'attributo in minuscolo, con gli spazi sostituiti da `-`; le
citazioni sono `citation` e i contenimenti `containment`. Un attributo non riconosciuto il cui nome darebbe uno di
questi tipi, o un tipo delle delta di OpenSpec (es. `Citation`, oppure `Superseded-by` scritto con il trattino), prende
il prefisso `attribute-` (`attribute-citation`, `attribute-superseded-by`): resta una relazione tipizzata con
l'etichetta scritta e il ruolo `related`, distinta dalle relazioni di quel tipo.

Tra due nodi, un collegamento tipizzato nasconde il collegamento di citazione, in qualunque direzione
(Requisito 9.2). Il confronto è tra i nodi, non tra gli elementi: se D1 di un ADR esterno ha una relazione `Correlato`
verso un requisito e D2 dello stesso ADR lo cita soltanto, entrambe sono proiettate sul nodo dell'ADR e la
citazione è nascosta, perché il collegamento tipizzato mostra già il legame tra i due nodi. Conta solo un collegamento
tipizzato che resta nella vista dopo i filtri (sotto): se un filtro sui tipi di relazione lo toglie, la citazione
torna visibile, quando le citazioni sono mostrate.

**Opzioni della vista** (Requisiti 3 e 11): la vista d'insieme sceglie quali ruoli contiene (i requisiti con i loro
gruppi, i registri di decisioni, i cambiamenti), proposti con le viste di raccolta dei formati attivi; una decisione
segue l'elemento che la contiene. Tutte le viste ricevono i filtri della consultazione. I filtri sui collegamenti (citazioni, nascoste per impostazione
predefinita; relazioni in ingresso; tipi di relazione; nodi esterni) tolgono collegamenti dalla vista, e con essi i
nodi esterni che restano senza collegamenti. I filtri sugli elementi (tipo, priorità, stato) non tolgono nodi: li
marcano come esclusi, e il client li nasconde o li attenua. Nessun filtro cambia l'identificatore della vista né il
suo layout. Il filtro per tipo è un filtro per ruolo, uguale in tutti i formati. In questo filtro i registri di decisioni e
le loro decisioni sono un tipo solo, *decisione*, e i gruppi valgono come requisiti; nel filtro per stato una
decisione vale come l'elemento che la contiene. I filtri per priorità e per stato hanno anche il valore **non indicato**, per gli
elementi senza un valore riconosciuto; la priorità riguarda solo i requisiti.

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
    raccolta
    documento
  }
  class Nodo {
    esterno
  }
  class Collegamento {
    chiave
    tipo
    ruolo
    numero
    decisioni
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
lingua dell'interfaccia (Requisito 18). Gli avvisi sono ricalcolati a ogni lettura e non vengono salvati.

## 8. Stato della consultazione

Ciò che l'utente sta guardando non fa parte dei documenti né del layout, e non viene salvato:
- la **vista corrente** (un documento, un diagramma o la vista d'insieme con le sue opzioni) e la cronologia di
  navigazione tra le viste (Requisito 4);
- l'**elemento selezionato** (Requisito 10);
- la **ricerca** e i **filtri** attivi (Requisito 11).

Dopo una rilettura dei documenti, vista corrente ed elemento selezionato vengono mantenuti se esistono ancora
(Requisito 13).
