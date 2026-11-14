# Requisito 3 - Una vista d'insieme visualizza i requisiti e i documenti ADR
- **Priorità:** alta
- **Stato:** 🟢 implementato

Requisiti e ADR possono stare nella stessa vista grafica (vista d'insieme), con link fra i due tipi di documento.
Tre opzioni indipendenti scelgono cosa contiene: tutti i requisiti, tutti gli ADR, tutti i piani (Requisito 17), in
qualunque combinazione.
I singoli requisiti, ciascun ADR e ciascun piano sono visualizzati come nodi; le decisioni non sono nodi di questa
vista.
Ci sono dei link fra i nodi quando un requisito è correlato a un ADR o viceversa, secondo i riferimenti definiti nel
Requisito 9. I riferimenti che partono da una decisione o arrivano a una decisione sono collegati al nodo del suo
ADR. Più relazioni dello stesso tipo tra gli stessi due nodi sono mostrate come un solo collegamento, con il loro
numero.

---

## Requisito 3.1 - I nodi mostrano identificatore, titolo e attributi principali
- **Priorità:** alta
- **Stato:** 🟢 implementato

La notazione è propria dell'applicazione: la proposal cita i diagrammi dei requisiti SysML come ispirazione, ma la
notazione SysML non è adottata, perché mette in secondo piano gli identificatori e non distingue a colpo d'occhio i
tipi di relazione. Una vista in notazione SysML potrà essere aggiunta in futuro come vista alternativa.
- ogni nodo mostra in testa il suo identificatore, che è il modo in cui requisiti e decisioni vengono citati;
- il nodo di un requisito mostra identificatore, titolo, priorità e stato. Priorità e stato sono resi anche in modo
  visivo (es. colore o badge), e i requisiti rifiutati o deprecati sono distinguibili a colpo d'occhio;
- il nodo di un ADR mostra identificatore, titolo, stato e numero di decisioni;
- il nodo di una decisione mostra identificatore e titolo, o l'inizio del testo se non ha titolo.

---

## Requisito 3.2 - La gerarchia dei requisiti è visibile
- **Priorità:** media
- **Stato:** 🟢 implementato

Nelle viste dei requisiti (Requisito 4.2) e nella vista d'insieme, la relazione padre-figlio tra
requisiti (Requisito 1.3) è mostrata come collegamento di contenimento, con uno stile distinto da quello dei
riferimenti.
