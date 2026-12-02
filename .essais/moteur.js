// Essais du moteur : midi obligatoire entre 11 h et 14 h 30, pauses comptées, retenue dans l'export, minutes entières.
// Usage : cd .essais && node moteur.js
require('../time/engine.js'); require('../time/xlsx.js');
const E = globalThis.Engine, assert = require('assert'), fs = require('fs');
let n = 0;
const T = (d, hm) => E.atTime(d, hm);
function evs(list) { return list.map((e, i) => Object.assign({ id: 'ev' + (++n), pid: 'p1', seq: i + 1, rev: 0 }, e)); }
const W = (d, hm, c) => ({ ts: T(d, hm), t: 'travail', d: c || 'c1', lieu: 'bureau' });
const M = (d, hm) => ({ ts: T(d, hm), t: 'pause', cat: 'midi', motif: 'Midi' });
const P = (d, hm) => ({ ts: T(d, hm), t: 'pause', cat: 'pause', motif: 'Pause' });
const F = (d, hm) => ({ ts: T(d, hm), t: 'fin' });
const R = { min: 60, exMin: 0, payees: 30 }, FIN = T('2026-12-31', '23:00');
const bj = (l, r) => E.bilanJours(evs(l), FIN, r || R);
const min = ms => Math.round(ms / 60000);
const D = '2026-12-01'; // mardi
let r;
// 1. midi de 60 : rien
r = bj([W(D, '08:00'), M(D, '12:00'), W(D, '13:00'), F(D, '17:00')]); assert.equal(r.length, 1); assert.equal(r[0].kind, 'ok'); assert.equal(r[0].manque, 0); assert.equal(min(r[0].retenu), 480);
// 2. midi de 40 : 20 retenues
r = bj([W(D, '08:00'), M(D, '12:00'), W(D, '12:40'), F(D, '17:00')]); assert.equal(r[0].kind, 'retenue'); assert.equal(min(r[0].manque), 20); assert.equal(min(r[0].pris), 40); assert.equal(min(r[0].retenu), 500 - 20);
// 3. aucune pause, 8 h – 17 h : 60 retenues
r = bj([W(D, '08:00'), F(D, '17:00')]); assert.equal(min(r[0].manque), 60); assert.equal(r[0].pris, 0);
// 4. matin seul (7 h – 13 h 45) et 5. après-midi seul : midi non exigé
assert.equal(bj([W(D, '07:00'), F(D, '13:45')])[0].kind, 'libre');
assert.equal(bj([W(D, '12:30'), F(D, '18:00')])[0].kind, 'libre');
// 6. bouton Pause utilisé à midi pendant 65 min : c'est le midi, il n'est pas compté comme travail
r = bj([W(D, '08:00'), P(D, '12:00'), W(D, '13:05'), F(D, '17:00')]); assert.equal(r[0].kind, 'ok'); assert.equal(r[0].payee, 0);
// 7. fin de journée à midi puis reprise 60 min plus tard : compte
assert.equal(bj([W(D, '08:00'), F(D, '12:00'), W(D, '13:00'), F(D, '17:00')])[0].kind, 'ok');
// 8. midi 10 min puis fin (oubli), reprise à 13 h : l'interruption entière compte (60)
assert.equal(bj([W(D, '08:00'), M(D, '12:00'), F(D, '12:10'), W(D, '13:00'), F(D, '17:00')])[0].kind, 'ok');
// 9. pause de 15 min à 9 h 30 (comptée comme travail) et midi de 30 : 30 retenues
r = bj([W(D, '08:00'), P(D, '09:30'), W(D, '09:45'), M(D, '12:00'), W(D, '12:30'), F(D, '17:00')]); assert.equal(min(r[0].manque), 30); assert.equal(min(r[0].payee), 15);
assert.equal(min(r[0].travail), 495); assert.equal(min(r[0].retenu), 495 + 15 - 30);
// 10. PLAGE 11 h – 14 h 30 : un midi de 14 h à 15 h ne compte que pour 30 min ; un midi à 15 h 30 ne compte pas
r = bj([W(D, '08:00'), M(D, '14:00'), W(D, '15:00'), F(D, '18:00')]); assert.equal(min(r[0].pris), 30); assert.equal(min(r[0].manque), 30);
r = bj([W(D, '08:00'), M(D, '15:30'), W(D, '16:30'), F(D, '18:00')]); assert.equal(r[0].pris, 0); assert.equal(min(r[0].manque), 60);
r = bj([W(D, '08:00'), M(D, '10:30'), W(D, '11:45'), F(D, '17:00')]); assert.equal(min(r[0].pris), 45); // 10 h 30 – 11 h 45 : 45 min dans la plage
r = bj([W(D, '08:00'), M(D, '13:30'), W(D, '14:30'), F(D, '17:00')]); assert.equal(r[0].kind, 'ok');   // 13 h 30 – 14 h 30 : juste dans la plage
// 11. changement de centre sans interruption : pas une pause
r = bj([W(D, '08:00'), W(D, '10:00', 'c2'), M(D, '12:00'), W(D, '12:45', 'c2'), F(D, '17:00')]); assert.equal(min(r[0].manque), 15);
// 12. exception hebdomadaire : un midi de 40 par semaine passe, le deuxième est retenu, moins de 30 est retenu
const sem = [W('2026-12-01', '08:00'), M('2026-12-01', '12:00'), W('2026-12-01', '12:40'), F('2026-12-01', '17:00'),
             W('2026-12-02', '08:00'), M('2026-12-02', '12:00'), W('2026-12-02', '12:45'), F('2026-12-02', '17:00'),
             W('2026-12-07', '08:00'), M('2026-12-07', '12:00'), W('2026-12-07', '12:20'), F('2026-12-07', '17:00'),
             W('2026-12-08', '08:00'), M('2026-12-08', '12:00'), W('2026-12-08', '12:35'), F('2026-12-08', '17:00')];
