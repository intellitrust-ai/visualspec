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

- **il disco**: la cartella del progetto aperto, con i documenti di ciascun formato (la cartella delle specifiche del
  formato architecture-centric, `openspec/` per OpenSpec), i file di diagramma, il file di layout `visualspec.layout`
  e, se l'utente ha scelto i formati, il file delle impostazioni `visualspec.settings`. Solo il server la legge e la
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
  chiusura del progetto, Requisito 7), `/api/formats` (scelta dei formati, Requisito 20.3), `/api/folders`
  (selettore delle cartelle), `/api/files`, `/api/view`,
  `/api/document`, `/api/element`, `/api/search`, `/api/layout` e `/api/layout/orphans` (ADR-001), `/api/diagram`
  (ADR-004 D3), `/api/health`. Non contiene logica del dominio: traduce le richieste in chiamate al progetto aperto
  e al nucleo.
- **Notifiche** (`http/events.ts`): il WebSocket `/api/events`, con gli stessi controlli dell'API, che manda alle
  schede i cambiamenti del progetto e del layout con un numero di revisione (ADR-008).
- **Progetto aperto** (`project/project.ts`): tiene in memoria i testi dei documenti e il progetto risolto dal
  nucleo, applica subito le modifiche del layout e le scrive poco dopo, scrive i diagrammi controllando il testo di
  partenza, e rilegge i soli file cambiati quando la cartella cambia. Legge `visualspec.settings`, tiene il
  riconoscimento dei formati (o lo stato "formato da scegliere") e scrive la scelta dell'utente. Il cambio di
  progetto e l'avvio dell'osservazione sono in `http/live.ts`.
