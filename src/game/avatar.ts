import * as THREE from 'three';
import { nameTexture } from './textures';

export const RUNNER_SHIRTS = ['#3b82f6', '#22c55e', '#a855f7', '#f97316', '#06b6d4', '#ec4899', '#eab308', '#14b8a6', '#6366f1', '#84cc16'];
export const CHASER_SUIT = '#1c1f26';
export const CHASER_ACCENT = '#ff2d3d';

export interface Avatar {
  root: THREE.Group;
  body: THREE.Group;   // hip pivot (lean / bob)
  spine: THREE.Group;
  head: THREE.Group;
  hipL: THREE.Group; kneeL: THREE.Group;
  hipR: THREE.Group; kneeR: THREE.Group;
  shL: THREE.Group; elL: THREE.Group;
  shR: THREE.Group; elR: THREE.Group;
  fin: THREE.Mesh;
  tag: THREE.Sprite;
  mats: THREE.MeshLambertMaterial[];
  suitMat: THREE.MeshLambertMaterial;
  accentMat: THREE.MeshLambertMaterial;
  visorMat: THREE.MeshLambertMaterial;
  name: string;
  color: string;
}

const HIP_Y = 0.92;

const geoCache = new Map<string, THREE.BufferGeometry>();
function capsule(r: number, len: number) {
  const k = `c${r}-${len}`;
  let g = geoCache.get(k);
  if (!g) { g = new THREE.CapsuleGeometry(r, len, 4, 10); geoCache.set(k, g); }
  return g;
}
function sphere(r: number) {
  const k = `s${r}`;
  let g = geoCache.get(k);
  if (!g) { g = new THREE.SphereGeometry(r, 16, 12); geoCache.set(k, g); }
  return g;
}

function seg(parent: THREE.Object3D, len: number, r: number, mat: THREE.Material, shadow = false) {
  const m = new THREE.Mesh(capsule(r, len), mat);
  m.position.y = -len / 2;
  m.castShadow = shadow;
  parent.add(m);
  return m;
}

export function createAvatar(name: string, color: string): Avatar {
  const root = new THREE.Group();
  const body = new THREE.Group();
  body.position.y = HIP_Y;
  root.add(body);

  const suitMat = new THREE.MeshLambertMaterial({ color, transparent: true });
  const accentMat = new THREE.MeshLambertMaterial({ color: '#f8fafc', transparent: true });
  const darkMat = new THREE.MeshLambertMaterial({ color: '#20242c', transparent: true });
  const visorMat = new THREE.MeshLambertMaterial({ color: '#0b1220', emissive: '#38bdf8', emissiveIntensity: 0.5, transparent: true });
  const skinMat = new THREE.MeshLambertMaterial({ color: '#e8eef5', transparent: true });

  // pelvis
  const pelvis = new THREE.Mesh(sphere(0.15), darkMat);
  pelvis.scale.set(1.25, 0.7, 0.9);
  body.add(pelvis);

  // legs
  const mkLeg = (side: number) => {
    const hip = new THREE.Group();
    hip.position.set(0.1 * side, -0.02, 0);
    body.add(hip);
    seg(hip, 0.3, 0.075, suitMat, true);
    const knee = new THREE.Group();
    knee.position.y = -0.44;
    hip.add(knee);
    seg(knee, 0.3, 0.062, darkMat, true);
    const shoe = new THREE.Mesh(sphere(0.08), accentMat);
    shoe.scale.set(0.9, 0.55, 1.6);
    shoe.position.set(0, -0.44, 0.05);
    knee.add(shoe);
    return { hip, knee };
  };
  const L = mkLeg(-1), R = mkLeg(1);

  // spine & torso
  const spine = new THREE.Group();
  spine.position.y = 0.06;
  body.add(spine);
  const torso = new THREE.Mesh(capsule(0.16, 0.28), suitMat);
  torso.scale.set(1.3, 1, 0.82);
  torso.position.y = 0.27;
  torso.castShadow = true;
  spine.add(torso);
  const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.4, 0.29), accentMat);
  stripe.position.set(0, 0.28, 0.02);
  spine.add(stripe);

  // shark fin (chasers only)
  const finGeo = new THREE.ConeGeometry(0.11, 0.34, 3);
  const fin = new THREE.Mesh(finGeo, darkMat);
  fin.scale.set(0.35, 1, 1.4);
  fin.rotation.x = -0.45;
  fin.position.set(0, 0.5, -0.17);
  fin.visible = false;
  spine.add(fin);

  // arms
  const mkArm = (side: number) => {
    const sh = new THREE.Group();
    sh.position.set(0.26 * side, 0.47, 0);
    spine.add(sh);
    const cap = new THREE.Mesh(sphere(0.075), suitMat);
    sh.add(cap);
    seg(sh, 0.2, 0.055, suitMat);
    const el = new THREE.Group();
    el.position.y = -0.3;
    sh.add(el);
    seg(el, 0.18, 0.048, skinMat);
    const hand = new THREE.Mesh(sphere(0.055), darkMat);
    hand.position.y = -0.29;
    el.add(hand);
    return { sh, el };
  };
  const AL = mkArm(-1), AR = mkArm(1);

  // head
  const head = new THREE.Group();
  head.position.y = 0.64;
  spine.add(head);
  const neck = new THREE.Mesh(capsule(0.05, 0.06), skinMat);
  neck.position.y = -0.07;
  head.add(neck);
  const skull = new THREE.Mesh(sphere(0.135), suitMat);
  skull.scale.set(0.95, 1.05, 1);
  skull.position.y = 0.06;
  skull.castShadow = true;
  head.add(skull);
  const visor = new THREE.Mesh(capsule(0.045, 0.12), visorMat);
  visor.rotation.z = Math.PI / 2;
  visor.position.set(0, 0.075, 0.105);
  visor.scale.set(1, 1, 0.7);
  head.add(visor);

  const tagMat = new THREE.SpriteMaterial({ map: nameTexture(name, '#ffffff'), depthWrite: false, transparent: true });
  const tag = new THREE.Sprite(tagMat);
  tag.scale.set(1.6, 0.4, 1);
  tag.position.y = 2.15;
  root.add(tag);

  return {
    root, body, spine, head,
    hipL: L.hip, kneeL: L.knee, hipR: R.hip, kneeR: R.knee,
    shL: AL.sh, elL: AL.el, shR: AR.sh, elR: AR.el,
    fin, tag,
    mats: [suitMat, accentMat, darkMat, visorMat, skinMat],
    suitMat, accentMat, visorMat, name, color,
  };
}

