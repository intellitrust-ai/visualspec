# Requisito 11 - L'utente può cercare e filtrare gli elementi
- **Priorità:** media
- **Stato:** 🟢 implementato

- Ricerca testuale su identificatore, titolo e testo di tutti gli elementi del progetto, in qualunque formato, con
  evidenziazione dei risultati nella vista e, nell'elenco dei file, dei documenti che ne contengono e
  delle cartelle che sono un elemento trovato o che lo contiene (una change o una capability di OpenSpec).
- Filtri per tipo di elemento, per stato, per gli attributi che il formato rende filtrabili (come la priorità di un
  requisito nel formato architecture-centric) e per tipo di relazione, con i tipi, i valori e i nomi che il formato
  del progetto prevede (Requisito 20.1), e per mostrare o nascondere i nodi esterni e le relazioni in ingresso. Gli
  elementi esclusi dal filtro vengono nascosti o attenuati, senza modificare il layout salvato.
  - Una parte segue il filtro per tipo e lo stato dell'elemento che la contiene: escludere gli ADR esclude anche le
    loro decisioni.
  - I filtri per stato e per attributo offrono, oltre ai valori riconosciuti, il valore **non indicato**, per gli
    elementi senza l'attributo o con un valore non riconosciuto (Requisito 1.2). È scelto per impostazione
    predefinita, così un filtro non esclude un elemento solo perché non se ne conosce il valore.
  - Un filtro per attributo vale solo per i tipi di elemento che hanno quell'attributo.
- Le citazioni (relazioni senza tipo, Requisito 9.2) sono nascoste per impostazione predefinita nelle viste
  grafiche, perché sono molte e affollano la vista; un'opzione le mostra. Quando sono nascoste, sono nascosti anche i
  nodi esterni collegati solo da citazioni. Nel pannello di dettaglio (Requisito 10) le citazioni di un elemento sono
  sempre elencate.
