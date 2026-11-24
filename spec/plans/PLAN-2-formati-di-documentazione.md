# PLAN 2 - Più formati di documentazione
- **Stato:** 🔵 in corso
- **Data:** 2026-11-21
- **Branch:** spec-format-generalisation
- **Realizza:** Req-1.\*, Req-2.\*, Req-3.\*, Req-4.\*, Req-8.\*, Req-9.\*, Req-11.\*, Req-12.\*, Req-17.\*, Req-20.\*, Req-21, Req-22.\*,
  [ADR-12](../decisions/ADR-012-formati-di-documentazione.md), [ADR-13](../decisions/ADR-013-adattatore-architecture-centric.md), [ADR-14](../decisions/ADR-014-adattatore-openspec.md), [ADR-15](../decisions/ADR-015-struttura-del-nucleo.md)
- **Presuppone:** [PLAN-1](./PLAN-1-prima-versione.md)

Questo piano porta l'applicazione da un solo formato di documentazione, quello architecture-centric, a più formati
letti da adattatori componibili (Requisito 20), con OpenSpec come secondo formato (Requisito 22).

L'ordine segue una regola: **prima si rende modulare il codice estraendo il formato che c'è, senza cambiare il
comportamento; poi si aggiungono i formati.** Le tappe 1 e 2 non cambiano nulla per l'utente e sono verificate dallo
snapshot di `spec/` e dalle prove end-to-end esistenti. Prima di considerare stabile l'interfaccia degli adattatori
(ADR-015 D4), la tappa 3 la prova su OpenSpec, che è molto diverso dal formato architecture-centric (niente
identificatori, stato ricavato, delta): un'interfaccia ricavata da un solo formato tenderebbe a ricalcarlo.

Ogni tappa termina con il codice provato e i documenti aggiornati (vedi "Regole comuni"). Le dimensioni sono relative
(S piccola, M media, L grande).

## Decisioni del PO

- ADR-012, ADR-013, ADR-014 e ADR-015 sono accettati.
- Gli identificatori dei requisiti di OpenSpec seguono il loro nome (ADR-014 D3).
- Il progetto OpenSpec reale da usare come prova in sola lettura, come SAFE per la tappa 1 di PLAN-1, è `konstellar`
  del PO.

## Tappa 0 - Rete di sicurezza · S

Obiettivo: fissare il comportamento attuale, così che le tappe 1 e 2 possano dimostrare di non averlo cambiato.

- Aggiungere ai risultati attesi di `spec/` quelli che oggi mancano: elenco dei file (`fileList`), dettaglio di un
  elemento per tipo (`elementDetail`), ricerca (`search`), elenco delle viste (`viewIds`) e vista che contiene un
  elemento (`viewOf`).
- Registrare le misure di riferimento: tempo di aggiornamento sul grafo sintetico (oggi circa 25 ms) e
  `e2e/prestazioni.spec.ts`.

Verifica: `npm test` e `npm run test:e2e` verdi; i nuovi risultati attesi salvati.

Fatto: i risultati attesi sono in `core/test/fixtures.test.ts` ("le risposte su spec/"); la misura
dell'aggiornamento è `server/test/performance.test.ts`. Misure di riferimento sulla macchina di sviluppo (2026-11-23),
da confrontare sulla stessa macchina:

| Misura | Test | Valore |
|---|---|---|
| lettura e risoluzione del grafo sintetico | `core/test/performance.test.ts` | 20,3 ms e 0,9 ms |
| vista d'insieme, tutte le 53 viste | `core/test/performance.test.ts` | 1,7 ms, 8,6 ms |
| aggiornamento dopo la modifica di un ADR | `server/test/performance.test.ts` | 21,1 ms |
| primo disegno e trascinamento nella vista d'insieme | `e2e/prestazioni.spec.ts` | 1382 ms; 59,5 fotogrammi/s, fotogramma più lungo 33,3 ms |

## Tappa 1 - Ruoli e intestazioni · M

