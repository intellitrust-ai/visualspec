# Requisito 8 - Il progetto corrisponde a una cartella
- **Priorità:** alta
- **Stato:** 🟢 implementato

L'applicazione alla partenza chiede all'utente di selezionare una cartella, che diventa il progetto corrente.
Si può aprire il progetto dalla sua cartella o da una cartella di documenti al suo interno, come `spec/`: il layout
delle viste (Requisito 5) e il formato scelto (Requisito 20.3) sono gli stessi, perché stanno nella cartella del
progetto: quella del repository git che contiene la cartella aperta, oppure, senza repository, la cartella che
contiene `spec/` o `openspec/` (ADR-001 D1). Un file di layout o di impostazioni rimasto in un'altra cartella del
progetto non si usa, e l'applicazione lo segnala.
Se i documenti stanno in una cartella con un nome che nessun formato prevede (es. `docs/specifiche`), la prima volta
l'utente apre quella cartella; l'applicazione la ricorda nelle impostazioni del progetto, e le volte successive basta
aprire la cartella del progetto (ADR-012 D4).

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
