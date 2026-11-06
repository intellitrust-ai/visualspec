# ADR 003 - I diagrammi sono disegnati con JointJS

- **Stato:** 🟡 proposto
- **Data:** 2026-11-06
- **Correlato:** [Req-3.1](../requirements.md#req-3.1), [Req-5](../requirements.md#req-5), [Req-5.1](../requirements.md#req-5.1), [Req-16](../requirements.md#req-16)
- **Presuppone:** [ADR-1](./ADR-001-posizionamento-nodi-tramite-annotazioni.md), [ADR-2](./ADR-002-server-locale-e-browser.md)

## Contesto

La vista grafica è la parte principale del client (ADR-002). Le richieste più impegnative per una libreria di
diagrammi sono:
- **nodi con compartimento**: il nodo di un ADR elenca le sue decisioni, e i collegamenti di una decisione si
  agganciano alla sua riga (Requisito 3.1);
- **frecce modificabili dall'utente**: snodi da aggiungere, spostare e togliere, punti di ancoraggio da spostare,
  percorso diretto od ortogonale, tutto da salvare e ripristinare (Requisito 5, ADR-001);
- **layout automatico** per i nodi senza posizione salvata (Requisiti 5 e 5.1);
- **prestazioni** con almeno 300 requisiti e 50 ADR (Requisito 16);
- licenza open source e nessuna risorsa esterna (Requisito 6).

Per scegliere sono stati costruiti tre prototipi dello stesso scenario, in `prototypes/diagram-lib/`, con i dati
estratti dai documenti di `spec/` (31 elementi, 41 collegamenti) e con un grafo sintetico (350 elementi,
468 collegamenti). Tutti usano elkjs per il layout automatico.

## Opzioni considerate

**JointJS** (`@joint/core` 4.3, MPL-2.0, indipendente dal framework). Le decisioni sono porte larghe quanto il nodo,
e i collegamenti si agganciano alla riga senza altro codice. Gli strumenti dei collegamenti già pronti coprono snodi,
segmenti, ancoraggi e cambio di percorso; il router `manhattan` aggira i nodi. Il prototipo richiede circa 320 righe.
Il punto debole sono le prestazioni del router `manhattan` sul grafo grande: con tutti i 468 collegamenti in
`manhattan`, il primo disegno richiede 1,7 s e il trascinamento del nodo più collegato scende a circa 20 fotogrammi
al secondo. Con i percorsi calcolati da ELK resta fluido (circa 10 ms per fotogramma). Le funzioni a pagamento di
JointJS+ (annulla/ripeti, minimappa, selezione multipla) non servono ai requisiti.

**React Flow** (`@xyflow/react` 12.12, MIT, solo React). Nodi personalizzati e maniglie dentro le righe funzionano
bene, e lo spostamento degli ancoraggi è già pronto. Snodi modificabili e percorsi ortogonali che li attraversano non
ci sono nella versione gratuita (esiste solo un esempio in React Flow Pro): vanno scritti da noi, e il prototipo ne ha
una versione semplice che non aggira i nodi. Prestazioni buone (trascinamento fluido sul grafo grande).
Circa 390 righe. Impone React come framework.

**maxGraph** (`@maxgraph/core` 0.25, Apache-2.0, indipendente dal framework; è il successore di mxGraph, il motore di
draw.io). Compartimenti come celle figlie di un contenitore, editing delle frecce quasi completo, prestazioni le
migliori dei tre (durante il trascinamento si muove solo un'anteprima). Però è ancora 0.x: le API per aggiungere e
togliere gli snodi sono dichiarate sperimentali e "non raccomandate per la produzione", i tipi TypeScript sono
incompleti, la documentazione è scarsa, il routing ortogonale proprio attraversa i nodi, e gli ancoraggi si spostano
solo su punti fissi del perimetro. Circa 245 righe.

Giudizio dei prototipi (da 1 a 5):

| | JointJS | React Flow | maxGraph |
|---|---|---|---|
| Compartimenti e porte | 5 | 4 | 4 |
| Modifica delle frecce (Requisito 5) | 5 | 2 | 4 |
| Integrazione con ELK | 3 | 3 | 3 |
| Prestazioni | 3 | 4 | 5 |
| Facilità di sviluppo | 4 | 4 | 2 |
| Bundle gzip (di cui ELK circa 480 kB) | 605 kB | 597 kB | 568 kB |

Scartate senza prototipo: Cytoscape.js (orientata all'analisi di grafi, editing di snodi e ancoraggi limitato) e le
librerie di layout senza editing (es. solo ELK + SVG scritto a mano).

## Decisioni

### D1. La vista grafica usa JointJS core

Si usa `@joint/core`, la versione open source di JointJS, senza componenti di JointJS+. È l'unica delle tre che copre
il Requisito 5 con strumenti già pronti e stabili, e i compartimenti del Requisito 3.1 con le porte. Non vincola la
scelta del framework del client.

### D2. Le decisioni sono porte del nodo dell'ADR

Ogni decisione è una porta del nodo dell'ADR, disegnata come una riga del compartimento. Un collegamento che riguarda
una decisione ha come estremo la porta, non il nodo (model.md, sezione 5). La vista di dettaglio, dove le decisioni
sono nodi, non ne ha bisogno.

### D3. Il router `manhattan` si usa solo dove serve

Per contenere il costo del router `manhattan` (Requisito 16):
- i collegamenti senza forma salvata usano il percorso calcolato dal layout automatico, salvato come snodi;
- l'utente che sceglie il percorso ortogonale per un collegamento ottiene un percorso ad angoli retti che passa per i
  suoi snodi, senza ricalcolo continuo;
- il ricalcolo che aggira i nodi (`manhattan`) avviene solo per i collegamenti toccati da un'azione dell'utente e alla
  fine del trascinamento, non a ogni fotogramma.

Prima di procedere con lo sviluppo, il prototipo JointJS va esteso con queste regole e misurato di nuovo sul grafo
grande: l'obiettivo è un trascinamento a 60 fotogrammi al secondo. Se non viene raggiunto, questa decisione va
rivista.

### D4. La libreria resta dietro un confine

Il resto del client non usa direttamente i tipi di JointJS: la vista riceve nodi e collegamenti del modello
(model.md, sezione 5) e restituisce le modifiche del layout nel formato di ADR-001. Questo limita il costo di un
cambio di libreria, ad esempio verso maxGraph quando arriverà alla versione 1.

## Conseguenze

- Il Requisito 5 si realizza con poco codice nostro; il rischio si sposta sulle prestazioni (D3), da verificare
  subito.
- MPL-2.0 è una licenza copyleft a livello di file: si può usare JointJS senza vincoli sul nostro codice, ma eventuali
  modifiche ai file di JointJS vanno pubblicate. Non si prevede di modificarli.
- elkjs (EPL-2.0) pesa circa 480 kB gzip: per un'applicazione locale non è un problema, ma conviene eseguirlo in un
  web worker per non bloccare l'interfaccia durante il layout.
- In tutti e tre i prototipi ELK non tiene fermi i nodi già posizionati, e i nodi nuovi possono sovrapporsi a quelli
  esistenti. Il posizionamento incrementale è codice nostro, indipendente dalla libreria: lo decide l'ADR sul layout
  automatico.
- I prototipi mostrano che già con 31 elementi le citazioni (collegamenti senza tipo) affollano la vista. È un tema
  di presentazione, non della libreria: va affrontato nei requisiti o nell'ADR sulle viste (es. citazioni nascoste
  per impostazione predefinita).
- I prototipi di React Flow e maxGraph restano in `prototypes/diagram-lib/` come riferimento finché questo ADR non è
  accettato.