Obiettivo: il modello, il protocollo e il client ragionano per ruolo (ADR-012 D2), con il solo formato
architecture-centric. Il comportamento visibile non cambia, con una sola eccezione voluta: le relazioni con un nome
non riconosciuto (es. `Implementa`) hanno il ruolo `correlato` (ADR-013 D2) e si disegnano con il colore e il
tratteggio di `Correlato`, invece dello stile proprio che avevano; l'etichetta resta il loro nome, e il filtro per tipo
di relazione le elenca ancora per nome.

- Protocollo: ruolo chiuso dell'elemento (`gruppo`, `requisito`, `registro`, `decisione`, `cambiamento`), tipo del
  formato con etichetta nelle due lingue, intestazione del nodo (Requisito 3.1), ruolo della relazione; avanzamento
  facoltativo di un cambiamento. `ElementKind` resta finché la tappa 2 non lo rende interno al formato.
- Nucleo: ogni elemento e relazione riceve ruolo, tipo del formato e intestazione; per il formato architecture-centric
  l'intestazione è l'identificatore (Requisito 21).
- Client: notazione, colori, filtri per tipo (Requisito 11), icone delle categorie e testi basati sul ruolo, non più
  sul tipo di elemento; le voci del dizionario per ruoli e tipi di relazione.

Verifica: risultati attesi di `spec/` cambiati solo per i campi nuovi; prove end-to-end invariate; prove della
notazione per ruolo.

Fatto: nel protocollo `ElementRole`, `FormatType` (con `LocalizedText`), `RelationRole` e `Progress`; elementi e
relazioni hanno ruolo, tipo del formato e intestazione (`core/src/read/roles.ts`), e il filtro per tipo sceglie ruoli.
Il client disegna, colora, filtra e sceglie le icone per ruolo; `ElementKind` e `FileKind` restano nel protocollo ma
il client non li usa più. Nei risultati attesi di `spec/` sono comparsi solo `role`, `header`, `formatType` e
`collections`; le prove end-to-end sono passate senza modifiche. I ruoli senza elementi nel formato
architecture-centric (`gruppo`, e la relazione `modifica`) hanno già notazione, colori e testi. Il filtro per tipo
mantiene le tre voci di prima (la voce "Piano" sceglie il ruolo `cambiamento`): le voci per ruolo arrivano con la
tappa 4.

## Tappa 2 - Interfaccia, kit e pipeline generica · L

Obiettivo: la struttura di ADR-015, con il formato architecture-centric spostato in un adattatore (ADR-013). Il
comportamento visibile non cambia.

- `model/` con i tipi generici, `kit/` con la lettura comune, `formats/adapter.ts` con l'interfaccia (ADR-015 D3,
  D4).
- `formats/architecture-centric/`: scoperta, lettori di requisiti, ADR e piani, identificatori, riferimenti, regole di
  risoluzione (`Req-N.*`, ADR superati, gerarchia), viste e intestazioni, spostati da `read/`, `resolve/` e
  `project/`.
- `pipeline/`: i passi generici, che chiamano gli adattatori invece di decidere per tipo di elemento o di file. Un
  solo adattatore attivo, sempre quello architecture-centric: la composizione arriva con la tappa 4.
- `ElementKind` diventa interno al formato: le risposte (`ViewNode`, `ElementDetail`, `SearchResult`, l'elemento di
  `DetailRelation`) non hanno più `kind`. `FileKind` resta fino alla tappa 4, come tipo di documento rivendicato
  dall'adattatore.
- Confini di ADR-015 D5 in `eslint.config.js`.
- Commenti e CLAUDE.md aggiornati con la nuova organizzazione.

Verifica:
- risultati attesi di `spec/` e della tappa 0 identici a quelli della tappa 1, tranne i campi `kind` tolti;
- prove end-to-end invariate; misure di prestazioni non peggiori di quelle della tappa 0;
- prove dei passi generici con un adattatore finto (ADR-015 D6);
- `SAFE_DOCS` su un progetto reale, se disponibile, con lo stesso risultato prima e dopo.

