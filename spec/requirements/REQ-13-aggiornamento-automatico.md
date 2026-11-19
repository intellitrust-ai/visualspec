# Requisito 13 - La vista si aggiorna quando i documenti cambiano
- **Priorità:** media
- **Stato:** 🟢 implementato

I documenti vengono modificati mentre l'applicazione è aperta. Quando un documento del progetto viene creato,
modificato o eliminato sul disco, l'applicazione rilegge i documenti e aggiorna le viste senza perdere il layout
(Requisito 5.1), la vista corrente e l'elemento selezionato, se esiste ancora.
Lo stesso vale per i diagrammi (Requisito 15): se l'utente ha modifiche non ancora salvate quando il diagramma
aperto cambia sul disco, l'applicazione lo avvisa e gli fa scegliere quale versione tenere. Per un blocco di
diagramma conta il blocco: modifiche ad altre parti del documento non creano conflitto, ma se il blocco è cambiato
o non si ritrova più nel documento la modifica non viene salvata e l'utente viene avvisato.
