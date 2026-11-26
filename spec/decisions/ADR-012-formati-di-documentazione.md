# ADR 012 - I formati di documentazione sono letti da adattatori interni componibili

- **Stato:** ✅ accettato
- **Data:** 2026-11-21
- **Soddisfa:** [Req-20](../requirements/REQ-20-formati-di-documentazione.md)
- **Correlato:** [Req-3](../requirements/REQ-03-vista-d-insieme.md), [Req-4](../requirements/REQ-04-viste-dei-documenti.md), [Req-9](../requirements/REQ-09-riferimenti-incrociati.md), [Req-14](../requirements/REQ-14-documenti-non-conformi.md), [Req-18](../requirements/REQ-18-lingua-dell-interfaccia.md)
- **Presuppone:** [ADR-2](./ADR-002-server-locale-e-browser.md), [ADR-6](./ADR-006-lettura-dei-documenti.md), [ADR-9](./ADR-009-distribuzione.md), [ADR-10](./ADR-010-struttura-del-repository.md)

## Contesto

Il Requisito 20 chiede di leggere progetti scritti in formati di documentazione diversi: oggi il formato
architecture-centric di [format-archcentric.md](../format-archcentric.md) (Requisito 21) e OpenSpec (Requisito 22), in futuro probabilmente
altri (Spec Kit, Kiro, MADR, adr-tools, ...). Questi formati hanno quasi tutti gli stessi ingredienti: requisiti, a
volte raggruppati per area; decisioni, a volte raccolte in un registro (come un ADR); cambiamenti o piani che
toccano requisiti. Cambiano
la sintassi, gli identificatori (numeri, nomi, nessuno) e il modo di legare gli elementi (riferimenti, relazioni
tipizzate, sola struttura delle cartelle). I formati per le specifiche, inoltre, di solito non hanno un registro
delle decisioni architetturali: le decisioni di design stanno nel design di ogni cambiamento, e chi vuole registrare le
decisioni architetturali usa un formato a parte (ad esempio gli ADR, con MADR o adr-tools).

Il codice è già diviso in modo che il formato pesi quasi solo sulla lettura. Dipendono dal formato:
- la scoperta dei file e la lettura degli elementi (`core/src/read/`);
- la risoluzione: gerarchia per numero, espansione di `Req-N.*`, nomi delle relazioni (`core/src/resolve/`);
- gli identificatori delle viste e le collezioni (`core/src/project/views.ts`);
- alcune unioni chiuse del protocollo (`ElementKind`, `FileKind`, i tipi di relazione noti) e, di conseguenza, la
  notazione, i filtri, le icone di categoria e il dizionario del client.

Il resto non dipende dal formato: l'HTML dei documenti (ADR-006 D6), i diagrammi (ADR-004), il file di layout
(ADR-001), l'aggiornamento automatico (ADR-008), il server, il layout automatico (ADR-007) e il disegno del grafo.

Da decidere: dove sta il codice che legge un formato, come il modello e il protocollo accolgono tipi nuovi senza
perdere i controlli del compilatore, e come si compongono più formati nello stesso progetto. Le decisioni proprie di
ciascun formato sono in ADR-013 (architecture-centric) e ADR-014 (OpenSpec).

## Opzioni considerate

Le opzioni rispondono a quattro domande distinte; per ciascuna è indicata la decisione che la sceglie.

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

### Come il modello accoglie i tipi di elemento e di relazione dei formati

**Estendere a ogni formato le unioni chiuse del protocollo** (scartata). Funziona con due formati, ma ogni formato
nuovo tocca il protocollo e il client: notazione, colori, filtri, icone, dizionario.

**Tipi aperti, come stringhe** (scartata). Un formato nuovo non tocca il client, ma il compilatore non garantisce più
che ogni tipo abbia notazione, colori e testi nelle due lingue (Requisito 18).

**Ruoli chiusi, tipi del formato aperti** (scelta, D2). Il client conosce un insieme piccolo e chiuso di ruoli, su cui
basa notazione, colori e filtri; il tipo del formato è un'etichetta, fornita dall'adattatore nelle due lingue. I
formati che si stanno diffondendo rientrano quasi tutti negli stessi pochi ruoli.

### Se un progetto può usare più formati insieme

**Un formato per progetto** (scartata). È il più semplice, ma esclude il caso più probabile: un formato per le
specifiche che non ha un registro delle decisioni architetturali, affiancato da un formato per le decisioni
architetturali.

**Formati liberamente mescolati** (scartata). Copre anche due formati di requisiti nello stesso progetto, che si vedono
solo durante una migrazione, al prezzo di riconoscimenti ambigui e conflitti tra requisiti di formati diversi.

