# ADR 009 - Distribuzione come pacchetto npm autosufficiente

- **Stato:** ✅ accettato
- **Data:** 2026-11-07
- **Correlato:** [Req-6](../requirements/REQ-06-standalone.md), [Req-8](../requirements/REQ-08-cartella-del-progetto.md)
- **Presuppone:** [ADR-2](./ADR-002-server-locale-e-browser.md), [ADR-4](./ADR-004-diagrammi-con-archyne-incorporato.md), [ADR-5](./ADR-005-typescript-node-angular.md)

## Contesto

L'applicazione è un processo locale avviato con il comando `visualspec`, che serve il client al browser (ADR-002). È
scritta in TypeScript e gira su Node 22 o successivo (ADR-005). Include l'editor e la libreria di disegno di archyne,
presi dai pacchetti pubblicati su npm (ADR-004 D6).

Da decidere: in che forma si distribuisce, come si installa e si aggiorna, dove si pubblica, come si includono le
parti di archyne.

VisualSpec sarà open source con licenza MIT (scelta del PO del 2026-11-07).

## Opzioni considerate

**Pacchetto npm.** Si usa con `npx` o si installa con npm. Richiede Node sulla macchina dell'utente, che però è già
richiesto da archyne e comune tra chi lavora con documenti in un repository. Funziona uguale su tutti i sistemi.

**Eseguibile unico** (Single Executable Applications di Node, o strumenti simili). Non richiede Node, ma va costruito
e firmato per ogni sistema operativo (su macOS un eseguibile non firmato viene bloccato), e il meccanismo di Node per
includere file nell'eseguibile è ancora poco maturo.

**Immagine Docker.** Richiede di montare la cartella del progetto e di esporre la porta, non può aprire il browser
dell'utente, e l'osservazione dei file nei volumi montati è inaffidabile (ADR-008 D1). Scomoda per uno strumento
locale.

**App desktop** (Electron, Tauri). Già scartata per ora in ADR-002; resta possibile in futuro, riusando nucleo e
client.

## Decisioni

### D1. VisualSpec si distribuisce come pacchetto npm

Il pacchetto contiene il comando `visualspec` e tutto ciò che serve per eseguirlo. Si usa in due modi:
- `npx <pacchetto> [cartella]`, senza installazione;
- come dipendenza di sviluppo del repository del progetto (`npm install --save-dev`). È il modo consigliato per un
  gruppo: la versione è fissata nel repository insieme ai documenti e al file di layout, e tutti usano la stessa.

All'avvio il comando controlla la versione di Node e, se è inferiore alla 22, si ferma con un messaggio che lo spiega.
Le opzioni sono quelle già decise (`--port`, `--no-open`: ADR-002 D4; `--poll`: ADR-008 D1), più `--version` e
`--help`.

### D2. Il pacchetto è autosufficiente: nessuna dipendenza da installare

Al momento della build:
- il server e le sue librerie (markdown-it, chokidar, `ws`) sono riuniti in un unico file JavaScript;
- il client Angular, con JointJS, ELK e `archyne-render`, è compilato in file statici;
- l'applicazione compilata di archyne, presa dal pacchetto `archyne` pubblicato su npm (ADR-004 D6), è copiata nel pacchetto.

Il pacchetto pubblicato non ha dipendenze: l'installazione non scarica nient'altro. Le licenze e le note sulle terze
parti di tutte le parti incluse (archyne, JointJS, ELK, Angular, Angular CDK, Spartan UI e le altre) sono raccolte nel
file `THIRD-PARTY-NOTICES.md` del pacchetto, scritto dalla build: per ogni libreria la versione, la licenza, l'indirizzo
del codice sorgente e il testo della licenza. Le librerie del server si ricavano da ciò che esbuild riunisce nel file,
quelle del client dall'elenco che scrive la build di Angular; le parti che quell'elenco non vede (il CSS generato da
Tailwind, il codice copiato di Spartan UI, le icone di Lucide) si aggiungono a mano. Per archyne il file rimanda alle
note che la sua build già contiene.

