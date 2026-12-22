// Génération d'images avec AI Horde (gratuit, sans compte, tourne sur des PC de bénévoles).
const Images = (() => {
  const API = 'https://aihorde.net/api/v2/';
  // Dans l'ordre de préférence. On prend le premier dont la file d'attente est courte.
  const MODELES = [
    { n: 'Pony Diffusion XL', avant: 'score_9, score_8_up, score_7_up, source_anime, rating_safe, ', w: 512, h: 768 },
    { n: 'Hassaku XL', avant: 'masterpiece, best quality, general, ', w: 512, h: 768 },
    { n: 'Flat-2D Animerge', avant: 'masterpiece, best quality, ', w: 448, h: 704 },
    { n: 'GhostMix', avant: 'masterpiece, best quality, ', w: 448, h: 704 },
    { n: 'MeinaMix', avant: 'masterpiece, best quality, ', w: 448, h: 704 }
  ];
  const NEGATIF = 'nsfw, nude, lowres, bad anatomy, bad hands, extra fingers, text, watermark, signature, speech bubble, multiple views, blurry';
  const STYLES = {
    couleur: ['Couleur, style anime', 'anime coloring, clean lineart, detailed character design'],
    nb: ['Noir et blanc, page de manga', 'monochrome, greyscale, manga, screentone, ink lineart, high contrast'],
    peint: ['Peint, couverture de tome', 'illustration, painterly, dramatic lighting, manga cover art']
  };
  const CADRES = { pied: ['En pied', 'full body, standing'], buste: ['Buste', 'upper body, looking at viewer'], visage: ['Visage', 'portrait, face close-up'], action: ['En action', 'full body, dynamic action pose'] };
  const FORMES = { homme: ['Homme', '1boy, male, solo'], femme: ['Femme', '1girl, female, solo'], neutre: ['Androgyne', '1other, androgynous, solo'], bete: ['Créature', 'no humans, creature, monster design, solo'] };

  const cle = () => localStorage.getItem('cleHorde') || '0000000000';
  const pause = s => new Promise(r => setTimeout(r, s * 1000));
  const taches = new Map(); // id de fiche -> tâche en cours, survit au changement de page
  let traducteur;

  // Les images se demandent en anglais. D'abord le traducteur du navigateur (sur le PC),
  // sinon le service gratuit MyMemory. Renvoie null si aucun des deux ne marche.
  const propre = t => t.replace(/\s*\n+\s*/g, ', ').replace(/\.\s*/g, ', ').replace(/,\s*$/, '');
  async function traduire(t, dire) {
    if (!t.trim()) return '';
    try { return propre(await localement(t, dire)); } catch { traducteur = undefined; }
    try { return propre(await enLigne(t)); } catch { return null; }
  }
  function localement(t, dire) {
    return new Promise((ok, non) => {
      if (!('Translator' in self)) return non();
      let m; const vivant = s => { clearTimeout(m); m = setTimeout(non, s * 1000); }; // abandonne s'il ne se passe plus rien
      vivant(6);
      (async () => {
        const opt = { sourceLanguage: 'fr', targetLanguage: 'en' };
        if (await Translator.availability(opt) === 'unavailable') return non();
        traducteur ??= await Translator.create({ ...opt, monitor: x => x.addEventListener('downloadprogress', e => { vivant(20); dire(`Installation du traducteur, une seule fois : ${Math.round(e.loaded * 100)} %`); }) });
        ok(await traducteur.translate(t));
      })().catch(non).finally(() => clearTimeout(m));
    });
  }
  async function enLigne(t) {
    // 500 octets au plus par demande : on coupe aux virgules et aux points.
    const bouts = ['']; for (const m of t.match(/[^,.;\n]+[,.;\n]*/g) || []) { if ((bouts.at(-1) + m).length > 380) bouts.push(''); bouts[bouts.length - 1] += m.slice(0, 380); }
    const r = [];
    for (const b of bouts.filter(b => b.trim())) {
      const j = await (await fetch('https://api.mymemory.translated.net/get?langpair=fr|en&q=' + encodeURIComponent(b.trim()), { signal: AbortSignal.timeout(12000) })).json();
      if (+j.responseStatus !== 200) throw 0;
      r.push(j.responseData.translatedText);
    }
    return r.join(' ');
  }
  async function consigne(x, nature, dire) {
    const e = nature === 'personnages' && D.races.find(a => a.id === x.race), age = nature === 'personnages' && parseInt(x.age);
    let traduit = true; const en = [];
    for (const t of [(x.retouches || []).join(', '), x.apparence || '', e?.apparence || '']) {
      const r = await traduire(t, dire);
      if (r === null) { traduit = false; en.push(t.replace(/\s*\n+\s*/g, ', ')); } else en.push(r);
    }
    // Les retouches passent en premier et pèsent plus lourd que la description.
    const ret = en[0] && `(${en[0].replace(/[()]/g, '')}:1.3)`;
    return { traduit, texte: [FORMES[x.forme || 'homme'][1], CADRES[x.cadre || 'pied'][1], ret, en[1], en[2], age ? `${age} years old` : '', STYLES[x.style || 'couleur'][1], 'simple background'].filter(Boolean).join(', ') };
  }

  async function appel(chemin, opt = {}) {
    let r;
    try { r = await fetch(API + chemin, { ...opt, headers: { apikey: cle(), 'Client-Agent': 'atelier-manga:1:anonymous', 'Content-Type': 'application/json' } }); }
    catch { throw Error('Le générateur est injoignable. Vérifie ta connexion, puis réessaie.'); }
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw Object.assign(Error(j.message || `erreur ${r.status}`), { rc: j.rc, code: r.status });
    return j;
  }
  async function classer() {
    const s = await appel('status/models?type=image'), m = MODELES.map(a => ({ ...a, s: s.find(b => b.name === a.n) })).filter(a => a.s?.count > 0);
    if (!m.length) throw Error('Aucun dessinateur n’est disponible pour le moment. Réessaie dans quelques minutes.');
    return [...m.filter(a => a.s.eta < 90), ...m.filter(a => a.s.eta >= 90).sort((a, b) => a.s.eta - b.s.eta)];
  }
  async function demander(m, texte, petit, source) {
    const w = petit ? 448 : m.w, h = petit ? 640 : m.h;
    return (await appel('generate/async', { method: 'POST', body: JSON.stringify({
      prompt: `${m.avant}${texte} ### ${NEGATIF}`, models: [m.n], nsfw: false, censor_nsfw: true, r2: false, shared: false, ...(source && { source_image: source.image, source_processing: 'img2img' }),
      params: { width: w, height: h, steps: petit ? 18 : 22, cfg_scale: 6, sampler_name: 'k_euler_a', karras: true, clip_skip: 2, n: 1, ...(source && { denoising_strength: source.force }) }
    }) })).id;
  }
  async function une(t, texte, source) {
    const l = await classer();
    for (const [i, m] of l.entries()) {
      if (t.stop) return;
      let id;
      try { id = await demander(m, texte, false, source); }
      catch (e) {
        if (e.rc === 'KudosUpfront') id = await demander(m, texte, true, source);
        else if (e.code === 429) { await pause(3); id = await demander(m, texte, false, source); }
        else throw e;
      }
      t.requete = id; const t0 = Date.now(); let rates = 0;
      for (;;) {
        await pause(3);
        if (t.stop) { appel('generate/status/' + id, { method: 'DELETE' }).catch(() => {}); return; }
        let e;
        try { e = await appel('generate/check/' + id); rates = 0; }
        catch (err) { if (++rates > 5) throw err; continue; }
        const s = (Date.now() - t0) / 1000;
        if (e.done) {
          const g = (await appel('generate/status/' + id)).generations?.[0];
          if (!g) throw Error('Le dessin n’est pas arrivé. Réessaie.');
          if (g.censored) throw Error('Le générateur a bloqué cette image. Reformule la description, puis réessaie.');
          const blob = await (await fetch(g.img.startsWith('http') ? g.img : 'data:image/webp;base64,' + g.img)).blob();
          return Stock.ranger(blob.type.startsWith('image/') ? blob : new Blob([blob], { type: 'image/webp' }));
        }
        if (e.faulted || !e.is_possible || (s > 90 && e.wait_time > 40 && i < l.length - 1)) {
          appel('generate/status/' + id, { method: 'DELETE' }).catch(() => {}); break; // modèle suivant
        }
        t.dire(e.processing ? 'Le dessin est en cours…' : `Dans la file d’attente, environ ${Math.max(5, e.wait_time)} secondes…`, s / (s + e.wait_time + 6));
      }
    }
    if (!t.stop) throw Error('Trop de monde en ce moment. Réessaie dans quelques minutes.');
  }
  // Une image reçue est une proposition : elle n'apparaît sur la fiche qu'une fois validée.
  function garder(x, nom) { x.images.push(nom); x.essai = nom; sauver(); }

  async function enBase64(nom) {
    const r = await fetch(await Stock.image(nom)); if (!r.ok) throw Error('L’image de départ est introuvable. Relance l’appli, puis réessaie.');
    const o = new Uint8Array(await r.arrayBuffer()); let s = '';
    for (let i = 0; i < o.length; i += 8192) s += String.fromCharCode(...o.subarray(i, i + 8192));
    return btoa(s);
  }

  // base = { nom, force } pour retoucher une image existante ; sinon on repart de la description.
  async function generer(x, nature, nombre, base) {
    const t = { msg: 'Préparation…', part: .03, vues: new Set(), dire(m, p) { t.msg = m; if (p) t.part = p; t.vues.forEach(f => f()); } };
    taches.set(x.id, t);
    try {
      let texte = x.consigneLibre?.trim();
      if (!texte) { const c = await consigne(x, nature, t.dire); texte = c.texte; x.consigne = texte; x.nonTraduit = !c.traduit; sauver(); }
      const source = base && { image: await enBase64(base.nom), force: base.force };
      for (let i = 0; i < nombre && !t.stop; i++) {
        t.dire(nombre > 1 ? `Image ${i + 1} sur ${nombre}…` : 'Envoi de la demande…', .05);
        const nom = await une(t, texte, source);
        if (nom) { garder(x, nom); t.dire('Image reçue', 1); }
      }
    } catch (e) { t.erreur = e.message; }
    const err = t.erreur; taches.delete(x.id);
    const vu = t.vues.size; t.vues.forEach(f => f(err || ''));
    if (!vu && !t.stop) toast(err || `De nouvelles images attendent ton avis pour « ${x.nom || 'Sans nom'} ».`);
  }

  function panneau(z, portrait, x, nature) {
    const perso = nature === 'personnages', bete = nature === 'creatures';
    x.images ??= []; x.retouches ??= []; x.forme ||= bete ? 'bete' : 'homme'; x.cadre ||= 'pied'; x.style ||= 'couleur';
    if (!x.images.includes(x.essai)) x.essai = x.image || x.images.at(-1) || '';
    const liste = (k, lab, o) => `<div><label for="f-${k}">${lab}</label><select class="ch" id="f-${k}" data-k="${k}">${Object.entries(o).map(([a, v]) => `<option value="${a}">${v[0]}</option>`).join('')}</select></div>`;
    z.innerHTML = `<h2>Atelier d’image</h2><p class="doux">Fais autant d’essais que tu veux. Seule l’image que tu valides apparaît sur la fiche.</p>
    <div class="labo"><div class="essai"><div class="ima" id="i-vue"></div><div class="genes"></div></div>
    <div class="reglage">
      <section><label for="i-app">1. Décris ce qui se voit</label>
        <textarea class="ch" id="i-app" data-k="apparence" placeholder="${bete ? 'Loup géant, trois queues, pelage couleur braise, yeux blancs' : 'Cheveux blancs en bataille, yeux rouges, cicatrice sur la joue, long manteau noir déchiré'}"></textarea>
        <div class="stats">${liste('forme', 'Silhouette', FORMES)}${liste('cadre', 'Cadrage', CADRES)}${liste('style', 'Style', STYLES)}
        <div><label for="i-n">Nombre</label><select class="ch" id="i-n"><option>1</option><option selected>2</option><option>4</option></select></div></div>
        <div class="rang"><button class="btn fort" id="i-go"></button><button class="btn" id="i-imp">Importer une image</button><input type="file" id="i-f" accept="image/png,image/jpeg,image/webp" hidden></div></section>
      <section id="i-ret"><label for="i-r">2. Retouche l’image affichée</label>
        <textarea class="ch court" id="i-r" placeholder="Ce qu’il faut changer : cheveux longs, manteau rouge…"></textarea>
        <div class="jetons" id="i-jet"></div>
        <div class="rang"><select class="ch auto" id="i-force" aria-label="Ampleur de la retouche"><option value=".42">Changer un peu</option><option value=".58" selected>Changer moyennement</option><option value=".75">Changer beaucoup</option></select><button class="btn fort" id="i-rgo">Retoucher</button></div></section>
      <div id="i-etat" aria-live="polite"></div>
      <details><summary>Réglage avancé : la consigne en anglais</summary><p class="doux">Ce que tu écris ici remplace la description et les retouches. Vide, tout redevient automatique.</p>
        <textarea class="ch" data-k="consigneLibre" aria-label="Consigne en anglais" id="i-c"></textarea><button class="lien" id="i-copie">Copier la consigne</button></details>
    </div></div>`;
    lier(z, x);
    const g = $('.genes', z), et = $('#i-etat', z), vue = $('#i-vue', z), occupe = () => taches.has(x.id);
    const images = () => {
      portrait.innerHTML = x.image ? `<img data-img="${esc(x.image)}" alt="${esc(x.nom)}">` : `${SILHOUETTE}<p>${x.images.length ? 'Aucune image validée' : 'Pas encore d’image'}</p>`;
      const n = x.essai, ok = n && n === x.image;
      vue.innerHTML = n ? `<img data-img="${esc(n)}" alt="Proposition affichée"><div class="verdict">${ok ? '<span class="valide">Image validée</span><button class="btn" id="i-non">Retirer de la fiche</button>' : '<button class="btn or" id="i-oui">Valider cette image</button>'}<button class="btn" id="i-jeter">Jeter</button></div>`
        : `${SILHOUETTE}<p>Tes propositions s’afficheront ici</p>`;
      g.innerHTML = x.images.map((i, k) => `<button class="choix" data-i="${esc(i)}" aria-pressed="${i === n}" aria-label="Essai ${k + 1}${i === x.image ? ', validé' : ''}"><img data-img="${esc(i)}" alt="" loading="lazy">${i === x.image ? '<b>Validée</b>' : ''}</button>`).join('');
      $('#i-ret', z).hidden = !n;
      $('#i-go', z).textContent = x.images.length ? 'Refaire de zéro' : 'Générer';
      $('#i-c', z).placeholder = x.consigne || 'La consigne automatique s’affichera ici après la première image.';
      $('#i-jet', z).innerHTML = x.retouches.map((r, k) => `<button data-r="${k}" aria-label="Oublier la retouche ${esc(r)}">${esc(r)} ×</button>`).join('');
      $$('[data-r]', z).forEach(b => b.onclick = () => { x.retouches.splice(+b.dataset.r, 1); sauver(); images(); });
      $$('[data-i]', g).forEach(b => b.onclick = () => { x.essai = b.dataset.i; sauver(); images(); });
      if ($('#i-oui', z)) $('#i-oui', z).onclick = () => { x.image = n; sauver(); images(); toast('Image validée : elle est sur la fiche.'); };
      if ($('#i-non', z)) $('#i-non', z).onclick = () => { x.image = ''; sauver(); images(); };
      if ($('#i-jeter', z)) $('#i-jeter', z).onclick = () => {
        const i = x.images.indexOf(n), av = x.image;
        x.images.splice(i, 1); if (av === n) x.image = ''; x.essai = x.images[Math.min(i, x.images.length - 1)] || ''; sauver(); images();
        toast('Image jetée.', () => { x.images.splice(i, 0, n); x.image = av; x.essai = n; sauver(); route(); });
      };
    };
    let vus = x.images.length;
    const boutons = () => { $('#i-go', z).disabled = $('#i-rgo', z).disabled = occupe(); };
    const suivre = () => {
      const t = taches.get(x.id); boutons(); if (!t) return;
      const f = err => {
        if (!z.isConnected) return t.vues.delete(f);
        if (x.images.length !== vus) { vus = x.images.length; images(); }
        if (err !== undefined) {
          boutons(); images();
          et.innerHTML = err ? `<p class="alerte">${esc(err)}</p>` : x.nonTraduit && !t.stop ? '<p class="doux">La description n’a pas pu être traduite en anglais : le résultat sera moins fidèle. Réessaie plus tard, ou écris la consigne en anglais ci-dessous.</p>' : '';
          return;
        }
        et.innerHTML = `<div class="travail"><p>${esc(t.msg)}</p><button class="lien" id="i-stop">Arrêter</button></div><div class="attente"><i style="width:${Math.round(Math.min(.97, t.part) * 100)}%"></i></div>`;
        $('#i-stop', z).onclick = () => { t.stop = true; t.dire('Arrêt…'); };
      };
      addEventListener('hashchange', () => t.vues.delete(f), { once: true });
      t.vues.add(f); f();
    };
    const lancer = base => { generer(x, nature, base ? 1 : +$('#i-n', z).value, base); suivre(); };
    $('#i-go', z).onclick = () => {
      if (!x.apparence?.trim() && !x.consigneLibre?.trim()) { et.innerHTML = '<p class="alerte">Décris d’abord son apparence.</p>'; $('#i-app', z).focus(); return; }
      lancer();
    };
    $('#i-rgo', z).onclick = () => {
      const r = $('#i-r', z).value.trim();
      if (r) { x.retouches.push(r); $('#i-r', z).value = ''; sauver(); images(); }
      if (!r && !x.retouches.length && !x.consigneLibre?.trim()) { et.innerHTML = '<p class="alerte">Dis d’abord ce qu’il faut changer.</p>'; $('#i-r', z).focus(); return; }
      lancer({ nom: x.essai, force: +$('#i-force', z).value });
    };
    $('#i-imp', z).onclick = () => $('#i-f', z).click();
    $('#i-f', z).onchange = async e => { const f = e.target.files[0]; e.target.value = ''; if (!f) return; try { garder(x, await Stock.ranger(f)); vus = x.images.length; images(); et.innerHTML = ''; } catch (err) { et.innerHTML = `<p class="alerte">${esc(err.message)}</p>`; } };
    $('#i-copie', z).onclick = async () => {
      try { await navigator.clipboard.writeText(x.consigneLibre?.trim() || (await consigne(x, nature, () => {})).texte); toast('Consigne copiée.'); } catch { toast('La copie n’a pas marché. Réessaie.'); }
    };
    images(); suivre();
  }

  function reglages() {
    const d = $('#feuille');
    d.innerHTML = `<form method="dialog"><h2>Réglages</h2>
      <div><label for="r-cle">Clé AI Horde, facultative</label><input class="ch" id="r-cle" type="password" autocomplete="off" placeholder="Sans clé, ça marche aussi">
      <p class="doux">Les images sont dessinées gratuitement par des ordinateurs de bénévoles. Un compte gratuit sur aihorde.net donne une clé, qui peut réduire l’attente.</p></div>
      <p class="doux"><b>Ce qui sort de ton appareil :</b> la description et l’image à retoucher quand tu en demandes une (vers AI Horde, et vers MyMemory pour la traduction si le navigateur ne sait pas la faire), et ta voix quand tu dictes (transcrite en ligne par le navigateur). Tes textes, tes cartes et tes fiches ${Stock.local ? 'restent dans le dossier de l’appli' : 'sont rangés dans ton espace GitHub privé'}.</p>
      <div class="rang"><button class="btn fort">Enregistrer</button><button class="btn" type="button" id="r-git">${Stock.local ? 'Envoyer mon manga en ligne' : 'Déconnecter cet appareil'}</button></div></form>`;
    $('#r-git').onclick = () => Stock.local ? Stock.envoi(D) : Stock.deconnecter();
    $('#r-cle').value = localStorage.getItem('cleHorde') || '';
    d.querySelector('form').onsubmit = () => { const v = $('#r-cle').value.trim(); v ? localStorage.setItem('cleHorde', v) : localStorage.removeItem('cleHorde'); };
    d.showModal();
  }
  return { panneau, reglages };
})();
