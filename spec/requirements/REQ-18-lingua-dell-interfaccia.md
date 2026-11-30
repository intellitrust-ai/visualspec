# Requisito 18 - L'interfaccia è in italiano e in inglese
- **Priorità:** media
- **Stato:** 🟢 implementato

I documenti di un progetto possono essere scritti in italiano o in inglese ([format-archcentric.md](../format-archcentric.md) riconosce
entrambe le forme), e chi li consulta non parla necessariamente la stessa lingua di chi li ha scritti. Per questo
l'interfaccia è disponibile in italiano e in inglese.
- Un selettore sempre visibile passa da una lingua all'altra senza ricaricare la pagina e senza lasciare la vista
  aperta.
- Alla prima apertura la lingua è quella preferita dal browser, se è l'italiano o l'inglese, altrimenti l'inglese.
  La scelta dell'utente è ricordata dal browser per le aperture successive.
- La lingua vale per tutti i testi dell'applicazione: comandi, nomi delle viste, avvisi (Requisito 14) e i termini
  del formato del progetto (Requisito 20.1): tipi di elemento e di relazione, stati e attributi che il formato
  riconosce, numero delle parti e dei figli. Un termine del formato si mostra nella lingua scelta anche quando
  l'autore lo ha scritto in un'altra: lo stato `proposto` di un requisito è "proposed" in inglese, il tipo di relazione
  `Soddisfa` è "Satisfies".
- Il contenuto dei documenti non si traduce: identificatori, titoli, testo e attributi o valori che il formato non
  riconosce (ad esempio un tipo di relazione che il formato non prevede) sono mostrati così come sono scritti.
