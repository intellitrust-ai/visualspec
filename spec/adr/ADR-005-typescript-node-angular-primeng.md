# ADR 005 - TypeScript con Node nel server, Angular e PrimeNG nel client

- **Stato:** ✅ accettato
- **Data:** 2026-11-07
- **Decisore:** PO
- **Correlato:** [Req-4](../requirements.md#req-4), [Req-4.3](../requirements.md#req-4.3), [Req-10](../requirements.md#req-10), [Req-11](../requirements.md#req-11), [Req-14](../requirements.md#req-14), [Req-16](../requirements.md#req-16)
- **Presuppone:** [ADR-2](./ADR-002-server-locale-e-browser.md), [ADR-3](./ADR-003-libreria-diagrammi-jointjs.md), [ADR-4](./ADR-004-diagrammi-con-archyne-incorporato.md)
- **Superato in parte da:** [ADR-11](./ADR-011-componenti-del-client.md)

## Contesto

ADR-002 divide l'applicazione in un nucleo, un server locale e un client nel browser. Restano da scegliere i linguaggi
e il framework del client.

Il client contiene:
- un guscio con l'elenco dei file, la barra delle opzioni (Grafo / Documento, vista d'insieme, filtri), la ricerca,
  l'elenco degli avvisi e il pannello di dettaglio (Requisiti 4, 10, 11 e 14);
- le viste grafiche, disegnate con JointJS (ADR-003), che non dipende dal framework e si comanda direttamente;
- la vista documento, con il markdown reso come testo formattato e i diagrammi disegnati da `archyne-render`
  (Requisito 4.3, ADR-004);
- l'editor dei diagrammi, cioè l'iframe di archyne con il suo protocollo di messaggi (ADR-004).

La parte più complessa, il disegno e la modifica delle viste grafiche, non dipende quindi dal framework. Il framework
serve soprattutto al guscio.

## Opzioni considerate

**React** con una libreria di componenti (es. PrimeReact). Libreria leggera, la più diffusa, con gli stessi strumenti
di archyne (React, Zustand, Vitest). Le altre parti (stato, struttura del codice) vanno scelte e regolate da noi.