Fatto: il nucleo ha le cartelle di ADR-015 D3 (`model/`, `kit/`, `formats/`, `pipeline/`) e l'interfaccia
`FormatAdapter` di ADR-015 D4, aggiornata a come è realizzata; il formato architecture-centric è l'adattatore
`formats/architecture-centric/`. Nel modello i tipi si chiamano `DocumentContent`, `ProjectContent` e
`FormatContent`, e il contenitore di un elemento è il campo generico `parent`, anche per le decisioni. Nei risultati
attesi di `spec/` sono spariti i campi `kind`, ed è comparso `parent` per le decisioni nel riassunto della lettura;
nient'altro è cambiato. I confini di ADR-015 D5 sono in `eslint.config.js`, e `core/test/pipeline.test.ts` prova i
passi generici con un formato finto. Le prove end-to-end sono passate senza modifiche. Misure sulla macchina di
sviluppo, da confrontare con la tappa 0: lettura e risoluzione 20,5 ms e 1,0 ms; vista d'insieme 1,3 ms, tutte le
viste 8,2 ms; aggiornamento circa 22 ms su cinque misure (21,1 ms nella tappa 0, misurato una volta); primo disegno
1381 ms, 59,5 fotogrammi/s, fotogramma più lungo 33,3 ms. Su un progetto reale (`SAFE_DOCS`: 54 ADR, 290 decisioni,
344 elementi, 666 relazioni, 56 viste, 200 file) elementi, relazioni, riferimenti non risolti, avvisi, viste ed elenco
dei file sono identici prima e dopo la tappa, a parte `kind` e il contenitore delle decisioni; il trascinamento su
quei documenti resta a 59–59,5 fotogrammi/s (vista d'insieme: primo disegno 424 ms, fotogramma più lungo 50 ms; vista
delle decisioni: 901 ms, 33,3 ms).

## Tappa 3 - Prototipo OpenSpec · S

Obiettivo: verificare l'interfaccia di ADR-015 D4 su un formato diverso, prima di costruirci sopra.

- Un adattatore `openspec` che legge capability, requisiti, change e decisioni di design (Requisito 22.1), con le
  relazioni dalle delta (Requisito 22.2), non ancora attivabile dall'applicazione.
- Un progetto OpenSpec di esempio in `packages/core/test/formats/openspec/`: specifiche, change in corso e
  archiviate.
- Un elenco delle modifiche che l'interfaccia richiede; se ce ne sono, si aggiornano ADR-015 e l'adattatore
  architecture-centric prima di andare avanti.

Verifica: prove di lettura sul progetto di esempio; ADR-015 aggiornato, oppure confermato così com'è.

Fatto: l'adattatore è `formats/openspec/`, non ancora nell'elenco degli adattatori; il progetto di esempio è in
`packages/core/test/formats/openspec/` (due change in corso con aggiunte, modifiche, una rimozione e una
rinomina, due archiviate, una capability nuova), provato da `core/test/formats/openspec.test.ts` con i passi generici (viste, elenco dei
file, ricerca, dettaglio, HTML). L'interfaccia ha retto con poche modifiche, ora in ADR-015 D4: un riferimento può
essere un legame strutturale, con la sua relazione e il file in cui è scritto (le delta); `link` completa gli elementi
con ciò che viene da altri documenti e può crearne; i documenti degli altri formati hanno il tipo di file `document`;
la pipeline porta l'avanzamento nei nodi e nel dettaglio e cerca anche nell'intestazione. Nel kit sono arrivati le
caselle da spuntare e la destinazione dei link relativi. ADR-014 precisa le rinomine in corso, le change senza
proposta e le capability nuove; le delta delle change archiviate non si leggono, e con loro le rinomine del layout. I risultati attesi di `spec/` non sono cambiati per il codice.
Restano per le tappe successive, perché toccano protocollo e client: le opzioni della vista d'insieme per ruolo
(tappa 4); i nomi delle relazioni del formato nelle due lingue, l'intestazione al posto dell'identificatore sintetico
negli avvisi, le forme delle decisioni (elenco numerato, testo libero) spostate nel kit e il numero delle decisioni
di design sul nodo di una change (tappa 5).

