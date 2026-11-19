# Requisito 12 - L'applicazione non modifica i requisiti e gli ADR
- **Priorità:** alta
- **Stato:** 🟢 implementato

Per i requisiti e gli ADR l'applicazione è uno strumento di consultazione: non modifica mai il testo del documento
dei requisiti, degli ADR e degli altri documenti markdown. Nella cartella del progetto scrive solo:
- il layout delle viste (Requisito 5, ADR-001);
- i diagrammi, quando l'utente li crea o li modifica (Requisito 15): i file di diagramma e il contenuto dei blocchi
  di diagramma dei documenti markdown. Il resto del documento che contiene un blocco resta identico.
