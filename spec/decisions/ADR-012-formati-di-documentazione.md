# ADR 012 - I formati di documentazione sono letti da adattatori interni, uno per progetto

- **Stato:** ✅ accettato
- **Data:** 2026-11-27
- **Soddisfa:** [Req-20](../requirements/REQ-20-formati-di-documentazione.md)
- **Correlato:** [Req-3](../requirements/REQ-03-vista-d-insieme.md), [Req-4](../requirements/REQ-04-viste-dei-documenti.md), [Req-9](../requirements/REQ-09-riferimenti-incrociati.md), [Req-11](../requirements/REQ-11-ricerca-e-filtri.md), [Req-12](../requirements/REQ-12-documenti-non-modificati.md), [Req-14](../requirements/REQ-14-documenti-non-conformi.md), [Req-18](../requirements/REQ-18-lingua-dell-interfaccia.md)
- **Presuppone:** [ADR-2](./ADR-002-server-locale-e-browser.md), [ADR-6](./ADR-006-lettura-dei-documenti.md), [ADR-9](./ADR-009-distribuzione.md), [ADR-10](./ADR-010-struttura-del-repository.md)

## Contesto

Il Requisito 20 chiede di leggere progetti scritti in formati di documentazione diversi: il formato
architecture-centric di [format-archcentric.md](../format-archcentric.md) (Requisito 21) e OpenSpec (Requisito 22),
in futuro probabilmente altri (Spec Kit, Kiro, MADR, adr-tools, ...). Ogni formato è una metodologia, con i suoi
elementi e i suoi nomi: requisiti, ADR e piani in uno; capability, requisiti e change in un altro. Cambiano la sintassi,
gli identificatori (numeri, nomi, nessuno) e il modo di legare gli elementi (riferimenti, relazioni tipizzate, sola
struttura delle cartelle).

Quello che i formati hanno in comune è la **struttura**: cartelle che raccolgono documenti, documenti che definiscono
elementi, elementi che ne contengono altri, relazioni tra elementi. Un requisito contiene i suoi figli, un ADR le sue
decisioni, una capability i suoi requisiti, una change le sue decisioni di design; una cartella di ADR raccoglie degli
ADR, la cartella di una change i documenti della change.

Chi sceglie una metodologia la usa per intero: chi usa OpenSpec tiene le decisioni nel design di ogni change, o non le
registra, e non affianca un registro di ADR in un altro formato.

Da decidere: dove sta il codice che legge un formato, quanti formati legge un progetto, cosa la presentazione sa di un
formato, e come si costruiscono le viste senza conoscere i formati. Le decisioni proprie di ciascun formato sono in
ADR-013 (architecture-centric) e ADR-014 (OpenSpec); la struttura del nucleo in ADR-015.

## Opzioni considerate

Le opzioni rispondono a cinque domande distinte; per ciascuna è indicata la decisione che la sceglie.

### Come si legge un formato diverso da quello architecture-centric

**Convertire gli altri formati in quello architecture-centric** (scartata). Un comando trasforma i documenti in
requisiti numerati e ADR, e l'applicazione legge quelli senza cambiare il codice. Se scrive nei documenti contraddice il
Requisito 12; se scrive altrove produce una seconda copia da tenere allineata, e i numeri assegnati cambierebbero a
ogni conversione.

**Plugin esterni** (scartata, per ora). L'applicazione offre un'API pubblica, e un formato è un pacchetto npm caricato
all'avvio. Si potrebbe aggiungere un formato senza toccare l'applicazione, ma:
- il pacchetto distribuito è un file unico senza dipendenze a runtime (ADR-009): caricare pacchetti esterni introduce
  versioni da rendere compatibili;
- un plugin è codice di terzi che gira nel server locale, che ha accesso al file system (ADR-002);
- un'API pubblicata va mantenuta, e con uno o due formati non sappiamo ancora quale sia quella giusta;
- le prove di un formato esterno non stanno nel nostro repository, e una modifica del modello può romperlo senza che
  ce ne accorgiamo.

**Adattatori interni** (scelta, D1). Ogni formato ha il proprio lettore, come con i plugin, ma i lettori stanno nel
codice dell'applicazione, con le loro prove, e sono inclusi nel file distribuito. Se l'interfaccia è progettata come se
fosse pubblica, aprirla a pacchetti esterni resta un passo piccolo.