**Adattatori componibili, al massimo uno per categoria** (scelta, D3). Un adattatore per le specifiche, uno per
le decisioni architetturali, che possono essere lo stesso. L'interfaccia è già componibile: togliere il limite, se servirà, non la cambia.

### Come si sceglie il formato di ciascuna categoria

Il caso difficile sono i formati che si somigliano: un ADR MADR (front matter YAML, `## Decision Outcome`) o uno nello
stile di Nygard e di adr-tools (sezione `## Status`) sta in un file `NNNN-*.md` come un ADR architecture-centric, e ha
sezioni che il formato architecture-centric, tollerante, accetta.

**Allargare il formato architecture-centric fino a leggere anche gli altri stili di ADR** (scartata). Toglie
l'ambiguità, ma rende il formato più largo e meno riconoscibile: avere formati distinti, ciascuno con le sue regole,
aiuta anche a scrivere i documenti in uno stile coerente.

**Riconoscimento dai soli percorsi; se è ambiguo, vale il primo adattatore con un avviso** (scartata). Con formati che
condividono i nomi dei file, ogni progetto di uno dei due riceverebbe un avviso pur non avendo niente di sbagliato, e
la scelta dipenderebbe dall'ordine degli adattatori.

**Una metodologia unica per progetto, scelta dall'utente** (scartata). Esclude la composizione (D3), oppure obbliga a
definire una metodologia per ogni combinazione di formati.

**Chiedere sempre all'apertura, e salvare la scelta** (scartata). Aggiunge un passaggio anche dove la risposta è
ovvia, e scrive un file in ogni progetto aperto, anche solo per consultarlo, contro lo spirito del Requisito 12; non
funziona con le cartelle in sola lettura.

**Riconoscimento dai percorsi e dal contenuto; si chiede all'utente solo se resta ambiguo** (scelta, D4). Formati
rigorosi hanno segni distintivi nel contenuto, oltre che nei nomi dei file; la domanda e il file delle impostazioni
servono solo nei casi davvero misti, o quando l'utente vuole fissare la scelta.

## Decisioni

### D1. Adattatori interni, con un'interfaccia progettata come pubblica

- Il nucleo definisce l'interfaccia di un adattatore: riconoscimento, scoperta dei file che rivendica, lettura di un
  documento, regole di risoluzione, viste e collezioni. Un adattatore riceve i token di markdown-it e restituisce il
  modello; non usa parti interne del nucleo.
- Un kit di lettura comune offre agli adattatori i pezzi che si ripetono: titoli e livelli, blocchi di attributi
  (format-archcentric.md, sezione 2.2), elenchi di caselle, link, sezioni per nome, normalizzazione dei nomi, avvisi. Con il kit
  un adattatore nuovo è piccolo.
- Gli adattatori stanno in `core`, ognuno con le sue prove e un progetto di esempio, e sono inclusi nel file
  distribuito (ADR-009).
- Restano valide le regole di ADR-006: lettura solo nel server, struttura ricavata dai token di markdown-it e mai dal
  testo grezzo, lettura tollerante che non fallisce (Requisito 14).
- L'interfaccia non si pubblica finché non c'è una richiesta reale di formati esterni; prima di farlo deve aver
  servito almeno tre formati.

### D2. Ruoli chiusi, tipi del formato aperti

Ogni elemento ha un **ruolo**, da un insieme chiuso definito nel protocollo, e un **tipo del formato**, aperto
(Requisito 20.1):

| Ruolo | Significato | Esempi di tipi del formato |
|---|---|---|
| `group` | raggruppa requisiti, senza esserlo | capability di OpenSpec, feature di Spec Kit |
| `requirement` | una richiesta sul sistema | requisito architecture-centric, requisito di OpenSpec |
| `record` | un registro di decisioni | ADR architecture-centric, ADR di MADR |
| `decision` | una singola decisione | decisione di un ADR, decisione di design di un `design.md` |
| `change` | una modifica pianificata o realizzata | piano architecture-centric, change di OpenSpec |

- Notazione, colori, forme dei nodi, filtri, icone delle collezioni e regole delle viste dipendono dal ruolo.
- Il tipo del formato è un identificatore e un'etichetta, che l'adattatore fornisce in italiano e in inglese; il
  compilatore controlla che ci siano entrambe. Il nodo la mostra; il pannello di dettaglio indica anche il formato.
- Allo stesso modo le relazioni hanno un ruolo chiuso, che sono i tipi noti di format-archcentric.md (sezione 6.3) più
  `containment`, `citation` e `modifies` (un cambiamento che modifica un elemento), e un nome aperto. Il colore
  dipende dal ruolo, l'etichetta dal nome.
