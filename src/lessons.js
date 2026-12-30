/* La scuola: sette piante minuscole, un'idea ciascuna. "vero" racconta come funziona fuori dal gioco. */
import { lessonMaps } from './content.js';

const TEXT = {
  cono: [
    'Il cono',
    'Una telecamera fissa, un corridoio. Si monta toccando il pavimento accanto a un muro. Poi trascina il pallino blu per girarla verso il passaggio.',
    'Se la punti contro il muro di fronte la vedi passare per un attimo. Puntala nel senso del corridoio.',
    'Quanto vede largo una telecamera dipende dalla focale. Un’ottica corta, da 2,8 mm, prende tutta la stanza; una da 12 mm ne prende una fetta, ma ci leggi una faccia in fondo. Più largo vuol dire meno dettaglio.'
  ],
  vicino: [
    'Vedere non è riconoscere',
    'Stesso cono, ma adesso conta la distanza. I punti neri sul pavimento sono grandi dove la ladra è riconoscibile e piccoli dove è solo una sagoma. Mettili sulla sua strada.',
    'Il corridoio è largo e lei passa dove i punti sono piccoli. Avvicinati alla porta, o usa la seconda telecamera.',
    'Per anni gli installatori hanno contato i pixel per metro: circa 25 per accorgersi che c’è qualcuno, 250 per dire chi è. Erano i valori della EN 62676-4 del 2014. L’edizione 2025 ha rivisto i criteri, ma la distanza continua a mangiarsi i dettagli.'
  ],
  porte: [
    'Contatti',
    'Nel furgone ci sono solo contatti. Vanno sulle porte e sugli ingressi, e scattano due volte: quando entra e quando esce.',
    'Conta i passaggi obbligati: ce ne sono esattamente quanti ne servono.',
    'Un contatto magnetico è una calamita sull’anta e un interruttore sul telaio. Costa poco e non ha angoli ciechi, ma sa dire solo che la porta si è aperta, non chi è passato.'
  ],
  gatto: [
    'Il collega peloso',
    'I sensori di movimento coprono tutto attorno a sé, a corto raggio. Le zampe sul pavimento sono la ronda del gatto: se un sensore la tocca, è falso allarme.',
    'Lei deve passare dalla porta in basso, il gatto no.',
    'Un sensore PIR non vede: misura il calore che si sposta. Rende di più se lo attraversi di lato che se gli vai incontro. I modelli “pet immune” sono meno sensibili vicino al pavimento, e un gatto su uno scaffale li frega lo stesso.'
  ],
  linee: [
    'Fili invisibili',
    'La barriera tira una riga da parete a parete. Il tappeto copre una casella sola, ma puoi posarlo anche nella zona tratteggiata, dove il cliente non vuole buchi nei muri.',
    'Le barriere vanno messe di traverso alla sua strada, non nel suo verso. Il tappeto rende sulla soglia.',
    'Una barriera a infrarossi attivi ha un trasmettitore e un ricevitore: se il raggio si interrompe, scatta. Quelle serie usano più raggi, così un uccello o una foglia non bastano.'
  ],
  rotanti: [
    'Quella che gira',
    'Le rotanti costano poco e arrivano lontano. Montane due e guarda che cosa combina lei. Poi risolvila come preferisci.',
    'Ha aspettato che guardassero altrove. La fissa, invece, non si distrae mai.',
    'Una telecamera motorizzata in ronda guarda un punto alla volta. Negli impianti veri si affianca a quelle fisse, non le sostituisce: serve a seguire e ingrandire, non a coprire.'
  ],
  guasto: [
    'Se una si spegne',
    'Stanotte ha una tronchese e può accecare un dispositivo a sua scelta. Sceglierà quello che le dà più fastidio.',
    'Prova a immaginare di togliere il pezzo più importante: quello che resta deve bastare.',
    'Si chiama singolo punto di guasto: un cavo in vista, un solo switch, un solo registratore. Chi collauda un impianto cerca quello per primo.'
  ]
};
export const lessons = lessonMaps.map((l, i) => {
  const [name, brief, retry, vero] = TEXT[l.id];
  return { ...l, n: i + 1, name, brief, retry, vero };
});