**Angular con PrimeNG.** Framework completo: struttura del codice, dependency injection, router, client HTTP e signals
già decisi. PrimeNG offre quasi tutti i componenti del guscio: albero per l'elenco dei file, pannelli ridimensionabili,
selettore per Grafo / Documento, scelta multipla per i filtri, etichette per gli stati, pannello laterale per il
dettaglio, notifiche, liste virtuali per i progetti grandi. È più pesante (irrilevante per un'applicazione locale) e
richiede aggiornamenti frequenti: una versione principale di Angular ogni sei mesi, e PrimeNG la segue con
cambiamenti a volte incompatibili.

Scartate: Svelte (meno codice nel guscio, ma meno componenti pronti e strumenti diversi da quelli già noti) e nessun
framework (aggiornare a mano il DOM di pannelli, filtri, selezione e notifiche diventa la parte più fragile).

Il PO ha scelto Angular con PrimeNG il 2026-11-07.

## Decisioni

### D1. TypeScript in tutte le parti; il server gira su Node

Nucleo, server e client sono scritti in TypeScript. Il server gira su Node, in una versione con supporto a lungo
termine (almeno la 22, richiesta anche da `archyne-render`).

Il nucleo (lettura, risoluzione, proiezione: model.md, sezione 1) è TypeScript puro: non usa né le API di Node né il
DOM, così si prova senza file system e senza browser. Gira nel server (ADR-006 D1): il client riceve viste e
documenti già pronti e non contiene logica del formato.

### D2. Il client usa Angular con PrimeNG

Il client è un'applicazione Angular con componenti standalone e signals per lo stato. I componenti dell'interfaccia
vengono da PrimeNG, alla versione allineata a quella di Angular. JointJS e l'iframe di archyne sono ospitati da
componenti Angular dedicati, che restano dietro il confine di ADR-003 D3.

### D3. ⚠️ Gli eventi di JointJS stanno fuori dal rilevamento dei cambiamenti di Angular

**Questa è la regola più importante per le prestazioni del client.**

Angular, nella configurazione classica con zone.js, dopo ogni evento del browser (movimento del mouse, timer,
risposta di rete) controlla se l'interfaccia va aggiornata, percorrendo i componenti. Durante il trascinamento di un
nodo o di uno snodo JointJS riceve un evento a ogni movimento del puntatore, decine o centinaia al secondo, e a ogni
evento ricalcola e ridisegna le frecce collegate. Se ogni evento avvia anche un controllo di tutto il guscio (elenco
dei file, pannello di dettaglio, filtri), il trascinamento rallenta e il Requisito 16 non è rispettato.

Per questo:
- **l'applicazione è senza zone.js** (zoneless): Angular aggiorna l'interfaccia solo quando cambia un signal o un
  input, non dopo ogni evento del browser;
- se una libreria richiedesse zone.js, la creazione del paper di JointJS e tutti i suoi gestori di eventi vanno
  eseguiti dentro `NgZone.runOutsideAngular`;
- in entrambi i casi **il componente che ospita JointJS non scrive nello stato di Angular durante un
  trascinamento**: aggiorna i signals solo per gli eventi che cambiano davvero l'interfaccia (selezione di un nodo,
  apertura di un'altra vista, fine del trascinamento). Le modifiche del layout si salvano alla fine del
  trascinamento, con il ritardo di ADR-001 D3;
- la stessa regola vale per i messaggi dell'iframe di archyne: le modifiche (`change`) arrivano già raggruppate e
  vengono inoltrate al server senza aggiornare il guscio a ogni messaggio.

Il rispetto di questa regola va verificato con una misura: trascinare il nodo più collegato del grafo grande dei
prototipi (350 elementi) con il pannello di dettaglio aperto, e controllare che la frequenza dei fotogrammi sia la
stessa del prototipo JointJS senza Angular.

## Conseguenze

- Il gruppo usa strumenti diversi da quelli di archyne. Non è un problema, perché archyne è incorporato come
  applicazione separata (ADR-004) e non se ne riusa codice.
- Gli aggiornamenti di Angular e PrimeNG vanno pianificati insieme, ogni sei mesi circa, usando `ng update`.
- Il markdown della vista documento e del pannello di dettaglio viene dai documenti dell'utente: l'HTML prodotto va
  pulito, con il `DomSanitizer` di Angular o con una libreria apposita, prima di inserirlo nella pagina.
- Con Angular senza zone.js, i componenti devono basare l'interfaccia sui signals: una proprietà normale modificata
  in un gestore di eventi non aggiorna la pagina. È una regola da tenere presente fin dal primo componente.
- Il nucleo non dipende da Angular: i suoi test girano in Node, senza browser.

## Addendum 2026-11-10 - Licenza di PrimeNG

Durante la tappa 4 di [PLAN-1](../plans/PLAN-1-prima-versione.md) è emerso che PrimeNG non è più distribuito con
licenza MIT: le versioni attuali (la 22 e gli ultimi rilasci delle precedenti) sono sotto la **PrimeUI License**,
commerciale. Senza una chiave valida la pagina mostra un avviso ("Invalid PrimeUI License"). La licenza Community è
gratuita anche per i progetti open source non commerciali, va rinnovata ogni anno e non permette di ridistribuire
PrimeNG come strumento di sviluppo senza una licenza OEM.

Sono state considerate le alternative con licenza MIT (Angular CDK con componenti nostri, Angular Material). Il PO
ha scelto il 2026-11-10 di restare con PrimeNG, con una chiave di licenza.

### D4. PrimeNG si usa con una chiave di licenza scritta nel client

- La chiave è una licenza Community di tipo `dev`, già in possesso del PO, valida fino al 2027-10-27. È scritta in
  `packages/client/src/app/license.ts` e passata a `providePrimeNG` (opzione `license`).
- Rinnovare la chiave prima della scadenza e verificare che la licenza permetta di includere PrimeNG nel pacchetto
  npm di VisualSpec (ADR-009), che è uno strumento ridistribuito, sono azioni del PO.

Conseguenze:
- La chiave è nel repository e nel codice del client pubblicato, quindi è leggibile da chiunque: è il funzionamento
  previsto dalla verifica di PrimeUI, che avviene offline e non usa segreti.
- Se la chiave scade, le copie già installate possono mostrare l'avviso: ogni versione pubblicata deve contenere una
  chiave valida per tutto il periodo in cui si prevede che venga usata, e il rinnovo va pianificato.
- Il confine tra il guscio e i componenti resta stretto: se in futuro la licenza diventasse un problema, il guscio
  usa pochi componenti (albero, pulsanti, caselle di scelta, selettore, etichette, messaggi) e si possono sostituire
  con Angular CDK o Angular Material.

## Addendum 2026-11-12 - Componenti del client senza PrimeNG

[ADR-11](./ADR-011-componenti-del-client.md) sostituisce ADR-005 D4 e la parte di ADR-005 D2 che riguarda i
componenti: il client resta un'applicazione Angular con componenti standalone e signals, ma i componenti vengono da
Spartan UI e da Angular CDK, con Tailwind. PrimeNG, la chiave della licenza PrimeUI e le azioni del PO legate alla
licenza non ci sono più. ADR-005 D3 resta valido e vale anche per i componenti nuovi (ADR-011 D3).