- Lo stato resta l'insieme chiuso di format-archcentric.md (sezione 2.4): un adattatore vi riconduce gli stati del proprio formato,
  o li ricava.
- Un ruolo nuovo si aggiunge quando un formato ne ha davvero bisogno, con notazione e testi, come oggi un tipo.
- Gli avvisi restano tipizzati (`kind` e `params`, Requisito 18): un adattatore che introduce un avviso nuovo aggiunge
  la sua voce al protocollo e ai due dizionari.
- Un `change` può avere un avanzamento (compiti completati su quelli previsti), che il nodo mostra come `n/m`.
- L'adattatore fornisce per ogni elemento la sua **intestazione** (Requisito 3.1): l'identificatore, il titolo, un
  nome breve o una loro combinazione, secondo il formato. L'identificatore resta la chiave dell'elemento nel modello
  e nel layout anche quando non si mostra.

### D3. Adattatori componibili, al massimo uno per categoria

- Ogni adattatore **rivendica** i file che riconosce. Il progetto è l'unione degli elementi letti dagli adattatori
  attivi.
- Le categorie sono due (Requisito 20.2): **specifiche** (ruoli `group`, `requirement`, `change`, e le decisioni
  che fanno parte di un cambiamento, le decisioni di design) e **decisioni architetturali** (ruolo `record` e le
  sue decisioni). Ogni categoria ha al più un
  adattatore; uno stesso adattatore può servirle entrambe.
- Un adattatore attivo solo per una categoria non rivendica i file dell'altra.
- Un file rivendicato da due adattatori attivi produce un avviso e vale l'adattatore della categoria che lo
  rivendica per primo, nell'ordine specifiche, decisioni architetturali.
- Gli identificatori degli elementi e delle viste devono essere unici nell'intero progetto: ogni adattatore li
  costruisce in modo che non si sovrappongano a quelli degli altri, e un duplicato tra adattatori produce l'avviso dei
  duplicati: vale il primo.
- L'elenco dei file (Requisito 4) mostra le cartelle rivendicate dagli adattatori attivi, una per radice se sono più
  di una; le collezioni in cima sono quelle che gli adattatori dichiarano, raggruppate per ruolo. La vista d'insieme
  (`all`, Requisito 3) comprende gli elementi di tutti gli adattatori attivi.
- Le categorie non compaiono nell'interfaccia: servono a comporre gli adattatori. L'utente vede le collezioni e i tipi
  del formato, con le etichette che l'adattatore dà loro; una categoria senza adattatore non mostra niente.

### D4. Riconoscimento dai percorsi e dal contenuto; l'utente sceglie solo se resta ambiguo

**Riconoscimento.**
- Ogni adattatore dichiara, per ciascuna categoria, quanto è certo che il progetto contenga documenti nel suo formato:
  **certo**, **possibile** oppure niente. Guarda i percorsi e, quando i percorsi non bastano, il contenuto di qualche
  file (ad esempio il primo file di una cartella di ADR).
- *Certo* vuol dire che i documenti hanno un segno che nessun altro formato noto usa: un nome di file o una cartella
  propri (`ADR-NNN-*.md`, `openspec/`), oppure un contenuto proprio (il blocco di attributi di un ADR
  architecture-centric, il front matter di un ADR MADR). *Possibile* vuol dire che i nomi corrispondono ma il contenuto
  non ha segni distintivi.
- Le candidate di una categoria sono gli adattatori certi, oppure, se non ce ne sono, quelli possibili. Con una sola
  candidata, quella è attiva; senza candidate la categoria è vuota; con più candidate il riconoscimento è ambiguo
  (Requisito 20.3).
- Una categoria senza candidate è servita dall'adattatore attivo nell'altra, se sa servirla: in un progetto con i
  soli ADR del formato architecture-centric anche i requisiti sono di quel formato, e la loro assenza produce
  l'avviso di sempre. Se nessuna categoria ha candidate, le serve il primo adattatore dell'elenco (ADR-015 D2): un
  progetto senza documenti riconosciuti si apre come prima del Requisito 20.
- Ogni formato ha regole abbastanza rigorose da avere segni distintivi: un formato non si allarga per leggere i
  documenti di un altro.
- Ogni adattatore ha la sua cartella: la cartella delle specifiche per il formato architecture-centric (format-archcentric.md,
  sezione 1), `openspec/` per OpenSpec; ciascuna può essere il progetto stesso, quando si apre direttamente la cartella
  del formato (ADR-014 D1). Il server elenca e osserva le cartelle di tutti gli adattatori, anche di quelli
  non attivi, perché il riconoscimento le guarda tutte; l'elenco dei file mostra solo quelle degli adattatori attivi.
