# Requisito 8 - Il progetto corrisponde a una cartella
- **Priorità:** alta
- **Stato:** 🟢 implementato

L'applicazione alla partenza chiede all'utente di selezionare una cartella, che diventa il progetto corrente.

---

## Requisito 8.1 - L'applicazione trova i documenti nella cartella del progetto
- **Priorità:** alta
- **Stato:** 🟢 implementato

Nella cartella delle specifiche del progetto l'applicazione cerca i requisiti, gli ADR, i piani, gli altri documenti
markdown e i file di diagramma, in tutte le forme e le posizioni definite in [format.md](../format.md), sezione 1. Se non trova
requisiti o non trova ADR in nessuna delle forme previste, lo segnala e mostra comunque gli elementi trovati.
L'assenza di piani non è segnalata. L'assenza di altri documenti e di file di diagramma
non è segnalata.
