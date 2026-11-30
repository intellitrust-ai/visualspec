# PLAN 3 - Un formato per progetto, viste dei contenitori
- **Stato:** 🟢 implementato
- **Data:** 2026-11-27
- **Branch:** spec-format-generalisation
- **Realizza:** Req-3.\*, Req-4.\*, Req-11.\*, Req-12.\*, Req-18, Req-20.\*, Req-21, Req-22.\*,
  [ADR-7](../decisions/ADR-007-layout-automatico.md), [ADR-12](../decisions/ADR-012-formati-di-documentazione.md), [ADR-13](../decisions/ADR-013-adattatore-architecture-centric.md), [ADR-14](../decisions/ADR-014-adattatore-openspec.md), [ADR-15](../decisions/ADR-015-struttura-del-nucleo.md)
- **Presuppone:** [PLAN-2](./PLAN-2-formati-di-documentazione.md)

Questo piano porta l'applicazione da un formato per categoria, costruito con PLAN-2, a un formato per progetto, con una
presentazione che conosce solo la struttura comune e la descrizione del formato (ADR-012 D2–D5): le viste sono quelle
dei contenitori (cartelle, documenti, elementi), uguali in ogni formato. Si lavora sullo stesso ramo, prima
dell'unione in `main`: la composizione per categoria e la sua forma di `visualspec.settings` non arrivano in una
versione pubblicata. Il codice della composizione resta nel tag `formati-composti`.

L'ordine segue la regola di PLAN-2: **prima i documenti, poi si toglie ciò che non serve senza cambiare il
comportamento dei progetti con un solo formato, poi si cambia la presentazione, poi le viste.** Le dimensioni sono
relative (S piccola, M media, L grande).

## Decisioni del PO

- ADR-007, ADR-012, ADR-013, ADR-014 e ADR-015, riscritti per questo piano, accettati il 2026-11-27.

## Tappa 1 - Requisiti e documenti dei formati · M

Obiettivo: i requisiti e i documenti per gli autori descrivono il nuovo modello prima del codice (CLAUDE.md), riscritti
sul posto.

- Requisito 20: tolti la composizione per categoria (20.2) e i collegamenti tra formati (20.4); 20.1 parla di struttura
  e di descrizione del formato, non di ruoli; 20.3 riconosce un solo formato.
- Requisiti 3 e 4: la vista d'insieme è la vista della cartella del formato, con le opzioni per tipo; ogni cartella e
  ogni documento con elementi ha la sua vista; le raccolte sono le cartelle.
- Requisito 11: i filtri della descrizione del formato. Requisito 12: la forma di `visualspec.settings`.
- Requisito 18: i termini del formato tradotti dal dizionario del formato, il testo dell'autore come è scritto
  (ADR-012 D3).
- Requisito 21 e format-archcentric.md (sezione 1): sottocartelle in `requirements/`, `decisions/` e `plans/`
  (ADR-013 D3).
- Requisito 22 e format-openspec.md: stati con i nomi di OpenSpec (ADR-014 D6), viste dei contenitori (ADR-014 D7).
- I due model.md: contenitori, legami e relazioni al posto dei ruoli e delle categorie.

Verifica: nessun riferimento rimasto a categorie e ruoli in `spec/`; i documenti di `spec/` conformi al formato
architecture-centric (lo snapshot di `core` cambia solo per i documenti modificati, in un commit separato dal codice).

## Tappa 2 - Un formato per progetto · M

Obiettivo: un solo adattatore per progetto (ADR-012 D4). Per un progetto con un solo formato il comportamento non
cambia.

- Interfaccia: senza `categories` e `locate`; `claim` e `link` senza le categorie; `detect` con una sola certezza.
- `formats/compose.ts` diventa `formats/select.ts`: cartelle da elencare, `visualspec.settings` nella forma
  `{ "format": … }`, riconoscimento con le candidate. L'adattatore architecture-centric legge sempre requisiti, ADR
  e piani.
- Kit e pipeline: tolti i riferimenti per percorso verso altri formati e l'indice dei percorsi; la pipeline riceve un
  solo adattatore.
