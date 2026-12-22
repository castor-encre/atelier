// Dictée : écrit ce qui est dit dans le dernier champ de texte cliqué, à l'endroit du curseur.
const Voix = (() => {
  const Reco = window.SpeechRecognition || window.webkitSpeechRecognition;
  let reco = null, actif = false, cible = null, debut = 0, courts = 0;
  const btn = document.getElementById('micro'), bulle = document.getElementById('entendu');

  // Ponctuation dictée. « point » et « deux points » ne comptent qu'en fin de phrase,
  // pour ne pas abîmer « un point de vue ».
  function ponctuer(t) {
    return t.trim()
      .replace(/\s*\bpoints? d['’ ]interrogation\b/gi, ' ?')
      .replace(/\s*\bpoints? d['’ ]exclamation\b/gi, ' !')
      .replace(/\s*\b(trois petits points|points de suspension)\b/gi, '…')
      .replace(/\s*\bpoint[ -]virgule\b/gi, ' ;')
      .replace(/\s*\bpoint,? (?:à|a) la ligne\b[ .,]*/gi, '.\n')
      .replace(/\s*\bnouveau paragraphe\b[ .,]*/gi, '\n\n')
      .replace(/(^|\s+)(?:à|a) la ligne\b[ .,]*/gi, '\n')
      .replace(/\s*\bouvr(?:ez|ir|e) les guillemets\b\s*/gi, ' « ')
      .replace(/\s*\bferm(?:ez|er|e) les guillemets\b/gi, ' »')
      .replace(/\s+virgule\b/gi, ',')
      .replace(/\s+deux points$/i, ' :')
      .replace(/\s+point$/i, '.')
      .replace(/^virgule\b/i, ',').replace(/^point$/i, '.');
  }

  // Colle le nouveau morceau au texte existant : espace et majuscule selon ce qui précède.
  function raccorder(avant, brut) {
    let t = ponctuer(brut);
    if (!t) return '';
    if (/(^|[.!?…]\s*|\n\s*)$/.test(avant)) t = t.replace(/^(\s*(?:«\s*)?)(\p{L})/u, (_, a, b) => a + b.toUpperCase());
    t = t.replace(/([.!?…]\s+|\n)(\p{L})/gu, (_, a, b) => a + b.toUpperCase());
    const colle = !avant || /[\s'’]$/.test(avant) || /^[,.…\n\s]/.test(t);
    return (colle ? '' : ' ') + t;
  }

  function inserer(brut) {
    if (!cible || !cible.isConnected) return arreter('Clique dans un texte, puis relance la dictée.');
    const p = cible.selectionStart ?? cible.value.length;
    let t = raccorder(cible.value.slice(0, p), brut);
    if (cible.tagName === 'INPUT') t = t.replace(/\s*\n+\s*/g, ' ').replace(/\.$/, '');
    cible.setRangeText(t, p, cible.selectionEnd ?? p, 'end');
    cible.dispatchEvent(new Event('input', { bubbles: true }));
  }

  function dire(m) { bulle.textContent = m; bulle.scrollTop = 1e6; }

  function demarrer() {
    if (!Reco) return dire('La dictée marche dans Chrome ou Edge. Ouvre l’appli dans l’un des deux.');
    if (!cible || !cible.isConnected) cible = document.querySelector('main textarea');
    if (!cible) return dire('Ouvre d’abord une page avec un texte à remplir.');
    cible.focus();
    actif = true; courts = 0;
    btn.setAttribute('aria-pressed', 'true'); btn.lastElementChild.textContent = 'Arrêter';
    dire('Je t’écoute…');
    lancer();
  }

  function lancer() {
    reco = new Reco();
    // Android répète les phrases en mode continu : on y relance l'écoute phrase par phrase.
    reco.lang = 'fr-FR'; reco.interimResults = true; reco.continuous = !/Android/.test(navigator.userAgent);
    debut = Date.now();
    let moi = reco;
    reco.onresult = e => {
      if (moi !== reco) return;
      let enCours = '';
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const r = e.results[i];
        if (r.isFinal && r[0].confidence === 0 && /Android/.test(navigator.userAgent)) continue;
        if (r.isFinal) inserer(r[0].transcript); else enCours += r[0].transcript;
      }
      if (actif) dire(enCours || 'Je t’écoute…');
    };
    reco.onerror = e => {
      const m = {
        'not-allowed': 'Le micro est bloqué. Clique sur l’icône à gauche de l’adresse, puis autorise le micro.',
        'service-not-allowed': 'Ce navigateur refuse la dictée. Essaie avec Chrome.',
        'audio-capture': 'Aucun micro trouvé. Branche-en un, puis réessaie.',
        'network': 'La dictée a besoin d’internet. Vérifie ta connexion.'
      }[e.error];
      if (m) arreter(m);
    };
    // Le navigateur coupe après un silence : on relance tant que l'utilisateur n'a pas arrêté.
    reco.onend = () => {
      if (moi !== reco || !actif) return;
      courts = Date.now() - debut < 1000 ? courts + 1 : 0;
      if (courts > 4) return arreter('La dictée s’est coupée. Relance-la.');
      setTimeout(() => { if (actif) lancer(); }, 200);
    };
    try { reco.start(); } catch { arreter('La dictée n’a pas démarré. Réessaie.'); }
  }

  function arreter(message = '') {
    actif = false;
    if (reco) try { reco.stop(); } catch {}
    btn.setAttribute('aria-pressed', 'false'); btn.lastElementChild.textContent = 'Dicter';
    dire(message);
  }

  document.addEventListener('focusin', e => {
    if (e.target.matches('main textarea, main input.ch, main .palier input')) cible = e.target;
  });
  btn.onmousedown = e => e.preventDefault(); // garde le curseur dans le texte
  btn.onclick = () => actif ? arreter() : demarrer();
  addEventListener('keydown', e => { if (e.key === 'F2') { e.preventDefault(); btn.click(); } });

  return { arreter, raccorder, inserer };
})();
