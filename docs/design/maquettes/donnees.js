// Données de démonstration des maquettes : vraies cartes TCGdex (fr), prix Cardmarket
// moyens relevés le 2026-12-17, quantités et dates d'ajout inventées.

window.SERIES = [
  { id: 'sv03.5', nom: '151', bloc: 'Écarlate et Violet', officielles: 165 },
  { id: 'sv08', nom: 'Étincelles Déferlantes', bloc: 'Écarlate et Violet', officielles: 191 },
  { id: 'sv08.5', nom: 'Évolutions Prismatiques', bloc: 'Écarlate et Violet', officielles: 131 },
  { id: 'sv03', nom: 'Flammes Obsidiennes', bloc: 'Écarlate et Violet', officielles: 197 },
  { id: 'sv02', nom: 'Évolutions à Paldea', bloc: 'Écarlate et Violet', officielles: 193 },
  { id: 'sv01', nom: 'Écarlate et Violet', bloc: 'Écarlate et Violet', officielles: 198 },
  { id: 'swsh3', nom: 'Ténèbres Embrasées', bloc: 'Épée et Bouclier', officielles: 189 },
  { id: 'swsh12.5', nom: 'Zénith Suprême', bloc: 'Épée et Bouclier', officielles: 159 },
];

// Cartes possédées par série (pour la progression), hors cartes détaillées ci-dessous.
window.POSSEDEES = { 'sv03.5': 112, sv08: 64, 'sv08.5': 41, sv03: 23, sv02: 17, sv01: 9, swsh3: 12, 'swsh12.5': 5 };

// [série, numéro, nom, rareté TCGdex, prix €, quantité, variante, ajoutée le]
const brut = [
  ['sv03.5', '199', 'Dracaufeu-ex', 'Illustration spéciale rare', 312.43, 1, 'holo', '2026-12-15'],
  ['sv08', '238', 'Pikachu-ex', 'Illustration spéciale rare', 209.81, 1, 'holo', '2026-11-02'],
  ['sv03.5', '200', 'Tortank-ex', 'Illustration spéciale rare', 120.43, 1, 'holo', '2026-10-21'],
  ['sv03.5', '173', 'Pikachu', 'Illustration rare', 62.47, 1, 'holo', '2026-12-13'],
  ['sv03.5', '166', 'Bulbizarre', 'Illustration rare', 57.51, 1, 'holo', '2026-09-30'],
  ['sv03.5', '176', 'Têtarte', 'Illustration rare', 40.38, 1, 'holo', '2026-12-10'],
  ['sv03.5', '183', 'Dracaufeu-ex', 'Ultra Rare', 39.68, 1, 'holo', '2026-11-18'],
  ['sv03.5', '205', 'Mew-ex', 'Hyper rare', 21.62, 1, 'holo', '2026-12-08'],
  ['sv03.5', '196', "Invitation d'Erika", 'Ultra Rare', 8.66, 1, 'holo', '2026-10-05'],
  ['sv03.5', '006', 'Dracaufeu-ex', 'Double rare', 8.03, 1, 'holo', '2026-09-12'],
  ['sv03.5', '151', 'Mew-ex', 'Double rare', 7.52, 2, 'holo', '2026-11-25'],
  ['sv08', '161', 'Terapagos', 'Rare', 4.29, 1, 'holo', '2026-11-02'],
  ['sv08', '057', 'Pikachu-ex', 'Double rare', 4.12, 1, 'holo', '2026-11-02'],
  ['sv03.5', '094', 'Ectoplasma', 'Rare', 2.7, 1, 'reverse', '2026-12-13'],
  ['sv03.5', '150', 'Mewtwo', 'Rare', 1.21, 1, 'normal', '2026-10-21'],
  ['sv08', '091', 'Trépassable-ex', 'Double rare', 0.67, 1, 'holo', '2026-11-02'],
  ['sv03.5', '025', 'Pikachu', 'Commune', 0.2, 3, 'normal', '2026-09-12'],
  ['sv03.5', '007', 'Carapuce', 'Commune', 0.19, 2, 'reverse', '2026-10-05'],
  ['sv03.5', '001', 'Bulbizarre', 'Commune', 0.17, 1, 'normal', '2026-09-12'],
  ['sv03.5', '143', 'Ronflex', 'Peu Commune', 0.15, 1, 'normal', '2026-11-25'],
  ['sv03.5', '147', 'Minidraco', 'Commune', 0.13, 1, 'reverse', '2026-12-15'],
  ['sv03.5', '004', 'Salamèche', 'Commune', 0.12, 2, 'normal', '2026-09-12'],
  ['sv03.5', '133', 'Évoli', 'Commune', 0.12, 1, 'normal', '2026-12-10'],
  ['sv03.5', '054', 'Psykokwak', 'Commune', 0.12, 1, 'normal', '2026-10-05'],
  ['sv03.5', '039', 'Rondoudou', 'Commune', 0.08, 1, 'reverse', '2026-12-08'],
  ['sv03.5', '092', 'Fantominus', 'Commune', 0.08, 1, 'normal', '2026-12-13'],
  ['sv03.5', '063', 'Abra', 'Commune', 0.07, 1, 'normal', '2026-11-18'],
  ['sv03.5', '052', 'Miaouss', 'Commune', 0.06, 2, 'normal', '2026-10-21'],
  ['sv03.5', '129', 'Magicarpe', 'Commune', 0.06, 1, 'normal', '2026-11-25'],
  ['sv08', '001', 'Noeunoeuf', 'Commune', 0.04, 1, 'normal', '2026-11-02'],
];

