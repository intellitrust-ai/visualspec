# Requisito 9 - I riferimenti incrociati tra requisiti, ADR, decisioni e piani sono riconosciuti
- **Priorità:** alta
- **Stato:** 🟢 implementato

La proposal chiede di mostrare in modo chiaro i rimandi tra requisiti e ADR, con link e riferimenti incrociati.
L'applicazione riconosce i riferimenti in tutti i documenti (requisiti, ADR e piani) e li mostra come collegamenti
tra i nodi. Sono ammessi riferimenti tra qualunque coppia di elementi, in entrambe le direzioni.

---

## Requisito 9.1 - L'applicazione riconosce i riferimenti nelle forme previste
- **Priorità:** alta
- **Stato:** 🟢 implementato

L'applicazione riconosce i riferimenti scritti come link markdown e come identificatori nel testo, secondo
[format.md](../format.md), sezioni 6.1 e 6.2, ignorando quelli dentro il codice (sezione 2.1).

---

## Requisito 9.2 - L'applicazione distingue i tipi di relazione
- **Priorità:** alta
- **Stato:** 🟢 implementato

L'applicazione ricava il tipo di ogni relazione dagli attributi di relazione ([format.md](../format.md), sezione 6.3);
i riferimenti nel testo sono citazioni senza tipo.
- Il collegamento mostra il tipo della relazione con un'etichetta e uno stile diversi per ogni tipo.
- Un ADR sostituito da un altro (`Sostituisce`) è mostrato come superato.
- Se tra due elementi esistono sia una relazione tipizzata sia una citazione, viene mostrata solo la relazione
  tipizzata.
- Un riferimento `Req-N.*` in un attributo di relazione (format.md, sezione 6.3) produce una relazione verso il
  requisito `Req-N` e una verso ciascuno dei suoi discendenti esistenti: ognuno di essi, nella propria vista, mostra
  la relazione in ingresso.

---

## Requisito 9.3 - I riferimenti non risolti sono segnalati
- **Priorità:** media
- **Stato:** 🟢 implementato

Un riferimento a un elemento che non esiste (requisito, ADR o decisione) non genera un collegamento verso un nodo
inesistente: viene segnalato come avviso (Requisito 14) e mostrato come tale nel dettaglio dell'elemento che lo
contiene.