r = bj(sem, { min: 60, exMin: 30 });
assert.deepEqual(r.map(x => x.kind), ['exception', 'retenue', 'retenue', 'exception']); assert.deepEqual(r.map(x => min(x.manque)), [0, 15, 40, 0]);
// 13. date de début : midi non exigé avant
r = bj(sem, { min: 60, exMin: 0, depuis: '2026-12-07' }); assert.deepEqual(r.map(x => x.kind), ['libre', 'libre', 'retenue', 'retenue']);
// 14. journée en cours, en pause de midi depuis 20 min : rien d'exigé tant qu'on n'a pas retravaillé après 14 h
assert.equal(E.bilanJours(evs([W(D, '08:00'), M(D, '12:00')]), T(D, '12:20'), R)[0].kind, 'libre');
// 15. travail sans pause, il est 14 h 30 : 60 retenues, provisoire
r = E.bilanJours(evs([W(D, '08:00')]), T(D, '14:30'), R); assert.equal(min(r[0].manque), 60); assert.equal(r[0].open, true);
// 16. midi commencé à 14 h 10, encore en cours à 15 h 15 : seules 20 min (14 h 10 – 14 h 30) comptent
r = E.bilanJours(evs([W(D, '08:00'), W(D, '14:05'), M(D, '14:10')]), T(D, '15:15'), R); assert.equal(min(r[0].pris), 20); assert.equal(min(r[0].manque), 40);
// 17. horaires libres : 9–11 puis 15–18, grande coupure : ok ; soirée 20 h – 2 h : midi non exigé
assert.equal(bj([W(D, '09:00'), F(D, '11:00'), W(D, '15:00'), F(D, '18:00')])[0].kind, 'ok');
assert.deepEqual(bj([W(D, '20:00'), F('2026-12-02', '02:00')]).map(x => x.kind), ['libre', 'libre']);
// 18. règle du midi à 0 : coupée
assert.equal(bj([W(D, '08:00'), F(D, '17:00')], { min: 0 })[0].kind, 'libre');
// 19. PAUSES COMPTÉES : 30 min pour une journée entière, 15 pour une demi-journée ; deux pauses de 15 min comptent (30) ; 20 + 25 min : plafond de 30 ; plafond à 0 : rien ; le midi ne compte jamais
r = bj([W(D, '08:00'), P(D, '09:30'), W(D, '09:45'), M(D, '12:00'), W(D, '13:00'), P(D, '15:30'), W(D, '15:45'), F(D, '17:00')]);
assert.equal(min(r[0].payee), 30); assert.equal(min(r[0].travail), 450); assert.equal(min(r[0].retenu), 480); assert.equal(min(r[0].pauses), 90);
r = bj([W(D, '08:00'), P(D, '09:30'), W(D, '09:50'), M(D, '12:00'), W(D, '13:00'), P(D, '15:30'), W(D, '15:55'), F(D, '17:00')]); assert.equal(min(r[0].payee), 30);
r = bj([W(D, '08:00'), P(D, '09:30'), W(D, '09:45'), F(D, '12:00')], { min: 60, payees: 0 }); assert.equal(r[0].payee, 0);
r = bj([W(D, '07:00'), P(D, '09:30'), W(D, '09:45'), F(D, '12:00')]); assert.equal(r[0].kind, 'libre'); assert.equal(min(r[0].payee), 15); // demi-journée : la pause compte
// pause de 10 min à 11 h 15 puis vrai midi 12 h – 13 h : la petite pause est comptée, le midi non
r = bj([W(D, '08:00'), P(D, '11:15'), W(D, '11:25'), M(D, '12:00'), W(D, '13:00'), F(D, '17:00')]); assert.equal(r[0].kind, 'ok'); assert.equal(min(r[0].payee), 10);
console.log('bilanJours : 19 séries passées');