### Quanti formati in un progetto

**Formati liberamente mescolati** (scartata). Copre anche due formati di requisiti nello stesso progetto, che si vedono
solo durante una migrazione, al prezzo di riconoscimenti ambigui e conflitti tra elementi di formati diversi.

**Un formato per categoria** (scartata). Un formato per le specifiche (requisiti, cambiamenti) e uno per le decisioni
architetturali, con i link tra i due. Copre un formato per le specifiche senza registro delle decisioni, affiancato da
un formato di ADR, ma il caso è raro, e la composizione pesa su tutto: categorie nell'interfaccia degli adattatori,
riconoscimento e impostazioni per categoria, combinazioni da proporre, un indice dei percorsi per i link tra formati,
un elenco dei file con più radici. Le categorie, inoltre, sono la divisione del formato architecture-centric, imposta a
ogni altro formato.

**Un formato per progetto** (scelta, D4). Un progetto è letto da un solo adattatore, che rappresenta l'intera
metodologia. Se un giorno servirà davvero una combinazione, sarà un formato a sé: un adattatore che al suo interno
riusa le letture di altri due, senza che la pipeline e la presentazione cambino.

### Cosa la presentazione sa di un formato

**Unioni chiuse dei tipi di ogni formato nel protocollo** (scartata). Funziona con due formati, ma ogni formato nuovo
tocca il protocollo e il client: notazione, colori, filtri, icone, dizionario.

**Ruoli semantici chiusi** (scartata). Un insieme chiuso di ruoli (requisito, gruppo, registro, decisione,
cambiamento) su cui il client basa notazione, filtri e regole delle viste, con il tipo del formato come etichetta. Un
formato nuovo non tocca il client finché rientra nei ruoli, ma i ruoli sono i concetti del formato architecture-centric:
ogni altro formato deve ricondurvi i suoi, e regole come "una decisione è rappresentata dal suo registro" restano
legate a un ruolo invece che alla struttura che le giustifica. Lo stesso vale per lo stato, per la priorità e per i
filtri, che resterebbero quelli del formato architecture-centric.

**Elementi del tutto opachi** (scartata). L'adattatore dà forme, colori e testi di ogni elemento, e il client li
disegna senza sapere cosa sono. La presentazione non conosce niente, ma le viste non avrebbero più regole comuni
(cosa contengono, chi rappresenta chi, in che direzione si dispongono), i colori dei due temi (Requisito 19) non
avrebbero un vocabolario, e il compilatore non controllerebbe più che ogni testo esista in ogni lingua.

**Una struttura chiusa, e un formato che si descrive** (scelta, D2 e D3). La presentazione conosce solo la struttura,
che è la stessa in tutti i formati (contenitori, legami, relazioni), e un vocabolario chiuso per l'aspetto; tutto ciò
che è proprio di un formato, con i suoi nomi nella lingua dell'interfaccia, glielo descrive l'adattatore.

### Quali viste ha un progetto

**Viste dichiarate da ogni formato** (scartata). Ogni adattatore elenca le sue viste e le sue raccolte ("Requisiti",
"Decisioni", "Piani"; "Specs", "Changes") e dice cosa contengono. Le viste di formati diversi seguono regole diverse, e
ogni formato nuovo riscrive le stesse regole: cosa è interno, cosa è esterno, chi rappresenta chi.

**Le viste dei contenitori** (scelta, D5). Ogni contenitore (una cartella, un documento, un elemento) ha la sua vista,
con le stesse regole in ogni formato. Le raccolte sono le cartelle: l'elenco dei file e la navigazione tra le viste
coincidono.

### Come si sceglie il formato di un progetto

Il caso difficile sono i formati che si somigliano: un ADR MADR (front matter YAML, `## Decision Outcome`) o uno nello
stile di Nygard e di adr-tools (sezione `## Status`) sta in un file `NNNN-*.md` come un ADR architecture-centric, e ha
sezioni che il formato architecture-centric, tollerante, accetta.