window.CARTES = brut.map(([serie, numero, nom, rarete, prix, quantite, variante, ajout]) => ({
  serie,
  numero,
  nom,
  rarete,
  prix,
  quantite,
  variante,
  ajout,
  image: `https://assets.tcgdex.net/fr/sv/${serie}/${numero}/low.webp`,
}));

/**
 * Raretés TCGdex (fr) → niveau de liseré (ADR 0011).
 * gris : commune · bleu : peu commune et rare · violet : ultra · or : secrète.
 * Les raretés propres à TCG Pocket (diamants, étoiles, couronne) ne sont pas concernées.
 */
window.NIVEAU_RARETE = {
  Commune: 'commune',
  'Sans Rareté': 'commune',
  Promo: 'commune',
  'Peu Commune': 'rare',
  Rare: 'rare',
  'Rare Holo': 'rare',
  'Holo Rare': 'rare',
  'Double rare': 'ultra',
  'Ultra Rare': 'ultra',
  'Illustration rare': 'ultra',
  'Holo Rare V': 'ultra',
  'Holo Rare VMAX': 'ultra',
  'Holo Rare VSTAR': 'ultra',
  'Rare Holo LV.X': 'ultra',
  'Rare Prime': 'ultra',
  LÉGENDE: 'ultra',
  'Radieux Rare': 'ultra',
  'Dresseur Full Art': 'ultra',
  'Shiny rare': 'ultra',
  'Shiny rare V': 'ultra',
  'Shiny rare VMAX': 'ultra',
  'Pikachu Rare': 'ultra',
  'Collection Classique': 'ultra',
  Magnifique: 'ultra',
  'Futuristic Rare': 'ultra',
  'HIGH-TECH rare': 'ultra',
  'Mega Attack Rare': 'ultra',
  'Illustration spéciale rare': 'secrete',
  'Hyper rare': 'secrete',
  'Méga Hyper Rare': 'secrete',
  'Chromatique ultra rare': 'secrete',
  'Magnifique rare': 'secrete',
  'Rare Noir Blanc': 'secrete',
  'RGB Rare': 'secrete',
};