// Classeur
const people = [{ id: 'p1', prenom: 'Anna', nom: 'Exemple', socs: ['gi'], midi: true, actif: true }, { id: 'p2', prenom: 'Marc', nom: 'Modèle', socs: ['gi'], midi: false, actif: true }];
const dossiers = { c1: { id: 'c1', nom: 'Travail courant', code: '', soc: 'gi', commun: true, defaut: true, actif: true }, c2: { id: 'c2', nom: 'RUE DU LAC 12 - NYON', code: 'LAC12', soc: 'gi', actif: true } };
const data = { p1: evs(sem.concat([W('2026-12-09', '08:00'), P('2026-12-09', '10:00'), W('2026-12-09', '10:15'), M('2026-12-09', '12:00'), W('2026-12-09', '13:00'), F('2026-12-09', '17:00')])).map(e => Object.assign(e, { pid: 'p1' })),
               p2: evs([W(D, '08:00'), P(D, '10:00'), W(D, '10:20'), F(D, '17:00')]).map(e => Object.assign(e, { pid: 'p2' })) };
const wb = E.workbook({ people, dossiers, socs: { gi: { nom: 'GIOT Immobilier SA' } }, evs: pid => data[pid], absences: [], regles: { midiMin: 60, midiEx: 30, midiDepuis: '', pausesPayees: 30 } }, { from: '2026-12-01', to: '2026-12-31', pid: '', soc: '' }, FIN);
const det = wb.sheets[0].rows, ret = det.filter(r => r[8] && r[8].v === 'Retenue midi'), pay = det.filter(r => r[8] && r[8].v === 'Pauses comptées');
assert.equal(ret.length, 2); assert.deepEqual(ret.map(r => r[10].v), [-15, -40]); assert.deepEqual(ret.map(r => r[9].v), ['−0:15', '−0:40']); assert.equal(det[1][11], 'Terminée');
assert.equal(min(wb.totals.retenues), 55);
assert.deepEqual(pay.map(r => [r[2], r[10].v]), [['Marc Modèle', 20], ['Anna Exemple', 15]]); assert.equal(min(wb.totals.payees), 35); // Marc : journée entière, pause de 20 min sur un droit de 30
// Marc (dispensé du midi) : aucune retenue malgré une journée sans midi, mais sa pause compte
assert.equal(det.filter(r => r[2] === 'Marc Modèle' && r[8] && r[8].v === 'Retenue midi').length, 0);
const pc = wb.sheets[2].rows; console.log(pc.map(r => r.map(c => c && typeof c === 'object' ? (typeof c.v === 'number' && c.v < 5 ? E.dur(c.v * E.DAY) : c.v) : c).join(' | ')).join('\n'));
assert.equal(Math.round(wb.totals.detailTravail / 60000), Math.round(wb.totals.parCollab / 60000));
fs.writeFileSync('/tmp/essai-giotimepro.xlsx', globalThis.XlsxLite.build(wb.sheets));
console.log('classeur écrit,', det.length - 1, 'lignes');