- Server: `/api/project` con il formato, le candidate e l'origine della scelta; `PUT /api/format`; elenco dei file
  con una sola radice; l'osservazione delle cartelle di tutti gli adattatori resta, per il riconoscimento.
- Client: la scelta propone formati, non combinazioni; l'intestazione mostra il formato del progetto; tolte le
  differenze per più formati attivi (tipo del formato sui nodi, formato nel dettaglio, più radici nell'elenco).
- Prove: tolti il progetto misto (`core/test/formats/mixed/`) e le prove sulle categorie; `e2e/formati.spec.ts`
  prova il progetto ambiguo (`openspec/` e `spec/requirements/` insieme), la scelta salvata, la riapertura, le
  impostazioni scritte a mano, anche non valide o nella vecchia forma, e l'avviso di un formato nuovo.

Verifica: risultati attesi di `spec/` cambiati solo per i campi del formato di `/api/project` e per `roots`; prove
di OpenSpec invariate; `SAFE_DOCS` e `OPENSPEC_DOCS` con gli stessi elementi, relazioni, viste e avvisi; misure non
peggiori di quelle della tappa 0 di PLAN-2.

## Tappa 3 - Struttura e descrizione del formato · L

Obiettivo: il protocollo e il client conoscono la struttura e la descrizione del formato, non più ruoli, stati e
attributi del formato architecture-centric (ADR-012 D2, D3). Le viste sono ancora quelle di oggi, e l'aspetto dei
progetti architecture-centric non cambia.

- Protocollo: la descrizione del formato (tipi con contenuti, legami, rappresentazioni e accento; tipi di relazione;
  stati con tono; attributi mostrati e filtrabili; testi degli avvisi del formato), in una lingua sola, chiesta dal
  client; la tavolozza degli accenti e i toni; nei nodi e nel dettaglio il tipo, la parte e il numero delle parti, lo
  stato del formato, gli attributi, come identificatori. Tolte le etichette nelle due lingue (`names` delle relazioni
  delta, etichette dei tipi del formato) e il titolo scritto come etichetta di una relazione delta.
  Tolti `ElementRole`, `RelationRole` (restano contenimento e citazione), `Status`, `Priority`, `superseded`,
  `ElementKind` e `FileKind`.
- Nucleo: ogni adattatore ha `describe(language)` e un dizionario dei suoi termini per lingua; l'adattatore architecture-centric dà lo stato effettivo (un ADR superato è
  superato) e la priorità come attributo filtrabile; l'adattatore OpenSpec dà i suoi stati con i suoi nomi (ADR-014
  D6). Le regole dei passi generici che oggi chiedono un ruolo chiedono la struttura: una parte segue il suo
  contenitore, un contenitore di parti ne mostra il numero.
- Client: forma del nodo dalla struttura, colore dall'accento, stato dal tono; la direzione predefinita del layout
  dalla struttura (ADR-007 D1), che la tappa 4 non deve più cambiare; il dettaglio mostra gli attributi della
  descrizione; i filtri per tipo, stato, attributi e tipo di relazione vengono dalla descrizione (tolti `KindOption` e
  le liste fisse); il testo degli avvisi del formato viene dalla descrizione, quello degli avvisi generici dal
  dizionario; al cambio di lingua si richiede la descrizione.
- Parametri delle viste: i filtri con gli identificatori del formato.

Verifica:
- schermate delle viste principali di `spec/` e del progetto OpenSpec di esempio uguali prima e dopo, tranne: la
  larghezza dei nodi, che viene dalla struttura (le parti 240 px, gli altri nodi 250); i nomi degli stati di OpenSpec;
  le icone dell'elenco dei file, una per i documenti di elementi con l'accento del loro tipo (Requisito 4); le opzioni
  della vista d'insieme, una per tipo (Requisito 3); il numero delle decisioni, che ogni contenitore di parti mostra,
  anche zero;