- Il riconoscimento si ripete quando cambia l'elenco dei file (ADR-008). Una categoria vuota che riceve una sola
  candidata la attiva; una candidata nuova in una categoria che ha già un adattatore non lo sostituisce, ma produce un
  avviso con il comando per scegliere. Lo stesso avviso compare se una categoria vuota riceve più candidate: resta
  vuota finché l'utente non sceglie.

**Scelta dell'utente.**
- Con un riconoscimento ambiguo il server apre il progetto senza leggerlo, nello stato "formato da scegliere":
  `/api/project` restituisce le combinazioni possibili, una candidata per categoria, e il client le propone
  all'utente prima di mostrare il progetto. La scelta si salva nel file delle impostazioni.
- I formati attivi si vedono nell'interfaccia, con un comando per cambiarli che propone le stesse combinazioni e salva
  la scelta allo stesso modo.
- Con un riconoscimento certo l'applicazione non chiede niente e non scrive niente.

**File delle impostazioni.**
- Si chiama `visualspec.settings` e sta accanto al file di layout (ADR-001), nella cartella delle specifiche. È JSON,
  con l'adattatore scelto per ciascuna categoria:
  `{ "formats": { "specifications": "openspec", "architecture-decisions": "architecture-centric" } }`. Una categoria
  assente si riconosce come sopra.
- L'applicazione lo scrive solo per una scelta dell'utente (Requisito 12), per intero e in modo deterministico.
  L'utente può scriverlo a mano.
- Se c'è, prevale sul riconoscimento. Un formato sconosciuto, o che non serve quella categoria, produce un avviso e la
  categoria si riconosce come se il file non lo indicasse. Se il riconoscimento trova per una categoria candidate
  diverse da quella salvata, un avviso lo segnala con il comando per scegliere di nuovo.
- L'aggiornamento automatico (ADR-008) lo osserva come il file di layout, riconoscendo le proprie scritture dal
  contenuto: una modifica esterna rilegge il progetto con i formati nuovi.

Il formato attivo di ciascuna categoria, le candidate e se la scelta viene dal file delle impostazioni sono nella
risposta di `/api/project`.

### D5. Riferimenti tra formati solo come link markdown per percorso

- Ogni adattatore contribuisce a un indice comune da percorso (e ancora) a elemento. Un link markdown verso un file
  rivendicato da un altro adattatore si risolve con quell'indice (Requisito 20.4).
- Un link di questo tipo vale come i riferimenti del formato in cui è scritto: in un attributo di relazione è una
  relazione tipizzata, nel testo è una citazione.
- Le forme testuali degli identificatori e le altre regole di riconoscimento valgono solo nei file dell'adattatore che
  le definisce.

### D6. Cosa resta fuori

- La scrittura dei documenti di qualunque formato e l'esecuzione dei loro comandi: l'applicazione continua a scrivere
  solo il layout, i diagrammi e le impostazioni (Requisito 12, ADR-004 D3, D4).
- Due adattatori per la stessa categoria (D3).
- Un formato allargato per leggere i documenti di un altro (D4).

## Conseguenze

- Le tappe sono, in ordine:
  1. la D1 e la D2 con il solo adattatore architecture-centric (ADR-013): interfaccia, kit, ruoli nel protocollo,
     client basato sui ruoli;
  2. la composizione (D3, D4, D5), provata con un progetto di esempio che usa il formato architecture-centric solo per
     le decisioni architetturali;
  3. l'adattatore OpenSpec (ADR-014).
  Un adattatore per MADR è un buon candidato successivo: verifica il riconoscimento dal contenuto tra due formati di
  ADR che condividono i nomi dei file.
- [format-archcentric.md](../format-archcentric.md) resta il documento del formato architecture-centric. Ogni altro formato, per come
  l'applicazione lo legge, si descrive in un documento a parte (`format-openspec.md`, ...), che cita la documentazione
  del formato senza ripeterla.
- [model.md](../requirements/model.md) va aggiornato per ruoli, tipi del formato, adattatori e relazione `modifies`.
- I casi di prova dei formati diversi da quello architecture-centric stanno nei test di `core`, non in `spec/`, che
  resta in quel formato.
- Il Requisito 12 comprende il file delle impostazioni tra quelli che l'applicazione scrive. Gli avvisi della D4
  (impostazioni non valide, formato diverso da quello salvato o in uso) hanno le loro voci nel protocollo e nei due
  dizionari.
