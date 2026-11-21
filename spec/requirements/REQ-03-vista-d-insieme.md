# Requisito 3 - Una vista d'insieme visualizza i requisiti e le decisioni architetturali
- **Priorità:** alta
- **Stato:** 🟢 implementato

Requisiti e decisioni architetturali possono stare nella stessa vista grafica (vista d'insieme), con link fra i due
tipi di documento. Tre opzioni indipendenti scelgono cosa contiene, in qualunque combinazione: tutti i requisiti (con i
loro gruppi, se il formato li prevede), tutti i registri di decisioni (gli ADR, nel formato architecture-centric),
tutti i cambiamenti (Requisito 17: i piani del Requisito 21.7, le change del Requisito 22.1).
I singoli requisiti, ciascun registro di decisioni e ciascun cambiamento sono visualizzati come nodi; le decisioni non
sono nodi di questa vista.
Ci sono dei link fra i nodi quando un requisito è correlato a un registro di decisioni o viceversa, secondo i
riferimenti definiti nel Requisito 9. I riferimenti che partono da una decisione o arrivano a una decisione sono
collegati al nodo che la contiene: il suo registro di decisioni o il suo cambiamento. Più relazioni dello stesso tipo
tra gli stessi due nodi sono mostrate come un solo collegamento, con il loro numero.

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
- il nodo di un requisito mostra intestazione, titolo, priorità e stato, quelli che il formato prevede. Priorità e
  stato sono resi anche in modo visivo (es. colore o badge), e i requisiti rifiutati o deprecati sono distinguibili a
  colpo d'occhio;
- il nodo di un registro di decisioni mostra intestazione, titolo, stato e numero di decisioni;
- il nodo di una decisione mostra intestazione e titolo, o l'inizio del testo se non ha titolo;
- il nodo di un cambiamento mostra intestazione, titolo, stato e, se il formato lo prevede, l'avanzamento.

---

## Requisito 3.2 - La gerarchia dei requisiti è visibile
- **Priorità:** media
- **Stato:** 🟢 implementato

Nelle viste dei requisiti (Requisito 4.2) e nella vista d'insieme, la relazione padre-figlio tra
requisiti (Requisito 1.3) è mostrata come collegamento di contenimento, con uno stile distinto da quello dei
riferimenti.
