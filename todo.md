# Da fare per la prima versione (PLAN-1, tappa 8)

Il codice della tappa 8 è pronto: file delle licenze, README per npm, versione `0.1.0`, pacchetto provato da
`npm pack`, prestazioni misurate. Resta la pubblicazione, che dipende da azioni del PO. Il peso del pacchetto (circa 22 MB da
scaricare, 75 MB installati, quasi tutto archyne) è accettato così com'è (ADR-009).

## 1. Azioni del PO prima della pubblicazione

- [ ] **Rendere pubblico il repository** `intellitrust-ai/visualspec` su GitHub.
  - Serve per la provenienza di npm (`--provenance`, ADR-009 D4): npm rifiuta la provenienza da un repository privato.
  - Prima di farlo, controllare che nella storia non ci siano file da non pubblicare (segreti, documenti di altri
    progetti). I documenti di SAFE non sono mai stati copiati nel repository: le prove li leggono solo da `SAFE_DOCS`.
- [ ] **Riservare il nome `visualspec` su npm** con l'account o l'organizzazione che pubblicherà.
  - Il nome era libero alla data di ADR-009; verificarlo con `npm view visualspec` (deve rispondere 404).
- [ ] **Scegliere come la pipeline si autentica su npm**, poi configurarlo:
  - *con un token* (come prevedono oggi ADR-009 e `.github/workflows/release.yml`): creare su npm un token granulare
    con permesso di pubblicazione sul solo pacchetto `visualspec` e salvarlo nel segreto `NPM_TOKEN` del repository.
    I token granulari scadono: annotarsi la scadenza;
  - *senza token* ("trusted publishing" di npm): su npmjs.com, nelle impostazioni del pacchetto, si indica il
    repository e il file del workflow; la pipeline si autentica con OIDC, la provenienza è automatica e il segreto non
    serve. Il pacchetto deve però esistere già su npm, quindi la prima versione va pubblicata a mano o con un token.
    Se si sceglie questa strada, aggiornare prima ADR-009 D4 e poi `release.yml` (togliere `NODE_AUTH_TOKEN`).

## 1b. Tema dell'editor dei diagrammi (Requisito 19)

archyne segue già il tema di VisualSpec quando il suo tema è "system": dentro l'iframe `prefers-color-scheme` vale il
`color-scheme` di VisualSpec (impostato per ogni tema in `styles.css`), non quello del sistema, e cambia con esso
anche a editor aperto. Ma la scelta di archyne è la chiave `graph:theme` del `localStorage` (condivisa con
VisualSpec, stessa origine), e senza scelta salvata archyne parte **scuro**: un utente nuovo con VisualSpec in tema
chiaro vede l'editor scuro.

- [x] Nel fork (`../archyne`, ramo `custom/embed-follow-host-theme`, commit c8b6d5f, PR https://github.com/intellitrust-ai/archyne/pull/7): incorporato in un
  iframe archyne parte da "system" se non c'è una scelta salvata (`initialChoice` in `src/theme.ts`, con
  `src/theme.test.ts`, README e CHANGELOG). Provato con VisualSpec mettendo la build del fork al posto di
  `dist/archyne`: l'editor parte chiaro o scuro come VisualSpec e lo segue al cambio di tema.
- [x] PR #7 del fork unita in `main-intellitrust`.
- [ ] La release del fork, insieme alle prossime modifiche (non subito).
- [ ] Dopo la release: aggiornare gli URL di `archyne` e `archyne-render` nei due `package.json` (stessa versione) e
  ADR-004 D6, che elenca ciò che il fork aggiunge.
- [ ] Un end-to-end in `e2e/diagrammi.spec.ts` che apre l'editor con VisualSpec in tema chiaro e scuro e controlla
  `data-theme` sulla pagina di archyne. Il contesto della prova va creato **senza** l'emulazione di `colorScheme`
  (`colorScheme: null`), che forzerebbe la preferenza anche nell'iframe.
- [ ] Portare il Requisito 19 a 🟢 implementato e togliere la nota nella tappa 8 del piano.

## 2. Pubblicazione della 0.1.0

Dopo il punto 1:

- [ ] Controllare sul `main` aggiornato che la CI sia verde.
- [ ] Facoltativo: provare la misura sui documenti di SAFE con
  `SAFE_DOCS=/percorso/dei/documenti npm run test:e2e`.
- [ ] Creare e inviare il tag: `git tag v0.1.0 && git push origin v0.1.0`.
  - La pipeline controlla che il tag coincida con la versione in `packages/server/package.json` (`0.1.0`), poi esegue
    lint, formato, typecheck, test, build ed end-to-end, e pubblica con `npm publish -w visualspec --provenance
    --access public`.
- [ ] Se la pipeline fallisce prima di `npm publish`, si corregge, si cancella il tag (`git tag -d v0.1.0`,
  `git push origin :refs/tags/v0.1.0`) e lo si ricrea. Se fallisce dopo, la versione è già su npm e non si può
  ripubblicare: si passa a `0.1.1`.

## 3. Dopo la pubblicazione

- [ ] Provare il pacchetto dal registro, in una cartella vuota e senza il workspace:
  `npx visualspec@0.1.0 --version`, poi `npx visualspec@0.1.0 <cartella con spec/>`. Controllare nel browser la vista
  d'insieme, la vista documento con un diagramma disegnato e l'apertura dell'editor dei diagrammi.
- [ ] Controllare la pagina npm: README leggibile, link funzionanti, provenienza indicata, `THIRD-PARTY-NOTICES.md`
  presente tra i file.
- [ ] Controllare che il badge npm del README del repository mostri la versione.
- [ ] Chiudere la tappa 8 nel piano (✅) e portare PLAN-1 a 🟢 implementato; aggiornare lo stato del progetto in
  CLAUDE.md.
- [ ] Eliminare questo file.