**Allargare il formato architecture-centric fino a leggere anche gli altri stili di ADR** (scartata). Toglie
l'ambiguità, ma rende il formato più largo e meno riconoscibile: avere formati distinti, ciascuno con le sue regole,
aiuta anche a scrivere i documenti in uno stile coerente.

**Riconoscimento dai soli percorsi; se è ambiguo, vale il primo adattatore con un avviso** (scartata). Con formati che
condividono i nomi dei file, ogni progetto di uno dei due riceverebbe un avviso pur non avendo niente di sbagliato, e
la scelta dipenderebbe dall'ordine degli adattatori.

**Chiedere sempre all'apertura, e salvare la scelta** (scartata). Aggiunge un passaggio anche dove la risposta è
ovvia, e scrive un file in ogni progetto aperto, anche solo per consultarlo, contro lo spirito del Requisito 12; non
funziona con le cartelle in sola lettura.

**Riconoscimento dai percorsi e dal contenuto; si chiede all'utente solo se resta ambiguo** (scelta, D4). Formati
rigorosi hanno segni distintivi nel contenuto, oltre che nei nomi dei file; la domanda e il file delle impostazioni
servono solo nei casi davvero ambigui, o quando l'utente vuole fissare la scelta.

## Decisioni

### D1. Adattatori interni, con un'interfaccia progettata come pubblica

- Il nucleo definisce l'interfaccia di un adattatore (ADR-015 D4): riconoscimento, file che rivendica, lettura di un
  documento, regole di risoluzione, descrizione del formato (D3). Un adattatore riceve i token di markdown-it e
  restituisce il modello; non usa parti interne del nucleo.
- Un kit di lettura comune offre agli adattatori i pezzi che si ripetono: titoli e livelli, blocchi di attributi
  (format-archcentric.md, sezione 2.2), elenchi di caselle, link, sezioni per nome, forme delle decisioni,
  normalizzazione dei nomi, avvisi. Con il kit un adattatore nuovo è piccolo.
- Gli adattatori stanno in `core`, ognuno con le sue prove e un progetto di esempio, e sono inclusi nel file
  distribuito (ADR-009).
- Restano valide le regole di ADR-006: lettura solo nel server, struttura ricavata dai token di markdown-it e mai dal
  testo grezzo, lettura tollerante che non fallisce (Requisito 14).
- L'interfaccia non si pubblica finché non c'è una richiesta reale di formati esterni; prima di farlo deve aver
  servito almeno tre formati.

### D2. La struttura è comune a tutti i formati

La presentazione e i passi generici della pipeline conoscono la struttura del progetto, non i concetti di un formato.

**Contenitori.** Un progetto è una gerarchia di contenitori:
- le **cartelle** della cartella del formato, che contengono cartelle e documenti;
- i **documenti**, che definiscono elementi;
- gli **elementi**, che possono contenere altri elementi (il campo `parent` del modello).

Cartelle e documenti li conosce la pipeline dai percorsi; il contenimento tra elementi lo stabilisce l'adattatore.
Una cartella può essere essa stessa un elemento: la cartella di una change di OpenSpec è la change. In quel caso
l'elemento dice qual è la sua cartella, e cartella ed elemento sono un solo contenitore.

**Legame tra un elemento e il suo contenitore.** Il legame è uno di due, e dipende dal tipo del contenitore (D3):
- **autonomo**: l'elemento ha identità e nodo propri in ogni vista, come un requisito figlio di un altro o un requisito
  di una capability;
- **parte**: l'elemento esiste solo dentro il suo contenitore, come una decisione di un ADR o una decisione di design
  di una change. La sua intestazione si legge con quella del contenitore (`ADR-004/D2`, `add-2fa/D1`); fuori dalle
  viste in cui il contenitore è interno è rappresentata dal contenitore (D5), che ne mostra il numero.

Un elemento con figli autonomi è un **gruppo**; un elemento con parti è un **contenitore di parti**; un elemento senza
figli è una **foglia**. Non sono ruoli scritti sull'elemento: dipendono da cosa il suo tipo può contenere (D3), quindi
un gruppo vuoto resta un gruppo.

**Relazioni.** Una relazione è una di tre:
- **contenimento**: ricavato dalla gerarchia, mai scritto;
- **citazione**: un riferimento scritto nel testo, che non dichiara un legame;
- **relazione tipizzata**: un legame dichiarato (un attributo, una delta), con un tipo del formato (`depends-on`,
  `implements`, `modifies`, ...).

