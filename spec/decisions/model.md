# Struttura dei componenti

Questo documento descrive i componenti dell'applicazione così come sono nel codice: quali girano nel server, quali
nel browser, come comunicano e come il nucleo legge formati di documentazione diversi. Deriva dagli ADR di questa
cartella, in particolare ADR-002 (server locale e browser), ADR-005 (TypeScript, Node, Angular), ADR-006 (lettura dei
documenti nel server), ADR-010 (struttura del repository), ADR-012 (formati di documentazione), ADR-013 e ADR-014 (i
formati architecture-centric e OpenSpec) e ADR-015 (struttura del nucleo), e usa il vocabolario del
[modello concettuale](../requirements/model.md). La prosa fa fede; i diagrammi la illustrano. Mermaid non ha un
diagramma dei componenti UML: i diagrammi usano quello delle classi, con lo stereotipo `component` per i componenti e
i namespace per i luoghi in cui girano.

## 1. Visione d'insieme

L'applicazione è un processo Node, avviato con il comando `visualspec`, che ascolta solo su 127.0.0.1, e una scheda
del browser che lo usa (ADR-002 D1). I componenti stanno in tre luoghi:

- **il disco**: la cartella del progetto aperto, con i documenti del suo formato (la cartella delle specifiche del
  formato architecture-centric, `openspec/` per OpenSpec), i file di diagramma, il file di layout `visualspec.layout`
  e, se l'utente ha scelto il formato, il file delle impostazioni `visualspec.settings`. Solo il server la legge e la
  scrive;
- **il server**: legge i documenti, li interpreta con il nucleo e tiene in memoria il progetto risolto; risponde
  all'API JSON, avvisa le schede dei cambiamenti e serve i file del client e di archyne;
- **il browser**: il client Angular, che mostra l'elenco dei file, le viste grafiche, la vista documento e i
  pannelli. Dentro la stessa pagina girano anche il worker del layout automatico (ELK) e, quando si modifica un
  diagramma, archyne in un iframe.

Il server e il client comunicano in quattro modi, tutti sulla stessa origine e con lo stesso token di sessione
(ADR-002 D3):

- **API JSON** su HTTP (`/api/...`): il client chiede progetto, file, viste, documenti, elementi e ricerche, e invia
  le modifiche del layout e dei diagrammi;
- **notifiche** su WebSocket (`/api/events`, ADR-008): il server avvisa quando i documenti o il layout cambiano, e
  il client richiede solo ciò che mostra;
- **file statici**: il client compilato e l'applicazione di archyne (`/archyne/`);
- archyne nel browser parla solo con il client, con messaggi `postMessage` (ADR-004 D2); il worker di ELK riceve
  il grafo da disporre e restituisce le posizioni (ADR-007).

I tipi delle risposte sono nel pacchetto `@visualspec/protocol`, condiviso dai due lati e fatto solo di tipi. Il
nucleo `@visualspec/core` gira solo nel server: il client non lo importa e non legge mai markdown (ADR-006 D1).

```mermaid
classDiagram
  direction LR
  namespace Disco {
    class CartellaSpecifiche["Cartella del progetto"] {
      <<data>>
      documenti markdown
      file .mermaid
      visualspec.layout
      visualspec.settings
    }
  }
  namespace Server {
    class ServerNode["Server (processo Node)"] {
      <<component>>
      CLI
      HTTP e sicurezza
      API JSON
      notifiche
      progetto aperto
    }
    class Nucleo["Nucleo (@visualspec/core)"] {
      <<component>>
      adattatori dei formati
      pipeline generica
      HTML
      layout
    }
  }
  namespace Browser {
    class Client["Client Angular"] {
      <<component>>
      elenco dei file
      viste grafiche
      vista documento
      pannelli
    }
    class WorkerELK["Worker del layout (ELK)"] {
      <<component>>
    }
    class Archyne["archyne (iframe)"] {
      <<component>>
    }
  }
  class Protocollo["Protocollo (@visualspec/protocol)"] {
    <<interface>>
    tipi delle risposte
  }

  ServerNode ..> CartellaSpecifiche : legge, osserva, scrive
  ServerNode ..> Nucleo : testi dei documenti
  Client ..> ServerNode : API JSON (HTTP)
  ServerNode ..> Client : notifiche (WebSocket)
  ServerNode ..> Client : file statici
  ServerNode ..> Archyne : file statici
  Client ..> WorkerELK : grafo da disporre
  Client ..> Archyne : postMessage
  ServerNode ..> Protocollo
  Client ..> Protocollo
%% graph:positions {"Disco":{"x":132,"y":408,"w":212,"h":163},"Server":{"x":-105,"y":88,"w":665,"h":242},"Browser":{"x":516,"y":-240,"w":448,"h":351},"CartellaSpecifiche":{"x":16,"y":40},"ServerNode":{"x":321,"y":50},"Client":{"x":60,"y":168},"WorkerELK":{"x":24,"y":46},"Archyne":{"x":240,"y":46},"Protocollo":{"x":43,"y":-264},"Nucleo":{"x":21,"y":50}}
%% graph:waypoints {"ServerNode>Archyne":[[917,213]]}
```

## 2. Componenti del server

Il server è il pacchetto pubblicato `visualspec` (ADR-009), che include il nucleo in un solo file. È diviso così:

