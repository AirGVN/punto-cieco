# Punto cieco

**[Gioca](https://airgvn.github.io/punto-cieco/)** · gratis, nel browser, anche da telefono

![Il plastico di un museo visto dall'alto, con i coni delle telecamere](docs/copertina.png)

Monti telecamere, sensori e contatti sul plastico di un edificio. Poi cala la notte, e una ladra che calcola il percorso perfetto cerca l'unico buco che hai lasciato. Se passa, il buco c'era davvero.

- **Edificio del giorno**: un codice (`PC-20261229`), un edificio, identico per tutti. Cambia a mezzanotte, ora italiana.
- **Turno infinito**: edifici generati, budget sempre più stretto, tre notti storte e si chiude. Sequenza comune per una settimana.
- **Difendi**: dodici incarichi. **Infiltrati**: otto collaudi dal vivo, dalla parte della ladra.
- **Cantiere**: disegni una pianta e la mandi a qualcuno con un codice.

## Metterlo sul tuo sito

Una riga, l'altezza si adatta da sola:

```html
<script src="https://airgvn.github.io/punto-cieco/embed.js" data-play="daily" async></script>
```

Oppure un iframe normale:

```html
<iframe src="https://airgvn.github.io/punto-cieco/?embed=1&play=daily" title="Punto cieco"
        style="width:100%;aspect-ratio:16/10;min-height:540px;border:0" allow="autoplay; clipboard-write"></iframe>
```

`play` accetta `daily`, `endless`, `cantiere`, il nome di un incarico (`tabacchi`, `forno`, `gioielleria`, `canonica`, `gattara`, `caseificio`, `archivio`, `tronchese`, `museo`, `datacenter`, `villa`, `ultimo`) oppure `infiltrati-` seguito da `forno`, `gattara`, `archivio`, `museo`, `caseificio`, `datacenter`, `villa` o `ultimo`. Senza `play` si apre la pagina iniziale.

Il gioco avvisa la pagina che lo ospita quando una partita comincia o finisce:

```js
addEventListener('message', e => {
  if (e.origin === 'https://airgvn.github.io' && e.data?.source === 'punto-cieco') console.log(e.data);
  // { source: 'punto-cieco', event: 'result', mode: 'day', id: '2026-12-29', win: true, cost: 250 }
});
```

Questi messaggi servono per l'interfaccia. Non usarli per assegnare premi: chi gioca può falsificarli nel proprio browser.

## Classifica e anticheat

Il giocatore non invia mai un punteggio: invia **la soluzione**, cioè quali dispositivi ha messo e dove. Chi riceve ricostruisce l'edificio dal codice, controlla scorte, budget, posizioni e gatto, fa entrare la ladra e calcola da sé il risultato. Un valore impossibile non si può nemmeno scrivere.

| Tentativo | Cosa succede |
|---|---|
| Inventare costo o punti | Non c'è un campo dove metterli |
| Troppi dispositivi, budget sforato, telecamere sospese in aria | Respinto |
| Soluzione che non ferma la ladra | Respinta |
| Gara di ieri o di domani | Respinta: vale la data di ricezione, non quella del giocatore |
| Copiare la soluzione di un altro | A parità di risultato resta davanti chi è arrivato prima |

**Cosa non può impedire.** Il codice è pubblico, quindi qualcuno può farsi aiutare da un programma a cercare soluzioni. Il risultato sarebbe comunque vero e raggiungibile, ma non trovato a mano. Nel turno infinito le tre notti sono una regola del gioco, non della verifica: il turno si può comunque rifare quante volte si vuole.

Perché i conti tornino ovunque, il motore usa solo operazioni che lo standard IEEE 754 garantisce identiche su ogni macchina: niente `Math.sin`, `Math.exp` o `Math.hypot`, che cambiano nell'ultima cifra da un browser all'altro.

### Come arrivano i punteggi

Di base passano da GitHub, senza server da mantenere: il gioco apre una issue già compilata, [una Action](.github/workflows/classifica.yml) la verifica, risponde, la chiude e aggiorna il ramo `classifica`. Serve un account GitHub, e le issue sono pubbliche.

Per far giocare anche chi non ha un account c'è un piccolo server, senza dipendenze:

```sh
docker compose up -d        # gioco e classifica su http://localhost:8080
```

Se lo metti dietro un proxy che imposta `X-Forwarded-For`, aggiungi `TRUST_PROXY=1`. Per usarlo dalla versione su GitHub Pages scrivi il suo indirizzo **https** in `api`, dentro `config.js`.

## Com'è fatto

Niente dipendenze e niente compilazione: apri `index.html` da un server statico qualsiasi.

| File | Contenuto |
|---|---|
| `src/engine.js` | Visibilità, ladra (Dijkstra nello spazio e nel tempo), progettista automatico, generatore |
| `src/rules.js` | Codici di gara, punteggi, verifica. Condiviso da browser, Action e server |
| `src/render3d.js` | Il plastico in WebGL2, scritto a mano. `render2d.js` è la riserva senza WebGL2 |
| `src/game.js` | Interfaccia e modalità |
| `tools/` | Verifica delle issue e test: `node --test tools/*.test.js` |
| `server/` | Server facoltativo |

Modificare `engine.js` o `generate` cambia gli edifici di gara: un test controlla le impronte di alcuni di loro e fallisce se succede.

I font Barlow sono sotto [SIL Open Font License](fonts/OFL.txt).