## Tappa 4 - Composizione dei formati · M

Obiettivo: più adattatori nello stesso progetto, uno per categoria (ADR-012 D3–D5; Requisiti 20.2, 20.3, 20.4).

- Categorie e rivendicazione dei file.
- Riconoscimento con i livelli certo e possibile, dai percorsi e dal contenuto (ADR-012 D4; ADR-013 D4, ADR-014 D1);
  `detect` riceve `DetectInput` (ADR-015 D4).
- File `visualspec.settings`: lettura, scrittura per una scelta dell'utente, avvisi per impostazioni non valide e per
  un formato diverso da quello salvato o in uso; il Requisito 12 lo comprende.
- Adattatore architecture-centric per una sola categoria (ADR-013 D3): con le specifiche in un altro formato,
  `requirements.md`, `requirements/` e `plans/` sono altri documenti markdown.
- Indice dei percorsi e link tra formati, in entrambe le direzioni.
- Il progetto nel riconoscimento dei riferimenti: `references(document, project)` (ADR-015 D4). Per riconoscere un
  link, il rendering di un documento ha bisogno del resto del progetto: l'adattatore OpenSpec deve sapere se l'ancora
  indica un requisito o la capability (ADR-014 D5), e i link tra formati passano dall'indice dei percorsi. Con il
  progetto tra gli argomenti la funzione è pura, senza lo stato nascosto in cui il prototipo della tappa 3 teneva le
  ancore.
- Server: stato "formato da scegliere" con un riconoscimento ambiguo; formati attivi, candidate e origine della scelta
  in `/api/project`, e una chiamata per scegliere; elenco dei file con più radici; l'aggiornamento automatico
  (ADR-008) osserva le cartelle di tutti gli adattatori attivi e `visualspec.settings`, e ripete il riconoscimento.
- Client: domanda all'apertura con un riconoscimento ambiguo, formati attivi visibili con il comando per cambiarli,
  elenco dei file con più radici e collezioni dichiarate dagli adattatori (Requisito 4); voci del dizionario per la
  domanda e per gli avvisi nuovi.
- Opzioni della vista d'insieme per ruolo, non per i tipi del formato architecture-centric (ADR-015 D4).
- Formato e tipo del formato visibili (ADR-012 D2): il pannello di dettaglio indica il formato dell'elemento (campo
  `format` di `ElementDetail`), e il nodo mostra il tipo del formato (`ViewNode.formatType`, presente dalla tappa 1 ma
  non ancora mostrato). Con un solo formato non servono, perciò arrivano con la composizione.

Verifica:
- un progetto di esempio con OpenSpec (prototipo della tappa 3) per le specifiche e ADR architecture-centric che
  citano requisiti OpenSpec: si apre senza domande e senza scrivere `visualspec.settings`;
- un progetto ambiguo (`openspec/` e `requirements/REQ-*` insieme): la domanda, la scelta salvata, la riapertura senza
  domande;
- un progetto con `visualspec.settings` scritto a mano, anche non valido, e la sua modifica a progetto aperto;
- `spec/` e i progetti esistenti si aprono come prima;
- prove end-to-end sul progetto misto e sul caso ambiguo, su copie temporanee.

