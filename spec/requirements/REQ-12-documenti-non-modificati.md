# Requisito 12 - L'applicazione non modifica i requisiti e le decisioni architetturali
- **Priorità:** alta
- **Stato:** 🟢 implementato

Per i requisiti e le decisioni architetturali l'applicazione è uno strumento di consultazione: non modifica mai il
testo dei documenti, in qualunque formato, né quello degli altri documenti markdown. Nella cartella del progetto scrive solo:
- il layout delle viste (Requisito 5, ADR-001);
- i diagrammi, quando l'utente li crea o li modifica (Requisito 15): i file di diagramma e il contenuto dei blocchi
  di diagramma dei documenti markdown. Il resto del documento che contiene un blocco resta identico;
- le impostazioni del progetto (`visualspec.settings`), solo quando l'utente sceglie il formato dei documenti
  (Requisito 20.3): il formato scelto, nella forma `{ "format": "openspec" }`. Aprire un progetto, anche più volte,
  non scrive le impostazioni.
