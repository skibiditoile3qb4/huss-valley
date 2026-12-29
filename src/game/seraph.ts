import * as THREE from 'three';

/**
 * The Huss God's own body: a jointed, spring-animated seraph.
 * Every joint chases a target pose with momentum, so moves blend into each other
 * and hands, feet and wing tips drag behind for follow-through.
 * Built at human size (faces +Z); the game scales it up.
 */

export interface SeraphInput {
  x: number; y: number; z: number;
  yaw: number;
  scale: number;
  visible: boolean;
  act: { kind: string; step: number; t: number; n: number } | null;
  stagger: boolean;
  enraged: boolean;
  look: THREE.Vector3 | null;
  cine: 'rise' | 'death' | null;
  hurt: number;
}

type V3 = [number, number, number];
type Pose = Record<string, V3>;

// [stiffness, damping ratio]; softer further from the core = overlap and follow-through
const FEEL: Record<string, [number, number]> = {
  pelvis: [190, 0.9], spine: [210, 0.85], chest: [230, 0.8], neck: [130, 0.75], head: [110, 0.7],
  shL: [330, 0.78], shR: [330, 0.78], elL: [270, 0.7], elR: [270, 0.7], wrL: [180, 0.55], wrR: [180, 0.55],
  hipL: [300, 0.9], hipR: [300, 0.9], knL: [300, 0.9], knR: [300, 0.9], anL: [260, 0.9], anR: [260, 0.9],
  wingL: [120, 0.6], wingR: [120, 0.6], wingElL: [80, 0.5], wingElR: [80, 0.5], wingTipL: [55, 0.42], wingTipR: [55, 0.42],
};

/** left/right pair helper: right side mirrors the y and z angles */
function both(p: Pose, name: string, v: V3) {
  p[name + 'L'] = [v[0], v[1], v[2]];
  p[name + 'R'] = [v[0], -v[1], -v[2]];
}

function wings(p: Pose, lift: number, sweep: number, elbow: number, tip: number) {
  both(p, 'wing', [0, sweep, lift]);
  both(p, 'wingEl', [0, sweep * 0.5, elbow]);
  both(p, 'wingTip', [0, sweep * 0.4, tip]);
}

function stance(time: number): Pose {
  const b = Math.sin(time * 1.9);
  const p: Pose = {
    pelvis: [0.08, 0, 0], spine: [0.14 + b * 0.025, 0, 0], chest: [0.06 + b * 0.04, 0, 0], neck: [-0.08, 0, 0], head: [-0.1, 0, b * 0.03],
  };
  both(p, 'sh', [0.05 + b * 0.04, 0, 0.3]);
  both(p, 'el', [-0.45, 0, 0]);
  both(p, 'wr', [-0.1, 0, 0]);
  both(p, 'hip', [-0.22, 0.12, 0.1]);
  both(p, 'kn', [0.42, 0, 0]);
  both(p, 'an', [-0.2, 0, 0]);
  wings(p, 0.35 + b * 0.09, 0.45, 0.25 + b * 0.08, -0.35 + Math.sin(time * 1.9 - 0.8) * 0.12);
  return p;
}

export class SeraphRig {
  readonly root = new THREE.Group();
  private j: Record<string, THREE.Group> = {};
  private cur: Record<string, V3> = {};
  private vel: Record<string, V3> = {};
  private contacts: THREE.Object3D[] = [];
  private cloth: { seg: THREE.Group[]; ph: number }[] = [];
  private halos: THREE.Mesh[] = [];
  private armor: THREE.MeshStandardMaterial;
  private core: THREE.Mesh;
  private time = 0;
  private stride = 0;
  private yaw = 0;
  private last = new THREE.Vector3();
  private speed = 0;
  private lift = 0;
  private fresh = true;

