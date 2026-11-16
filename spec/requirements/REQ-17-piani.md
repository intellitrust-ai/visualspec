# Requisito 17 - L'applicazione legge i piani
- **Priorità:** media
- **Stato:** 🟢 implementato

Il processo descritto dalla proposal prevede, dopo l'analisi e il design, un piano di implementazione, e un piano per
ogni cambiamento successivo. L'applicazione legge i piani della cartella `plans/` secondo
[format.md](../format.md), sezione 7, e li mostra come elementi, con le relazioni della loro intestazione (in
particolare `Realizza`) e le citazioni del loro testo.

I file della cartella `plans/` il cui nome non inizia con un numero di piano non sono piani e non producono avvisi:
sono trattati come altri documenti markdown (Requisito 4.3). Vengono segnalati come avviso (Requisito 14):
- un file di piano senza titolo di livello 1;
- un numero nel titolo diverso da quello nel nome del file (vale il numero del nome del file);
- due piani con lo stesso numero (nel grafo viene mostrato solo il primo, cercando prima nella cartella `plans/`, poi in
  `implementation/` e poi in `tasks/`, in ordine di nome del file; [format.md](../format.md), sezione 1).

Gli attributi vengono mostrati come per gli ADR (Requisito 2.3); stato e data vengono riconosciuti, gli altri
attributi, come `Branch`, vengono mostrati così come sono scritti.