- **CLI** (`cli/`): legge gli argomenti, apre la cartella indicata (se c'è), avvia il server e stampa l'indirizzo
  con il token di sessione.
- **Server HTTP** (`http/server.ts`): ascolta su 127.0.0.1, serve il client e archyne, passa le richieste `/api/`
  all'API e accetta il WebSocket delle notifiche. Ogni richiesta passa prima dai **controlli di sicurezza**
  (`http/security.ts`): Host e Origin del server stesso, token in un cookie `HttpOnly` per porta (ADR-002 D3).
- **API JSON** (`http/api.ts`, con `http/options.ts` per le opzioni delle viste): `/api/project` (apertura e
  chiusura del progetto, Requisito 7), `/api/format` (scelta del formato, Requisito 20.3), `/api/folders`
  (selettore delle cartelle), `/api/files`, `/api/view`,
  `/api/document`, `/api/element`, `/api/search`, `/api/layout` e `/api/layout/orphans` (ADR-001), `/api/diagram`
  (ADR-004 D3), `/api/health`. Non contiene logica del dominio: traduce le richieste in chiamate al progetto aperto
  e al nucleo.
- **Notifiche** (`http/events.ts`): il WebSocket `/api/events`, con gli stessi controlli dell'API, che manda alle
  schede i cambiamenti del progetto e del layout con un numero di revisione (ADR-008).
- **Progetto aperto** (`project/project.ts`): tiene in memoria i testi dei documenti e il progetto risolto dal
  nucleo, applica subito le modifiche del layout e le scrive poco dopo, scrive i diagrammi controllando il testo di
  partenza, e rilegge i soli file cambiati quando la cartella cambia. Legge `visualspec.settings`, tiene il
  formato del progetto (o lo stato "formato da scegliere") e scrive la scelta dell'utente. Il cambio di
  progetto e l'avvio dell'osservazione sono in `http/live.ts`.
- **Osservazione della cartella** (`project/watch.ts`): chokidar segnala i cambiamenti della cartella delle
  specifiche e delle cartelle dei formati, anche se compaiono dopo, e quelli di `visualspec.layout` e
  `visualspec.settings` nella cartella del repository (ADR-001 D1), raggruppati dopo un breve silenzio (ADR-008
  D1).
- **File system** (`project/fs.ts`, `project/folders.ts`): l'unico punto che tocca il disco. Elenca e legge i file
  del progetto senza uscire dalla sua cartella; il selettore delle cartelle restituisce solo nomi di sottocartelle
  (ADR-002 D2).
- **Nucleo** (`@visualspec/core`): TypeScript senza API di Node né del DOM, che riceve testi e restituisce dati
  (ADR-005 D1, ADR-006). Legge ogni formato con un adattatore e passa il risultato a una pipeline che non conosce
  nessun formato: è descritto nella sezione 3. Accanto ai suoi passi ci sono:
  - `markdown.ts`: l'unica configurazione di markdown-it, usata sia per il modello sia per l'HTML;
  - `render/`: HTML dei documenti, con i riferimenti come link e i diagrammi come segnaposto numerati;
  - `layout/`: lettura e scrittura di `visualspec.layout` e ricerca delle voci orfane (ADR-001);
  - `diagrams.ts`: i blocchi di diagramma di un documento e la loro sostituzione sicura (ADR-004 D3).

Il progetto aperto sa qual è il suo formato: lo rilegge dal file delle impostazioni se c'è, altrimenti lo riconosce
all'apertura, e ripete il riconoscimento quando cambia l'elenco dei file. Con un riconoscimento ambiguo apre il
progetto senza leggerlo, nello stato "formato da scegliere", finché l'utente non sceglie (sezione 3.6). L'osservazione
della cartella segue le cartelle di tutti gli adattatori, perché il riconoscimento le guarda tutte, e il file delle
impostazioni, e riconosce le proprie scritture
dal contenuto, come per il layout (ADR-008).

```mermaid
classDiagram
  namespace Server {
    class CLI["CLI (cli/)"] {
      <<component>>
    }
    class ServerHTTP["Server HTTP (http/server.ts)"] {
      <<component>>
      file statici del client
      archyne in /archyne/
    }
    class Sicurezza["Controlli di sicurezza (http/security.ts)"] {
      <<component>>
      Host, Origin, token
    }
    class API["API JSON (http/api.ts)"] {
      <<component>>
      /api/project, /api/folders
      /api/files, /api/view
      /api/document, /api/element
      /api/search, /api/layout
      /api/diagram
    }
    class Progetto["Progetto aperto (project/project.ts)"] {
      <<component>>
      testi in memoria
      progetto risolto
      modifiche del layout
      scrittura dei diagrammi
    }
    class FileSystem["File system (project/fs.ts, folders.ts)"] {
      <<component>>
    }
    class Notifiche["Notifiche (http/events.ts)"] {
      <<component>>
      WebSocket /api/events
    }
  }
  namespace Nucleo {
    class Markdown["markdown.ts"] {
      <<component>>
      markdown-it
    }
    class Pipeline["pipeline/"] {
      <<component>>
      lettura, risoluzione, viste
      file, dettaglio, ricerca
    }
    class Formati["formats/"] {
      <<component>>
      composizione
      adattatori
    }
    class HTML["render/"] {
      <<component>>
    }
    class Layout["layout/"] {
      <<component>>
    }
    class Diagrammi["diagrams.ts"] {
      <<component>>
    }
  }
  class Osservazione["Osservazione (project/watch.ts)"] {
    <<component>>
    chokidar
  }

  CLI ..> ServerHTTP : avvia
  ServerHTTP ..> Sicurezza : ogni richiesta
  ServerHTTP ..> API
  ServerHTTP ..> Notifiche
  API ..> Progetto
  Osservazione ..> Progetto : file cambiati
  Progetto ..> Notifiche : cambiamenti
  Progetto ..> FileSystem
  API ..> FileSystem : selettore delle cartelle
  Progetto ..> Pipeline : testi, impostazioni
  Progetto ..> Layout
  Progetto ..> Diagrammi
  API ..> Pipeline
  API ..> HTML
  Pipeline ..> Formati
  HTML ..> Formati : riferimenti
  Formati ..> Markdown
  HTML ..> Markdown
  Diagrammi ..> Markdown
```

## 3. Il nucleo: formati e pipeline

Il nucleo legge più formati di documentazione: il formato architecture-centric di [format-archcentric.md](../format-archcentric.md) e
OpenSpec, uno per progetto (Requisito 20). Tutta la conoscenza di un formato sta in un solo oggetto, il suo
**adattatore**. I passi che leggono, risolvono e proiettano il progetto sono **generici**: non sanno che cosa sia un
ADR o una capability, conoscono solo la struttura comune (cartelle, documenti, elementi, legami, relazioni) e la
descrizione del formato, e quando serve una regola del formato la chiedono all'adattatore (ADR-012 D2, D3; ADR-015
D2). Un formato nuovo è un adattatore nuovo, senza toccare i passi né il client.

### 3.1 Glossario

I termini del [modello concettuale](../requirements/model.md) (cartella, documento, elemento, legame, riferimento,
relazione, vista, layout, avviso) valgono anche qui. Questi sono i termini della struttura del nucleo:

- **Nucleo** (`packages/core`): la libreria che legge i documenti e calcola ciò che il client mostra. Funzioni pure,
  senza file system né browser. Il server la chiama; il client non la vede.
- **Protocollo** (`packages/protocol`): i tipi delle risposte JSON tra server e client. Solo tipi, niente codice.
- **Formato**: un modo di scrivere la documentazione, cioè dove stanno i file e come si scrivono titoli,
  identificatori e riferimenti. Nel formato architecture-centric un requisito è `## Requisito 4.3` in
  `requirements/REQ-4-*.md` e si cita come `Req-4.3`; in OpenSpec è `### Requirement: User login` in
  `openspec/specs/auth/spec.md`.
- **Adattatore** (`FormatAdapter`): il codice che conosce un formato. È un oggetto con alcune funzioni pure, una per
  ogni domanda che la pipeline gli fa (sezione 3.4); un esempio del pattern *strategy*. Ce n'è uno per formato, e un
  progetto ne usa uno solo.
- **Riconoscimento**: l'adattatore guarda i percorsi e, se servono, pochi file, e dice se il progetto è di certo nel
  suo formato (**certo**), se è possibile (**possibile**) o niente (ADR-012 D4).
- **Formato del progetto**: l'adattatore che legge il progetto, scelto dalle impostazioni o dal riconoscimento
  (sezione 3.6).
- **Rivendicare un file** (`claim`): l'adattatore dice "questo file è mio, ed è di questo tipo" (ad esempio "file di
  ADR numero 4"). Un file markdown che l'adattatore non rivendica è un documento qualsiasi.
- **Impostazioni** (`visualspec.settings`): il file JSON in cui si salva il formato scelto dall'utente,
  `{ "format": "openspec" }`. Esiste solo se l'utente ha scelto; prevale sul riconoscimento.
- **Descrizione del formato** (`FormatDescription`): ciò che l'adattatore dice del formato alla presentazione, nella
  lingua chiesta (ADR-012 D3): i tipi di elemento, con cosa contengono, con quale legame, quali elementi esterni si
  mostrano sul loro contenitore e l'accento; i tipi di relazione con l'accento; gli stati con il tono; gli attributi
  mostrati e filtrabili; i testi degli avvisi del formato. Le etichette vengono dal **dizionario del formato**, uno per
  lingua.
- **Termini del formato e testo dell'autore**: nei dati i termini del formato (tipi, stati, tipi di relazione,
  attributi riconosciuti) sono identificatori inglesi (`requirement`, `proposed`, `depends-on`), che il client mostra
  con le etichette della descrizione; il testo dell'autore (titoli, testo, attributi e tipi non riconosciuti) viaggia
  come è scritto.
- **Modello** (`model/`): i tipi di dato comuni a tutti i formati (elemento, relazione, documento, progetto,
  descrizione del formato). È la forma in codice del modello concettuale, e il linguaggio con cui l'adattatore
  consegna i risultati alla pipeline.
- **Kit di lettura** (`kit/`): la cassetta degli attrezzi degli adattatori, con le funzioni che servono a quasi tutti
  i formati: la struttura di un documento (titoli e livelli), i blocchi di attributi `- **Nome:** valore`, le sezioni
  per nome, i link, il testo semplice di una riga, le forme delle decisioni. Non sa nulla di nessun formato.
- **Pipeline** (`pipeline/`): i passi generici, sempre nello stesso ordine: **leggere** i documenti, **risolvere** i
  riferimenti, **proiettare** su una vista; più l'elenco dei file, il dettaglio di un elemento e la ricerca.
- **Tipo** (`type`): il tipo di un elemento, uno di quelli della descrizione del formato (`requirement`, `adr`,
  `capability`, `change`, ...). Decide cosa l'elemento può contenere, e l'accento con cui si disegna.
