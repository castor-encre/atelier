// Éditeur de cartes : terres dessinées à main levée, climats, fleuves, symboles, noms,
// et une carte annexe par continent.
const Cartes = (() => {
  const W = 1600, H = 1000;
  const CLIMATS = { plaine: ['Plaine', '#cfe0a0'], foret: ['Forêt', '#7fae72'], desert: ['Désert', '#f0d48c'], neige: ['Neige', '#f4f7fa'], montagne: ['Roche', '#c3b5a5'], marais: ['Marais', '#8fa58a'], volcan: ['Terre brûlée', '#a8655a'], maudit: ['Terre maudite', '#a08bb8'], eau: ['Lac', '#8fc4de'], gouffre: ['Gouffre', '#2a2138'] };
  const F = 'fill="#fff"', N = 'fill="#16141b" stroke="none"';
  const SYMB = {
    montagne: ['Montagne', `<path ${F} d="M-24 14L-7-20 3-3 9-12 25 14Z"/><path ${N} opacity=".8" d="M-7-20L3-3 9-12 25 14H10L5 3-1 12Z"/>`],
    volcan: ['Volcan', `<path ${F} d="M-23 14L-8-12H8L23 14Z"/><path ${N} d="M8-12L23 14H8L2-2Z"/><path fill="#e0263c" d="M-8-12L-5-1-1-7 2-1 8-12Z"/><path fill="none" d="M-2-17c-6-5 5-8 0-14M5-18c-3-3 3-5 1-8"/>`],
    foret: ['Bois', `<path ${N} d="M-11 6h3v9h-3zM9 6h3v9H9zM-1 10h3v9h-3z"/><path ${F} d="M-10-15l9 23h-18zM10-15l9 23H1zM0-10l10 24h-20z"/>`],
    capitale: ['Capitale', `<circle ${F} r="15"/><path ${N} d="M0-11l3 7h8l-6 5 2 8-7-5-7 5 2-8-6-5h8z"/>`],
    ville: ['Ville', `<path ${F} d="M-18 12V-2l7-7 7 7v14zM-4 12V-9l8-9 8 9v21zM12 12V1l5-5 5 5v11z"/><path ${N} d="M1 12V4h6v8zM-13 12V5h4v7z"/>`],
    village: ['Village', `<path ${F} d="M-10 9V-2L0-12 10-2V9z"/><path ${N} d="M-3 9V1h6v8z"/>`],
    chateau: ['Château', `<path ${F} d="M-19 14v-26h5v5h4v-5h5v11H5v-11h5v5h4v-5h5v26z"/><path ${N} d="M-5 14V7a5 5 0 0 1 10 0v7z"/>`],
    port: ['Port', `<circle ${F} r="16"/><path fill="none" stroke-width="3" d="M0-7V11M-5-2H5M-9 3c1 6 5 8 9 8s8-2 9-8"/><circle fill="none" cy="-9" r="2.5"/>`],
    temple: ['Temple', `<path ${F} d="M-19-5L0-17 19-5zM-16 14V-5h6v19zM-3 14V-5h6v19zM10 14V-5h6v19zM-20 14h40v4h-40z"/>`],
    ruines: ['Ruines', `<path ${F} d="M-17 14V-12l4 3 3-4v27zM-4 14V-2l3-3 4 4v15zM9 14v-20l5 4 4-4v20z"/><path fill="none" d="M-22 15h45"/>`],
    grotte: ['Grotte', `<path ${F} d="M-20 14C-20-8-9-16 1-14S20 0 20 14z"/><path ${N} d="M-9 14C-9 2-4-3 1-3s9 6 9 17z"/>`],
    danger: ['Danger', `<path ${F} d="M-13-4a13 13 0 1 1 26 0c0 5-2 7-5 9v7H-8V5c-3-2-5-4-5-9z"/><circle ${N} cx="-5" cy="-3" r="3.6"/><circle ${N} cx="5" cy="-3" r="3.6"/><path fill="none" d="M-3 12V7M3 12V7"/>`]
  };
  const OUTILS = { main: 'Sélection', terre: 'Terre', volante: 'Île flottante', climat: 'Climat', fleuve: 'Fleuve', frontiere: 'Frontière', symbole: 'Symbole', nom: 'Nom' };
  const AIDE = {
    main: 'Clique sur un élément pour le nommer, le déplacer ou le supprimer. Glisse dans la mer pour bouger la vue, molette pour zoomer.',
    volante: 'Trace le contour d’une île suspendue dans le ciel, puis relâche. Elle passe au-dessus du reste.',
    terre: 'Trace le contour d’un continent ou d’une île, puis relâche.',
    fleuve: 'Trace le cours du fleuve, puis relâche.', frontiere: 'Trace la limite entre deux pays, puis relâche.',
    nom: 'Clique à l’endroit où écrire un nom.'
  };
  let c, outil = 'main', climat = 'foret', symb = 'montagne', sel = null, vue, svg, trace = null, geste = null;
  const histo = {}; // annulations par carte
  const h = () => histo[c.id] ??= { a: [], r: [] };

  /* --- Géométrie --- */
  const rnd = v => Math.round(v * 10) / 10;
  const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
  const boite = P => { let a = 1e9, b = 1e9, d = -1e9, e = -1e9; for (const [x, y] of P) { a = Math.min(a, x); b = Math.min(b, y); d = Math.max(d, x); e = Math.max(e, y); } return { x: a, y: b, w: d - a, h: e - b }; };
  function dans([x, y], P) { let r = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) { const [a, b] = P[i], [d, e] = P[j]; if ((b > y) !== (e > y) && x < (d - a) * (y - b) / (e - b) + a) r = !r; } return r; }
  function espacer(P, pas) { const r = [P[0]]; for (const p of P) if (dist(p, r.at(-1)) >= pas) r.push(p); return r; }
  // Casse chaque segment pour donner un littoral irrégulier.
  function decouper(P, tours, force = .2) {
    for (let t = 0; t < tours; t++) {
      const r = [];
      P.forEach((a, i) => {
        const b = P[(i + 1) % P.length], d = dist(a, b); r.push(a);
        if (d < 5) return;
        const k = (Math.random() - .5) * 2 * force;
        r.push([rnd((a[0] + b[0]) / 2 - (b[1] - a[1]) * k), rnd((a[1] + b[1]) / 2 + (b[0] - a[0]) * k)]);
      });
      P = r;
    }
    return P.map(p => [rnd(p[0]), rnd(p[1])]);
  }
  function ile(cx, cy, rx, ry) {
    const ph = [2, 3, 5].map(f => [f, Math.random() * 7, (.34 - f * .045) * (.6 + Math.random() * .6)]), P = [];
    for (let i = 0; i < 30; i++) { const a = i / 30 * Math.PI * 2, k = 1 + ph.reduce((s, [f, d, m]) => s + Math.sin(a * f + d) * m, 0); P.push([cx + Math.cos(a) * rx * k * .8, cy + Math.sin(a) * ry * k * .8]); }
    return decouper(P, 3, .24);
  }
  const centre = o => { if (!o.pts) return [o.x, o.y]; const b = boite(o.pts); return [b.x + b.w / 2, b.y + b.h / 2]; };
  const contenu = t => c.objets.filter(o => o !== t && (o.t !== 'terre' || (o.vol && !t.vol)) && (o.pts ? dans(centre(o), t.pts) || o.pts.some(p => dans(p, t.pts)) : dans([o.x, o.y], t.pts)));
  const bouger = (o, dx, dy) => { if (o.pts) o.pts = o.pts.map(p => [rnd(p[0] + dx), rnd(p[1] + dy)]); else { o.x = rnd(o.x + dx); o.y = rnd(o.y + dy); } };

  /* --- Dessin --- */
  const ferme = P => 'M' + P.map(p => p.join(' ')).join('L') + 'Z';
  function doux(P) { if (P.length < 3) return 'M' + P.map(p => p.join(' ')).join('L'); let s = `M${P[0].join(' ')}`; for (let i = 1; i < P.length - 1; i++) s += `Q${P[i].join(' ')} ${(P[i][0] + P[i + 1][0]) / 2} ${(P[i][1] + P[i + 1][1]) / 2}`; return s + `L${P.at(-1).join(' ')}`; }
  function texte(t, x, y, taille, o, n) {
    return `<text x="${x}" y="${y}" font-size="${taille}" text-anchor="middle" dominant-baseline="middle" font-family="Geist,'Segoe UI',sans-serif" font-weight="700" fill="#16141b" stroke="#fff" stroke-width="${taille / 4}" stroke-linejoin="round" paint-order="stroke" ${o ? `data-${n ? "n" : "o"}="${o}"` : 'pointer-events="none"'}>${esc(t)}</text>`;
  }
  function interieur() {
    const T = c.objets.filter(o => o.t === 'terre'), Z = c.objets.filter(o => o.t === 'climat'), V = T.filter(o => o.vol), S = T.filter(o => !o.vol), ch = S.map(o => ferme(o.pts)).join('');
    let s = `<defs><clipPath id="terres"><path d="${ch}"/></clipPath><radialGradient id="gouffre"><stop offset=".35" stop-color="#0b0812"/><stop offset=".8" stop-color="#2a2138"/><stop offset="1" stop-color="#5b4a78"/></radialGradient></defs><rect x="-2000" y="-2000" width="5600" height="5000" fill="${c.ciel ? '#e3f0f7' : '#8fc4de'}"/>`;
    if (!c.ciel) for (const [w, k] of [[64, '#9ccde4'], [40, '#aed8ea'], [18, '#cbe8f2']]) s += `<path d="${ch}" fill="none" stroke="${k}" stroke-width="${w}" stroke-linejoin="round" pointer-events="none"/>`;
    s += S.map(o => `<path data-o="${o.id}" d="${ferme(o.pts)}" fill="${(CLIMATS[o.k] || CLIMATS.plaine)[1]}"/>`).join('');
    s += `<g clip-path="url(#terres)">${Z.map(o => `<path data-o="${o.id}" d="${ferme(o.pts)}" fill="${o.k === 'gouffre' ? 'url(#gouffre)' : CLIMATS[o.k][1]}" ${o.k === 'eau' || o.k === 'gouffre' ? 'stroke="#16141b" stroke-width="2.5"' : ''}/>`).join('')}</g>`;
    s += `<path d="${ch}" fill="none" stroke="#16141b" stroke-width="4" stroke-linejoin="round" pointer-events="none"/>`;
    for (const o of c.objets.filter(o => o.t === 'fleuve')) s += `<path data-o="${o.id}" d="${doux(o.pts)}" fill="none" stroke="#16141b" stroke-width="8" stroke-linecap="round"/><path d="${doux(o.pts)}" fill="none" stroke="#8fc4de" stroke-width="4.5" stroke-linecap="round" pointer-events="none"/>`;
    for (const o of c.objets.filter(o => o.t === 'frontiere')) s += `<path data-o="${o.id}" d="${doux(o.pts)}" fill="none" stroke="#c01931" stroke-width="5" stroke-dasharray="16 11"/>`;
    // Îles flottantes : une ombre au sol, une tranche de roche, puis le dessus.
    for (const o of V) { const d = ferme(o.pts); s += `<path d="${d}" transform="translate(14 30)" fill="#16141b" opacity=".35" pointer-events="none"/><path d="${d}" transform="translate(0 9)" fill="#8d7f73" stroke="#16141b" stroke-width="3" pointer-events="none"/><path data-o="${o.id}" d="${d}" fill="${(CLIMATS[o.k] || CLIMATS.plaine)[1]}" stroke="#16141b" stroke-width="3"/>`; }
    for (const o of c.objets.filter(o => o.t === 'symbole').sort((a, b) => a.y - b.y)) s += `<g data-o="${o.id}" transform="translate(${o.x} ${o.y}) scale(${o.s || 1.3})" stroke="#16141b" stroke-width="2.4" stroke-linejoin="round" stroke-linecap="round">${SYMB[o.k][1]}</g>` + (o.nom ? texte(o.nom, o.x, o.y + 25 * (o.s || 1.3) + 8, 20, o.id) : '');
    for (const o of T) if (o.nom) { const [x, y] = centre(o), b = boite(o.pts); s += texte(o.nom, x + (o.nx || 0), y + (o.ny || 0), Math.max(22, Math.min(58, b.w / Math.max(5, o.nom.length))), o.id, true); }
    for (const o of c.objets.filter(o => o.t === 'nom')) s += texte(o.nom || 'Nom', o.x, o.y, o.s || 30, o.id);
    return s;
  }
  function apercu(k) { const av = c; c = k; const s = `<svg viewBox="0 100 ${W} 800" preserveAspectRatio="xMidYMid slice" aria-hidden="true">${interieur().replaceAll('"terres"', '"ap-terres"').replaceAll('#terres', '#ap-terres').replaceAll('"gouffre"', '"ap-gouffre"').replaceAll('#gouffre', '#ap-gouffre')}</svg>`; c = av; return s; }
  function dessiner() {
    let s = interieur();
    if (sel) { const b = sel.pts ? boite(sel.pts) : { x: sel.x - 40, y: sel.y - 40, w: 80, h: 80 }; s += `<rect x="${b.x - 8}" y="${b.y - 8}" width="${b.w + 16}" height="${b.h + 16}" fill="none" stroke="#e0263c" stroke-width="4" stroke-dasharray="12 8" pointer-events="none"/>`; }
    svg.innerHTML = s + '<path id="trace" fill="none" stroke="#e0263c" stroke-width="4" stroke-linecap="round" stroke-linejoin="round" pointer-events="none"/>';
    cadrer();
    $('.debut').hidden = c.objets.length > 0 || outil !== 'main';
    $('#c-annuler').disabled = !h().a.length; $('#c-refaire').disabled = !h().r.length;
  }
  const cadrer = () => svg.setAttribute('viewBox', `${vue.x} ${vue.y} ${vue.w} ${vue.w * H / W}`);
  function zoomer(k, p = [vue.x + vue.w / 2, vue.y + vue.w * H / W / 2]) {
    const w = Math.max(200, Math.min(2400, vue.w * k)), r = w / vue.w;
    vue = { x: p[0] - (p[0] - vue.x) * r, y: p[1] - (p[1] - vue.y) * r, w }; cadrer();
  }

  /* --- Modifications --- */
  function photo() { h().a.push(JSON.stringify(c.objets)); if (h().a.length > 60) h().a.shift(); h().r = []; }
  function remonter(de, vers) { if (!de.length) return; vers.push(JSON.stringify(c.objets)); c.objets = JSON.parse(de.pop()); choisir(null); sauver(); dessiner(); }
  function ajouter(o) { photo(); o.id = uid(); c.objets.push(o); sauver(); return o; }
  function monde() {
    photo();
    const n = 3 + Math.floor(Math.random() * 3), P = [[380, 300], [1180, 320], [780, 690], [1330, 760], [260, 760]].slice(0, n);
    for (const [x, y] of P) c.objets.push({ id: uid(), t: 'terre', k: 'plaine', nom: '', pts: ile(x + Math.random() * 60 - 30, y + Math.random() * 60 - 30, 175 + Math.random() * 50, 125 + Math.random() * 35) });
    const pris = c.objets.map(o => boite(o.pts));
    for (let i = 0, n = 0; i < 80 && n < 7; i++) {
      const pts = ile(80 + Math.random() * 1440, 60 + Math.random() * 880, 18 + Math.random() * 26, 14 + Math.random() * 20), b = boite(pts);
      if (pris.some(q => b.x < q.x + q.w + 25 && q.x < b.x + b.w + 25 && b.y < q.y + q.h + 25 && q.y < b.y + b.h + 25)) continue;
      pris.push(b); n++; c.objets.push({ id: uid(), t: 'terre', k: 'plaine', nom: '', pts });
    }
    sauver(); dessiner();
  }
  function annexe(t) {
    const deja = D.cartes.find(k => k.id === t.carte);
    if (deja) return aller('cartes', deja.id);
    const b = boite(t.pts), k = Math.min(1380 / b.w, 840 / b.h), f = ([x, y]) => [rnd((x - b.x - b.w / 2) * k + W / 2), rnd((y - b.y - b.h / 2) * k + H / 2)];
    const objets = [t, ...contenu(t)].map(o => {
      const n = { ...o, id: uid() }; delete n.carte; if (o === t) delete n.vol; delete n.nx; delete n.ny;
      if (o.pts) n.pts = o.pts.map(f); else [n.x, n.y] = f([o.x, o.y]);
      return n;
    });
    if (objets[0].pts.length < 900) objets[0].pts = decouper(objets[0].pts, 1, .2);
    const n = { id: uid(), nom: t.nom || 'Continent sans nom', parent: c.id, texte: t.texte || '', objets, ciel: !!t.vol };
    objets[0].nom = ''; t.carte = n.id; D.cartes.push(n); sauver(); aller('cartes', n.id);
  }

  /* --- Souris, doigt, stylet --- */
  const point = e => { const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(svg.getScreenCTM().inverse()); return [rnd(p.x), rnd(p.y)]; };
  const doigts = new Map(); let pince = null;
  function appui(e) {
    doigts.set(e.pointerId, [e.clientX, e.clientY]);
    if (doigts.size === 2) { // deux doigts : on zoome, et le tracé en cours est abandonné
      const [a, b] = [...doigts.values()]; geste = null; trace = null; pince = dist(a, b); return dessiner();
    }
    if (e.button > 1 || geste) return;
    const p = point(e); svg.setPointerCapture(e.pointerId);
    if (outil === 'main' || e.button === 1) {
      const n = e.button !== 1 && c.objets.find(a => a.id === e.target.dataset?.n); // nom d'une terre : se glisse tout seul
      if (n) { choisir(n); geste = { t: 'etiquette', p, o: n, ok: false }; return dessiner(); }
      const o = e.button !== 1 && c.objets.find(a => a.id === e.target.closest?.('[data-o]')?.dataset.o);
      if (o) { choisir(o); geste = { t: 'objet', p, l: o.t === 'terre' ? [o, ...contenu(o)] : [o], ok: false }; dessiner(); }
      else { if (sel) { choisir(null); dessiner(); } geste = { t: 'vue', cx: e.clientX, cy: e.clientY, v: { ...vue } }; }
    } else if (outil === 'symbole') { choisir(ajouter({ t: 'symbole', k: symb, x: p[0], y: p[1], nom: '' }), true); dessiner(); }
    else if (outil === 'nom') { choisir(ajouter({ t: 'nom', x: p[0], y: p[1], nom: '', s: 30 })); dessiner(); setTimeout(() => $('#f-nomobj')?.focus(), 30); }
    else { trace = [p]; geste = { t: 'trace' }; }
  }
  function glisse(e) {
    if (doigts.has(e.pointerId)) doigts.set(e.pointerId, [e.clientX, e.clientY]);
    if (pince && doigts.size === 2) {
      const [a, b] = [...doigts.values()], d = dist(a, b); if (d < 8) return;
      zoomer(pince / d, point({ clientX: (a[0] + b[0]) / 2, clientY: (a[1] + b[1]) / 2 })); pince = d; return;
    }
    if (!geste) return;
    if (geste.t === 'vue') { const k = vue.w / svg.clientWidth; vue.x = geste.v.x - (e.clientX - geste.cx) * k; vue.y = geste.v.y - (e.clientY - geste.cy) * k; return cadrer(); }
    const p = point(e);
    if (geste.t === 'objet' || geste.t === 'etiquette') {
      const d = [p[0] - geste.p[0], p[1] - geste.p[1]];
      if (!geste.ok) { if (Math.hypot(...d) < 5) return; photo(); geste.ok = true; }
      if (geste.o) { geste.o.nx = rnd((geste.o.nx || 0) + d[0]); geste.o.ny = rnd((geste.o.ny || 0) + d[1]); }
      else geste.l.forEach(o => bouger(o, ...d));
      geste.p = p; return dessiner();
    }
    if (dist(p, trace.at(-1)) > 3) { trace.push(p); $('#trace').setAttribute('d', 'M' + trace.map(q => q.join(' ')).join('L')); }
  }
  function lache(e) {
    doigts.delete(e?.pointerId); if (doigts.size < 2) pince = null;
    const g = geste; geste = null;
    if (g?.ok) sauver();
    if (g?.t !== 'trace') return;
    const P = trace; trace = null; const b = boite(P);
    if (P.length < 4 || Math.max(b.w, b.h) < 14) return dessiner();
    if (outil === 'terre') choisir(ajouter({ t: 'terre', k: 'plaine', nom: '', pts: decouper(espacer(P, 14), 2, .18) }));
    if (outil === 'volante') choisir(ajouter({ t: 'terre', vol: true, k: 'plaine', nom: '', pts: decouper(espacer(P, 10), 2, .18) }));
    if (outil === 'climat') ajouter({ t: 'climat', k: climat, nom: '', pts: decouper(espacer(P, 12), 1, .15) });
    if (outil === 'fleuve' || outil === 'frontiere') ajouter({ t: outil, nom: '', pts: espacer(P, 10) });
    dessiner();
  }

  /* --- Panneaux --- */
  function choisir(o) {
    sel = o; const z = $('#c-sel'); if (!z) return;
    if (!o) { z.innerHTML = '<h2>Élément choisi</h2><p>Avec l’outil Sélection, clique sur une terre, un symbole ou un nom pour le modifier ici.</p>'; return; }
    const type = { terre: o.vol ? 'Île flottante' : 'Terre', climat: 'Zone de climat', fleuve: 'Fleuve', frontiere: 'Frontière', symbole: SYMB[o.k]?.[0], nom: 'Nom' }[o.t];
    const cl = o.t === 'terre' || o.t === 'climat';
    z.innerHTML = `<h2>${type}</h2><div><label for="f-nomobj">Nom</label><input class="ch" id="f-nomobj" data-k="nom" placeholder="Sans nom"></div>
      ${cl ? `<div><label for="f-k">Climat</label><select class="ch" id="f-k" data-k="k">${Object.entries(CLIMATS).filter(([k]) => o.t === 'climat' || (k !== 'eau' && k !== 'gouffre')).map(([k, v]) => `<option value="${k}">${v[0]}</option>`).join('')}</select></div>` : ''}
      ${o.t === 'nom' || o.t === 'symbole' ? '<div class="rang"><button class="btn mini" data-t="0.8">Plus petit</button><button class="btn mini" data-t="1.25">Plus grand</button></div>' : ''}
      ${o.t !== 'nom' ? '<div><label for="f-tobj">Description</label><textarea class="ch" id="f-tobj" data-k="texte" placeholder="Ce qu’il faut savoir sur ce lieu"></textarea></div>' : ''}
      <div class="rang">${o.t === 'terre' ? `<button class="btn fort" id="c-annexe">${D.cartes.some(k => k.id === o.carte) ? 'Ouvrir sa carte détaillée' : 'Créer sa carte détaillée'}</button>` : ''}<button class="btn" id="c-sup">Supprimer</button></div>`;
    // Une saisie dans un champ = une seule annulation.
    let avant = null;
    $$('[data-k]', z).forEach(el => el.addEventListener('focus', () => avant = JSON.stringify(c.objets)));
    lier(z, o, k => {
      if (avant) { h().a.push(avant); h().r = []; avant = null; }
      if (k !== 'texte') dessiner();
    });
    $$('[data-t]', z).forEach(b => b.onclick = () => { photo(); const base = o.s || (o.t === 'nom' ? 30 : 1.3), m = o.t === 'nom' ? [12, 120] : [.5, 5]; o.s = Math.max(m[0], Math.min(m[1], base * +b.dataset.t)); sauver(); dessiner(); });
    if (o.t === 'terre') $('#c-annexe').onclick = () => annexe(o);
    $('#c-sup').onclick = effacer;
  }
  function effacer() { if (!sel) return; photo(); c.objets = c.objets.filter(o => o !== sel); choisir(null); sauver(); dessiner(); }
  function barre() {
    $$('.outils [data-o]').forEach(b => b.setAttribute('aria-pressed', b.dataset.o === outil));
    svg.style.cursor = outil === 'main' ? 'grab' : 'crosshair';
    const z = $('.options');
    if (outil === 'climat') z.innerHTML = Object.entries(CLIMATS).map(([k, v]) => `<button class="btn mini" data-v="${k}" aria-pressed="${k === climat}"><i style="background:${v[1]}"></i>${v[0]}</button>`).join('');
    else if (outil === 'symbole') z.innerHTML = Object.entries(SYMB).map(([k, v]) => `<button class="btn mini" data-v="${k}" aria-pressed="${k === symb}"><svg viewBox="-26 -26 52 52" stroke="#16141b" stroke-width="2.4" stroke-linejoin="round">${v[1]}</svg>${v[0]}</button>`).join('');
    else z.innerHTML = `<p class="doux">${AIDE[outil]}</p>`;
    $$('[data-v]', z).forEach(b => b.onclick = () => { if (outil === 'climat') climat = b.dataset.v; else symb = b.dataset.v; barre(); });
  }
  async function png() {
    const s = `<svg xmlns="http://www.w3.org/2000/svg" width="${W * 2}" height="${H * 2}" viewBox="0 0 ${W} ${H}">${interieur()}</svg>`;
    const i = new Image(); i.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(s); await i.decode();
    const k = document.createElement('canvas'); k.width = W * 2; k.height = H * 2; k.getContext('2d').drawImage(i, 0, 0);
    const a = document.createElement('a'); a.href = k.toDataURL('image/png'); a.download = (c.nom || 'carte').replace(/[\\/:*?"<>|]/g, '') + '.png'; a.click();
  }

  function ouvrir(id) {
    c = D.cartes.find(k => k.id === id) || D.cartes[0];
    doigts.clear(); sel = null; geste = null; trace = null; vue = { x: 0, y: 0, w: W };
    page.innerHTML = `<div class="tete"><div><h1>Cartes</h1><p>Dessine le monde, puis ouvre une carte détaillée pour chaque continent.</p></div>
    <div class="rang"><button class="btn" id="c-plus">Nouvelle carte</button><button class="btn" id="c-png">Télécharger en image</button></div></div>
    <div class="onglets">${D.cartes.map(k => `<a href="#/cartes/${k.id}" ${k === c ? 'aria-current="page"' : ''}>${esc(k.nom) || 'Sans nom'}</a>`).join('')}</div>
    <div class="planche"><div class="outils">${Object.entries(OUTILS).map(([k, t]) => `<button class="btn mini" data-o="${k}">${t}</button>`).join('')}
      <button class="btn mini" id="c-annuler">Annuler</button><button class="btn mini" id="c-refaire">Refaire</button>
      <button class="btn mini" id="c-moins" aria-label="Dézoomer">−</button><button class="btn mini" id="c-zoom" aria-label="Zoomer">+</button><button class="btn mini" id="c-tout">Tout voir</button></div>
    <div class="options"></div>
    <div class="toile"><svg id="carte" aria-label="Carte"></svg><div class="debut"><h2>La mer est encore vide</h2><div class="rang"><button class="btn fort" id="c-monde">Générer des continents</button><button class="btn" id="c-main">Dessiner moi-même</button></div></div></div>
    </div><div class="sous"><section class="case" id="c-sel"></section><section class="case" id="c-info"><h2>Cette carte</h2>${champ('nom', 'Nom de la carte')}${zone('texte', 'Description', 'Climat, pays, routes, zones interdites…')}
      ${D.cartes.length > 1 ? '<div><button class="btn" id="c-supc">Supprimer cette carte</button></div>' : ''}</section></div>`;
    svg = $('#carte');
    lier($('#c-info'), c, (k, v) => { if (k === 'nom') $('.onglets [aria-current]').textContent = v || 'Sans nom'; });
    $$('.outils [data-o]').forEach(b => b.onclick = () => { outil = b.dataset.o; barre(); dessiner(); });
    svg.onpointerdown = appui; svg.onpointermove = glisse; svg.onpointerup = svg.onpointercancel = lache;
    svg.ondblclick = () => { if (sel?.t === 'terre' && outil === 'main') annexe(sel); };
    svg.addEventListener('wheel', e => { e.preventDefault(); zoomer(e.deltaY > 0 ? 1.15 : 1 / 1.15, point(e)); }, { passive: false });
    $('#c-annuler').onclick = () => remonter(h().a, h().r); $('#c-refaire').onclick = () => remonter(h().r, h().a);
    $('#c-zoom').onclick = () => zoomer(.75); $('#c-moins').onclick = () => zoomer(1.33);
    $('#c-tout').onclick = () => { vue = { x: 0, y: 0, w: W }; cadrer(); };
    $('#c-monde').onclick = monde; $('#c-main').onclick = () => { outil = 'terre'; barre(); dessiner(); };
    $('#c-png').onclick = png;
    $('#c-plus').onclick = () => { const n = { id: uid(), nom: 'Nouvelle carte', parent: null, texte: '', objets: [] }; D.cartes.push(n); sauver(); aller('cartes', n.id); };
    if ($('#c-supc')) $('#c-supc').onclick = () => supprimer(D.cartes, c, c.nom, () => aller('cartes'));
    choisir(null); barre(); dessiner();
  }
  addEventListener('keydown', e => {
    if (document.body.dataset.r !== 'cartes' || !svg?.isConnected || e.target.matches('input,textarea,select')) return;
    if (e.key === 'Delete' || e.key === 'Backspace') effacer();
    if (e.key === 'Escape') { outil = 'main'; barre(); choisir(null); dessiner(); }
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') { e.preventDefault(); $(e.shiftKey ? '#c-refaire' : '#c-annuler').click(); }
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') { e.preventDefault(); $('#c-refaire').click(); }
  });
  return { ouvrir, apercu };
})();
