# Requisito 8 - Il progetto corrisponde a una cartella
- **Priorità:** alta
- **Stato:** 🟢 implementato

L'applicazione alla partenza chiede all'utente di selezionare una cartella, che diventa il progetto corrente: la
cartella del progetto, che dà il nome al progetto e contiene il layout delle viste (Requisito 5) e le impostazioni
(Requisito 20.3) (ADR-001 D1). Se l'utente apre invece la cartella dei documenti di un formato (`spec/`,
`openspec/`), l'applicazione la legge e suggerisce di aprire la cartella del progetto che la contiene. Un file di
layout o di impostazioni rimasto in `spec/` o `openspec/` non si usa, e l'applicazione lo segnala.
Se nella cartella del progetto non ci sono `spec/` né `openspec/` e nessun formato riconosce i suoi documenti,
l'applicazione chiede, prima di mostrare il progetto, in quale sua cartella stanno i documenti (es. `docs/specifiche`,
o la cartella del progetto stessa); la ricorda nelle impostazioni del progetto, e le volte successive non chiede
(ADR-012 D4).

---

## Requisito 8.1 - L'applicazione trova i documenti nella cartella del progetto
- **Priorità:** alta
- **Stato:** 🟢 implementato

Nella cartella del progetto l'applicazione cerca i documenti dei formati che riconosce (Requisito 20.3), in tutte le
forme e le posizioni che ciascun formato prevede (per il formato architecture-centric, [format-archcentric.md](../format-archcentric.md),
sezione 1), gli altri documenti markdown e i file di diagramma. Se non trova requisiti o non trova decisioni
architetturali in nessun formato, lo segnala e mostra comunque gli elementi trovati. L'assenza di cambiamenti (piani,
change) non è segnalata. L'assenza di altri documenti e di file di diagramma
non è segnalata.