- **Legame**: come un elemento sta nel suo contenitore, **autonomo** o **parte**, secondo il tipo del contenitore. Un
  elemento con parti mostra il loro numero; una parte segue il suo contenitore nei filtri e, fuori dalle viste in cui
  il contenitore è interno, è rappresentata da lui.
- **Accento** e **tono**: il vocabolario chiuso dell'aspetto. L'accento è il colore di un tipo di elemento o di
  relazione, scelto dalla descrizione in una tavolozza; il tono di uno stato (`proposed`, `accepted`, `in-progress`,
  `done`, `rejected`, `deprecated`, `superseded`) ne decide il colore e se il nodo appare spento.
- **Intestazione**: il testo in testa al nodo, con cui l'elemento si riconosce e si cita (Requisito 3.1): `Req-4.3`,
  `ADR-004`, `D2` nel formato architecture-centric; il nome breve in OpenSpec.
- **Contenitore** (`parent`): l'elemento che ne contiene un altro: il padre di un requisito, l'ADR di una decisione,
  la capability di un requisito di OpenSpec, la change di una decisione di design. Da lui vengono i contenimenti nelle
  viste, i figli nel dettaglio e i sottoalberi dei riferimenti come `Req-N.*`. Un elemento può anche essere una
  cartella (`folder`): la capability e la change di OpenSpec.
- **Contenuto di un documento** (`DocumentContent`) e **contenuto del progetto** (`ProjectContent`): il risultato
  della lettura, cioè gli elementi con i loro riferimenti grezzi e gli avvisi. Il **progetto risolto**
  (`ResolvedProject`) aggiunge le relazioni e i riferimenti non risolti.
- **Viste dei contenitori**: la vista d'insieme (`all`), quella di ogni cartella con elementi (`dir:<percorso>`), di
  ogni documento con più elementi o con relazioni (`doc:<percorso>`) e di ogni elemento. Le costruisce la pipeline
  dalla struttura, uguali in ogni formato (ADR-012 D5).

### 3.2 Le cartelle del nucleo

Il nucleo è diviso per responsabilità, e i confini tra le cartelle sono controllati da ESLint (ADR-015 D5):

| Cartella | Contiene | Può usare |
|---|---|---|
| `model/` | i tipi generici: `Element`, `Relation`, `FileClaim`, `DocumentContent`, `ProjectContent`, `ResolvedProject`, `FormatDescription` | solo il protocollo |
| `kit/` | la lettura comune sui token di markdown-it | `model/` |
| `formats/adapter.ts` | l'interfaccia `FormatAdapter` e i tipi che usa | `model/`, `kit/` |
| `formats/select.ts` | cartelle da elencare, impostazioni, riconoscimento: la scelta dell'adattatore del progetto | `model/`, i formati |
| `formats/index.ts` | l'elenco degli adattatori, nell'ordine in cui si propongono all'utente | i formati |
| `formats/architecture-centric/`, `formats/openspec/` | un adattatore ciascuna, con il suo dizionario | `model/`, `kit/`, `formats/adapter.ts` |
| `pipeline/` | i passi generici, comprese le viste dei contenitori | `model/`, `kit/`, `formats/adapter.ts`, `select.ts`, `index.ts` |
| `render/`, `layout/` | HTML dei documenti, file di layout | come `pipeline/` |

La regola che conta: la parte generica (`pipeline/`, `render/`, `layout/`) raggiunge un formato solo attraverso
l'interfaccia, e un formato non conosce né gli altri formati né la pipeline. Tutte le cartelle possono usare i moduli
comuni `markdown.ts`, `html.ts` e `diagrams.ts`.

```mermaid
flowchart TB
  subgraph core["packages/core/src"]
    pipeline["pipeline/<br/>read · resolve · project · files · detail · search"]
    render["render/ · layout/"]
    adapterI["formats/adapter.ts<br/>interfaccia FormatAdapter"]
    select["formats/select.ts<br/>impostazioni · riconoscimento"]
    index["formats/index.ts<br/>elenco degli adattatori"]
    ac["formats/architecture-centric/"]
    os["formats/openspec/"]
    kit["kit/<br/>titoli · attributi · sezioni · link · testo"]
    model["model/<br/>Element · Relation · DocumentContent ·<br/>ProjectContent · ResolvedProject ·<br/>FormatDescription"]
  end
  pipeline --> select
  pipeline --> index
  pipeline --> adapterI
  render --> adapterI
  select --> index
  index --> ac
  index --> os
  ac -. "implementa" .-> adapterI
  os -. "implementa" .-> adapterI
  ac --> kit
  os --> kit
  kit --> model
  pipeline --> model
  render --> model
  adapterI --> model
```

### 3.3 Il modello

Un **elemento** ha i campi che servono a tutti i formati: identificatore, tipo, intestazione, titolo (o inizio del
testo, se non ha titolo), posizione nel file, testo, attributi, riferimenti grezzi, e, se il formato li prevede,
stato, avanzamento, contenitore, cartella e sezioni. Lo stato è lo stato effettivo, con le regole del formato già
applicate (un ADR superato da un altro ha lo stato `superseded`). Gli attributi riconosciuti hanno un identificatore e
il valore riconosciuto (la priorità `high`); gli altri il nome e il valore scritti. Un adattatore può aggiungere campi
propri: l'elemento del formato architecture-centric ha anche il tipo interno e il numero. La pipeline usa solo i campi
del modello, e i campi propri non arrivano al client (ADR-015 D4).

Una **relazione** ha origine, destinazione, specie (contenimento, citazione o tipizzata), tipo e i punti dei
documenti in cui è scritta. Il tipo di una relazione tipizzata è uno di quelli della descrizione, oppure, per un nome
che il formato non riconosce, il nome scritto; il tipo è anche nella chiave dei collegamenti del layout.

```mermaid
classDiagram
  direction LR
  class FormatAdapter {
    <<interface>>
    id
    root(cartella delle specifiche) cartella
    detect(input) certezza
    describe(lingua) FormatDescription
    claim(percorso) FileClaim
    read(file, struttura) DocumentContent
    link(documenti) FormatContent
    references(documento, progetto) ReferenceScanner
    identifiers(testo) identificatori
    relation(attributo, elemento) AttributeRelation
    resolve(contenuto, relazioni) FormatResolution
  }
  class FormatDescription {
    name
    types
    relationTypes
    statuses
    attributes
    warnings
  }
  class architectureCentric {
    <<adattatore>>
    Req-N, ADR-NNN, PLAN-N
  }
  class openspec {
    <<adattatore>>
    cap:, change:
  }
  class Element {
    id
    type
    header
    title, summary
    path, line
    text
    attributes
    references
    status
    progress
    parent
    folder
    sections
  }
  class Relation {
    from
    to
    kind
    type
    sources
  }
  class DocumentContent {
    path
    title
    elements
    warnings
  }
  class ProjectContent {
    files
    documents
    elements
    warnings
  }
  class ResolvedProject {
    elements
    relations
    unresolved
    children
  }
  FormatAdapter <|.. architectureCentric : implementa
  FormatAdapter <|.. openspec : implementa
  FormatAdapter ..> FormatDescription : descrive
  architectureCentric ..> Element : crea
  openspec ..> Element : crea
  DocumentContent "1" o-- "*" Element
  ProjectContent "1" o-- "*" DocumentContent
  ResolvedProject "1" --> "1" ProjectContent
  ResolvedProject "1" o-- "*" Relation
```

### 3.4 L'interfaccia di un adattatore

Ogni metodo è una domanda che la pipeline fa al formato (ADR-015 D4):

- `root`: la cartella dei suoi documenti (la cartella delle specifiche per il formato architecture-centric,
  `openspec/` per OpenSpec);
- `detect`: quanto è certo che il progetto sia nel suo formato. Riceve i percorsi della sua cartella e, per i pochi
  file che gli servono, la loro struttura, che la lettura riusa;
- `describe`: la descrizione del formato nella lingua chiesta, dal dizionario del formato. Non dipende dal progetto;
- `claim`: se un file è suo, con il tipo di documento e i dati che servono a leggerlo (ad esempio il numero nel nome
  del file);
