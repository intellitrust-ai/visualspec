# ADR 010 - Il repository è un workspace npm con quattro pacchetti

- **Stato:** ✅ accettato
- **Data:** 2026-11-07
- **Presuppone:** [ADR-4](./ADR-004-diagrammi-con-archyne-incorporato.md), [ADR-5](./ADR-005-typescript-node-angular.md), [ADR-6](./ADR-006-lettura-dei-documenti.md), [ADR-9](./ADR-009-distribuzione.md)

## Contesto

Gli ADR precedenti fissano le parti del codice e i loro confini:
- un nucleo in TypeScript puro, senza API di Node né DOM, che gira solo nel server (ADR-005 D1, ADR-006 D1);
- un contratto tra server e client fatto di soli tipi (ADR-006 D2);
- un server Node e un client Angular (ADR-005), con i componenti di ADR-011;
- un unico pacchetto pubblicato, `visualspec`, che contiene server, client compilato e applicazione di archyne
  (ADR-009);
- le parti di archyne prese dai pacchetti della release del fork del PO (ADR-004 D6).

Da decidere: come si organizzano queste parti nel repository, come si costruiscono e si provano, e come si fanno
rispettare i confini.

## Opzioni considerate

**Un solo pacchetto con cartelle.** Semplice, ma i confini tra nucleo, server e client sono solo convenzioni, e le
dipendenze di Angular e quelle del server finiscono nello stesso `package.json`.

**Workspace npm con un pacchetto per parte.** Ogni parte dichiara le proprie dipendenze, e i confini si possono
controllare in modo automatico. Non richiede strumenti oltre a npm.

**Strumenti di monorepo** (Nx, Turborepo). Utili con molti pacchetti e build lunghe da mettere in cache; con quattro
pacchetti aggiungono configurazione senza un guadagno evidente.

## Decisioni

### D1. Workspace npm con quattro pacchetti

```
visualspec/
├── package.json           # workspace npm e script comuni
├── tsconfig.base.json     # impostazioni TypeScript comuni
├── eslint.config.js       # regole comuni e regole sui confini tra pacchetti
├── spec/                  # la specifica, che è anche il primo insieme di casi di prova
├── prototypes/            # prototipi, fuori dai workspace
├── packages/
│   ├── protocol/          # @visualspec/protocol, privato: tipi delle risposte HTTP e dei messaggi WebSocket
│   ├── core/              # @visualspec/core, privato: lettura, risoluzione, proiezione, HTML dei documenti
│   ├── server/            # visualspec, pubblicato: comando, HTTP, WebSocket, osservazione dei file, scritture
│   └── client/            # @visualspec/client, privato: applicazione Angular
├── e2e/                   # prove end-to-end con Playwright
└── .github/workflows/     # integrazione continua e pubblicazione
```

Il pacchetto `server` è quello pubblicato come `visualspec` (ADR-009): la sua build copia al proprio interno il client
compilato e l'applicazione di archyne. Gli altri tre non si pubblicano.

### D2. I confini tra i pacchetti sono controllati in automatico

| Pacchetto | Può usare | Non può usare |
|---|---|---|
| `protocol` | niente | qualunque codice: contiene solo tipi |
| `core` | `protocol`, markdown-it | le API di Node e il DOM |
| `server` | `core`, `protocol`, librerie del server | `client` |
| `client` | `protocol`, Angular, Angular CDK, Spartan UI con Tailwind (ADR-011), JointJS, ELK, `archyne-render` | `core` |

ESLint fa fallire la verifica quando un import viola la tabella. Per `core` lo garantisce anche la configurazione
TypeScript, che non include né i tipi di Node né quelli del DOM.

### D3. I pacchetti interni espongono i sorgenti, senza build propria

`protocol` e `core` dichiarano come punto d'ingresso i sorgenti TypeScript. Il server li riunisce nel proprio file
con esbuild (ADR-009 D2), Vitest li esegue direttamente, e il client importa da `protocol` solo tipi, che spariscono
nella compilazione. Non ci sono build intermedie da tenere aggiornate.

### D4. Strumenti di build e di prova

- **TypeScript 6.0**, la versione supportata da Angular 22 e da typescript-eslint. Si passa alla 7 quando entrambi la
  supporteranno.
- **Node 22.22 o successivo**, richiesto da chokidar 6 (ADR-008 D1).
- **esbuild** per il file unico del server; **Angular CLI** per il client.
- **Vitest** per `core` e `server`; per il client, lo strumento di prova proposto da Angular CLI.
- **Playwright** per le prove end-to-end con server e client insieme: sicurezza (ADR-002 D3), aggiornamento
  automatico (ADR-008) e misure di prestazioni (ADR-003 D2, ADR-005 D3).
- **ESLint** con typescript-eslint e angular-eslint, e **Prettier**.

### D5. Archyne entra come dipendenza di sviluppo

L'applicazione `archyne` è una dipendenza di sviluppo del server, che alla build ne copia l'applicazione compilata;
`archyne-render` è una dipendenza di sviluppo del client, che la include nei suoi file. Entrambe hanno la stessa
versione, installata da npm dall'indirizzo del file della release del fork (ADR-004 D6), e il `package-lock.json` ne
fissa il contenuto.

### D6. Integrazione continua e pubblicazione

- A ogni pull request: installazione, controllo di stile, test, build.
- A ogni tag `vX.Y.Z`: gli stessi passi e la pubblicazione su npm con provenienza (ADR-009 D3 e D4).

## Conseguenze

- I comandi principali stanno nel `package.json` della radice e sono registrati in CLAUDE.md.
- Una nuova dipendenza va aggiunta al pacchetto che la usa, non alla radice, salvo gli strumenti comuni.
- I documenti di `spec/` sono letti dai test di `core` come casi di prova (ADR-006 D5): un errore di formato in un
  documento della specifica fa fallire i test.
- I prototipi restano fuori dai workspace e non sono costruiti né provati dalla CI.
