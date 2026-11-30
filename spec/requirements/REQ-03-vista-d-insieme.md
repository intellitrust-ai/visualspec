# Requisito 3 - Una vista d'insieme visualizza tutti gli elementi del progetto
- **Priorità:** alta
- **Stato:** 🟢 implementato

Tutti gli elementi del progetto possono stare nella stessa vista grafica (vista d'insieme), con i collegamenti fra
loro: requisiti, decisioni architetturali, cambiamenti, nei tipi che il formato del progetto prevede (Requisito 20.1).
Un'opzione per ogni tipo di elemento sceglie se la vista lo contiene, in qualunque combinazione: ad esempio i
requisiti, gli ADR e i piani nel formato architecture-centric, le capability, i requisiti e le change in OpenSpec.

Ogni elemento è un nodo, tranne le parti di un altro elemento (Requisito 20.1), come le decisioni di un ADR o di una
change: i riferimenti che partono da una parte o arrivano a una parte sono collegati al nodo dell'elemento che la
contiene. Più relazioni dello stesso tipo tra gli stessi due nodi sono mostrate come un solo collegamento, con il loro
numero.

---

## Requisito 3.1 - I nodi mostrano come l'elemento viene citato e i suoi attributi principali
- **Priorità:** alta
- **Stato:** 🟢 implementato

La notazione è propria dell'applicazione: la proposal cita i diagrammi dei requisiti SysML come ispirazione, ma la
notazione SysML non è adottata, perché mette in secondo piano gli identificatori e non distingue a colpo d'occhio i
tipi di relazione. Una vista in notazione SysML potrà essere aggiunta in futuro come vista alternativa.
- ogni nodo mostra in testa la sua **intestazione**: ciò che permette di riconoscere l'elemento e di citarlo. Ogni
  formato stabilisce, per ciascun tipo di elemento, se l'intestazione è l'identificatore, il titolo, un nome breve o
  una loro combinazione (Requisiti 21 e 22); il resto del nodo non ripete ciò che l'intestazione già mostra;
- il nodo mostra poi il titolo, il tipo dell'elemento e il suo stato, se il formato lo prevede, e gli attributi
  principali che il formato indica (ad esempio la priorità di un requisito). Lo stato è reso anche in modo visivo
  (colore o badge), e gli elementi rifiutati, deprecati o superati sono distinguibili a colpo d'occhio;
- il nodo di un elemento con parti ne mostra il numero, e quello di un cambiamento il suo avanzamento, se il formato
  lo prevede;
- il nodo di una parte mostra intestazione e titolo, o l'inizio del testo se non ha titolo.

---

## Requisito 3.2 - La gerarchia degli elementi è visibile
- **Priorità:** media
- **Stato:** 🟢 implementato

In ogni vista grafica, la relazione tra un elemento e gli elementi che contiene (la gerarchia dei requisiti,
Requisito 1.3; i requisiti di una capability; le decisioni di un ADR) è mostrata come collegamento di contenimento,
con uno stile distinto da quello dei riferimenti.