- prove end-to-end esistenti invariate, tranne gli identificatori nei parametri dei filtri;
- prove del client con un formato finto, descritto solo dai dati di prova, che si mostra, si filtra e dà i suoi avvisi
  senza voci nel dizionario;
- prove del nucleo sulle descrizioni dei due adattatori in ogni lingua, e sulle risposte senza testi del formato:
  identificatori per i termini del formato, testo dell'autore come è scritto.

## Tappa 4 - Viste dei contenitori · L

Obiettivo: le viste sono quelle dei contenitori, costruite dalla pipeline per ogni formato (ADR-012 D5).

- Nucleo: viste di cartella (`dir:<percorso>`), di documento (`doc:<percorso>`), di elemento e d'insieme (`all`), con
  le parti, i nodi esterni, la rappresentazione dal contenitore dichiarata nella descrizione e la vista aperta dal nodo
  che rappresenta (il documento delle relazioni). Tolti dall'interfaccia `views` e `represent`, e dagli adattatori i
  cataloghi delle viste; la cartella che è un elemento (`folder`) viene da `link`.
- Adattatore architecture-centric: sottocartelle in `requirements/`, `decisions/` e `plans/` (ADR-013 D3).
- Elenco dei file: una cartella o un documento si seleziona e apre la sua vista; tolte le raccolte in cima, resta la
  vista d'insieme con le opzioni per tipo.
- Prove: un progetto architecture-centric di esempio con ADR in sottocartelle; le viste delle cartelle di `spec/`
  (`dir:requirements`, `dir:decisions`, `dir:plans`) con gli stessi nodi delle raccolte di prima; le viste delle
  change di OpenSpec con gli stessi nodi di prima, e quelle delle delta con gli stessi requisiti, con la change esterna
  e senza la capability (ADR-014 D7); e2e per la vista di una cartella dall'elenco dei file.

Verifica: le viste degli elementi e la vista d'insieme di `spec/` uguali a prima, con il loro layout salvato; le viste
delle raccolte sostituite da quelle delle cartelle; `OPENSPEC_DOCS` con ogni vista, documento e dettaglio, e il
confronto nodo per nodo delle viste di prima con quelle dei contenitori; misure non peggiori di quelle della tappa 0
di PLAN-2.

## Tappa 5 - Chiusura · S

- Requisiti 3, 4, 11, 12, 18, 20, 21 e 22 a 🟢 implementato; PLAN-3 a 🟢.
- CLAUDE.md e i due README: un formato per progetto, la descrizione del formato, le viste dei contenitori, la nuova
  forma di `visualspec.settings`.
- La versione resta `0.2.0`, la prima pubblicata, come in PLAN-2 tappa 6.

## Rischi principali

- **Togliere troppo.** La composizione ha portato anche cose utili a un solo formato (riconoscimento dal contenuto,
  osservazione delle cartelle dei formati, impostazioni scritte a mano): restano, e le prove della tappa 2 le
  coprono.
- **Una descrizione che ricalca il formato architecture-centric.** La mitiga il formato finto della tappa 3, diverso
  da entrambi.
- **Viste generiche meno adatte di quelle scritte per un formato.** Le viste dichiarate da OpenSpec sono nate dalla
  prova sul progetto reale (PLAN-2 tappa 5). La tappa 4 le confronta nodo per nodo con le viste dei contenitori, sul
  progetto di esempio e su quello reale.
- **Testi del formato fuori dal dizionario del client.** Il compilatore deve controllare che il dizionario di ogni
  formato abbia ogni termine in ogni lingua, come oggi quello del client (Requisito 18).

## Regole comuni a ogni tappa

- Test unitari per ogni regola nuova, e almeno un percorso end-to-end per ogni funzione visibile all'utente.
- `npm run lint`, `npm run typecheck`, `npm test` e `npm run test:e2e` verdi prima di chiudere la tappa.
- Le modifiche ai documenti di `spec/` e quelle al codice in commit separati, così le differenze dello snapshot sono
  attribuibili.
- I documenti di `spec/` restano conformi al formato architecture-centric: sono anche casi di prova.
