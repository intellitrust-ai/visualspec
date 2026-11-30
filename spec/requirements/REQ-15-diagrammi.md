# Requisito 15 - L'utente può visualizzare e modificare i diagrammi
- **Priorità:** media
- **Stato:** 🟢 implementato

I diagrammi del progetto sono diagrammi in sintassi Mermaid, ad esempio UML o SysML: i file di diagramma
(`.mermaid`) e i blocchi di diagramma dentro qualunque documento markdown ([format-archcentric.md](../format-archcentric.md), sezioni 1 e
2.1). Il modello del progetto è fatto di diagrammi: nasce come modello di analisi dei requisiti ed evolve nel modello
di design, e può essere un documento markdown con testo e diagrammi (es. `model.md`) oppure un insieme di file di
diagramma.
- Un file di diagramma si apre dall'elenco dei file (Requisito 4); un blocco di diagramma si apre dalla vista
  documento (Requisito 4.3). In entrambi i casi l'applicazione lo apre in un editor in cui l'utente lo modifica sia
  graficamente sia come testo, e le modifiche vengono salvate dove il diagramma si trova.
- Dall'elenco dei file l'utente può creare un nuovo file di diagramma.

Il collegamento tra gli elementi dei diagrammi e i requisiti o le decisioni architetturali è fuori dall'ambito di
questo requisito.