### D3. La pubblicazione avviene da GitHub Actions a ogni tag di versione

Le versioni seguono il versionamento semantico. Un tag `vX.Y.Z` avvia la build, i test e la pubblicazione del
pacchetto. Un cambiamento del formato del file di layout (ADR-001) o dei documenti che una versione precedente non sa
leggere è un cambiamento incompatibile, e richiede una nuova versione principale.

### D4. Il pacchetto si pubblica sul registro pubblico di npm come `@intellitrust-ai/visualspec`, con licenza MIT

Il codice di VisualSpec è distribuito con licenza MIT, e il pacchetto si pubblica sul registro pubblico di npm con il
nome `@intellitrust-ai/visualspec`, nello scope dell'organizzazione npm `intellitrust-ai`: npm rifiuta il nome senza
scope `visualspec` perché troppo simile al pacchetto esistente `visual-spec`. Il comando installato resta `visualspec`
(D1); senza installazione si avvia con `npx @intellitrust-ai/visualspec`. L'installazione non richiede credenziali.

La pubblicazione da GitHub Actions (D3) non usa segreti: il pacchetto ha come editore fidato (*trusted publisher*) il
workflow `release.yml` di questo repository, e npm verifica l'identità del workflow che pubblica. All'editore fidato
è permesso solo di mettere in attesa una versione (*staged publishing*, `npm stage publish`), non di pubblicarla
direttamente né di spostare le etichette delle versioni (`dist-tag`): la versione diventa pubblica quando un
maintainer del pacchetto la approva su npm con l'autenticazione a due fattori, e un account o un workflow compromesso
non basta a pubblicare. Il pacchetto non accetta pubblicazioni con token. Ogni versione porta la provenienza di npm,
che la lega alla build da cui viene.

## Conseguenze

- Per usare VisualSpec serve Node 22 o successivo.
- Prima della prima pubblicazione il repository va reso pubblico e deve contenere il file `LICENSE` con la licenza
  MIT; lo scope `@intellitrust-ai` appartiene all'organizzazione npm, quindi il nome non va riservato.
- L'editore fidato si configura sulla pagina di un pacchetto che esiste già: la prima versione, la `0.2.0`, è stata
  pubblicata dal workflow con un token di breve durata, poi cancellato. Un editore fidato nuovo va convalidato da una
  pubblicazione entro due giorni, altrimenti scade e va ricreato.
- Ogni rilascio richiede un passo a mano: dopo il tag, un maintainer approva la versione su npm. L'organizzazione npm
  ha almeno due owner, perché il pacchetto non dipenda da un solo account.
- Le licenze delle parti incluse sono compatibili con la distribuzione MIT. JointJS (MPL-2.0) ed ELK (EPL-2.0) sono
  copyleft a livello di file: si possono includere senza vincoli sul nostro codice, purché se ne indichi la licenza e
  dove trovarne il codice sorgente, e purché eventuali modifiche ai loro file siano pubblicate. Non si prevede di
  modificarli.
- La build deve riunire tre parti (nucleo e server, client, archyne): la struttura del repository (ad esempio
  workspace npm con nucleo, server, client e tipi condivisi, non pubblicati separatamente) si fissa all'inizio dello
  sviluppo.
- Le dimensioni del pacchetto sono dominate dall'applicazione compilata di archyne: per la versione 0.1.0 circa 22 MB
  da scaricare e 75 MB installati, di cui 58 MB di archyne (26 MB sono il runtime ONNX in WebAssembly, il resto in
  gran parte raccolte di icone) e 12 MB del client. Sono accettabili per uno strumento di sviluppo.
- Una futura app desktop riuserebbe lo stesso server e lo stesso client (ADR-002 D1), cambiando solo il guscio.
