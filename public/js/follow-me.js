// S479: Follow Me — profil zamkniety z linii (dowolny wielokat, twarz z petli) wyciagniety wzdluz prostej sciezki
// (prowadnica albo pojedyncza linia / wspolliniowy lancuch linii). Wynik = plyta poly (ten sam model co Wyciagnij).
// Minimalny, ale dzialajacy wariant: sciezka prosta i prostopadla do plaszczyzny profilu.
import * as THREE from 'three';
import * as store from './store.js';
import { t } from './i18n.js';
import * as linesMod from './lines.js';

export const FOLLOWME_MIN_PERP = 0.9; // |cos(kat miedzy sciezka a normalna profilu)| — tolerancja prostopadlosci
export const FOLLOWME_DEFAULT_LEN = 600; // mm — domyslna dlugosc przy prowadnicy, gdy nie wpisano

// Plan wyciagniecia: profil (punkty 3D) + kierunek sciezki + dlugosc → znak grubosci dla extrudeFace.
export function followMePlan(profilePts, pathDir, length) {
  const len = Number(length);
  if (!(len > 0.5)) return { ok: false, error: 'noLength' };
  if (!Array.isArray(profilePts) || profilePts.length < 3) return { ok: false, error: 'noProfile' };
  const pd = pathDir || {};
  const d = new THREE.Vector3(Number(pd.x) || 0, Number(pd.y) || 0, Number(pd.z) || 0);
  if (d.lengthSq() < 1e-9) return { ok: false, error: 'noPath' };
  d.normalize();
  const n = linesMod.faceNormal(profilePts);
  // ta sama orientacja co extrudeFace: dla poziomej twarzy dodatnia grubosc = w gore
  const dir = (Math.abs(n.y) > 0.5 && n.y < 0) ? n.clone().negate() : n.clone();
  const dot = d.dot(dir);
  if (Math.abs(dot) < FOLLOWME_MIN_PERP) return { ok: false, error: 'pathNotPerpendicular', dot: Math.round(dot * 1000) / 1000 };
  return {
    ok: true, length: len, signedLength: dot >= 0 ? len : -len,
    dot: Math.round(dot * 1000) / 1000,
    dir: { x: dir.x, y: dir.y, z: dir.z }, pathDir: { x: d.x, y: d.y, z: d.z }
  };
}

// Sciezka z linii: pojedyncza linia albo lancuch wspolliniowy (bend = pathNotStraight). Zwraca najdalsze konce A/B.
export function straightPathFromLines(lines, ids) {
  const list = (Array.isArray(ids) ? ids : []).map((id) => (lines || []).find((l) => l && l.id === id)).filter(Boolean);
  if (!list.length) return { ok: false, error: 'noPath' };
  const pts = [];
  list.forEach((l) => { if (l.a) pts.push({ x: Number(l.a.x) || 0, y: Number(l.a.y) || 0, z: Number(l.a.z) || 0 }); if (l.b) pts.push({ x: Number(l.b.x) || 0, y: Number(l.b.y) || 0, z: Number(l.b.z) || 0 }); });
  if (pts.length < 2) return { ok: false, error: 'noPath' };
  let ia = 0, ib = 1, best = -1;
  for (let i = 0; i < pts.length; i++) for (let j = i + 1; j < pts.length; j++) {
    const dx = pts[j].x - pts[i].x, dy = pts[j].y - pts[i].y, dz = pts[j].z - pts[i].z;
    const d2 = dx * dx + dy * dy + dz * dz;
    if (d2 > best) { best = d2; ia = i; ib = j; }
  }
  const A = pts[ia], B = pts[ib];
  const len = Math.sqrt(best);
  if (!(len > 0.5)) return { ok: false, error: 'noPath' };
  const dir = { x: (B.x - A.x) / len, y: (B.y - A.y) / len, z: (B.z - A.z) / len };
  const tol = Math.max(0.75, len * 0.002);
  for (const p of pts) {
    const rx = p.x - A.x, ry = p.y - A.y, rz = p.z - A.z;
    const tproj = rx * dir.x + ry * dir.y + rz * dir.z;
    const px = rx - dir.x * tproj, py = ry - dir.y * tproj, pz = rz - dir.z * tproj;
    if (Math.hypot(px, py, pz) > tol) return { ok: false, error: 'pathNotStraight' };
  }
  return { ok: true, a: A, b: B, dir, length: Math.round(len * 100) / 100, lineIds: list.map((l) => l.id) };
}