- **Osservazione della cartella** (`project/watch.ts`): chokidar segnala i cambiamenti della cartella delle
  specifiche e delle cartelle dei formati, anche se compaiono dopo, raggruppati dopo un breve silenzio (ADR-008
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

Il progetto aperto sa quali formati sono attivi: li riconosce all'apertura, li rilegge dal file delle impostazioni se
c'è, e ripete il riconoscimento quando cambia l'elenco dei file. Con un riconoscimento ambiguo apre il progetto senza
leggerlo, nello stato "formato da scegliere", finché l'utente non sceglie (sezione 3.6). L'osservazione della
cartella segue le cartelle di tutti i formati attivi e il file delle impostazioni, e riconosce le proprie scritture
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
OpenSpec, anche insieme nello stesso progetto, uno per le specifiche e uno per le decisioni architetturali (Requisito
20). Tutta la conoscenza di un formato sta in un solo oggetto, il suo **adattatore**. I passi che leggono, risolvono e
proiettano il progetto sono **generici**: non sanno che cosa sia un ADR o una capability, e quando serve una regola
del formato la chiedono all'adattatore (ADR-015 D2). Un formato nuovo è un adattatore nuovo, senza toccare i passi.

### 3.1 Glossario

I termini del [modello concettuale](../requirements/model.md) (elemento, riferimento, relazione, vista, layout,
avviso) valgono anche qui. Questi sono i termini della struttura del nucleo:

- **Nucleo** (`packages/core`): la libreria che legge i documenti e calcola ciò che il client mostra. Funzioni pure,
  senza file system né browser. Il server la chiama; il client non la vede.
- **Protocollo** (`packages/protocol`): i tipi delle risposte JSON tra server e client. Solo tipi, niente codice.
- **Formato**: un modo di scrivere la documentazione, cioè dove stanno i file e come si scrivono titoli,
  identificatori e riferimenti. Nel formato architecture-centric un requisito è `## Requisito 4.3` in
  `requirements/REQ-4-*.md` e si cita come `Req-4.3`; in OpenSpec è `### Requirement: User login` in
  `openspec/specs/auth/spec.md`.
- **Adattatore** (`FormatAdapter`): il codice che conosce un formato. È un oggetto con alcune funzioni pure, una per
  ogni domanda che la pipeline gli fa (sezione 3.4); un esempio del pattern *strategy*. Ce n'è uno per formato.
- **Categoria**: una delle due parti in cui si divide la documentazione di un progetto, le **specifiche** (requisiti,
  loro gruppi, cambiamenti con le loro decisioni di design) e le **decisioni architetturali** (registri di decisioni,
  come gli ADR, con le loro decisioni). Ogni categoria ha al più un adattatore; lo stesso adattatore può servirle
  entrambe. Le categorie non si vedono nell'interfaccia (ADR-012 D3).
- **Riconoscimento**: l'adattatore guarda i percorsi e, se servono, pochi file, e dice per ogni categoria se il
  progetto contiene di certo documenti nel suo formato (**certo**), se è possibile (**possibile**) o niente
  (ADR-012 D4).
- **Rivendicare un file** (`claim`): l'adattatore dice "questo file è mio, ed è di questo tipo" (ad esempio "file di
  ADR numero 4"). Un file markdown che nessun adattatore rivendica è un documento qualsiasi.
- **Impostazioni** (`visualspec.settings`): il file JSON in cui si salva la scelta dei formati fatta dall'utente.
  Esiste solo se l'utente ha scelto; prevale sul riconoscimento.
- **Modello** (`model/`): i tipi di dato comuni a tutti i formati (elemento, relazione, documento, progetto). È la
  forma in codice del modello concettuale, e il linguaggio con cui gli adattatori consegnano i risultati alla
  pipeline.
- **Kit di lettura** (`kit/`): la cassetta degli attrezzi degli adattatori, con le funzioni che servono a quasi tutti
  i formati: la struttura di un documento (titoli e livelli), i blocchi di attributi `- **Nome:** valore`, le sezioni
  per nome, i link, il testo semplice di una riga. Non sa nulla di nessun formato.
- **Pipeline** (`pipeline/`): i passi generici, sempre nello stesso ordine: **leggere** i documenti, **risolvere** i
  riferimenti, **proiettare** su una vista; più l'elenco dei file, il dettaglio di un elemento e la ricerca.
- **Ruolo**: che cosa è un elemento, in un insieme chiuso valido per tutti i formati: `group`, `requirement`,
  `record`, `decision`, `change`. Anche una relazione ha un ruolo: i tipi noti di format-archcentric.md (sezione 6.3) più
  `containment`, `citation` e `modifies`. Il client disegna, colora e filtra per ruolo (ADR-012 D2).
- **Tipo del formato**: come il formato chiama un elemento, con l'etichetta in italiano e in inglese. Il ruolo
  `change` è un "Piano" nel formato architecture-centric e una "Change" in OpenSpec.
- **Intestazione**: il testo in testa al nodo, con cui l'elemento si riconosce e si cita (Requisito 3.1): `Req-4.3`,
  `ADR-004`, `D2` nel formato architecture-centric; il nome breve in OpenSpec.
- **Contenitore** (`parent`): l'elemento che ne contiene un altro: il padre di un requisito, l'ADR di una decisione,
  la capability di un requisito di OpenSpec, la change di una decisione di design. Da lui vengono i contenimenti nelle
  viste, i figli nel dettaglio e i sottoalberi dei riferimenti come `Req-N.*`.
- **Contenuto di un documento** (`DocumentContent`) e **contenuto del progetto** (`ProjectContent`): il risultato
  della lettura, cioè gli elementi con i loro riferimenti grezzi e gli avvisi. Il **progetto risolto**
  (`ResolvedProject`) aggiunge le relazioni, i riferimenti non risolti e gli elementi superati.
- **Catalogo delle viste** (`ViewCatalog`): ciò che un adattatore dice delle sue viste: quali esistono e in che
  ordine, quali sono di raccolta, quali elementi contiene ciascuna, in quale vista sta un elemento, come un file
  compare nell'elenco.
- **Indice dei percorsi**: l'indice comune da percorso (e ancora) a elemento, a cui ogni adattatore contribuisce. Serve
  a risolvere un link markdown verso un file di un altro formato (ADR-012 D5).

### 3.2 Le cartelle del nucleo

Il nucleo è diviso per responsabilità, e i confini tra le cartelle sono controllati da ESLint (ADR-015 D5):

| Cartella | Contiene | Può usare |
|---|---|---|
| `model/` | i tipi generici: `Element`, `Relation`, `FileClaim`, `DocumentContent`, `ProjectContent`, `ResolvedProject` | solo il protocollo |
| `kit/` | la lettura comune sui token di markdown-it | `model/` |
| `formats/adapter.ts` | l'interfaccia `FormatAdapter` e i tipi che usa | `model/`, `kit/` |
| `formats/compose.ts` | riconoscimento, categorie, rivendicazione dei file, indice dei percorsi | `model/`, i formati |
| `formats/index.ts` | l'elenco degli adattatori, nell'ordine in cui si propongono all'utente | i formati |
| `formats/architecture-centric/`, `formats/openspec/` | un adattatore ciascuna | `model/`, `kit/`, `formats/adapter.ts` |
| `pipeline/` | i passi generici | `model/`, `kit/`, `formats/adapter.ts`, `compose.ts`, `index.ts` |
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
    compose["formats/compose.ts<br/>riconoscimento · categorie · indice dei percorsi"]
    index["formats/index.ts<br/>elenco degli adattatori"]
    ac["formats/architecture-centric/"]
    os["formats/openspec/"]
    kit["kit/<br/>titoli · attributi · sezioni · link · testo"]
    model["model/<br/>Element · Relation · DocumentContent ·<br/>ProjectContent · ResolvedProject"]
  end
  pipeline --> compose
  pipeline --> index
  pipeline --> adapterI
  render --> adapterI
  compose --> index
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
%% graph:positions {"core":{"x":12,"y":12,"w":645,"h":812},"pipeline":{"x":469,"y":40},"render":{"x":16,"y":422},"adapterI":{"x":157,"y":588},"compose":{"x":317,"y":150,"w":160,"h":78},"index":{"x":390,"y":298},"ac":{"x":417,"y":422},"os":{"x":217,"y":422},"kit":{"x":417,"y":546},"model":{"x":408,"y":684,"w":160,"h":102}}
```

### 3.3 Il modello

Un **elemento** ha i campi che servono a tutti i formati: identificatore, ruolo, tipo del formato, intestazione,
titolo (o inizio del testo, se non ha titolo), posizione nel file, testo, attributi, riferimenti grezzi, e, se il
formato li prevede, stato, priorità, data, avanzamento, contenitore e sezioni. Un adattatore può aggiungere campi
propri: l'elemento del formato architecture-centric ha anche il tipo interno (requisito, ADR, decisione, piano) e il
numero. La pipeline usa solo i campi del modello, e il tipo interno non arriva al client (ADR-015 D4).

Una **relazione** ha origine, destinazione, tipo, nome da mostrare, ruolo e i punti dei documenti in cui è scritta.
Il tipo distingue le relazioni (è nella chiave dei collegamenti del layout), il ruolo decide il colore, il nome è
l'etichetta.

```mermaid
classDiagram
  direction LR
  class FormatAdapter {
    <<interface>>
    id, name
    categories
    root(cartella delle specifiche) cartella
    detect(input) evidenza per categoria
    claim(percorso, categorie attive) FileClaim
    read(file, struttura) DocumentContent
    link(documenti, categorie attive) FormatContent
    references(documento, progetto) ReferenceScanner
    identifiers(testo) identificatori
    relation(attributo, elemento) AttributeRelation
    resolve(contenuto, relazioni) FormatResolution
    views(progetto) ViewCatalog
    locate(percorso, ancora, progetto) identificatore
  }
  class architectureCentric {
    <<adattatore>>
    specifiche, decisioni architetturali
    Req-N, ADR-NNN, PLAN-N
  }
  class openspec {
    <<adattatore>>
    specifiche
    cap:, change:
  }
  class Element {
    id
    role
    formatType
    header
    title, summary
    path, line
    text
    attributes
    references
    status, priority, date
    progress
    parent
    sections
  }
  class Relation {
    from
    to
    type
    label
    role
    sources
  }
  class DocumentContent {
    path
    kind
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
    superseded
  }
  FormatAdapter <|.. architectureCentric : implementa
  FormatAdapter <|.. openspec : implementa
  architectureCentric ..> Element : crea
  openspec ..> Element : crea
  DocumentContent "1" o-- "*" Element
  ProjectContent "1" o-- "*" DocumentContent
  ResolvedProject "1" --> "1" ProjectContent
  ResolvedProject "1" o-- "*" Relation
%% graph:positions {"FormatAdapter":{"x":262,"y":354},"architectureCentric":{"x":192,"y":732},"openspec":{"x":516,"y":732},"Element":{"x":972,"y":201},"Relation":{"x":356,"y":12},"DocumentContent":{"x":696,"y":193},"ProjectContent":{"x":356,"y":201},"ResolvedProject":{"x":12,"y":43}}
%% graph:waypoints {"architectureCentric>Element":[[465,733],[975,417]],"openspec>Element":[[614,688],[972,427]]}
```

### 3.4 L'interfaccia di un adattatore

Ogni metodo è una domanda che la pipeline fa al formato (ADR-015 D4):

- `name` e `root`: il nome del formato da mostrare, e la cartella dei suoi documenti (la cartella delle specifiche
  per il formato architecture-centric, `openspec/` per OpenSpec);
- `categories` e `detect`: quali categorie sa servire, e quanto è certo che il progetto ne contenga documenti nel suo
  formato. `detect` riceve i percorsi della sua cartella e, per i pochi file che gli servono, la loro struttura, che
  la lettura riusa;
- `claim`: se un file è suo, per le categorie in cui è attivo, con il tipo di documento e i dati che servono a
  leggerlo (ad esempio il numero nel nome del file);
- `read`: legge un documento dalla struttura che il kit ne ricava, e produce elementi, riferimenti grezzi e avvisi.
  Ogni elemento esce con ruolo, tipo del formato e intestazione. Un errore imprevisto diventa un avviso, e il
  documento resta senza elementi (Requisito 14);
- `link`: i controlli e i legami tra i documenti che il formato ha rivendicato: duplicati (vale il primo),
  contenitori, avvisi di assenza per le categorie in cui è attivo;
- `references`: come si riconoscono i riferimenti in un documento, riga per riga: gli identificatori nel testo e la
  destinazione dei link. Lo usano sia la lettura sia l'HTML della vista documento, così ciò che si mostra come
  riferimento è ciò che è stato letto come tale (ADR-006 D1). Riceve il progetto letto, perché l'ancora di un link
  può indicare un elemento di un altro documento;
- `identifiers`: gli identificatori di elementi in un testo cercato, anche scritti in forma libera (`adr 4`);
- `relation`: la relazione scritta in un attributo di un elemento (tipo, nome, ruolo), e se un riferimento a un
  sottoalbero vi si espande;
- `resolve`: le regole di risoluzione proprie del formato, come gli ADR superati;
- `views`: il catalogo delle viste del formato: quali esistono, gli elementi interni di ciascuna, la vista di ogni
  elemento e di ogni file e, se serve, il nodo che rappresenta un elemento esterno (`represent`);
- `locate`: l'elemento indicato da un percorso e un'ancora, per i link da un altro formato.

Le regole generiche, uguali per tutti i formati, restano nella pipeline: l'espansione di un sottoalbero nei suoi
elementi contenuti, i contenimenti tra un elemento e il suo contenitore, la vista d'insieme (`all`) con gli elementi
di tutti i formati tranne i ruoli esclusi, un'unica decisione esterna rappresentata dal nodo del suo registro, i
filtri per ruolo, stato e priorità, i link verso i file di un altro formato.

La tabella mostra, per ogni domanda, un esempio di ciò che passa tra la pipeline e i due adattatori. Gli oggetti sono
semplificati: i campi propri di un formato (come `number` o `change`) li legge solo il suo adattatore, che li riceve
indietro con il file o l'elemento.

| Scambio | Architecture-centric | OpenSpec |
|---|---|---|
| `root(specRoot)`: la cartella dei documenti | `'spec'` | `'openspec'` |
| `detect`: percorsi e struttura di pochi file → certezza per categoria | `REQ-4-viste.md` → `{ specifications: 'certo' }`; un `0004-x.md` senza blocco di attributi → `{ adrs: 'possibile' }` | `specs/` o `changes/` presenti → `{ specifications: 'certo' }` |
| `claim`: percorso relativo → tipo di documento | `decisions/ADR-004-diagrammi.md` → `{ kind: 'adr-file', role: 'record', number: [4] }` | `changes/add-2fa/specs/auth/user-auth/spec.md` → `{ kind: 'document', type: 'delta', capability: 'auth/user-auth', change: { name: 'add-2fa', archived: false } }` |
| `read`: struttura del documento → elementi | `{ id: 'ADR-004', role: 'record', formatType: { id: 'adr' }, header: 'ADR-004' }` e le decisioni `{ id: 'ADR-004/D2', role: 'decision', parent: 'ADR-004' }` | dalla proposta `{ id: 'change:add-2fa', role: 'change', formatType: { id: 'change' }, header: 'add-2fa', title: 'Add two-factor authentication' }`; da una delta nessun elemento, solo le operazioni (`ADDED`, `MODIFIED` …) nei campi propri del documento |
| `read`: riferimenti grezzi | `{ form: 'text', target: 'Req-4.3', subtree: false }` nell'attributo `Soddisfa`; `{ form: 'text', target: 'Req-4.*', subtree: true }` | `{ form: 'link', target: 'cap:auth/user-auth#user-login' }` da un link alla spec con l'ancora |
| `link`: documenti del formato → elementi legati, avvisi | duplicati (vale il primo), padre di `Req-4.3` = `Req-4`, avviso se mancano i requisiti | stato e avanzamento della change da `tasks.md`; le delta diventano legami strutturali della change: `{ form: 'structure', target: 'cap:auth/user-auth#user-login', path: '…/specs/auth/user-auth/spec.md', relation: { type: 'modifies', role: 'modifies', names: { it: 'Modifica', en: 'Modifies' } }, label: 'User login' }`; nel requisito `proposals: [{ from: 'change:add-2fa', path: '…/spec.md' }]` |
| `references(documento, progetto)`: come si riconoscono i riferimenti riga per riga | `ADR-004 D2` nel testo → `ADR-004/D2`; un link `../decisions/ADR-004-x.md#d2` → `ADR-004/D2` | niente identificatori nel testo; un link `../../specs/auth/user-auth/spec.md#user-login` → `cap:auth/user-auth#user-login` se l'ancora è un requisito, altrimenti la capability |
| `relation(attributo, elemento)` | `'Soddisfa'` → `{ kind: { type: 'satisfies', role: 'satisfies' }, subtrees: true }` | ogni attributo → citazione (OpenSpec non ha attributi) |
| `locate(percorso, ancora)`: un link da un altro formato | `spec/decisions/ADR-004-diagrammi.md`, `d2` → `ADR-004/D2` | `openspec/specs/auth/user-auth/spec.md`, `user-login` → `cap:auth/user-auth#user-login` |
| `identifiers(testo cercato)` | `'adr 4'` → `['ADR-004']` | `[]`: la ricerca trova gli elementi dall'intestazione |
| `resolve`: regole proprie sulle relazioni risolte | `ADR-002` con `Sostituito da: ADR-009` → `superseded: { 'ADR-002' }` | `superseded` vuoto |
| `views().ids`: le viste nell'ordine dell'elenco | `requirements`, `decisions`, `plans`, `Req-4`, `ADR-004`, `PLAN-2` | `capabilities`, `changes`, `cap:auth/user-auth`, `change:add-2fa`, `change:add-2fa/specs/auth/user-auth` |
| `internal(vista)`: gli elementi con un nodo interno | `ADR-004` → l'ADR e le sue decisioni | `change:add-2fa/specs/auth/user-auth` → la change, la capability e i requisiti che la delta tocca |
| `represent(vista, elemento)`: il nodo di un elemento esterno | non c'è: una decisione esterna segue il suo registro per una regola della pipeline | nella vista `change:add-2fa`, il requisito `cap:auth/user-auth#user-login` → `{ node: 'cap:auth/user-auth', view: 'change:add-2fa/specs/auth/user-auth' }` |
| `viewOf(elemento)`: la vista che apre un nodo esterno | `ADR-004/D2` → `ADR-004`; `Req-4.3` → `Req-4` | `cap:auth/user-auth#user-login` → `cap:auth/user-auth`; `change:add-2fa/D1` → `change:add-2fa` |
| `file(documento, claim)`: come il file compare nell'elenco | `decisions/ADR-004-diagrammi.md` → `{ element: ADR-004, view: 'ADR-004' }`; `decisions.md` → `{ entries: [ADR-001, ADR-002, …] }` | la proposta → `{ element: change:add-2fa, view: 'change:add-2fa' }`; la delta → `{ view: 'change:add-2fa/specs/auth/user-auth' }`; `tasks.md` → `{ view: 'change:add-2fa' }` |

In uscita dalla pipeline i risultati non hanno più niente del formato: una `Relation` come
`{ from: 'change:add-2fa', to: 'cap:auth/user-auth#user-login', type: 'modifies', role: 'modifies' }` diventa, nella
vista della change, il collegamento `change:add-2fa>modifies>cap:auth/user-auth` con il numero dei requisiti, che il
client disegna per ruolo.

### 3.5 I due formati

**Architecture-centric** (ADR-013, [format-archcentric.md](../format-archcentric.md)). Serve entrambe le categorie. Per le specifiche
rivendica `requirements.md`, `requirements/REQ-N-*.md` e `plans/PLAN-N-*.md`; per le decisioni architetturali
`decisions.md` e i file di `decisions/`, con i sinonimi delle cartelle. I suoi elementi sono requisiti (`requirement`,
anche quelli che ne contengono altri), ADR (`record`) con le loro decisioni (`decision`) e piani (`change`);
l'intestazione è l'identificatore. Le viste sono
`requirements`, `decisions`, `plans`, quella di ogni file di requisito (`Req-N`), di ogni ADR e di ogni piano.

**OpenSpec** (ADR-014). Serve solo le specifiche e rivendica i file sotto `openspec/`, o del progetto stesso se lo si
apre da quella cartella. Le capability sono gruppi (`cap:<percorso>`) che contengono i loro requisiti
(`cap:<percorso>#<nome>`); gli scenari sono testo del requisito.
Le change (`change:<nome>`, lo stesso in corso e in archivio) sono cambiamenti che contengono le decisioni del loro
`design.md` e mostrano l'avanzamento di `tasks.md`; le sezioni delta delle change in corso diventano relazioni di ruolo `modifies`
(`adds`, `modifies`, `removes`, `renames`). Lo stato si ricava da dove stanno i file. Le viste sono
`capabilities`, `changes`, quella di ogni capability, di ogni change e di ogni delta di una change in corso
(`change:<nome>/specs/<percorso>`); nelle viste delle change un requisito esterno è rappresentato dalla sua
capability.

I ruoli nei due formati, con il contenitore di ciascun elemento (il contenimento, sezione 4 del
[modello concettuale](../requirements/model.md)):

| Ruolo | Architecture-centric | OpenSpec |
|---|---|---|
| `group` | nessuno | capability (`cap:<percorso>`) |
| `requirement` | requisito (`Req-N`, `Req-N.x`), contenuto nel requisito padre | requisito (`cap:<percorso>#<nome>`), contenuto nella capability |
| `record` | ADR (`ADR-NNN`) | nessuno: OpenSpec non serve le decisioni architetturali |
| `decision` | decisione (`ADR-NNN/Dn`), contenuta nel suo ADR | decisione di design (`change:<nome>/Dn`), contenuta nella sua change |
| `change` | piano (`PLAN-N`), senza decisioni contenute | change (`change:<nome>`) |

Nel formato architecture-centric i requisiti non hanno un contenitore di un altro ruolo: un requisito padre (`Req-4`)
è a sua volta un requisito, con un suo testo, una priorità e uno stato, e si cita e si soddisfa come i suoi figli
(`Req-4.*` vale per lui e per tutti i discendenti). I file `requirements.md` e `requirements/REQ-N-*.md` sono
documenti, non elementi: danno solo la vista. In OpenSpec, invece, una capability non è una richiesta sul sistema ma
ne raccoglie i requisiti sotto uno scopo (`## Purpose`), quindi ha un ruolo suo, `group` (ADR-013 D2, ADR-014 D2).
Un ADR è nel caso opposto rispetto al requisito padre: contiene le sue decisioni ma non è una decisione, è il
registro che le raccoglie con titolo, stato e attributi, e per questo ha il ruolo `record`.

Le categorie (ADR-012 D3) sono le chiavi di `visualspec.settings` con cui si sceglie il formato:

| Categoria | Cosa comprende |
|---|---|
| `specifications` | requisiti, gruppi (capability), piani e change, e anche le decisioni di design dentro una change di OpenSpec (`design.md`) |
| `adrs` | gli ADR (`record`) e le loro decisioni |

Gli stessi elementi per formato:

| | Specifiche (`specifications`) | Decisioni architetturali (`adrs`) |
|---|---|---|
| Architecture-centric | requisiti, piani | ADR con le loro decisioni |
| OpenSpec | capability, requisiti, change con le loro decisioni di design | nessuno |

Una change di OpenSpec sta con le specifiche, come un piano: propone modifiche ai requisiti (le delta) e ne segue i
compiti, non registra una scelta di architettura che resta valida nel tempo. Le decisioni del suo `design.md` hanno
il ruolo `decision` come quelle di un ADR, ma appartengono alla change, quindi la categoria di una decisione è quella
del suo contenitore. Così OpenSpec serve solo le specifiche e un progetto può tenere gli ADR in un altro formato
(ADR-014 D1).

### 3.6 Composizione dei formati

All'apertura di un progetto il nucleo decide quale adattatore serve ciascuna categoria (ADR-012 D3, D4):

1. se `visualspec.settings` indica un adattatore per la categoria, vale quello; un formato sconosciuto, o che non
   serve quella categoria, produce un avviso e la categoria si riconosce come se il file non lo indicasse;
2. altrimenti ogni adattatore si valuta: le candidate sono quelle certe o, se non ce ne sono, quelle possibili. Con
   una candidata, quella è attiva, senza domande e senza scrivere niente;
3. con più candidate il server apre il progetto senza leggerlo e `/api/project` propone le combinazioni possibili,
   una candidata per categoria. Il client le mostra all'utente, e la scelta si salva in `visualspec.settings`;
4. una categoria senza candidate la serve l'adattatore dell'altra, se sa servirla; se nessuna categoria ha candidate,
   il primo adattatore (architecture-centric), come prima che i formati fossero più d'uno.

Il server elenca e osserva la cartella delle specifiche e le cartelle di tutti gli adattatori (`openspec/`), perché il
riconoscimento le guarda tutte; l'elenco dei file mostra quelle degli adattatori attivi, una radice per ciascuna se
sono più di una.

I formati attivi si vedono nell'interfaccia, con il comando per cambiarli. Il riconoscimento si ripete quando cambia
l'elenco dei file: una categoria vuota che riceve una sola candidata la attiva; una candidata nuova in una categoria
che ha già un adattatore non lo sostituisce, ma produce un avviso con il comando per scegliere.

Ogni file appartiene all'adattatore che lo rivendica per la sua categoria attiva; se due adattatori attivi
rivendicano lo stesso file, vale quello della categoria che viene prima (specifiche, poi decisioni architetturali),
con un avviso. Gli identificatori e le viste sono unici nell'intero progetto. Un link markdown verso un file di un
altro formato si risolve con l'indice dei percorsi: in un attributo di relazione è una relazione tipizzata, nel testo
una citazione; le forme testuali degli identificatori valgono solo nei file del formato che le definisce (ADR-012 D5).

```mermaid
flowchart TB
  apertura(["Apertura del progetto"])
  impostazioni{"visualspec.settings<br>indica un adattatore<br>per la categoria?"}
  attivo["Adattatore attivo"]
  detect["Ogni adattatore: detect<br>certo / possibile / niente"]
  candidate{"Candidate:<br>le certe, altrimenti<br>le possibili"}
  vuota["Categoria vuota"]
  scegliere["Stato 'formato da scegliere':<br>il client chiede all'utente"]
  salva["Scelta salvata in visualspec.settings"]

  apertura --> impostazioni
  impostazioni -->|"sì"| attivo
  impostazioni -->|"no"| detect
  detect --> candidate
  candidate -->|"una"| attivo
  candidate -->|"nessuna"| vuota
  candidate -->|"più di una"| scegliere
  scegliere --> salva
  salva --> attivo
%% graph:positions {"apertura":{"x":250,"y":12},"impostazioni":{"x":242,"y":136,"w":186,"h":110},"attivo":{"x":52,"y":820},"detect":{"x":255,"y":312},"candidate":{"x":255,"y":420},"vuota":{"x":492,"y":428},"scegliere":{"x":-96,"y":428,"w":172,"h":78},"salva":{"x":-96,"y":600}}
%% graph:waypoints {"impostazioni>attivo":[[222,191]]}
```

### 3.7 La lettura di un progetto

Il percorso è sempre lo stesso: lettura, risoluzione, proiezione. I passi generici chiedono agli adattatori attivi
nei punti in cui serve una regola di formato; il server tiene in memoria il progetto risolto e calcola da lì viste,
elenco dei file, dettaglio e ricerca a ogni richiesta.

```mermaid
sequenceDiagram
  participant S as server
  participant P as pipeline
  participant C as composizione
  participant A as adattatore
  participant K as kit
  S->>P: readProject(file e testi, impostazioni)
  P->>C: formati attivi per categoria
  C->>A: detect(percorsi, pochi testi)
  A-->>C: certo / possibile per categoria
  C-->>P: un adattatore per categoria (o "da scegliere")
  loop ogni file
    P->>A: claim(percorso, categorie attive)
    A-->>P: tipo di documento, oppure niente
  end
  loop ogni file rivendicato
    P->>K: struttura del documento (token, titoli)
    P->>A: read(file, struttura)
    A->>K: attributi, sezioni, link
    A-->>P: DocumentContent (elementi, riferimenti grezzi, avvisi)
  end
  P->>A: link(documenti)
  A-->>P: duplicati tolti, contenitori, avvisi
  S->>P: resolveProject(contenuto)
  P->>A: relation(attributo, elemento)
  P->>C: link verso altri formati (indice dei percorsi)
  P->>A: resolve(): elementi superati
  P-->>S: ResolvedProject
  S->>P: projectView(progetto, vista)
  P->>A: views(): elementi interni della vista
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
- **Scelta dei formati**: la domanda all'apertura di un progetto con un riconoscimento ambiguo, e il comando che
  mostra i formati attivi e permette di cambiarli (sezione 3.6).
- **Elenco dei file** (`files/`): l'albero delle viste di raccolta e dei file, una radice per ogni cartella
  rivendicata se sono più di una. L'icona di una vista di raccolta o di un file dipende dal ruolo dei suoi elementi;
  la maniglia che ne cambia la larghezza è `content/resizer.ts`, la stessa del pannello di dettaglio.
- **Vista grafica** (`graph/`):
  - `graph-view.ts` è il componente Angular che la ospita;
  - `diagram.ts` è l'unico file che usa JointJS: nodi, collegamenti, spostamenti, zoom, selezione. Durante un
    trascinamento non scrive stato di Angular (ADR-005 D3);
  - `notation.ts` e `shapes.ts` danno forme, colori e ancoraggi della notazione: forme e colori dipendono dal ruolo
    dell'elemento e della relazione, mai dal formato; in testa al nodo c'è l'intestazione;
  - `layout.ts`, `layout-engine.ts` ed `elk.worker.ts` calcolano il layout automatico con ELK in un worker
    (ADR-007); `incremental.ts` posiziona i nodi nuovi di una vista salvata;
  - `layout-store.ts` invia al server le modifiche del layout, una richiesta alla volta.
- **Vista documento** (`document/document-view.ts`): mostra l'HTML che arriva dal server, inserito dalla direttiva
  `content/rich-html.ts` dopo averlo ripulito con DOMPurify; i clic sui riferimenti diventano navigazione. I
  diagrammi del documento sono disegnati da `diagram/draw.ts` con archyne-render, o con Mermaid se archyne-render non
  li sa disegnare.
- **Editor dei diagrammi** (`diagram/diagram-editor.ts`): l'unico componente che conosce archyne. Lo carica in un
  iframe, gli passa il testo del diagramma e salva sul server le modifiche, gestendo i conflitti (ADR-004).
- **Pannello di dettaglio** (`detail/`): il tipo del formato e il formato dell'elemento selezionato, i suoi
  attributi, il testo e le relazioni (Requisito 10).
- **Ricerca** (`search/`), **filtri** (`filters/`) e **avvisi** (`warnings/`): la casella di ricerca, il pannello
  dei filtri delle viste (per ruolo, stato, priorità e tipo di relazione) e l'elenco degli avvisi (Requisiti 11 e
  14).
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
    class Formati["Scelta dei formati"] {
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

Il diagramma non mostra le chiamate al server: guscio, scelta dei formati, vista documento, pannello di dettaglio, ricerca, filtri,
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

La risposta dice anche i formati (`formats`): quelli che l'applicazione sa leggere, e per ciascuna categoria il
formato attivo, da dove viene (`impostazioni`, `riconoscimento`, oppure `predefinito` per una categoria senza
candidate) e le candidate del riconoscimento; le combinazioni da proporre, la prima quella in uso. Con un
riconoscimento ambiguo `choose` è vero: il progetto è aperto ma non letto, e le combinazioni sono quelle delle
candidate (sezione 3.6).

```json
{
  "folder": "/percorso/del/progetto/spec", "name": "spec", "specRoot": "",
  "formats": {
    "available": [
      {"id": "architecture-centric", "name": "architecture-centric",
       "categories": ["specifications", "adrs"]},
      {"id": "openspec", "name": "OpenSpec", "categories": ["specifications"]}
    ],
    "categories": {
      "specifications": {"candidates": ["architecture-centric"], "format": "architecture-centric",
                     "source": "riconoscimento"},
      "adrs": {"candidates": ["architecture-centric"], "format": "architecture-centric",
                                   "source": "riconoscimento"}
    },
    "choose": false,
    "choices": [{"specifications": "architecture-centric", "adrs": "architecture-centric"}]
  }
}
```

`PUT /api/formats` con `{"formats": {"specifications": "openspec"}}`: salva la combinazione scelta in
`visualspec.settings` e rilegge il progetto con quei formati; risponde come `GET /api/project`. Un formato che non
serve la categoria indicata è un errore 400. Le altre schede ricevono la notifica `apertura`.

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

`GET /api/files`: le viste di raccolta presenti, con il nome che dà loro il formato e i ruoli dei loro elementi; le
radici dell'elenco (`roots`: la cartella delle specifiche e quelle dei formati attivi, relative al progetto); i file
con il tipo di documento che il formato ha rivendicato (`kind`), il ruolo dei loro elementi, titolo, elemento e
avvisi; gli avvisi del progetto, compresi quelli sui formati; i tipi di relazione usati, con il loro ruolo (per i
filtri); il numero delle voci orfane del layout.

```json
{
  "views": ["all", "requirements", "decisions", "plans"],
  "collections": {
    "requirements": {"label": {"it": "Requisiti", "en": "Requirements"}, "roles": ["requirement"]},
    "decisions": {"label": {"it": "Decisioni", "en": "Decisions"}, "roles": ["record", "decision"]},
    "plans": {"label": {"it": "Piani", "en": "Plans"}, "roles": ["change"]}
  },
  "roots": [""],
  "files": [
    {
      "path": "decisions/ADR-001-posizionamento-nodi-tramite-annotazioni.md",
      "kind": "adr-file",
      "role": "record",
      "warnings": [],
      "title": "Posizionamento dei nodi tramite annotazioni",
      "element": {"id": "ADR-001", "header": "ADR-001", "title": "Posizionamento dei nodi tramite annotazioni",
                  "status": "accettato", "view": "ADR-001", "line": 1},
      "view": "ADR-001"
    },
    {"path": "decisions/model.md", "kind": "markdown", "warnings": [], "title": "Struttura dei componenti"},
    "…"
  ],
  "warnings": [],
  "relationTypes": [{"type": "related", "label": "Correlato", "role": "related"},
                    {"type": "satisfies", "label": "Soddisfa", "role": "satisfies"}, "…"],
  "layoutOrphans": 0
}
```

### 6.3 Viste grafiche

`GET /api/view?id=...`: i nodi e i collegamenti di una vista, proiettati dal modello in memoria. `id` è `all` oppure
una vista che un formato dichiara: `requirements`, `decisions`, `plans` e la vista di un documento (`Req-10`,
`ADR-006`, `PLAN-1`) nel formato architecture-centric, `capabilities`, `changes`, `cap:<percorso>` e
`change:<nome>` in OpenSpec. Ogni nodo porta il ruolo, il tipo del formato con le sue etichette e l'intestazione;
ogni collegamento il suo ruolo. Le opzioni, facoltative, sono i filtri della vista:

- `without`: i ruoli che la vista d'insieme esclude, separati da virgole (`without=record,change`);
- `citations`, `external`, `incoming`: citazioni, nodi esterni e relazioni in ingresso, con `1` o `0`;
- `kinds` (i ruoli: `group`, `requirement`, `record`, `decision`, `change`), `priorities` (`alta`, `media`, `bassa`, `nessuna`), `statuses`
  (`accettato`, `implementato`, `superato`, `nessuno`, …), `relationTypes` e `hiddenRelationTypes`: liste separate
  da virgole.

Una vista automatica non ha `layout`: la dispone il client con ELK. `GET /api/view?id=Req-10`:

```json
{
  "id": "Req-10",
  "nodes": [
    {"id": "Req-10", "role": "requirement",
     "formatType": {"id": "requirement", "label": {"it": "Requisito", "en": "Requirement"}}, "header": "Req-10",
     "title": "L'utente può consultare il contenuto di un elemento e navigare tra gli elementi collegati",
     "external": false, "view": "Req-10", "status": "implementato", "priority": "alta"},
    {"id": "ADR-006", "role": "record", "formatType": {"id": "adr", "label": {"it": "ADR", "en": "ADR"}},
     "header": "ADR-006", "title": "I documenti sono letti solo nel server, con markdown-it",
     "external": true, "view": "ADR-006", "status": "accettato", "decisions": 5},
    "…"
  ],
  "links": [
    {"key": "ADR-006>related>Req-10", "from": "ADR-006", "to": "Req-10",
     "type": "related", "label": "Correlato", "role": "related", "count": 1},
    {"key": "PLAN-1>implements>Req-10", "from": "PLAN-1", "to": "Req-10",
     "type": "implements", "label": "Realizza", "role": "implements", "count": 1},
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
    {"id": "ADR-006", "role": "record", "formatType": {"id": "adr", "label": {"it": "ADR", "en": "ADR"}},
     "header": "ADR-006", "title": "I documenti sono letti solo nel server, con markdown-it",
     "external": false, "view": "ADR-006", "status": "accettato", "decisions": 5},
    {"id": "ADR-006/D1", "role": "decision",
     "formatType": {"id": "decision", "label": {"it": "Decisione", "en": "Decision"}}, "header": "D1",
     "title": "Il markdown si legge solo nel server, con markdown-it", "external": false, "view": "ADR-006"},
    "…"
  ],
  "links": [
    {"key": "ADR-006>containment>ADR-006/D1", "from": "ADR-006", "to": "ADR-006/D1",
     "type": "containment", "label": "containment", "role": "containment", "count": 1},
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

`GET /api/element?id=...`: il dettaglio di un elemento per il pannello di dettaglio (Requisito 10): ruolo, tipo del
formato, formato e intestazione, il contenitore e gli elementi contenuti, attributi, testo
in HTML marcato come nei documenti, diagrammi, relazioni in uscita e in ingresso con i punti in cui sono scritte,
riferimenti non risolti e avvisi. L'identificatore di una decisione contiene la barra: `ADR-006/D1`.
`GET /api/element?id=Req-10`:

```json
{
  "id": "Req-10",
  "role": "requirement",
  "formatType": {"id": "requirement", "label": {"it": "Requisito", "en": "Requirement"}},
  "format": {"id": "architecture-centric", "name": "architecture-centric",
             "categories": ["specifications", "adrs"]},
  "header": "Req-10",
  "title": "L'utente può consultare il contenuto di un elemento e navigare tra gli elementi collegati",
  "status": "implementato",
  "priority": "alta",
  "path": "requirements/REQ-10-consultazione-e-navigazione.md",
  "line": 1,
  "view": "Req-10",
  "attributes": [{"name": "Priorità", "value": "alta", "html": "alta"},
                 {"name": "Stato", "value": "🟢 implementato", "html": "🟢 implementato"}],
  "html": "<p>La proposal indica come problema la difficoltà di leggere documenti lunghi…</p>\n<ul>…(<a href=\"#\" class=\"vs-ref\" data-ref=\"Req-4\">Requisito 4</a>).</li>\n</ul>\n",
  "diagrams": [],
  "outgoing": [
    {"type": "citation", "label": "citation", "role": "citation",
     "element": {"id": "Req-4", "role": "requirement", "header": "Req-4",
                 "title": "Ogni documento del progetto ha una vista dedicata, scelta da un elenco dei file", "view": "Req-4"},
     "sources": [{"path": "requirements/REQ-10-consultazione-e-navigazione.md", "line": 15}]},
    "…"
  ],
  "incoming": [
    {"type": "citation", "label": "citation", "role": "citation",
     "element": {"id": "Req-11", "role": "requirement", "header": "Req-11",
                 "title": "L'utente può cercare e filtrare gli elementi", "view": "Req-11"},
     "sources": [{"path": "requirements/REQ-11-ricerca-e-filtri.md", "line": 18}]},
    "…"
  ],
  "unresolved": [],
  "warnings": []
}
```

`GET /api/search?q=...&limit=N`: la ricerca su identificatore, titolo e testo (Requisito 11), in tutti i formati
attivi; gli identificatori scritti nel testo cercato si riconoscono con le regole di ciascun formato. `field` dice dove
l'elemento è stato trovato; per il testo c'è anche il brano intorno alla parola. `GET /api/search?q=layout
automatico&limit=3`:

```json
{
  "query": "layout automatico",
  "results": [
    {"id": "ADR-007", "role": "record", "header": "ADR-007", "title": "Layout automatico con ELK nel client, e viste fissate alla prima modifica",
     "path": "decisions/ADR-007-layout-automatico.md", "view": "ADR-007", "field": "title"},
    {"id": "Req-5", "role": "requirement", "header": "Req-5",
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
- la scelta dei formati, all'apertura di un progetto ambiguo o dal comando che li cambia, scrive
  `visualspec.settings` (sezione 3.6);
- `PUT /api/layout` salva il layout di una vista, `DELETE /api/layout?view=...[&direction=...]` la riporta al
  layout automatico, `POST /api/layout/orphans` elimina le voci orfane (ADR-001, ADR-007);
- `PUT /api/diagram` scrive un diagramma se ha ancora il testo di partenza, altrimenti risponde 409 con il motivo;
  `POST /api/diagram` crea un file di diagramma (ADR-004 D3).

Le notifiche passano dal WebSocket `/api/events` (ADR-008), che non si apre dalla barra degli indirizzi: i suoi
messaggi si vedono negli strumenti di sviluppo del browser, nella scheda della rete, filtrando le connessioni
WebSocket.