Altre conseguenze di un legame, come un ADR superato da un altro, sono regole del formato: l'adattatore le applica al
modello (lo stato effettivo, D3), e la presentazione non le conosce.

### D3. Il formato si descrive alla presentazione

Ogni adattatore dà una **descrizione del formato**, che il server manda al client con il progetto, nella lingua
dell'interfaccia (sotto):
- il nome del formato, che è un nome proprio, uguale in ogni lingua;
- i **tipi degli elementi**, ciascuno con:
  - l'etichetta, al singolare e al plurale (il plurale nomina le parti di un contenitore, "3 decisioni", e le voci dei
    filtri);
  - quali tipi può contenere, e con quale legame (D2): `requirement` contiene `requirement` autonomi, `adr` contiene
    `decision` come parti, `capability` contiene `requirement` autonomi, `change` contiene `design-decision` come
    parti;
  - quali elementi esterni, quando un elemento del tipo è interno a una vista, si mostrano sul loro contenitore (D5);
  - il suo aspetto (sotto);
- i **tipi delle relazioni tipizzate**, con l'etichetta e l'aspetto, e l'aspetto di un tipo che il formato non
  riconosce, che ha come etichetta il nome scritto;
- i **valori di stato**, ciascuno con l'etichetta e un tono (sotto);
- gli **attributi** che il formato riconosce (la priorità di un requisito architecture-centric): i tipi che li hanno,
  se il nodo li mostra e se si può filtrare per loro, con le etichette dell'attributo e dei valori e, per ogni valore,
  un accento e la forma breve che il nodo mostra ("priorità alta");
- i **testi degli avvisi** propri del formato, con i segnaposto dei parametri; il testo può dipendere dal valore di un
  parametro (una rinomina senza `FROM` o senza `TO`).

Gli elementi portano solo valori che la descrizione spiega: tipo, intestazione (Requisito 3.1), stato del formato,
attributi, avanzamento `n/m` dove il formato lo prevede. L'intestazione è l'identificatore, il titolo, un nome breve
o una loro combinazione, secondo il formato; l'identificatore resta la chiave dell'elemento nel modello e nel layout
anche quando non si mostra. Le regole del formato si applicano nel nucleo, non nel client: un ADR superato ha lo stato
superato già nella risposta.

**Lingua.** Nei dati viaggia una lingua sola. Ci sono due specie di testo:
- i **termini del formato** (tipi di elemento e di relazione, stati, nomi e valori degli attributi che il formato
  riconosce, avvisi) viaggiano negli elementi, nelle relazioni e negli avvisi come identificatori inglesi
  (`requirement`, `depends-on`, `proposed`, `adds`), e si mostrano tradotti. Vale anche quando l'autore li ha scritti
  in una lingua: `Stato: 🟡 proposto` è lo stato `proposed`, che un'interfaccia in inglese mostra come "proposed";
- il **testo dell'autore** (titoli, intestazioni, testo dei documenti, attributi e valori che il formato non
  riconosce, come un tipo di relazione `Ispirato da`) si mostra come è scritto, in qualunque lingua.

Le traduzioni dei termini di un formato stanno con il suo adattatore, in un dizionario per lingua, come quelle
dell'interfaccia stanno nel client (Requisito 18): il client chiede la descrizione nella sua lingua, e di nuovo quando
la lingua cambia, e traduce da sé solo i propri testi e gli avvisi generici. Il compilatore controlla che il dizionario
di ogni formato abbia ogni termine in ogni lingua dell'interfaccia; una lingua nuova aggiunge un dizionario al client e
uno a ogni adattatore.

**Aspetto.** Il client ha un vocabolario chiuso per l'aspetto, con i valori dei due temi (Requisito 19):
- la **forma del nodo** viene dalla struttura: una parte è un nodo più stretto, con l'intestazione in un'etichetta;
  gli altri elementi sono riquadri, tutti della stessa larghezza; un contenitore di parti mostra il numero delle sue
  parti, anche zero;