- `read`: legge un documento dalla struttura che il kit ne ricava, e produce elementi, riferimenti grezzi e avvisi.
  Ogni elemento esce con tipo e intestazione. Un errore imprevisto diventa un avviso, e il documento resta senza
  elementi (Requisito 14);
- `link`: i controlli e i legami tra i documenti che il formato ha rivendicato: duplicati (vale il primo),
  contenitori, cartelle che sono elementi, avvisi di assenza;
- `references`: come si riconoscono i riferimenti in un documento, riga per riga: gli identificatori nel testo e la
  destinazione dei link. Lo usano sia la lettura sia l'HTML della vista documento, così ciò che si mostra come
  riferimento è ciò che è stato letto come tale (ADR-006 D1). Riceve il progetto letto, perché l'ancora di un link
  può indicare un elemento di un altro documento;
- `identifiers`: gli identificatori di elementi in un testo cercato, anche scritti in forma libera (`adr 4`);
- `relation`: la relazione scritta in un attributo di un elemento (citazione o tipo), e se un riferimento a un
  sottoalbero vi si espande;
- `resolve`: le regole di risoluzione proprie del formato, come lo stato degli ADR superati.

Le regole generiche, uguali per tutti i formati, restano nella pipeline: l'espansione di un sottoalbero nei suoi
elementi contenuti, i contenimenti tra un elemento e il suo contenitore, le viste dei contenitori con i loro elementi
interni ed esterni, una parte esterna rappresentata dal suo contenitore, la rappresentazione dal contenitore che la
descrizione chiede per un tipo, i filtri per tipo, stato, attributi e tipo di relazione.

La tabella mostra, per ogni domanda, un esempio di ciò che passa tra la pipeline e i due adattatori. Gli oggetti sono
semplificati: i campi propri di un formato (come `number` o `change`) li legge solo il suo adattatore, che li riceve
indietro con il file o l'elemento.

| Scambio | Architecture-centric | OpenSpec |
|---|---|---|
| `root(specRoot)`: la cartella dei documenti | `'spec'` | `'openspec'` |
| `detect`: percorsi e struttura di pochi file → certezza | `REQ-4-viste.md` → `'certo'`; solo un `0004-x.md` senza blocco di attributi → `'possibile'` | `specs/` o `changes/` presenti → `'certo'` |
| `describe('en')`: la descrizione | `{ types: [{ id: 'requirement', label: 'requirement', contains: [{ type: 'requirement', bond: 'autonomous' }], accent: 'blue' }, { id: 'adr', label: 'ADR', contains: [{ type: 'decision', bond: 'part' }] }, …], statuses: [{ id: 'proposed', label: 'proposed', tone: 'proposed' }, …] }` | `{ types: [{ id: 'change', label: 'change', contains: [{ type: 'design-decision', bond: 'part' }], represent: ['requirement'] }, …], relationTypes: [{ id: 'adds', label: 'Adds' }, …], statuses: [{ id: 'current', label: 'current', tone: 'done' }, …] }` |
| `claim`: percorso relativo → tipo di documento | `decisions/sicurezza/ADR-004-diagrammi.md` → `{ kind: 'adr-file', number: [4] }` | `changes/add-2fa/specs/auth/user-auth/spec.md` → `{ type: 'delta', capability: 'auth/user-auth', change: { name: 'add-2fa', archived: false } }` |
| `read`: struttura del documento → elementi | `{ id: 'ADR-004', type: 'adr', header: 'ADR-004', status: 'accepted' }` e le decisioni `{ id: 'ADR-004/D2', type: 'decision', parent: 'ADR-004' }` | dalla proposta `{ id: 'change:add-2fa', type: 'change', header: 'add-2fa', title: 'Add two-factor authentication' }`; da una delta nessun elemento, solo le operazioni (`ADDED`, `MODIFIED` …) nei campi propri del documento |
| `read`: riferimenti grezzi | `{ form: 'text', target: 'Req-4.3', subtree: false }` nell'attributo `Soddisfa`; `{ form: 'text', target: 'Req-4.*', subtree: true }` | `{ form: 'link', target: 'cap:auth/user-auth#user-login' }` da un link alla spec con l'ancora |
| `link`: documenti del formato → elementi legati, avvisi | duplicati (vale il primo), padre di `Req-4.3` = `Req-4`, avviso se mancano i requisiti | `folder` della change e della capability; stato e avanzamento della change da `tasks.md`; le delta diventano legami strutturali della change: `{ form: 'structure', target: 'cap:auth/user-auth#user-login', path: '…/specs/auth/user-auth/spec.md', relation: 'modifies', label: 'User login' }`; nel requisito `proposals: [{ from: 'change:add-2fa', path: '…/spec.md' }]` |
| `references(documento, progetto)`: come si riconoscono i riferimenti riga per riga | `ADR-004 D2` nel testo → `ADR-004/D2`; un link `../decisions/ADR-004-x.md#d2` → `ADR-004/D2` | niente identificatori nel testo; un link `../../specs/auth/user-auth/spec.md#user-login` → `cap:auth/user-auth#user-login` se l'ancora è un requisito, altrimenti la capability |
| `relation(attributo, elemento)` | `'Soddisfa'` → `{ type: 'satisfies', subtrees: true }`; `'Ispirato da'` → `{ type: 'ispirato-da', label: 'Ispirato da' }` | ogni attributo → citazione (OpenSpec non ha attributi) |
| `identifiers(testo cercato)` | `'adr 4'` → `['ADR-004']` | `[]`: la ricerca trova gli elementi dall'intestazione |
| `resolve`: regole proprie sulle relazioni risolte | `ADR-002` con `Sostituito da: ADR-009` → stato `superseded` | niente |

In uscita dalla pipeline i risultati non hanno più niente del formato che la descrizione non spieghi: una `Relation`
come `{ from: 'change:add-2fa', to: 'cap:auth/user-auth#user-login', kind: 'typed', type: 'modifies' }` diventa, nella
vista della change, il collegamento `change:add-2fa>modifies>cap:auth/user-auth` con il numero dei requisiti, che il
client disegna con l'accento e l'etichetta che la descrizione dà a `modifies`.

### 3.5 I due formati

**Architecture-centric** (ADR-013, [format-archcentric.md](../format-archcentric.md)). Rivendica `requirements.md`, i file
`REQ-N-*.md` di `requirements/`, `decisions.md`, gli ADR di `decisions/` e i file `PLAN-N-*.md` di `plans/`, anche in
sottocartelle, con i sinonimi delle cartelle. I suoi tipi sono `requirement` (che contiene requisiti autonomi), `adr`
(che contiene `decision` come parti), `decision` e `plan`; l'intestazione è l'identificatore. Nelle viste in cui un
piano è interno, i requisiti di un sottoalbero `Req-N.*` si mostrano su `Req-N`.

**OpenSpec** (ADR-014). Rivendica i file sotto `openspec/`, o del progetto stesso se lo si apre da quella cartella.
Le capability (`cap:<percorso>`, la cartella `specs/<percorso>/`) contengono i loro requisiti autonomi
(`cap:<percorso>#<nome>`); gli scenari sono testo del requisito. Le change (`change:<nome>`, la loro cartella, lo
stesso identificatore in corso e in archivio) contengono le decisioni del loro `design.md` come parti e mostrano
l'avanzamento di `tasks.md`; le sezioni delta delle change in corso diventano relazioni tipizzate (`adds`,
`modifies`, `removes`, `renames`). Lo stato si ricava da dove stanno i file, con i nomi di OpenSpec. Nelle viste in
cui una change è interna un requisito esterno è rappresentato dalla sua capability.

| Tipo | Formato | Contiene | Identificatore |
|---|---|---|---|
| `requirement` | architecture-centric | requisiti, autonomi | `Req-N`, `Req-N.x` |
| `adr` | architecture-centric | decisioni, come parti | `ADR-NNN` |
| `decision` | architecture-centric | niente | `ADR-NNN/Dn` |
| `plan` | architecture-centric | niente | `PLAN-N` |
| `capability` | OpenSpec | requisiti, autonomi | `cap:<percorso>` |
| `requirement` | OpenSpec | niente | `cap:<percorso>#<nome>` |
| `change` | OpenSpec | decisioni di design, come parti | `change:<nome>` |
| `design-decision` | OpenSpec | niente | `change:<nome>/Dn` |