Fatto: l'interfaccia di ADR-015 D4 ha `name`, `categories`, `root`, `detect`, le categorie attive in `claim` e in
`link`, il progetto in `references` e `locate`; la composizione è in `formats/compose.ts` (cartelle da elencare,
`visualspec.settings`, riconoscimento, combinazioni da proporre), e `detectAndRead` riconosce e legge analizzando ogni
documento una volta. L'adattatore OpenSpec è nell'elenco degli adattatori, con la cartella `openspec/` in cima al
progetto. Precisazioni scritte prima del codice in ADR-012 D4: una categoria senza candidate la serve l'adattatore
dell'altra, se sa servirla, o, se nessuna ne ha, il primo adattatore (così un progetto con i soli ADR, o senza
documenti riconosciuti, si apre come prima, con gli stessi avvisi di assenza); il server elenca e osserva le cartelle
di tutti gli adattatori, anche quelle che compaiono a progetto aperto; una categoria vuota che durante
l'aggiornamento riceve più candidate resta vuota, con un avviso. Un link a un file che il formato del documento non
riconosce resta un riferimento per percorso solo se il file è di un altro formato attivo: in un progetto con un solo
formato i riferimenti letti non cambiano. Le opzioni della vista d'insieme sono ruoli (parametro `without`), proposti
con le viste di raccolta dei formati attivi e il loro nome: per il formato architecture-centric la casella "ADR" è
diventata "Decisioni", come la sua raccolta. Il tipo del formato sui nodi e il formato nel pannello di dettaglio si
mostrano solo con più formati attivi. Nei risultati attesi di `spec/` sono cambiati solo `collections` (nome e ruoli),
`roots` e `format`; le prove end-to-end esistenti sono passate cambiando solo la casella della vista d'insieme.
Prove: `core/test/compose.test.ts` con il progetto di esempio `core/test/formats/mixed/`,
`server/test/formats.test.ts`, la cartella di un formato creata a progetto aperto in `server/test/live.test.ts`,
`client/.../format-chooser.spec.ts`, ed `e2e/formati.spec.ts` (progetto misto, progetto ambiguo con la scelta salvata
e la riapertura, impostazioni scritte a mano e modificate, avviso di un formato nuovo che porta alla scelta). Misure
sulla macchina di sviluppo, da confrontare con la tappa 0: lettura e risoluzione 22,5 ms e 1,1 ms (21,7 ms la lettura
senza la tappa, misurata ora), tutte le viste 9,1 ms; aggiornamento 22–25 ms; primo disegno 1378 ms, 59,1
fotogrammi/s. Il progetto OpenSpec reale si apre come OpenSpec senza domande e senza scrivere niente, con ogni vista,
documento e dettaglio. Restano per la tappa 5, con le altre regole di OpenSpec: l'intestazione al posto
dell'identificatore sintetico anche nel pannello di dettaglio (titolo e relazioni), il testo d'esempio della casella di
ricerca che nomina requisiti, ADR e piani, la direzione predefinita del layout delle viste di OpenSpec.

## Tappa 5 - OpenSpec completo · L

Obiettivo: il Requisito 22 per intero (ADR-014).

- Stato ricavato (Requisito 22.3), viste di capability e change (Requisito 22.4), intestazioni (Requisito 22.1).
- Testo proposto da un `MODIFIED` nel pannello di dettaglio (Requisito 22.2).
- Dal progetto reale indicato dal PO, letto con il prototipo:
  - lo scopo (`## Purpose`) scritto nella delta di una capability che esiste solo nelle delta è il testo della
    capability proposta;
  - i titoli del modello di OpenSpec (`# Proposal`, `# Design`, `# Tasks`, `# Spec Delta`) non sono titoli: una
    change ha come titolo quello della sua proposta solo se ne ha uno proprio;
  - una decisione di design scritta `### D1 — <titolo>` ha il numero dell'autore e il titolo senza il prefisso;
  - la leggibilità delle viste grandi nel client: sul progetto reale la vista di una change ha 70 nodi (19 decisioni
    e 50 requisiti esterni) e quella di tutte le change 92.
- Avvisi del Requisito 22.6, con le voci nel protocollo e nei due dizionari; negli avvisi l'intestazione
  dell'elemento al posto del suo identificatore sintetico (ADR-015 D4).
