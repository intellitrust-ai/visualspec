# ADR 001 - Posizionamento dei nodi tramite annotazioni

- **Status:** ✅ **Accettato**
- **Data:** 2026-09-03
- **Decisore:** PO.
- **Correlato:** [Req-5](./requirements.md/#req-5)

Per ricordare le posizioni dei nodi decise dall'utente nella vista grafica, si utilizza un file di testo locale alla 
cartella. Lo stesso file viene utilizzato per ricordare il formato e gli snodi delle frecce che collegano i nodi così 
come il loro punto di ancoraggio.
Usiamo la strada seguita dal software https://github.com/archyne/archyne che utilizza delle annotazioni in un file di testo. 
Quel software ad es. visualizza un diagramma di classi in formato mermaid, e le annotazioni sono scritte come commenti 
nel file mermaid. Esempio di file mermaid con annotazioni per ricordare le posizioni dei nodi:
```
classDiagram
class Animal {
+int age
+makeSound() void
}
Animal <|-- Dog
%% graph:positions {"Animal":{"x":-36,"y":-48},"Dog":{"x":96,"y":120}}
```


Lo stesso file viene utilizzato per ricordare il formato e gli snodi delle frecce che collegano i nodi così come il loro
punto di ancoraggio.

