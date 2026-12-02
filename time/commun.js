/* Outils partagés par les trois pages : appels au serveur, icônes, logo, libellés. */
(function (G) {
  'use strict';
  G.esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
  // Sans corps : lecture publique. Avec corps : envoi JSON (le jeton voyage dans le corps).
  G.api = function (a, body) {
    var opt = body ? { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), cache: 'no-store' } : { cache: 'no-store' };
    return fetch('api.php?a=' + a, opt).then(function (r) {
      return r.json().catch(function () { return { err: 'Réponse illisible du serveur (' + r.status + ').' }; }).then(function (j) {
        if (!r.ok || j.err) { var e = new Error(j.err || 'Erreur ' + r.status); e.status = r.status; throw e; }
        return j;
      });
    });
  };
  var IC = {
    bureau: '<path d="M4 21V5a1 1 0 0 1 1-1h9a1 1 0 0 1 1 1v16M15 10h4a1 1 0 0 1 1 1v10M2 21h20M8 8h3M8 12h3M8 16h3"/>',
    mission: '<path d="M3 11l18-8-8 18-2-8z"/>', pause: '<path d="M8 5v14M16 5v14"/>', absent: '<circle cx="12" cy="12" r="8"/>',
    tel: '<path d="M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2z"/>',
    cafe: '<path d="M4 9h12v5a5 5 0 0 1-5 5H9a5 5 0 0 1-5-5zM16 10h2a3 3 0 0 1 0 6h-2M7 3v3M11 3v3"/>',
    midi: '<path d="M7 3v18M4 3v5a3 3 0 0 0 6 0V3M17 3c-2.5 2-2.5 7 0 9v9"/>', fin: '<rect x="6" y="6" width="12" height="12" rx="1.5"/>',
    star: '<path d="M12 3l2.7 5.6 6.1.8-4.5 4.3 1.1 6.1L12 16.9 6.6 19.8l1.1-6.1L3.2 9.4l6.1-.8z"/>'
  };
  G.ic = function (n) { return '<svg class="ic" viewBox="0 0 24 24" aria-hidden="true">' + IC[n] + '</svg>'; };
  // Logo sans fond : lettres GIOT rouges + chat animé. Toucher le chat ouvre l'administration (protégée par mot de passe).
G.NOM = 'GIOTimePRO';
  // Version de l'application. À chaque publication : changer G.VERSION, version.txt et les ?v= des quatre pages.
  // L'iPhone garde les pages en cache, même après fermeture de l'application installée sur l'écran d'accueil. Au lancement,
  // au retour au premier plan et toutes les dix minutes, la page compare donc sa version à version.txt et, si elle diffère,
  // se recharge à une adresse neuve (jamais en cache). Une seule tentative par version et par session : pas de boucle.
  // Rien ne se recharge pendant une saisie (feuille ouverte ou champ actif) ; les pointages sont déjà gardés sur l'appareil.
  G.VERSION = '24';
  (function () {
    var dernier = 0;
    function verifier() {
      var t = Date.now();
      if (t - dernier < 60000) return;
      dernier = t;
      fetch('version.txt?t=' + t, { cache: 'no-store' }).then(function (r) { return r.ok ? r.text() : ''; }).then(function (v) {
        v = String(v).trim();
        if (!/^[0-9A-Za-z._-]{1,20}$/.test(v) || v === G.VERSION) return;
        var actif = document.activeElement ? document.activeElement.tagName : '';
        var saisi = Array.prototype.some.call(document.querySelectorAll('input, textarea'), function (x) { return x.type === 'checkbox' || x.type === 'radio' ? x.checked !== x.defaultChecked : x.value !== x.defaultValue; });
        if (document.querySelector('.sheet') || /^(INPUT|TEXTAREA|SELECT)$/.test(actif) || saisi) { dernier = 0; return; }
        try { if (sessionStorage.getItem('gtp-maj') === v) return; sessionStorage.setItem('gtp-maj', v); } catch (e) { return; }
        var u = new URL(location.href);
        u.searchParams.set('v', v + '-' + t.toString(36));
        location.replace(u.toString());
      }).catch(function () { });
    }
    verifier();
    document.addEventListener('visibilitychange', function () { if (!document.hidden) verifier(); });
    setInterval(verifier, 600000);
  })();
  G.LOGO = '<span class="logo"><span class="mq" role="img" aria-label="GIOTimePRO"></span>' +
    '<a class="chat" href="admin.html" aria-label="Administration"><img src="chat.png?v=12" alt="" width="76" height="82"></a></span>';
  // Aide : modes d'emploi, règles du travail et confidentialité, quatre PDF tenus à jour dans le dépôt (sources dans .manuels/). build.py écrit aussi leurs pages en images dans aide/ :
  // aide.html les affiche avec un bouton de retour, parce qu'un PDF ouvert directement enferme l'utilisateur dans l'application
  // installée sur l'écran d'accueil de l'iPhone (pas de bouton « précédent »). À chaque nouvelle version : changer v et le nombre de pages.
  G.MANUELS = { v: '2026-11-30c', docs: {
    nuls: { titre: 'GIOTimePRO pour les nuls', court: 'Pour les nuls', pdf: 'giotimepro-pour-les-nuls.pdf', pages: 1 },
    detail: { titre: 'Mode d’emploi détaillé', court: 'Mode d’emploi détaillé', pdf: 'giotimepro-mode-emploi.pdf', pages: 11 },
    regles: { titre: 'Règles du travail en Suisse', court: 'Règles du travail', pdf: 'giotimepro-regles-travail.pdf', pages: 3 },
    conf: { titre: 'Confidentialité et données', court: 'Confidentialité', pdf: 'giotimepro-confidentialite.pdf', pages: 1 }
  } };
  G.aide = function (cls) {
    return Object.keys(G.MANUELS.docs).map(function (k) { return '<a class="' + cls + '" href="aide.html?d=' + k + '">' + G.MANUELS.docs[k].titre + '</a>'; }).join('');
  };
  G.LIB = { bureau: 'Au bureau', mission: 'En déplacement', pause: 'En pause', absent: 'Absent' };
})(window);