// Secondes : 08:00:59 – 09:26:10 se lit 08:00 – 09:26, soit 1:26 et 86 minutes entières
{
  const t0 = T(D, '08:00') + 59000, t1 = T(D, '09:26') + 10000, t2 = T(D, '09:26') + 40000;
  const ev = [{ id: 'sec001', pid: 'p9', ts: t0, t: 'travail', d: 'c1', lieu: 'bureau', seq: 1, rev: 0 }, { id: 'sec002', pid: 'p9', ts: t1, t: 'travail', d: 'c2', lieu: 'bureau', seq: 2, rev: 0 }, { id: 'sec003', pid: 'p9', ts: t2, t: 'fin', seq: 3, rev: 0 }];
  const w2 = E.workbook({ people: [{ id: 'p9', prenom: 'Sec', nom: 'Onde', socs: ['gi'], midi: true }], dossiers, socs: { gi: { nom: 'GIOT Immobilier SA' } }, evs: () => ev, absences: [], regles: { midiMin: 60 } }, { from: D, to: D }, FIN);
  const rows = w2.sheets[0].rows.slice(1);
  assert.equal(rows.length, 1, 'la plage de 30 secondes dans la même minute ne sort pas');
  assert.equal(rows[0][10].v, 86); assert.equal(rows[0][10].s, 9); assert.equal(rows[0][9].s, 8); assert.equal(Math.round(rows[0][9].v * 1440 * 1000) / 1000, 86);
  // midi de 12:00:30 à 13:00:10 : 60 minutes à l'affichage, donc aucune retenue
  r = E.bilanJours([{ id: 'm1', ts: T(D, '08:00'), t: 'travail', d: 'c1' }, { id: 'm2', ts: T(D, '12:00') + 30000, t: 'pause', cat: 'midi' }, { id: 'm3', ts: T(D, '13:00') + 10000, t: 'travail', d: 'c1' }, { id: 'm4', ts: T(D, '17:00'), t: 'fin' }], FIN, R);
  assert.equal(r[0].kind, 'ok');
  console.log('minutes entières : passé');
}

// Pointages de moins de 20 secondes : ignorés
{
  const S = (hm, s) => T(D, hm) + s * 1000, k = (ts, o) => Object.assign({ id: 'k' + ts, pid: 'p1', ts, seq: 0, rev: 0 }, o);
  const tr = (ts, d, lieu) => k(ts, { t: 'travail', d, lieu: lieu || 'bureau' });
  // 08:00:08 centre par défaut, 08:00:15 le bon chantier (7 s plus tard), 08:30:00 un autre effleuré 18 s, puis retour, pause par erreur 5 s
  const ev = [tr(S('08:00', 8), 'c1'), tr(S('08:00', 15), 'c2'), tr(S('08:30', 0), 'c1'), tr(S('08:30', 18), 'c2'),
              k(S('09:00', 0), { t: 'pause', cat: 'pause' }), tr(S('09:00', 5), 'c2'), k(S('12:00', 0), { t: 'fin' })];
  const seg = E.segments(ev, FIN);
  assert.deepEqual(seg.map(x => [x.d, E.hhmm(x.start), E.hhmm(x.end)]), [['c2', '08:00', '08:30'], ['c2', '08:30', '09:00'], ['c2', '09:00', '12:00']]);
  assert.equal(E.sessions(ev).length, 1); assert.equal(E.sessions(ev)[0].d, 'c2');
  // exactement 20 secondes : le pointage compte ; le dernier pointage compte toujours
  assert.equal(E.retenus([tr(S('08:00', 0), 'c1'), tr(S('08:00', 20), 'c2')]).length, 2); assert.equal(E.retenus([tr(S('08:00', 0), 'c1'), tr(S('08:00', 19), 'c2')]).length, 1);
  assert.equal(E.retenus([tr(S('08:00', 0), 'c1')]).length, 1);
  assert.equal(E.statusOf(ev.slice(0, 2)).d, 'c2');
  console.log('pointages de moins de 20 secondes : passé');
}