Un requisito padre del formato architecture-centric (`Req-4`) è a sua volta un requisito, con un suo testo, una
priorità e uno stato, e si cita e si soddisfa come i suoi figli: è un gruppo perché il suo tipo contiene requisiti.
Una capability di OpenSpec è un gruppo allo stesso modo, anche se non è una richiesta sul sistema ma ne raccoglie i
requisiti sotto uno scopo. Un ADR e una change sono contenitori di parti: le loro decisioni non hanno senso fuori da
loro. La presentazione non distingue questi casi per nome: le bastano i legami.

### 3.6 La scelta del formato

All'apertura di un progetto il nucleo decide quale adattatore lo legge (ADR-012 D4):

1. se `visualspec.settings` indica un formato, vale quello; un formato sconosciuto, o un file che non si legge,
   produce un avviso e vale il riconoscimento;
2. altrimenti ogni adattatore si valuta: le candidate sono quelle certe o, se non ce ne sono, quelle possibili. Con
   una candidata, quella è il formato del progetto, senza domande e senza scrivere niente;
3. con più candidate il server apre il progetto senza leggerlo e `/api/project` propone le candidate. Il client le
   mostra all'utente, e la scelta si salva in `visualspec.settings`;
4. senza candidate vale il primo adattatore (architecture-centric).

Il server elenca e osserva la cartella delle specifiche e le cartelle di tutti gli adattatori (`openspec/`), perché il
riconoscimento le guarda tutte; l'elenco dei file mostra solo quella del formato del progetto.

Il formato del progetto si vede nell'interfaccia, con il comando per cambiarlo. Il riconoscimento si ripete quando
cambia l'elenco dei file: una candidata nuova non sostituisce il formato in uso, ma produce un avviso con il comando
per scegliere.

```mermaid
flowchart TB
  apertura(["Apertura del progetto"])
  impostazioni{"visualspec.settings<br>indica un formato?"}
  attivo["Formato del progetto"]
  detect["Ogni adattatore: detect<br>certo / possibile / niente"]
  candidate{"Candidate:<br>le certe, altrimenti<br>le possibili"}
  primo["Il primo adattatore"]
  scegliere["Stato 'formato da scegliere':<br>il client chiede all'utente"]
  salva["Scelta salvata in visualspec.settings"]

  apertura --> impostazioni
  impostazioni -->|"sì"| attivo
  impostazioni -->|"no"| detect
  detect --> candidate
  candidate -->|"una"| attivo
  candidate -->|"nessuna"| primo
  primo --> attivo
  candidate -->|"più di una"| scegliere
  scegliere --> salva
  salva --> attivo
```

### 3.7 La lettura di un progetto

Il percorso è sempre lo stesso: lettura, risoluzione, proiezione. I passi generici chiedono all'adattatore del
progetto nei punti in cui serve una regola di formato; il server tiene in memoria il progetto risolto e calcola da lì
viste, elenco dei file, dettaglio e ricerca a ogni richiesta.

```mermaid
sequenceDiagram
  participant S as server
  participant P as pipeline
  participant C as scelta
  participant A as adattatore
  participant K as kit
  S->>P: readProject(file e testi, impostazioni)
  P->>C: formato del progetto
  C->>A: detect(percorsi, pochi testi)
  A-->>C: certo / possibile
  C-->>P: un adattatore (o "da scegliere")
  loop ogni file
    P->>A: claim(percorso)
    A-->>P: tipo di documento, oppure niente
  end
  loop ogni file rivendicato
    P->>K: struttura del documento (token, titoli)
    P->>A: read(file, struttura)
    A->>K: attributi, sezioni, link
    A-->>P: DocumentContent (elementi, riferimenti grezzi, avvisi)
  end
  P->>A: link(documenti)
  A-->>P: duplicati tolti, contenitori, cartelle, avvisi
  S->>P: resolveProject(contenuto)
  P->>A: relation(attributo, elemento)
  P->>A: resolve(): stato effettivo
  P-->>S: ResolvedProject
  S->>A: describe(lingua)
  A-->>S: FormatDescription
  S->>P: projectView(progetto, descrizione, vista)
  P-->>S: View (nodi e collegamenti)
```

## 4. Componenti del browser

Il client è un'applicazione Angular senza zone.js, con i componenti di Spartan UI copiati nel repository e
Tailwind (ADR-005, ADR-011). Ogni testo passa dal dizionario delle lingue (Requisito 18) e ogni colore dai token del
tema (Requisito 19). È diviso così:

- **Guscio** (`app.ts`): l'intestazione, l'elenco dei file a sinistra, la barra e il contenuto al centro, il
  pannello di dettaglio a destra. Chiede al server progetto, file e vista corrente e decide cosa mostrare.
  Lo accompagnano alcuni servizi:
  - **navigazione** (`navigation.ts`): il luogo corrente (vista, documento, elemento a fuoco) nell'indirizzo e
    nella cronologia del browser;
  - **notifiche** (`live/live.ts`): il WebSocket con il server; a ogni avviso i componenti ricaricano solo ciò che
    mostrano;
  - **lingua** (`i18n.ts`) e **tema** (`theme.ts`).
- **Selettore delle cartelle** (`project/`): mostrato quando nessun progetto è aperto.
- **Scelta del formato**: la domanda all'apertura di un progetto con un riconoscimento ambiguo, e il comando che
  mostra il formato del progetto e permette di cambiarlo (sezione 3.6).
- **Descrizione del formato**: il servizio che tiene la descrizione del formato del progetto nella lingua
  dell'interfaccia, e la chiede di nuovo quando la lingua cambia. Tutto ciò che il client mostra di un formato (nomi
  dei tipi, degli stati, dei tipi di relazione e degli attributi, accenti, filtri, testi degli avvisi del formato)
  viene da lì, mai da liste scritte nel client.
- **Elenco dei file** (`files/`): la vista d'insieme in cima, poi l'albero delle cartelle e dei file della cartella
  del formato; una cartella o un documento si seleziona e apre la sua vista. L'icona distingue cartelle, documenti con
  elementi, altri documenti e diagrammi, e prende l'accento del tipo dell'elemento principale;
  la maniglia che ne cambia la larghezza è `content/resizer.ts`, la stessa del pannello di dettaglio.
- **Vista grafica** (`graph/`):
  - `graph-view.ts` è il componente Angular che la ospita;
  - `diagram.ts` è l'unico file che usa JointJS: nodi, collegamenti, spostamenti, zoom, selezione. Durante un
    trascinamento non scrive stato di Angular (ADR-005 D3);
  - `notation.ts` e `shapes.ts` danno forme, colori e ancoraggi della notazione: la forma dipende dalla struttura
    (una parte, un contenitore di parti), il colore dall'accento del tipo e dal tono dello stato, mai dal nome di un
    tipo; in testa al nodo c'è l'intestazione;
  - `layout.ts`, `layout-engine.ts` ed `elk.worker.ts` calcolano il layout automatico con ELK in un worker
    (ADR-007), nella direzione predefinita che viene dalla struttura della vista; `incremental.ts` posiziona i nodi nuovi di una vista salvata;
  - `layout-store.ts` invia al server le modifiche del layout, una richiesta alla volta.
- **Vista documento** (`document/document-view.ts`): mostra l'HTML che arriva dal server, inserito dalla direttiva
  `content/rich-html.ts` dopo averlo ripulito con DOMPurify; i clic sui riferimenti diventano navigazione. I
  diagrammi del documento sono disegnati da `diagram/draw.ts` con archyne-render, o con Mermaid se archyne-render non
  li sa disegnare.
- **Editor dei diagrammi** (`diagram/diagram-editor.ts`): l'unico componente che conosce archyne. Lo carica in un
  iframe, gli passa il testo del diagramma e salva sul server le modifiche, gestendo i conflitti (ADR-004).
