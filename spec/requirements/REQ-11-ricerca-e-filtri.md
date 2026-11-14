# Requisito 11 - L'utente può cercare e filtrare gli elementi
- **Priorità:** media
- **Stato:** 🟢 implementato

- Ricerca testuale su identificatore, titolo e testo di requisiti, ADR, decisioni e piani di tutto il progetto, con
  evidenziazione dei risultati nella vista e, nell'elenco dei file, dei documenti che ne contengono.
- Filtri per tipo di elemento (requisito, decisione, piano), priorità, stato e tipo di relazione, e per mostrare o
  nascondere i nodi esterni e le relazioni in ingresso. Gli elementi esclusi dal filtro vengono nascosti o
  attenuati, senza modificare il layout salvato.
  - Nel filtro per tipo, "decisione" comprende gli ADR e le loro decisioni.
  - I filtri per priorità e per stato offrono, oltre ai valori riconosciuti, il valore **non indicato**, per gli
    elementi senza l'attributo o con un valore non riconosciuto (Requisito 1.2). È scelto per impostazione
    predefinita, così un filtro non esclude un elemento solo perché non se ne conosce il valore.
  - Il filtro per priorità vale solo per i requisiti, che sono i soli ad avere una priorità; il filtro per stato
    vale per requisiti, ADR e piani, e una decisione segue lo stato del suo ADR.
- Le citazioni (relazioni senza tipo, Requisito 9.2) sono nascoste per impostazione predefinita nelle viste
  grafiche, perché sono molte e affollano la vista; un'opzione le mostra. Quando sono nascoste, sono nascosti anche i
  nodi esterni collegati solo da citazioni. Nel pannello di dettaglio (Requisito 10) le citazioni di un elemento sono
  sempre elencate.