- Nomi delle relazioni delle delta nelle due lingue (ADR-014 D5, ADR-015 D4); le forme delle decisioni comuni ai due
  formati nel kit; il numero delle decisioni di design sul nodo di una change.
- `spec/format-openspec.md`, il documento per gli autori.

Verifica: prove del nucleo per ogni regola e ogni avviso; prove end-to-end su una copia temporanea del progetto di
esempio (apertura, viste, layout dopo un'archiviazione); lettura del progetto OpenSpec reale indicato dal
PO, in sola lettura, con `OPENSPEC_DOCS` (senza errori interni, con ogni vista, documento e dettaglio).

Fatto: l'interfaccia di ADR-015 D4 non ha avuto metodi nuovi, ma il modello ha tre campi generici, ora in ADR-015 D4:
il nome di una relazione nelle due lingue (`names`, per le operazioni delle delta), il modo di mostrare la
destinazione di un riferimento non risolto (`label`, il nome scritto al posto dell'identificatore sintetico) e i testi
proposti da un cambiamento (`proposals`), che il pannello di dettaglio mostra accanto al testo corrente leggendo il
file della delta. Le forme delle decisioni (titoli `Dn`, elenco numerato, testo libero) sono nel kit
(`kit/decisions.ts`), usate dagli ADR e dal design di una change; i titoli senza numero restano la forma propria di
OpenSpec. Gli avvisi del Requisito 22.6 riusano quelli del formato architecture-centric dove esistono (requisito e
decisione duplicati, elenco non continuo, riferimento non risolto) e ne aggiungono quattro (`cambiamento-duplicato`,
`rinomina-incompleta`, `requisito-fuori-da-operazione`, `scenario-livello-errato`), con l'intestazione al posto
dell'identificatore sintetico. Precisazioni scritte prima del codice: in Req-22 e ADR-014 D2 i titoli dei modelli di
OpenSpec, lo scopo di una capability nuova e l'intestazione `Dn` delle decisioni numerate dall'autore; in ADR-007 D1
la direzione predefinita del layout per ruolo dei nodi interni, non per identificatore della vista (le change da
sinistra a destra, le capability dall'alto in basso); in Req-4 l'inquadratura iniziale di una vista così grande che
intera i nodi si vedrebbero appena: senza un elemento selezionato si adatta a un lato e parte dall'alto, e così una
delta con decine di requisiti si apre leggibile. Dopo la prova sul progetto reale, in Req-22.4 e ADR-014 D7 ogni
delta di una change in corso ha la sua vista, come un ADR distinto (la change, interna, la capability e i requisiti
che la delta tocca; il file della delta la apre), e nelle viste delle change un requisito esterno è rappresentato
dalla sua capability, con un collegamento per operazione e il numero dei requisiti, come una decisione esterna dal suo
registro: l'interfaccia ha per questo un metodo facoltativo del catalogo delle viste, `represent` (ADR-015 D4). Sul
progetto reale la vista di una change scende da 70 a 24 nodi, quella di tutte le change da 92 a 46, e le viste delle
quattro delta hanno da 11 a 21 nodi. Restavano dalla tappa 4: il pannello
di dettaglio mostra le intestazioni (una decisione con il suo contenitore, `ADR-004/D2`, `add-2fa/D1`, come prima
nel formato architecture-centric) e nomina il contenitore con il suo tipo del formato; il testo d'esempio della
ricerca non nomina più requisiti, ADR e piani; tra i file di una vista l'elenco sceglie quello del suo elemento (la
proposta di una change, non una delta). Nei risultati attesi di `spec/` sono cambiati, per il codice, solo `related`
nel dettaglio e l'intestazione delle decisioni nel dettaglio e nella ricerca. Prove: `core/test/formats/openspec.test.ts`
(progetto di esempio con i titoli dei modelli, uno scopo in una delta e decisioni `### D1 — …`), le prove del client
per notazione, dettaglio, elenco dei file, direzione e avvisi, ed `e2e/openspec.spec.ts` (apertura, vista di una
change, dalla capability alla vista della delta, testo proposto, archiviazione senza riscrivere il layout, una change
con sessanta requisiti raccolti sulla capability e la sua delta che si apre leggibile). Il progetto
OpenSpec reale si legge senza avvisi (4 change, 38 decisioni numerate dall'autore, 4 capability nuove con il loro
scopo, 50 requisiti). Misure sulla macchina di sviluppo, da confrontare con la tappa 0: lettura e risoluzione
22–24 ms e 1,1 ms, tutte le viste 8–9 ms, aggiornamento 22 ms, primo disegno 1375 ms, 59,5 fotogrammi/s.

## Tappa 6 - Chiusura · S

- Requisiti realizzati a 🟢 implementato; ADR-012, ADR-013, ADR-014 e ADR-015 accettati; questioni aperte chiuse o
  rimandate in modo esplicito.
- [model.md](../requirements/model.md): tolta la nota "proposto" sui formati.
- CLAUDE.md e README aggiornati (formati supportati, riconoscimento e `visualspec.settings`).
- Nuova versione del pacchetto, pubblicata come in PLAN-1 (ADR-009).

Fatto in parte. I Requisiti 20 e 22 sono 🟢 implementati, come già i Requisiti 1–4, 8, 9, 11, 12, 17 e 21; ADR-012,
ADR-013, ADR-014 e ADR-015 sono accettati. Le due questioni aperte di ADR-014 (gli scenari come nodi, una vista delle
differenze di un `MODIFIED`) sono rimandate a una versione successiva; in model.md la nota "proposto" sui formati non
c'era più dalla tappa 5. CLAUDE.md e i due README descrivono i formati supportati, il riconoscimento e
`visualspec.settings`. La versione del pacchetto è `0.2.0`: la `0.1.0` di PLAN-1 non è mai stata pubblicata, e la
prima versione pubblicata sarà questa. Resta la pubblicazione, che segue la tappa 8 di PLAN-1: dopo l'unione del ramo
in `main` e le azioni del PO, il tag `v0.2.0` avvia la pipeline (`todo.md`).

## Cosa si può fare in parallelo

La tappa 1 lato client (notazione per ruolo) e la tappa 2 nel nucleo toccano pacchetti diversi e possono procedere
insieme, purché il protocollo della tappa 1 sia fissato prima. La stesura di `format-openspec.md` può partire con la
tappa 3.

## Rischi principali

- **Un'interfaccia sbagliata.** Ricavata dal solo formato architecture-centric, ne ricalcherebbe le scelte. Lo
  mitiga la tappa 3, che la prova su OpenSpec prima di costruirci sopra.
- **Regressioni nello spostamento del codice.** Lo mitigano la tappa 0 e la regola che nelle tappe 1 e 2 i risultati
  attesi cambiano solo per i campi nuovi.
- **Prestazioni.** Gli adattatori aggiungono chiamate nei passi generici; l'aggiornamento automatico deve continuare a
  rileggere solo i file cambiati (ADR-008). Lo verificano le misure della tappa 0.
- **OpenSpec cambia.** È un progetto giovane, con schemi personalizzabili. L'adattatore legge lo schema predefinito
  (ADR-014 D8) in modo tollerante, e il progetto di esempio va aggiornato se il formato cambia.

## Regole comuni a ogni tappa

- Test unitari per ogni regola nuova, e almeno un percorso end-to-end per ogni funzione visibile all'utente.
- `npm run lint`, `npm run typecheck`, `npm test` e `npm run test:e2e` verdi prima di chiudere la tappa.
- Nelle tappe 1 e 2 ogni cambiamento dei risultati attesi va giustificato dai campi nuovi; ogni altra differenza è
  una regressione.
- Se l'implementazione mostra che un requisito o un ADR va cambiato, si cambia prima il documento e poi il codice
  (CLAUDE.md).
- I documenti di `spec/` restano conformi al formato architecture-centric: sono anche casi di prova.