- il **colore** di un tipo di elemento o di relazione, e di un valore di attributo, è un accento che la descrizione
  sceglie da una tavolozza chiusa; il **tratto** di un tipo di relazione (pieno, tratteggiato, a trattini brevi,
  tratto e punto) viene da un insieme chiuso; contenimento e citazione hanno il loro stile;
- il **tono** di uno stato (`proposed`, `accepted`, `in-progress`, `done`, `rejected`, `deprecated`, `superseded`)
  decide il colore dello stato e se il nodo appare spento; il nome dello stato è del formato.

**Filtri e avvisi.** I filtri (Requisito 11) sono quelli che la descrizione offre: tipo dell'elemento (i tipi che non
sono parti: una parte segue il suo contenitore), stato, attributi filtrabili, tipo di relazione. Anche l'elenco dei
file prende l'accento del tipo dell'elemento principale di ogni voce (Requisito 4). Gli avvisi generici (lettura, duplicati, riferimenti non risolti,
impostazioni, layout) restano voci del protocollo con i testi nei dizionari del client (Requisito 18); gli avvisi
propri di un formato hanno `kind` e `params` come gli altri, e il testo viene dalla descrizione. Un formato nuovo non
tocca il client.

### D4. Un formato per progetto, riconosciuto dai percorsi e dal contenuto

**Riconoscimento.**
- Ogni adattatore dice quanto è certo che il progetto sia nel suo formato: **certo** (`certain`), **possibile** (`possible`) oppure niente.
  Guarda i percorsi e, quando i percorsi non bastano, il contenuto di qualche file (ad esempio il primo file di una
  cartella di ADR).
- *Certo* vuol dire che i documenti hanno un segno che nessun altro formato noto usa: un nome di file o una cartella
  propri (`ADR-NNN-*.md`, `openspec/`), oppure un contenuto proprio (il blocco di attributi di un ADR
  architecture-centric, il front matter di un ADR MADR). *Possibile* vuol dire che i nomi corrispondono ma il contenuto
  non ha segni distintivi.
- Le candidate sono gli adattatori certi, oppure, se non ce ne sono, quelli possibili. Con una sola candidata, quella è
  il **formato del progetto**, senza domande e senza scrivere niente. Senza candidate vale il primo adattatore
  dell'elenco (ADR-015 D2), il formato architecture-centric: un progetto senza documenti riconosciuti si apre con i
  suoi avvisi di assenza. Con più candidate il riconoscimento è ambiguo (Requisito 20.3).
- Ogni formato ha regole abbastanza rigorose da avere segni distintivi: un formato non si allarga per leggere i
  documenti di un altro.
- Ogni adattatore ha la sua cartella: la cartella delle specifiche per il formato architecture-centric
  (format-archcentric.md, sezione 1), `openspec/` per OpenSpec; ciascuna può essere il progetto stesso, quando si apre
  direttamente la cartella del formato (ADR-014 D1). Il server elenca e osserva le cartelle di tutti gli adattatori,
  perché il riconoscimento le guarda tutte; l'elenco dei file mostra solo quella del formato del progetto. I documenti
  fuori da quella cartella non si vedono.
- Il riconoscimento si ripete quando cambia l'elenco dei file (ADR-008). Una candidata nuova non sostituisce il formato
  in uso: produce un avviso con il comando per scegliere.

**Scelta dell'utente.**
- Con un riconoscimento ambiguo il server apre il progetto senza leggerlo, nello stato "formato da scegliere":
  `/api/project` restituisce le candidate, e il client le propone all'utente prima di mostrare il progetto. La scelta
  si salva nel file delle impostazioni.
- Il formato del progetto si vede nell'interfaccia, con un comando per cambiarlo che propone gli adattatori riconosciuti
  e salva la scelta allo stesso modo.

**File delle impostazioni.**
- Si chiama `visualspec.settings` e sta accanto al file di layout, nella cartella del progetto (ADR-001 D1). È JSON:
  `{ "format": "openspec", "folder": "docs/specifiche" }`, con entrambe le chiavi facoltative.
- `format` è il formato scelto dall'utente. `folder` è la cartella dei documenti, relativa alla cartella del progetto
  (`.` per la cartella stessa): i documenti si leggono da quella, mentre il progetto, con il suo nome, il layout e le
  impostazioni, resta la cartella aperta. Se la cartella non esiste, o non è dentro il progetto, un avviso lo segnala
  e si legge la cartella del progetto. La cartella vale all'apertura: cambiata a progetto aperto, vale alla prossima.
