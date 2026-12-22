let D = null;                       // toutes les données du manga
const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const uid = () => crypto.randomUUID().slice(0, 8);
const page = $('#page');

// Nom de la rubrique, dessin de l'icône
const RUBRIQUES = {
  accueil: ['Accueil', 'M4 11l8-7 8 7v9h-5v-6H9v6H4z'],
  monde: ['Monde', 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM3 12h18M12 3c5 5 5 13 0 18M12 3c-5 5-5 13 0 18'],
  cartes: ['Cartes', 'M3 6l6-2 6 2 6-2v14l-6 2-6-2-6 2zM9 4v14M15 6v14'],
  races: ['Races', 'M9 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7zM2.5 20c0-4 3-6 6.500-6s6.500 2 6.500 6M16 4.500a3.500 3.500 0 0 1 0 6M18 14.500c2.300.8 3.500 2.800 3.500 5.500'],
  creatures: ['Créatures', 'M2 12c3-5 6-7 10-7s7 2 10 7c-3 5-6 7-10 7s-7-2-10-7zM12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6z'],
  personnages: ['Personnages', 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4.500 21c0-4.500 3.300-7 7.500-7s7.500 2.500 7.500 7'],
  pouvoirs: ['Pouvoirs', 'M13 2L5 14h6l-1 8 9-13h-6z'],
  histoire: ['Histoire', 'M12 6c-2-1.500-5-2-9-2v14c4 0 7 .5 9 2 2-1.500 5-2 9-2V4c-4 0-7 .5-9 2zM12 6v14'],
  carnet: ['Carnet', 'M6 3h12v18H6zM9.500 8h5M9.500 12h5M9.500 16h3']
};
const ico = d => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${d}"/></svg>`;
const SILHOUETTE = '<svg viewBox="0 0 100 110" aria-hidden="true"><path d="M50 52a24 24 0 1 0 0-48 24 24 0 0 0 0 48zM6 110c0-30 19-48 44-48s44 18 44 48z"/></svg>';
const OEIL = '<svg viewBox="0 0 100 70" aria-hidden="true"><path fill-rule="evenodd" d="M2 35C16 12 32 2 50 2s34 10 48 33C84 58 68 68 50 68S16 58 2 35zm48-19a19 19 0 1 0 0 38 19 19 0 0 0 0-38z"/></svg>';

const neuf = () => ({
  v: 2, titre: '',
  carnet: [{ id: uid(), titre: 'Idées en vrac', texte: '' }],
  monde: ['Vue d’ensemble', 'Géographie et climats', 'Histoire du monde', 'Pays et peuples', 'Croyances et légendes'].map(t => ({ id: uid(), titre: t, texte: '' })),
  cartes: [{ id: uid(), nom: 'Carte du monde', parent: null, texte: '', objets: [] }],
  races: [], creatures: [], personnages: [],
  pouvoirs: { texte: '', echelles: [{ id: uid(), nom: 'Échelle de puissance', paliers: [] }] },
  histoire: [{ id: uid(), titre: 'Trame principale', texte: '' }]
});
// Version 1 -> 2 : « espèces » devient races + créatures, et plus aucune image n'est validée d'office.
function convertir(d) {
  if (d.v >= 2) return false;
  d.races = d.especes.filter(e => e.forme !== 'bete'); d.creatures = d.especes.filter(e => e.forme === 'bete');
  delete d.especes;
  for (const x of [...d.races, ...d.creatures, ...d.personnages]) { x.essai = x.image || ''; x.image = ''; x.retouches = []; }
  d.v = 2; return true;
}

/* ---------- Enregistrement ---------- */
let sale = false, minuteur, enCours = false, verrou = false;
function etat(t, err) { const e = $('#etat'); if (e) { e.textContent = t; e.className = err ? 'erreur' : ''; } }
function sauver() {
  if (verrou) return;
  sale = true; etat('Enregistrement…');
  Stock.brouillon.garder(D); // en ligne : copie sur l'appareil tant que ce n'est pas parti
  clearTimeout(minuteur); minuteur = setTimeout(envoyer, Stock.local ? 500 : 4000);
}
const ecritEnCours = () => document.activeElement?.matches('main input, main textarea');
async function envoyer() {
  clearTimeout(minuteur);
  if (enCours) { minuteur = setTimeout(envoyer, 300); return; }
  enCours = true; sale = false;
  try {
    const change = await Stock.ecrire(D);
    if (!sale) etat('Tout est enregistré');
    panne(false);
    if (change && !ecritEnCours()) route();
  } catch (e) {
    sale = true;
    if (e.code === 401) return Stock.connexion(demarrer, e.message);
    etat('Pas encore enregistré', true); panne(true);
    clearTimeout(minuteur); minuteur = setTimeout(envoyer, Stock.local ? 3000 : 15000);
  } finally { enCours = false; }
}
addEventListener('beforeunload', e => { if (sale || enCours) e.preventDefault(); });

// Prévient quand le programme local est arrêté, et recharge les images quand il revient.
function panne(oui) {
  const p = $('#panne'); if (!p || p.hidden === !oui) return;
  p.hidden = !oui;
  if (!Stock.local) p.textContent = 'Pas de connexion : tes changements sont gardés sur cet appareil et partiront tout seuls.';
  if (!oui && Stock.local) $$('img').forEach(i => { if (!i.naturalWidth) i.src = i.getAttribute('src'); });
}
async function battement() {
  if (verrou) return;
  if (!Stock.local) {
    if (document.hidden) { if (sale) envoyer(); return; } // on quitte l'appli : tout part tout de suite
    if (!D || sale || enCours) return;
    enCours = true;
    try { if (await Stock.rafraichir(D) && !ecritEnCours()) route(); panne(false); } catch { panne(true); }
    finally { enCours = false; }
    return;
  }
  if (document.hidden) return;
  try { const r = await fetch('api/ping', { signal: AbortSignal.timeout(6000) }); panne(!r.ok); } catch { panne(true); }
}
setInterval(battement, Stock.local ? 8000 : 45000);
addEventListener('visibilitychange', battement);
document.addEventListener('error', e => { if (e.target.tagName === 'IMG') battement(); }, true);

// Deux onglets s'écraseraient l'un l'autre : le dernier ouvert prend la main.
const canal = new BroadcastChannel('atelier');
canal.onmessage = () => {
  verrou = true; sale = false; clearTimeout(minuteur); Voix.arreter();
  document.body.innerHTML = '<main><div class="case"><h1>Ouvert ailleurs</h1><p style="margin:10px 0 18px">L’atelier est ouvert dans un autre onglet. Continue là-bas, ou reviens ici.</p><button class="btn fort" onclick="location.reload()">Travailler ici</button></div></main>';
};

/* ---------- Petits outils d'interface ---------- */
let tToast;
function toast(msg, annuler) {
  const t = $('#toast'); t.textContent = msg; t.hidden = false;
  if (annuler) { const b = document.createElement('button'); b.textContent = 'Annuler'; b.onclick = () => { t.hidden = true; annuler(); }; t.append(b); }
  clearTimeout(tToast); tToast = setTimeout(() => t.hidden = true, annuler ? 9000 : 4000);
}
function supprimer(liste, x, nom, apres) {
  const i = liste.indexOf(x); liste.splice(i, 1); sauver(); apres();
  toast(`« ${nom || 'Sans nom'} » supprimé.`, () => { liste.splice(i, 0, x); sauver(); route(); });
}
// Relie chaque champ data-k="clé" à l'objet donné.
function lier(racine, o, quand) {
  $$('[data-k]', racine).forEach(el => {
    if (el._lie) return; el._lie = true;
    el.value = o[el.dataset.k] ?? '';
    el.addEventListener('input', () => { o[el.dataset.k] = el.value; sauver(); quand?.(el.dataset.k, el.value); });
  });
}
const champ = (k, lab, ph = '') => `<div><label for="f-${k}">${lab}</label><input class="ch" id="f-${k}" data-k="${k}" placeholder="${esc(ph)}" autocomplete="off"></div>`;
const zone = (k, lab, ph = '') => `<div><label for="f-${k}">${lab}</label><textarea class="ch" id="f-${k}" data-k="${k}" placeholder="${esc(ph)}"></textarea></div>`;
const choix = (k, lab, options) => `<div><label for="f-${k}">${lab}</label><select class="ch" id="f-${k}" data-k="${k}"><option value="">À définir</option>${options}</select></div>`;
const aller = (...p) => { const h = '#/' + p.join('/'); if (location.hash === h) route(); else location.hash = h; };

/* ---------- Navigation et ajout rapide ---------- */
function nav(r) {
  const lien = (k, c = '') => `<a class="${c}" href="#/${k}" ${k === r ? 'aria-current="page"' : ''}>${ico(RUBRIQUES[k][1])}${RUBRIQUES[k][0]}</a>`;
  $('#nav').innerHTML = `<div class="titre large-seul">${esc(D.titre) || 'Mon manga'}</div>` +
    lien('accueil') + lien('monde') +
    `<button class="plus" id="b-plus">${ico('M12 5v14M5 12h14')}Ajouter</button>` +
    lien('cartes', 'large-seul') + lien('races', 'large-seul') + lien('creatures', 'large-seul') + lien('personnages') +
    lien('pouvoirs', 'large-seul') + lien('histoire', 'large-seul') + lien('carnet', 'large-seul') +
    `<button class="petit-seul" id="b-menu" ${['accueil', 'monde', 'personnages'].includes(r) ? '' : 'aria-current="page"'}>${ico('M4 7h16M4 12h16M4 17h16')}Menu</button>
    <div class="bas large-seul"><button id="b-reg">${ico('M4 7h10M18 7h2M4 17h2M10 17h10M16 9.500a2.500 2.500 0 1 0 0-5 2.500 2.500 0 0 0 0 5zM8 19.500a2.500 2.500 0 1 0 0-5 2.500 2.500 0 0 0 0 5z')}Réglages</button><p id="etat">${sale || enCours ? 'Enregistrement…' : 'Tout est enregistré'}</p></div>`;
  $('#b-plus').onclick = ajout; $('#b-menu').onclick = menu; $('#b-reg').onclick = Images.reglages;
}
const feuille = $('#feuille');
feuille.addEventListener('click', e => { if (e.target === feuille || e.target.closest('a')) feuille.close(); });
function menu() {
  feuille.innerHTML = `<h2 style="margin-bottom:14px">Toutes les rubriques</h2><div class="menu">${Object.entries(RUBRIQUES).map(([k, [t, d]]) => `<a href="#/${k}">${ico(d)}${t}</a>`).join('')}</div>
    <button class="lien" id="m-reg">Réglages</button>`;
  $('#m-reg').onclick = () => { feuille.close(); Images.reglages(); };
  feuille.showModal();
}
const AJOUTS = { personnages: 'Un personnage', races: 'Une race', creatures: 'Une créature', carnet: 'Une idée en vrac', monde: 'Un thème du monde', histoire: 'Un chapitre' };
function ajout() {
  feuille.innerHTML = `<h2 style="margin-bottom:14px">Ajouter</h2><div class="menu">${Object.entries(AJOUTS).map(([k, t]) => `<button data-aj="${k}">${ico(RUBRIQUES[k][1])}${t}</button>`).join('')}</div>`;
  $$('[data-aj]', feuille).forEach(b => b.onclick = () => { feuille.close(); creer(b.dataset.aj); });
  feuille.showModal();
}
function creer(r) {
  const fiche = r in FICHES;
  const n = fiche ? { id: uid(), nom: '', apparence: '', texte: '', images: [], image: '', retouches: [] }
    : { id: uid(), titre: r === 'histoire' ? `Chapitre ${D.histoire.length}` : '', texte: '' };
  D[r].push(n); sauver(); aller(r, n.id);
  setTimeout(() => { const t = $(r === 'carnet' ? '.feuille textarea' : '.gros'); t?.focus(); if (r !== 'carnet') t?.select(); }, 80);
}
function route() {
  if (!D || verrou) return;
  let [r, id] = location.hash.slice(2).split('/');
  if (!RUBRIQUES[r]) r = 'accueil';
  document.body.dataset.r = r;
  nav(r); page.scrollTop = 0; page.innerHTML = '';
  $('#dicto').hidden = r === 'accueil' || (r in FICHES && !D[r].some(x => x.id === id));
  if (r === 'accueil') accueil(); else if (r === 'cartes') Cartes.ouvrir(id); else if (r === 'pouvoirs') pouvoirs();
  else if (r in FICHES) fiches(r, id); else livre(r, id);
}
addEventListener('hashchange', () => { Voix.arreter(); route(); });

/* ---------- Accueil ---------- */
const compte = (n, un, plusieurs) => `${n} ${n > 1 ? plusieurs : un}`;
function accueil() {
  const bande = (r, vide) => `<section class="bande"><header><h2>${RUBRIQUES[r][0]}</h2><a href="#/${r}">Tout voir</a></header>${D[r].length ? `<div class="file">${D[r].slice(-12).reverse().map(x => vignette(r, x)).join('')}</div>` : `<div class="case rang" style="justify-content:space-between"><p class="doux">${vide}</p><button class="btn" data-cr="${r}">${AJOUTS[r]}</button></div>`}</section>`;
  const textes = r => `<section class="bande"><header><h2>${RUBRIQUES[r][0]}</h2><a href="#/${r}">Tout voir</a></header><div class="liens">${D[r].map(x => `<a href="#/${r}/${x.id}"><h3>${esc(x.titre) || 'Sans titre'}</h3><p>${esc(x.texte.slice(0, 160)) || 'À écrire'}</p></a>`).join('')}</div></section>`;
  page.innerHTML = `<a class="couverture" href="#/cartes">${Cartes.apercu(D.cartes[0])}<div><h1>${esc(D.titre) || 'Mon manga'}</h1><p>${compte(D.races.length, 'race', 'races')}, ${compte(D.creatures.length, 'créature', 'créatures')}, ${compte(D.personnages.length, 'personnage', 'personnages')}</p></div></a>
    ${bande('personnages', 'Ton premier personnage t’attend.')}${bande('races', 'Aucun peuple pour l’instant.')}${bande('creatures', 'Aucune créature pour l’instant.')}${textes('monde')}${textes('histoire')}
    <section class="bande" style="max-width:420px"><label for="titre">Titre du manga</label><input class="ch" id="titre" autocomplete="off"></section>`;
  $('#titre').value = D.titre;
  $('#titre').oninput = e => { D.titre = e.target.value; sauver(); $('.couverture h1').textContent = $('nav .titre').textContent = D.titre || 'Mon manga'; };
  $$('[data-cr]').forEach(b => b.onclick = () => creer(b.dataset.cr));
}

/* ---------- Carnet, Monde, Histoire ---------- */
const LIVRES = {
  carnet: ['Parle ou écris sans te soucier de l’ordre, puis range chaque idée au bon endroit.', 'Nouvelle note', 'Tout ce qui te passe par la tête…'],
  monde: ['Le lore : ce qui existe avant que l’histoire commence.', 'Nouveau thème', 'Décris cette partie de ton monde…'],
  histoire: ['La trame, puis les arcs et les chapitres dans l’ordre.', 'Nouveau chapitre', 'Que se passe-t-il ?']
};
function livre(r, id) {
  const L = D[r], [intro, plus, ph] = LIVRES[r], x = L.find(a => a.id === id) || L[0];
  page.innerHTML = `<div class="tete"><div><h1>${RUBRIQUES[r][0]}</h1><p>${intro}</p></div><button class="btn fort" id="plus">${plus}</button></div>
  <div class="livre"><ol>${L.map(a => `<li><button data-id="${a.id}" ${a === x ? 'aria-current="true"' : ''}>${esc(a.titre) || 'Sans titre'}</button></li>`).join('')}</ol>
  ${x ? `<section class="case feuille"><input class="gros" data-k="titre" aria-label="Titre" placeholder="Sans titre" autocomplete="off">
  <textarea class="ch" data-k="texte" aria-label="Texte" placeholder="${ph}"></textarea>
  <div class="pied"><span class="doux" id="mots"></span><div class="rang">
  ${r === 'carnet' ? '<button class="btn mini" data-vers="monde">Vers Monde</button><button class="btn mini" data-vers="histoire">Vers Histoire</button>' : ''}
  <button class="btn mini" id="haut">Avancer</button><button class="btn mini" id="bas">Reculer</button><button class="btn mini" id="sup">Supprimer</button></div></div></section>`
    : `<section class="case"><h2>Rien ici pour l’instant</h2><p class="doux">Crée une première page, puis touche Dicter pour parler au lieu d’écrire.</p></section>`}</div>`;
  $$('.livre li button').forEach(b => b.onclick = () => aller(r, b.dataset.id));
  $('.livre [aria-current]')?.scrollIntoView({ block: 'nearest', inline: 'center' });
  $('#plus').onclick = () => creer(r);
  if (!x) return;
  const mots = () => { const n = x.texte.trim().split(/\s+/).filter(Boolean).length; $('#mots').textContent = compte(n, 'mot', 'mots'); };
  lier(page, x, (k, v) => { mots(); if (k === 'titre') $('.livre [aria-current]').textContent = v || 'Sans titre'; });
  mots();
  const i = L.indexOf(x), bouger = d => () => { L.splice(i, 1); L.splice(i + d, 0, x); sauver(); aller(r, x.id); };
  $('#haut').disabled = i === 0; $('#bas').disabled = i === L.length - 1;
  $('#haut').onclick = bouger(-1); $('#bas').onclick = bouger(1);
  $('#sup').onclick = () => supprimer(L, x, x.titre, () => aller(r));
  $$('[data-vers]').forEach(b => b.onclick = () => { L.splice(i, 1); D[b.dataset.vers].push(x); sauver(); aller(b.dataset.vers, x.id); });
}

/* ---------- Races, créatures, personnages ---------- */
const DANGERS = ['Inoffensive', 'Gênante', 'Dangereuse', 'Mortelle', 'Catastrophe'];
const FICHES = {
  races: {
    intro: 'Les peuples de ton monde. Chaque personnage choisit la sienne et hérite de son apparence.', un: 'Nouvelle race', retour: 'Toutes les races', nom: 'Nom de la race',
    stats: () => champ('taille', 'Taille moyenne', '2,10 m') + champ('poids', 'Poids moyen', '90 kg') + champ('vie', 'Espérance de vie', '300 ans') + champ('habitat', 'Où vivent-ils ?', 'Plaines du nord'),
    zones: [['particularites', 'Particularités', 'Ce qui les distingue des autres : corps, sens, dons, faiblesses…'], ['culture', 'Culture et mode de vie', 'Société, vêtements, croyances, rapport aux autres races…']]
  },
  creatures: {
    intro: 'Les bêtes et monstres, à part des peuples.', un: 'Nouvelle créature', retour: 'Toutes les créatures', nom: 'Nom de la créature',
    stats: () => champ('taille', 'Taille', 'Gigantesque') + champ('habitat', 'Où la trouve-t-on ?', 'Grottes humides') + choix('danger', 'Danger', DANGERS.map(d => `<option>${d}</option>`).join('')) + champ('nombre', 'Combien y en a-t-il ?', 'Une centaine'),
    zones: [['pouvoirs', 'Pouvoirs', 'Ce qu’elle peut faire…'], ['comportement', 'Comportement et faiblesses', 'Comment elle réagit, ce qui l’attire, ce qui la blesse…']]
  },
  personnages: {
    intro: 'Une fiche par personnage, avec l’image que tu auras validée.', un: 'Nouveau personnage', retour: 'Tous les personnages', nom: 'Nom du personnage',
    stats: () => champ('age', 'Âge', '17 ans') + champ('taille', 'Taille', '1,72 m') + champ('poids', 'Poids', '64 kg') + choix('race', 'Race', D.races.map(e => `<option value="${e.id}">${esc(e.nom) || 'Race sans nom'}</option>`).join(''))
      + champ('role', 'Rôle', 'Héros, rival, mentor…') + choix('niveau', 'Niveau de puissance', D.pouvoirs.echelles.map(e => `<optgroup label="${esc(e.nom)}">${e.paliers.map(p => `<option value="${p.id}">${esc(p.nom) || 'Palier sans nom'}</option>`).join('')}</optgroup>`).join('')),
    zones: [['caractere', 'Caractère', 'Qualités, défauts, manies, façon de parler…'], ['passe', 'Passé et objectif', 'D’où vient ce personnage, et que veut-il ?'], ['pouvoirs', 'Pouvoirs et techniques', 'Ce que ce personnage sait faire, et ses limites…']]
  }
};
function vignette(r, a) {
  const race = r === 'personnages' && D.races.find(e => e.id === a.race);
  const sous = r === 'personnages' ? [race?.nom, a.role].filter(Boolean).join(', ') : r === 'creatures' ? (a.danger || a.habitat) : a.habitat;
  const n = a.images?.length || 0;
  return `<a class="vignette" href="#/${r}/${a.id}"><div class="ima">${a.image ? `<img data-img="${esc(a.image)}" alt="" loading="lazy">` : (r === 'creatures' ? OEIL : SILHOUETTE) + (n ? `<p>${compte(n, 'essai', 'essais')} à valider</p>` : '')}</div><h3>${esc(a.nom) || 'Sans nom'}</h3><p>${esc(sous) || '&nbsp;'}</p></a>`;
}
function fiches(r, id) {
  const L = D[r], F = FICHES[r], x = L.find(a => a.id === id);
  if (x) return fiche(r, x);
  page.innerHTML = `<div class="tete"><div><h1>${RUBRIQUES[r][0]}</h1><p>${F.intro}</p></div><button class="btn fort" id="plus">${F.un}</button></div>` +
    (L.length ? `<div class="galerie">${L.map(a => vignette(r, a)).join('')}</div>`
      : `<div class="case"><h2>Rien ici pour l’instant</h2><p class="doux" style="margin-top:4px">Décris ce que tu as en tête, à la voix ou au clavier, et l’appli en tirera des images.</p></div>`);
  $('#plus').onclick = () => creer(r);
}
function fiche(r, x) {
  const F = FICHES[r];
  page.innerHTML = `<div class="tete"><a class="btn" href="#/${r}">${F.retour}</a><button class="btn" id="sup">Supprimer</button></div>
  <article class="fiche">
    <div class="portrait"><div class="ima" id="portrait"></div></div>
    <div class="case infos"><input class="gros" data-k="nom" aria-label="Nom" placeholder="${F.nom}" autocomplete="off">
      <div class="stats">${F.stats()}</div><div id="heritage"></div>${zone('texte', 'Description', 'En quelques phrases…')}</div>
    <div class="case duo tout">${F.zones.map(z => zone(...z)).join('')}</div>
    <section class="case tout" id="atelier-image"></section>
  </article>`;
  const heritage = () => {
    const e = r === 'personnages' && D.races.find(a => a.id === x.race), z = $('#heritage');
    z.hidden = !e;
    if (e) z.innerHTML = `<div class="heritage"><h3>${esc(e.nom)}</h3><p>${esc(e.particularites || 'Les particularités de cette race ne sont pas encore écrites.')}</p><a href="#/races/${e.id}">Ouvrir la race</a></div>`;
  };
  lier(page, x, k => { if (k === 'race') heritage(); });
  heritage();
  // Une race ou un palier supprimé laisse un choix vide.
  $$('select[data-k]').forEach(s => { if (s.selectedIndex < 0) s.selectedIndex = 0; });
  $('#sup').onclick = () => supprimer(D[r], x, x.nom, () => aller(r));
  Images.panneau($('#atelier-image'), $('#portrait'), x, r);
}

/* ---------- Pouvoirs ---------- */
function pouvoirs() {
  const P = D.pouvoirs;
  page.innerHTML = `<div class="tete"><div><h1>Pouvoirs</h1><p>Les règles du pouvoir dans ton monde, puis les échelles de puissance, du plus faible au plus fort.</p></div></div>
  <section class="case">${zone('texte', 'Comment marchent les pouvoirs', 'D’où viennent-ils ? Qui peut en avoir ? Quel est leur prix, leur limite ?')}</section>
  ${P.echelles.map(e => `<section class="case" data-e="${e.id}">
    <input class="gros" data-k="nom" aria-label="Nom de l’échelle" placeholder="Nom de l’échelle" autocomplete="off">
    ${e.paliers.length ? `<ol class="echelle">${e.paliers.map((p, i) => `<li class="palier" data-p="${p.id}" style="--f:${(i + 1) / e.paliers.length}">
      <input data-k="nom" aria-label="Nom du palier" placeholder="Palier ${i + 1}" autocomplete="off"><textarea data-k="texte" aria-label="Description du palier" rows="1" placeholder="De quoi est-on capable à ce niveau ?"></textarea>
      <div class="jetons">${D.personnages.filter(c => c.niveau === p.id).map(c => `<a href="#/personnages/${c.id}">${esc(c.nom) || 'Sans nom'}</a>`).join('')}</div>
      <div class="rang"><button class="btn mini" data-a="haut" ${i ? '' : 'disabled'}>Monter</button><button class="btn mini" data-a="bas" ${i < e.paliers.length - 1 ? '' : 'disabled'}>Descendre</button><button class="btn mini" data-a="sup">Supprimer</button></div></li>`).join('')}</ol>`
    : '<p class="doux" style="margin:10px 0 16px">Aucun palier. Commence par le niveau le plus faible.</p>'}
    <div class="rang"><button class="btn fort" data-a="palier">Ajouter un palier</button><button class="lien" data-a="supe">Supprimer l’échelle</button></div></section>`).join('')}
  <button class="btn" id="plus" style="margin-top:16px">Ajouter une autre échelle</button>`;
  const garder = () => { const s = page.scrollTop; pouvoirs(); page.scrollTop = s; };
  lier($('section', page), P);
  $$('[data-e]').forEach(s => {
    const e = P.echelles.find(a => a.id === s.dataset.e);
    $$('[data-p]', s).forEach(li => {
      const p = e.paliers.find(a => a.id === li.dataset.p), i = e.paliers.indexOf(p);
      lier(li, p);
      const b = d => () => { e.paliers.splice(i, 1); e.paliers.splice(i + d, 0, p); sauver(); garder(); };
      $('[data-a=haut]', li).onclick = b(-1); $('[data-a=bas]', li).onclick = b(1);
      $('[data-a=sup]', li).onclick = () => supprimer(e.paliers, p, p.nom, garder);
    });
    lier(s, e);
    $('[data-a=palier]', s).onclick = () => { const p = { id: uid(), nom: '', texte: '' }; e.paliers.push(p); sauver(); garder(); $(`[data-p="${p.id}"] input`).focus(); };
    $('[data-a=supe]', s).onclick = () => supprimer(P.echelles, e, e.nom, garder);
  });
  $('#plus').onclick = () => { P.echelles.push({ id: uid(), nom: '', paliers: [] }); sauver(); garder(); $$('[data-e]').at(-1).querySelector('input').focus(); };
}

/* ---------- Démarrage ---------- */
async function demarrer() {
  if (!Stock.pret()) return Stock.connexion(demarrer);
  try {
    const d = await Stock.lire();
    canal.postMessage('pris');
    const reprise = d?._reprise; if (d) delete d._reprise;
    const change = d ? convertir(d) : true;
    D = d || neuf();
    if (change || reprise) sauver();
  } catch (e) {
    // Surtout ne rien enregistrer ici : on écraserait les vraies données.
    D = null;
    if (e.code === 401) return Stock.connexion(demarrer, e.message);
    page.innerHTML = `<div class="case"><h1>Données inaccessibles</h1><p style="margin:10px 0 16px">Rien n’a été effacé. ${Stock.local ? 'Relance « Lancer Atelier Manga », puis recharge cette page. Si ça recommence, des copies se trouvent dans donnees\\sauvegardes.' : esc(e.message)}</p><button class="btn fort" id="re">Réessayer</button></div>`;
    $('#re').onclick = () => location.reload();
    return;
  }
  route();
}
demarrer();