// Fin de journée oubliée, journée à vérifier, bouton Privé (30 novembre 2026)
{
  let q = 0;
  const k = o => Object.assign({ id: 'o' + (++q), pid: 'p7', seq: q, rev: 0 }, o);
  const A = '2026-11-24', B = '2026-11-25', C = '2026-11-26', V = '2026-11-27', L = '2026-11-30'; // mardi, mercredi, jeudi, vendredi, lundi
  const dos = Object.assign({ c3: { id: 'c3', nom: 'Véhicules', code: '', soc: 'gi', commun: true, actif: true } }, dossiers);
  const m = ev => ({ people: [{ id: 'p7', prenom: 'Paul', nom: 'Partiel', socs: ['gi'], midi: true }], dossiers: dos, socs: { gi: { nom: 'GIOT Immobilier SA' } }, evs: () => ev, absences: [], regles: { midiMin: 60, midiEx: 30, midiDepuis: C, pausesPayees: 30 } });
  const NOW = T(L, '10:54'), per = { from: '2026-11-01', to: '2026-11-30' };
  // Temps partiel, relevé réel anonymisé : mardi sans fin de journée (fermé mercredi 06:58), jeudi matin puis « Véhicules » touché à 12:06 au lieu de la fin (fermé vendredi 08:05)
  const brut = [k(W(A, '08:00')), k(F(B, '06:58')), k(W(B, '08:00', 'c2')), k(W(B, '08:08')), k(F(B, '12:02')),
                k(W(C, '07:43')), k(W(C, '12:06', 'c3')), k(F(V, '08:05')), k(W(L, '07:51'))];
  // 1. oubli : détecté tant que le dernier pointage n'est pas une fin et date de plus de 11 h
  assert.equal(E.oubli(brut.slice(0, 1), T(A, '18:59')), null);                       // 10 h 59 : rien
  assert.deepEqual(E.oubli(brut.slice(0, 1), T(A, '19:01')), { t: 'travail', since: T(A, '08:00'), d: 'c1' });
  assert.equal(E.oubli(brut.slice(0, 2), NOW), null);                                 // fin pointée : rien
  assert.equal(E.oubli(brut, NOW), null);                                             // journée en cours depuis 3 h : rien
  assert.equal(E.oubli([k(W(A, '08:00')), k(M(A, '12:00'))], T(B, '07:00')).t, 'pause'); // reprise oubliée
  assert.equal(E.oubli([], NOW), null);
  // 2. journée à vérifier : aucune retenue de midi, remarque dans la feuille Par collaborateur
  let b = E.bilanJours(brut, NOW, { min: 60, exMin: 30, depuis: C, payees: 30 });
  assert.deepEqual(b.map(j => [j.date, j.averifier, min(j.manque)]), [[A, true, 0], [B, true, 0], [C, true, 0], [V, true, 0], [L, false, 0]]);
  let w = E.workbook(m(brut), per, NOW);
  assert.equal(w.sheets[0].rows.filter(r => r[8] && r[8].v === 'Retenue midi').length, 0, 'plus de retenue sur une journée à vérifier');
  assert.equal(min(w.totals.retenues), 0);
  assert.equal(w.sheets[0].rows.filter(r => r[11] === 'À vérifier').length, 4);
  assert.equal(w.sheets[2].rows.filter(r => /^À vérifier/.test(r[8])).length, 4);
  // 3. l'employé indique l'heure réelle à la réouverture (fin datée de l'heure réelle, avec historique) : tout rentre dans l'ordre
  const fin = (d, hm, saisie) => k({ ts: T(d, hm), t: 'fin', hist: [{ old: saisie, neu: T(d, hm), at: saisie, motif: 'Fin de journée oubliée' }] });
  const juste = [k(W(A, '08:00')), fin(A, '16:30', T(B, '06:58')), k(W(B, '08:00', 'c2')), k(W(B, '08:08')), k(F(B, '12:02')),
                 k(W(C, '07:43')), fin(C, '12:06', T(V, '08:05')), k(W(L, '07:51'))];
  b = E.bilanJours(juste, NOW, { min: 60, exMin: 30, depuis: C, payees: 30 });
  assert.deepEqual(b.map(j => [j.date, j.averifier, j.kind, min(j.travail)]), [[A, false, 'libre', 510], [B, false, 'libre', 242], [C, false, 'libre', 263], [L, false, 'libre', 183]]);
  w = E.workbook(m(juste), per, NOW);
  const dl = w.sheets[0].rows.slice(1);
  assert.equal(dl.filter(r => r[11] === 'À vérifier').length, 0);
  assert.equal(dl.filter(r => r[12] === 'Oui').length, 2, 'les deux fins indiquées après coup portent « Corrigé : Oui »');
  assert.equal(min(w.totals.parCollab), 510 + 242 + 263 + 183);
  // la règle du midi s'applique de nouveau dès que l'heure est corrigée : journée entière sans midi, 60 min retenues
  b = E.bilanJours(juste, NOW, { min: 60, exMin: 0, payees: 30 });
  assert.deepEqual([b[0].kind, min(b[0].manque), min(b[0].retenu)], ['retenue', 60, 450]);
  // 4. bouton Privé : même mécanique qu'une pause (comptée dans le plafond), mais écrit « Privé » dans l'export ; l'ancien « Appel privé » aussi
  const pv = [k(W(A, '08:00')), k({ ts: T(A, '09:00'), t: 'pause', cat: 'pause', motif: 'Privé' }), k(W(A, '09:10')), k({ ts: T(A, '10:00'), t: 'pause', cat: 'pause', motif: 'Appel privé' }), k(W(A, '10:05')),
              k(P(A, '10:30')), k(W(A, '10:45')), k(F(A, '12:00'))];
  w = E.workbook(m(pv), per, NOW);
  assert.deepEqual(w.sheets[0].rows.slice(1).map(r => typeof r[8] === 'string' ? r[8] : r[8].v), ['Travail', 'Privé', 'Travail', 'Privé', 'Travail', 'Pause', 'Travail', 'Pauses comptées']);
  assert.equal(min(E.bilanJours(pv, NOW, { min: 60, payees: 30 })[0].payee), 15); // le temps Privé n'est jamais compté : seule la pause de 15 min l'est
  // 5. droit aux pauses : 15 min pour une demi-journée travaillée, 30 min pour une journée entière, à prendre quand on veut ; le reste est décompté
  const pj = l => min(E.bilanJours(l.map(k), NOW, { min: 60, payees: 30 })[0].payee);
  assert.equal(pj([W(A, '08:00'), P(A, '09:30'), W(A, '09:55'), F(A, '12:00')]), 15);                                              // 25 min le matin : 15
  assert.equal(pj([W(A, '08:00'), P(A, '09:00'), W(A, '09:10'), P(A, '10:30'), W(A, '10:40'), F(A, '12:00')]), 15);             // 10 + 10 le matin : 15
  assert.equal(pj([W(A, '08:00'), P(A, '09:30'), W(A, '09:55'), M(A, '12:00'), W(A, '13:00'), F(A, '17:00')]), 25);             // journée entière, 25 min d'un coup le matin : 25 (droit de 30)
  assert.equal(pj([W(A, '08:00'), P(A, '09:30'), W(A, '09:40'), M(A, '12:00'), W(A, '13:00'), P(A, '15:00'), W(A, '15:20'), F(A, '17:00')]), 30); // journée entière, 10 + 20 : 30
  assert.equal(pj([W(A, '08:00'), P(A, '09:30'), W(A, '10:10'), M(A, '12:00'), W(A, '13:00'), F(A, '17:00')]), 30);             // journée entière, 40 min : 30, le reste décompté
  assert.equal(pj([W(A, '13:00'), P(A, '15:00'), W(A, '15:20'), F(A, '17:30')]), 15);                                              // après-midi seul, 20 min : 15
  assert.equal(pj([W(A, '08:00'), k({ ts: T(A, '09:30'), t: 'pause', cat: 'pause', motif: 'Privé' }), W(A, '09:45'), F(A, '12:00')]), 0); // privé seul : rien
  assert.equal(min(E.bilanJours([W(A, '08:00'), P(A, '09:30'), W(A, '09:45'), F(A, '12:00')].map(k), NOW, { min: 60, payees: 0 })[0].payee), 0);
  assert.equal(E.estPrive({ t: 'pause', cat: 'midi', motif: 'Privé' }), false);
  console.log('fin de journée oubliée, journée à vérifier, Privé : passé');
}