- **Pannello di dettaglio** (`detail/`): il tipo dell'elemento selezionato, i suoi attributi con i nomi della
  descrizione, il testo e le relazioni (Requisito 10).
- **Ricerca** (`search/`), **filtri** (`filters/`) e **avvisi** (`warnings/`): la casella di ricerca, il pannello
  dei filtri delle viste (per tipo, stato, attributi filtrabili e tipo di relazione, dalla descrizione) e l'elenco
  degli avvisi (Requisiti 11 e 14).
- **Componenti di interfaccia** (`ui/`): pulsanti, interruttori, caselle e gli altri componenti di Spartan UI, che
  sono codice nostro (ADR-011).

```mermaid
classDiagram
  direction LR

  namespace Browser {
    class Guscio["Guscio (app.ts)"] {
      <<component>>
    }
    class Servizi["Servizi"] {
      <<component>>
      navigazione
      notifiche (live/)
      lingua, tema
    }
    class Cartelle["Selettore delle cartelle (project/)"] {
      <<component>>
    }
    class Formati["Scelta del formato"] {
      <<component>>
    }
    class ElencoFile["Elenco dei file (files/)"] {
      <<component>>
    }
    class VistaGrafica["Vista grafica (graph/graph-view.ts)"] {
      <<component>>
    }
    class Diagramma["Disegno del grafo (graph/diagram.ts)"] {
      <<component>>
      JointJS
    }
    class LayoutAutomatico["Layout automatico (graph/layout-engine.ts)"] {
      <<component>>
    }
    class WorkerELK["Worker ELK (graph/elk.worker.ts)"] {
      <<component>>
    }
    class SalvataggioLayout["Salvataggio del layout (graph/layout-store.ts)"] {
      <<component>>
    }
    class VistaDocumento["Vista documento (document/)"] {
      <<component>>
    }
    class RichHtml["HTML ripulito (content/rich-html.ts)"] {
      <<component>>
      DOMPurify
    }
    class Disegno["Diagrammi del documento (diagram/draw.ts)"] {
      <<component>>
      archyne-render, Mermaid
    }
    class Editor["Editor dei diagrammi (diagram/diagram-editor.ts)"] {
      <<component>>
    }
    class Archyne["archyne (iframe)"] {
      <<component>>
    }
    class Dettaglio["Pannello di dettaglio (detail/)"] {
      <<component>>
    }
    class Pannelli["Ricerca, filtri, avvisi"] {
      <<component>>
    }
  }

  Guscio ..> Servizi
  Guscio ..> Cartelle
  Guscio ..> Formati
  Guscio ..> ElencoFile
  Guscio ..> VistaGrafica
  Guscio ..> VistaDocumento
  Guscio ..> Editor
  Guscio ..> Dettaglio
  Guscio ..> Pannelli
  VistaGrafica ..> Diagramma
  Diagramma ..> LayoutAutomatico
  LayoutAutomatico ..> WorkerELK : messaggi
  Diagramma ..> SalvataggioLayout
  VistaDocumento ..> RichHtml
  VistaDocumento ..> Disegno
  Dettaglio ..> RichHtml
  Editor ..> Archyne : postMessage
```

Il diagramma non mostra le chiamate al server: guscio, scelta del formato, descrizione del formato, vista documento, pannello di dettaglio, ricerca, filtri,
avvisi, editor e salvataggio del layout chiedono ciascuno all'API JSON ciò che mostrano o modificano, e le notifiche
arrivano dal servizio `live/`.

## 5. Il percorso di un documento

L'apertura di un documento nella vista documento mostra come i compiti sono divisi. Il documento si scompone solo
nel server, con l'unica configurazione di markdown-it del nucleo (ADR-006 D1). Il testo si legge due volte, per il
modello in memoria e per la vista documento; la vista grafica non lo rilegge:

- **per il modello in memoria** (lettura e risoluzione della pipeline, sezione 3.7): all'apertura del progetto e a
  ogni cambiamento del file, l'adattatore che rivendica il documento ne ricava dai token gli elementi, i loro
  attributi e i riferimenti, e la pipeline risolve i riferimenti in relazioni (i passi di lettura e risoluzione del
  [modello concettuale](../requirements/model.md)).
  Il modello resta in memoria nel progetto aperto; l'elenco dei file, il dettaglio, la ricerca e gli avvisi si
  ricavano da lì a ogni richiesta;
- **per la vista grafica** (proiezione della pipeline): quando il client chiede una vista, il nucleo non rilegge i documenti ma
  proietta il modello in memoria: sceglie gli elementi e le relazioni della vista, applica i filtri e produce nodi e
  collegamenti, con il layout salvato se c'è. Il client li dispone (con ELK o con il layout salvato) e li disegna;
- **per la vista documento** (`render/`): quando il client chiede il documento, il nucleo ripassa il testo con
  markdown-it e produce l'HTML dagli stessi token, con le parti marcate al loro posto. I riferimenti li riconosce con
  le stesse regole della lettura, quelle che dà l'adattatore del documento (`references`). Usa anche il modello in
  memoria, per sapere quali riferimenti portano a elementi esistenti e dove iniziano gli elementi.

Il client non riceve il documento diviso in parti, e non legge mai markdown: riceve un solo HTML con le parti
marcate, più il testo dei diagrammi a parte. È la risposta `DocumentResponse` del protocollo:

```ts
interface DocumentResponse {
  path: string; // il percorso del documento
  html: string; // tutto il documento, con le marcature
  diagrams: { index: number; code: string }[]; // il testo Mermaid di ogni blocco, per numero
}
```

Le marcature dell'HTML sono queste:

- `data-element="ADR-006/D1"` sul titolo o sulla voce che apre un elemento;
- `<a class="vs-ref" data-ref="Req-10">` per un riferimento a un elemento, con l'identificatore dell'elemento;
- `data-path` su un link a un file del progetto;
- `data-line` sui blocchi di primo livello, con la loro riga nel file, per arrivarci da un avviso;
- `<div class="vs-diagram" data-diagram="N">` al posto di un blocco di diagramma, con il codice come testo dentro.

Il percorso completo:

1. il client chiede `/api/document` con il percorso del file;
2. l'API prende il testo dal progetto aperto, che lo ha già in memoria, e lo passa al nucleo con il progetto
   risolto, che serve a riconoscere gli elementi e i riferimenti;
3. il nucleo produce l'HTML con le marcature e l'elenco dei diagrammi;
4. il client ripulisce l'HTML con DOMPurify e lo inserisce nella pagina; poi cerca le marcature: accanto a ogni
   `data-element` aggiunge il comando per mostrare l'elemento nel grafo, trasforma i clic su `data-ref` e
   `data-path` in navigazione, scorre fino all'elemento o alla riga richiesti e disegna in ogni segnaposto il
   diagramma `diagrams[N]`.

Gli elementi come dati arrivano al client da altre risposte: `/api/view` per i nodi del grafo, `/api/element` per
il pannello di dettaglio (con il testo del solo elemento in HTML, marcato allo stesso modo) e `/api/files` per
l'elenco dei file.

Dell'HTML scritto dall'autore nei documenti il nucleo riconosce solo pochi tag, che riscrive con i soli attributi
ammessi; gli altri tag restano testo (ADR-006 D6, nel nucleo `html.ts`). DOMPurify nel client è una seconda
protezione, non la prima. Le marcature sono attributi dentro l'HTML: nel client non si distinguono da quelle che un
autore potrebbe scrivere, quindi è il server a garantire che vengano dal nucleo, perché non ammette mai `class` né
`data-*` dal documento.

```mermaid
sequenceDiagram
  participant Utente
  participant Client as Vista documento (browser)
  participant API as API JSON (server)
  participant Progetto as Progetto aperto (server)
  participant Nucleo as Nucleo render/ e adattatore (server)

  Utente->>Client: apre un documento
  Client->>API: GET /api/document?path=...
  API->>Progetto: testo del documento
  Progetto-->>API: testo in memoria
  API->>Nucleo: testo e progetto risolto
  Nucleo-->>API: HTML con data-ref, data-element e segnaposto dei diagrammi
  API-->>Client: DocumentResponse (JSON)
  Client->>Client: DOMPurify, inserimento, diagrammi nei segnaposto
  Client-->>Utente: documento con riferimenti cliccabili
```