- Se le impostazioni non indicano la cartella, nella cartella del progetto non ci sono le cartelle che gli adattatori
  prevedono (`spec/`, `openspec/`) e nessun adattatore riconosce i suoi file, il server apre il progetto nello stato
  "cartella da scegliere": `/api/project` lo dice, e il client, prima di mostrare il progetto, propone le cartelle del
  progetto (`/api/project/folders`, solo nomi, senza cartelle nascoste né dipendenze) e la cartella stessa. La scelta
  (`PUT /api/documents`) si salva in `folder` e il server riapre il progetto; il formato si riconosce poi nella
  cartella scelta, e si chiede solo se il riconoscimento è ambiguo.
- L'applicazione lo scrive, per intero e in modo deterministico, solo quando l'utente sceglie il formato o la
  cartella dei documenti (Requisito 12); ogni scrittura tiene l'altra chiave. L'utente può scriverlo a mano.
- Se c'è, prevale sul riconoscimento. Un formato sconosciuto, o un file che non si legge, produce un avviso e vale il
  riconoscimento. Se il riconoscimento trova candidate diverse dal formato salvato, un avviso lo segnala con il comando
  per scegliere di nuovo.
- L'aggiornamento automatico (ADR-008) lo osserva come il file di layout, riconoscendo le proprie scritture dal
  contenuto: una modifica esterna rilegge il progetto con il formato nuovo.

Il formato del progetto, le candidate e se la scelta viene dal file delle impostazioni sono nella risposta di
`/api/project`.

### D5. Ogni contenitore ha la sua vista

Le viste sono le stesse in ogni formato, e le costruisce la pipeline dalla struttura (D2) e dalla descrizione (D3):

| Contenitore | Identificatore | Elementi interni |
|---|---|---|
| la cartella del formato | `all` | tutti gli elementi: è la vista d'insieme (Requisito 3) |
| un'altra cartella con elementi | `dir:<percorso>` | gli elementi dei documenti della cartella e delle sue sottocartelle |
| un documento con più elementi principali | `doc:<percorso>` | gli elementi che il documento definisce |
| un documento con relazioni scritte per elementi di altri documenti | `doc:<percorso>` | gli elementi che il documento definisce e quelli verso cui vanno le relazioni; da cui partono sono esterni |
| un documento con le sole parti di un elemento di un altro documento | `doc:<percorso>` | le parti e il loro contenitore, di cui si mostrano le parti ma non le relazioni |
| un elemento che non è una parte | il suo identificatore | l'elemento e i suoi discendenti |

- Il percorso è relativo alla cartella del formato, codificato come in un indirizzo (`dir:decisions/note%20di%20progetto`):
  il file di layout separa i campi con gli spazi (ADR-001 D2).
- Gli elementi principali di un documento sono quelli che non sono parti né contenuti da un altro elemento del
  documento: un requisito con i suoi figli, un ADR con le sue decisioni. Un documento con un solo elemento principale,
  e nessuna relazione per elementi di altri documenti, apre la vista dell'elemento. Una cartella che è un elemento apre
  la vista dell'elemento. Una cartella senza elementi non ha vista. Una parte non ha una vista propria: esiste solo nel
  suo contenitore.
- Un documento senza una vista propria che non definisce elementi, oppure solo l'elemento della cartella in cui sta (la
  proposta di una change), si apre nella vista documento: il grafo dell'elemento si apre dalla sua cartella. La sua
  vista grafica, per il selettore Grafo / Documento, è quella della cartella più vicina che è un elemento, se c'è.
- Un documento di cui il formato non legge il contenuto (la delta di una change archiviata) non porta niente al grafo:
  si apre solo nella vista documento, senza vista grafica né selettore, anche se sta nella cartella di un elemento.
