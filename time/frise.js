/* Frise des états (administration uniquement) : une ligne en escalier par collaborateur, de gauche à droite sur les
   derniers jours pointés, entre « Hors travail » en bas et « Travail » en haut. Les lignes sont décalées de quelques
   pixels pour ne pas se recouvrir. Une plage « à vérifier » (plus de 11 h sans pointage) est tracée en pointillé.
   Les données sont celles de l'export (`api.php?a=export`), donc réservées à la session d'administration. */
(function (G) {
  'use strict';
  var E = G.Engine, esc = G.esc;
  // Du bas vers le haut de la frise.
  var ETATS = [['hors', 'Hors travail'], ['prive', 'Privé'], ['pause', 'Pause'], ['repas', 'Repas'], ['travail', 'Travail']];
  var NOM = {}; ETATS.forEach(function (e) { NOM[e[0]] = e[1]; });
  var FEN = { jour: [360, 1260], tout: [0, 1440] };
  var LANE = 4, HEAD = 26, FOOT = 22, LEFT = 88, GAP = 14, MIN_DAY = 230, MIN = 60000, JOURS = 7, NC = 8;
  var WD = ['dim.', 'lun.', 'mar.', 'mer.', 'jeu.', 'ven.', 'sam.'];
  function pad(n) { return (n < 10 ? '0' : '') + n; }
  function hm(t) { t = Math.round(t); return Math.floor(t / 60) + ' h ' + pad(t % 60); }
  function jourTxt(iso, long) {
    var p = iso.split('-').map(Number), wd = WD[new Date(Date.UTC(p[0], p[1] - 1, p[2])).getUTCDay()];
    return long ? wd + ' ' + pad(p[2]) + '.' + pad(p[1]) : wd + ' ' + p[2];
  }
  function coul(i) { return 'var(--fz' + (i % NC + 1) + ')'; }

  /* Modèle : par personne et par jour, les plages pointées en minutes depuis minuit. */
  function modele(r, depuis, now) {
    var today = E.dayKey(now), gens = [], jours = {}, ds = {};
    (r.dossiers || []).forEach(function (d) { ds[d.id] = d.nom; });
    (r.employes || []).slice().sort(function (a, b) { return (a.prenom + ' ' + a.nom).localeCompare(b.prenom + ' ' + b.nom, 'fr'); }).forEach(function (p) {
      var evs = (r.events && r.events[p.id]) || [], longs = {}, parJour = {}, n = 0;
      if (!evs.length) return;
      E.segments(evs, now).forEach(function (g) { if (g.end - g.start > E.LONG) longs[g.evId] = true; });
      E.pieces(evs, now).forEach(function (x) {
        if (x.date < depuis || x.date > today) return;
        var m0 = E.atTime(x.date, '00:00'), a = Math.max(0, (x.start - m0) / MIN), b = Math.min(1440, (x.end - m0) / MIN);
        if (b <= a) return;
        (parJour[x.date] = parJour[x.date] || []).push({
          a: a, b: b, etat: x.t === 'travail' ? 'travail' : x.cat === 'midi' ? 'repas' : E.estPrive(x) ? 'prive' : 'pause',
          check: !!longs[x.evId], lieu: x.lieu, centre: x.d ? ds[x.d] || '' : ''
        });
        jours[x.date] = true; n++;
      });
      if (n) gens.push({ id: p.id, nom: p.prenom + ' ' + p.nom, prenom: p.prenom, parJour: parJour });
    });
    gens.forEach(function (g, i) {
      g.i = i;
      g.court = gens.filter(function (o) { return o.prenom === g.prenom; }).length === 1 ? g.prenom : g.nom;
    });
    var liste = Object.keys(jours).sort().slice(-JOURS);
    return { gens: gens, jours: liste, today: today, nowMin: (now - E.atTime(today, '00:00')) / MIN };
  }

  /* Suite continue de morceaux couvrant la fenêtre, les trous valant « hors travail ». Aujourd'hui, la ligne s'arrête à maintenant. */
  function ligne(M, g, date, w0, w1) {
    var fin = date === M.today ? Math.min(w1, Math.max(w0, M.nowMin)) : w1, out = [], t = w0;
    (g.parJour[date] || []).forEach(function (s) {
      var a = Math.max(s.a, w0), b = Math.min(s.b, fin);
      if (b <= a) return;
      if (a > t) out.push({ a: t, b: a, etat: 'hors' });
      out.push({ a: Math.max(a, t), b: b, etat: s.etat, check: s.check, lieu: s.lieu, centre: s.centre });
      t = Math.max(t, b);
    });
    if (t < fin) out.push({ a: t, b: fin, etat: 'hors' });
    return { morceaux: out, fin: fin };
  }

  function geo(M, st, largeur) {
    var f = FEN[st.fen] || FEN.jour, w0 = f[0], w1 = f[1];
    var jours = st.jour && M.jours.indexOf(st.jour) >= 0 ? [st.jour] : M.jours;
    var n = Math.max(1, M.gens.length), bande = Math.max(46, n * LANE + 16), dispo = Math.max(140, largeur - LEFT);
    var dayW = Math.max(jours.length > 1 ? MIN_DAY : 200, (dispo - GAP * (jours.length - 1) - 10) / Math.max(1, jours.length));
    var g = { w0: w0, w1: w1, jours: jours, dayW: dayW, bande: bande, plotH: ETATS.length * bande };
    g.x0 = function (di) { return di * (dayW + GAP) + 1; };
    g.x = function (di, t) { return g.x0(di) + (t - w0) / (w1 - w0) * dayW; };
    g.y = function (etat, pi) {
      var si = 0; ETATS.forEach(function (e, k) { if (e[0] === etat) si = k; });
      return HEAD + (ETATS.length - 1 - si) * bande + bande / 2 + (pi - (n - 1) / 2) * LANE;
    };
    g.largeur = jours.length * dayW + (jours.length - 1) * GAP + 10;
    g.hauteur = HEAD + g.plotH + FOOT;
    return g;
  }

  /* Repère : sans choix de l'utilisateur, il suit l'instant présent (ou la fin du dernier jour affiché). */
  function repere(M, st, g) {
    var c = st.cur && g.jours.indexOf(st.cur.date) >= 0 ? st.cur : null;
    var date = c ? c.date : g.jours[g.jours.length - 1];
    var fin = date === M.today ? Math.min(g.w1, Math.max(g.w0, M.nowMin)) : g.w1;
    var t = c ? Math.max(g.w0, Math.min(c.t, fin)) : (date === M.today ? fin : Math.min(g.w1, 720));
    return { date: date, t: t, suivi: !c && date === M.today };
  }
  function curseur(M, st, g) {
    var c = repere(M, st, g), di = g.jours.indexOf(c.date), cx = g.x(di, c.t).toFixed(1);
    var svg = '<line class="fz-rep" x1="' + cx + '" x2="' + cx + '" y1="' + (HEAD - 4) + '" y2="' + (HEAD + g.plotH) + '"/>';
    var h = '<div class="fz-quand">État de chacun, <b>' + esc(jourTxt(c.date, true)) + ' à ' + hm(c.t) + '</b>' + (c.suivi ? ' · maintenant' : '') + '</div><ul class="fz-liste">';
    M.gens.forEach(function (p) {
      if (st.caches[p.id]) return;
      var l = ligne(M, p, c.date, g.w0, g.w1).morceaux, s = null;
      l.forEach(function (m) { if (c.t >= m.a && c.t < m.b) s = m; });
      s = s || l[l.length - 1];
      if (!s) return;
      svg += '<circle class="fz-pt" cx="' + cx + '" cy="' + g.y(s.etat, p.i).toFixed(1) + '" r="4" style="fill:' + coul(p.i) + '"/>';
      var bits = [];
      if (s.etat === 'travail') { if (s.centre) bits.push(s.centre); if (s.lieu === 'mission') bits.push('en déplacement'); }
      if (s.etat !== 'hors') bits.push('depuis ' + hm(s.a));
      if (s.check) bits.push('à vérifier');
      h += '<li><span class="fz-cle" style="background:' + coul(p.i) + '"></span><span class="fz-nom">' + esc(p.court) + '</span><span class="fz-etat"><b>' + NOM[s.etat] + '</b>' +
        (bits.length ? '<span> · ' + esc(bits.join(' · ')) + '</span>' : '') + '</span></li>';
    });
    return { svg: svg, lecture: h + '</ul>' };
  }

  function vue(M, st, largeur) {
    if (!M.gens.length || !M.jours.length) return '<div class="note">Aucun pointage sur les derniers jours.</div>';
    var g = geo(M, st, largeur), h = '';
    var puce = function (act, attr, on, txt, cls) { return '<button class="fz-puce' + (cls || '') + '" data-act="' + act + '" ' + attr + ' aria-pressed="' + on + '">' + txt + '</button>'; };
    h += '<div class="fz-puces" role="group" aria-label="Jour affiché">' + puce('fz-jour', 'data-j=""', !st.jour || M.jours.indexOf(st.jour) < 0, 'Tous les jours', ' fz-j') +
      M.jours.map(function (d) { return puce('fz-jour', 'data-j="' + d + '" aria-label="' + esc(jourTxt(d, true)) + '"', st.jour === d, esc(jourTxt(d, false)), ' fz-j'); }).join('') + '</div>';
    h += '<div class="seg" role="group" aria-label="Plage horaire affichée"><button data-act="fz-fen" data-f="jour" aria-pressed="' + (st.fen !== 'tout') + '">6 h à 21 h</button><button data-act="fz-fen" data-f="tout" aria-pressed="' + (st.fen === 'tout') + '">0 h à 24 h</button></div>';
    h += '<div class="fz-puces" role="group" aria-label="Collaborateurs affichés">' + M.gens.map(function (p) {
      return puce('fz-qui', 'data-id="' + esc(p.id) + '" aria-label="' + esc(p.nom) + '"', !st.caches[p.id], '<span class="fz-cle" style="background:' + coul(p.i) + '"></span>' + esc(p.court), ' fz-q');
    }).join('') + '</div>';

    // Colonne des états, fixe à gauche.
    var ax = '<svg width="' + LEFT + '" height="' + g.hauteur + '" aria-hidden="true">';
    ETATS.forEach(function (e, si) { ax += '<text class="fz-e" x="' + (LEFT - 12) + '" text-anchor="end" y="' + (HEAD + (ETATS.length - 1 - si) * g.bande + g.bande / 2) + '" dy="0.35em">' + e[1] + '</text>'; });
    ax += '</svg>';

    var pas = g.dayW / ((g.w1 - g.w0) / 60), step = pas >= 26 ? 2 : pas >= 13 ? 4 : 6;
    var s = '<svg width="' + g.largeur.toFixed(0) + '" height="' + g.hauteur + '" role="img" aria-label="Frise des états : une ligne par collaborateur sur ' + g.jours.length + ' jour(s), entre Hors travail en bas et Travail en haut.">';
    g.jours.forEach(function (date, di) {
      var xa = g.x0(di), xb = xa + g.dayW, b, hh;
      s += '<text class="fz-j' + (date === M.today ? ' fz-auj' : '') + '" x="' + xa + '" y="14">' + esc(jourTxt(date, true)) + (date === M.today ? ' · aujourd’hui' : '') + '</text>';
      for (b = 0; b <= ETATS.length; b++) s += '<line class="' + (b === ETATS.length ? 'fz-base' : 'fz-grille') + '" x1="' + xa + '" x2="' + xb.toFixed(1) + '" y1="' + (HEAD + b * g.bande) + '" y2="' + (HEAD + b * g.bande) + '"/>';
      for (hh = Math.ceil(g.w0 / 60 / step) * step; hh * 60 <= g.w1; hh += step) {
        var tx = g.x(di, hh * 60);
        s += '<line class="fz-grille" x1="' + tx.toFixed(1) + '" x2="' + tx.toFixed(1) + '" y1="' + HEAD + '" y2="' + (HEAD + g.plotH + 4) + '"/>';
        if (tx + 30 <= xb) s += '<text x="' + (tx + 3).toFixed(1) + '" y="' + (HEAD + g.plotH + 15) + '">' + hh + ' h</text>';
      }
      M.gens.forEach(function (p) {
        if (st.caches[p.id]) return;
        var l = ligne(M, p, date, g.w0, g.w1).morceaux, plein = '', pointille = '';
        l.forEach(function (m, i) {
          var x1 = g.x(di, m.a).toFixed(1), x2 = g.x(di, m.b).toFixed(1), yy = g.y(m.etat, p.i).toFixed(1), nx = l[i + 1];
          if (m.check) pointille += 'M' + x1 + ',' + yy + 'H' + x2; else plein += 'M' + x1 + ',' + yy + 'H' + x2;
          if (nx && nx.etat !== m.etat) plein += 'M' + x2 + ',' + yy + 'V' + g.y(nx.etat, p.i).toFixed(1);
        });
        if (plein) s += '<path class="fz-l" d="' + plein + '" style="stroke:' + coul(p.i) + '"/>';
        if (pointille) s += '<path class="fz-l fz-v" d="' + pointille + '" style="stroke:' + coul(p.i) + '"/>';
      });
    });
    var c = curseur(M, st, g);
    s += '<g class="fz-cur">' + c.svg + '</g></svg>';
    h += '<div class="fz-plan"><div class="fz-axe">' + ax + '</div><div class="fz-def" tabindex="0" aria-label="Frise des états. Flèches gauche et droite : déplacer le repère de 15 minutes.">' + s + '</div></div>';
    h += '<div class="fz-lect">' + c.lecture + '</div>';
    return h;
  }

  /* Position touchée dans la frise (px depuis le bord gauche du dessin) → jour et minute, au pas de 5 minutes. */
  function viser(M, st, largeur, px) {
    var g = geo(M, st, largeur), di = Math.max(0, Math.min(g.jours.length - 1, Math.floor((px + GAP / 2) / (g.dayW + GAP))));
    var fr = Math.max(0, Math.min(1, (px - g.x0(di)) / g.dayW));
    return { date: g.jours[di], t: Math.round((g.w0 + fr * (g.w1 - g.w0)) / 5) * 5 };
  }
  /* Flèches du clavier : le repère avance ou recule de `pas` minutes, et passe d'un jour à l'autre aux bords. */
  function avancer(M, st, largeur, pas) {
    var g = geo(M, st, largeur), c = repere(M, st, g), di = g.jours.indexOf(c.date), t = c.t + pas;
    if (t > g.w1 && di < g.jours.length - 1) { di++; t = g.w0; }
    if (t < g.w0 && di > 0) { di--; t = g.w1; }
    return { date: g.jours[di], t: Math.max(g.w0, Math.min(g.w1, t)), x: g.x(di, Math.max(g.w0, Math.min(g.w1, t))) };
  }
  G.Frise = { modele: modele, vue: vue, viser: viser, avancer: avancer, curseur: function (M, st, largeur) { return curseur(M, st, geo(M, st, largeur)); }, JOURS: JOURS };
})(typeof window !== 'undefined' ? window : globalThis);