// ---------- correction d'une heure quand un passage ignoré (moins de 20 s) précède l'écriture ----------
{
  const J = '2026-12-02', NOW = T(J, '14:50'), S = 1000;
  // 14:11:02 « Reprendre » sur c1, puis 14:11:09 le bon centre c2 : seul c2 est retenu. Le repas commencé à 12:41 a fini à 13:10 en réalité.
  const l = [W(J, '08:04', 'c1'), M(J, '12:41'), Object.assign(W(J, '14:11', 'c1'), { ts: T(J, '14:11') + 2 * S }), Object.assign(W(J, '14:11', 'c2'), { ts: T(J, '14:11') + 9 * S })]
    .map((e, i) => Object.assign({ id: 'cm' + i, pid: 'p1', seq: i + 1, rev: 0 }, e));
  assert.deepEqual(E.retenus(l).map(e => e.id), ['cm0', 'cm1', 'cm3']);
  let c = E.canMove(l, 'cm3', T(J, '13:10'), NOW);
  assert.equal(c.ok, true, 'le passage ignoré de 14:11 ne bloque plus la correction vers 13:10');
  assert.deepEqual(c.avec, [{ id: 'cm2', ts: T(J, '13:10') - 7 * S }]);
  // application comme dans app.js : le passage suit, reste ignoré, et le repas devient 12:41 – 13:10
  const ap = l.map(e => Object.assign({}, e)); ap[3].ts = T(J, '13:10'); c.avec.forEach(m => { ap.find(e => e.id === m.id).ts = m.ts; });
  assert.deepEqual(E.retenus(ap).map(e => [e.id, E.hhmm(e.ts)]), [['cm0', '08:04'], ['cm1', '12:41'], ['cm3', '13:10']]);
  const pz = E.piecesMin(ap, NOW).filter(p => p.t !== 'travail');
  assert.equal(pz.length, 1); assert.equal(min(pz[0].end - pz[0].start), 29);
  // vers plus tard aussi : le passage ne refait pas surface à 14:11
  c = E.canMove(l, 'cm3', T(J, '14:30'), NOW); assert.equal(c.ok, true);
  const ap2 = l.map(e => Object.assign({}, e)); ap2[3].ts = T(J, '14:30'); c.avec.forEach(m => { ap2.find(e => e.id === m.id).ts = m.ts; });
  assert.deepEqual(E.retenus(ap2).map(e => e.id), ['cm0', 'cm1', 'cm3']);
  // bornes : pas avant le début du repas, pas à moins de 20 s de lui, pas dans le futur
  assert.equal(E.canMove(l, 'cm3', T(J, '12:41'), NOW).ok, false);
  assert.equal(E.canMove(l, 'cm3', T(J, '12:30'), NOW).ok, false);
  assert.match(E.canMove(l, 'cm3', T(J, '12:41') + 25 * S, NOW).err, /trop près/);   // le passage arriverait 18 s après le début du repas
  assert.equal(E.canMove(l, 'cm3', T(J, '12:42'), NOW).ok, true);
  assert.equal(E.canMove(l, 'cm3', T(J, '15:00'), NOW).ok, false);
  // sans passage ignoré : comportement inchangé, `avec` vide ; une écriture du milieu reste entre ses voisines
  const s2 = [W(J, '08:00'), M(J, '12:00'), W(J, '13:00'), F(J, '14:00')].map((e, i) => Object.assign({ id: 's' + i, pid: 'p1', seq: i + 1, rev: 0 }, e));
  assert.deepEqual(E.canMove(s2, 's2', T(J, '12:45'), NOW), { ok: true, avec: [] });
  assert.equal(E.canMove(s2, 's2', T(J, '11:59'), NOW).ok, false);
  assert.equal(E.canMove(s2, 's2', T(J, '14:00'), NOW).ok, false);
  assert.match(E.canMove(s2, 's2', T(J, '14:00') - 10 * S, NOW).err, /trop près/);
  console.log('correction d’heure avec passage ignoré : passé');
}