- Nella vista di un documento con le sole parti di un elemento di un altro documento (il design di una change) il
  contenitore dà il contesto: si vede con le sue parti, ma le sue relazioni sono quelle della sua vista. Così il design
  mostra le decisioni, e le loro relazioni, senza le capability che la change tocca. Se quella vista è la stessa del
  contenitore, perché il documento ne definisce tutte le parti e il contenitore non ha altre relazioni (il design di
  una change archiviata), il documento non ha una vista propria: si apre nella vista documento, e il selettore Grafo /
  Documento porta alla vista del contenitore.
- Un elemento che è una cartella può non essere definito da nessun documento (una change senza proposta): ha comunque
  un documento della cartella da aprire, che per le viste non lo definisce.
- Un elemento sta nella cartella del suo contenitore più esterno: un requisito di OpenSpec con la sua capability, anche
  se lo aggiunge una delta che sta sotto `changes/`. Un elemento che è una cartella sta nella sua cartella, non nel
  documento che lo descrive: la vista della delta che crea una capability mostra i requisiti che aggiunge, non la
  capability.
- Le parti di un elemento interno sono interne, tranne nella vista d'insieme, dove le rappresenta il loro contenitore.
- Gli elementi collegati agli elementi interni, in un verso o nell'altro, sono **nodi esterni**, in grigio, che aprono
  la vista del loro contenitore più esterno, in cui sono interni. Una parte esterna è rappresentata dal suo contenitore, con l'intestazione della parte sul
  collegamento. Un elemento esterno è rappresentato dal suo contenitore anche quando la descrizione lo chiede per il
  tipo di un elemento interno (D3): nelle viste in cui una change è interna, i requisiti che tocca si mostrano sulla
  loro capability. I collegamenti dello stesso tipo verso un nodo che ne rappresenta altri si uniscono, con il loro
  numero. Il nodo che rappresenta apre la vista del documento in cui sono scritte le relazioni rappresentate, se sono
  tutte in uno, altrimenti la sua: nella vista di `changes/` una capability toccata da una sola change apre la delta di
  quella change, una toccata da più change la sua vista.
- La vista d'insieme ha le opzioni per escludere tipi di elementi; le altre viste hanno i filtri (D3).
- La direzione predefinita del layout viene dalla struttura (ADR-007 D1).

L'elenco dei file (Requisito 4) è la gerarchia delle cartelle e dei documenti: selezionare una cartella o un documento
apre la sua vista; gli elementi di un documento che ne definisce più di uno si elencano sotto il documento. In cima
all'elenco c'è la vista d'insieme.

### D6. Cosa resta fuori

- La scrittura dei documenti di qualunque formato e l'esecuzione dei loro comandi: l'applicazione continua a scrivere
  solo il layout, i diagrammi e le impostazioni (Requisito 12, ADR-004 D3, D4).
- Più formati nello stesso progetto (D4), e quindi i riferimenti tra formati. Un formato composito si valuta quando
  c'è un caso reale.
- Un formato allargato per leggere i documenti di un altro (D4).
- Stili, forme o colori scelti liberamente da un formato (D3).

## Conseguenze

- [format-archcentric.md](../format-archcentric.md) resta il documento del formato architecture-centric. Ogni altro
  formato, per come l'applicazione lo legge, si descrive in un documento a parte (`format-openspec.md`, ...), che cita
  la documentazione del formato senza ripeterla.
- [model.md](../requirements/model.md) usa il vocabolario della D2: contenitori, legami, relazioni.
- I casi di prova dei formati diversi da quello architecture-centric stanno nei test di `core`, non in `spec/`, che
  resta in quel formato. Un formato finto, diverso da entrambi, prova nel client che un formato nuovo si mostra, si
  filtra e dà i suoi avvisi senza voci nel dizionario.
- Il Requisito 12 comprende il file delle impostazioni tra quelli che l'applicazione scrive. Gli avvisi della D4
  (impostazioni non valide, formato diverso da quello salvato o in uso) hanno le loro voci nel protocollo e nei due
  dizionari.
- Gli identificatori degli elementi e delle viste degli elementi non cambiano tra un formato e l'altro, né quando
  cambia la struttura delle viste: le viste delle cartelle e dei documenti hanno identificatori nuovi, e il layout
  salvato per le raccolte di prima non si migra.
- Un adattatore per MADR è un buon candidato successivo: verifica il riconoscimento dal contenuto tra due formati di ADR
  che condividono i nomi dei file.