// Profil: wskazana twarz (faceId/selectedFaceId) albo jedyna twarz z linii (auto-po zamknieciu petli).
export function resolveProfileFace(profileFaceId) {
  const s = linesMod.ensureLineData(store.state);
  if (!s) return { ok: false, error: 'noProfile' };
  let faces = linesMod.facesOf(s);
  const want = profileFaceId || store.selectedFaceId;
  let face = want ? faces.find((f) => f && f.id === want) : null;
  if (!face && !want) {
    if (!faces.length && linesMod.linesOf(s).length) { try { faces = linesMod.rebuildFaces(); } catch (e) {} }
    if (faces.length === 1) face = faces[0];
  }
  if (!face || !Array.isArray(face.pts) || face.pts.length < 3) return { ok: false, error: 'noProfile' };
  if (!(linesMod.faceArea(face.pts) > linesMod.FACE_MIN_AREA)) return { ok: false, error: 'noProfile' };
  return { ok: true, face };
}

// Sciezka: prowadnica (guideId/selectedGuideId — dlugosc z opcji lub domyslna) albo linie (lineIds/selectedLineIds — dlugosc z geometrii).
export function resolveFollowMePath(opts) {
  const o = opts || {};
  const lenArg = Number(o.length);
  const hasLen = Number.isFinite(lenArg) && lenArg > 0.5;
  const guideId = o.guideId || store.selectedGuideId || ((store.selectedGuideIds || [])[0]);
  if (guideId) {
    const guide = ((store.state && store.state.guides) || []).find((g) => g && g.id === guideId);
    if (!guide || !guide.dir) return { ok: false, error: 'noPath' };
    const d = new THREE.Vector3(Number(guide.dir.x) || 0, Number(guide.dir.y) || 0, Number(guide.dir.z) || 0);
    if (d.lengthSq() < 1e-9) return { ok: false, error: 'noPath' };
    d.normalize();
    const fb = Number(o.defaultLength);
    const L = hasLen ? lenArg : (Number.isFinite(fb) && fb > 0.5 ? fb : 0);
    if (!(L > 0.5)) return { ok: false, error: 'noLength' };
    return { ok: true, source: 'guide', guideId, dir: { x: d.x, y: d.y, z: d.z }, length: L };
  }
  const ids = (Array.isArray(o.lineIds) && o.lineIds.length) ? o.lineIds : (store.selectedLineIds || []);
  if (ids.length) {
    const p = straightPathFromLines(linesMod.linesOf(store.state), ids);
    if (!p.ok) return p;
    return { ok: true, source: 'lines', lineIds: p.lineIds, dir: p.dir, length: hasLen ? lenArg : p.length, a: p.a, b: p.b };
  }
  return { ok: false, error: 'noPath' };
}

// Wykonanie Follow Me: tworzy element (plyta poly) z profilu i sciezki, z undo. Zwraca {ok, element, ...} lub {ok:false, error}.
export function runFollowMe(opts) {
  const o = opts || {};
  const pf = resolveProfileFace(o.faceId);
  if (!pf.ok) return pf;
  const path = resolveFollowMePath(o);
  if (!path.ok) return path;
  const plan = followMePlan(pf.face.pts, path.dir, path.length);
  if (!plan.ok) return plan;
  const s = linesMod.ensureLineData(store.state);
  if (!s) return { ok: false, error: 'noProfile' };
  store.pushUndo(t('followme.undo'));
  const matId = o.materialId || ((s.materials && s.materials[0] && s.materials[0].id) || undefined);
  const el = linesMod.extrudeFace(pf.face, plan.signedLength, { name: o.name || t('followme.name'), materialId: matId });
  if (!el) { try { store.cancelLastUndo(); } catch (e) {} return { ok: false, error: 'failed' }; }
  el.origin = 'followme';
  el.followMe = { profileFaceId: pf.face.id || null, pathSource: path.source, guideId: path.guideId || null, lineIds: path.lineIds || [], length: path.length, dir: plan.pathDir };
  return { ok: true, element: el, faceId: pf.face.id || null, source: path.source, length: path.length, width: el.width, height: el.height, dir: plan.pathDir };
}

// Komunikat HUD/CLI dla wyniku Follow Me (i18n PL/EN).
export function followMeResultText(res) {
  if (!res || !res.ok) return t('followme.err.' + ((res && res.error) || 'failed'));
  return t('followme.done').replace('{w}', String(Math.round(res.width))).replace('{h}', String(Math.round(res.height))).replace('{l}', String(Math.round(res.length)));
}
