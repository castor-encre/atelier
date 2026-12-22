// Où vivent les données : sur le PC (serveur local) ou dans un dépôt GitHub privé (version en ligne).
const Stock = (() => {
  const local = location.host === 'localhost:8777'; // adresse de serveur.ps1
  const API = 'https://api.github.com/repos/';
  const lireCfg = () => { try { return JSON.parse(localStorage.getItem('github')) || null; } catch { return null; } };
  let cfg = lireCfg(), sha = null; // sha : version en ligne sur laquelle on travaille

  const erreur = (m, code) => Object.assign(Error(m), { code });
  const chemin = (c, f) => `${API}${encodeURIComponent(c.compte)}/${encodeURIComponent(c.depot)}${f ? '/' + f : ''}`;
  async function appel(c, f, opt = {}) {
    let r;
    try {
      r = await fetch(chemin(c, f), { cache: 'no-store', ...opt, headers: { Authorization: `Bearer ${c.cle}`, Accept: 'application/vnd.github+json', ...opt.headers } });
    } catch { throw erreur('GitHub est injoignable. Vérifie ta connexion.', 0); }
    if (r.status === 401) throw erreur('La clé GitHub n’est plus valable. Crées-en une nouvelle.', 401);
    return r;
  }
  function versB64(octets) { let s = ''; for (let i = 0; i < octets.length; i += 8192) s += String.fromCharCode(...octets.subarray(i, i + 8192)); return btoa(s); }
  const deB64 = t => Uint8Array.from(atob(t.replace(/\s/g, '')), c => c.charCodeAt(0));

  // Vérifie l'accès avant d'enregistrer quoi que ce soit : le dépôt doit exister et être privé.
  async function verifier(c) {
    const r = await appel(c, '');
    if (r.status === 404 || r.status === 403) throw erreur(`L’espace « ${c.depot} » est introuvable avec cette clé. Vérifie son nom et les droits de la clé.`, r.status);
    if (!r.ok) throw erreur(`GitHub a répondu par une erreur (${r.status}). Réessaie.`, r.status);
    const j = await r.json();
    if (!j.private) throw erreur(`L’espace « ${c.depot} » est public : tout le monde pourrait lire ton manga. Passe-le en privé, puis réessaie.`, 1);
    if (j.permissions && !j.permissions.push) throw erreur('Cette clé peut lire mais pas écrire. Donne-lui le droit « Contents : Read and write ».', 1);
  }
  async function lireGit(c) {
    const r = await appel(c, 'contents/atelier.json');
    if (r.status === 404) return { sha: null, d: null };
    if (!r.ok) throw erreur(`Lecture impossible (${r.status}).`, r.status);
    const j = await r.json(); let t = j.content;
    if (!t) { const b = await appel(c, 'git/blobs/' + j.sha); if (!b.ok) throw erreur('Lecture impossible.', b.status); t = (await b.json()).content; }
    return { sha: j.sha, d: JSON.parse(new TextDecoder().decode(deB64(t))) };
  }
  async function poser(c, f, octets, s, message) {
    const demande = { method: 'PUT', body: JSON.stringify({ message, content: versB64(octets), ...(s && { sha: s }) }) };
    let r = await appel(c, 'contents/' + f, demande);
    // Deux envois au même instant se gênent : une image peut simplement repartir.
    for (let i = 1; r.status === 409 && f.startsWith('images/') && i < 5; i++) { await new Promise(k => setTimeout(k, 600 * i)); r = await appel(c, 'contents/' + f, demande); }
    if (r.status === 409 || r.status === 422) throw erreur('conflit', 409);
    if (!r.ok) throw erreur(r.status === 403 || r.status === 404 ? 'GitHub refuse l’enregistrement. Vérifie les droits de la clé.' : `Enregistrement impossible (${r.status}).`, r.status);
    return (await r.json()).content.sha;
  }

  /* --- Fusion : reporte dans « moi » ce que l'autre appareil a changé depuis « base » --- */
  const egal = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  const objet = v => v && typeof v === 'object' && !Array.isArray(v);
  const fiches = v => Array.isArray(v) && v.every(x => objet(x) && 'id' in x);
  const mots = v => Array.isArray(v) && v.every(x => typeof x === 'string');
  function fusion(base, moi, eux) {
    for (const k of new Set([...Object.keys(moi), ...Object.keys(eux)])) {
      const b = base?.[k], m = moi[k], e = eux[k];
      if (egal(m, e)) continue;
      if (objet(m) && objet(e)) fusion(b, m, e);
      else if (fiches(m) && fiches(e) && (m.length || e.length)) {
        const B = new Map((b || []).map(x => [x.id, x])), E = new Map(e.map(x => [x.id, x])), M = new Set(m.map(x => x.id));
        for (let i = m.length - 1; i >= 0; i--) {
          const x = m[i];
          if (E.has(x.id)) fusion(B.get(x.id), x, E.get(x.id));
          else if (B.has(x.id) && egal(x, B.get(x.id))) m.splice(i, 1); // supprimé là-bas, intact ici
        }
        e.forEach((x, i) => { if (!M.has(x.id) && !(B.has(x.id) && egal(x, B.get(x.id)))) m.splice(Math.min(i, m.length), 0, x); });
      } else if (mots(m) && mots(e) && mots(b || [])) {
        const bb = b || []; moi[k] = [...e.filter(x => m.includes(x) || !bb.includes(x)), ...m.filter(x => !e.includes(x) && !bb.includes(x))];
      } else if (egal(m, b)) { if (e === undefined) delete moi[k]; else moi[k] = e; }
      // sinon : changé ici, on garde notre version
    }
    return moi;
  }

  /* --- Données --- */
  let base = null; // dernier état connu en ligne
  const copie = d => JSON.parse(JSON.stringify(d));
  const brouillon = {
    lire() { try { return JSON.parse(localStorage.getItem('brouillon')); } catch { return null; } },
    garder(d) { if (!local) try { localStorage.setItem('brouillon', JSON.stringify({ d, base })); } catch {} },
    vider() { localStorage.removeItem('brouillon'); }
  };
  async function lire() {
    if (local) { const r = await fetch('api/donnees'); if (!r.ok) throw 0; return r.json(); }
    const l = await lireGit(cfg), br = brouillon.lire();
    sha = l.sha; base = l.d && copie(l.d);
    // Des changements n'étaient pas partis (téléphone hors ligne, page fermée trop vite) : on les reprend.
    if (br?.d) { const d = l.d ? fusion(br.base, br.d, l.d) : br.d; d._reprise = true; return d; }
    return l.d;
  }
  // Renvoie true si l'autre appareil avait changé des choses, reportées dans d.
  async function ecrire(d) {
    if (local) {
      const r = await fetch('api/donnees', { method: 'PUT', headers: { 'X-Atelier': '1' }, body: JSON.stringify(d) });
      if (!r.ok) throw 0; return false;
    }
    let change = false;
    for (let i = 0; i < 4; i++) {
      const envoi = copie(d);
      try {
        sha = await poser(cfg, 'atelier.json', new TextEncoder().encode(JSON.stringify(envoi)), sha, 'Atelier');
        base = envoi; if (egal(d, envoi)) brouillon.vider(); return change;
      } catch (e) {
        if (e.code !== 409) throw e;
        await new Promise(r => setTimeout(r, 700 * (i + 1)));
        const l = await lireGit(cfg); sha = l.sha;
        if (l.d) { fusion(base, d, l.d); base = copie(l.d); change = true; }
      }
    }
    throw erreur('Trop de changements en même temps.', 409);
  }
  // Va voir si l'autre appareil a travaillé entre-temps.
  async function rafraichir(d) {
    if (local || !cfg) return false;
    const l = await lireGit(cfg); if (!l.d || l.sha === sha) return false;
    fusion(base, d, l.d); sha = l.sha; base = copie(l.d); return true;
  }

  /* --- Images --- */
  const TYPES = { webp: 'image/webp', png: 'image/png', jpg: 'image/jpeg' }, urls = new Map();
  const casier = () => 'caches' in self ? caches.open('images') : Promise.reject();
  const cleCache = n => new URL('images/' + n, location.href).href;
  function image(n) {
    if (local) return Promise.resolve('images/' + n);
    if (!urls.has(n)) urls.set(n, (async () => {
      let b = null;
      try { b = await (await (await casier()).match(cleCache(n)))?.blob(); } catch {}
      if (!b) {
        const r = await appel(cfg, 'contents/images/' + n, { headers: { Accept: 'application/vnd.github.raw+json' } });
        if (!r.ok) throw erreur('Image introuvable', r.status);
        b = new Blob([await r.arrayBuffer()], { type: TYPES[n.split('.').pop()] });
        try { await (await casier()).put(cleCache(n), new Response(b)); } catch {}
      }
      return URL.createObjectURL(b);
    })().catch(e => { urls.delete(n); throw e; }));
    return urls.get(n);
  }
  async function ranger(blob) {
    if (local) {
      const r = await fetch('api/image', { method: 'POST', headers: { 'X-Atelier': '1', 'Content-Type': blob.type }, body: blob });
      if (!r.ok) throw Error(r.status === 415 ? 'Ce format n’est pas pris en charge. Utilise une image PNG, JPG ou WebP.' : 'L’image n’a pas pu être enregistrée.');
      return r.text();
    }
    const ext = Object.keys(TYPES).find(k => TYPES[k] === blob.type);
    if (!ext) throw Error('Ce format n’est pas pris en charge. Utilise une image PNG, JPG ou WebP.');
    const n = crypto.randomUUID().replaceAll('-', '').slice(0, 16) + '.' + ext;
    await poser(cfg, 'images/' + n, new Uint8Array(await blob.arrayBuffer()), null, 'Image');
    urls.set(n, Promise.resolve(URL.createObjectURL(blob)));
    try { await (await casier()).put(cleCache(n), new Response(blob)); } catch {}
    return n;
  }
  // Toute balise <img data-img="nom"> reçoit sa vraie adresse dès qu'elle apparaît.
  async function peindre(i) {
    const n = i.dataset.img; if (!n || i._n === n) return; i._n = n;
    try { i.src = await image(n); } catch { i._n = null; i.alt = 'Image indisponible'; }
  }
  new MutationObserver(l => l.forEach(m => m.addedNodes.forEach(x => {
    if (x.nodeType === 1) { if (x.dataset.img) peindre(x); x.querySelectorAll('img[data-img]').forEach(peindre); }
  }))).observe(document.documentElement, { childList: true, subtree: true });

  /* --- Connexion et envoi depuis le PC --- */
  function champs(c) {
    return `<div><label for="g-compte">Nom du compte GitHub</label><input class="ch" id="g-compte" autocomplete="off" autocapitalize="off" spellcheck="false" value="${esc(c.compte)}"></div>
      <div><label for="g-depot">Espace privé des données</label><input class="ch" id="g-depot" autocomplete="off" autocapitalize="off" spellcheck="false" value="${esc(c.depot)}"></div>
      <div><label for="g-cle">Clé d’accès</label><input class="ch" id="g-cle" type="password" autocomplete="off" placeholder="github_pat_…"></div>`;
  }
  const saisie = () => ({ compte: $('#g-compte').value.trim(), depot: $('#g-depot').value.trim(), cle: $('#g-cle').value.trim() });
  function connexion(suite, message = '') {
    const h = location.hostname, c = cfg || { compte: h.endsWith('.github.io') ? h.split('.')[0] : '', depot: 'atelier-donnees' };
    document.querySelector('#dicto').hidden = true;
    page.innerHTML = `<form class="case" style="max-width:520px;display:grid;gap:16px"><h1>Ouvre ton atelier</h1>
      <p class="doux">À faire une seule fois sur chaque appareil. La clé reste sur celui-ci.</p>${champs(c)}
      <p class="alerte" id="g-err" role="alert">${esc(message)}</p><button class="btn fort">Se connecter</button></form>`;
    $('form', page).onsubmit = async e => {
      e.preventDefault(); const n = saisie(), b = $('form button', page), z = $('#g-err');
      if (!n.compte || !n.depot || !n.cle) { z.textContent = 'Remplis les trois champs.'; return; }
      b.disabled = true; z.textContent = '';
      try { await verifier(n); cfg = n; localStorage.setItem('github', JSON.stringify(n)); page.innerHTML = ''; suite(); }
      catch (err) { z.textContent = err.message; b.disabled = false; }
    };
  }
  // Copie le manga du PC vers GitHub. Refuse d'écraser un manga déjà en ligne.
  async function transferer(d, c, dire) {
    await verifier(c);
    const la = await lireGit(c), vide = o => !o || (!o.titre && ![...o.races, ...o.creatures, ...o.personnages].length && ![...o.monde, ...o.histoire, ...o.carnet].some(x => x.texte) && !o.cartes.some(k => k.objets.length));
    if (!vide(la.d)) throw erreur('Un manga est déjà en ligne dans cet espace. Rien n’a été remplacé.', 1);
    const noms = [...new Set([...d.races, ...d.creatures, ...d.personnages].flatMap(x => x.images || []))];
    for (const [i, n] of noms.entries()) {
      dire(`Image ${i + 1} sur ${noms.length}…`);
      const r = await fetch('images/' + n); if (!r.ok) continue;
      try { await poser(c, 'images/' + n, new Uint8Array(await r.arrayBuffer()), null, 'Image'); }
      catch (e) { if (e.code !== 409) throw e; } // déjà envoyée lors d'un essai précédent
    }
    dire('Textes et cartes…');
    await poser(c, 'atelier.json', new TextEncoder().encode(JSON.stringify(d)), la.sha, 'Premier envoi');
  }
  function envoi(d) {
    const f = $('#feuille');
    f.innerHTML = `<form style="display:grid;gap:16px"><h2>Envoyer mon manga en ligne</h2><p class="doux">Copie tes textes, cartes et images dans ton espace GitHub privé. Ce qui est sur le PC reste en place.</p>
      ${champs({ compte: '', depot: 'atelier-donnees' })}<p id="g-err" role="status"></p><div class="rang"><button class="btn fort">Envoyer</button><button class="btn" type="button" id="g-non">Fermer</button></div></form>`;
    $('#g-non').onclick = () => f.close();
    $('form', f).onsubmit = async e => {
      e.preventDefault(); const c = saisie(), z = $('#g-err'), b = $('.fort', f);
      if (!c.compte || !c.depot || !c.cle) { z.textContent = 'Remplis les trois champs.'; return; }
      b.disabled = true; z.className = '';
      try { await transferer(d, c, m => z.textContent = m); z.textContent = 'C’est en ligne. À partir de maintenant, utilise l’adresse en ligne sur le PC aussi : les deux versions ne se mélangent pas.'; b.hidden = true; }
      catch (err) { z.className = 'alerte'; z.textContent = err.message; b.disabled = false; }
    };
    if (!f.open) f.showModal();
  }
  function deconnecter() { localStorage.removeItem('github'); caches?.delete('images'); location.reload(); }

  return { local, pret: () => local || !!cfg, lire, ecrire, rafraichir, image, ranger, connexion, envoi, deconnecter, brouillon, fusion };
})();