// Série 151 complète (cartes officielles 1 à 165) pour l'écran de détail de série.
window.NOMS_151 = ["Bulbizarre", "Herbizarre", "Florizarre-ex", "Salamèche", "Reptincel", "Dracaufeu-ex", "Carapuce", "Carabaffe", "Tortank-ex", "Chenipan", "Chrysacier", "Papilusion", "Aspicot", "Coconfort", "Dardargnan", "Roucool", "Roucoups", "Roucarnage", "Rattata", "Rattatac", "Piafabec", "Rapasdepic", "Abo", "Arbok-ex", "Pikachu", "Raichu", "Sabelette", "Sablaireau", "Nidoran♀", "Nidorina", "Nidoqueen", "Nidoran♂", "Nidorino", "Nidoking", "Mélofée", "Mélodelfe", "Goupix", "Feunard-ex", "Rondoudou", "Grodoudou-ex", "Nosferapti", "Nosferalto", "Mystherbe", "Ortide", "Rafflesia", "Paras", "Parasect", "Mimitoss", "Aéromite", "Taupiqueur", "Triopikeur", "Miaouss", "Persian", "Psykokwak", "Akwakwak", "Férosinge", "Colossinge", "Caninos", "Arcanin", "Ptitard", "Têtarte", "Tartard", "Abra", "Kadabra", "Alakazam-ex", "Machoc", "Machopeur", "Mackogneur", "Chétiflor", "Boustiflor", "Empiflor", "Tentacool", "Tentacruel", "Racaillou", "Gravalanch", "Grolem-ex", "Ponyta", "Galopa", "Ramoloss", "Flagadoss", "Magnéti", "Magnéton", "Canarticho", "Doduo", "Dodrio", "Otaria", "Lamantine", "Tadmorv", "Grotadmorv", "Kokiyas", "Crustabri", "Fantominus", "Spectrum", "Ectoplasma", "Onix", "Soporifik", "Hypnomade", "Krabby", "Krabboss", "Voltorbe", "Électrode", "Noeunoeuf", "Noadkoko", "Osselait", "Ossatueur", "Kicklee", "Tygnon", "Excelangue", "Smogo", "Smogogo", "Rhinocorne", "Rhinoféros", "Leveinard", "Saquedeneu", "Kangourex-ex", "Hypotrempe", "Hypocéan", "Poissirène", "Poissoroy", "Stari", "Staross", "M. Mime", "Insécateur", "Lippoutou-ex", "Élektek", "Magmar", "Scarabrute", "Tauros", "Magicarpe", "Léviator", "Lokhlass", "Métamorph", "Évoli", "Aquali", "Voltali", "Pyroli", "Porygon", "Amonita", "Amonistar", "Kabuto", "Kabutops", "Ptéra", "Ronflex", "Artikodin", "Électhor-ex", "Sulfura", "Minidraco", "Draco", "Dracolosse", "Mewtwo", "Mew-ex", "Fossile Dôme Ancien", "Fossile Nautile Ancien", "Vieil Ambre Ancien", "Gros Ballon", "Transfert de Léo", "Piste Cyclable", "Aide de Nina", "Stickers Énergie", "Invitation d'Erika", "Charisme de Giovanni", "Pince Attrapeuse", "Restes", "Lunettes de Protection", "Bandeau Rigide"];

// Cartes possédées dans 151 : celles détaillées plus d'autres, choisies de façon fixe.
const detail151 = new Set(CARTES.filter((c) => c.serie === 'sv03.5').map((c) => +c.numero));
window.POSSEDE_151 = new Set(
  NOMS_151.map((_, i) => i + 1).filter((n) => detail151.has(n) || (n * 37) % 100 < 72),
);
POSSEDEES['sv03.5'] = POSSEDE_151.size;

// Résultats d'une recherche manuelle « dracaufeu » (TCGdex, fr).
// [id, nom, série, numéro, cartes officielles, rareté, prix €, image]
window.RECHERCHE = [["sv03.5-199", "Dracaufeu-ex", "151", "199", 165, "Illustration spéciale rare", 312.43, "https://assets.tcgdex.net/fr/sv/sv03.5/199"], ["swsh3-20", "Dracaufeu VMAX", "Ténèbres Embrasées", "20", 189, "Holo Rare VMAX", 42.55, "https://assets.tcgdex.net/fr/swsh/swsh3/20"], ["sv03.5-183", "Dracaufeu-ex", "151", "183", 165, "Ultra Rare", 39.68, "https://assets.tcgdex.net/fr/sv/sv03.5/183"], ["sv03.5-006", "Dracaufeu-ex", "151", "006", 165, "Double rare", 8.03, "https://assets.tcgdex.net/fr/sv/sv03.5/006"], ["swsh9-018", "Dracaufeu VSTAR", "Stars Étincelantes", "018", 172, "Holo Rare VSTAR", 7.68, "https://assets.tcgdex.net/fr/swsh/swsh9/018"], ["swsh12.5-018", "Dracaufeu V", "Zénith Suprême", "018", 159, "Holo Rare V", 5.57, "https://assets.tcgdex.net/fr/swsh/swsh12.5/018"], ["sv04.5-054", "Dracaufeu-ex", "Destinées de Paldea", "054", 91, "Double rare", 3.56, "https://assets.tcgdex.net/fr/sv/sv04.5/054"], ["me02-013", "Méga-Dracaufeu X-ex", "Flammes Fantasmagoriques", "013", 94, "Double rare", 2.73, "https://assets.tcgdex.net/fr/me/me02/013"]].map(([id, nom, serie, numero, officielles, rarete, prix, image]) => ({
  id, nom, serie, numero, officielles, rarete, prix, image: image + '/low.webp',
}));
