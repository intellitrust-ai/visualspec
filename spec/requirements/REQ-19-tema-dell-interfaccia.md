# Requisito 19 - L'interfaccia ha un tema chiaro e uno scuro
- **Priorità:** media
- **Stato:** 🟢 implementato
- **Correlato:** [Req-18](./REQ-18-lingua-dell-interfaccia.md)

Chi consulta i documenti a lungo, o lavora con il sistema e l'editor in tema scuro, deve poter usare l'applicazione
con un tema scuro. Per questo l'interfaccia ha un tema chiaro e uno scuro.
- Un selettore sempre visibile, accanto a quello della lingua, sceglie tra tema chiaro, tema scuro e tema del
  sistema, senza ricaricare la pagina e senza lasciare la vista aperta né perderne l'inquadratura e la selezione.
- Alla prima apertura vale il tema del sistema, che l'applicazione segue anche quando cambia mentre è aperta. La
  scelta dell'utente è ricordata dal browser per le aperture successive.
- Il tema vale per tutta l'applicazione: elenco dei file, viste grafiche (nodi, collegamenti e loro etichette, con i
  colori di stato, di priorità e dei tipi di relazione che restano riconoscibili), vista documento con i diagrammi
  disegnati, pannello di dettaglio, ricerca, filtri, avvisi ed editor dei diagrammi (Requisito 15).
- Il tema non cambia i file del progetto: non si scrive nel layout (Requisito 5.1) né nei diagrammi.