## 6. Le chiamate dell'API

L'API JSON si può consultare anche dal browser, per vedere il risultato di ogni chiamata. Si apre l'indirizzo che il
server stampa all'avvio, con il token (`http://127.0.0.1:PORTA/?token=...`): il server mette il token in un cookie,
e da quel momento le chiamate GET si scrivono nella barra degli indirizzi, sulla stessa porta. I percorsi dei file
sono quelli restituiti da `/api/files`. Un errore è una risposta con il codice HTTP e `{"error": "..."}`.

Gli esempi che seguono vengono dai documenti di questa cartella; `…` indica le parti tolte. I tipi completi sono nel
pacchetto `@visualspec/protocol`.

### 6.1 Server e progetto

`GET /api/health`: il nome e la versione del server.

```json
{"name": "visualspec", "version": "0.1.0"}
```

`GET /api/project`: il progetto aperto, con la cartella delle specifiche relativa alla cartella del progetto (`spec`,
oppure vuota se le specifiche sono nella cartella stessa). Senza progetto aperto, `folder` è `null`.

La risposta dice anche il formato del progetto (`format`): quello in uso, da dove viene (`impostazioni`,
`riconoscimento`, oppure `predefinito` senza candidate), le candidate del riconoscimento e i formati che
l'applicazione sa leggere. Con un riconoscimento ambiguo `choose` è vero: il progetto è aperto ma non letto, e il
client propone le candidate (sezione 3.6). Con il progetto letto, `description` è la descrizione del formato nella
lingua chiesta con `lang` (ADR-012 D3): il client la chiede di nuovo quando la lingua cambia. `GET /api/project?lang=it`:

```json
{
  "folder": "/percorso/del/progetto/spec", "name": "spec", "specRoot": "",
  "format": {
    "id": "architecture-centric", "source": "riconoscimento", "candidates": ["architecture-centric"],
    "available": [{"id": "architecture-centric", "name": "architecture-centric"},
                  {"id": "openspec", "name": "OpenSpec"}],
    "choose": false
  },
  "description": {
    "name": "architecture-centric",
    "types": [
      {"id": "requirement", "label": "requisito", "plural": "requisiti", "accent": "blue",
       "contains": [{"type": "requirement", "bond": "autonomous"}]},
      {"id": "adr", "label": "ADR", "plural": "ADR", "accent": "brown",
       "contains": [{"type": "decision", "bond": "part"}]},
      {"id": "decision", "label": "decisione", "plural": "decisioni", "accent": "tan"},
      {"id": "plan", "label": "piano", "plural": "piani", "accent": "green"}
    ],
    "relationTypes": [{"id": "related", "label": "Correlato", "accent": "blue"},
                      {"id": "depends-on", "label": "Presuppone", "accent": "purple", "stroke": "dashed"}, "…"],
    "otherRelation": {"accent": "blue"},
    "statuses": [{"id": "proposed", "label": "proposto", "tone": "proposed"},
                 {"id": "superseded", "label": "superato", "tone": "superseded"}, "…"],
    "attributes": [{"id": "priority", "label": "Priorità", "types": ["requirement"], "filter": true, "node": true,
                    "values": [{"id": "high", "label": "alta", "short": "priorità alta", "accent": "red"}, "…"]}],
    "warnings": {"numero-diverso": "Il titolo indica {title}, il nome del file {file}: vale {file}",
                 "valore-non-riconosciuto": {"by": "attribute",
                                             "texts": {"status": "Stato non riconosciuto: \"{value}\"", "…": "…"}},
                 "…": "…"}
  }
}
```

`PUT /api/format` con `{"format": "openspec"}`: salva il formato scelto in `visualspec.settings` e rilegge il
progetto con quel formato; risponde come `GET /api/project`. Un formato sconosciuto è un errore 400. Le altre schede
ricevono la notifica `apertura`.

`GET /api/folders?path=...`: le sottocartelle di una cartella, per il selettore (Requisito 7); senza `path` parte
dalla cartella del progetto. `hasSpec` dice se la cartella ha una sottocartella `spec/`.

```json
{
  "path": "/percorso/del/progetto/spec",
  "parent": "/percorso/del/progetto",
  "folders": ["decisions", "plans", "requirements"],
  "hasSpec": false
}
```

### 6.2 Elenco dei file

`GET /api/files`: la gerarchia delle cartelle e dei file della cartella del formato, relativa al progetto; per ogni
cartella la sua vista, se ha elementi, e l'elemento che è, se lo è; per ogni file titolo, avvisi, l'elemento
principale (con tipo, intestazione, titolo e stato), la vista che apre e, per un documento con più elementi
principali, le loro voci (`entries`); gli avvisi del progetto, compresi quelli sul formato; i tipi di relazione usati
(per i filtri); il numero delle voci orfane del layout.

```json
{
  "root": "",
  "folders": [
    {"path": "decisions", "view": "dir:decisions"},
    {"path": "decisions/sicurezza", "view": "dir:decisions/sicurezza"},
    "…"
  ],
  "files": [
    {
      "path": "decisions/ADR-001-posizionamento-nodi-tramite-annotazioni.md",
      "kind": "document",
      "type": "adr",
      "warnings": [],
      "title": "Posizionamento dei nodi tramite annotazioni",
      "element": {"id": "ADR-001", "type": "adr", "header": "ADR-001",
                  "title": "Posizionamento dei nodi tramite annotazioni", "status": "accepted", "line": 1},
      "view": "ADR-001"
    },
    {"path": "decisions/model.md", "kind": "markdown", "warnings": [], "title": "Struttura dei componenti"},
    "…"
  ],
  "warnings": [],
  "relationTypes": [{"type": "related"}, {"type": "satisfies"}, {"type": "verifica", "label": "Verifica"}, "…"],
  "layoutOrphans": 0
}
```

### 6.3 Viste grafiche

`GET /api/view?id=...`: i nodi e i collegamenti di una vista, proiettati dal modello in memoria. `id` è `all`, la
vista di una cartella (`dir:decisions`, `dir:changes`), di un documento (`doc:decisions.md`, la delta
`doc:changes/add-2fa/specs/auth/spec.md`) o di un elemento (`Req-10`, `ADR-006`, `PLAN-1`, `cap:auth`,
`change:add-2fa`). Ogni nodo porta il tipo, l'intestazione, lo stato e gli attributi come identificatori della
descrizione, se è una parte e quante parti ha; ogni collegamento la sua specie e il suo tipo. Il testo dell'autore,
come un tipo di relazione che il formato non riconosce, è nell'etichetta (`label`). Le opzioni, facoltative, sono i
filtri della vista:

- `without`: i tipi che la vista d'insieme esclude, separati da virgole (`without=adr,plan`);
- `citations`, `external`, `incoming`: citazioni, nodi esterni e relazioni in ingresso, con `1` o `0`;
- `types`, `statuses` (`accepted`, `done`, `superseded`, `none`, …), `attributes` (`priority:high,priority:none`),
  `relationTypes` e `hiddenRelationTypes`: liste separate da virgole, con gli identificatori della descrizione.

Una vista automatica non ha `layout`: la dispone il client con ELK. `GET /api/view?id=Req-10`:

```json
{
  "id": "Req-10",
  "nodes": [
    {"id": "Req-10", "type": "requirement", "header": "Req-10",
     "title": "L'utente può consultare il contenuto di un elemento e navigare tra gli elementi collegati",
     "external": false, "view": "Req-10", "status": "done", "attributes": {"priority": "high"}},
    {"id": "ADR-006", "type": "adr", "header": "ADR-006",
     "title": "I documenti sono letti solo nel server, con markdown-it",
     "external": true, "view": "ADR-006", "status": "accepted", "parts": 5},
    "…"
  ],
  "links": [
    {"key": "ADR-006>related>Req-10", "from": "ADR-006", "to": "Req-10",
     "kind": "typed", "type": "related", "count": 1},
    {"key": "PLAN-1>implements>Req-10", "from": "PLAN-1", "to": "Req-10",
     "kind": "typed", "type": "implements", "count": 1},
    "…"
  ]
}
```

