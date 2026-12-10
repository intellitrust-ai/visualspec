# ADR 002 - L'applicazione è un server locale con l'interfaccia nel browser

- **Stato:** ✅ accettato
- **Data:** 2026-11-06
- **Decisore:** PO
- **Soddisfa:** [Req-6](../requirements/REQ-06-standalone.md), [Req-7](../requirements/REQ-07-un-progetto-alla-volta.md), [Req-8](../requirements/REQ-08-cartella-del-progetto.md)
- **Correlato:** [Req-12](../requirements/REQ-12-documenti-non-modificati.md), [Req-13](../requirements/REQ-13-aggiornamento-automatico.md)
- **Presuppone:** [ADR-1](./ADR-001-posizionamento-nodi-tramite-annotazioni.md)

## Contesto

La proposal chiede un'interfaccia web. I requisiti chiedono inoltre che l'applicazione:
- giri in locale e senza account, preferendo le risorse locali (Requisito 6);
- chieda all'avvio la cartella del progetto e permetta di cambiarla (Requisiti 7 e 8);
- legga i documenti del progetto e ne osservi le modifiche (Requisito 13);
- scriva nella cartella del progetto il file `visualspec.layout` (Requisito 12, ADR-001) e i diagrammi
  (Requisito 15).

Un'interfaccia web nel browser non può fare da sola le ultime due cose in modo affidabile. Serve quindi decidere chi
accede al file system e come l'interfaccia ci parla.

## Opzioni considerate

**Server locale e browser**: un processo avviato da riga di comando accede al file system e serve l'interfaccia, che
si apre nel browser predefinito. Funziona con qualunque browser e sistema operativo, e l'osservazione dei file è
affidabile. Bisogna avviare un processo e proteggerlo dagli accessi di altre pagine aperte nel browser.

**App desktop** (es. Tauri o Electron): la stessa interfaccia web dentro un'applicazione installabile, con selettore
di cartelle nativo. L'esperienza è quella di un programma, ma build, firma e distribuzione vanno fatte per ogni
sistema operativo.

**Solo browser**: una pagina statica che usa la File System Access API. Non c'è nessun processo da avviare, ma
funziona solo nei browser basati su Chromium, chiede di nuovo i permessi a ogni sessione e non offre un modo stabile
di osservare le modifiche ai file.

Il PO ha scelto la prima opzione il 2026-11-06. Le decisioni che seguono ne precisano i dettagli.

## Decisioni

### D1. Un processo locale accede al file system e serve l'interfaccia web

L'applicazione è formata da due parti:
- il **server**, un processo locale avviato con il comando `visualspec`. È l'unica parte che legge i documenti, ne
  osserva le modifiche e scrive `visualspec.layout`;
- il **client**, l'interfaccia web servita dal server e aperta nel browser.

La lettura dei documenti, la risoluzione dei riferimenti e il calcolo delle viste (model.md, sezione 1) stanno in un
**nucleo** che non dipende né dal file system né dall'interfaccia. Il server lo usa attraverso un adattatore per il
file system. In questo modo il nucleo si prova con documenti in memoria, e una futura app desktop (seconda opzione)
può riusare nucleo e client senza riscriverli. Il nucleo gira nel server (ADR-006 D1).

### D2. La cartella del progetto si sceglie da riga di comando oppure dall'interfaccia

- `visualspec <cartella>` apre direttamente il progetto in quella cartella.
- `visualspec` senza argomenti apre l'interfaccia su un selettore di cartelle, che parte dalla cartella corrente.
  Il selettore elenca solo le cartelle, e il server le legge per conto del client.
- Dall'interfaccia si può chiudere il progetto e aprirne un altro con lo stesso selettore (Requisito 7).
  Il server gestisce un solo progetto alla volta.

### D3. Il server è raggiungibile solo dal client che ha avviato

Un server locale che legge file è raggiungibile anche da altre pagine aperte nel browser e da altri processi della
stessa macchina. Per questo:
- il server ascolta solo su `127.0.0.1`;
- all'avvio genera un **token di sessione** casuale, che inserisce nell'indirizzo aperto nel browser. Ogni richiesta
  del client deve presentarlo, altrimenti viene rifiutata;
- il server rifiuta le richieste con un'intestazione `Host` o `Origin` diversa dalla propria, per difendersi dagli
  attacchi di DNS rebinding;
- il server legge solo i documenti del progetto e i suoi file `visualspec.layout` e `visualspec.settings`, che
  stanno nella cartella del progetto (ADR-001 D1), e scrive solo questi due file, i file di diagramma e il
  contenuto dei blocchi di diagramma dei documenti (ADR-004 D3): non espone percorsi arbitrari.
  L'unica eccezione è il selettore di cartelle, che restituisce solo nomi di cartelle; la scelta della cartella dei
  documenti (ADR-012 D4) elenca solo nomi di cartelle del progetto.

### D4. Porta e browser

Per impostazione predefinita il server usa una porta libera scelta dal sistema e apre il browser sull'indirizzo
con il token. L'opzione `--port` fissa la porta, l'opzione `--no-open` non apre il browser e stampa l'indirizzo.

### D5. Le risorse sono locali quando possibile

Le risorse del client che possono essere locali (codice, stili, caratteri, icone) sono incluse nell'applicazione e
servite dal server. Servizi e risorse esterne o in cloud sono ammessi dove servono (Requisito 6), ad esempio quelli
usati dall'editor dei diagrammi (ADR-004).

### D6. Il client e il server comunicano con richieste HTTP e un canale di notifiche

Il client chiede al server i dati del progetto e gli invia le modifiche del layout con richieste HTTP. Il server
avvisa il client dei cambiamenti dei documenti con un canale di notifiche. Il canale è un WebSocket (ADR-008 D3).

## Conseguenze

- Per usare l'applicazione serve un ambiente in cui il server possa girare. Come si installa e si avvia lo decide
  l'ADR sulla distribuzione.
- L'applicazione funziona finché il processo è attivo; chiudere la scheda del browser non lo ferma.
- Più schede possono essere aperte sullo stesso progetto. Le modifiche al layout fatte in una scheda vengono
  notificate alle altre attraverso il canale di D6; se due schede modificano lo stesso elemento, vale l'ultima
  modifica.
- La sicurezza del server (D3) va verificata con test dedicati: richieste senza token, con `Host` estraneo, con
  percorsi fuori dal progetto.
- La separazione tra nucleo, server e client lascia aperta un'app desktop in futuro, senza vincolarla ora.
