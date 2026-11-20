# Struttura dei componenti

Questo documento descrive i componenti dell'applicazione così come sono nel codice: quali girano nel server, quali
nel browser e come comunicano. Deriva dagli ADR di questa cartella, in particolare ADR-002 (server locale e browser),
ADR-005 (TypeScript, Node, Angular), ADR-006 (lettura dei documenti nel server) e ADR-010 (struttura del repository),
e usa il vocabolario del [modello concettuale](../requirements/model.md). La prosa fa fede; i diagrammi la
illustrano. Mermaid non ha un diagramma dei componenti UML: i diagrammi usano quello delle classi, con lo stereotipo
`component` per i componenti e i namespace per i luoghi in cui girano.

## 1. Visione d'insieme

L'applicazione è un processo Node, avviato con il comando `visualspec`, che ascolta solo su 127.0.0.1, e una scheda
del browser che lo usa (ADR-002 D1). I componenti stanno in tre luoghi:

- **il disco**: la cartella delle specifiche del progetto aperto, con i documenti, i file di diagramma e il file di
  layout `visualspec.layout`. Solo il server la legge e la scrive;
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
    class CartellaSpecifiche["Cartella delle specifiche"] {
      <<data>>
      documenti markdown
      file .mermaid
      visualspec.layout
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
      lettura
      risoluzione
      proiezione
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
  chiusura del progetto, Requisito 7), `/api/folders` (selettore delle cartelle), `/api/files`, `/api/view`,
  `/api/document`, `/api/element`, `/api/search`, `/api/layout` e `/api/layout/orphans` (ADR-001), `/api/diagram`
  (ADR-004 D3), `/api/health`. Non contiene logica del dominio: traduce le richieste in chiamate al progetto aperto
  e al nucleo.
- **Notifiche** (`http/events.ts`): il WebSocket `/api/events`, con gli stessi controlli dell'API, che manda alle
  schede i cambiamenti del progetto e del layout con un numero di revisione (ADR-008).
- **Progetto aperto** (`project/project.ts`): tiene in memoria i testi dei documenti e il progetto risolto dal
  nucleo, applica subito le modifiche del layout e le scrive poco dopo, scrive i diagrammi controllando il testo di
  partenza, e rilegge i soli file cambiati quando la cartella cambia. Il cambio di progetto e l'avvio
  dell'osservazione sono in `http/live.ts`.
- **Osservazione della cartella** (`project/watch.ts`): chokidar segnala i cambiamenti della cartella delle
  specifiche, raggruppati dopo un breve silenzio (ADR-008 D1).
- **File system** (`project/fs.ts`, `project/folders.ts`): l'unico punto che tocca il disco. Elenca e legge i file
  del progetto senza uscire dalla sua cartella; il selettore delle cartelle restituisce solo nomi di sottocartelle
  (ADR-002 D2).