Una vista fissata porta il layout salvato in `visualspec.layout` (ADR-001), e, se ci sono, la direzione scelta
(`direction`) e l'inquadratura lasciata dall'utente (`frame`). `GET /api/view?id=ADR-001`:

```json
{
  "id": "ADR-001",
  "nodes": ["…"],
  "links": ["…"],
  "layout": {
    "nodes": {"ADR-001": {"x": 20, "y": 44}, "ADR-001/D1": {"x": 763, "y": 36}, "…": "…"},
    "links": {
      "ADR-001>containment>ADR-001/D1": {"route": "orthogonal", "points": [[742, 87], [742, 67]]},
      "…": "…"
    }
  }
}
```

Con i filtri, `GET /api/view?id=ADR-006&external=0&citations=0` mostra solo l'ADR e le sue decisioni, legate dal
contenimento:

```json
{
  "id": "ADR-006",
  "nodes": [
    {"id": "ADR-006", "type": "adr", "header": "ADR-006",
     "title": "I documenti sono letti solo nel server, con markdown-it",
     "external": false, "view": "ADR-006", "status": "accepted", "parts": 5},
    {"id": "ADR-006/D1", "type": "decision", "part": true, "header": "D1",
     "title": "Il markdown si legge solo nel server, con markdown-it", "external": false, "view": "ADR-006"},
    "…"
  ],
  "links": [
    {"key": "ADR-006>containment>ADR-006/D1", "from": "ADR-006", "to": "ADR-006/D1",
     "kind": "containment", "count": 1},
    "…"
  ],
  "frame": {"zoom": 0.98, "origin": [-78, -170]}
}
```

### 6.4 Documenti, elementi e ricerca

`GET /api/document?path=...`: l'HTML marcato di un documento e il testo dei suoi diagrammi (sezione 5).
`GET /api/document?path=decisions/ADR-006-lettura-dei-documenti.md`:

```json
{
  "path": "decisions/ADR-006-lettura-dei-documenti.md",
  "html": "<h1 data-element=\"ADR-006\" data-line=\"1\">ADR 006 - I documenti sono letti solo nel server, con markdown-it</h1>\n<ul data-line=\"3\">\n<li><strong>Stato:</strong> ✅ accettato</li>\n…<li><strong>Soddisfa:</strong> <a href=\"../requirements/REQ-14-documenti-non-conformi.md\" class=\"vs-ref\" data-ref=\"Req-14\">Req-14</a></li>…",
  "diagrams": []
}
```

In un documento con diagrammi, ogni blocco è un segnaposto nell'HTML e il suo testo è in `diagrams`.
`GET /api/document?path=requirements/model.md`:

```json
{
  "path": "requirements/model.md",
  "html": "…<div class=\"vs-diagram\" data-diagram=\"0\" data-line=\"26\"><pre><code>flowchart LR…</code></pre></div>…",
  "diagrams": [{"index": 0, "code": "flowchart LR\n  Documenti[(\"Documenti del progetto<br>requisiti, ADR, …"}, "…"]
}
```

`GET /api/element?id=...`: il dettaglio di un elemento per il pannello di dettaglio (Requisito 10): tipo e
intestazione, il contenitore e gli elementi contenuti, attributi, testo
in HTML marcato come nei documenti, diagrammi, relazioni in uscita e in ingresso con i punti in cui sono scritte,
riferimenti non risolti e avvisi. L'identificatore di una decisione contiene la barra: `ADR-006/D1`.
`GET /api/element?id=Req-10`:

```json
{
  "id": "Req-10",
  "type": "requirement",
  "header": "Req-10",
  "title": "L'utente può consultare il contenuto di un elemento e navigare tra gli elementi collegati",
  "status": "done",
  "path": "requirements/REQ-10-consultazione-e-navigazione.md",
  "line": 1,
  "view": "Req-10",
  "attributes": [{"id": "priority", "value": "high", "html": "alta"},
                 {"id": "status", "value": "done", "html": "🟢 implementato"}],
  "html": "<p>La proposal indica come problema la difficoltà di leggere documenti lunghi…</p>\n<ul>…(<a href=\"#\" class=\"vs-ref\" data-ref=\"Req-4\">Requisito 4</a>).</li>\n</ul>\n",
  "diagrams": [],
  "outgoing": [
    {"kind": "citation",
     "element": {"id": "Req-4", "type": "requirement", "header": "Req-4",
                 "title": "Ogni documento del progetto ha una vista dedicata, scelta da un elenco dei file", "view": "Req-4"},
     "sources": [{"path": "requirements/REQ-10-consultazione-e-navigazione.md", "line": 15}]},
    "…"
  ],
  "incoming": [
    {"kind": "citation",
     "element": {"id": "Req-11", "type": "requirement", "header": "Req-11",
                 "title": "L'utente può cercare e filtrare gli elementi", "view": "Req-11"},
     "sources": [{"path": "requirements/REQ-11-ricerca-e-filtri.md", "line": 18}]},
    "…"
  ],
  "unresolved": [],
  "warnings": []
}
```

`GET /api/search?q=...&limit=N`: la ricerca su identificatore, intestazione, titolo e testo (Requisito 11); gli
identificatori scritti nel testo cercato si riconoscono con le regole del formato. `field` dice dove
l'elemento è stato trovato; per il testo c'è anche il brano intorno alla parola. `GET /api/search?q=layout
automatico&limit=3`:

```json
{
  "query": "layout automatico",
  "results": [
    {"id": "ADR-007", "type": "adr", "header": "ADR-007", "title": "Layout automatico con ELK nel client, e viste fissate alla prima modifica",
     "path": "decisions/ADR-007-layout-automatico.md", "view": "ADR-007", "field": "title"},
    {"id": "Req-5", "type": "requirement", "header": "Req-5",
     "title": "Il posizionamento dei nodi nella vista grafica è deciso dall'utente",
     "path": "requirements/REQ-05-posizionamento-dei-nodi.md", "view": "Req-5", "field": "text",
     "excerpt": "…Il posizionamento dei nodi nella vista grafica all'inizio è automatico, ma l'utente può spostare i nodi a piacere e il s…"},
    "…"
  ]
}
```

### 6.5 Diagrammi

`GET /api/diagram?path=...&block=N`: il testo di un blocco di diagramma di un documento markdown, come lo riceve
l'editor (ADR-004 D3); senza `block`, il testo di un file `.mermaid`. Il testo ricevuto è quello di partenza che il
server controlla prima di scrivere. `GET /api/diagram?path=requirements/model.md&block=0`:

```json
{
  "path": "requirements/model.md",
  "block": 0,
  "text": "flowchart LR\n  Documenti[(\"Documenti del progetto<br>requisiti, ADR, altri markdown\")]\n  Lettura[\"1. Lettura\"]\n…"
}
```

### 6.6 Chiamate che modificano

Queste chiamate non si fanno dalla barra degli indirizzi; scrivono davvero sul disco, quindi vanno provate su una
copia della cartella:

- `POST /api/project` apre un progetto, `DELETE /api/project` lo chiude (Requisito 7);
- la scelta del formato (`PUT /api/format`), all'apertura di un progetto ambiguo o dal comando che lo cambia, scrive
  `visualspec.settings` (sezione 3.6);
- `PUT /api/layout` salva il layout di una vista, `DELETE /api/layout?view=...[&direction=...]` la riporta al
  layout automatico, `POST /api/layout/orphans` elimina le voci orfane (ADR-001, ADR-007);
- `PUT /api/diagram` scrive un diagramma se ha ancora il testo di partenza, altrimenti risponde 409 con il motivo;
  `POST /api/diagram` crea un file di diagramma (ADR-004 D3).

Le notifiche passano dal WebSocket `/api/events` (ADR-008), che non si apre dalla barra degli indirizzi: i suoi
messaggi si vedono negli strumenti di sviluppo del browser, nella scheda della rete, filtrando le connessioni
WebSocket.
