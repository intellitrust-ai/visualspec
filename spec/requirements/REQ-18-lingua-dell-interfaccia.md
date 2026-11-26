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
- La lingua vale per tutti i testi dell'applicazione: comandi, nomi delle viste, etichette dei nodi e dei
  collegamenti (valori di stato e di priorità, tipi di relazione noti, numero di decisioni e di figli) e avvisi
  (Requisito 14). I nomi dei valori e dei tipi di relazione sono quelli di [format-archcentric.md](../format-archcentric.md), sezioni 2.4 e
  6.3, nella lingua scelta.
- Il contenuto dei documenti non si traduce: identificatori, titoli, testo e attributi non riconosciuti sono mostrati
  così come sono scritti.
