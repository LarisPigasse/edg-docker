# Analisi delle classi Tailwind (ADR127, L083)

Trova dove tailwind-merge (cn di @edg/ui) cambia il risultato rispetto a una semplice unione
delle classi: dentro ogni chiamata cn(...) e fra le classi passate da fuori (className="...")
e quelle interne del componente. Serve prima di convertire a cn() un componente scritto con
stringhe template (Button, UserAvatar, QuickLink, azioni, layout custom).

Uso, fuori dai repository (L081):
    mkdir -p ~/audit && cd ~/audit && npm init -y && npm install tailwind-merge@3 @babel/parser @babel/traverse
    cp <questa cartella>/*.js ~/audit/
    node analisi.js ~/mnt/edg-system > rapporto.json && node coppie.js > coppie.json

`config.js` deve restare uguale alla configurazione di `packages/ui/src/utils/classi.ts`.
Ogni coppia (tolta -> vince) si confronta poi con l'ordine reale delle regole nel CSS del
browser (document.styleSheets, indice della regola per ogni classe): se oggi vince già la
stessa classe non cambia niente, altrimenti è un cambiamento da guardare a video.
