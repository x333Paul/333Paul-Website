const IMAGES = [{"id": "001", "title": "Strada Signature", "ratio": 0.784}, {"id": "002", "title": "Strada Website", "ratio": 0.615}, {"id": "003", "title": "Curatr Labels", "ratio": 0.935}, {"id": "004", "title": "333 Notice", "ratio": 0.802}, {"id": "005", "title": "Curatr Label", "ratio": 0.545}, {"id": "006", "title": "Curatr Website", "ratio": 1.555}, {"id": "007", "title": "Strada Logo", "ratio": 1.664}, {"id": "008", "title": "Hyacinthe", "ratio": 1.49}, {"id": "009", "title": "333 Vision", "ratio": 0.809}, {"id": "010", "title": "Feldman Logo", "ratio": 1.488}, {"id": "011", "title": "Amsterdam Index", "ratio": 0.802}, {"id": "012", "title": "Amsterdam Book", "ratio": 0.8}, {"id": "013", "title": "Curatr Website", "ratio": 1.773}, {"id": "014", "title": "333 Path", "ratio": 0.804}, {"id": "015", "title": "Feldman Logotype", "ratio": 0.791}, {"id": "016", "title": "Exclusible Monogram", "ratio": 0.889}, {"id": "017", "title": "Feldman", "ratio": 0.889}, {"id": "018", "title": "Exclusible Grid", "ratio": 0.791}, {"id": "019", "title": "Hyacinthe Certificate", "ratio": 0.791}, {"id": "020", "title": "Feldman Logotype", "ratio": 1.0}, {"id": "021", "title": "Hyacinthe Logotype", "ratio": 0.795}, {"id": "022", "title": "Feldman Envelope", "ratio": 0.98}, {"id": "023", "title": "Hyacinthe", "ratio": 1.582}, {"id": "024", "title": "Hyacinthe Logotype", "ratio": 0.791}, {"id": "025", "title": "Hyacinthe Certificate", "ratio": 0.791}, {"id": "026", "title": "Hyacinthe Photography", "ratio": 0.791}, {"id": "027", "title": "Hyacinthe Photography", "ratio": 0.889}, {"id": "028", "title": "Feldman", "ratio": 0.791}, {"id": "029", "title": "Feldman", "ratio": 0.796}, {"id": "030", "title": "Feldman Logo", "ratio": 0.791}, {"id": "031", "title": "Feldman Temp", "ratio": 0.791}, {"id": "032", "title": "Feldman Card", "ratio": 0.889}, {"id": "033", "title": "Exclusible", "ratio": 0.791}, {"id": "034", "title": "Exclusible", "ratio": 0.804}, {"id": "035", "title": "Exclusible Iconography", "ratio": 0.791}, {"id": "036", "title": "Exclusible Server", "ratio": 0.889}, {"id": "037", "title": "Exclusible Digital", "ratio": 0.791}, {"id": "038", "title": "Heim+Viladrich", "ratio": 0.75}, {"id": "039", "title": "Heim+Viladrich", "ratio": 0.75}, {"id": "041", "title": "Heim+Viladrich", "ratio": 0.75}, {"id": "042", "title": "Heim+Viladrich", "ratio": 0.75}, {"id": "043", "title": "Heim+Viladrich", "ratio": 0.75}, {"id": "044", "title": "Heim+Viladrich", "ratio": 0.75}];

/* Tailles : l'orientation de l'image est fixe (paysage reste paysage, portrait reste portrait),
   la taille est tirée au hasard dans son orientation, jamais la même que l'image voisine. */
const SIZE_SETS = { P: ['S_P', 'M_P', 'L_P'], L: ['M_L', 'L_L'] };
const orientationOf = r => (r > 1 ? 'L' : 'P');
function pickSizes(list, prevSize, wrap) {
  let last = prevSize;
  list.forEach((it, i) => {
    const all = SIZE_SETS[orientationOf(it.ratio)];
    let opts = all.filter(s => s !== last);
    if (wrap && i === list.length - 1) { const o2 = opts.filter(s => s !== list[0].size); if (o2.length) opts = o2; }
    it.size = opts[Math.random() * opts.length | 0];
    last = it.size;
  });
  return list;
}
