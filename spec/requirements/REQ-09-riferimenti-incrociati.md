# Requisito 9 - I riferimenti incrociati tra requisiti, decisioni e cambiamenti sono riconosciuti
- **Priorità:** alta
- **Stato:** 🟢 implementato

La proposal chiede di mostrare in modo chiaro i rimandi tra requisiti e decisioni architetturali, con link e
riferimenti incrociati. L'applicazione riconosce i riferimenti in tutti i documenti che contengono elementi, nelle
forme previste dal loro formato (Requisiti 21 e 22), e li mostra come collegamenti tra i nodi. Sono ammessi
riferimenti tra qualunque coppia di elementi, in entrambe le direzioni, anche tra formati diversi (Requisito 20.4).

---

## Requisito 9.1 - L'applicazione riconosce i riferimenti nelle forme previste
- **Priorità:** alta
- **Stato:** 🟢 implementato

L'applicazione riconosce i riferimenti in tutte le forme che il formato del documento prevede (ad esempio link
markdown e identificatori scritti nel testo), ignorando quelli dentro il codice. Un elemento che cita se stesso non
crea un riferimento.

---

## Requisito 9.2 - L'applicazione distingue i tipi di relazione
- **Priorità:** alta
- **Stato:** 🟢 implementato

L'applicazione ricava il tipo di ogni relazione da ciò che il formato prevede (ad esempio gli attributi di relazione,
o la struttura dei documenti); i riferimenti senza un tipo sono citazioni.
- Il collegamento mostra il tipo della relazione con un'etichetta e uno stile diversi per ogni tipo.
- Un registro di decisioni sostituito da un altro, secondo le relazioni del suo formato, è mostrato come superato.
- Se tra due elementi esistono sia una relazione tipizzata sia una citazione, viene mostrata solo la relazione
  tipizzata.
- Un riferimento che il formato fa valere per più elementi insieme (ad esempio un requisito con tutti i suoi
  discendenti) produce una relazione verso ciascuno di essi: ognuno, nella propria vista, mostra la relazione in
  ingresso.

---

## Requisito 9.3 - I riferimenti non risolti sono segnalati
- **Priorità:** media
- **Stato:** 🟢 implementato

Un riferimento a un elemento che non esiste (requisito, registro di decisioni, decisione, ...) non genera un
collegamento verso un nodo inesistente: viene segnalato come avviso (Requisito 14) e mostrato come tale nel dettaglio
dell'elemento che lo contiene.