- **Nucleo** (`@visualspec/core`): TypeScript senza API di Node né del DOM, che riceve testi e restituisce dati
  (ADR-005 D1, ADR-006):
  - `markdown.ts`: l'unica configurazione di markdown-it, usata sia per il modello sia per l'HTML;
  - `read/`: lettura dei documenti in elementi e riferimenti grezzi, riconoscimento dei file, gerarchia;
  - `resolve/`: risoluzione dei riferimenti in relazioni tipizzate, con i loro avvisi;
  - `project/`: proiezione nelle viste e risposte per elenco dei file, dettaglio di un elemento e ricerca;
  - `render/`: HTML dei documenti, con i riferimenti come link e i diagrammi come segnaposto numerati;
  - `layout/`: lettura e scrittura di `visualspec.layout` e ricerca delle voci orfane (ADR-001);
  - `diagrams.ts`: i blocchi di diagramma di un documento e la loro sostituzione sicura (ADR-004 D3).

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
    class Lettura["read/"] {
      <<component>>
    }
    class Risoluzione["resolve/"] {
      <<component>>
    }
    class Proiezione["project/"] {
      <<component>>
      viste, file, dettaglio, ricerca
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
  Progetto ..> Lettura
  Progetto ..> Risoluzione
  Progetto ..> Layout
  Progetto ..> Diagrammi
  API ..> Proiezione
  API ..> HTML
  Lettura ..> Markdown
  HTML ..> Markdown
  Diagrammi ..> Markdown
%% graph:positions {"Server":{"x":24,"y":12,"w":1034,"h":619},"Nucleo":{"x":31,"y":711,"w":1214,"h":218},"CLI":{"x":372,"y":-12},"ServerHTTP":{"x":372,"y":84},"Sicurezza":{"x":10,"y":48},"API":{"x":183,"y":216},"Progetto":{"x":465,"y":387},"FileSystem":{"x":10,"y":420},"Notifiche":{"x":665,"y":32},"Markdown":{"x":533,"y":131},"Lettura":{"x":533,"y":53},"Risoluzione":{"x":857,"y":21},"Proiezione":{"x":16,"y":40},"HTML":{"x":278,"y":53},"Layout":{"x":1013,"y":97},"Diagrammi":{"x":749,"y":131},"Osservazione":{"x":828,"y":252}}
%% graph:waypoints {"Progetto>Risoluzione":[[899,482]],"Progetto>Layout":[[1056,490]]}
```

## 3. Componenti del browser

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
- **Elenco dei file** (`files/`): l'albero delle viste di raccolta e dei file, con le icone di categoria; la
  maniglia che ne cambia la larghezza è `content/resizer.ts`, la stessa del pannello di dettaglio.
- **Vista grafica** (`graph/`):
  - `graph-view.ts` è il componente Angular che la ospita;
  - `diagram.ts` è l'unico file che usa JointJS: nodi, collegamenti, spostamenti, zoom, selezione. Durante un
    trascinamento non scrive stato di Angular (ADR-005 D3);
  - `notation.ts` e `shapes.ts` danno forme, colori e ancoraggi della notazione;
  - `layout.ts`, `layout-engine.ts` ed `elk.worker.ts` calcolano il layout automatico con ELK in un worker
    (ADR-007); `incremental.ts` posiziona i nodi nuovi di una vista salvata;
  - `layout-store.ts` invia al server le modifiche del layout, una richiesta alla volta.
- **Vista documento** (`document/document-view.ts`): mostra l'HTML che arriva dal server, inserito dalla direttiva
  `content/rich-html.ts` dopo averlo ripulito con DOMPurify; i clic sui riferimenti diventano navigazione. I
  diagrammi del documento sono disegnati da `diagram/draw.ts` con archyne-render, o con Mermaid se archyne-render non
  li sa disegnare.
- **Editor dei diagrammi** (`diagram/diagram-editor.ts`): l'unico componente che conosce archyne. Lo carica in un
  iframe, gli passa il testo del diagramma e salva sul server le modifiche, gestendo i conflitti (ADR-004).
- **Pannello di dettaglio** (`detail/`): attributi, testo e relazioni dell'elemento selezionato (Requisito 10).
- **Ricerca** (`search/`), **filtri** (`filters/`) e **avvisi** (`warnings/`): la casella di ricerca, il pannello
  dei filtri delle viste e l'elenco degli avvisi (Requisiti 11 e 14).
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

Il diagramma non mostra le chiamate al server: guscio, vista documento, pannello di dettaglio, ricerca, filtri,
avvisi, editor e salvataggio del layout chiedono ciascuno all'API JSON ciò che mostrano o modificano, e le notifiche
arrivano dal servizio `live/`.

## 4. Il percorso di un documento

L'apertura di un documento nella vista documento mostra come i compiti sono divisi. Il documento si scompone solo
nel server, con l'unica configurazione di markdown-it del nucleo (ADR-006 D1). Il testo si legge due volte, per il
modello in memoria e per la vista documento; la vista grafica non lo rilegge:

- **per il modello in memoria** (`read/` e `resolve/`): all'apertura del progetto e a ogni cambiamento del file, il
  nucleo ricava dai token gli elementi, i loro attributi, i riferimenti e i blocchi di diagramma, e risolve i
  riferimenti in relazioni (i passi di lettura e risoluzione del [modello concettuale](../requirements/model.md)).
  Il modello resta in memoria nel progetto aperto; l'elenco dei file, il dettaglio, la ricerca e gli avvisi si
  ricavano da lì a ogni richiesta;
- **per la vista grafica** (`project/`): quando il client chiede una vista, il nucleo non rilegge i documenti ma
  proietta il modello in memoria: sceglie gli elementi e le relazioni della vista, applica i filtri e produce nodi e
  collegamenti, con il layout salvato se c'è. Il client li dispone (con ELK o con il layout salvato) e li disegna;
- **per la vista documento** (`render/`): quando il client chiede il documento, il nucleo ripassa il testo con
  markdown-it e produce l'HTML dagli stessi token, con le parti marcate al loro posto. Usa anche il modello in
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
- `<a class="vs-ref" data-ref="Req-10">` per un riferimento a un elemento;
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
  participant Nucleo as Nucleo render/ (server)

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

## 5. Le chiamate dell'API

L'API JSON si può consultare anche dal browser, per vedere il risultato di ogni chiamata. Si apre l'indirizzo che il
server stampa all'avvio, con il token (`http://127.0.0.1:PORTA/?token=...`): il server mette il token in un cookie,
e da quel momento le chiamate GET si scrivono nella barra degli indirizzi, sulla stessa porta. I percorsi dei file
sono quelli restituiti da `/api/files`. Un errore è una risposta con il codice HTTP e `{"error": "..."}`.

Gli esempi che seguono vengono dai documenti di questa cartella; `…` indica le parti tolte. I tipi completi sono nel
pacchetto `@visualspec/protocol`.

### 5.1 Server e progetto

`GET /api/health`: il nome e la versione del server.

```json
{"name": "visualspec", "version": "0.1.0"}
```

`GET /api/project`: il progetto aperto, con la cartella delle specifiche relativa alla cartella del progetto (`spec`,
oppure vuota se le specifiche sono nella cartella stessa). Senza progetto aperto, `folder` è `null`.

```json
{"folder": "/percorso/del/progetto/spec", "name": "spec", "specRoot": ""}
```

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

### 5.2 Elenco dei file

`GET /api/files`: le viste di raccolta presenti, i file con categoria, titolo, elemento e avvisi, gli avvisi del
progetto, i tipi di relazione usati (per i filtri) e il numero delle voci orfane del layout.

```json
{
  "views": ["all", "requirements", "decisions", "plans"],
  "files": [
    {
      "path": "decisions/ADR-001-posizionamento-nodi-tramite-annotazioni.md",
      "kind": "adr-file",
      "warnings": [],
      "title": "Posizionamento dei nodi tramite annotazioni",
      "element": {"id": "ADR-001", "title": "Posizionamento dei nodi tramite annotazioni",
                  "status": "accettato", "view": "ADR-001", "line": 1},
      "view": "ADR-001"
    },
    {"path": "decisions/model.md", "kind": "markdown", "warnings": [], "title": "Struttura dei componenti"},
    "…"
  ],
  "warnings": [],
  "relationTypes": [{"type": "correlato", "label": "Correlato"}, {"type": "soddisfa", "label": "Soddisfa"}, "…"],
  "layoutOrphans": 0
}
```

### 5.3 Viste grafiche

`GET /api/view?id=...`: i nodi e i collegamenti di una vista, proiettati dal modello in memoria. `id` è `all`,
`requirements`, `decisions`, `plans` oppure la vista di un documento (`Req-10`, `ADR-006`, `PLAN-1`). Le opzioni,
facoltative, sono i filtri della vista:

- `requirements`, `adrs` (o `decisions`), `plans`: le parti della vista d'insieme, con `1` o `0`;
- `citations`, `external`, `incoming`: citazioni, nodi esterni e relazioni in ingresso, con `1` o `0`;
- `kinds` (`requirement`, `decision`, `plan`), `priorities` (`alta`, `media`, `bassa`, `nessuna`), `statuses`
  (`accettato`, `implementato`, `superato`, `nessuno`, …), `relationTypes` e `hiddenRelationTypes`: liste separate
  da virgole.

Una vista automatica non ha `layout`: la dispone il client con ELK. `GET /api/view?id=Req-10`:

```json
{
  "id": "Req-10",
  "nodes": [
    {"id": "Req-10", "kind": "requirement",
     "title": "L'utente può consultare il contenuto di un elemento e navigare tra gli elementi collegati",
     "external": false, "view": "Req-10", "status": "implementato", "priority": "alta"},
    {"id": "ADR-006", "kind": "adr", "title": "I documenti sono letti solo nel server, con markdown-it",
     "external": true, "view": "ADR-006", "status": "accettato", "decisions": 5},
    "…"
  ],
  "links": [
    {"key": "ADR-006>correlato>Req-10", "from": "ADR-006", "to": "Req-10",
     "type": "correlato", "label": "Correlato", "count": 1},
    {"key": "PLAN-1>realizza>Req-10", "from": "PLAN-1", "to": "Req-10",
     "type": "realizza", "label": "Realizza", "count": 1},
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
      "ADR-001>contenimento>ADR-001/D1": {"route": "orthogonal", "points": [[742, 87], [742, 67]]},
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
    {"id": "ADR-006", "kind": "adr", "title": "I documenti sono letti solo nel server, con markdown-it",
     "external": false, "view": "ADR-006", "status": "accettato", "decisions": 5},
    {"id": "ADR-006/D1", "kind": "decision", "title": "Il markdown si legge solo nel server, con markdown-it",
     "external": false, "view": "ADR-006"},
    "…"
  ],
  "links": [
    {"key": "ADR-006>contenimento>ADR-006/D1", "from": "ADR-006", "to": "ADR-006/D1",
     "type": "contenimento", "label": "contenimento", "count": 1},
    "…"
  ],
  "frame": {"zoom": 0.98, "origin": [-78, -170]}
}
```

### 5.4 Documenti, elementi e ricerca

`GET /api/document?path=...`: l'HTML marcato di un documento e il testo dei suoi diagrammi (sezione 4).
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

`GET /api/element?id=...`: il dettaglio di un elemento per il pannello di dettaglio (Requisito 10): attributi, testo
in HTML marcato come nei documenti, diagrammi, relazioni in uscita e in ingresso con i punti in cui sono scritte,
riferimenti non risolti e avvisi. L'identificatore di una decisione contiene la barra: `ADR-006/D1`.
`GET /api/element?id=Req-10`:

```json
{
  "id": "Req-10",
  "kind": "requirement",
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
    {"type": "citazione", "label": "citazione",
     "element": {"id": "Req-4", "kind": "requirement",
                 "title": "Ogni documento del progetto ha una vista dedicata, scelta da un elenco dei file", "view": "Req-4"},
     "sources": [{"path": "requirements/REQ-10-consultazione-e-navigazione.md", "line": 15}]},
    "…"
  ],
  "incoming": [
    {"type": "citazione", "label": "citazione",
     "element": {"id": "Req-11", "kind": "requirement", "title": "L'utente può cercare e filtrare gli elementi", "view": "Req-11"},
     "sources": [{"path": "requirements/REQ-11-ricerca-e-filtri.md", "line": 18}]},
    "…"
  ],
  "unresolved": [],
  "warnings": []
}
```

`GET /api/search?q=...&limit=N`: la ricerca su identificatore, titolo e testo (Requisito 11). `field` dice dove
l'elemento è stato trovato; per il testo c'è anche il brano intorno alla parola. `GET /api/search?q=layout
automatico&limit=3`:

```json
{
  "query": "layout automatico",
  "results": [
    {"id": "ADR-007", "kind": "adr", "title": "Layout automatico con ELK nel client, e viste fissate alla prima modifica",
     "path": "decisions/ADR-007-layout-automatico.md", "view": "ADR-007", "field": "title"},
    {"id": "Req-5", "kind": "requirement",
     "title": "Il posizionamento dei nodi nella vista grafica è deciso dall'utente",
     "path": "requirements/REQ-05-posizionamento-dei-nodi.md", "view": "Req-5", "field": "text",
     "excerpt": "…Il posizionamento dei nodi nella vista grafica all'inizio è automatico, ma l'utente può spostare i nodi a piacere e il s…"},
    "…"
  ]
}
```

### 5.5 Diagrammi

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

### 5.6 Chiamate che modificano

Queste chiamate non si fanno dalla barra degli indirizzi; scrivono davvero sul disco, quindi vanno provate su una
copia della cartella:

- `POST /api/project` apre un progetto, `DELETE /api/project` lo chiude (Requisito 7);
- `PUT /api/layout` salva il layout di una vista, `DELETE /api/layout?view=...[&direction=...]` la riporta al
  layout automatico, `POST /api/layout/orphans` elimina le voci orfane (ADR-001, ADR-007);
- `PUT /api/diagram` scrive un diagramma se ha ancora il testo di partenza, altrimenti risponde 409 con il motivo;
  `POST /api/diagram` crea un file di diagramma (ADR-004 D3).

Le notifiche passano dal WebSocket `/api/events` (ADR-008), che non si apre dalla barra degli indirizzi: i suoi
messaggi si vedono negli strumenti di sviluppo del browser, nella scheda della rete, filtrando le connessioni
WebSocket.