export function setChaserLook(a: Avatar, chaser: boolean) {
  a.suitMat.color.set(chaser ? CHASER_SUIT : a.color);
  a.accentMat.color.set(chaser ? CHASER_ACCENT : '#f8fafc');
  a.visorMat.emissive.set(chaser ? '#ff1a2e' : '#38bdf8');
  a.visorMat.emissiveIntensity = chaser ? 1.6 : 0.5;
  a.fin.visible = chaser;
  const old = a.tag.material.map;
  a.tag.material.map = nameTexture(a.name, chaser ? '#ff6b6b' : '#ffffff');
  a.tag.material.needsUpdate = true;
  old?.dispose();
}

export function setOpacity(a: Avatar, o: number) {
  for (const m of a.mats) { m.opacity = o; m.depthWrite = o > 0.95; }
  a.tag.material.opacity = o < 0.5 ? 0 : 1;
}

export interface AnimInput {
  phase: number;
  speed01: number;
  airborne: boolean;
  vy: number;
  dashing: boolean;
  lean: number;
  land: number;
  out: boolean;
  stumbled?: boolean;
  bossAtk?: number;
  enraged?: boolean;
}

const lerp = (a: number, b: number, k: number) => a + (b - a) * k;

export function animateAvatar(a: Avatar, s: AnimInput, dt: number) {
  const k = Math.min(1, dt * 15);
  const p = s.phase, v = s.speed01;
  let hipL = 0, hipR = 0, kneeL = 0, kneeR = 0, shL = 0, shR = 0, elL = -0.4, elR = -0.4;
  let lean = 0, tilt = 0, bob = 0, armSpread = 0.08, armZ_L: number | null = null, armZ_R: number | null = null, spineYaw: number | null = null;

  if (s.out) {
    hipL = hipR = -1.4; kneeL = kneeR = 1.5; shL = shR = -0.3; elL = elR = -0.8; lean = 0.25; bob = -0.42;
  } else if (s.bossAtk) {
    // expressive boss combat & casting poses
    const bp = s.phase;
    if (s.bossAtk === 1) { // leap slam / double-fist windup: deep coil, arms high overhead
      hipL = -1.2; hipR = -0.8; kneeL = 1.6; kneeR = 1.4;
      shL = shR = 2.45; elL = elR = -0.25; armSpread = 0.55; lean = -0.32; bob = -0.3;
    } else if (s.bossAtk === 2) { // tail spin: arms out, twisting
      hipL = -0.5; hipR = 0.5; kneeL = 0.8; kneeR = 0.8;
      shL = shR = 1.5; elL = elR = -0.1; armSpread = 1.35; lean = 0.2; tilt = Math.sin(bp * 2) * 0.25; bob = -0.1;
    } else if (s.bossAtk === 3) { // bull charge / intercept lunge: feral crouch, claws raking forward
      const stride = Math.sin(bp * 5);
      hipL = -1.25 + stride * 0.45; hipR = 0.85 - stride * 0.45; kneeL = 0.5; kneeR = 1.25;
      shL = 1.35; shR = 1.1; elL = -0.5; elR = -0.7; armSpread = 0.45; lean = 0.92; bob = -0.14;
    } else if (s.bossAtk === 5) { // right-arm swat WINDUP: coil torso right, raise right claw wide
      hipL = -0.65; hipR = 0.35; kneeL = 0.9; kneeR = 1.1;
      shR = 1.95; elR = -0.35; shL = 0.5; elL = -1.1;
      armZ_L = -0.3; armZ_R = 1.5; spineYaw = -0.95; lean = -0.12; tilt = -0.18; bob = -0.12;
    } else if (s.bossAtk === 6) { // right-arm swat SWING: violent whip across!
      hipL = 0.35; hipR = -0.85; kneeL = 0.6; kneeR = 1.15;
      shR = 1.35; elR = -0.05; shL = -0.7; elL = -0.9;
      armZ_L = -0.55; armZ_R = -0.9; spineYaw = 1.05; lean = 0.38; tilt = 0.26; bob = -0.16;
    } else if (s.bossAtk === 7) { // soul-chain grip: left arm thrust forward, palm locked on target
      hipL = -0.35; hipR = 0.25; kneeL = 0.7; kneeR = 0.7;
      shL = 1.58; elL = -0.05; shR = -0.65; elR = -1.1;
      armSpread = 0.22; spineYaw = 0.35; lean = 0.14; bob = Math.sin(bp * 2) * 0.08;
    } else if (s.bossAtk === 8) { // halo conjure / sky-spike windup: arms flared wide to the heavens
      hipL = -0.45; hipR = -0.45; kneeL = 0.95; kneeR = 0.95;
      shL = shR = 2.65; elL = elR = -0.2; armSpread = 0.85; lean = -0.34; bob = 0.08;
    } else if (s.bossAtk === 9) { // left-arm swat WINDUP: coil torso left, raise left claw wide
      hipL = 0.35; hipR = -0.65; kneeL = 1.1; kneeR = 0.9;
      shL = 1.95; elL = -0.35; shR = 0.5; elR = -1.1;
      armZ_L = -1.5; armZ_R = 0.3; spineYaw = 0.95; lean = -0.12; tilt = 0.18; bob = -0.12;
    } else if (s.bossAtk === 10) { // left-arm swat SWING: violent whip across!
      hipL = -0.85; hipR = 0.35; kneeL = 1.15; kneeR = 0.6;
      shL = 1.35; elL = -0.05; shR = -0.7; elR = -0.9;
      armZ_L = 0.9; armZ_R = 0.55; spineYaw = -1.05; lean = 0.38; tilt = -0.26; bob = -0.16;
    } else if (s.bossAtk === 11) { // overhead sky-spike / double-fist SLAM impact!
      hipL = -1.1; hipR = -0.95; kneeL = 1.45; kneeR = 1.35;
      shL = shR = 0.85; elL = elR = -0.15; armSpread = 0.25; lean = 0.72; bob = -0.34;
    } else if (s.bossAtk === 12) { // whiff recovery / stagger kneel: open for dash punish!
      hipL = -1.35; hipR = 0.2; kneeL = 1.65; kneeR = 1.45;
      shL = 0.4; shR = 0.35; elL = -0.35; elR = -0.4; armSpread = 0.35; lean = 0.52; tilt = 0.12; bob = -0.38;
    } else if (s.bossAtk === 13) { // chest-open heart release pose
      hipL = -0.25; hipR = -0.25; kneeL = 0.65; kneeR = 0.65;
      shL = shR = 0.55; elL = elR = -0.35; armSpread = 1.18; lean = -0.36; bob = Math.sin(bp * 2.5) * 0.06;
    } else { // volley / nova / blink / meteor: one arm thrown up
      hipL = -0.4; hipR = 0.4; kneeL = 0.9; kneeR = 0.9;
      shL = 2.6; shR = -0.4; elL = -0.3; elR = -0.5; armSpread = 0.4; lean = -0.15; bob = -0.08;
    }
    if (s.enraged) { shL += Math.sin(bp * 7) * 0.12; shR += Math.cos(bp * 7) * 0.12; }
  } else if (s.stumbled) {
    // ankles snapped! wide slip, knees buckled, arms flailing wildly
    const flail = Math.sin(p * 3.5);
    hipL = -1.05; kneeL = 1.45; hipR = 0.65; kneeR = 1.25;
    shL = 1.7 + flail * 0.7; shR = 1.4 - flail * 0.7;
    elL = -0.3; elR = -0.3; armSpread = 0.9;
    lean = -0.38; tilt = 0.52 * (flail > 0 ? 1 : -1); bob = -0.36;
  } else if (s.dashing) {
    // streamlined sprint-dive pose with pumping arms
    const pump = Math.sin(p * 2.2);
    hipL = -1.1; hipR = 0.8; kneeL = 0.5; kneeR = 1.2;
    shL = -1.5 + pump * 0.25; shR = -1.5 - pump * 0.25; elL = elR = -0.15; armSpread = 0.4; lean = 0.8; bob = -0.06;
  } else if (s.airborne) {
    const up = s.vy > 0 ? 1 : 0;
    if (up) { // rising: knees tucked, arms reaching up
      hipL = -0.7; kneeL = 1.5; hipR = -0.3; kneeR = 1.1;
      shL = 2.4; shR = 1.8; elL = -0.4; elR = -0.6; armSpread = 0.35; lean = 0.1;
    } else { // falling: legs split, arms windmilling for balance
      const fl = Math.sin(p * 2.5);
      hipL = -0.8 + fl * 0.2; kneeL = 1.1; hipR = 0.3; kneeR = 0.7;
      shL = 1.2 + fl * 0.5; shR = -0.9 - fl * 0.5; elL = -0.5; elR = -0.7; armSpread = 0.55; lean = 0.25;
    }
  } else {
    const sw = Math.sin(p);
    const lift = Math.max(0, Math.cos(p));
    hipL = -sw * 1.0 * v; hipR = sw * 1.0 * v;
    kneeL = v * (0.12 + 1.35 * lift);
    kneeR = v * (0.12 + 1.35 * Math.max(0, -Math.cos(p)));
    shL = -sw * 1.0 * v; shR = sw * 1.0 * v;
    elL = -0.5 - 1.1 * v + lift * 0.3; elR = -0.5 - 1.1 * v + Math.max(0, -Math.cos(p)) * 0.3;
    lean = 0.14 + s.lean * 0.38 + v * 0.2;
    bob = Math.abs(Math.cos(p)) * 0.07 * v - s.land * 0.22;
    // idle breathing + look-around
    if (v < 0.05) { shL = shR = 0.06 + Math.sin(p * 0.5) * 0.03; armSpread = 0.13; }
  }
  a.hipL.rotation.x = lerp(a.hipL.rotation.x, hipL, k);
  a.hipR.rotation.x = lerp(a.hipR.rotation.x, hipR, k);
  a.kneeL.rotation.x = lerp(a.kneeL.rotation.x, kneeL, k);
  a.kneeR.rotation.x = lerp(a.kneeR.rotation.x, kneeR, k);
  a.shL.rotation.x = lerp(a.shL.rotation.x, -shL, k);
  a.shR.rotation.x = lerp(a.shR.rotation.x, -shR, k);
  a.elL.rotation.x = lerp(a.elL.rotation.x, elL, k);
  a.elR.rotation.x = lerp(a.elR.rotation.x, elR, k);
  a.shL.rotation.z = lerp(a.shL.rotation.z, armZ_L !== null ? armZ_L : -armSpread, k);
  a.shR.rotation.z = lerp(a.shR.rotation.z, armZ_R !== null ? armZ_R : armSpread, k);
  a.body.rotation.x = lerp(a.body.rotation.x, lean, k);
  a.body.rotation.z = lerp(a.body.rotation.z, tilt, k);
  a.body.position.y = lerp(a.body.position.y, HIP_Y + bob, k);
  // squash & stretch: crouch on land, stretch on dash/jump
  const squash = s.land * 0.22 - (s.dashing ? 0.08 : 0) - (s.airborne && s.vy > 4 ? 0.1 : 0);
  a.body.scale.y = lerp(a.body.scale.y, 1 - squash, k);
  a.body.scale.x = a.body.scale.z = lerp(a.body.scale.x, 1 + squash * 0.6, k);
  // torso twist into the run or boss swat + head counter-rotation
  const targetSpineYaw = spineYaw !== null ? spineYaw : Math.sin(p) * 0.14 * v;
  a.spine.rotation.y = lerp(a.spine.rotation.y, targetSpineYaw, k);
  a.head.rotation.x = -a.body.rotation.x * 0.6;
  a.head.rotation.y = lerp(a.head.rotation.y, spineYaw !== null ? -spineYaw * 0.35 : Math.sin(p * 0.5) * 0.12 * (1 - v), k);
}