  constructor() {
    const skin = new THREE.MeshStandardMaterial({ color: '#efe3d0', roughness: 0.55 });
    const armor = new THREE.MeshStandardMaterial({ color: '#fffaf0', metalness: 0.45, roughness: 0.3, emissive: '#000000' });
    const gold = new THREE.MeshStandardMaterial({ color: '#f5c542', metalness: 0.85, roughness: 0.25, emissive: '#7a4a05', emissiveIntensity: 0.55 });
    const glow = new THREE.MeshBasicMaterial({ color: '#fff3b0' });
    const feather = new THREE.MeshStandardMaterial({ color: '#ffffff', emissive: '#fde9b8', emissiveIntensity: 0.35, roughness: 0.7, side: THREE.DoubleSide });
    const silk = new THREE.MeshStandardMaterial({ color: '#f8efd8', roughness: 0.85, side: THREE.DoubleSide });
    this.armor = armor;

    const joint = (name: string, parent: THREE.Object3D, x: number, y: number, z: number) => {
      const g = new THREE.Group();
      g.position.set(x, y, z);
      g.rotation.order = 'YXZ';
      parent.add(g);
      this.j[name] = g;
      this.cur[name] = [0, 0, 0];
      this.vel[name] = [0, 0, 0];
      return g;
    };
    const mesh = (parent: THREE.Object3D, geo: THREE.BufferGeometry, mat: THREE.Material, x = 0, y = 0, z = 0, sx = 1, sy = 1, sz = 1) => {
      const m = new THREE.Mesh(geo, mat);
      m.position.set(x, y, z);
      m.scale.set(sx, sy, sz);
      m.castShadow = mat !== glow;
      parent.add(m);
      return m;
    };
    const ball = (r: number) => new THREE.SphereGeometry(r, 14, 10);
    const ring = (r: number, t: number) => new THREE.TorusGeometry(r, t, 6, 28);
    /** tapered bone hanging down from a joint */
    const bone = (parent: THREE.Object3D, len: number, r0: number, r1: number, mat: THREE.Material) => {
      mesh(parent, new THREE.CylinderGeometry(r0, r1, len, 12), mat, 0, -len / 2, 0);
      mesh(parent, ball(r0 * 1.12), gold);
    };
    const mark = (parent: THREE.Object3D, x: number, y: number, z: number) => {
      const o = new THREE.Object3D();
      o.position.set(x, y, z);
      parent.add(o);
      this.contacts.push(o);
    };

    // torso
    const pelvis = joint('pelvis', this.root, 0, 1.02, 0);
    mesh(pelvis, ball(0.15), armor, 0, 0, 0, 1.15, 0.8, 0.85);
    const belt = mesh(pelvis, ring(0.165, 0.028), gold, 0, 0.06, 0, 1, 0.78, 1);
    belt.rotation.x = Math.PI / 2;
    const spine = joint('spine', pelvis, 0, 0.08, 0);
    for (let i = 0; i < 4; i++) {
      mesh(spine, ball(0.095 + i * 0.008), skin, 0, 0.03 + i * 0.065, 0, 1.1, 0.6, 0.85);
      mesh(spine, ball(0.035), gold, 0, 0.03 + i * 0.065, -0.095);
    }
    const chest = joint('chest', spine, 0, 0.27, 0);
    mesh(chest, ball(0.2), armor, 0, 0.13, 0, 1.22, 1.05, 0.78);
    for (let i = 0; i < 3; i++) for (const s of [-1, 1]) {
      const rib = mesh(chest, new THREE.TorusGeometry(0.17 - i * 0.012, 0.014, 6, 18, Math.PI * 0.62), gold, s * 0.015, 0.1 - i * 0.065, 0.015);
      rib.rotation.set(Math.PI / 2, 0, s > 0 ? -0.1 : Math.PI * 0.48);
    }
    this.core = mesh(chest, new THREE.OctahedronGeometry(0.075, 1), glow, 0, 0.13, 0.17);
    mesh(chest, ring(0.11, 0.014), gold, 0, 0.13, 0.165);
    const collar = mesh(chest, ring(0.13, 0.025), gold, 0, 0.31, 0, 1.15, 0.85, 1);
    collar.rotation.x = Math.PI / 2;

    // head: blank porcelain face, gold crown, two nested halos
    const neck = joint('neck', chest, 0, 0.31, 0);
    mesh(neck, new THREE.CylinderGeometry(0.048, 0.06, 0.13, 10), skin, 0, 0.055, 0);
    const head = joint('head', neck, 0, 0.11, 0.01);
    mesh(head, ball(0.115), skin, 0, 0.09, 0, 0.9, 1.18, 0.95);
    mesh(head, ball(0.095), armor, 0, 0.085, 0.045, 0.86, 1.1, 0.7);
    for (const s of [-1, 1]) {
      const eye = mesh(head, ball(0.017), glow, s * 0.036, 0.105, 0.11, 1.7, 0.45, 0.6);
      eye.rotation.z = s * 0.2;
      const horn = mesh(head, new THREE.ConeGeometry(0.022, 0.24, 7), gold, s * 0.085, 0.24, -0.01);
      horn.rotation.z = -s * 0.45;
    }
    for (let i = 0; i < 7; i++) {
      const a = (i - 3) * 0.36;
      mesh(head, new THREE.ConeGeometry(0.014, 0.09 + (i === 3 ? 0.08 : 0), 5), gold, Math.sin(a) * 0.1, 0.21 - Math.abs(i - 3) * 0.006, Math.cos(a) * 0.075);
    }
    for (let i = 0; i < 2; i++) {
      const h = mesh(head, ring(0.19 + i * 0.075, 0.012 - i * 0.003), glow, 0, 0.13, -0.11 - i * 0.02);
      this.halos.push(h);
      for (let k = 0; k < 8 + i * 4; k++) {
        const a = (k / (8 + i * 4)) * Math.PI * 2;
        const ray = mesh(h, new THREE.ConeGeometry(0.012, 0.075, 4), glow, Math.cos(a) * (0.23 + i * 0.075), Math.sin(a) * (0.23 + i * 0.075), 0);
        ray.rotation.z = a - Math.PI / 2;
      }
    }

    for (const [s, n] of [[1, 'L'], [-1, 'R']] as [number, string][]) {
      // arm: layered pauldron, two bones, gauntlet, jointed fingers
      const sh = joint('sh' + n, chest, s * 0.27, 0.23, 0);
      for (let i = 0; i < 3; i++) {
        const pl = mesh(sh, new THREE.SphereGeometry(0.115 - i * 0.012, 14, 8, 0, Math.PI * 2, 0, Math.PI * 0.55), i === 1 ? gold : armor, s * (0.015 + i * 0.022), 0.015 - i * 0.055, 0);
        pl.rotation.z = -s * (0.35 + i * 0.18);
      }
      bone(sh, 0.4, 0.056, 0.04, skin);
      const el = joint('el' + n, sh, 0, -0.4, 0);
      bone(el, 0.4, 0.043, 0.03, skin);
      mesh(el, new THREE.CylinderGeometry(0.058, 0.043, 0.23, 10), armor, 0, -0.24, 0);
      for (const y of [-0.13, -0.35]) mesh(el, ring(0.052, 0.009), gold, 0, y, 0).rotation.x = Math.PI / 2;
      const spur = mesh(el, new THREE.ConeGeometry(0.022, 0.17, 6), gold, 0, -0.02, -0.08);
      spur.rotation.x = -2.1;
      const wr = joint('wr' + n, el, 0, -0.4, 0);
      mesh(wr, ball(0.045), skin, 0, -0.045, 0, 0.9, 1.2, 0.6);
      for (let f = 0; f < 4; f++) {
        const k1 = new THREE.Group();
        k1.position.set((f - 1.5) * 0.022, -0.085, 0);
        k1.rotation.x = -0.25 - f * 0.06;
        bone(k1, 0.07, 0.01, 0.009, skin);
        const k2 = new THREE.Group();
        k2.position.y = -0.07;
        k2.rotation.x = -0.45;
        bone(k2, 0.06, 0.009, 0.004, skin);
        k1.add(k2);
        wr.add(k1);
      }
      const thumb = new THREE.Group();
      thumb.position.set(-s * 0.04, -0.04, 0.02);
      thumb.rotation.set(-0.5, 0, -s * 0.6);
      bone(thumb, 0.07, 0.012, 0.007, skin);
      wr.add(thumb);
      mark(wr, 0, -0.2, 0);

      // leg: thigh, armoured knee, greave, two-part foot
      const hip = joint('hip' + n, pelvis, s * 0.11, -0.04, 0);
      bone(hip, 0.47, 0.082, 0.052, skin);
      mesh(hip, new THREE.CylinderGeometry(0.096, 0.068, 0.25, 10), armor, 0, -0.17, 0);
      const kn = joint('kn' + n, hip, 0, -0.47, 0);
      bone(kn, 0.46, 0.052, 0.034, skin);
      mesh(kn, new THREE.CylinderGeometry(0.07, 0.044, 0.3, 10), armor, 0, -0.23, 0);
      mesh(kn, ball(0.055), gold, 0, 0, 0.045, 1, 1.3, 0.8);
      mesh(kn, new THREE.ConeGeometry(0.02, 0.12, 6), gold, 0, 0.07, 0.07).rotation.x = 0.5;
      mark(kn, 0, 0, 0.11);
      const an = joint('an' + n, kn, 0, -0.46, 0);
      mesh(an, ball(0.042), gold);
      mesh(an, new THREE.BoxGeometry(0.095, 0.055, 0.17), armor, 0, -0.045, 0.045);
      mesh(an, new THREE.ConeGeometry(0.045, 0.12, 6), gold, 0, -0.052, 0.18).rotation.x = Math.PI / 2;
      mark(an, 0, -0.075, -0.04);
      mark(an, 0, -0.075, 0.2);

      // wing: three jointed sections, each with its own feathers
      const fan = (parent: THREE.Object3D, count: number, span: number, len0: number, len1: number) => {
        mesh(parent, new THREE.CylinderGeometry(0.022, 0.03, span, 8), armor, s * span / 2, 0, 0).rotation.z = Math.PI / 2;
        mesh(parent, ball(0.038), gold);
        const geo = new THREE.SphereGeometry(0.5, 8, 6);
        geo.translate(0, -0.5, 0);
        for (let i = 0; i < count; i++) {
          const u = i / Math.max(1, count - 1);
          const len = len0 + (len1 - len0) * u;
          const f = mesh(parent, geo, feather, s * u * span, -0.01, -0.012 * (i % 2), 0.12, len, 0.018);
          f.rotation.z = s * (0.08 + u * 0.45);
          const cov = mesh(parent, geo, i % 3 === 0 ? gold : feather, s * u * span, 0.02, -0.035, 0.1, len * 0.42, 0.02);
          cov.rotation.z = s * (0.05 + u * 0.3);
        }
      };
      const w = joint('wing' + n, chest, s * 0.09, 0.2, -0.17);
      fan(w, 7, 0.55, 0.42, 0.62);
      const we = joint('wingEl' + n, w, s * 0.55, 0, 0);
      fan(we, 8, 0.65, 0.66, 0.95);
      const wt = joint('wingTip' + n, we, s * 0.65, 0, 0);
      fan(wt, 8, 0.6, 0.98, 0.55);
    }

    // flowing tabard strips, each a chain of four hinged panels
    const panel = new THREE.PlaneGeometry(0.13, 0.19);
    panel.translate(0, -0.095, 0);
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2 + 0.39;
      let parent: THREE.Object3D = new THREE.Group();
      parent.position.set(Math.sin(a) * 0.17, 0.02, Math.cos(a) * 0.13);
      parent.rotation.y = a;
      pelvis.add(parent);
      const seg: THREE.Group[] = [];
      for (let k = 0; k < (Math.cos(a) > 0 ? 3 : 4); k++) {
        const g = new THREE.Group();
        g.position.y = k ? -0.18 : 0;
        mesh(g, panel, silk, 0, 0, 0, 1 - k * 0.16, 1, 1);
        mesh(g, new THREE.BoxGeometry(0.11 - k * 0.017, 0.014, 0.008), gold, 0, -0.18, 0);
        parent.add(g);
        seg.push(g);
        parent = g;
      }
      this.cloth.push({ seg, ph: i * 1.3 });
    }
  }

  /** world position of the weapon hand */
  handWorld(out: THREE.Vector3) {
    return this.j.wrR.localToWorld(out.set(0, -0.08, 0));
  }

  private pose(i: SeraphInput): { p: Pose; snap: number } {
    const p = stance(this.time);
    let snap = 1;
    const a = i.act;

    if (i.cine === 'rise') {
      both(p, 'sh', [-0.25, 0, 1.35]); both(p, 'el', [-0.2, 0, 0]); both(p, 'wr', [-0.4, 0, 0]);
      p.chest = [-0.28, 0, 0]; p.head = [-0.4, 0, 0];
      both(p, 'hip', [0.05, 0, 0.05]); p.knR = [0.9, 0, 0]; p.knL = [0.15, 0, 0]; both(p, 'an', [0.5, 0, 0]);
      const f = Math.sin(this.time * 4.5);
      wings(p, 0.6 + f * 0.3, 0.05, f * 0.22, Math.sin(this.time * 4.5 - 1) * 0.3);
      return { p, snap };
    }
    if (i.cine === 'death') {
      p.spine = [0.45, 0, 0.08]; p.chest = [0.25, 0, 0]; p.head = [0.55, 0, 0.2];
      both(p, 'sh', [0.15, 0, 0.12]); both(p, 'el', [-0.15, 0, 0]);
      p.knL = [1.1, 0, 0]; p.hipL = [-0.6, 0, 0.1];
      wings(p, -0.75, 0.6, -0.4, -0.3);
      return { p, snap: 0.5 };
    }

    // walking: stride phase advances with distance covered, so feet do not skate
    const walk = Math.min(1, this.speed / 5) * (i.y < 0.5 && !a && !i.stagger ? 1 : 0);
    if (walk > 0.02) {
      const s = Math.sin(this.stride), c = Math.cos(this.stride);
      p.hipL = [-0.28 - s * 0.65 * walk, 0.05, 0.08]; p.hipR = [-0.28 + s * 0.65 * walk, -0.05, -0.08];
      p.knL = [0.45 + Math.max(0, c) * 1.1 * walk, 0, 0]; p.knR = [0.45 + Math.max(0, -c) * 1.1 * walk, 0, 0];
      p.pelvis = [0.14, s * 0.16 * walk, c * 0.05 * walk];
      p.chest = [0.14, -s * 0.28 * walk, 0];
      p.spine = [0.22, 0, 0];
      p.shL = [s * 0.5 * walk, 0, 0.38]; p.shR = [-0.25 - s * 0.2 * walk, 0, -0.42];
    }

    if (i.stagger && !a) {
      p.pelvis = [0.18, 0.15, 0];
      p.hipL = [-1.5, 0.1, 0.15]; p.knL = [1.6, 0, 0]; p.anL = [-0.2, 0, 0];
      p.hipR = [0.15, 0, -0.1]; p.knR = [1.75, 0, 0]; p.anR = [0.7, 0, 0];
      const pant = Math.sin(this.time * 7) * 0.08;
      p.spine = [0.4 + pant, 0, 0]; p.chest = [0.25 + pant, 0.1, 0]; p.head = [0.45, -0.2, 0.15];
      p.shL = [-0.7, 0, 0.3]; p.elL = [-0.9, 0, 0]; p.shR = [-0.35, 0, -0.55]; p.elR = [-0.2, 0, 0];
      wings(p, -0.45 + pant, 0.7, -0.5, -0.35);
      return { p, snap: 0.55 };
    }
    if (!a) return { p, snap };

    const air = () => { both(p, 'hip', [-0.5, 0, 0.12]); p.knL = [1.3, 0, 0]; p.knR = [0.7, 0, 0]; both(p, 'an', [0.55, 0, 0]); };

    if (a.kind === 'combo') {
      if (a.step >= 2) {
        p.spine = [0.3, 0, 0]; p.shR = [-0.5, 0.6, -0.3];
      } else if (a.n === 2) { // delayed overhead: rears back, trembles, then drops everything
        if (a.step === 0) {
          const shake = a.t > 0.3 ? Math.sin(this.time * 38) * 0.035 : 0;
          p.spine = [-0.3 + shake, 0, 0]; p.chest = [-0.35, 0, shake]; p.head = [0.15, 0, 0];
          both(p, 'sh', [-2.85 + shake, 0, 0.2]); both(p, 'el', [-0.9, 0, 0]); both(p, 'wr', [0.4, 0, 0]);
          p.hipL = [-0.7, 0.1, 0.1]; p.knL = [0.8, 0, 0]; p.hipR = [0.3, 0, -0.1]; p.knR = [0.7, 0, 0];
          wings(p, 1.15, 0.1, 0.4, 0.15);
          snap = 0.75;
        } else {
          p.pelvis = [0.4, 0, 0]; p.spine = [0.6, 0, 0]; p.chest = [0.35, 0, 0];
          both(p, 'sh', [-0.55, 0, 0.1]); both(p, 'el', [-0.1, 0, 0]); both(p, 'wr', [-0.5, 0, 0]);
          p.hipL = [-1.2, 0.1, 0.1]; p.knL = [1.25, 0, 0]; p.hipR = [0.35, 0, -0.1]; p.knR = [1.0, 0, 0];
          wings(p, -0.4, 0.9, -0.3, -0.4);
          snap = 2.8;
        }
      } else { // alternating horizontal cleaves, weight shifting through the hips
        const right = a.n === 0;
        const d = right ? 1 : -1;
        const wind = a.step === 0;
        const arm = right ? 'R' : 'L', off = right ? 'L' : 'R';
        p.pelvis = [0.15, (wind ? -0.45 : 0.4) * d, 0];
        p.spine = [0.2, (wind ? -0.4 : 0.4) * d, 0];
        p.chest = [0.05, (wind ? -0.55 : 0.6) * d, (wind ? -0.1 : 0.15) * d];
        p.head = [-0.1, (wind ? 0.7 : -0.5) * d, 0];
        p['sh' + arm] = [wind ? -1.2 : -1.5, (wind ? -1.7 : 1.15) * d, -0.45 * d];
        p['el' + arm] = [wind ? -1.3 : -0.12, 0, 0];
        p['wr' + arm] = [0, (wind ? -0.6 : 0.6) * d, 0];
        p['sh' + off] = [wind ? -1.0 : 0.6, 0, 0.7 * d];
        p['el' + off] = [-0.8, 0, 0];
        p['hip' + arm] = [wind ? 0.35 : -0.9, 0, -0.14 * d]; p['kn' + arm] = [wind ? 0.6 : 0.9, 0, 0];
        p['hip' + off] = [wind ? -0.85 : 0.3, 0, 0.14 * d]; p['kn' + off] = [wind ? 1.0 : 0.55, 0, 0];
        wings(p, wind ? 0.8 : 0.05, wind ? 0.15 : 0.8, wind ? 0.35 : -0.15, wind ? 0.1 : -0.55);
        snap = wind ? 1 : 2.3;
      }
    } else if (a.kind === 'leap') {
      if (a.step === 0) { // deep coil
        p.pelvis = [0.35, 0, 0]; p.spine = [0.55, 0, 0]; p.chest = [0.2, 0, 0]; p.head = [-0.65, 0, 0];
        both(p, 'hip', [-1.35, 0.25, 0.25]); both(p, 'kn', [2.0, 0, 0]); both(p, 'an', [-0.6, 0, 0]);
        both(p, 'sh', [0.95, 0, 0.45]); both(p, 'el', [-0.5, 0, 0]);
        wings(p, 1.25, 0.1, 0.55, 0.35);
        snap = 1.2;
      } else if (a.step === 1) { // spear through the air
        p.pelvis = [0.7, 0, 0]; p.spine = [-0.15, 0, 0]; p.head = [-0.65, 0, 0];
        p.shR = [-2.8, 0.3, -0.2]; p.elR = [-0.3, 0, 0]; p.shL = [0.7, 0, 0.8];
        both(p, 'hip', [0.25, 0, 0.08]); p.knL = [0.3, 0, 0]; p.knR = [1.2, 0, 0]; both(p, 'an', [0.6, 0, 0]);
        wings(p, -0.35, 1.0, -0.2, -0.25);
        snap = 1.7;
      } else if (a.step === 2) { // hang at the apex, wings flared
        air();
        p.spine = [-0.3, 0, 0]; p.chest = [-0.3, 0, 0]; p.head = [0.35, 0, 0];
        both(p, 'sh', [-2.9, 0, 0.35]); both(p, 'el', [-0.75, 0, 0]);
        wings(p, 1.2, -0.1, 0.45, 0.25);
      } else { // hammer down
        air();
        p.pelvis = [0.45, 0, 0]; p.spine = [0.55, 0, 0]; p.chest = [0.3, 0, 0];
        both(p, 'sh', [-0.7, 0, 0.15]); both(p, 'el', [-0.1, 0, 0]);
        wings(p, 1.3, 0.5, 0.5, 0.5);
        snap = 2.5;
      }
    } else if (a.kind === 'flail') {
      if (a.step === 0) {
        p.pelvis = [0.15, -0.5, 0]; p.chest = [0, -0.7, -0.1]; p.head = [0, 0.9, 0];
        p.shR = [-1.45, -1.9, 0.1]; p.elR = [-0.35, 0, 0]; p.shL = [-1.3, -0.5, 0.2]; p.elL = [-0.9, 0, 0];
        p.hipL = [-0.8, 0.2, 0.2]; p.knL = [1.1, 0, 0]; p.hipR = [0.25, -0.2, -0.3]; p.knR = [0.8, 0, 0];
        wings(p, 0.7, 0.2, 0.3, 0);
      } else {
        p.spine = [0.1, 0.25, 0]; p.chest = [-0.05, 0.35, 0.18];
        p.shR = [-1.55, -0.6, -0.15]; p.elR = [-0.05, 0, 0]; p.shL = [-0.4, 0, 1.3]; p.elL = [-0.5, 0, 0];
        p.hipL = [-0.3, 0.3, 0.4]; p.knL = [0.6, 0, 0]; p.hipR = [-0.3, -0.3, -0.4]; p.knR = [0.6, 0, 0];
        wings(p, 0.15, 0.05, -0.1, -0.35);
        snap = 1.5;
      }
    } else if (a.kind === 'feathers') {
      // wings beat once per volley and whip forward on release
      const rel = a.t > 0.42 || (a.n > 0 && a.t < 0.3);
      air();
      p.chest = [rel ? 0.25 : -0.3, 0, 0]; p.spine = [rel ? 0.2 : -0.15, 0, 0];
      both(p, 'sh', rel ? [-1.5, 0.2, 0.15] : [-0.4, 0, 1.5]);
      both(p, 'el', [rel ? -0.1 : -0.9, 0, 0]);
      wings(p, rel ? 0.1 : 1.1, rel ? -1.0 : 0.35, rel ? -0.1 : 0.45, rel ? -0.2 : 0.25);
      snap = 1.4;
    } else if (a.kind === 'judgment') {
      const call = a.t < 0.18;
      p.chest = [-0.2, 0, 0]; p.head = [-0.45, 0, 0];
      p.shL = [-2.9, 0, call ? 0.15 : 0.55]; p.elL = [call ? -0.05 : -0.6, 0, 0]; p.wrL = [-0.5, 0, 0];
      p.shR = [-0.3, 0, -0.9]; p.elR = [-0.4, 0, 0];
      wings(p, 0.95 + (call ? 0.2 : 0), 0.15, 0.35, 0.1);
    } else if (a.kind === 'scream') {
      if (a.step === 0) {
        p.pelvis = [0.3, 0, 0]; p.spine = [0.55, 0, 0]; p.chest = [0.45, 0, 0]; p.head = [0.5, 0, 0];
        both(p, 'sh', [-1.1, 0.7, 0.1]); both(p, 'el', [-1.9, 0, 0]);
        both(p, 'hip', [-0.8, 0.2, 0.2]); both(p, 'kn', [1.3, 0, 0]);
        wings(p, 0.1, -0.9, -0.6, -0.6);
      } else {
        const t = Math.sin(this.time * 44) * 0.05;
        p.spine = [-0.35 + t, 0, 0]; p.chest = [-0.45, 0, t]; p.neck = [-0.3, 0, 0]; p.head = [-0.55, t * 2, 0];
        both(p, 'sh', [0.35, 0, 1.15 + t]); both(p, 'el', [-0.35, 0, 0]); both(p, 'wr', [-0.5, 0, 0]);
        wings(p, 0.9 + t, -0.15, 0.3, 0.15 + t);
        snap = 2.2;
      }
    }
    return { p, snap };
  }

  update(dt: number, i: SeraphInput) {
    this.root.visible = i.visible;
    if (!i.visible) { this.fresh = true; return; }
    dt = Math.min(dt, 0.05);
    if (dt <= 0) return;
    this.time += dt * (i.enraged ? 1.25 : 1);

    if (this.fresh) { this.last.set(i.x, i.y, i.z); this.yaw = i.yaw; this.speed = 0; }
    const moved = Math.hypot(i.x - this.last.x, i.z - this.last.z);
    this.last.set(i.x, i.y, i.z);
    this.speed += (Math.min(12, moved / dt) - this.speed) * Math.min(1, dt * 9);
    if (i.y < 0.5) this.stride += Math.min(moved, 0.5) * 0.95;

    let d = i.yaw - this.yaw;
    d = Math.atan2(Math.sin(d), Math.cos(d));
    this.yaw += d * Math.min(1, dt * (i.act?.kind === 'flail' ? 40 : 11));

    const { p, snap } = this.pose(i);
    // head tracks the player on top of the authored pose
    if (i.look && !i.stagger && !i.cine) {
      const dx = i.look.x - i.x, dz = i.look.z - i.z;
      const turn = Math.atan2(Math.sin(Math.atan2(dx, dz) - this.yaw), Math.cos(Math.atan2(dx, dz) - this.yaw));
      const pitch = -Math.atan2(i.look.y - (i.y + 1.7 * i.scale), Math.hypot(dx, dz) + 1);
      p.neck = [p.neck[0] + pitch * 0.35, p.neck[1] + THREE.MathUtils.clamp(turn, -0.8, 0.8) * 0.4, p.neck[2]];
      p.head = [p.head[0] + pitch * 0.35, p.head[1] + THREE.MathUtils.clamp(turn, -0.8, 0.8) * 0.4, p.head[2]];
    }

    const steps = Math.ceil(dt / (1 / 240));
    const h = dt / steps;
    for (const name in this.j) {
      const tgt = p[name] ?? [0, 0, 0];
      const [k0, zeta] = FEEL[name] ?? [200, 0.8];
      const k = k0 * snap * snap * (i.enraged ? 1.3 : 1);
      const c = 2 * zeta * Math.sqrt(k);
      const x = this.cur[name], v = this.vel[name];
      for (let a = 0; a < 3; a++) {
        if (this.fresh) { x[a] = tgt[a]; v[a] = 0; continue; }
        for (let n = 0; n < steps; n++) {
          v[a] += ((tgt[a] - x[a]) * k - v[a] * c) * h;
          x[a] += v[a] * h;
        }
      }
      this.j[name].rotation.set(x[0], x[1], x[2]);
    }

    for (const s of this.cloth) {
      const flow = Math.min(1, this.speed / 9);
      s.seg.forEach((g, k) => {
        g.rotation.x = -(0.07 + flow * 0.2) + Math.sin(this.time * 3.4 + s.ph - k * 0.9) * (0.05 + flow * 0.14) - (k === 0 ? 0.12 : 0);
      });
    }
    this.halos.forEach((h2, k) => { h2.rotation.z = this.time * (k ? -0.6 : 0.9); });
    this.core.rotation.y += dt * 3;
    this.core.scale.setScalar(i.stagger ? 1.8 + Math.sin(this.time * 9) * 0.25 : 1 + Math.sin(this.time * 3) * 0.1);
    this.armor.emissive.setRGB(i.hurt, i.hurt * 0.15, i.hurt * 0.2);

    this.root.position.set(i.x, i.y, i.z);
    this.root.rotation.y = this.yaw;
    this.root.scale.setScalar(i.scale);

    // ground contact: plant the lowest foot/knee on the floor and never let anything sink
    this.root.updateMatrixWorld(true);
    const probe = new THREE.Vector3();
    let low = Infinity;
    for (const c of this.contacts) low = Math.min(low, c.getWorldPosition(probe).y);
    const grounded = i.y < 0.25 && !i.cine;
    const want = grounded ? -low : Math.max(0, -low);
    this.lift += (want - this.lift) * Math.min(1, dt * 20);
    if (low + this.lift < 0) this.lift = -low;
    if (this.fresh) this.lift = want;
    this.root.position.y += this.lift;
    this.root.updateMatrixWorld(true);
    this.fresh = false;
  }
}
