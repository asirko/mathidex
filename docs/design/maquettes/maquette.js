// Comportements communs des maquettes : thème, bandeau parent, navigation, aides d'affichage.
// Paramètres d'URL : ?theme=clair|sombre (sinon réglage de l'appareil) et ?parent=1.

const params = new URLSearchParams(location.search);
const themeForce = params.get('theme') || localStorage.getItem('mathidex-theme');
if (themeForce) document.documentElement.dataset.theme = themeForce;

window.ICONES = {
  collection:
    '<svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="3" width="7.5" height="10" rx="1"/><rect x="13.5" y="3" width="7.5" height="10" rx="1"/><path d="M3 17h18M3 21h12"/></svg>',
  scanner:
    '<svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><path d="M3 8V4h4M17 4h4v4M21 16v4h-4M7 20H3v-4"/><rect x="8" y="7" width="8" height="10" rx="1"/></svg>',
  series:
    '<svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" aria-hidden="true"><path d="M12 3 21 8l-9 5-9-5 9-5Z"/><path d="m3 13 9 5 9-5"/></svg>',
  loupe:
    '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m20 20-4-4"/></svg>',
  soleil:
    '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/></svg>',
  lune:
    '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" aria-hidden="true"><path d="M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5Z"/></svg>',
  retour:
    '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 5l-7 7 7 7"/></svg>',
  fermer:
    '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg>',
  plus:
    '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>',
  clavier:
    '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><rect x="2.5" y="6" width="19" height="12" rx="1.5"/><path d="M6 10h.01M10 10h.01M14 10h.01M18 10h.01M7 14h10"/></svg>',
  eclair:
    '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" aria-hidden="true"><path d="M13 2 4 14h7l-1 8 9-12h-7l1-8Z"/></svg>',
  tri:
    '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><path d="M7 4v16M3 16l4 4 4-4M17 20V4M13 8l4-4 4 4"/></svg>',
};

const euros = new Intl.NumberFormat('fr-FR', { style: 'currency', currency: 'EUR' });
window.formatEuros = (n) => euros.format(n);

window.niveauRarete = (rarete) => NIVEAU_RARETE[rarete] ?? 'commune';
window.estRare = (carte) => ['ultra', 'secrete'].includes(niveauRarete(carte.rarete));
window.nomSerie = (id) => SERIES.find((s) => s.id === id)?.nom ?? id;

const AUJOURDHUI = new Date('2026-12-17');
window.depuis = (date) => {
  const jours = Math.round((AUJOURDHUI - new Date(date)) / 86400000);
  if (jours === 0) return "aujourd'hui";
  if (jours === 1) return 'hier';
  if (jours < 7) return `il y a ${jours} jours`;
  if (jours < 14) return 'la semaine dernière';
  if (jours < 31) return `il y a ${Math.round(jours / 7)} semaines`;
  return `il y a ${Math.round(jours / 30)} mois`;
};

const LIBELLE_VARIANTE = { reverse: 'Reverse', holo: null, normal: null, firstEdition: '1re éd.' };

window.vignette = (c, { prix = true } = {}) => `
  <a class="carte rarete-${niveauRarete(c.rarete)}" href="carte.html" title="${c.nom} — ${c.rarete}">
    <div class="carte__visuel">
      <img src="${c.image}" alt="${c.nom}" loading="lazy">
      ${c.quantite > 1 ? `<span class="carte__qte">×${c.quantite}</span>` : ''}
      ${LIBELLE_VARIANTE[c.variante] ? `<span class="carte__variante">${LIBELLE_VARIANTE[c.variante]}</span>` : ''}
    </div>
    <div class="carte__liseré"></div>
    <div class="carte__nom">${c.nom}</div>
    <div class="carte__pied">
      <span class="discret">${c.numero}/${SERIES.find((s) => s.id === c.serie).officielles}</span>
      ${prix ? `<span class="chiffre euros">${formatEuros(c.prix)}</span>` : ''}
    </div>
  </a>`;

// Coquille : navigation, bandeau parent, bouton de thème.
document.addEventListener('DOMContentLoaded', () => {
  const ecran = document.body.dataset.ecran;
  const nav = document.querySelector('.nav');
  if (nav) {
    const lien = (id, libelle, href, classe = '') =>
      `<a href="${href}" class="${classe}" ${ecran === id ? 'aria-current="page"' : ''}>${ICONES[id]}<span>${libelle}</span></a>`;
    nav.innerHTML =
      lien('collection', 'Collection', 'accueil.html') +
      lien('scanner', 'Scanner', 'scan.html', 'nav__scanner') +
      lien('series', 'Séries', 'series.html');
  }

  const bandeau = document.querySelector('.bandeau-parent');
  if (bandeau) bandeau.hidden = params.get('parent') !== '1';

  const bouton = document.querySelector('[data-bouton-theme]');
  if (bouton) {
    const themeActuel = () =>
      document.documentElement.dataset.theme ||
      (matchMedia('(prefers-color-scheme: light)').matches ? 'clair' : 'sombre');
    const majBouton = () => {
      const clair = themeActuel() === 'clair';
      bouton.innerHTML = clair ? ICONES.lune : ICONES.soleil;
      bouton.setAttribute('aria-label', clair ? 'Passer en sombre' : 'Passer en clair');
    };
    bouton.addEventListener('click', () => {
      const suivant = themeActuel() === 'clair' ? 'sombre' : 'clair';
      document.documentElement.dataset.theme = suivant;
      localStorage.setItem('mathidex-theme', suivant);
      majBouton();
    });
    majBouton();
  }
});
