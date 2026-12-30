import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { createAvatar, setChaserLook, setOpacity, animateAvatar, RUNNER_SHIRTS, CHASER_ACCENT, type Avatar } from './avatar';
import { fieldTexture, zoneTexture, textTexture, badgeTexture, basketballTexture, chevronTexture } from './textures';
import { chant, sfx, whoosh, initAudio } from './audio';
import { SeraphRig } from './seraph';
import { themeFor, TOTAL_LEVELS, DARK_LEVEL, type Theme } from './levels';

export type Difficulty = 'easy' | 'normal' | 'hard' | 'insane' | 'hardcore';
export const DIFFICULTIES: Difficulty[] = ['easy', 'normal', 'hard', 'insane', 'hardcore'];
/** each difficulty's version of the Coliseum king (fused into the Dark King) */
export const BOSS_PERSONAS: Record<Difficulty, { name: string; color: string }> = {
  easy: { name: 'EMBER KING', color: '#fb923c' },
  normal: { name: 'THE HUSS KING', color: '#facc15' },
  hard: { name: 'FROST KING', color: '#67e8f9' },
  insane: { name: 'VENOM KING', color: '#a3e635' },
  hardcore: { name: 'SHADOW KING', color: '#c084fc' },
};
/** abilities that stay usable on Hardcore (everything else is disabled) */
const HARDCORE_ABILITIES = new Set(['oop', 'djump', 'dashcd', 'speed']);

export type Quality = 'low' | 'medium' | 'high';

export interface Settings {
  quality: Quality;
  botCount: number;
  difficulty: Difficulty;
  sensitivity: number;
  startAsChaser: boolean;
  obstacles: boolean;
  shadows: boolean;
  sound: boolean;
  voice: boolean;
}

export const DEFAULT_SETTINGS: Settings = {
  quality: 'medium',
  botCount: 14,
  difficulty: 'normal',
  sensitivity: 1,
  startAsChaser: false,
  obstacles: true,
  shadows: true,
  sound: true,
  voice: true,
};

export interface AbilityState { id: string; key: string; name: string; icon: string; cd: number; max: number; active: boolean }
export interface Dot { p: number; x: number; c: boolean; me: boolean; out: boolean }

export interface HudState {
  phase: Phase;
  phaseT: number;
  level: number;
  round: number;
  maxRounds: number;
  timeLeft: number;
  runners: number;
  chasers: number;
  role: 'runner' | 'chaser' | 'out';
  safe: boolean;
  dir: 1 | -1;
  abilities: AbilityState[];
  invisible: boolean;
  score: number;
  coins: number;
  crossings: number;
  need: number;
  dots: Dot[];
  speedFx: number;
  speed: number;
  dashFx: number;
  zoneFrac: number;
  startAsChaser: boolean;
  themeName: string;
  themeIcon: string;
  themeRule: string;
  wind: number;
  gravity: number;
  boosted: boolean;
  ankleBreaks: number;
  gimmicks: string[];
  crowns: number;
  crownsNeed: number;
  boss: boolean;
  power: string;
  powerT: number;
  shielded: boolean;
  bossHp: number;
  bossWaves: number;
  cutscene: boolean;
  canSkipCut: boolean;
  walkOut: boolean;
  darkMode: boolean; hearts: number; maxHearts: number; darkPhase: number; heartOpen: boolean; bossName: string; bossColor: string;
}

export interface LevelResult {
  level: number; passed: boolean; crossings: number; need: number; lastStanding: boolean;
  tags: number; ankleBreaks: number; scoreGained: number; coinsGained: number; isFinal?: boolean; darkKing?: boolean;
}

export type GameEvent =
  | { type: 'feed'; text: string; color: string }
  | { type: 'coins'; amount: number; reason: string }
  | { type: 'banner'; text: string; sub?: string; color?: string }
  | { type: 'ankle'; name: string }
  | { type: 'abilityFx'; color: string }
  | { type: 'cutSeen'; id: string }
  | { type: 'levelEnd'; result: LevelResult }
  | { type: 'tagged' }
  | { type: 'lock'; locked: boolean };

type Phase = 'countdown' | 'run' | 'roundEnd' | 'levelEnd';
type ChaserStyle = 'hunter' | 'interceptor' | 'flanker' | 'zoner';
type Persona = 'bold' | 'normal' | 'patient' | 'juker';

interface Obs { kind: 'box' | 'cyl'; x0: number; x1: number; z0: number; z1: number; cx: number; cz: number; r: number; h: number }
interface Pad { x: number; z: number; r: number; w: number; d: number; type: 'jump' | 'speed'; mesh: THREE.Object3D }

interface Ent {
  id: number; name: string; isPlayer: boolean; avatar: Avatar | null; color: string;
  pos: THREE.Vector3; vel: THREE.Vector3; yaw: number;
  onGround: boolean; coyote: number; jumpCut: boolean;
  chaser: boolean; out: boolean; safe: boolean;
  wishX: number; wishZ: number; wishMag: number;
  run: number;
  dashT: number; dashCd: number; dashX: number; dashZ: number; glideT: number; airDash: boolean; jumps: number;
  padT: number; land: number;
  oopT: number; oopCd: number; oopSlam: boolean;
  invisT: number; invisCd: number; wasInvis: boolean;
  impCd: number; specCd: number; slowT: number; boostT: number;
  stunT: number; ankleCd: number;
  phase: number; startDelay: number; started: boolean;
  thinkT: number; headX: number; headZ: number; safety: number; laneX: number;
  targetId: number; role: 'chase' | 'cut' | 'zone';
  seen: THREE.Vector3; seenV: THREE.Vector3; seenT: number;
  style: ChaserStyle; persona: Persona;
  wobPhase: number; wobFreq: number; wobAmp: number;
  hesitT: number; jukeT: number; jukeDir: number; jukeCd: number; flankSide: number; reactT: number;
  hasOop: boolean; hasInvis: boolean;
  fooled: Map<number, boolean>;
  ghostT: number; bumpH: number;
  airCd: number; gimmickCd: number; shieldT: number; magnetT: number;
  isBoss: boolean; atkT: number; atk2T: number; roarT: number;
  isDarkKing: boolean; isMinion: boolean; minionT: number; dead: boolean;
  hp: number; jukeAbCd: number; chronoCd: number; deathT: number; huntX: number; huntZ: number; huntT: number;
  bossAtk: number; bossAtkT: number; bossDirX: number; bossDirZ: number; bossTX: number; bossTZ: number;
}

interface Decoy { id: number; pos: THREE.Vector3; vel: THREE.Vector3; vy: number; t: number; avatar: Avatar; phase: number; wob: number; ghostT: number }
interface Coin { mesh: THREE.Mesh; x: number; y: number; z: number; taken: boolean }
interface Ring { mesh: THREE.Mesh; t: number; max: number; r: number; delay?: number }
interface Ghost { obj: THREE.Object3D; mat: THREE.MeshBasicMaterial; t: number; max: number }
interface Burst { mesh: THREE.Mesh; vel: THREE.Vector3; t: number; max: number; g: number }
interface Beam { mesh: THREE.Mesh; mat: THREE.MeshBasicMaterial; t: number; max: number }
interface PopSprite { sprite: THREE.Sprite; t: number; max: number }
interface DCut { kind?: string; stage: number; t: number; marked?: boolean; flags?: Record<string, any> }
interface DShot { pos: THREE.Vector3; vel: THREE.Vector3; mesh: THREE.Mesh; t: number }
interface DBeam { a: THREE.Vector3; b: THREE.Vector3; t: number; phase: 'tele' | 'fire'; mesh: THREE.Mesh; mat: THREE.MeshBasicMaterial; hit: boolean }
interface DZone { x: number; z: number; r: number; t: number; dur: number; kind: 'rain' | 'meteor' | 'stomp'; mesh: THREE.Mesh; drop?: THREE.Mesh; fired: boolean }
interface DWell { x: number; z: number; t: number; dur: number; mesh: THREE.Object3D }
interface DLaser { t: number; dur: number; ang: number; rate: number; cx: number; cz: number; mesh: THREE.Mesh; hitT: number }
interface DCrescent { pos: THREE.Vector3; vel: THREE.Vector3; mesh: THREE.Group; t: number; low: boolean }
interface DChain { mesh: THREE.Mesh; mat: THREE.MeshBasicMaterial; t: number; dur: number }
interface DHaloOrb { mesh: THREE.Group; ang: number; fireAt: number; fired: boolean; t: number }
interface DSlash { mesh: THREE.Mesh; mat: THREE.MeshBasicMaterial; t: number; max: number }
interface SeraphAct {
  kind: 'combo' | 'leap' | 'flail' | 'feathers' | 'judgment' | 'scream';
  t: number; step: number; n: number; hit: boolean;
  from: THREE.Vector3; to: THREE.Vector3;
}
/** phase 3 area attacks: full-height light pillars, ground shockwaves, scream shells */
interface SFx { kind: 'pillar' | 'wave' | 'shell'; mesh: THREE.Mesh; x: number; y: number; z: number; t: number; hit: boolean }
interface DKAct {
  kind: 'swatR' | 'swatL' | 'spike' | 'lunge' | 'smash' | 'swoop' | 'spin';
  stage: 'windup' | 'swing' | 'recover';
  t: number;
  yaw: number;
  tx: number;
  tz: number;
  dx: number;
  dz: number;
  hit: boolean;
  tele?: THREE.Mesh;
  sx?: number;
  sy?: number;
  sz?: number;
}
const LAVA_TOP = '#7f1d1d', LAVA_BOT = '#f97316', LAVA_FOG = '#7c2d12', LAVA_FLOOR = '#b91c1c';
const DK_TOP = new THREE.Color('#020005'), DK_BOT = new THREE.Color('#1a0028'), DK_FOG = new THREE.Color('#05000a'), DK_FLOOR = new THREE.Color('#3b0764');
const HEAVEN_TOP = new THREE.Color('#6db9ff'), HEAVEN_BOT = new THREE.Color('#fef3c7'), HEAVEN_FOG = new THREE.Color('#fdeec9'), HEAVEN_FLOOR = new THREE.Color('#a8821f');
function easeOutCubic(x: number) { return 1 - Math.pow(1 - x, 3); }
function easeInCubic(x: number) { return x * x * x; }
function easeOutBack(x: number) { const c1 = 1.70158, c3 = c1 + 1; return 1 + c3 * Math.pow(x - 1, 3) + c1 * Math.pow(x - 1, 2); }
function distToSeg2(px: number, pz: number, ax: number, az: number, bx: number, bz: number) {
  const vx = bx - ax, vz = bz - az, wx = px - ax, wz = pz - az;
  const l2 = vx * vx + vz * vz;
  const t = l2 > 0 ? Math.min(1, Math.max(0, (wx * vx + wz * vz) / l2)) : 0;
  return Math.hypot(px - (ax + vx * t), pz - (az + vz * t));
}
function decorateDarkKing(av: Avatar) {
  const bone = new THREE.MeshStandardMaterial({ color: '#0f0a16', roughness: 0.7, metalness: 0.4 });
  const glow = new THREE.MeshStandardMaterial({ color: '#f43f5e', emissive: '#f43f5e', emissiveIntensity: 1.6 });
  const crown = new THREE.Group();
  for (let k = 0; k < 7; k++) {
    const a = (k / 7) * Math.PI * 2;
    const sp = new THREE.Mesh(new THREE.ConeGeometry(0.05, 0.42, 5), k % 2 ? glow : bone);
    sp.position.set(Math.cos(a) * 0.16, 0.24, Math.sin(a) * 0.16);
    crown.add(sp);
  }
  crown.position.y = 0.12;
  av.head.add(crown);
  for (const sd of [-1, 1]) {
    const horn = new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.5, 6), bone);
    horn.position.set(0.14 * sd, 0.34, -0.02); horn.rotation.z = -0.5 * sd;
    av.head.add(horn);
    const pad = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.38, 5), bone);
    pad.position.set(0.34 * sd, 0.42, 0); pad.rotation.z = -1.1 * sd;
    av.spine.add(pad);
  }
  const cape = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.95, 0.06), new THREE.MeshStandardMaterial({ color: '#3f0a14', roughness: 0.9 }));
  cape.position.set(0, 0.2, -0.22); cape.rotation.x = 0.12;
  av.spine.add(cape);
  const chest = new THREE.Mesh(new THREE.OctahedronGeometry(0.1, 0), glow);
  chest.position.set(0, 0.28, 0.2);
  av.spine.add(chest);
  // long bone talons on both hands — the swats are real
  for (const el of [av.elL, av.elR]) {
    for (let k = -1; k <= 1; k++) {
      const claw = new THREE.Mesh(new THREE.ConeGeometry(0.05, 0.34, 5), bone);
      claw.position.set(k * 0.08, -0.4, 0.07);
      claw.rotation.x = 2.5;
      el.add(claw);
    }
  }
  av.visorMat.color.set('#1a0000');
  av.visorMat.emissive.set('#ff0033');
  av.visorMat.emissiveIntensity = 2;
  av.suitMat.color.set('#1e1b2e');
}

const CROWNS_NEED = 5;
const CHRONO_CD = 15;
const BOSS_WAVES = 3;
const ARENA_L = 80, ARENA_W = 40;
const GIMMICK_LABELS: Record<string, string> = {
  pendulum: '🪀 Wrecking Pendulums', sweeper: '🌀 Sweeper Bars', crusher: '🧱 Crushing Blocks', vortex: '🌪 Vortex Wells',
  portal: '🌀 Portals', lava: '🌋 Lava Pools', geyser: '💦 Geysers', tornado: '🌪 Tornado', updraft: '🪽 Updrafts',
  meteor: '☄️ Bouncing Meteors', lightning: '⚡ Chain Lightning', searchlight: '💡 Searchlights', reverse: '🔄 Reverse-G Zones', boss: '👑 Boss Fight',
  mine: '❄️ Frost Mines', conveyor: '⏩ Conveyor Belts', bumper: '🎱 Pinball Bumpers', rod: '⚡ Lightning Rods', current: '🌊 Ocean Currents',
};
interface Hazard {
  kind: 'pendulum' | 'sweeper' | 'crusher' | 'vortex' | 'portal' | 'lava' | 'geyser' | 'tornado' | 'updraft' | 'meteor' | 'lightning' | 'searchlight' | 'reverse' | 'mine' | 'conveyor' | 'bumper' | 'rod' | 'current';
  x: number; z: number; x2: number; z2: number; r: number; ph: number; mesh: THREE.Object3D; cdT: number;
  aux?: THREE.Object3D; obs?: Obs; base?: number;
  hw?: number; hd?: number; dx?: number; dz?: number; sp?: number; n?: number; tex?: THREE.Texture;
}
interface Tele { x: number; z: number; r: number; t: number; dur: number; kind: 'meteor' | 'lightning' | 'pound' | 'sweep'; mesh: THREE.Mesh }
interface Orb { mesh: THREE.Object3D; x: number; z: number; t: number }

// ---- physics constants (metres / seconds) ----
const R = 0.33;          // body radius (matches model shoulder width)
const H = 1.8;           // body height
const STEP = 0.45;       // auto step-up height
const G_UP = 30, G_DOWN = 50, G_CUT = 75;
const JUMP_V = 9.2;      // ≈1.4m jump
const SZ = 10;
const SUB = 1 / 120;     // physics substep (accurate hitboxes)
const DASH_DUR = 0.22, DASH_CD = 2.0, OOP_CD = 13, INVIS_CD = 15, INVIS_DUR = 4.0, IMP_CD = 10, SPEC_CD = 14;
const TAG_REACH = 0.22;

const DIFF: Record<Difficulty, number> = { easy: 0.8, normal: 1, hard: 1.15, insane: 1.3, hardcore: 1.5 };
const COIN_MULT: Record<Difficulty, number> = { easy: 1, normal: 1.5, hard: 2, insane: 3, hardcore: 4 };
const STYLES: ChaserStyle[] = ['hunter', 'interceptor', 'flanker', 'zoner'];
const PERSONAS: Persona[] = ['bold', 'normal', 'normal', 'patient', 'juker'];

const NAME_A = ['Swift', 'Shadow', 'Nova', 'Blaze', 'Echo', 'Vortex', 'Rogue', 'Drift', 'Zephyr', 'Onyx', 'Viper', 'Comet', 'Pulse', 'Raven', 'Flux', 'Jet', 'Storm', 'Ember'];
const NAME_B = ['', 'X', '99', 'Prime', 'Fox', 'Wolf', 'Runner', 'Jr', 'One', 'Zero', '_7', 'Ace'];

const clamp = (v: number, a: number, b: number) => (v < a ? a : v > b ? b : v);
const rand = (a: number, b: number) => a + Math.random() * (b - a);
const pick = <T,>(a: T[]) => a[Math.floor(Math.random() * a.length)];
const lerp = (a: number, b: number, k: number) => a + (b - a) * k;

function botName() { return `${pick(NAME_A)}${pick(NAME_B)}`; }

function interceptTime(cx: number, cz: number, rx: number, rz: number, vx: number, vz: number, s: number) {
  const dx = rx - cx, dz = rz - cz;
  const a = vx * vx + vz * vz - s * s;
  const b = 2 * (dx * vx + dz * vz);
  const c = dx * dx + dz * dz;
  let t = Infinity;
  if (Math.abs(a) < 1e-3) { if (b < 0) t = -c / b; }
  else {
    const disc = b * b - 4 * a * c;
    if (disc >= 0) {
      const sq = Math.sqrt(disc);
      const t1 = (-b - sq) / (2 * a), t2 = (-b + sq) / (2 * a);
      const ts = [t1, t2].filter((x) => x > 0);
      if (ts.length) t = Math.min(...ts);
    }
  }
  return Number.isFinite(t) ? t : (Math.sqrt(c) / s) * 2.5;
}

export interface GameCallbacks { onHud: (s: HudState) => void; onEvent: (e: GameEvent) => void }

export class Game {
  private renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera: THREE.PerspectiveCamera;
  private sun: THREE.DirectionalLight;
  private hemi: THREE.HemisphereLight;
  private sky: THREE.Mesh;
  private skyMat: THREE.ShaderMaterial;
  private world = new THREE.Group();
  private fpArms = new THREE.Group();
  private fpSuitMat = new THREE.MeshLambertMaterial({ color: '#3b82f6', transparent: true });
  private fpGloveMat = new THREE.MeshLambertMaterial({ color: '#20242c', transparent: true });
  private particles: THREE.Points | null = null;
  private partVel: Float32Array | null = null;
  private raf = 0;
  private last = 0;
  private hudT = 0;

  private s: Settings;
  private theme!: Theme;
  private owned: Set<string>;
  private L: number;
  private W: number;
  private obs: Obs[] = [];
  private pads: Pad[] = [];
  private ents: Ent[] = [];
  private player!: Ent;
  private decoys: Decoy[] = [];
  private coinList: Coin[] = [];
  private rings: Ring[] = [];
  private ghosts: Ghost[] = [];
  private bursts: Burst[] = [];
  private beams: Beam[] = [];
  private popSprites: PopSprite[] = [];
  private orbiters: THREE.Object3D[] = [];
  private burstGeo = new THREE.OctahedronGeometry(0.14, 0);
  private nextId = 1;
  private hazards: Hazard[] = [];
  private teles: Tele[] = [];
  private orbs: Orb[] = [];
  private crownList: { mesh: THREE.Object3D; x: number; z: number; got: boolean }[] = [];
  private crownsGot = 0;
  private gateWarned = false;
  private lastStand = false;
  private powerName = '';
  private powerT = 0;
  private orbT = 5;
  private boss: Ent | null = null;
  private hoop: { mesh: THREE.Object3D; x: number; y: number; z: number; t: number; dunk: boolean; dunkT: number } | null = null;
  private dunkAnim = 0;
  private darkMode = false;
  private darkPhase: number = 1;
  private darkWon = false;
  private pHp = 5;
  private pMaxHp = 5;
  private pInvuln = 0;
  private darkness = 0;
  private atkT = 0;
  private lastAtk = '';
  private heartG: THREE.Group | null = null;
  private heartCore: THREE.Group | null = null;
  private heartGlow: THREE.Mesh | null = null;
  private heartRing: THREE.Mesh | null = null;
  private heartState: 'hidden' | 'emerge' | 'open' | 'retract' = 'hidden';
  private heartT = 0;
  private heartY = 13;
  private heartHits = 0;
  private heartCd = 0;
  private heartPop = 0;
  private bodyCd = 0;
  private throneG: THREE.Group | null = null;
  private dShots: DShot[] = [];
  private dBeams: DBeam[] = [];
  private dZones: DZone[] = [];
  private dWells: DWell[] = [];
  private dLasers: DLaser[] = [];
  private dCrescents: DCrescent[] = [];
  private dChains: DChain[] = [];
  private dHaloOrbs: DHaloOrb[] = [];
  private dSlashes: DSlash[] = [];
  private dkAct: DKAct | null = null;
  private dkYaw = Math.PI;
  private dkStep = 0;
  private dkFlinch = 0;
  private dkEnraged = false;
  private darkCoinT = 0;
  private heaven = 0;
  private godForm = false;
  private godAct: SeraphAct | null = null;
  private sFx: SFx[] = [];
  private flail: THREE.Group | null = null;
  private flailChain: THREE.Group | null = null;
  private rig: SeraphRig | null = null;
  private stalk = new THREE.Vector2();
  private stagT = 0;
  private lastSeraph = '';
  private throneSpot: THREE.Vector3 | null = null;
  private throneHint = false;
  private garden = 0;
  private gardenBuilt = false;
  private stairObjs = new Set<THREE.Object3D>();
  private wingL: THREE.Group | null = null;
  private wingR: THREE.Group | null = null;
  private scytheG: THREE.Group | null = null;
  private haloG: THREE.Mesh | null = null;
  private godCore: THREE.Group | null = null;
  private godCoreCd = 0;
  private ascOrbs: { mesh: THREE.Group; x: number; z: number; t: number; cd: number }[] = [];
  private heavenG: THREE.Group | null = null;
  private stairMode = false;
  private stairsBuilt = false;
  private ascAvatar: Avatar | null = null;
  private ascGear: { wingL: THREE.Group; wingR: THREE.Group; scythe: THREE.Group; halo: THREE.Mesh } | null = null;
  private godAng = 0;
  private seenCuts = new Set<string>();
  private dSpawnQ: { t: number; x: number; z: number }[] = [];
  private cutObjs: THREE.Object3D[] = [];
  private cutOrbs: { g: THREE.Group; a0: number }[] = [];
  private cutSphere: THREE.Mesh | null = null;
  private cutCore: THREE.Group | null = null;
  private cutCam: { pos: THREE.Vector3; look: THREE.Vector3 } | null = null;
  private floorMat: THREE.MeshStandardMaterial | null = null;
  private gates: { group: THREE.Group; barrier: THREE.Mesh }[] = [];
  private gateY = 0;
  private gateOpen = false;
  private bossDefeated = false;
  private bossDead = false;
  private bossDeathT = 0;
  private timeScale = 1;
  private hitStopT = 0;
  private projectiles: { pos: THREE.Vector3; vel: THREE.Vector3; mesh: THREE.Object3D; t: number }[] = [];
  private animators: ((t: number, dt: number) => void)[] = [];
  private qi = 1;
  private qs = 1;
  private burstCap = 100;
  private ghostCap = 28;
  private fpBall!: THREE.Mesh;
  private ballGeo!: THREE.SphereGeometry;
  private ballMat!: THREE.MeshStandardMaterial;
  private dunkBalls: { mesh: THREE.Mesh; vel: THREE.Vector3; t: number }[] = [];
  private bossHurtT = 0;
  private bossDownT = 0;
  private bossRegenT = 0;
  private cut: DCut | null = null;
  private cine: { root: HTMLDivElement; bars: HTMLDivElement[]; flash: HTMLDivElement; lines: HTMLDivElement; card: HTMLDivElement; title: HTMLDivElement; sub: HTMLDivElement } | null = null;
  private cineCut: DCut | null = null;
  private cineTitleCut: DCut | null = null;
  private cineShotT = 0;
  private cineTitleT = 0;
  private cineKick = 0;
  private cineFlashA = 0;
  private cloudTex: THREE.Texture | null = null;
  private walkOut = false;
  private door: { x: number; z: number; group: THREE.Group; glow: THREE.Mesh; t: number } | null = null;
  private advanceT = 0;
  private waves: { x: number; z: number; r: number; maxR: number; hit: Set<number> }[] = [];
  private meteors: { pos: THREE.Vector3; vel: THREE.Vector3; mesh: THREE.Object3D }[] = [];
  private meteorGeo = new THREE.IcosahedronGeometry(0.55, 1);

  level: number;
  private phase: Phase = 'countdown';
  private phaseT = 3;
  private lastBeep = 4;
  private round = 1;
  private maxRounds = 12;
  private dir: 1 | -1 = 1;
  private timeLeft = 30;
  private roundTime = 30;
  private timeT = 0;
  private clock = 0;
  private m = 1;
  private skill = 0.5;
  private windX = 0;
  private assignT = 0;

  score: number;
  coins: number;
  private levelScore = 0;
  private levelCoins = 0;
  private crossings = 0;
  private tags = 0;
  private ankleBreaks = 0;
  private need = 1;
  private velHist: { t: number; vx: number; vz: number }[] = [];
  private velHistT = 0;

  private keys = new Set<string>();
  private touchMove = { x: 0, y: 0 };
  private pendLook = { x: 0, y: 0 };
  private lastDx = 0;
  private lastDy = 0;
  private lockAt = 0;
  private yaw = Math.PI;
  private pitch = 0;
  private jumpBuf = 0;
  paused = false;
  private shake = 0;
  private dashFx = 0;
  private fov = 74;
  private roll = 0;
  private dipY = 0;
  private dipV = 0;
  private armDash = 0;
  private locked = false;
  private disposed = false;

  constructor(private container: HTMLElement, settings: Settings, owned: string[], level: number, score: number, coins: number, private cb: GameCallbacks, private touch: boolean, seenCuts: string[] = []) {
    this.s = settings;
    this.owned = new Set(owned);
    this.seenCuts = new Set(seenCuts);
    this.L = ARENA_L;
    this.W = ARENA_W;
    this.level = level;
    this.score = score;
    this.coins = coins;

    const qual = settings.quality ?? 'medium';
    this.qi = qual === 'low' ? 0 : qual === 'high' ? 2 : 1;
    this.qs = [0.35, 0.7, 1][this.qi];
    this.burstCap = [50, 90, 140][this.qi];
    this.ghostCap = [12, 26, 44][this.qi];
    const shadowsOn = settings.shadows && this.qi > 0;
    this.renderer = new THREE.WebGLRenderer({ antialias: this.qi > 0 && !touch, powerPreference: this.qi === 0 ? 'low-power' : 'high-performance' });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, [0.75, 1.25, touch ? 1.5 : 2][this.qi]));
    this.renderer.setSize(container.clientWidth, container.clientHeight);
    this.renderer.shadowMap.enabled = shadowsOn;
    this.renderer.shadowMap.type = this.qi === 2 ? THREE.PCFSoftShadowMap : THREE.PCFShadowMap;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.05;
    container.appendChild(this.renderer.domElement);
    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.touchAction = 'none';

    this.camera = new THREE.PerspectiveCamera(74, container.clientWidth / container.clientHeight, 0.05, 900);
    this.camera.rotation.order = 'YXZ';
    this.scene.add(this.camera);
    this.scene.fog = new THREE.Fog('#cfe9ff', 90, 300);

    this.skyMat = new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false, fog: false,
      uniforms: { top: { value: new THREE.Color('#3b8eea') }, bottom: { value: new THREE.Color('#cfe9ff') } },
      vertexShader: 'varying vec3 vP; void main(){ vP = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
      fragmentShader: 'uniform vec3 top; uniform vec3 bottom; varying vec3 vP; void main(){ float h = clamp(vP.y*1.4+0.15,0.0,1.0); gl_FragColor = vec4(mix(bottom, top, pow(h,0.8)),1.0); }',
    });
    this.sky = new THREE.Mesh(new THREE.SphereGeometry(700, 24, 12), this.skyMat);
    this.sky.renderOrder = -1;
    this.scene.add(this.sky);

    this.hemi = new THREE.HemisphereLight('#ffffff', '#55704a', 1.0);
    this.scene.add(this.hemi);
    this.sun = new THREE.DirectionalLight('#fff4e0', 1.6);
    this.sun.castShadow = shadowsOn;
    this.sun.shadow.mapSize.set([512, 1024, 2048][this.qi], [512, 1024, 2048][this.qi]);
    const sc = this.sun.shadow.camera;
    sc.left = -40; sc.right = 40; sc.top = 40; sc.bottom = -40; sc.near = 1; sc.far = 200;
    sc.updateProjectionMatrix();
    this.sun.shadow.bias = -0.0006;
    this.sun.shadow.normalBias = 0.02;
    this.scene.add(this.sun, this.sun.target);
    this.scene.add(this.world);

    this.buildArms();
    this.buildBalls();
    this.bindInput();
    this.startLevel(level);
    this.last = performance.now();
    this.loop = this.loop.bind(this);
    this.raf = requestAnimationFrame(this.loop);
    (window as unknown as { __hv: Game }).__hv = this;
  }

  /** test helper: advance the simulation deterministically */
  simulate(seconds: number, step = 1 / 60) { for (let t = 0; t < seconds; t += step) this.update(step); }
  debugState() {
    return {
      phase: this.phase, round: this.round, level: this.level, timeLeft: this.timeLeft,
      runners: this.ents.filter((e) => !e.chaser && !e.out).length,
      safe: this.ents.filter((e) => e.safe).length,
      out: this.ents.filter((e) => e.out).length,
      chasers: this.ents.filter((e) => e.chaser && !e.out && !(e.isBoss && (this.bossDefeated || this.bossDead))).length,
      player: { x: this.player.pos.x, y: this.player.pos.y, z: this.player.pos.z, vz: this.player.vel.z },
      maxBotSpeed: Math.max(...this.ents.filter((e) => !e.isPlayer).map((e) => Math.hypot(e.vel.x, e.vel.z))),
    };
  }

  setOwned(list: string[]) { this.owned = new Set(list); this.emitHud(); }
  private has(id: string) {
    if (this.s.difficulty === 'hardcore' && !HARDCORE_ABILITIES.has(id)) return false;
    return this.owned.has(id);
  }

  // ================= WORLD =================
  private buildBalls() {
    this.ballGeo = new THREE.SphereGeometry(0.15, 18, 14);
    (this.ballGeo as THREE.BufferGeometry & { _shared?: boolean })._shared = true;
    this.ballMat = new THREE.MeshStandardMaterial({ map: basketballTexture(), roughness: 0.75 });
    this.fpBall = new THREE.Mesh(this.ballGeo, this.ballMat);
    this.fpBall.scale.setScalar(1.25);
    this.fpBall.visible = false;
    this.camera.add(this.fpBall);
  }

  private buildArms() {
    const mk = (side: number) => {
      const g = new THREE.Group();
      const fore = new THREE.Mesh(new THREE.CapsuleGeometry(0.038, 0.26, 4, 10), this.fpSuitMat);
      fore.rotation.x = Math.PI / 2;
      fore.position.z = -0.12;
      const glove = new THREE.Mesh(new THREE.SphereGeometry(0.05, 12, 10), this.fpGloveMat);
      glove.position.z = -0.3;
      glove.scale.set(1, 0.85, 1.2);
      g.add(fore, glove);
      g.position.set(0.28 * side, -0.3, -0.3);
      g.rotation.y = -0.1 * side;
      return g;
    };
    this.fpArms.add(mk(-1), mk(1));
    this.camera.add(this.fpArms);
  }

  private clearWorld() {
    (this.burstGeo as THREE.BufferGeometry & { _shared?: boolean })._shared = true;
    this.world.traverse((o) => {
      const m = o as THREE.Mesh;
      if (m.geometry && !(m.geometry as THREE.BufferGeometry & { _shared?: boolean })._shared) m.geometry.dispose();
    });
    this.world.clear();
    this.ents = []; this.decoys = []; this.coinList = []; this.rings = []; this.ghosts = []; this.pads = [];
    this.bursts = []; this.beams = []; this.popSprites = []; this.orbiters = [];
    this.particles = null;
    this.hoop = null; this.teles = []; this.orbs = []; this.crownList = []; this.hazards = []; this.boss = null;
    this.gates = []; this.gateY = 0; this.gateOpen = false; this.bossDefeated = false; this.bossDead = false; this.bossDeathT = 0; this.timeScale = 1; this.meteors = []; this.projectiles = []; this.waves = []; this.animators = []; this.dunkBalls = []; this.cut = null; this.walkOut = false; this.door = null; this.heartG = null; this.heartCore = null; this.heartGlow = null; this.heartRing = null; this.throneG = null; this.dShots = []; this.dBeams = []; this.dZones = []; this.dWells = []; this.dLasers = []; this.dCrescents = []; this.dChains = []; this.dHaloOrbs = []; this.dSlashes = []; this.dkAct = null; this.dSpawnQ = []; this.cutObjs = []; this.cutOrbs = []; this.cutSphere = null; this.cutCore = null; this.cutCam = null; this.darkness = 0; this.heaven = 0; this.godForm = false; this.godAct = null; this.wingL = null; this.wingR = null; this.scytheG = null; this.haloG = null; this.godCore = null; this.godCoreCd = 0; this.ascOrbs = []; this.heavenG = null; this.stairMode = false; this.stairsBuilt = false; this.ascAvatar = null; this.godAng = 0; this.sFx = []; this.flail = null; this.flailChain = null; this.rig = null; this.throneSpot = null; this.throneHint = false; this.garden = 0; this.gardenBuilt = false; this.stairObjs.clear();
  }

  private applyTheme() {
    const t = this.theme;
    this.skyMat.uniforms.top.value.set(t.skyTop);
    this.skyMat.uniforms.bottom.value.set(t.skyBottom);
    const fog = this.scene.fog as THREE.Fog;
    fog.color.set(t.fog); fog.near = t.fogNear; fog.far = t.fogFar;
    this.hemi.intensity = t.hemi;
    this.hemi.color.set(t.night ? '#7d8bc4' : '#ffffff');
    this.hemi.groundColor.set(t.grassA);
    this.sun.intensity = t.sun;
    this.sun.color.set(t.sunColor);
  }

  private addObs(o: Obs, color: string, glow = false, moving = false): THREE.Mesh {
    this.obs.push(o);
    let m: THREE.Mesh;
    const isNeon = this.theme.id === 'neon' || this.theme.id === 'arcade';
    const isGold = this.theme.id === 'coliseum' && (color === '#f59e0b' || glow);
    const isMagma = this.theme.id === 'foundry' && glow;
    const mat = new THREE.MeshStandardMaterial({
      color,
      roughness: isGold ? 0.35 : 0.72,
      metalness: isGold ? 0.65 : isNeon ? 0.2 : 0.05,
      emissive: isNeon ? color : isMagma ? '#ea580c' : isGold ? '#b45309' : '#000000',
      emissiveIntensity: isNeon ? 0.42 : isMagma ? 0.55 : isGold ? 0.32 : 0,
    });
    if (o.kind === 'cyl') {
      m = new THREE.Mesh(new THREE.CylinderGeometry(o.r, o.r * 1.05, o.h, 20), mat);
      m.position.set(o.cx, o.h / 2, o.cz);
    } else {
      const w = o.x1 - o.x0, d = o.z1 - o.z0;
      m = new THREE.Mesh(new RoundedBoxGeometry(w, o.h, d, 2, Math.min(0.18, o.h / 4, w / 4, d / 4)), mat);
      m.position.set((o.x0 + o.x1) / 2, o.h / 2, (o.z0 + o.z1) / 2);
    }
    m.castShadow = true;
    m.receiveShadow = true;
    this.world.add(m);
    // glowing top cap so every obstacle has an effect, not just a plain shape
    if (!moving) {
      const capMat = new THREE.MeshBasicMaterial({ color: this.theme.zoneA, transparent: true, opacity: 0.75, depthWrite: false });
      let cap: THREE.Mesh;
      if (o.kind === 'cyl') {
        cap = new THREE.Mesh(new THREE.TorusGeometry(o.r * 0.9, 0.05, 6, 24), capMat);
        cap.rotation.x = Math.PI / 2;
        cap.position.set(o.cx, o.h + 0.04, o.cz);
      } else {
        cap = new THREE.Mesh(new THREE.BoxGeometry((o.x1 - o.x0) * 0.7, 0.05, (o.z1 - o.z0) * 0.7), capMat);
        cap.position.set((o.x0 + o.x1) / 2, o.h + 0.04, (o.z0 + o.z1) / 2);
      }
      this.world.add(cap);
    }
    return m;
  }

  private box(cx: number, cz: number, w: number, d: number, h: number): Obs {
    return { kind: 'box', x0: cx - w / 2, x1: cx + w / 2, z0: cz - d / 2, z1: cz + d / 2, cx, cz, r: Math.max(w, d) / 2, h };
  }
  private cyl(cx: number, cz: number, r: number, h: number): Obs {
    return { kind: 'cyl', x0: cx - r, x1: cx + r, z0: cz - r, z1: cz + r, cx, cz, r, h };
  }
  private overlaps(o: Obs, gap: number) {
    return this.obs.some((b) => o.x0 < b.x1 + gap && o.x1 > b.x0 - gap && o.z0 < b.z1 + gap && o.z1 > b.z0 - gap);
  }

  private buildLayout() {
    const { L, W, theme } = this;
    const cols = theme.obstacle;
    this.obs = [];
    if (!this.s.obstacles) return;
    const area = L * W;
    const lvlBonus = Math.min(5, Math.floor(this.level / 3));
    const tryPlace = (mk: () => Obs, n: number, gap = 2.6) => {
      let placed = 0, tries = 0;
      while (placed < n && tries++ < n * 40) {
        const o = mk();
        if (o.z0 < 5 || o.z1 > L - 5 || o.x0 < -W / 2 + 2.5 || o.x1 > W / 2 - 2.5) continue;
        if (this.overlaps(o, gap)) continue;
        this.addObs(o, pick(cols));
        placed++;
      }
    };
    switch (theme.layout) {
      case 'scatter':
        tryPlace(() => this.box(rand(-W / 2, W / 2), rand(0, L), rand(1.6, 4.5), rand(1.6, 3.5), pick([1.0, 1.0, 2.4, 3.4])), Math.round(area / 320) + lvlBonus);
        break;
      case 'pillars': {
        const sp = 6.5;
        for (let z = 9; z < L - 6; z += sp) {
          const off = (Math.round(z / sp) % 2) * sp / 2;
          for (let x = -W / 2 + 4 + off; x < W / 2 - 3; x += sp) {
            if (Math.random() < 0.38) continue;
            const o = this.cyl(x + rand(-1, 1), z + rand(-1, 1), rand(0.5, 1.0), rand(3.5, 6));
            if (!this.overlaps(o, 1.8)) this.addObs(o, pick(cols));
          }
        }
        break;
      }
      case 'open':
        tryPlace(() => this.cyl(rand(-W / 2, W / 2), rand(0, L), rand(0.8, 1.6), pick([1.0, 2.2])), Math.round(area / 650) + lvlBonus, 5);
        break;
      case 'trenches': {
        for (let z = 12; z < L - 8; z += rand(11, 15)) {
          const low = Math.random() < 0.5;
          const h = low ? 1.0 : 2.6;
          const gaps = low ? 0 : 2 + Math.floor(Math.random() * 2);
          const gx: number[] = [];
          for (let i = 0; i < gaps; i++) gx.push(rand(-W / 2 + 3, W / 2 - 3));
          gx.sort((a, b) => a - b);
          let x = -W / 2 + 2.5;
          const gw = 4.2;
          const segs: [number, number][] = [];
          for (const g of gx) { if (g - gw / 2 > x + 1) segs.push([x, g - gw / 2]); x = Math.max(x, g + gw / 2); }
          if (W / 2 - 2.5 > x + 1) segs.push([x, W / 2 - 2.5]);
          if (low) { segs.length = 0; let xx = -W / 2 + 2.5; while (xx < W / 2 - 4) { const len = rand(5, 10); segs.push([xx, Math.min(W / 2 - 2.5, xx + len)]); xx += len + rand(2.5, 4); } }
          for (const [a, b] of segs) this.addObs(this.box((a + b) / 2, z, b - a, 0.9, h), pick(cols));
        }
        break;
      }
      case 'platforms':
        tryPlace(() => this.box(rand(-W / 2, W / 2), rand(0, L), rand(3, 6), rand(3, 6), 1.0), Math.round(area / 420), 3);
        tryPlace(() => this.box(rand(-W / 2, W / 2), rand(0, L), rand(1.5, 2.5), rand(1.5, 2.5), 2.6), Math.round(area / 900) + lvlBonus, 3);
        break;
      case 'dunes':
        tryPlace(() => this.box(rand(-W / 2, W / 2), rand(0, L), rand(3, 7), rand(2, 4), pick([0.4, 0.4, 0.9])), Math.round(area / 260), 2);
        tryPlace(() => this.box(rand(-W / 2, W / 2), rand(0, L), rand(1.5, 3), rand(1.5, 3), 3), Math.round(area / 1200) + lvlBonus, 3);
        break;
      case 'rings': {
        const cx = 0, cz = L / 2;
        for (const rr of [W * 0.18, W * 0.36]) {
          const n = Math.round((Math.PI * 2 * rr) / 4.2);
          for (let i = 0; i < n; i++) {
            if (i % 4 === 0) continue;
            const a = (i / n) * Math.PI * 2;
            const o = this.cyl(cx + Math.cos(a) * rr, cz + Math.sin(a) * rr * (L / W) * 0.6, 0.7, rr < W * 0.2 ? 1.0 : 3.2);
            if (o.z0 > 4 && o.z1 < L - 4 && Math.abs(o.cx) < W / 2 - 2 && !this.overlaps(o, 1.2)) this.addObs(o, pick(cols));
          }
        }
        this.addObs(this.cyl(cx, cz, 1.6, 4.5), '#ec4899', true);
        break;
      }
      case 'craters': {
        // Low-G lunar monoliths & crater rims you can bound clean over
        tryPlace(() => this.cyl(rand(-W / 2, W / 2), rand(0, L), rand(1.4, 2.5), 0.75), Math.round(area / 360), 3.2);
        tryPlace(() => this.box(rand(-W / 2, W / 2), rand(0, L), rand(1.2, 2.2), rand(1.2, 2.2), rand(3.5, 6.2)), Math.round(area / 450) + lvlBonus, 3.0);
        break;
      }
      case 'foundry': {
        // Industrial obsidian foundry: flanking furnace pillars + stepped central forge bridges
        for (let z = 12; z < L - 10; z += 14) {
          for (const s of [-1, 1]) {
            const x = s * (W * 0.3);
            const o = this.box(x, z, 2.4, 2.4, rand(3.8, 5.8));
            if (!this.overlaps(o, 1.5)) this.addObs(o, '#292524', true);
          }
          const midBridge = this.box(rand(-W * 0.14, W * 0.14), z + 5, rand(5, 8), 2.6, 1.0);
          if (midBridge.z1 < L - 6 && !this.overlaps(midBridge, 2.0)) this.addObs(midBridge, '#57241a', true);
        }
        tryPlace(() => this.box(rand(-W / 2, W / 2), rand(0, L), rand(2, 4), rand(1.5, 2.5), 1.1), Math.round(area / 550), 2.8);
        break;
      }
      case 'skyway': {
        // High-altitude multi-tier parkour decks
        tryPlace(() => this.box(rand(-W / 2, W / 2), rand(0, L), rand(4, 7), rand(4, 7), 1.0), Math.round(area / 380), 2.6);
        tryPlace(() => this.box(rand(-W / 2, W / 2), rand(0, L), rand(3, 5.5), rand(3, 5.5), 2.1), Math.round(area / 520), 2.6);
        tryPlace(() => this.cyl(rand(-W / 2, W / 2), rand(0, L), rand(1.1, 1.7), 3.3), Math.round(area / 900) + lvlBonus, 2.8);
        break;
      }
      case 'coliseum': {
        // THE HUSS COLISEUM — epic grand finale arena!
        const cz = L / 2;
        // Centerpiece stepped golden citadel (climbable / vaultable!)
        this.addObs(this.box(0, cz, 8.5, 8.5, 0.9), '#2e243d');
        this.addObs(this.box(0, cz, 4.8, 4.8, 1.8), '#b45309', true);
        this.addObs(this.cyl(0, cz, 1.25, 5.5), '#f59e0b', true);
        // Grand symmetrical coliseum obelisk colonnade
        for (let z = 12; z < L - 10; z += 13) {
          if (Math.abs(z - cz) < 8) continue;
          for (const s of [-1, 1]) {
            const x = s * (W * 0.28);
            this.addObs(this.cyl(x, z, 0.9, 6.2), '#2e243d');
            // low vaulting plinths alternating in center lanes
            if (Math.round(z / 13) % 2 === 0) {
              const b = this.box(s * (W * 0.11), z, 3.6, 1.4, 1.05);
              if (!this.overlaps(b, 1.6)) this.addObs(b, '#7f1d1d', true);
            }
          }
        }
        // Flanking grand arches / barrier blocks
        tryPlace(() => this.box(rand(-W / 2, W / 2), rand(0, L), rand(2.2, 4.2), rand(1.4, 2.2), pick([1.0, 2.4])), Math.round(area / 500) + lvlBonus, 3.2);
        break;
      }
    }
  }

  private buildPads() {
    const { theme, L, W } = this;
    const add = (type: 'jump' | 'speed', n: number) => {
      let tries = 0, placed = 0;
      while (placed < n && tries++ < 200) {
        const x = rand(-W / 2 + 3, W / 2 - 3), z = rand(8, L - 8);
        const r = type === 'jump' ? 1.1 : 1.3;
        const probe = this.box(x, z, r * 2 + 1, (type === 'speed' ? 5 : r * 2) + 1, 1);
        if (this.overlaps(probe, 0.5) || this.pads.some((p) => Math.hypot(p.x - x, p.z - z) < 6)) continue;
        let mesh: THREE.Object3D;
        if (type === 'jump') {
          const g = new THREE.Group();
          const base = new THREE.Mesh(new THREE.CylinderGeometry(r, r, 0.12, 24), new THREE.MeshStandardMaterial({ color: '#1f2937' }));
          base.position.y = 0.06;
          const glow = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.75, r * 0.75, 0.14, 24), new THREE.MeshBasicMaterial({ color: '#22d3ee' }));
          glow.position.y = 0.08;
          const ring = new THREE.Mesh(new THREE.TorusGeometry(r * 0.6, 0.05, 6, 24), new THREE.MeshBasicMaterial({ color: '#e0f2fe' }));
          ring.rotation.x = Math.PI / 2; ring.position.y = 0.4;
          g.add(base, glow, ring);
          mesh = g;
        } else {
          const tex = textTexture('▲  ▲  ▲', '#fef08a', '#ca8a04');
          tex.rotation = 0;
          const m = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.06, 5), [null, null, new THREE.MeshBasicMaterial({ map: tex }), null, null, null].map((x) => x ?? new THREE.MeshBasicMaterial({ color: '#a16207' })));
          m.position.y = 0.03;
          mesh = m;
        }
        mesh.position.x = x; mesh.position.z = z;
        this.world.add(mesh);
        this.pads.push({ x, z, r, w: 2.4, d: 5, type, mesh });
        placed++;
      }
    };
    add('jump', theme.jumpPads ? theme.jumpPads + Math.floor(this.L / 60) : 0);
    add('speed', theme.speedPads ? theme.speedPads + Math.floor(this.L / 60) : 0);
  }

  private buildParticles() {
    const w = this.theme.weather;
    if (w === 'none') return;
    const n = Math.round((w === 'dust' || w === 'rain' ? 900 : w === 'snow' ? 1100 : w === 'embers' || w === 'gold' || w === 'bubbles' ? 420 : 300) * this.qs);
    const pos = new Float32Array(n * 3);
    this.partVel = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      pos[i * 3] = rand(-35, 35); pos[i * 3 + 1] = rand(0, 20); pos[i * 3 + 2] = rand(-35, 35);
      this.partVel[i * 3] = rand(-0.3, 0.3); this.partVel[i * 3 + 1] = rand(-0.3, 0.3); this.partVel[i * 3 + 2] = rand(-0.3, 0.3);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const color =
      w === 'snow' ? '#ffffff' :
      w === 'rain' ? '#9fb8d6' :
      w === 'bubbles' ? '#a5f3fc' :
      w === 'dust' ? '#e7c98f' :
      w === 'embers' ? '#fb923c' :
      w === 'stars' ? '#e0f2fe' :
      w === 'gold' ? '#fde047' :
      w === 'fireflies' ? '#fde68a' : '#c084fc';
    const size = w === 'rain' ? 0.07 : w === 'bubbles' ? 0.2 : w === 'snow' ? 0.12 : w === 'dust' ? 0.09 : w === 'gold' || w === 'embers' ? 0.16 : 0.14;
    const additive = w === 'fireflies' || w === 'sparks' || w === 'embers' || w === 'stars' || w === 'gold';
    const mat = new THREE.PointsMaterial({ color, size, transparent: true, opacity: w === 'dust' ? 0.55 : 0.9, depthWrite: false, blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending });
    this.particles = new THREE.Points(g, mat);
    this.particles.frustumCulled = false;
    this.world.add(this.particles);
  }


  private buildSpectacle() {
    const { L, W, theme } = this;
    const std = (c: string, e = 0.3, m = 0.1) => new THREE.MeshStandardMaterial({ color: c, emissive: c, emissiveIntensity: e, roughness: 0.5, metalness: m });
    const basic = (c: string, o = 0.85) => new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: o });
    const add = (o: THREE.Object3D) => this.world.add(o);

    if (theme.id === 'foundry') {
      // magma pillars + lava fountains + central furnace
      for (const z of [L * 0.3, L * 0.7]) for (const s of [-1, 1]) {
        const x = s * (W * 0.34);
        const pil = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.4, 9, 8), std('#292524', 0.15));
        pil.position.set(x, 4.5, z); pil.castShadow = true; add(pil);
        const cap = new THREE.Mesh(new THREE.OctahedronGeometry(1.2, 0), std('#f97316', 1.1));
        cap.position.set(x, 9.6, z); add(cap);
        this.animators.push((t) => { cap.rotation.y = t * 1.4; cap.position.y = 9.6 + Math.sin(t * 2 + z) * 0.4; });
      }
      const furnace = new THREE.Mesh(new THREE.CylinderGeometry(3, 3.6, 5, 10), std('#44403c', 0.1));
      furnace.position.set(0, 2.5, L / 2); add(furnace);
      const mouth = new THREE.Mesh(new THREE.CircleGeometry(2.2, 20), basic('#f97316', 0.95));
      mouth.rotation.x = -Math.PI / 2; mouth.position.set(0, 5.05, L / 2); add(mouth);
      this.animators.push((t) => { (mouth.material as THREE.MeshBasicMaterial).opacity = 0.75 + Math.sin(t * 5) * 0.2; });
      for (let i = 0; i < 5; i++) {
        const x = rand(-W * 0.3, W * 0.3), z = rand(L * 0.15, L * 0.85);
        const f = new THREE.Mesh(new THREE.ConeGeometry(0.8, 3.5, 8, 1, true), basic('#fb923c', 0.5));
        f.position.set(x, 1.75, z); add(f);
        this.animators.push((t) => { f.scale.y = 0.7 + Math.sin(t * 4 + i * 1.7) * 0.45; f.rotation.y = t * 2; });
      }
    } else if (theme.id === 'skyway') {
      // floating islands + windmill
      const islMat = std('#e0f2fe', 0.05);
      for (let i = 0; i < 6; i++) {
        const x = rand(-W * 0.4, W * 0.4), z = rand(L * 0.1, L * 0.9), y = rand(5, 11);
        const isl = new THREE.Mesh(new THREE.CylinderGeometry(rand(2.5, 4), rand(1, 1.8), 1.2, 7), islMat);
        isl.position.set(x, y, z); add(isl);
        const tree = new THREE.Mesh(new THREE.IcosahedronGeometry(1.1, 0), std('#2f7d3a', 0.05));
        tree.position.set(x, y + 1.4, z); add(tree);
        this.animators.push((t) => { isl.position.y = y + Math.sin(t * 0.8 + i) * 0.5; tree.position.y = isl.position.y + 1.4; });
      }
      const wm = new THREE.Group();
      wm.position.set(W / 2 + 14, 12, L / 2);
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.5, 12, 8), std('#64748b', 0.05));
      pole.position.y = -6; wm.add(pole);
      const blades = new THREE.Group();
      for (let i = 0; i < 4; i++) {
        const bl = new THREE.Mesh(new THREE.BoxGeometry(0.5, 5, 0.1), std('#f8fafc', 0.1));
        bl.position.y = 2.5;
        const holder = new THREE.Group(); holder.rotation.z = (i / 4) * Math.PI * 2; holder.add(bl);
        blades.add(holder);
      }
      wm.add(blades); add(wm);
      this.animators.push((t) => { blades.rotation.z = t * 1.1; });
    } else if (theme.id === 'carnival') {
      // ferris wheel + tents + string lights
      const fw = new THREE.Group();
      fw.position.set(0, 13, L / 2 + 26);
      const wheel = new THREE.Group();
      const rim = new THREE.Mesh(new THREE.TorusGeometry(9, 0.3, 8, 40), std('#fde047', 0.5));
      wheel.add(rim);
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2;
        const spoke = new THREE.Mesh(new THREE.BoxGeometry(0.18, 9, 0.18), std('#f472b6', 0.4));
        spoke.position.set(Math.cos(a) * 4.5, Math.sin(a) * 4.5, 0);
        spoke.rotation.z = a - Math.PI / 2;
        wheel.add(spoke);
        const cab = new THREE.Mesh(new THREE.BoxGeometry(1.6, 1.6, 1.6), std(['#f43f5e', '#facc15', '#22c55e', '#60a5fa'][i % 4], 0.4));
        cab.position.set(Math.cos(a) * 9, Math.sin(a) * 9, 0);
        wheel.add(cab);
      }
      fw.add(wheel);
      const legL = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.3, 13, 6), std('#64748b', 0.05));
      legL.position.set(-4, -6.5, 0); legL.rotation.z = 0.35; fw.add(legL);
      const legR = legL.clone(); legR.position.x = 4; legR.rotation.z = -0.35; fw.add(legR);
      add(fw);
      this.animators.push((t) => { wheel.rotation.z = t * 0.35; });
      for (const s of [-1, 1]) {
        const tent = new THREE.Mesh(new THREE.ConeGeometry(5, 6, 10), std(s < 0 ? '#f43f5e' : '#facc15', 0.25));
        tent.position.set(s * (W / 2 + 12), 3, L * (s < 0 ? 0.25 : 0.75)); add(tent);
        const flag = new THREE.Mesh(new THREE.ConeGeometry(0.8, 1.6, 6), std('#ffffff', 0.3));
        flag.position.set(s * (W / 2 + 12), 6.8, L * (s < 0 ? 0.25 : 0.75)); add(flag);
      }
      // string lights along the walls
      for (let i = 0; i <= 10; i++) {
        const z = (i / 10) * L;
        for (const s of [-1, 1]) {
          const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.22, 8, 6), basic(['#fde047', '#f472b6', '#60a5fa', '#4ade80'][i % 4], 0.95));
          bulb.position.set(s * (W / 2 + 0.2), 2.2 + Math.sin(i * 1.3) * 0.4, z); add(bulb);
        }
      }
    } else if (theme.id === 'rift') {
      // glitch cubes + rift crystals
      for (let i = 0; i < 10; i++) {
        const x = rand(-W * 0.45, W * 0.45), z = rand(L * 0.05, L * 0.95), y = rand(3, 12);
        const cube = new THREE.Mesh(new THREE.BoxGeometry(rand(0.8, 1.8), rand(0.8, 1.8), rand(0.8, 1.8)), std(['#a855f7', '#6366f1', '#ec4899'][i % 3], 0.7));
        cube.position.set(x, y, z); add(cube);
        this.animators.push((t) => { cube.rotation.x = t * (0.5 + i * 0.07); cube.rotation.y = t * (0.7 + i * 0.05); cube.position.y = y + Math.sin(t * 1.3 + i) * 0.6; });
      }
      for (let i = 0; i < 5; i++) {
        const x = rand(-W * 0.35, W * 0.35), z = rand(L * 0.15, L * 0.85);
        const cry = new THREE.Mesh(new THREE.OctahedronGeometry(1.4, 0), std('#d946ef', 1.0));
        cry.scale.y = 2.2; cry.position.set(x, 3.2, z); add(cry);
        this.animators.push((t) => { cry.rotation.y = t * 0.9; cry.position.y = 3.2 + Math.sin(t * 1.8 + i * 2) * 0.4; });
      }
    } else if (theme.id === 'thunder') {
      // storm clouds + lightning flashes + rain streaks
      const cloudMat = new THREE.MeshLambertMaterial({ color: '#1e293b', flatShading: true });
      for (let i = 0; i < 10; i++) {
        const c = new THREE.Mesh(new THREE.IcosahedronGeometry(rand(4, 7), 1), cloudMat);
        c.scale.y = 0.45;
        c.position.set(rand(-W * 0.6, W * 0.6), rand(16, 24), rand(-10, L + 10));
        add(c);
        this.animators.push((t) => { c.position.x += Math.sin(t * 0.3 + i) * 0.008; });
      }
      const flash = new THREE.PointLight('#e0f2fe', 0, 120, 1.2);
      flash.position.set(0, 20, L / 2); add(flash);
      let nextFlash = 2;
      this.animators.push((_t, dt) => {
        nextFlash -= dt;
        if (nextFlash <= 0) {
          nextFlash = rand(1.5, 4);
          flash.intensity = 260;
          flash.position.set(rand(-W / 2, W / 2), 20, rand(0, L));
          if (Math.random() < 0.5) sfx.shock();
        }
        flash.intensity = Math.max(0, flash.intensity - dt * 900);
      });
    } else if (theme.id === 'arcade') {
      const signMat = new THREE.MeshBasicMaterial({ map: textTexture('INSERT COIN', '#f9a8d4', 'rgba(15,10,40,0.85)'), transparent: true, side: THREE.DoubleSide });
      for (const [z, ry] of [[L + 20, 0], [-20, Math.PI]] as [number, number][]) {
        const sign = new THREE.Mesh(new THREE.PlaneGeometry(24, 6), signMat);
        sign.position.set(0, 15, z); sign.rotation.y = ry; add(sign);
      }
      this.animators.push((t) => { signMat.opacity = 0.7 + Math.sin(t * 6) * 0.3; });
      for (let i = 0; i < 14; i++) {
        const cube = new THREE.Mesh(new THREE.BoxGeometry(1.2, 1.2, 1.2), std(['#f472b6', '#22d3ee', '#facc15', '#a78bfa'][i % 4], 0.8));
        const bx = (i % 2 ? 1 : -1) * rand(W * 0.55, W * 1.1), bz = rand(-8, L + 8), by = rand(3, 12);
        cube.position.set(bx, by, bz); add(cube);
        this.animators.push((t) => { cube.rotation.x = t * 0.8 + i; cube.rotation.y = t * 1.1; cube.position.y = by + Math.sin(t * 1.5 + i) * 0.7; });
      }
    } else if (theme.id === 'abyss') {
      for (let i = 0; i < 7; i++) {
        const g = new THREE.Group();
        const bell = new THREE.Mesh(new THREE.SphereGeometry(1.6, 16, 10, 0, Math.PI * 2, 0, Math.PI / 2), basic('#f0abfc', 0.45));
        (bell.material as THREE.MeshBasicMaterial).side = THREE.DoubleSide;
        g.add(bell);
        for (let k = 0; k < 6; k++) {
          const a = (k / 6) * Math.PI * 2;
          const tn = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 3.2, 5), basic('#f5d0fe', 0.5));
          tn.position.set(Math.cos(a) * 0.8, -1.6, Math.sin(a) * 0.8);
          g.add(tn);
        }
        const jx = (i % 2 ? 1 : -1) * rand(W * 0.55, W * 0.95), jz = rand(-10, L + 10), jy = rand(5, 14);
        g.position.set(jx, jy, jz); add(g);
        this.animators.push((t) => { g.position.y = jy + Math.sin(t * 0.9 + i) * 1.2; g.scale.y = 1 + Math.sin(t * 2.2 + i) * 0.12; });
      }
      for (let i = 0; i < 6; i++) {
        const shaft = new THREE.Mesh(new THREE.ConeGeometry(3, 26, 12, 1, true), new THREE.MeshBasicMaterial({ color: '#a5f3fc', transparent: true, opacity: 0.08, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending }));
        shaft.position.set(rand(-W * 0.6, W * 0.6), 13, rand(0, L)); shaft.rotation.z = rand(-0.2, 0.2); add(shaft);
      }
    } else if (theme.id === 'coliseum') {
      // crowd stands + torches + crown hologram + fireworks
      const standMat = std('#271e36', 0.05);
      const crowdCols = ['#f43f5e', '#facc15', '#22c55e', '#60a5fa', '#a855f7', '#f97316'];
      for (const s of [-1, 1]) {
        const stand = new THREE.Mesh(new THREE.BoxGeometry(6, 7, L * 0.8), standMat);
        stand.position.set(s * (W / 2 + 9), 3.5, L / 2); add(stand);
        for (let i = 0; i < Math.round(60 * this.qs); i++) {
          const person = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.9, 0.5), std(crowdCols[i % crowdCols.length], 0.1));
          person.position.set(s * (W / 2 + 9) + rand(-2.4, 2.4), 7.4 + rand(0, 0.6), rand(L * 0.12, L * 0.88));
          add(person);
        }
      }
      for (let i = 0; i <= 4; i++) {
        const z = (i / 4) * L;
        for (const s of [-1, 1]) {
          const x = s * (W / 2 + 2.5);
          const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.22, 5, 8), std('#44403c', 0.05));
          pole.position.set(x, 2.5, z); add(pole);
          const flame = new THREE.Mesh(new THREE.ConeGeometry(0.55, 1.6, 8), basic('#fb923c', 0.9));
          flame.position.set(x, 5.8, z); add(flame);
          const light = this.qi === 2 ? new THREE.PointLight('#fb923c', 30, 22, 1.5) : null;
          if (light) { light.position.set(x, 6, z); add(light); }
          this.animators.push((t) => { flame.scale.set(1 + Math.sin(t * 9 + i) * 0.2, 1 + Math.sin(t * 11 + i * 2) * 0.3, 1); if (light) light.intensity = 30 + Math.sin(t * 10 + i) * 8; });
        }
      }
      // giant rotating crown hologram above the center
      const holo = new THREE.Group();
      const holoMat = new THREE.MeshBasicMaterial({ color: '#fde047', transparent: true, opacity: 0.5, depthWrite: false, blending: THREE.AdditiveBlending });
      const band = new THREE.Mesh(new THREE.CylinderGeometry(2.2, 2.3, 1, 12, 1, true), holoMat);
      holo.add(band);
      for (let k = 0; k < 5; k++) {
        const a = (k / 5) * Math.PI * 2;
        const sp = new THREE.Mesh(new THREE.ConeGeometry(0.5, 1.6, 4), holoMat);
        sp.position.set(Math.cos(a) * 2.1, 1.2, Math.sin(a) * 2.1);
        holo.add(sp);
      }
      holo.position.set(0, 16, L / 2); add(holo);
      this.animators.push((t) => { holo.rotation.y = t * 0.7; holo.position.y = 16 + Math.sin(t * 1.5) * 0.8; });
      // fireworks
      let nextFw = 1.5;
      this.animators.push((_t, dt) => {
        nextFw -= dt;
        if (nextFw <= 0) {
          nextFw = rand(2.5, 5);
          const x = rand(-W * 0.5, W * 0.5), z = rand(0, L);
          this.spawnBurst(x, rand(14, 20), z, ['#f43f5e', '#facc15', '#22c55e', '#60a5fa'][Math.floor(Math.random() * 4)], 22, 8, 2, 0.9, 4);
        }
      });
    }
  }

  private buildWorld() {
    const { L, W, theme } = this;
    const total = L + SZ * 2;
    this.applyTheme();

    const outer = new THREE.Mesh(new THREE.PlaneGeometry(800, 800), new THREE.MeshLambertMaterial({ color: new THREE.Color(theme.grassA).multiplyScalar(0.75) }));
    outer.rotation.x = -Math.PI / 2;
    outer.position.set(0, -0.02, L / 2);
    outer.receiveShadow = true;
    this.world.add(outer);

    const isIce = theme.friction < 2;
    const repX = theme.floor === 'stripes' ? 1 : Math.max(4, Math.round(W / 6));
    const repY = theme.floor === 'stripes' ? L / 5 : Math.max(8, Math.round(L / 6));
    const fTex = fieldTexture(theme.grassA, theme.grassB, repX, repY, theme.floor);
    const fieldMat = new THREE.MeshStandardMaterial({
      map: fTex,
      roughness: isIce ? 0.15 : theme.floor === 'grid' || theme.floor === 'coliseum' ? 0.45 : 0.9,
      metalness: isIce ? 0.2 : theme.floor === 'coliseum' ? 0.25 : 0,
      emissive: theme.floor === 'grid' || theme.floor === 'magma' ? new THREE.Color(theme.grassB) : new THREE.Color('#000000'),
      emissiveMap: theme.floor === 'grid' || theme.floor === 'magma' ? fTex : null,
      emissiveIntensity: theme.floor === 'grid' ? 0.3 : theme.floor === 'magma' ? 0.35 : 0,
    });
    this.floorMat = fieldMat;
    const field = new THREE.Mesh(new THREE.PlaneGeometry(W, L), fieldMat);
    field.rotation.x = -Math.PI / 2;
    field.position.set(0, 0, L / 2);
    field.receiveShadow = true;
    this.world.add(field);
    const zone = (color: string, z: number, label: string) => {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(W, SZ), new THREE.MeshStandardMaterial({ map: zoneTexture(color, W, SZ), roughness: 0.8 }));
      m.rotation.x = -Math.PI / 2;
      m.position.set(0, 0.002, z);
      m.receiveShadow = true;
      this.world.add(m);
      const txt = new THREE.Mesh(new THREE.PlaneGeometry(12, 3), new THREE.MeshBasicMaterial({ map: textTexture(label, 'rgba(255,255,255,0.75)'), transparent: true, depthWrite: false }));
      txt.rotation.x = -Math.PI / 2;
      txt.position.set(0, 0.01, z);
      this.world.add(txt);
    };
    zone(theme.zoneA, -SZ / 2, 'SAFE');
    zone(theme.zoneB, L + SZ / 2, 'SAFE');

    const lineMat = new THREE.MeshBasicMaterial({ color: '#ffffff' });
    for (const z of [0, L]) {
      const ln = new THREE.Mesh(new THREE.PlaneGeometry(W, 0.35), lineMat);
      ln.rotation.x = -Math.PI / 2;
      ln.position.set(0, 0.012, z);
      this.world.add(ln);
    }
    const mid = new THREE.Mesh(new THREE.PlaneGeometry(W, 0.15), new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.4 }));
    mid.rotation.x = -Math.PI / 2;
    mid.position.set(0, 0.011, L / 2);
    this.world.add(mid);
    for (const s of [-1, 1]) {
      const bench = new THREE.Mesh(new THREE.PlaneGeometry(1.4, L * 0.6), new THREE.MeshBasicMaterial({ color: '#7f1d1d', transparent: true, opacity: 0.35, depthWrite: false }));
      bench.rotation.x = -Math.PI / 2;
      bench.position.set(s * (W / 2 - 1), 0.013, L / 2);
      this.world.add(bench);
    }

    // walls + glowing edge strip
    const wallMat = new THREE.MeshStandardMaterial({ color: theme.wall, roughness: 0.6 });
    const edgeCol = theme.id === 'coliseum' ? '#fde047' : theme.id === 'foundry' ? '#f97316' : theme.night || theme.id === 'neon' ? theme.zoneA : '#ffffff';
    const edgeMat = new THREE.MeshBasicMaterial({ color: edgeCol });
    const wall = (w: number, d: number, x: number, z: number) => {
      const m = new THREE.Mesh(new RoundedBoxGeometry(w, 1.4, d, 2, 0.2), wallMat);
      m.position.set(x, 0.7, z);
      m.castShadow = true; m.receiveShadow = true;
      this.world.add(m);
      const e = new THREE.Mesh(new THREE.BoxGeometry(w + 0.02, 0.06, d + 0.02), edgeMat);
      e.position.set(x, 1.38, z);
      this.world.add(e);
    };
    wall(1, total + 2, -W / 2 - 0.5, L / 2);
    wall(1, total + 2, W / 2 + 0.5, L / 2);
    wall(W + 2, 1, 0, -SZ - 0.5);
    wall(W + 2, 1, 0, L + SZ + 0.5);

    // gates
    for (const [z, col] of [[-SZ + 0.5, theme.zoneA], [L + SZ - 0.5, theme.zoneB]] as [number, string][]) {
      const mat = new THREE.MeshStandardMaterial({ color: col, emissive: col, emissiveIntensity: theme.night ? 0.8 : 0.15 });
      for (const s of [-1, 1]) {
        const p = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.35, 8, 16), mat);
        p.position.set((W / 2 - 0.5) * s, 4, z);
        p.castShadow = true;
        this.world.add(p);
      }
      const bar = new THREE.Mesh(new THREE.BoxGeometry(W, 0.5, 0.5), mat);
      bar.position.set(0, 8, z);
      this.world.add(bar);
    }

    // floodlights at night
    if (theme.night) {
      for (const z of (this.qi === 0 ? [L * 0.5] : [L * 0.25, L * 0.75])) for (const s of [-1, 1]) {
        const l = new THREE.PointLight('#cfd8ff', 60, 38, 1.6);
        l.position.set(s * (W / 2 + 1), 9, z);
        this.world.add(l);
        const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.15, 9, 8), wallMat);
        pole.position.set(s * (W / 2 + 1.5), 4.5, z);
        this.world.add(pole);
      }
    }

    this.buildLayout();
    this.buildPads();
    this.buildSpectacle();

    // special arena spectacle for Neon Grid, Magma Foundry & THE HUSS COLISEUM
    if (theme.id === 'coliseum' || theme.id === 'neon') {
      const isFinal = theme.id === 'coliseum';
      // dramatic orbiting rings towering above center arena
      const ringCols = isFinal ? ['#facc15', '#ef4444', '#fbbf24'] : ['#06b6d4', '#ec4899'];
      ringCols.forEach((col, i) => {
        const tor = new THREE.Mesh(
          new THREE.TorusGeometry(6 + i * 3.5, isFinal ? 0.28 : 0.18, 10, 48),
          new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: isFinal ? 0.85 : 0.65 })
        );
        tor.position.set(0, 14 + i * 2.5, L / 2);
        tor.rotation.x = Math.PI / 2 + (i % 2 ? 0.28 : -0.22);
        this.world.add(tor);
        this.orbiters.push(tor);
      });
      if (isFinal) {
        // stadium spotlight beams + towering golden coliseum pillars outside the walls
        const beamMat = new THREE.MeshBasicMaterial({ color: '#fde047', transparent: true, opacity: 0.08, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending });
        const redBeamMat = new THREE.MeshBasicMaterial({ color: '#ef4444', transparent: true, opacity: 0.08, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending });
        const colMat = new THREE.MeshStandardMaterial({ color: '#271e36', roughness: 0.6, metalness: 0.3 });
        const capMat = new THREE.MeshStandardMaterial({ color: '#f59e0b', emissive: '#b45309', emissiveIntensity: 0.6, metalness: 0.7, roughness: 0.3 });
        for (let i = 0; i <= 5; i++) {
          const z = (i / 5) * L;
          for (const s of [-1, 1]) {
            const px = s * (W / 2 + 4.5);
            const col = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.35, 16, 10), colMat);
            col.position.set(px, 8, z);
            const cap = new THREE.Mesh(new THREE.OctahedronGeometry(1.3, 0), capMat);
            cap.position.set(px, 17, z);
            this.world.add(col, cap);
            const beam = new THREE.Mesh(new THREE.ConeGeometry(4.2, 34, 16, 1, true), i % 2 === 0 ? beamMat : redBeamMat);
            beam.position.set(px * 0.7, 22, z);
            beam.rotation.z = s * 0.42;
            this.world.add(beam);
          }
        }
        // warm golden center floodlight
        const centerLight = new THREE.PointLight('#fbbf24', 120, 60, 1.4);
        centerLight.position.set(0, 14, L / 2);
        this.world.add(centerLight);
      }
    }

    if (theme.id === 'foundry') {
      // glowing lava moat strips just outside the walls
      const lavaMat = new THREE.MeshBasicMaterial({ color: '#f97316' });
      for (const s of [-1, 1]) {
        const moat = new THREE.Mesh(new THREE.PlaneGeometry(5, L + SZ * 2), lavaMat);
        moat.rotation.x = -Math.PI / 2;
        moat.position.set(s * (W / 2 + 4.5), 0.01, L / 2);
        this.world.add(moat);
      }
    }

    // scenery outside the arena tailored to theme
    const SPIRES: Record<string, [string, string]> = {
      moon: ['#475569', '#38bdf8'], foundry: ['#292524', '#ea580c'], coliseum: ['#3b1d45', '#f59e0b'], neon: ['#1e1b4b', '#ec4899'],
      arcade: ['#312e81', '#f472b6'], rift: ['#2e1065', '#d946ef'], thunder: ['#334155', '#7dd3fc'], carnival: ['#be185d', '#fde047'],
      darkking: ['#140a1f', '#a855f7'],
    };
    const isAlien = !!SPIRES[theme.id];
    if (isAlien) {
      const [spireCol, glowCol] = SPIRES[theme.id];
      const spireMat = new THREE.MeshStandardMaterial({ color: spireCol, roughness: 0.7, flatShading: true });
      const gemMat = new THREE.MeshBasicMaterial({ color: glowCol });
      for (let i = 0; i < Math.round(42 * this.qs); i++) {
        const side = Math.random() < 0.5 ? -1 : 1;
        const x = side * rand(W / 2 + 9, W / 2 + 75);
        const z = rand(-65, L + 65);
        const h = rand(4, 15);
        const sp = new THREE.Mesh(new THREE.ConeGeometry(rand(1.2, 2.8), h, 5), spireMat);
        sp.position.set(x, h / 2, z);
        this.world.add(sp);
        if (i % 3 === 0) {
          const gem = new THREE.Mesh(new THREE.OctahedronGeometry(0.65, 0), gemMat);
          gem.position.set(x, h + 1.2, z);
          this.world.add(gem);
        }
      }
    } else if (theme.id === 'abyss') {
      const kelpMat = new THREE.MeshLambertMaterial({ color: '#16a34a' });
      const coralCols = ['#fb7185', '#f97316', '#fde68a', '#c084fc'];
      const kelps: THREE.Mesh[] = [];
      for (let i = 0; i < Math.round(34 * this.qs); i++) {
        const side = Math.random() < 0.5 ? -1 : 1;
        const x = side * rand(W / 2 + 3, W / 2 + 40), z = rand(-40, L + 40);
        const h = rand(5, 13);
        const k = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.28, h, 6), kelpMat);
        k.position.set(x, h / 2, z);
        this.world.add(k); kelps.push(k);
        if (i % 3 === 0) {
          const cr = new THREE.Mesh(new THREE.DodecahedronGeometry(rand(1, 2.2), 0), new THREE.MeshLambertMaterial({ color: coralCols[i % 4], flatShading: true }));
          cr.position.set(x + rand(-3, 3), 0.8, z + rand(-3, 3));
          this.world.add(cr);
        }
      }
      this.animators.push((t) => { kelps.forEach((k, i) => { k.rotation.z = Math.sin(t * 0.8 + i) * 0.1; }); });
    } else if (theme.id === 'skyway') {
      // fluffy floating cloud banks outside the sky citadel
      const cloudMat = new THREE.MeshLambertMaterial({ color: '#ffffff' });
      const geo = new THREE.IcosahedronGeometry(3.2, 1);
      for (let i = 0; i < Math.round(36 * this.qs); i++) {
        const side = Math.random() < 0.5 ? -1 : 1;
        const c = new THREE.Mesh(geo, cloudMat);
        c.scale.set(rand(1.4, 2.6), rand(0.6, 1.0), rand(1.2, 2.2));
        c.position.set(side * rand(W / 2 + 8, W / 2 + 65), rand(-1, 14), rand(-60, L + 60));
        this.world.add(c);
      }
    } else {
      const trunkMat = new THREE.MeshLambertMaterial({ color: '#6b4a2b' });
      const leafMat = new THREE.MeshLambertMaterial({ color: theme.night ? '#173322' : theme.id === 'storm' ? '#8a7a45' : theme.id === 'ice' ? '#e8f4ff' : '#2f7d3a', flatShading: true });
      const leafGeo = new THREE.IcosahedronGeometry(2.2, 0);
      for (let i = 0; i < Math.round(46 * this.qs); i++) {
        const side = Math.random() < 0.5 ? -1 : 1;
        const x = side * rand(W / 2 + 6, W / 2 + 70);
        const z = rand(-70, L + 70);
        const s = rand(0.7, 1.5);
        const t = new THREE.Mesh(new THREE.CylinderGeometry(0.25 * s, 0.35 * s, 3 * s, 6), trunkMat);
        t.position.set(x, 1.5 * s, z);
        const lf = new THREE.Mesh(leafGeo, leafMat);
        lf.scale.setScalar(s);
        lf.position.set(x, 3.8 * s, z);
        lf.castShadow = true;
        this.world.add(t, lf);
      }
    }
    this.buildParticles();
  }

  private spawnCoins() {
    for (const c of this.coinList) this.world.remove(c.mesh);
    this.coinList = [];
    const n = Math.round(this.L / 7);
    const geo = new THREE.CylinderGeometry(0.38, 0.38, 0.08, 22);
    const mat = new THREE.MeshStandardMaterial({ color: '#ffcf33', emissive: '#a86b00', emissiveIntensity: 0.5, metalness: 0.7, roughness: 0.3 });
    for (let i = 0; i < n; i++) {
      const x = rand(-this.W / 2 + 2, this.W / 2 - 2);
      const z = rand(4, this.L - 4);
      const y = this.groundAt(x, z, 10) + 1;
      const mesh = new THREE.Mesh(geo, mat);
      mesh.rotation.x = Math.PI / 2;
      mesh.position.set(x, y, z);
      this.world.add(mesh);
      this.coinList.push({ mesh, x, y, z, taken: false });
    }
  }

  private makeEnt(name: string, isPlayer: boolean, color: string): Ent {
    const lvl = this.level;
    const e: Ent = {
      id: this.nextId++, name, isPlayer, avatar: null, color,
      pos: new THREE.Vector3(), vel: new THREE.Vector3(), yaw: 0,
      onGround: true, coyote: 0, jumpCut: false,
      chaser: false, out: false, safe: false,
      wishX: 0, wishZ: 0, wishMag: 0, run: 0,
      dashT: 0, dashCd: 0, dashX: 0, dashZ: 0, glideT: 0, airDash: true, jumps: 1, padT: 0, land: 0,
      oopT: 0, oopCd: 0, oopSlam: false, invisT: 0, invisCd: 0, wasInvis: false,
      impCd: 0, specCd: 0, slowT: 0, boostT: 0, stunT: 0, ankleCd: 0,
      phase: Math.random() * 6, startDelay: 0, started: false,
      thinkT: Math.random() * 0.1, headX: 0, headZ: 1, safety: 1, laneX: 0,
      targetId: -1, role: 'zone',
      seen: new THREE.Vector3(), seenV: new THREE.Vector3(), seenT: 0,
      style: pick(STYLES), persona: pick(PERSONAS),
      wobPhase: Math.random() * 10, wobFreq: rand(0.8, 2.2), wobAmp: rand(0.1, 0.4),
      hesitT: 0, jukeT: 0, jukeDir: 1, jukeCd: rand(0, 2), flankSide: Math.random() < 0.5 ? -1 : 1, reactT: 0,
      hasOop: Math.random() < clamp(0.12 + 0.07 * lvl, 0, 0.7),
      hasInvis: Math.random() < clamp(0.06 + 0.05 * lvl, 0, 0.5),
      fooled: new Map(), ghostT: 0, bumpH: 0,
      airCd: 0, gimmickCd: 0, shieldT: 0, magnetT: 0, isBoss: false, atkT: 0, atk2T: 0, roarT: 0,
      isDarkKing: false, isMinion: false, minionT: 0, dead: false,
      hp: 100, jukeAbCd: 0, chronoCd: 0, deathT: 0, huntX: 0, huntZ: 0, huntT: 0,
      bossAtk: 0, bossAtkT: 0, bossDirX: 0, bossDirZ: 1, bossTX: 0, bossTZ: 0,
    };
    if (!isPlayer) {
      e.avatar = createAvatar(name, color);
      this.world.add(e.avatar.root);
    }
    return e;
  }

  startLevel(level: number) {
    this.level = level;
    this.theme = themeFor(level);
    this.darkMode = level >= DARK_LEVEL;
    this.clearWorld();
    this.buildWorld();
    this.buildGimmicks();
    this.cut = null; this.walkOut = false; this.door = null;
    this.lastStand = false;
    this.advanceT = 0;
    this.powerT = 0;
    const cycle = Math.floor((level - 1) / TOTAL_LEVELS);
    this.m = Math.min(1.85, DIFF[this.s.difficulty] * (1 + 0.048 * (level - 1)));
    this.skill = clamp((this.m - 0.55) / 0.85, 0.2, 1);
    this.need = level === 1 ? 1 : level <= 3 ? 2 : 3;
    this.round = 1;
    this.dir = 1;
    this.levelScore = 0; this.levelCoins = 0; this.crossings = 0; this.tags = 0; this.ankleBreaks = 0;

    this.player = this.makeEnt('You', true, '#3b82f6');
    this.ents.push(this.player);
    if (this.darkMode) { this.startDarkLevel(); return; }
    for (let i = 0; i < this.s.botCount; i++) this.ents.push(this.makeEnt(botName(), false, RUNNER_SHIRTS[i % RUNNER_SHIRTS.length]));
    const startChasers = clamp(1 + Math.floor((level - 1) / 4) + Math.min(1, this.theme.extraChasers) + cycle, 1, Math.max(1, Math.floor(this.s.botCount / 3)));
    if (this.s.startAsChaser) {
      this.setChaser(this.player, true);
      for (let i = 1; i < startChasers; i++) this.setChaser(this.ents[1 + i], true);
    } else {
      for (let i = 0; i < startChasers; i++) this.setChaser(this.ents[1 + i], true);
    }
    this.setChaser(this.player, this.player.chaser);
    if (this.theme.gimmicks.includes('boss')) {
      const bp = BOSS_PERSONAS[this.s.difficulty];
      const boss = this.makeEnt(bp.name, false, bp.color);
      boss.isBoss = true; boss.atkT = 4; boss.atk2T = 7; boss.roarT = 11; boss.hp = 100;
      if (boss.avatar) {
        boss.avatar.root.scale.setScalar(2.1);
        const av = boss.avatar;
        const gold = new THREE.MeshStandardMaterial({ color: '#facc15', emissive: '#b45309', emissiveIntensity: 0.7, metalness: 0.8, roughness: 0.3 });
        const crown = new THREE.Group();
        const band = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.17, 0.12, 10, 1, true), gold);
        crown.add(band);
        for (let k = 0; k < 5; k++) {
          const a = (k / 5) * Math.PI * 2;
          const sp = new THREE.Mesh(new THREE.ConeGeometry(0.045, 0.16, 4), gold);
          sp.position.set(Math.cos(a) * 0.15, 0.12, Math.sin(a) * 0.15);
          crown.add(sp);
        }
        crown.position.y = 0.22;
        av.head.add(crown);
        const cape = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.62, 0.05), new THREE.MeshStandardMaterial({ color: '#7f1d1d', roughness: 0.9 }));
        cape.position.set(0, 0.18, -0.2); cape.rotation.x = 0.12;
        av.spine.add(cape);
        const gem = new THREE.Mesh(new THREE.OctahedronGeometry(0.09, 0), new THREE.MeshStandardMaterial({ color: '#ef4444', emissive: '#ef4444', emissiveIntensity: 1.4 }));
        gem.position.set(0, 0.3, 0.17);
        av.spine.add(gem);
        for (const sd of [-1, 1]) {
          const pad = new THREE.Mesh(new THREE.SphereGeometry(0.11, 10, 8), gold);
          pad.position.set(0.27 * sd, 0.5, 0);
          av.spine.add(pad);
        }
      }
      this.ents.push(boss);
      this.setChaser(boss, true);
      this.boss = boss;
    }
    this.startRound();
    this.cb.onEvent({ type: 'banner', text: `${this.theme.icon} ${this.theme.name.toUpperCase()}`, sub: `Level ${level}: ${this.theme.rule}`, color: '#facc15' });
    this.cb.onEvent({ type: 'feed', text: this.player.chaser ? `🦈 You're a Chaser: tag ${this.chaserNeed()} runners` : `🎯 Survive ${this.need} crossing${this.need > 1 ? 's' : ''} • ${startChasers} chaser${startChasers > 1 ? 's' : ''}`, color: '#fde68a' });
  }

  private chaserNeed() { return Math.max(1, Math.ceil(this.s.botCount / 4)); }

  private setChaser(e: Ent, v: boolean) {
    e.chaser = v;
    if (e.avatar) setChaserLook(e.avatar, v);
    if (e.isPlayer) { this.fpSuitMat.color.set(v ? '#1c1f26' : '#3b82f6'); this.fpGloveMat.color.set(v ? CHASER_ACCENT : '#20242c'); }
  }

  private startRound() {
    this.phase = 'countdown';
    this.phaseT = 3;
    this.lastBeep = 4;
    const { L, W } = this;
    const extra = (this.theme.friction < 2 ? 4 : 0) + (this.theme.layout === 'trenches' ? 3 : 0) + (this.theme.wind ? 2 : 0);
    this.roundTime = this.timeLeft = Math.max(14, 9 + L / 4.4 + extra - (this.level - 1) * 0.3);
    const startZ = this.dir > 0 ? -SZ / 2 : L + SZ / 2;
    const runners = this.ents.filter((e) => !e.chaser);
    const chasers = this.ents.filter((e) => e.chaser);
    runners.forEach((e) => {
      e.safe = false; e.started = false;
      e.pos.set(rand(-W / 2 + 1.5, W / 2 - 1.5), 0, startZ + rand(-SZ / 2 + 1.5, SZ / 2 - 1.5));
      e.persona = pick(PERSONAS);
      e.startDelay = e.persona === 'bold' ? rand(0, 0.25) : e.persona === 'patient' ? rand(1.2, 3.5) : rand(0.1, 1.4 - this.skill * 0.6);
      e.wobAmp = e.persona === 'juker' ? rand(0.3, 0.55) : rand(0.06, 0.3);
      e.headX = 0; e.headZ = this.dir; e.laneX = e.pos.x;
    });
    chasers.forEach((e, i) => {
      e.safe = false;
      const n = chasers.length;
      const x = n === 1 ? 0 : -W / 2 + 3 + (i / (n - 1)) * (W - 6);
      let z = L / 2 + (i % 2 ? 3.5 : -3.5) * (n > 4 || this.theme.id === 'coliseum' || this.theme.id === 'neon' ? 1.8 : 0);
      let y = this.groundAt(x, z, 10);
      if (y > 2) { z += (i % 2 ? 4.5 : -4.5); y = this.groundAt(x, z, 10); }
      e.pos.set(x, Math.min(y, 1.8), z);
      e.style = pick(STYLES);
      e.flankSide = Math.random() < 0.5 ? -1 : 1;
    });
    for (const e of this.ents) {
      e.vel.set(0, 0, 0);
      e.out = false;
      e.dashT = e.oopT = e.slowT = e.glideT = e.hesitT = e.jukeT = e.invisT = e.run = e.stunT = e.boostT = e.ankleCd = 0;
      e.oopSlam = e.wasInvis = false;
      e.targetId = -1; e.role = 'zone';
      e.huntT = 0; e.bossAtk = 0; e.deathT = 0;
      if (e.avatar) { e.avatar.root.visible = true; e.avatar.root.rotation.z = 0; e.avatar.root.scale.setScalar(e.isBoss ? 2.1 : 1); }
      e.wishMag = 0;
      e.yaw = e.chaser ? (this.dir > 0 ? Math.PI : 0) : this.dir > 0 ? 0 : Math.PI;
    }
    this.velHist = [];
    // boss fight: each wave the King regenerates and you need 5 fresh crowns
    if (this.boss && this.player.chaser) { this.gateOpen = true; this.gateY = 3.4; this.positionGate(); }
    if (this.bossFight() && !this.bossDead) {
      this.crownsGot = 0;
      this.gateOpen = false;
      this.gateY = 0;
      this.gateWarned = false;
      this.positionGate();
      for (const c of this.crownList) if (!c.got) this.world.remove(c.mesh);
      this.crownList = [];
      this.spawnCrowns();
      if (this.boss) {
        this.boss.hp = 100;
        this.boss.out = false;
        this.boss.stunT = 0;
        this.boss.bossAtk = 0;
        this.boss.atkT = 4; this.boss.atk2T = 7; this.boss.roarT = 11;
        this.boss.pos.set(0, this.groundAt(0, this.L / 2, 10), this.L / 2);
        this.boss.vel.set(0, 0, 0);
        if (this.boss.avatar) this.boss.avatar.root.scale.setScalar(2.1);
      }
      this.bossDefeated = false;
      if (this.round > 1) {
        this.bossRegenT = 1.4; this.bossDownT = 0;
        this.cb.onEvent({ type: 'banner', text: `👑 WAVE ${this.round}/${BOSS_WAVES}`, sub: 'The King regenerates! 5 more crowns!', color: '#fde047' });
        sfx.impulse(true);
        if (this.boss) this.spawnRing(this.boss.pos.x, 0.3, this.boss.pos.z, '#facc15', 10, 0.7, 0, 0.4);
      }
    }
    this.yaw = this.player.chaser ? (this.dir > 0 ? 0 : Math.PI) : this.dir > 0 ? Math.PI : 0;
    this.pitch = -0.05;
    this.pendLook.x = this.pendLook.y = 0;
    for (const d of this.decoys) this.world.remove(d.avatar.root);
    this.decoys = [];
    this.spawnCoins();
  }

  // ================= INPUT =================
  private onKeyDown = (ev: KeyboardEvent) => {
    const k = ev.code;
    this.keys.add(k);
    if (k === 'Space') ev.preventDefault();
    if (ev.repeat) return;
    if (k === 'Space') {
      if (this.cut && !this.paused && this.canSkipCut()) { this.skipCutscene(); return; }
      this.action('jump');
    }
    if (k === 'ShiftLeft' || k === 'ShiftRight') this.action('dash');
    if (k === 'KeyQ') this.action('impulse');
    if (k === 'KeyE') this.action('oop');
    if (k === 'KeyR') this.action('invis');
    if (k === 'KeyF') this.action('special');
    if (k === 'KeyT') this.action('chrono');
  };
  private onKeyUp = (ev: KeyboardEvent) => {
    this.keys.delete(ev.code);
    if (ev.code === 'Space') this.releaseJump();
  };
  private onMouseDown = (ev: MouseEvent) => {
    if (!this.locked || this.paused) return;
    if (ev.button === 0) this.action('dash');
    else if (ev.button === 2) this.action('oop');
  };
  private onContext = (ev: Event) => ev.preventDefault();
  private onMouseMove = (ev: MouseEvent) => {
    if (this.paused || this.touch) return;
    if (!this.locked && !(ev.buttons & 1)) return;
    if (this.locked && performance.now() - this.lockAt < 150) return;
    const dx = ev.movementX || 0, dy = ev.movementY || 0;
    const spikeX = Math.abs(dx) > 180 && Math.abs(dx) > Math.abs(this.lastDx) * 6 + 60;
    const spikeY = Math.abs(dy) > 180 && Math.abs(dy) > Math.abs(this.lastDy) * 6 + 60;
    if (spikeX || spikeY || Math.abs(dx) > 600 || Math.abs(dy) > 600) return;
    this.lastDx = dx; this.lastDy = dy;
    this.pendLook.x += dx; this.pendLook.y += dy;
  };
  private onLockChange = () => {
    this.locked = document.pointerLockElement === this.renderer.domElement;
    if (this.locked) this.lockAt = performance.now();
    this.lastDx = this.lastDy = 0;
    this.pendLook.x = this.pendLook.y = 0;
    this.cb.onEvent({ type: 'lock', locked: this.locked });
    if (!this.locked) this.keys.clear();
  };
  private onResize = () => {
    const w = this.container.clientWidth, h = this.container.clientHeight;
    this.renderer.setSize(w, h);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  };
  private onBlur = () => this.keys.clear();

  private bindInput() {
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    document.addEventListener('mousemove', this.onMouseMove);
    document.addEventListener('mousedown', this.onMouseDown);
    this.renderer.domElement.addEventListener('contextmenu', this.onContext);
    document.addEventListener('pointerlockchange', this.onLockChange);
    window.addEventListener('resize', this.onResize);
    window.addEventListener('blur', this.onBlur);
  }

  requestLock() {
    initAudio();
    if (this.touch) return;
    const el = this.renderer.domElement as HTMLCanvasElement & { requestPointerLock: (o?: { unadjustedMovement?: boolean }) => Promise<void> | void };
    const plain = () => {
      try { const p = el.requestPointerLock(); if (p && typeof (p as Promise<void>).catch === 'function') (p as Promise<void>).catch(() => {}); } catch { /* ignore */ }
    };
    try {
      const p = el.requestPointerLock({ unadjustedMovement: true });
      if (p && typeof (p as Promise<void>).catch === 'function') (p as Promise<void>).catch(plain);
    } catch { plain(); }
  }
  exitLock() { if (document.pointerLockElement) document.exitPointerLock(); }

  look(dx: number, dy: number, base = 0.0045) {
    const k = base * this.s.sensitivity;
    this.yaw -= dx * k;
    this.pitch = clamp(this.pitch - dy * k, -1.45, 1.45);
  }
  setMove(x: number, y: number) { this.touchMove.x = x; this.touchMove.y = y; }
  releaseJump() {
    const p = this.player;
    if (p && p.vel.y > 0 && p.oopT <= 0 && p.padT <= 0) p.jumpCut = true;
  }

  private aimDir() { return new THREE.Vector3(-Math.sin(this.yaw), 0, -Math.cos(this.yaw)); }
  private dashCdFor(e: Ent) { return e.isPlayer && this.has('dashcd') ? DASH_CD * 0.65 : DASH_CD; }

  private topSpeed(e: Ent) {
    let base: number;
    if (e.out) base = 4;
    else if (e.isPlayer) base = 9.2 * (this.has('speed') ? 1.08 : 1);
    else if (e.chaser) base = 6.8 + 1.05 * this.m;
    else base = 7.3 + 1.2 * this.m;
    base *= this.theme.speedMul;
    if (e.slowT > 0) base *= 0.52;
    if (e.invisT > 0) base *= 1.22;
    if (e.boostT > 0) base *= 1.2;
    // momentum: jog → sprint as you keep running
    return base * (0.72 + 0.28 * e.run);
  }

  private doJump(e: Ent) {
    e.vel.y = JUMP_V;
    e.onGround = false;
    e.coyote = 0;
    e.jumpCut = false;
    if (e.isPlayer) sfx.jump();
  }

  private startDash(e: Ent, dx: number, dz: number, pow = 1, cd = DASH_CD) {
    const l = Math.hypot(dx, dz) || 1;
    e.dashX = dx / l; e.dashZ = dz / l;
    const sp = Math.hypot(e.vel.x, e.vel.z);
    const ds = (14 + 0.3 * Math.min(sp, 12)) * pow;
    e.vel.x = e.vel.x * 0.2 + e.dashX * ds;
    e.vel.z = e.vel.z * 0.2 + e.dashZ * ds;
    e.dashT = DASH_DUR;
    e.glideT = DASH_DUR + 0.28;
    e.dashCd = cd;
    e.run = 1;
    e.ghostT = 0;
    if (!e.onGround) { e.airDash = false; e.vel.y = Math.max(e.vel.y, 2.5); }
  }

  // ---- 3D FX helpers ----
  private spawnRing(x: number, y: number, z: number, color: string, r: number, max = 0.45, delay = 0, thick = 0.35) {
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(Math.max(0.15, 0.8 - thick), 0.95, 36),
      new THREE.MeshBasicMaterial({ color, transparent: true, opacity: delay > 0 ? 0 : 0.9, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending })
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.set(x, y + 0.08, z);
    this.world.add(ring);
    this.rings.push({ mesh: ring, t: -delay, max, r, delay });
  }

  private spawnBurst(x: number, y: number, z: number, color: string, count = 14, speed = 7, up = 4.5, max = 0.55, g = 14) {
    if (this.bursts.length > this.burstCap) return;
    for (let i = 0; i < count; i++) {
      const mat = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.95, depthWrite: false, blending: THREE.AdditiveBlending });
      const m = new THREE.Mesh(this.burstGeo, mat);
      m.position.set(x + rand(-0.25, 0.25), y + rand(0.1, 0.6), z + rand(-0.25, 0.25));
      m.scale.setScalar(rand(0.6, 1.5));
      const a = Math.random() * Math.PI * 2;
      const sp = rand(speed * 0.35, speed);
      this.world.add(m);
      this.bursts.push({ mesh: m, vel: new THREE.Vector3(Math.cos(a) * sp, rand(up * 0.4, up), Math.sin(a) * sp), t: 0, max: max * rand(0.7, 1.2), g });
    }
  }

  private spawnBeam(a: THREE.Vector3, b: THREE.Vector3, color: string, max = 0.45, radius = 0.07) {
    const dir = new THREE.Vector3().subVectors(b, a);
    const len = dir.length();
    if (len < 0.1) return;
    const mat = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.9, depthWrite: false, blending: THREE.AdditiveBlending });
    const mesh = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, len, 8), mat);
    mesh.position.copy(a).addScaledVector(dir, 0.5);
    mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
    this.world.add(mesh);
    this.beams.push({ mesh, mat, t: 0, max });
  }

  private spawnBadge(x: number, y: number, z: number, text: string, color: string, border: string, max = 1.25) {
    const mat = new THREE.SpriteMaterial({ map: badgeTexture(text, color, border), transparent: true, depthWrite: false, depthTest: false });
    const sprite = new THREE.Sprite(mat);
    sprite.position.set(x, y + 2.35, z);
    sprite.scale.set(2.8, 0.7, 1);
    this.world.add(sprite);
    this.popSprites.push({ sprite, t: 0, max });
  }

  action(a: string) {
    if (this.paused || this.cut) return;
    const p = this.player;
    if (a === 'jump' && this.stairMode && this.nearThrone()) { this.startAscend(); return; }
    if (a === 'jump') {
      if (this.phase !== 'run' && this.phase !== 'countdown') return;
      if (p.onGround || p.coyote > 0) this.doJump(p);
      else if (this.has('djump') && p.jumps > 0) {
        p.vel.y = JUMP_V * 0.96; p.jumps = 0; p.jumpCut = false;
        sfx.djump();
        this.spawnRing(p.pos.x, p.pos.y, p.pos.z, '#38bdf8', 2.4, 0.34, 0, 0.3);
        this.spawnBurst(p.pos.x, p.pos.y, p.pos.z, '#7dd3fc', 8, 4, 1.5, 0.35, 6);
      } else this.jumpBuf = 0.14;
      return;
    }
    if (this.phase !== 'run' || p.out) return;
    const f = this.aimDir();
    if (a === 'dash') {
      const airborne = !p.onGround;
      if (p.dashCd > 0 || p.dashT > 0) return;
      if (airborne && (!p.airDash || p.airCd > 0 || p.oopT > 0)) return;
      this.startDash(p, f.x, f.z, airborne ? 0.9 : 1, this.dashCdFor(p));
      if (airborne) {
        p.airDash = false; p.airCd = 0.45;
        this.spawnBurst(p.pos.x, p.pos.y + 0.8, p.pos.z, '#7dd3fc', 8, 4, 1, 0.35, 3);
      } else if (this.pitch > 0.25) p.vel.y = Math.max(p.vel.y, Math.min(6.5, this.pitch * 6));
      this.dashFx = 1;
      this.armDash = 1;
      whoosh();
      if (this.has('dashcd')) this.spawnBurst(p.pos.x, p.pos.y + 0.5, p.pos.z, p.chaser ? '#ff4d5a' : '#38bdf8', 10, 5, 2, 0.32, 4);
    } else if (a === 'chrono') {
      if (!this.has('chrono') || p.chronoCd > 0) return;
      p.chronoCd = CHRONO_CD;
      const isChaser = p.chaser;
      const R0 = 11;
      const mid = p.pos.clone().add(new THREE.Vector3(0, 1.1, 0));
      sfx.chrono();
      this.armDash = 0.8;
      this.shake = 0.25;
      // expanding time rings in both directions
      this.spawnRing(p.pos.x, p.pos.y + 0.2, p.pos.z, '#a5f3fc', 11, 0.55, 0, 0.35);
      this.spawnRing(p.pos.x, p.pos.y + 0.2, p.pos.z, '#c4b5fd', 8.5, 0.48, 0.08, 0.3);
      this.spawnRing(p.pos.x, p.pos.y + 0.6, p.pos.z, '#e0f2fe', 6, 0.4, 0.16, 0.25);
      this.spawnBurst(p.pos.x, p.pos.y + 0.9, p.pos.z, '#a5f3fc', 20, 7, 4, 0.55, 3);
      this.cb.onEvent({ type: 'abilityFx', color: 'rgba(165,243,252,0.35)' });
      let hit = 0;
      for (const e of this.ents) {
        if (e === p) continue;
        const d = Math.hypot(e.pos.x - p.pos.x, e.pos.z - p.pos.z);
        if (d > R0 || Math.abs(e.pos.y - p.pos.y) > 5) continue;
        const isTarget = isChaser ? this.activeRunner(e) : (e.chaser && !e.out && !e.isPlayer && !e.isBoss);
        if (!isTarget) continue;
        e.slowT = Math.max(e.slowT, 3.2);
        if (!isChaser) { e.gimmickCd = Math.max(e.gimmickCd, 0.4); if (e.dashT > 0) e.dashT = 0; }
        this.spawnBeam(mid, e.pos.clone().add(new THREE.Vector3(0, 1, 0)), '#a5f3fc', 0.45, 0.06);
        this.spawnBurst(e.pos.x, e.pos.y + 1, e.pos.z, '#c4b5fd', 8, 4, 2.5, 0.4, 4);
        hit++;
      }
      p.boostT = Math.max(p.boostT, 2.6);
      this.spawnBadge(p.pos.x, p.pos.y, p.pos.z, '⏳ CHRONO', '#a5f3fc', '#0ea5e9', 1.0);
      this.cb.onEvent({ type: 'feed', text: hit ? `⏳ Chrono Field! Slowed ${hit} ${isChaser ? 'runner' : 'chaser'}${hit > 1 ? 's' : ''} — surge active!` : '⏳ Chrono Field! Speed surge active!', color: '#a5f3fc' });
    } else if (a === 'impulse') {
      if (!this.has('impulse') || p.impCd > 0) return;
      p.impCd = IMP_CD;
      this.impulseWave(p, f);
    } else if (a === 'oop') {
      if (!this.has('oop') || p.oopCd > 0) return;
      if (p.chaser) {
        // Pounce: diving lunge that slams on landing
        p.oopCd = OOP_CD; p.onGround = false; p.run = 1; p.oopSlam = true;
        this.dashFx = 1.2; this.armDash = 0.9; sfx.launch();
        p.vel.set(f.x * 16.5, 11.5, f.z * 16.5); p.oopT = 0.85;
        this.spawnRing(p.pos.x, p.pos.y, p.pos.z, '#ef4444', 4, 0.4);
        this.spawnBurst(p.pos.x, p.pos.y + 0.3, p.pos.z, '#f97316', 16, 7, 5, 0.5);
        this.cb.onEvent({ type: 'abilityFx', color: 'rgba(239,68,68,0.35)' });
      } else {
        if (this.hoop) return;
        this.launchAlleyOop(p, f);
      }
    } else if (a === 'invis') {
      if (!this.has('invis') || p.invisCd > 0) return;
      p.invisT = INVIS_DUR; p.invisCd = INVIS_CD; p.wasInvis = true;
      sfx.invis();
      this.spawnRing(p.pos.x, p.pos.y, p.pos.z, '#a855f7', 4.5, 0.45);
      this.spawnBurst(p.pos.x, p.pos.y + 0.7, p.pos.z, '#c084fc', 22, 6, 4, 0.65, 3);
      // Phantom silhouette left behind
      const silMat = new THREE.MeshBasicMaterial({ color: '#a855f7', transparent: true, opacity: 0.5, depthWrite: false });
      const sil = new THREE.Mesh(new THREE.CapsuleGeometry(0.28, 1.1, 4, 10), silMat);
      sil.position.set(p.pos.x, p.pos.y + 0.95, p.pos.z);
      this.world.add(sil);
      this.ghosts.push({ obj: sil, mat: silMat, t: 1.2, max: 1.2 });
      // Chasers who saw you cloak now hunt your last known position!
      let hunting = 0;
      for (const c of this.ents) {
        if (c.isPlayer || !this.activeChaser(c)) continue;
        const d = Math.hypot(p.pos.x - c.pos.x, p.pos.z - c.pos.z);
        if (c.targetId === p.id || d < 13) {
          c.huntX = p.pos.x; c.huntZ = p.pos.z; c.huntT = 5.5;
          c.targetId = -1;
          this.spawnBadge(c.pos.x, c.pos.y, c.pos.z, '❓ HUNTING', '#e9d5ff', '#a855f7', 1.0);
          hunting++;
        }
      }
      this.cb.onEvent({ type: 'abilityFx', color: 'rgba(168,85,247,0.4)' });
      this.cb.onEvent({ type: 'feed', text: hunting ? `👻 Phantom Cloak! ${hunting} chaser${hunting > 1 ? 's' : ''} hunting your last spot!` : '👻 Phantom Cloak (+22% speed)!', color: '#c4b5fd' });
    } else if (a === 'special') {
      if (p.specCd > 0) return;
      if (p.chaser && this.has('shock')) { p.specCd = SPEC_CD; this.shockwave(p); }
      else if (!p.chaser && this.has('decoy')) { p.specCd = SPEC_CD; this.spawnDecoy(p, f); }
    }
  }

  private impulseWave(p: Ent, f: THREE.Vector3) {
    this.armDash = 0.85;
    this.shake = 0.25;
    if (p.chaser) {
      // VORTEX PULL — yank runners in front of you closer!
      sfx.impulse(true);
      this.spawnRing(p.pos.x + f.x * 2, p.pos.y + 0.5, p.pos.z + f.z * 2, '#f43f5e', 7.5, 0.42);
      this.spawnBurst(p.pos.x + f.x * 2.5, p.pos.y + 0.9, p.pos.z + f.z * 2.5, '#fb7185', 18, 7, 3, 0.45, 5);
      this.cb.onEvent({ type: 'abilityFx', color: 'rgba(244,63,94,0.35)' });
      let hit = 0;
      const pMid = p.pos.clone().add(new THREE.Vector3(0, 1.1, 0));
      for (const e of this.ents) {
        if (!this.activeRunner(e) || !this.inField(e)) continue;
        const dx = e.pos.x - p.pos.x, dz = e.pos.z - p.pos.z;
        const d = Math.hypot(dx, dz);
        if (d > 11.5 || d < 0.2) continue;
        const dot = (dx * f.x + dz * f.z) / d;
        if (dot < 0.2) continue;
        e.vel.x = (-dx / d) * 13; e.vel.z = (-dz / d) * 13; e.vel.y = Math.max(e.vel.y, 3.2);
        e.onGround = false; e.slowT = Math.max(e.slowT, 0.9);
        this.spawnBeam(pMid, e.pos.clone().add(new THREE.Vector3(0, 1, 0)), '#fb7185', 0.45, 0.09);
        this.spawnBurst(e.pos.x, e.pos.y + 0.8, e.pos.z, '#fda4af', 10, 5, 3, 0.4);
        hit++;
      }
      this.cb.onEvent({ type: 'feed', text: hit ? `🌊 Vortex Pull yanked ${hit} runner${hit > 1 ? 's' : ''}!` : '🌊 Vortex Pull missed!', color: '#fb7185' });
    } else {
      // IMPULSE WAVE — blast chasers in front of you backward & shatter their momentum!
      sfx.impulse(false);
      this.spawnRing(p.pos.x + f.x * 1.6, p.pos.y + 0.4, p.pos.z + f.z * 1.6, '#22d3ee', 8, 0.42);
      this.spawnRing(p.pos.x + f.x * 2.8, p.pos.y + 0.6, p.pos.z + f.z * 2.8, '#a5f3fc', 6, 0.35, 0.07);
      this.spawnBurst(p.pos.x + f.x * 2, p.pos.y + 0.9, p.pos.z + f.z * 2, '#38bdf8', 22, 10, 3.5, 0.45, 4);
      this.cb.onEvent({ type: 'abilityFx', color: 'rgba(34,211,238,0.35)' });
      let hit = 0;
      if (this.boss && !this.bossDefeated) {
        const bd = Math.hypot(this.boss.pos.x - p.pos.x, this.boss.pos.z - p.pos.z);
        if (bd < 10.5) this.damageBoss(5, this.boss.pos.x, this.boss.pos.z);
      }
      for (const c of this.ents) {
        if (!this.activeChaser(c) || c.isPlayer || c.isBoss) continue;
        const dx = c.pos.x - p.pos.x, dz = c.pos.z - p.pos.z;
        const d = Math.hypot(dx, dz);
        if (d > 10.5 || d < 0.1) continue;
        const dot = (dx * f.x + dz * f.z) / d;
        if (dot < 0.1 && d > 3.2) continue;
        const nx = dx / d, nz = dz / d;
        c.vel.x = nx * 16.5; c.vel.z = nz * 16.5; c.vel.y = Math.max(c.vel.y, 4.5);
        c.onGround = false; c.dashT = 0; c.stunT = Math.max(c.stunT, 0.6);
        this.spawnBurst(c.pos.x, c.pos.y + 0.8, c.pos.z, '#67e8f9', 12, 7, 4, 0.45);
        hit++;
      }
      if (hit) this.addScore(25 * hit);
      this.cb.onEvent({ type: 'feed', text: hit ? `🌊 Impulse Wave blasted ${hit} chaser${hit > 1 ? 's' : ''} back!` : '🌊 Impulse Wave fired!', color: '#67e8f9' });
    }
  }

  private shockwave(src: Ent) {
    sfx.shock();
    this.shake = 0.5;
    this.dipV -= 2.2;
    // Twin expanding seismic rings + fiery shock debris
    this.spawnRing(src.pos.x, src.pos.y, src.pos.z, '#ef4444', 11.5, 0.55, 0, 0.45);
    this.spawnRing(src.pos.x, src.pos.y, src.pos.z, '#f97316', 9.5, 0.48, 0.1, 0.35);
    this.spawnBurst(src.pos.x, src.pos.y + 0.2, src.pos.z, '#f97316', 26, 11, 7, 0.6, 18);
    this.cb.onEvent({ type: 'abilityFx', color: 'rgba(239,68,68,0.42)' });
    let n = 0;
    for (const e of this.ents) {
      if (!this.activeRunner(e)) continue;
      if (e.pos.distanceTo(src.pos) < 11) {
        e.slowT = 2.6;
        if (!e.onGround) e.vel.y = Math.min(e.vel.y, -10);
        this.spawnBurst(e.pos.x, e.pos.y + 0.5, e.pos.z, '#ef4444', 10, 5, 3, 0.45);
        n++;
      }
    }
    if (n > 0) {
      src.boostT = Math.max(src.boostT, 2.5);
      this.cb.onEvent({ type: 'feed', text: `💥 SEISMIC SLAM hit ${n} runner${n === 1 ? '' : 's'} — Hunter Frenzy!`, color: '#fb923c' });
    } else {
      this.cb.onEvent({ type: 'feed', text: '💥 Seismic Slam missed!', color: '#fca5a5' });
    }
  }

  private spawnDecoy(p: Ent, f: THREE.Vector3) {
    sfx.decoy();
    const av = createAvatar('You', p.color);
    av.root.position.copy(p.pos);
    this.world.add(av.root);
    const dirv = new THREE.Vector3(f.x * 0.65, 0, this.dir * 0.85 + f.z * 0.35).normalize();
    this.decoys.push({ id: this.nextId++, pos: p.pos.clone(), vel: dirv.multiplyScalar(9.0), vy: 0, t: 5.5, avatar: av, phase: 0, wob: Math.random() * 6, ghostT: 0 });
    this.spawnRing(p.pos.x, p.pos.y, p.pos.z, '#38bdf8', 3.5, 0.35);
    this.spawnBurst(p.pos.x, p.pos.y + 0.8, p.pos.z, '#67e8f9', 16, 6, 4, 0.45, 5);
    this.cb.onEvent({ type: 'abilityFx', color: 'rgba(56,189,248,0.3)' });
    this.cb.onEvent({ type: 'feed', text: '🎭 Holo-Decoy deployed! (Explodes on tag)', color: '#67e8f9' });
  }

  private detonateDecoy(d: Decoy, trigger: Ent) {
    sfx.decoyPop();
    this.spawnRing(d.pos.x, d.pos.y + 0.2, d.pos.z, '#22d3ee', 6.8, 0.48, 0, 0.45);
    this.spawnRing(d.pos.x, d.pos.y + 0.3, d.pos.z, '#ffffff', 4.5, 0.32, 0.05, 0.4);
    this.spawnBurst(d.pos.x, d.pos.y + 0.9, d.pos.z, '#38bdf8', 26, 10, 6, 0.6, 10);
    let stunned = 0;
    for (const c of this.ents) {
      if (c.isPlayer || !this.activeChaser(c)) continue;
      if (c.pos.distanceTo(d.pos) < 6.5) {
        c.stunT = Math.max(c.stunT, 1.5);
        c.dashT = 0;
        const ox = c.pos.x - d.pos.x, oz = c.pos.z - d.pos.z;
        const l = Math.hypot(ox, oz) || 1;
        c.vel.x = (ox / l) * 9; c.vel.z = (oz / l) * 9;
        this.spawnBadge(c.pos.x, c.pos.y, c.pos.z, '⚡ FLASHED!', '#67e8f9', '#06b6d4', 1.25);
        stunned++;
      }
    }
    this.addScore(45 * Math.max(1, stunned));
    this.addCoins(2, 'Decoy Flash!');
    this.cb.onEvent({ type: 'feed', text: `🎭⚡ ${trigger.name} fell for Holo-Decoy — stunned ${stunned}!`, color: '#67e8f9' });
  }

  private moveInput() {
    const v = new THREE.Vector2(0, 0);
    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) v.y += 1;
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) v.y -= 1;
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) v.x += 1;
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) v.x -= 1;
    v.x += this.touchMove.x; v.y += this.touchMove.y;
    if (v.lengthSq() > 1) v.normalize();
    return v;
  }

  // ================= PHYSICS =================
  private groundAt(x: number, z: number, y: number) {
    let g = 0;
    const m = R * 0.5;
    for (const o of this.obs) {
      if (y < o.h - STEP) continue;
      if (o.kind === 'box') { if (x >= o.x0 - m && x <= o.x1 + m && z >= o.z0 - m && z <= o.z1 + m) g = Math.max(g, o.h); }
      else if (Math.hypot(x - o.cx, z - o.cz) <= o.r + m) g = Math.max(g, o.h);
    }
    return g;
  }

  private collide(e: Ent) {
    e.bumpH = 0;
    for (const o of this.obs) {
      const rel = o.h - e.pos.y;
      if (rel <= 0.02) continue;
      let nx: number, nz: number, pen: number;
      if (o.kind === 'box') {
        const cx = clamp(e.pos.x, o.x0, o.x1), cz = clamp(e.pos.z, o.z0, o.z1);
        const dx = e.pos.x - cx, dz = e.pos.z - cz;
        const d2 = dx * dx + dz * dz;
        if (d2 >= R * R) continue;
        if (d2 > 1e-8) { const d = Math.sqrt(d2); nx = dx / d; nz = dz / d; pen = R - d; }
        else {
          const l = e.pos.x - o.x0, rr = o.x1 - e.pos.x, f = e.pos.z - o.z0, k = o.z1 - e.pos.z;
          const mn = Math.min(l, rr, f, k);
          if (mn === l) { nx = -1; nz = 0; pen = l + R; } else if (mn === rr) { nx = 1; nz = 0; pen = rr + R; }
          else if (mn === f) { nx = 0; nz = -1; pen = f + R; } else { nx = 0; nz = 1; pen = k + R; }
        }
      } else {
        const dx = e.pos.x - o.cx, dz = e.pos.z - o.cz;
        const d = Math.hypot(dx, dz);
        if (d >= o.r + R) continue;
        nx = d > 1e-6 ? dx / d : 1; nz = d > 1e-6 ? dz / d : 0; pen = o.r + R - d;
      }
      if (rel <= STEP && e.vel.y <= 0.5) { e.pos.y = o.h; continue; } // step up small ledges
      e.pos.x += nx * pen; e.pos.z += nz * pen;
      const vn = e.vel.x * nx + e.vel.z * nz;
      if (vn < 0) { e.vel.x -= vn * nx; e.vel.z -= vn * nz; }
      e.bumpH = Math.max(e.bumpH, rel);
    }
  }

  /** momentum-based movement: friction on base speed, slow drag on excess (dash) momentum, Quake-style acceleration */
  private moveEnt(e: Ent, h: number) {
    const th = this.theme;
    const stunned = e.stunT > 0;
    const hasIn = !stunned && e.wishMag > 0.08;
    const sp = Math.hypot(e.vel.x, e.vel.z);
    const align = sp > 0.6 && hasIn ? (e.vel.x * e.wishX + e.vel.z * e.wishZ) / sp : 1;
    if (e.onGround) {
      if (hasIn) e.run = clamp(e.run + h * (align > 0.55 ? 0.75 : -2.2), 0, 1);
      else e.run = Math.max(0, e.run - h * 2.5);
    }
    const top = this.topSpeed(e);
    if (sp > 1e-4) {
      const base = Math.min(sp, top);
      const excess = sp - base;
      // stunned bots skid out on low friction; sprinting chaser bots turning hard also carry real momentum
      const botTurnSlip = !e.isPlayer && e.chaser && sp > 5.5 && align < 0.25 ? 0.65 : 1;
      const fr = e.onGround ? th.friction * (stunned ? 0.26 : e.glideT > 0 ? 0.2 : botTurnSlip) : 0.15;
      const nb = Math.max(0, base - Math.max(base, 1.2) * fr * h * (hasIn ? 0.65 : 1));
      const drag = e.onGround ? th.drag * (stunned ? 0.45 : e.glideT > 0 ? 0.35 : 1) : 0.4;
      const ne = excess * Math.exp(-drag * h);
      const k = (nb + ne) / sp;
      e.vel.x *= k; e.vel.z *= k;
    }
    if (hasIn && e.dashT <= 0 && e.oopT <= 0.5) {
      const maxSp = top * Math.min(1, e.wishMag);
      const cur = e.vel.x * e.wishX + e.vel.z * e.wishZ;
      const add = maxSp - cur;
      if (add > 0) {
        // sprinting chaser bots can't snap 180° instantly — gives skilled players an ankle-break window
        const turnPenalty = !e.isPlayer && e.chaser && sp > 5.5 && align < 0.2 ? 0.58 : 1;
        const speedBonus = e.isPlayer && this.has('speed') ? 1.12 : 1;
        const acc = Math.min((e.onGround ? th.accel * turnPenalty * speedBonus : 2.4) * maxSp * h, add);
        e.vel.x += e.wishX * acc; e.vel.z += e.wishZ * acc;
      }
    }
    // dash steering: curve the dash toward where you aim
    if (e.dashT > 0 && e.isPlayer) {
      const f = this.aimDir();
      const s2 = Math.hypot(e.vel.x, e.vel.z);
      const a0 = Math.atan2(e.vel.x, e.vel.z), a1 = Math.atan2(f.x, f.z);
      let d = a1 - a0;
      while (d > Math.PI) d -= Math.PI * 2;
      while (d < -Math.PI) d += Math.PI * 2;
      const na = a0 + clamp(d, -9 * h, 9 * h);
      e.vel.x = Math.sin(na) * s2; e.vel.z = Math.cos(na) * s2;
    }
    const s3 = Math.hypot(e.vel.x, e.vel.z);
    if (s3 > 26) { e.vel.x *= 26 / s3; e.vel.z *= 26 / s3; }
  }

  private stepEnt(e: Ent, h: number) {
    if (e.isDarkKing) return;
    e.dashT = Math.max(0, e.dashT - h);
    e.glideT = Math.max(0, e.glideT - h);
    e.oopT = Math.max(0, e.oopT - h);
    e.dashCd = Math.max(0, e.dashCd - h);
    e.oopCd = Math.max(0, e.oopCd - h);
    e.invisT = Math.max(0, e.invisT - h);
    e.invisCd = Math.max(0, e.invisCd - h);
    e.impCd = Math.max(0, e.impCd - h);
    e.specCd = Math.max(0, e.specCd - h);
    e.slowT = Math.max(0, e.slowT - h);
    e.boostT = Math.max(0, e.boostT - h);
    e.stunT = Math.max(0, e.stunT - h);
    e.ankleCd = Math.max(0, e.ankleCd - h);
    e.padT = Math.max(0, e.padT - h);
    e.coyote = Math.max(0, e.coyote - h);
    e.airCd = Math.max(0, e.airCd - h);
    e.gimmickCd = Math.max(0, e.gimmickCd - h);
    e.shieldT = Math.max(0, e.shieldT - h);
    e.magnetT = Math.max(0, e.magnetT - h);
    e.chronoCd = Math.max(0, e.chronoCd - h);
    e.land = Math.max(0, e.land - h * 4);

    if (e.wasInvis && e.invisT <= 0) {
      e.wasInvis = false;
      this.spawnBurst(e.pos.x, e.pos.y + 0.8, e.pos.z, '#c084fc', 14, 5, 3, 0.45, 3);
    }

    if (e.isPlayer && this.jumpBuf > 0) {
      this.jumpBuf -= h;
      if (e.onGround || e.coyote > 0) { this.doJump(e); this.jumpBuf = 0; }
    }

    this.moveEnt(e, h);
    if (this.theme.wind && !e.out) e.vel.x += this.windX * h * (e.onGround ? 0.55 : 1);

    let g = (e.vel.y > 0 ? (e.jumpCut ? G_CUT : G_UP) : G_DOWN) * this.theme.gravity;
    if (e.dashT > 0) g *= 0.3;
    if (this.hazards.length && this.inReverse(e)) { g = -g * 0.55; if (e.pos.y > 8) e.vel.y = Math.min(e.vel.y, -1); }
    if (this.hazards.length && !e.out) {
      // updraft columns and the tornado apply a real lift that beats gravity
      for (const hz of this.hazards) {
        if (hz.kind !== 'updraft' && hz.kind !== 'tornado') continue;
        if (e.pos.y > (hz.kind === 'updraft' ? 13 : 12)) continue;
        if (Math.hypot(e.pos.x - hz.x, e.pos.z - hz.z) > hz.r) continue;
        const want = hz.kind === 'updraft' ? 9 : 10;
        if (e.vel.y < want) e.vel.y = Math.min(want, e.vel.y + 100 * h);
        if (e.vel.y > 0.5) e.onGround = false;
        break;
      }
    }
    const prevVy = e.vel.y;
    e.vel.y -= g * h;
    e.pos.addScaledVector(e.vel, h);
    this.collide(e);

    const { L, W } = this;
    const xMax = W / 2 - R;
    if (e.pos.x < -xMax) { e.pos.x = -xMax; if (e.vel.x < 0) e.vel.x = 0; }
    if (e.pos.x > xMax) { e.pos.x = xMax; if (e.vel.x > 0) e.vel.x = 0; }
    let zMin = -SZ + R, zMax = L + SZ - R;
    if (this.walkOut && this.door && e.isPlayer) {
      if (this.door.z > 0) zMax = Math.max(zMax, this.door.z + 2.5); else zMin = Math.min(zMin, this.door.z - 2.5);
    }
    if (this.bossFight() && !this.gateOpen && !e.chaser && !e.out) {
      // the portcullis physically blocks the safe zone
      if (this.dir > 0) zMax = Math.min(zMax, L - 0.4); else zMin = Math.max(zMin, 0.4);
    }
    if (e.out) { /* roam */ }
    else if (e.chaser) { zMin = 0.4; zMax = L - 0.4; }
    else if (this.phase === 'countdown') { if (this.dir > 0) zMax = -0.4; else zMin = L + 0.4; }
    else if (e.safe) { if (this.dir > 0) zMin = L + 0.4; else zMax = -0.4; }
    if (e.pos.z < zMin) { e.pos.z = zMin; if (e.vel.z < 0) e.vel.z = 0; }
    if (e.pos.z > zMax) { e.pos.z = zMax; if (e.vel.z > 0) e.vel.z = 0; }

    const gy = this.groundAt(e.pos.x, e.pos.z, e.pos.y);
    const wasAir = !e.onGround;
    if (e.pos.y <= gy) {
      e.pos.y = gy;
      if (e.vel.y < 0) e.vel.y = 0;
      if (wasAir) {
        const impact = -prevVy;
        e.land = clamp(impact / 16, 0, 1);
        if (e.isPlayer && impact > 4) this.dipV -= Math.min(3.2, impact * 0.16);
        // Alley-Oop landing speed surge / Chaser Pounce impact slam!
        if (e.oopSlam) {
          e.oopSlam = false;
          if (e.chaser) {
            sfx.slam();
            this.shake = Math.max(this.shake, 0.35);
            this.spawnRing(e.pos.x, e.pos.y, e.pos.z, '#ef4444', 6, 0.45, 0, 0.4);
            this.spawnBurst(e.pos.x, e.pos.y + 0.2, e.pos.z, '#fb923c', 18, 8, 5, 0.5);
            let jolted = 0;
            for (const r of this.ents) {
              if (this.activeRunner(r) && r.pos.distanceTo(e.pos) < 5.8) { r.slowT = Math.max(r.slowT, 1.3); jolted++; }
            }
            if (e.isPlayer && jolted) this.cb.onEvent({ type: 'feed', text: `🏀 Pounce Slam jolted ${jolted} runner${jolted > 1 ? 's' : ''}!`, color: '#fb923c' });
          } else {
            e.boostT = Math.max(e.boostT, 1.7);
            this.spawnRing(e.pos.x, e.pos.y, e.pos.z, '#38bdf8', 3.5, 0.35);
            this.spawnBurst(e.pos.x, e.pos.y + 0.2, e.pos.z, '#7dd3fc', 12, 6, 2.5, 0.4);
          }
        }
      }
      e.onGround = true; e.airDash = true; e.jumps = 1; e.oopT = 0; e.jumpCut = false;
      e.coyote = 0.1;
    } else {
      if (e.onGround && e.pos.y - gy > 0.05) { e.onGround = false; }
      else if (e.onGround) { e.pos.y = gy; }
    }

    // pads
    if (e.onGround && e.padT <= 0) {
      for (const p of this.pads) {
        if (p.type === 'jump') {
          if (Math.hypot(e.pos.x - p.x, e.pos.z - p.z) < p.r) {
            e.vel.y = 15.5; e.onGround = false; e.padT = 0.5; e.oopT = 0.6;
            const s = Math.hypot(e.vel.x, e.vel.z);
            if (s > 0.5) { e.vel.x *= 1.15; e.vel.z *= 1.15; }
            if (e.isPlayer) { sfx.launch(); this.dashFx = 0.8; }
          }
        } else if (Math.abs(e.pos.x - p.x) < p.w / 2 && Math.abs(e.pos.z - p.z) < p.d / 2) {
          const s = Math.hypot(e.vel.x, e.vel.z);
          const dx = s > 0.5 ? e.vel.x / s : 0, dz = s > 0.5 ? e.vel.z / s : (e.chaser ? 0 : this.dir);
          const ns = Math.max(s, 17);
          e.vel.x = dx * ns; e.vel.z = dz * ns;
          e.glideT = 0.6; e.run = 1; e.padT = 0.5;
          if (e.isPlayer) { whoosh(0.8); this.dashFx = 0.9; }
        }
      }
    }
  }

  private separate() {
    const es = this.ents;
    for (let i = 0; i < es.length; i++) {
      const a = es[i];
      if (a.out || a.isDarkKing) continue;
      for (let j = i + 1; j < es.length; j++) {
        const b = es[j];
        if (b.out || b.isDarkKing) continue;
        const dx = b.pos.x - a.pos.x, dz = b.pos.z - a.pos.z;
        const d2 = dx * dx + dz * dz;
        if (d2 >= 4 * R * R || d2 < 1e-8 || Math.abs(a.pos.y - b.pos.y) > H * 0.9) continue;
        const d = Math.sqrt(d2), pen = (2 * R - d) / 2;
        const nx = dx / d, nz = dz / d;
        a.pos.x -= nx * pen; a.pos.z -= nz * pen;
        b.pos.x += nx * pen; b.pos.z += nz * pen;
      }
    }
  }

  private inField(e: Ent) { return e.pos.z > 0 && e.pos.z < this.L; }
  private activeChaser(e: Ent) {
    if (e.isBoss && (this.bossDefeated || this.bossDead)) return false;
    return e.chaser && !e.out && e.stunT <= 0;
  }
  private activeRunner(e: Ent) { return !e.chaser && !e.out && !e.safe; }
  private bossFight() { return !!this.boss && !this.player.chaser && !this.darkMode; }

  // ================= AI =================
  private pointBlocked(x: number, z: number, feet: number) {
    for (const o of this.obs) {
      if (o.h - feet <= 1.15) continue;
      if (o.kind === 'box') { if (x > o.x0 - R && x < o.x1 + R && z > o.z0 - R && z < o.z1 + R) return true; }
      else if (Math.hypot(x - o.cx, z - o.cz) < o.r + R) return true;
    }
    return false;
  }

  private lowObstacleAhead(e: Ent, dist: number) {
    const s = Math.hypot(e.vel.x, e.vel.z);
    if (s < 2.5) return false;
    const x = e.pos.x + (e.vel.x / s) * dist, z = e.pos.z + (e.vel.z / s) * dist;
    for (const o of this.obs) {
      const rel = o.h - e.pos.y;
      if (rel <= STEP || rel > 1.2) continue;
      if (o.kind === 'box') { if (x > o.x0 - R && x < o.x1 + R && z > o.z0 - R && z < o.z1 + R) return true; }
      else if (Math.hypot(x - o.cx, z - o.cz) < o.r + R) return true;
    }
    return false;
  }

  private avoidance(e: Ent, dx: number, dz: number) {
    let ax = 0, az = 0;
    for (const o of this.obs) {
      if (o.h - e.pos.y <= 1.15) continue;
      let ox: number, oz: number, d: number;
      if (o.kind === 'box') {
        const cx = clamp(e.pos.x, o.x0, o.x1), cz = clamp(e.pos.z, o.z0, o.z1);
        ox = e.pos.x - cx; oz = e.pos.z - cz; d = Math.hypot(ox, oz);
      } else {
        ox = e.pos.x - o.cx; oz = e.pos.z - o.cz; d = Math.hypot(ox, oz) - o.r;
        const l = Math.hypot(ox, oz) || 1; ox = (ox / l) * Math.max(d, 0.01); oz = (oz / l) * Math.max(d, 0.01);
      }
      if (d > 2.6 || d < 1e-4) continue;
      ox /= d; oz /= d;
      if (ox * dx + oz * dz > 0.25) continue;
      const w = (2.6 - d) / 2.6;
      let tx = -oz, tz = ox;
      const s = tx * dx + tz * dz;
      if (Math.abs(s) < 0.05) { if (e.id % 2) { tx = -tx; tz = -tz; } }
      else if (s < 0) { tx = -tx; tz = -tz; }
      ax += ox * w * 1.1 + tx * w * 1.9;
      az += oz * w * 1.1 + tz * w * 1.9;
    }
    return { ax, az };
  }

  private visibleTo(target: Ent, viewer: Ent) {
    if (target.invisT <= 0) return true;
    return Math.hypot(target.pos.x - viewer.pos.x, target.pos.z - viewer.pos.z) < 1.6;
  }

  private setWish(e: Ent, dx: number, dz: number, mag = 1) {
    const l = Math.hypot(dx, dz);
    if (l < 1e-4 || mag <= 0) { e.wishMag = 0; return; }
    e.wishX = dx / l; e.wishZ = dz / l; e.wishMag = mag;
  }

  /** simulate a heading: how much earlier does the runner arrive than any chaser at future points? */
  private evalHeading(e: Ent, hx: number, hz: number, sp: number, chasers: Ent[]) {
    let safety = 1.4, blocked = false;
    let px = e.pos.x, pz = e.pos.z;
    const react = 0.12 + (1 - this.skill) * 0.1;
    for (const t of [0.25, 0.5, 0.8, 1.15, 1.5]) {
      px = e.pos.x + hx * sp * t; pz = e.pos.z + hz * sp * t;
      if (Math.abs(px) > this.W / 2 - 0.4) { safety -= 0.25; px = clamp(px, -this.W / 2, this.W / 2); }
      if (t <= 0.8 && this.pointBlocked(px, pz, e.pos.y)) { blocked = true; break; }
      const inF = pz > -0.3 && pz < this.L + 0.3;
      if (!inF) continue;
      for (const c of chasers) {
        const cs = this.topSpeed(c) * 1.02 + (c.dashCd <= 0 ? 1.4 : 0);
        const cx = c.pos.x + c.vel.x * Math.min(t, 0.25), cz = c.pos.z + c.vel.z * Math.min(t, 0.25);
        const d = Math.hypot(px - cx, pz - cz) - (2 * R + TAG_REACH);
        const tc = Math.max(0, d) / cs + react;
        safety = Math.min(safety, tc - t);
      }
    }
    return { safety, blocked, endX: px };
  }

  private bestHeading(e: Ent, chasers: Ent[], sp: number) {
    const dirS = this.dir;
    const n = 9 + Math.round(8 * this.skill);
    let best = { hx: e.headX, hz: e.headZ, score: -Infinity, safety: 0 };
    for (let i = 0; i <= n; i++) {
      let hx: number, hz: number;
      if (i === n) { const l = Math.hypot(e.headX, e.headZ) || 1; hx = e.headX / l; hz = e.headZ / l; }
      else {
        const a = -1.9 + (3.8 * i) / (n - 1);
        hx = Math.sin(a); hz = Math.cos(a) * dirS;
      }
      const r = this.evalHeading(e, hx, hz, sp, chasers);
      const wallD = this.W / 2 - Math.abs(r.endX);
      // urgency: as the clock runs down, progress matters more than safety
      const urg = clamp(1 - this.timeLeft / this.roundTime, 0, 1);
      const inZone = !this.inField(e);
      let score = Math.min(r.safety, 1.0) * 2.6 * (1 - urg * 0.45) + hz * dirS * (1.1 + urg * 2.2 + (inZone ? 0.6 : 0));
      if (r.blocked) score -= 2.5;
      if (wallD < 2.5) score -= (2.5 - wallD) * 0.25;
      score += (hx * e.headX + hz * e.headZ) * 0.25;
      score += (Math.random() - 0.5) * (1 - this.skill) * 0.8;
      if (score > best.score) best = { hx, hz, score, safety: r.safety };
    }
    return best;
  }

  private thinkOut(e: Ent) {
    const side = e.pos.x < 0 ? -1 : 1;
    const tx = side * (this.W / 2 - 1), tz = clamp(e.pos.z, this.L * 0.2, this.L * 0.8);
    const dx = tx - e.pos.x, dz = tz - e.pos.z;
    if (Math.hypot(dx, dz) < 0.5) this.setWish(e, 0, 0, 0); else this.setWish(e, dx, dz, 0.8);
  }

  private thinkRunner(e: Ent, dt: number) {
    const { L, W } = this;
    const t = this.timeT;
    const dirS = this.dir;
    if (e.safe) {
      const wob = Math.sin(this.clock * e.wobFreq + e.wobPhase);
      this.setWish(e, wob, 0, 0.25);
      return;
    }
    const chasers = this.ents.filter((c) => this.activeChaser(c) && this.visibleTo(c, e));
    const sp = this.topSpeed(e) / (0.72 + 0.28 * e.run) * 0.92;

    if (!e.started) {
      let go = t >= e.startDelay;
      const entry = this.bestHeading(e, chasers, sp);
      if (go && e.persona !== 'bold') {
        const need = e.persona === 'patient' ? 0.35 : 0.05;
        go = entry.safety > need || this.timeLeft < this.roundTime * (e.persona === 'patient' ? 0.6 : 0.75);
      }
      if (!go) {
        // slide along the line looking for the best opening
        e.thinkT -= dt;
        if (e.thinkT <= 0) {
          e.thinkT = rand(0.3, 0.7);
          let bx = e.pos.x, bs = -Infinity;
          for (let i = 0; i < 6; i++) {
            const x = rand(-W / 2 + 2, W / 2 - 2);
            const entryZ = dirS > 0 ? 6 : L - 6;
            let s = -Math.abs(x - e.pos.x) * 0.05;
            for (const c of chasers) s = Math.min(s + 0, s) + Math.min(6, Math.hypot(c.pos.x - x, c.pos.z - entryZ)) * 0.15;
            if (s > bs) { bs = s; bx = x; }
          }
          e.laneX = bx;
        }
        this.setWish(e, clamp(e.laneX - e.pos.x, -1, 1), 0, Math.min(0.6, Math.abs(e.laneX - e.pos.x) * 0.3));
        return;
      }
      e.started = true;
      e.headX = entry.hx; e.headZ = entry.hz;
    }

    // re-plan heading periodically (faster for skilled bots)
    e.thinkT -= dt;
    if (e.thinkT <= 0) {
      e.thinkT = lerp(0.2, 0.05, this.skill) + rand(0, 0.04);
      const b = this.bestHeading(e, chasers, sp);
      e.headX = b.hx; e.headZ = b.hz; e.safety = b.safety;
    }
    let dx = e.headX, dz = e.headZ;
    if (e.safety > 0.8) dx += Math.sin(this.clock * e.wobFreq + e.wobPhase) * e.wobAmp;

    // juke: fake one way, then dash the other
    if (e.jukeT > 0) {
      e.jukeT -= dt;
      dx = e.jukeDir; dz = dirS * 0.3;
      if (e.jukeT <= 0 && e.dashCd <= 0) this.startDash(e, -e.jukeDir * 0.75, dirS * 0.65, 0.92, 3.2 - this.skill);
    }

    const av = this.avoidance(e, dx, dz);
    this.setWish(e, dx + av.ax, dz + av.az, 1);

    // hop low obstacles before hitting them
    if (e.onGround && (this.lowObstacleAhead(e, 0.9) || (e.bumpH > STEP && e.bumpH <= 1.2))) this.doJump(e);

    let closest: Ent | null = null, cd = Infinity, closing = 0;
    for (const c of chasers) {
      const d = Math.hypot(e.pos.x - c.pos.x, e.pos.z - c.pos.z);
      if (d < cd) {
        cd = d; closest = c;
        const rvx = c.vel.x - e.vel.x, rvz = c.vel.z - e.vel.z;
        closing = d > 0.01 ? (rvx * (e.pos.x - c.pos.x) + rvz * (e.pos.z - c.pos.z)) / d : 0;
      }
    }
    const toLine = dirS > 0 ? L - e.pos.z : e.pos.z;
    if (!closest || !this.inField(e) || e.jukeT > 0) {
      if (toLine < 5 && e.dashCd <= 0 && cd < 7 && Math.random() < dt * 5) this.startDash(e, 0, dirS, 0.92, 3.2);
      return;
    }
    e.reactT -= dt;
    if (e.reactT > 0) return;
    const react = dt * (2 + 9 * this.skill);

    // react to an incoming lunge: dash perpendicular to it
    const lunger = chasers.find((c) => c.dashT > 0 && Math.hypot(c.pos.x - e.pos.x, c.pos.z - e.pos.z) < 5);
    if (lunger && Math.random() < this.skill * 0.85) {
      e.reactT = 0.15;
      if (e.hasOop && e.oopCd <= 0) { e.vel.set(e.headX * 10, 14, dirS * 10); e.oopT = 1; e.oopCd = OOP_CD; e.onGround = false; return; }
      if (e.dashCd <= 0) {
        const lv = Math.hypot(lunger.vel.x, lunger.vel.z) || 1;
        let px = -lunger.vel.z / lv, pz = lunger.vel.x / lv;
        if (px * (e.pos.x - lunger.pos.x) + pz * (e.pos.z - lunger.pos.z) < 0) { px = -px; pz = -pz; }
        this.startDash(e, px + dirS * 0 + e.headX * 0.3, pz + e.headZ * 0.3, 0.92, 3.2 - this.skill);
        return;
      }
      if (e.onGround) { this.doJump(e); return; }
    }

    if (e.hasOop && e.oopCd <= 0 && cd < 2.2 && Math.random() < react) {
      e.vel.set(e.headX * 10, 14, dirS * 10); e.oopT = 1; e.oopCd = OOP_CD; e.onGround = false;
    } else if (e.hasInvis && e.invisCd <= 0 && closest.targetId === e.id && cd < 7 && Math.random() < dt * 1.5) {
      e.invisT = 2.5; e.invisCd = 18;
      for (const c of chasers) if (c.targetId === e.id) { c.huntX = e.pos.x; c.huntZ = e.pos.z; c.huntT = 5; c.targetId = -1; }
    } else if (cd > 2.2 && cd < 4.8 && closing > 1 && e.jukeCd <= 0 && e.dashCd <= 0 && Math.random() < (e.persona === 'juker' ? 2.2 : 1) * react * 0.45) {
      const side = Math.sign(closest.pos.x - e.pos.x) || (Math.random() < 0.5 ? -1 : 1);
      e.jukeDir = Math.random() < 0.6 ? side : -side;
      e.jukeT = rand(0.14, 0.26);
      e.jukeCd = rand(2.5, 4);
    } else if (e.safety < 0.1 && cd < 3.2 && e.dashCd <= 0 && Math.random() < react) {
      // dash along the safest heading computed at dash speed
      const b = this.bestHeading(e, chasers, 15);
      this.startDash(e, b.hx, b.hz, 0.92, 3.3 - this.skill);
    } else if (toLine < 7 && cd < 6 && e.dashCd <= 0 && Math.random() < react) {
      this.startDash(e, e.headX * 0.3, dirS, 0.92, 3.3);
    }
  }

  private assignTargets() {
    const runners = this.ents.filter((r) => this.activeRunner(r) && r.invisT <= 0);
    const chasers = this.ents.filter((c) => this.activeChaser(c) && !c.isPlayer && !c.isBoss);
    type Pair = { c: Ent; id: number; t: number };
    const pairs: Pair[] = [];
    // chasers who are hunting a cloaked runner (or smelling one) keep their focus
    const busy = new Set<number>();
    for (const c of chasers) {
      if (c.huntT > 0.5) { busy.add(c.id); continue; }
      if (c.targetId >= 0) {
        const t = this.ents.find((x) => x.id === c.targetId);
        if (t && t.invisT > 0 && this.activeRunner(t)) { busy.add(c.id); continue; }
      }
      const s = this.topSpeed(c) / (0.72 + 0.28 * c.run);
      for (const r of runners) {
        let t = interceptTime(c.pos.x, c.pos.z, r.pos.x, r.pos.z, r.vel.x, r.vel.z, s);
        if (!r.started && !r.isPlayer) t += 2.5;
        if (!this.inField(r)) t += 4;
        if (r.isPlayer) t -= 0.25 * this.skill; // the human is the juiciest target
        pairs.push({ c, id: r.id, t });
      }
      for (const d of this.decoys) {
        let fooled = c.fooled.get(d.id);
        if (fooled === undefined) { fooled = Math.random() < 1 - this.skill * 0.6; c.fooled.set(d.id, fooled); }
        if (fooled) pairs.push({ c, id: d.id, t: Math.hypot(d.pos.x - c.pos.x, d.pos.z - c.pos.z) / s - 0.6 });
      }
    }
    pairs.sort((a, b) => a.t - b.t);
    const done = new Set<number>(busy);
    const count = new Map<number, number>();
    for (const cap of [1, 2]) {
      for (const p of pairs) {
        if (done.has(p.c.id)) continue;
        if ((count.get(p.id) ?? 0) >= cap) continue;
        if (p.c.style === 'zoner' && p.t > 1.6) continue;
        if (cap === 2 && p.t > 3) continue;
        done.add(p.c.id);
        count.set(p.id, (count.get(p.id) ?? 0) + 1);
        p.c.targetId = p.id;
        p.c.role = cap === 1 ? 'chase' : 'cut';
      }
    }
    for (const c of chasers) if (!done.has(c.id)) { c.targetId = -1; c.role = 'zone'; }
  }

  private findTarget(id: number): { pos: THREE.Vector3; vel: THREE.Vector3; dashCd: number } | null {
    const r = this.ents.find((x) => x.id === id);
    if (r) return this.activeRunner(r) ? r : null;
    const d = this.decoys.find((x) => x.id === id);
    return d ? { pos: d.pos, vel: d.vel, dashCd: 1 } : null;
  }

  private thinkChaser(e: Ent, dt: number) {
    if (e.isBoss) { this.thinkBoss(e, dt); return; }
    const { L, W } = this;
    const t = this.clock;
    if (e.stunT > 0) { this.setWish(e, 0, 0, 0); return; }
    if (e.hesitT > 0) { e.hesitT -= dt; this.setWish(e, 0, 0, 0); return; }
    if (Math.random() < dt * 0.12 * (1.15 - this.skill)) e.hesitT = rand(0.1, 0.35);
    if (Math.random() < dt * 0.05) e.style = pick(STYLES);

    // bump into an invisible runner = notice them
    for (const r of this.ents) if (this.activeRunner(r) && r.invisT > 0 && Math.hypot(r.pos.x - e.pos.x, r.pos.z - e.pos.z) < 1.6) { e.targetId = r.id; e.role = 'chase'; }

    const target = e.targetId >= 0 ? this.findTarget(e.targetId) : null;
    if (!target) e.targetId = -1;
    const s = this.topSpeed(e) / (0.72 + 0.28 * e.run);
    let tx: number, tz: number, dist = Infinity;
    if (target) {
      e.seenT -= dt;
      // realistic reaction window (0.14s on insane -> 0.34s on easy) so sharp cutbacks actually make chasers commit & overshoot
      if (e.seenT <= 0) { e.seenT = 0.22 * (1 - this.skill) + 0.14; e.seen.copy(target.pos); e.seenV.copy(target.vel); }
      dist = Math.hypot(target.pos.x - e.pos.x, target.pos.z - e.pos.z);
      const lead = 0.35 + 0.65 * this.skill;
      const ti = Math.min(1.6, interceptTime(e.pos.x, e.pos.z, e.seen.x, e.seen.z, e.seenV.x * lead, e.seenV.z * lead, s));
      tx = e.seen.x + e.seenV.x * lead * ti; tz = e.seen.z + e.seenV.z * lead * ti;
      if (e.role === 'cut' || (e.style === 'interceptor' && dist > 3)) {
        tz = e.seen.z + this.dir * clamp(dist * 0.5, 2, 7);
        tx = e.seen.x + e.seenV.x * 0.5;
      } else if (e.style === 'flanker' && dist > 3) {
        const px = -(target.pos.z - e.pos.z) / dist, pz = (target.pos.x - e.pos.x) / dist;
        const off = Math.min(dist * 0.45, 4.5) * e.flankSide;
        tx += px * off; tz += pz * off;
      }
      // herd toward the wall: approach from the inside
      if (Math.abs(target.pos.x) > W / 2 - 5) tx -= Math.sign(target.pos.x) * 0.9;
      tz = clamp(tz, 0.8, L - 0.8);
      // no camping on the runners' start line while the target is still in the safe zone
      const tIn = target.pos.z > 0 && target.pos.z < L;
      if (!tIn) { const buf = 3.5 + (1 - this.skill) * 1.5; if (this.dir > 0) tz = Math.max(tz, buf); else tz = Math.min(tz, L - buf); }
    } else if (e.huntT > 0) {
      // hunting the last known position of a cloaked runner: sweep the area
      e.huntT -= dt;
      const dxh = e.huntX - e.pos.x, dzh = e.huntZ - e.pos.z;
      const dh = Math.hypot(dxh, dzh);
      if (dh > 1.6) { tx = e.huntX; tz = e.huntZ; }
      else {
        const a = t * 1.6 + e.wobPhase;
        tx = e.huntX + Math.cos(a) * 4.5; tz = e.huntZ + Math.sin(a) * 4.5;
      }
      // smell a cloaked runner very close by
      for (const r of this.ents) {
        if (this.activeRunner(r) && r.invisT > 0 && Math.hypot(r.pos.x - e.pos.x, r.pos.z - e.pos.z) < 3 && Math.random() < dt * 0.6) {
          e.targetId = r.id; e.role = 'chase'; e.huntT = 0;
        }
      }
    } else {
      // defensive line across the field in front of the runners
      const idle = this.ents.filter((c) => this.activeChaser(c) && !c.isPlayer && c.targetId < 0).sort((a, b) => a.id - b.id);
      const k = idle.indexOf(e), m = Math.max(1, idle.length);
      const lineZ = this.dir > 0 ? L * 0.3 : L * 0.7;
      tx = -W / 2 + ((k + 0.5) / m) * W + Math.sin(t * 0.8 + e.wobPhase) * Math.min(4, W / m / 2);
      tz = lineZ + (k % 2 ? 3 : -3) + Math.cos(t * 0.6 + e.wobPhase) * 2;
    }

    let dx = tx - e.pos.x, dz = tz - e.pos.z;
    const dd = Math.hypot(dx, dz);
    if (dd < 0.3) { this.setWish(e, 0, 0, 0); return; }
    dx /= dd; dz /= dd;
    if (dist > 5) {
      const wv = Math.sin(t * e.wobFreq * 1.4 + e.wobPhase) * e.wobAmp * 0.8;
      const ox = dx, oz = dz;
      dx = ox - oz * wv; dz = oz + ox * wv;
    }
    if (e.jukeT > 0) {
      e.jukeT -= dt;
      const ox = dx, oz = dz;
      dx = -oz * e.jukeDir + ox * 0.3; dz = ox * e.jukeDir + oz * 0.3;
      if (e.jukeT <= 0 && target && e.dashCd <= 0) {
        this.startDash(e, target.pos.x + target.vel.x * 0.2 - e.pos.x, target.pos.z + target.vel.z * 0.2 - e.pos.z, 0.95, 3 - this.skill);
      }
    }
    for (const o of this.ents) {
      if (o === e || !this.activeChaser(o)) continue;
      const ox = e.pos.x - o.pos.x, oz = e.pos.z - o.pos.z;
      const d2 = ox * ox + oz * oz;
      if (d2 < 4 && d2 > 1e-4) { dx += ox * 0.35; dz += oz * 0.35; }
    }
    const av = this.avoidance(e, dx, dz);
    const sm = target ? 1 : 0.7 + 0.15 * Math.sin(t * 0.8 + e.wobPhase * 3);
    this.setWish(e, dx + av.ax, dz + av.az, sm);

    if (e.onGround && (this.lowObstacleAhead(e, 0.9) || (e.bumpH > STEP && e.bumpH <= 1.2))) this.doJump(e);

    if (target && e.jukeT <= 0) {
      const react = dt * (2.5 + 9 * this.skill);
      // bait: smart chasers wait for the runner to burn their dash first
      const baitWait = this.skill > 0.5 && target.dashCd <= 0 && dist > 2.1 ? 0.35 : 1;
      const tgtY = target.pos.y;
      if (dist > 2.6 && dist < 4.6 && e.jukeCd <= 0 && e.dashCd <= 0 && Math.random() < react * 0.22) {
        e.jukeDir = Math.random() < 0.5 ? -1 : 1;
        e.jukeT = rand(0.1, 0.2);
        e.jukeCd = rand(3, 5);
      } else if (dist < 3.6 && e.dashCd <= 0 && Math.random() < react * baitWait) {
        const ld = dist / 15;
        this.startDash(e, target.pos.x + target.vel.x * ld - e.pos.x, target.pos.z + target.vel.z * ld - e.pos.z, 0.95, 3 - this.skill);
      } else if (e.hasOop && e.oopCd <= 0 && dist < 5 && tgtY > 1.0 && Math.random() < react) {
        const l = dist || 1;
        e.vel.set((target.pos.x - e.pos.x) / l * 10, 13, (target.pos.z - e.pos.z) / l * 10);
        e.oopT = 1; e.oopCd = OOP_CD; e.onGround = false;
      }
      if (dist < 2.5 && tgtY > e.pos.y + 0.6 && e.onGround && Math.random() < dt * 6 * this.skill) this.doJump(e);
    }
  }

  // ================= RULES =================
  private addScore(n: number) { this.score += n; this.levelScore += n; }
  private addCoins(n: number, reason: string) {
    this.coins += n; this.levelCoins += n;
    this.cb.onEvent({ type: 'coins', amount: n, reason });
    sfx.coin();
  }

  private tag(r: Ent, by: Ent | null, reason?: string) {
    r.out = true; r.safe = false; r.invisT = 0; r.dashT = 0;
    if (r.avatar) setChaserLook(r.avatar, true);
    if (r.isPlayer) {
      this.fpSuitMat.color.set('#1c1f26');
      this.shake = 0.6;
      // quota already met? getting tagged just advances you to the next level
      const advance = !this.boss && !this.s.startAsChaser && this.crossings >= this.need;
      if (advance && this.advanceT <= 0) this.advanceT = 1.9;
      sfx.tagged();
      this.cb.onEvent({ type: 'tagged' });
      this.cb.onEvent({ type: 'banner', text: reason ? 'TOO SLOW!' : 'TAGGED!', sub: advance ? 'Quota already met: advancing to the next level!' : "You're out. You join the Chasers next wave", color: advance ? '#4ade80' : '#ef4444' });
      this.cb.onEvent({ type: 'feed', text: reason ? `⏰ You ran out of time` : `🦈 ${by?.name ?? 'A chaser'} tagged you!`, color: '#f87171' });
    } else if (by?.isPlayer) {
      this.tags++;
      this.addScore(75 * this.level);
      this.addCoins(3, 'Tag');
      sfx.tag();
      this.cb.onEvent({ type: 'feed', text: `🦈 You tagged ${r.name}!`, color: '#fb7185' });
    } else {
      this.cb.onEvent({ type: 'feed', text: reason ? `⏰ ${r.name} ran out of time` : `🦈 ${by?.name} tagged ${r.name}`, color: '#fca5a5' });
    }
  }

  /** Ankle breaking: a chaser closing on you at high speed gets its ankles snapped by a hard turn or a brisk cross-dash. Brief stumble, no reward. */
  private checkAnkleBreaks(dt: number) {
    const p = this.player;
    if (!this.activeRunner(p)) return;
    this.velHistT -= dt;
    if (this.velHistT <= 0) {
      this.velHistT = 0.03;
      this.velHist.push({ t: this.clock, vx: p.vel.x, vz: p.vel.z });
      while (this.velHist.length && this.clock - this.velHist[0].t > 0.5) this.velHist.shift();
    }
    const pSp = Math.hypot(p.vel.x, p.vel.z);
    if (pSp < 6) return;
    const phx = p.vel.x / pSp, phz = p.vel.z / pSp;
    let old: { vx: number; vz: number; sp: number } | null = null;
    for (const s of this.velHist) {
      const age = this.clock - s.t;
      if (age < 0.1 || age > 0.4) continue;
      const sp = Math.hypot(s.vx, s.vz);
      if (sp > 5.5 && (!old || sp > old.sp)) old = { vx: s.vx, vz: s.vz, sp };
    }
    const sharpCos = Math.cos((100 + this.skill * 12) * Math.PI / 180);
    const dashCos = Math.cos(70 * Math.PI / 180);
    for (const c of this.ents) {
      if (c.isPlayer || !c.chaser || c.out || c.stunT > 0 || c.ankleCd > 0 || c.isBoss) continue;
      const dx = p.pos.x - c.pos.x, dz = p.pos.z - c.pos.z;
      const d = Math.hypot(dx, dz);
      if (d > 3.6 || d < 0.4 || Math.abs(p.pos.y - c.pos.y) > 1.6) continue;
      const cSp = Math.hypot(c.vel.x, c.vel.z);
      if (cSp < 6.8) continue;
      const chx = c.vel.x / cSp, chz = c.vel.z / cSp;
      const closing = chx * (dx / d) + chz * (dz / d);
      if (closing < 0.45) continue;
      const alignNew = chx * phx + chz * phz;
      let broke = false;
      if (old && (old.vx * phx + old.vz * phz) / old.sp < sharpCos) {
        const chasingOld = (chx * old.vx + chz * old.vz) / old.sp;
        if (chasingOld > 0.5 && alignNew < 0) broke = true;
      }
      if (!broke && p.dashT > 0.03 && alignNew < dashCos && d < 2.6) broke = true;
      if (!broke) continue;
      c.stunT = lerp(0.42, 0.3, this.skill);
      c.ankleCd = 2.5; c.dashT = 0;
      const skid = cSp * 0.6;
      c.vel.x = chx * skid; c.vel.z = chz * skid;
      this.spawnRing(c.pos.x, c.pos.y, c.pos.z, '#facc15', 2.6, 0.35, 0, 0.3);
      this.spawnBurst(c.pos.x, c.pos.y + 0.25, c.pos.z, '#facc15', 12, 6, 3.5, 0.45, 12);
      this.spawnBadge(c.pos.x, c.pos.y, c.pos.z, '💥 ANKLES!', '#fde047', '#f59e0b', 0.9);
      sfx.ankleBreak();
      this.hitStopT = Math.max(this.hitStopT, 0.05);
      this.ankleBreaks++;
      this.cb.onEvent({ type: 'ankle', name: c.name });
    }
  }

  /** capsule vs capsule: horizontal overlap of radii + reach, and vertical overlap of body spans */
  private checkTags() {
    for (const c of this.ents) {
      if (!this.activeChaser(c)) continue;
      const reach = 2 * R + TAG_REACH + (c.dashT > 0 ? 0.12 : 0);
      for (const r of this.ents) {
        if (!this.activeRunner(r) || !this.inField(r) || r.shieldT > 0) continue;
        const dx = r.pos.x - c.pos.x, dz = r.pos.z - c.pos.z;
        if (dx * dx + dz * dz < reach * reach && Math.abs(r.pos.y - c.pos.y) < H * 0.95) this.tag(r, c);
      }
      for (let i = this.decoys.length - 1; i >= 0; i--) {
        const d = this.decoys[i];
        if (Math.hypot(d.pos.x - c.pos.x, d.pos.z - c.pos.z) < reach + 0.35) {
          this.world.remove(d.avatar.root);
          this.decoys.splice(i, 1);
          this.detonateDecoy(d, c);
        }
      }
    }
  }

  private checkGoals() {
    for (const r of this.ents) {
      if (!this.activeRunner(r)) continue;
      if (r.isPlayer && this.walkOut) continue;
      const crossed = this.dir > 0 ? r.pos.z > this.L + 0.5 : r.pos.z < -0.5;
      if (!crossed) continue;
      if (r.isPlayer && this.boss && !this.gateOpen && !this.gateWarned && Math.abs(r.pos.z - (this.dir > 0 ? this.L : 0)) < 1.6) {
        this.gateWarned = true;
        this.cb.onEvent({ type: 'banner', text: '🔒 GATE LOCKED', sub: `Defeat the King: ${this.crownsGot}/${CROWNS_NEED} crowns`, color: '#fde047' });
      }
      r.safe = true;
      if (r.isPlayer) {
        this.crossings++;
        if (this.crossings === this.need && !this.boss && !this.s.startAsChaser) this.cb.onEvent({ type: 'feed', text: '✅ Quota met! If you get tagged now, you advance.', color: '#4ade80' });
        const c = Math.round((5 + this.level * 2) * COIN_MULT[this.s.difficulty]);
        this.addCoins(c, 'Successful pass!');
        this.addScore(100 * this.level + Math.round(this.timeLeft * 5));
        sfx.safe();
        this.cb.onEvent({ type: 'banner', text: 'SAFE!', sub: `+${c} coins`, color: '#22c55e' });
        this.cb.onEvent({ type: 'feed', text: `✅ You crossed safely! (${this.crossings}/${this.need})`, color: '#4ade80' });
      }
    }
  }

  private checkCoins() {
    for (const c of this.coinList) {
      if (c.taken) continue;
      const p = this.player.pos;
      if (Math.hypot(p.x - c.x, p.z - c.z) < 0.4 + R + 0.25 && c.y > p.y - 0.3 && c.y < p.y + H + 0.3) {
        c.taken = true;
        this.world.remove(c.mesh);
        this.addCoins(1, 'Coin');
        this.addScore(10);
      }
    }
  }

  private endRound() {
    if (this.bossDead) return;
    this.phase = 'roundEnd';
    this.phaseT = 2.6;
    for (const e of this.ents) if (e.out) { e.out = false; this.setChaser(e, true); }
    const runners = this.ents.filter((e) => !e.chaser);
    const playerIn = !this.player.chaser;
    const lone = playerIn && runners.length === 1;
    const lastStanding = lone && this.lastStand && this.player.safe;
    if (!this.player.chaser) this.addScore(50 * this.level);
    if (this.bossFight() && !this.bossDead && this.round >= BOSS_WAVES) {
      this.cb.onEvent({ type: 'banner', text: '👑 THE KING STANDS VICTORIOUS', sub: `You needed 5 crowns in wave ${BOSS_WAVES}.`, color: '#ef4444' });
      this.endLevel(false);
      return;
    }
    if (runners.length === 0 || lastStanding || this.round >= this.maxRounds) { this.endLevel(lastStanding); return; }
    if (lone && !this.lastStand) {
      // the player is the last minnow: play it out alone instead of ending the level
      this.lastStand = true;
      this.phaseT = 3.4;
      this.cb.onEvent({ type: 'banner', text: 'LAST MINNOW!', sub: 'Every bot is a chaser. Run the gauntlet alone!', color: '#f43f5e' });
      return;
    }
    this.cb.onEvent({ type: 'banner', text: `WAVE ${this.round} OVER`, sub: `${runners.length} runner${runners.length > 1 ? 's' : ''} left`, color: '#38bdf8' });
  }

  private endLevel(lastStanding: boolean) {
    if (this.phase === 'levelEnd') return;
    this.phase = 'levelEnd';
    const survived = !this.player.chaser;
    const runnersLeft = this.ents.filter((e) => !e.chaser).length;
    const passed = this.darkMode ? this.darkWon : this.boss ? this.bossDead : this.s.startAsChaser ? runnersLeft === 0 || this.tags >= this.chaserNeed() : lastStanding || survived || this.crossings >= this.need;
    const isFinal = Boolean(this.theme.isFinal);
    if (this.darkMode && this.darkWon) { this.addCoins(600 * COIN_MULT[this.s.difficulty], '🌑 Dark King slain!'); this.addScore(10000); }
    if (passed) {
      const bonus = Math.round((isFinal ? 120 : 20 * this.level) * COIN_MULT[this.s.difficulty]) + (lastStanding ? 50 : 0);
      this.addCoins(bonus, isFinal ? '👑 COLISEUM CHAMPION!' : lastStanding ? 'Last Minnow Standing!' : 'Level clear bonus');
      this.addScore((isFinal ? 2500 : 500) * this.level + (lastStanding ? 1000 * this.level : 0));
      if (isFinal) sfx.champion(); else sfx.levelUp();
    }
    this.exitLock();
    this.cb.onEvent({
      type: 'levelEnd',
      result: {
        level: this.level, passed,
        crossings: this.s.startAsChaser ? this.tags : this.crossings,
        need: this.s.startAsChaser ? this.chaserNeed() : this.need,
        lastStanding, tags: this.tags, ankleBreaks: this.ankleBreaks,
        scoreGained: this.levelScore, coinsGained: this.levelCoins, isFinal, darkKing: this.darkMode,
      },
    });
    this.emitHud();
  }

  // ================= HOOP / ALLEY-OOP =================
  private buildHoopMesh() {
    const g = new THREE.Group();
    const board = new THREE.Mesh(new THREE.BoxGeometry(2.0, 1.25, 0.06), new THREE.MeshStandardMaterial({ color: '#f8fafc', transparent: true, opacity: 0.55, emissive: '#bae6fd', emissiveIntensity: 0.3 }));
    board.position.y = 0.45;
    const sq = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.5, 0.07), new THREE.MeshBasicMaterial({ color: '#fb923c', wireframe: true }));
    sq.position.set(0, 0.28, 0.04);
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.09, 0.5), new THREE.MeshStandardMaterial({ color: '#f97316', emissive: '#ea580c', emissiveIntensity: 0.8 }));
    arm.position.set(0, -0.05, 0.27);
    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.5, 0.05, 8, 30), new THREE.MeshStandardMaterial({ color: '#f97316', emissive: '#ea580c', emissiveIntensity: 1.4 }));
    rim.rotation.x = Math.PI / 2; rim.position.set(0, -0.05, 0.55);
    const net = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.28, 0.6, 12, 1, true), new THREE.MeshBasicMaterial({ color: '#ffffff', wireframe: true, transparent: true, opacity: 0.75 }));
    net.position.set(0, -0.37, 0.55);
    g.add(board, sq, arm, rim, net);
    return g;
  }

  private launchAlleyOop(p: Ent, f: THREE.Vector3) {
    p.oopCd = OOP_CD; p.oopSlam = false; p.airDash = false; p.jumps = 0; p.run = 1;
    const D = 9;
    const hx = clamp(p.pos.x + f.x * D, -this.W / 2 + 2, this.W / 2 - 2);
    const hz = clamp(p.pos.z + f.z * D, -SZ + 2, this.L + SZ - 2);
    const hy = 6;
    const T = 0.72;
    const G = G_UP * this.theme.gravity;
    // ballistic solve: arrive at the hoop exactly at the apex of the arc
    p.vel.set((hx - p.pos.x) / T, (hy - p.pos.y + 0.5 * G * T * T) / T, (hz - p.pos.z) / T);
    p.oopT = T + 0.2; p.onGround = false; p.jumpCut = false;
    this.dashFx = 1.2; this.armDash = 0.9;
    sfx.launch();
    const mesh = this.buildHoopMesh();
    mesh.position.set(hx, hy, hz);
    mesh.rotation.y = Math.atan2(p.pos.x - hx, p.pos.z - hz);
    this.world.add(mesh);
    this.hoop = { mesh, x: hx, y: hy, z: hz, t: 0, dunk: false, dunkT: 0 };
    this.spawnRing(p.pos.x, p.pos.y, p.pos.z, '#38bdf8', 4.5, 0.45);
    this.spawnBurst(p.pos.x, p.pos.y + 0.3, p.pos.z, '#60a5fa', 14, 7, 5, 0.5);
    this.cb.onEvent({ type: 'abilityFx', color: 'rgba(56,189,248,0.35)' });
    let boosted = 0;
    for (const e of this.ents) {
      if (e === p || !this.activeRunner(e) || e.pos.distanceTo(p.pos) > 6) continue;
      e.vel.set(f.x * 4, 10, this.dir * 6); e.oopT = 0.8; e.onGround = false; e.boostT = 1.2;
      this.spawnBeam(p.pos.clone().add(new THREE.Vector3(0, 1, 0)), e.pos.clone().add(new THREE.Vector3(0, 1, 0)), '#38bdf8', 0.5, 0.07);
      boosted++;
    }
    if (boosted) this.cb.onEvent({ type: 'feed', text: `🏀 Alley-oop! ${boosted} teammate${boosted > 1 ? 's' : ''} tethered`, color: '#38bdf8' });
  }

  private updateHoop(dt: number) {
    const hp = this.hoop;
    if (!hp) return;
    hp.t += dt;
    const p = this.player;
    hp.mesh.rotation.y = Math.atan2(p.pos.x - hp.x, p.pos.z - hp.z);
    hp.mesh.scale.setScalar(Math.min(1, hp.t * 6));
    const rim = hp.mesh.children[3], net = hp.mesh.children[4];
    if (hp.dunk) {
      const k = hp.t - hp.dunkT, damp = Math.exp(-k * 5);
      net.scale.set(1 + Math.sin(k * 32) * 0.14 * damp, 1 + 0.45 * Math.exp(-k * 6), 1 + Math.sin(k * 32) * 0.14 * damp);
      rim.rotation.x = Math.PI / 2 + Math.sin(k * 36) * 0.14 * damp;
    } else if (Math.hypot(p.pos.x - hp.x, p.pos.z - hp.z) < 1.6 && Math.abs(p.pos.y - hp.y) < 2.2) {
      hp.dunk = true;
      hp.dunkT = hp.t;
      this.dunkAnim = 0.55;
      this.hitStopT = 0.06;
      const f = this.aimDir();
      // after the dunk: free fall, no glide or boost
      p.vel.set(f.x * 13, -2, f.z * 13);
      p.oopT = 0; p.boostT = 0; p.glideT = 0; p.run = 1; p.onGround = false;
      this.dashFx = 1.5; this.shake = 0.35;
      // rim position in the world, then the ball drops through the net
      const ry = hp.mesh.rotation.y;
      const rx = hp.x + Math.sin(ry) * 0.55, rz = hp.z + Math.cos(ry) * 0.55, rY = hp.y - 0.05;
      const ball = new THREE.Mesh(this.ballGeo, this.ballMat);
      ball.position.set(rx, rY + 0.2, rz);
      ball.castShadow = true;
      this.world.add(ball);
      this.dunkBalls.push({ mesh: ball, vel: new THREE.Vector3(f.x * 1.2, -7, f.z * 1.2), t: 0 });
      this.spawnRing(rx, rY, rz, '#fb923c', 3.2, 0.45);
      this.spawnBurst(rx, rY, rz, '#f97316', 18, 6, 2, 0.5, 9);
      this.spawnBurst(rx, rY, rz, '#fde68a', 10, 4, 1, 0.45, 6);
      sfx.dunk();
      this.cb.onEvent({ type: 'abilityFx', color: 'rgba(249,115,22,0.4)' });
      this.cb.onEvent({ type: 'feed', text: '🏀 DUNK! Free fall!', color: '#fb923c' });
      if (this.boss && !this.bossDefeated && !this.bossDead && Math.hypot(this.boss.pos.x - hp.x, this.boss.pos.z - hp.z) < 8) this.damageBoss(5, hp.x, hp.z);
    }
    if ((hp.dunk && hp.t - hp.dunkT > 1.2) || hp.t > 1.7 || (hp.t > 0.9 && p.onGround)) {
      this.world.remove(hp.mesh);
      this.hoop = null;
    }
  }

  // ================= HAZARDS / BOSS / POWER-UPS =================
  private inReverse(e: Ent) {
    for (const h of this.hazards) if (h.kind === 'reverse' && Math.hypot(e.pos.x - h.x, e.pos.z - h.z) < h.r) return true;
    return false;
  }

  private knock(e: Ent, dx: number, dz: number, speed: number, up: number, stun: number) {
    const l = Math.hypot(dx, dz) || 1;
    const wasStunned = e.stunT > 0;
    e.vel.x = (dx / l) * speed; e.vel.z = (dz / l) * speed;
    if (up > 0) { e.vel.y = Math.max(e.vel.y, up); e.onGround = false; }
    e.stunT = Math.max(e.stunT, stun); e.dashT = 0; e.gimmickCd = 0.5;
    if (e.isPlayer) {
      this.shake = Math.max(this.shake, 0.3);
      if (!wasStunned) this.cb.onEvent({ type: 'feed', text: '💢 Knocked off balance!', color: '#fca5a5' });
    }
  }

  private teleport(e: Ent, x: number, z: number) {
    this.spawnBurst(e.pos.x, e.pos.y + 0.9, e.pos.z, '#e879f9', 12, 5, 3, 0.45, 4);
    e.pos.x = x; e.pos.z = z;
    e.gimmickCd = 1;
    this.spawnBurst(x, e.pos.y + 0.9, z, '#e879f9', 12, 5, 3, 0.45, 4);
  }

  private buildGimmicks() {
    const { L, W } = this;
    const gs = this.theme.gimmicks;
    const add = (kind: Hazard['kind'], x: number, z: number, r: number, mesh: THREE.Object3D, extra: Partial<Hazard> = {}) => {
      this.world.add(mesh);
      this.hazards.push({ kind, x, z, x2: x, z2: z, r, ph: Math.random() * 6, mesh, cdT: rand(1, 2.5), ...extra });
    };
    const std = (c: string, e = 0.35) => new THREE.MeshStandardMaterial({ color: c, emissive: c, emissiveIntensity: e, roughness: 0.5, metalness: 0.15 });
    const add2 = (c: string, o = 0.7) => new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: o, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending });

    if (gs.includes('pendulum')) for (const z of [L * 0.3, L * 0.7]) {
      const px = rand(-W * 0.2, W * 0.2);
      const g = new THREE.Group();
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.15, 7.2, 8), std('#64748b', 0.05));
      post.position.y = 3.6;
      const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 5, 6), std('#e2e8f0', 0.2));
      const ball = new THREE.Mesh(new THREE.SphereGeometry(0.9, 16, 12), std('#ef4444', 0.5));
      g.add(post, rod, ball);
      g.position.set(px, 0, z);
      add('pendulum', px, z, 1.3, g);
    }
    if (gs.includes('sweeper')) [L * 0.25, L * 0.5, L * 0.75].forEach((z, idx) => {
      const g = new THREE.Group();
      g.position.set(0, 1.1, z);
      const arms = idx === 1 ? 2 : 1;
      for (let k = 0; k < arms; k++) {
        const bar = new THREE.Mesh(new THREE.BoxGeometry(15, 0.45, 0.45), std(k ? '#f472b6' : '#fde047', 0.4));
        bar.rotation.y = (k * Math.PI) / 2;
        g.add(bar);
      }
      const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.6, 0.6, 1.1, 12), std('#f43f5e', 0.5));
      hub.position.y = -0.4;
      g.add(hub);
      add('sweeper', 0, z, 0.6, g, { sp: (idx % 2 ? -1 : 1) * (0.8 + idx * 0.2), n: arms });
    });
    if (gs.includes('crusher')) for (let i = 0; i < 4; i++) {
      const z = 12 + (i * (L - 24)) / 3;
      const base = rand(-W * 0.2, W * 0.2);
      const o = this.box(base, z, 3.2, 1.6, 1.3);
      const m = this.addObs(o, '#7c2d12', false, true);
      this.hazards.push({ kind: 'crusher', x: base, z, x2: base, z2: z, r: 1.6, ph: Math.random() * 6, mesh: m, cdT: 0, obs: o, base });
    }
    if (gs.includes('vortex')) {
      const x = rand(-W * 0.2, W * 0.2), z = L * rand(0.35, 0.65);
      const g = new THREE.Group();
      const disc = new THREE.Mesh(new THREE.CircleGeometry(9, 40), add2('#a855f7', 0.16));
      disc.rotation.x = -Math.PI / 2; disc.position.y = 0.05;
      const ring = new THREE.Mesh(new THREE.TorusGeometry(4.5, 0.12, 8, 40), add2('#e879f9', 0.7));
      ring.position.y = 1.2;
      g.add(disc, ring);
      g.position.set(x, 0, z);
      add('vortex', x, z, 9, g);
    }
    if (gs.includes('portal')) {
      const ax = -W * 0.3, az = rand(L * 0.2, L * 0.8);
      const bx = W * 0.3, bz = rand(L * 0.2, L * 0.8);
      const g = new THREE.Group();
      for (const [px, pz, col] of [[ax, az, '#e879f9'], [bx, bz, '#22d3ee']] as [number, number, string][]) {
        const ring = new THREE.Mesh(new THREE.TorusGeometry(1.1, 0.13, 8, 28), add2(col, 0.9));
        ring.position.set(px, 1.4, pz); g.add(ring);
        const pool = new THREE.Mesh(new THREE.CircleGeometry(1.1, 28), add2(col, 0.25));
        pool.rotation.x = -Math.PI / 2; pool.position.set(px, 0.06, pz); g.add(pool);
      }
      add('portal', ax, az, 1.2, g, { x2: bx, z2: bz });
    }
    if (gs.includes('lava')) for (let i = 0; i < 3; i++) {
      const { x, z } = this.freeSpot(5, 5, L * 0.2, L * 0.8, 0.3);
      const disc = new THREE.Mesh(new THREE.CircleGeometry(3.2, 32), add2('#f97316', 0.6));
      disc.rotation.x = -Math.PI / 2; disc.position.y = 0.04;
      const g = new THREE.Group(); g.position.set(x, 0, z); g.add(disc);
      add('lava', x, z, 3.2, g, { cdT: rand(1, 4) });
    }
    if (gs.includes('mine')) for (let i = 0; i < 4; i++) {
      const { x, z } = this.freeSpot(5, 5, L * 0.2, L * 0.8, 0.3);
      const disc = new THREE.Mesh(new THREE.CircleGeometry(1.4, 24), add2('#bae6fd', 0.45));
      disc.rotation.x = -Math.PI / 2; disc.position.y = 0.05;
      const g = new THREE.Group(); g.position.set(x, 0, z); g.add(disc);
      add('mine', x, z, 1.4, g);
    }
    if (gs.includes('geyser')) for (let i = 0; i < 3; i++) {
      const { x, z } = this.freeSpot(5, 5, L * 0.2, L * 0.8, 0.3);
      const g = new THREE.Group(); g.position.set(x, 0, z);
      const vent = new THREE.Mesh(new THREE.CylinderGeometry(0.7, 0.9, 0.4, 12), std('#334155', 0.1)); vent.position.y = 0.2;
      const ring = new THREE.Mesh(new THREE.TorusGeometry(2.2, 0.08, 8, 36), add2('#67e8f9', 0.9));
      ring.rotation.x = Math.PI / 2; ring.position.y = 0.12; ring.visible = false;
      g.add(vent, ring);
      add('geyser', x, z, 2.2, g, { ph: Math.random() * 4.2 });
    }
    if (gs.includes('tornado')) {
      const g = new THREE.Group();
      const layers: [number, number, number, string, number][] = [
        [4.6, 12.5, 6.25, '#94a3b8', 0.24], [3.3, 10.5, 6.0, '#cbd5e1', 0.26], [2.0, 8.5, 5.6, '#e2e8f0', 0.28],
      ];
      for (const [r, h, y, col, op] of layers) {
        const cone = new THREE.Mesh(new THREE.ConeGeometry(r, h, 16, 1, true), add2(col, op));
        cone.position.y = y; cone.rotation.x = Math.PI;
        g.add(cone);
      }
      // ground dust ring + rotating debris blocks
      const dust = new THREE.Mesh(new THREE.TorusGeometry(4.4, 0.35, 8, 40), add2('#d6d3d1', 0.4));
      dust.rotation.x = Math.PI / 2; dust.position.y = 0.25;
      g.add(dust);
      for (let k = 0; k < 7; k++) {
        const a = (k / 7) * Math.PI * 2;
        const debris = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.45, 0.45), std('#78716c', 0.05));
        debris.position.set(Math.cos(a) * 2.4, 0.9 + (k % 3) * 1.6, Math.sin(a) * 2.4);
        g.add(debris);
      }
      add('tornado', 0, L / 2, 4.8, g);
    }
    if (gs.includes('updraft')) for (let i = 0; i < (this.theme.id === 'skyway' ? 5 : 3); i++) {
      const { x, z } = this.freeSpot(5, 5, L * 0.2, L * 0.8, 0.3);
      const g = new THREE.Group(); g.position.set(x, 0, z);
      const col = new THREE.Mesh(new THREE.CylinderGeometry(2.2, 2.2, 14, 20, 1, true), add2('#7dd3fc', 0.18));
      col.position.y = 7; g.add(col);
      for (let k = 0; k < 3; k++) {
        const rg = new THREE.Mesh(new THREE.TorusGeometry(2.1, 0.07, 6, 24), add2('#e0f2fe', 0.8));
        rg.rotation.x = Math.PI / 2; g.add(rg);
      }
      add('updraft', x, z, 2.2, g);
    }
    if (gs.includes('meteor')) {
      add('meteor', 0, 0, 2.6, new THREE.Group(), { cdT: 2 });
      this.spawnMeteor(rand(-W * 0.25, W * 0.25), rand(L * 0.3, L * 0.7));
      this.spawnMeteor(rand(-W * 0.25, W * 0.25), rand(L * 0.3, L * 0.7));
    }
    if (gs.includes('lightning')) add('lightning', 0, 0, 1.8, new THREE.Group(), { cdT: 1.5 });
    if (gs.includes('searchlight')) for (const x of [-W * 0.3, W * 0.3]) {
      const z = L * rand(0.35, 0.65);
      const pole = new THREE.Group(); pole.position.set(x, 0, z);
      const pl = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.25, 7, 8), std('#334155', 0.05)); pl.position.y = 3.5;
      const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.6, 12, 10), std('#fef08a', 1.2)); lamp.position.y = 7.2;
      pole.add(pl, lamp);
      const disc = new THREE.Mesh(new THREE.CircleGeometry(3.4, 36), add2('#fde68a', 0.3));
      disc.rotation.x = -Math.PI / 2; disc.position.y = 0.07;
      this.world.add(disc);
      add('searchlight', x, z, 3.4, pole, { aux: disc });
    }
    if (gs.includes('reverse')) for (let i = 0; i < 2; i++) {
      const x = rand(-W * 0.25, W * 0.25), z = rand(L * 0.2, L * 0.8);
      const g = new THREE.Group(); g.position.set(x, 0, z);
      const disc = new THREE.Mesh(new THREE.CircleGeometry(4.5, 36), add2('#d946ef', 0.22));
      disc.rotation.x = -Math.PI / 2; disc.position.y = 0.05;
      const ring = new THREE.Mesh(new THREE.TorusGeometry(4.3, 0.1, 8, 40), add2('#f0abfc', 0.7));
      ring.rotation.x = Math.PI / 2; ring.position.y = 0.2;
      g.add(disc, ring);
      add('reverse', x, z, 4.5, g);
    }
    const mkBelt = (kind: Hazard['kind'], x: number, z: number, hw: number, hd: number, dx: number, dz: number, sp: number, color: string, opacity: number) => {
      const alongX = Math.abs(dx) > 0.5;
      const len = (alongX ? hw : hd) * 2, wid = (alongX ? hd : hw) * 2;
      const tex = chevronTexture(color, 'rgba(8,8,28,0.6)');
      tex.repeat.set(Math.max(1, len / 2.4), Math.max(1, Math.round(wid / 2.4)));
      const plane = new THREE.Mesh(new THREE.PlaneGeometry(len, wid), new THREE.MeshBasicMaterial({ map: tex, transparent: true, opacity, depthWrite: false }));
      plane.rotation.x = -Math.PI / 2;
      const g = new THREE.Group();
      g.add(plane);
      g.position.set(x, 0.035, z);
      g.rotation.y = Math.atan2(-dz, dx);
      add(kind, x, z, Math.max(hw, hd), g, { hw, hd, dx, dz, sp, tex });
    };
    if (gs.includes('conveyor')) {
      if (this.theme.id === 'arcade') {
        [-0.3, -0.1, 0.1, 0.3].forEach((fx, i) => mkBelt('conveyor', W * fx, L / 2, 2.2, L * 0.4, 0, i % 2 ? 1 : -1, 5.5, i % 2 ? '#22d3ee' : '#f472b6', 0.9));
      } else {
        [0.3, 0.5, 0.7].forEach((fz, i) => mkBelt('conveyor', 0, L * fz, W * 0.4, 1.7, i % 2 ? -1 : 1, 0, 5, '#fb923c', 0.9));
        // each belt feeds straight into an erupting lava pool
        this.hazards.filter((hz) => hz.kind === 'lava').forEach((lv, i) => {
          lv.x = (i % 2 ? -1 : 1) * W * 0.34; lv.z = L * [0.3, 0.5, 0.7][i % 3];
          lv.mesh.position.set(lv.x, 0, lv.z);
        });
      }
    }
    if (gs.includes('current')) [0.22, 0.5, 0.78].forEach((fz, i) => mkBelt('current', 0, L * fz, W * 0.5, L * 0.09, i % 2 ? -1 : 1, 0, 6, '#67e8f9', 0.6));
    if (gs.includes('bumper')) for (let i = 0; i < (this.theme.id === 'carnival' ? 6 : 7); i++) {
      const { x, z } = this.freeSpot(3, 3, L * 0.14, L * 0.86, 0.4);
      const g = new THREE.Group(); g.position.set(x, 0, z);
      const col = ['#f472b6', '#22d3ee', '#facc15'][i % 3];
      const base = new THREE.Mesh(new THREE.CylinderGeometry(0.8, 0.95, 0.8, 16), std(col, 0.6)); base.position.y = 0.4;
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.62, 0.09, 8, 24), add2('#ffffff', 0.9)); ring.rotation.x = Math.PI / 2; ring.position.y = 0.85;
      const cap = new THREE.Mesh(new THREE.SphereGeometry(0.42, 12, 8), std('#ffffff', 0.8)); cap.position.y = 1.0;
      g.add(base, ring, cap);
      add('bumper', x, z, 1.15, g, { cdT: 0 });
    }
    if (gs.includes('rod')) for (let i = 0; i < 4; i++) {
      const { x, z } = this.freeSpot(3, 3, L * 0.15, L * 0.85, 0.38);
      const g = new THREE.Group(); g.position.set(x, 0, z);
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.18, 7, 8), std('#94a3b8', 0.1)); pole.position.y = 3.5;
      const tip = new THREE.Mesh(new THREE.SphereGeometry(0.35, 12, 10), std('#e2e8f0', 0.3)); tip.position.y = 7.2;
      const warn = new THREE.Mesh(new THREE.CircleGeometry(6.5, 40), add2('#fde047', 0.15)); warn.rotation.x = -Math.PI / 2; warn.position.y = 0.08; warn.visible = false;
      g.add(pole, tip, warn);
      add('rod', x, z, 6.5, g, { cdT: rand(2, 6), base: 0 });
    }
    if (gs.includes('boss')) { this.spawnCrowns(); this.buildGate(); }
  }


  private buildGate() {
    const barMat = new THREE.MeshStandardMaterial({ color: '#1f2937', metalness: 0.7, roughness: 0.35 });
    const goldMat = new THREE.MeshStandardMaterial({ color: '#facc15', emissive: '#b45309', emissiveIntensity: 0.6, metalness: 0.8, roughness: 0.3 });
    const g = new THREE.Group();
    const n = Math.max(5, Math.floor(this.W / 3));
    for (let i = 0; i <= n; i++) {
      const x = -this.W / 2 + (i / n) * this.W;
      const bar = new THREE.Mesh(new THREE.BoxGeometry(0.22, 4.6, 0.22), barMat);
      bar.position.set(x, 2.3, 0);
      bar.castShadow = true;
      g.add(bar);
    }
    for (const y of [1.1, 2.6, 4.1]) {
      const hb = new THREE.Mesh(new THREE.BoxGeometry(this.W + 0.4, 0.28, 0.28), barMat);
      hb.position.set(0, y, 0);
      g.add(hb);
    }
    const lock = new THREE.Mesh(new THREE.BoxGeometry(1.1, 1.1, 0.5), goldMat);
    lock.position.set(0, 2.2, 0.3);
    const shackle = new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.1, 8, 20, Math.PI), goldMat);
    shackle.position.set(0, 2.75, 0.3);
    g.add(lock, shackle);
    const barrier = new THREE.Mesh(new THREE.PlaneGeometry(this.W, 4.6), new THREE.MeshBasicMaterial({ color: '#ef4444', transparent: true, opacity: 0.22, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending }));
    barrier.position.set(0, 2.3, 0);
    g.add(barrier);
    this.world.add(g);
    this.gates.push({ group: g, barrier });
    this.positionGate();
  }

  private positionGate() {
    if (!this.gates.length) return;
    const z = this.dir > 0 ? this.L : 0;
    for (const gt of this.gates) { gt.group.position.set(0, this.gateY, z); }
  }

  private openGate() {
    this.gateOpen = true;
    for (const gt of this.gates) gt.barrier.visible = false;
    this.cb.onEvent({ type: 'banner', text: '🔓 GATE OPEN!', sub: 'Run for the safe zone!', color: '#4ade80' });
    sfx.safe();
  }

  private damageBoss(n: number, x: number, z: number) {
    if (this.darkMode) { if (this.darkPhase === 2) this.dkDamage(4); return; }
    const b = this.boss;
    if (!b || this.bossDefeated || this.bossDead) return;
    b.hp = Math.max(0, b.hp - n);
    this.bossHurtT = 0.5;
    this.hitStopT = Math.max(this.hitStopT, 0.06);
    this.shake = Math.max(this.shake, 0.3);
    sfx.slam();
    this.spawnRing(b.pos.x, b.pos.y, b.pos.z, '#ef4444', 6, 0.4, 0, 0.35);
    this.spawnBurst(b.pos.x, b.pos.y + 2.4, b.pos.z, '#fde047', 14, 7, 5, 0.5, 8);
    this.spawnBurst(b.pos.x, b.pos.y + 2.4, b.pos.z, '#ef4444', 8, 5, 4, 0.4, 8);
    this.spawnBeam(new THREE.Vector3(x, 1.2, z), new THREE.Vector3(b.pos.x, b.pos.y + 2.2, b.pos.z), '#fde047', 0.35, 0.08);
    this.spawnBadge(b.pos.x, b.pos.y + 1.5, b.pos.z, `👑 ${Math.ceil(b.hp)}%`, '#fde047', '#f59e0b', 1.0);
    if (b.hp > 0) return;
    if (this.round >= BOSS_WAVES) {
      // FINAL BLOW: the King dies for good — start the defeat cutscene
      this.bossDead = true;
      this.bossDeathT = 2.0;
      this.timeScale = 0.4;
      this.hitStopT = 0.12;
      this.cut = { stage: 0, t: 0 };
      b.stunT = 0; b.bossAtk = 0; b.vel.set(0, 0, 0);
      this.spawnRing(b.pos.x, 0.3, b.pos.z, '#facc15', 16, 0.9, 0, 0.5);
      this.spawnBurst(b.pos.x, 1.5, b.pos.z, '#fde047', 40, 11, 8, 0.8, 9);
      this.spawnBadge(b.pos.x, b.pos.y + 1.5, b.pos.z, '💀 FINAL BLOW', '#fde047', '#f59e0b', 1.8);
      this.cb.onEvent({ type: 'banner', text: '👑 THE HUSS KING IS FALLING!', color: '#fde047' });
      this.cb.onEvent({ type: 'feed', text: '👑 FINAL BLOW!', color: '#fde047' });
      sfx.champion();
    } else {
      // down for this wave: he slumps, smoulders, and regenerates next wave
      this.bossDefeated = true;
      this.bossDownT = 0;
      b.stunT = 0;
      b.bossAtk = 0;
      this.timeScale = 0.4;
      this.hitStopT = 0.1;
      this.spawnRing(b.pos.x, 0.3, b.pos.z, '#facc15', 12, 0.7, 0, 0.4);
      this.spawnRing(b.pos.x, 0.3, b.pos.z, '#ef4444', 8, 0.5, 0.12, 0.3);
      this.spawnBurst(b.pos.x, 1.5, b.pos.z, '#fde047', 34, 9, 7, 0.8, 9);
      this.spawnBadge(b.pos.x, b.pos.y + 1.5, b.pos.z, '👑 DOWN!', '#fde047', '#f59e0b', 1.4);
      this.cb.onEvent({ type: 'banner', text: '👑 KING DOWN!', sub: `Wave ${this.round}/${BOSS_WAVES}: he will regenerate...`, color: '#fde047' });
      this.cb.onEvent({ type: 'feed', text: '👑 The King falls... for now.', color: '#fde047' });
      sfx.levelUp();
      this.openGate();
    }
  }

  private freeSpot(w: number, d: number, zLo: number, zHi: number, xFrac = 0.35) {
    let x = 0, z = 0;
    for (let i = 0; i < 40; i++) {
      x = rand(-this.W * xFrac, this.W * xFrac); z = rand(zLo, zHi);
      if (!this.overlaps(this.box(x, z, w, d, 1), 0.5)) break;
    }
    return { x, z };
  }

  private spawnCrowns() {
    for (let i = 0; i < CROWNS_NEED; i++) {
      let x = 0, z = 0, tries = 0;
      do { x = rand(-this.W / 2 + 3, this.W / 2 - 3); z = rand(10, this.L - 10); tries++; } while (this.overlaps(this.box(x, z, 2.8, 2.8, 1), 0.3) && tries < 90);
      const g = new THREE.Group();
      const mat = new THREE.MeshStandardMaterial({ color: '#fde047', emissive: '#f59e0b', emissiveIntensity: 0.9, metalness: 0.7, roughness: 0.25 });
      g.add(new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.36, 0.16, 12, 1, true), mat));
      for (let k = 0; k < 5; k++) {
        const a = (k / 5) * Math.PI * 2;
        const sp = new THREE.Mesh(new THREE.ConeGeometry(0.1, 0.32, 5), mat);
        sp.position.set(Math.cos(a) * 0.32, 0.2, Math.sin(a) * 0.32);
        g.add(sp);
      }
      g.position.set(x, 1.1, z);
      this.world.add(g);
      this.crownList.push({ mesh: g, x, z, got: false });
    }
  }

  private addTele(x: number, z: number, r: number, dur: number, kind: Tele['kind'], color: string) {
    const mesh = new THREE.Mesh(new THREE.CircleGeometry(r, 40), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.25, depthWrite: false, side: THREE.DoubleSide }));
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.set(x, 0.06, z);
    this.world.add(mesh);
    this.teles.push({ x, z, r, t: 0, dur, kind, mesh });
  }

  private applyTele(tl: Tele) {
    const near = (r: number) => this.ents.filter((e) => !e.out && !e.isBoss && (e.chaser || !e.safe) && Math.hypot(e.pos.x - tl.x, e.pos.z - tl.z) < r);
    switch (tl.kind) {
      case 'meteor': {
        sfx.slam();
        this.spawnRing(tl.x, 0.1, tl.z, '#fbbf24', 5, 0.5, 0, 0.4);
        this.spawnBurst(tl.x, 0.3, tl.z, '#fb923c', 24, 9, 6, 0.6, 14);
        for (const e of near(tl.r)) this.knock(e, e.pos.x - tl.x, e.pos.z - tl.z, 13, 9, 0.45);
        break;
      }
      case 'lightning': {
        sfx.shock();
        this.spawnBeam(new THREE.Vector3(tl.x, 22, tl.z), new THREE.Vector3(tl.x, 0.2, tl.z), '#fef9c3', 0.35, 0.22);
        this.spawnRing(tl.x, 0.1, tl.z, '#fef08a', 3, 0.35, 0, 0.3);
        this.spawnBurst(tl.x, 0.5, tl.z, '#fde047', 14, 6, 4, 0.45, 8);
        for (const e of near(tl.r)) { e.stunT = Math.max(e.stunT, 0.5); e.slowT = Math.max(e.slowT, 0.6); e.gimmickCd = 0.3; }
        break;
      }
      case 'pound': {
        sfx.slam();
        this.shake = Math.max(this.shake, 0.6);
        this.spawnRing(tl.x, 0.1, tl.z, '#ef4444', 7, 0.55, 0, 0.45);
        this.spawnBurst(tl.x, 0.3, tl.z, '#f87171', 26, 10, 7, 0.6, 16);
        for (const e of near(tl.r)) this.knock(e, e.pos.x - tl.x, e.pos.z - tl.z, 11, 8, 0.7);
        break;
      }
      case 'sweep': {
        sfx.shock();
        this.shake = Math.max(this.shake, 0.5);
        this.spawnRing(tl.x, 0.1, tl.z, '#fb923c', 9, 0.5, 0, 0.4);
        this.spawnRing(tl.x, 0.1, tl.z, '#fde047', 6, 0.4, 0.08, 0.3);
        for (const e of near(tl.r)) this.knock(e, e.pos.x - tl.x, e.pos.z - tl.z, 15, 4, 0.5);
        break;
      }
    }
  }

  private updateTeles(dt: number) {
    for (let i = this.teles.length - 1; i >= 0; i--) {
      const tl = this.teles[i];
      tl.t += dt;
      const k = tl.t / tl.dur;
      (tl.mesh.material as THREE.MeshBasicMaterial).opacity = 0.2 + 0.5 * k * k;
      tl.mesh.scale.setScalar(0.9 + 0.1 * Math.sin(this.clock * 12));
      if (tl.t >= tl.dur) {
        this.world.remove(tl.mesh);
        (tl.mesh.material as THREE.Material).dispose();
        this.teles.splice(i, 1);
        this.applyTele(tl);
      }
    }
  }

  private updateHazards(dt: number, running: boolean) {
    const t = this.clock;
    const ents = this.ents.filter((e) => !e.out && !e.isBoss);
    for (const h of this.hazards) {
      switch (h.kind) {
        case 'pendulum': {
          const a = Math.sin(t * 1.2 + h.ph) * 1.1;
          const rod = h.mesh.children[1], ball = h.mesh.children[2];
          rod.position.set(Math.sin(a) * 2.5, 7 - Math.cos(a) * 2.5, 0); rod.rotation.z = -a;
          ball.position.set(Math.sin(a) * 5, 7 - Math.cos(a) * 5, 0);
          if (running) {
            const tx = h.x + Math.sin(a) * 5, ty = 7 - Math.cos(a) * 5;
            for (const e of ents) {
              if (e.gimmickCd <= 0 && Math.hypot(e.pos.x - tx, e.pos.z - h.z) < 1.4 && Math.abs(e.pos.y + 0.9 - ty) < 1.6) {
                this.knock(e, e.pos.x - tx, e.pos.z - h.z, 12, 6, 0.4);
              }
            }
          }
          break;
        }
        case 'sweeper': {
          const a = t * (h.sp ?? 0.9) + h.ph;
          h.mesh.rotation.y = a;
          if (running) {
            for (let k = 0; k < (h.n ?? 1); k++) {
              const ang = a + (k * Math.PI) / 2;
              const dxr = Math.cos(ang), dzr = -Math.sin(ang);
              for (const e of ents) {
                if (e.gimmickCd > 0 || e.pos.y > 1.5) continue;
                const rx = e.pos.x - h.x, rz = e.pos.z - h.z;
                const along = rx * dxr + rz * dzr;
                if (Math.abs(along) > 7.6) continue;
                const px = rx - along * dxr, pz = rz - along * dzr;
                if (Math.hypot(px, pz) < R + 0.42) this.knock(e, px, pz, 11, 3.5, 0.3);
              }
            }
          }
          break;
        }
        case 'crusher': {
          const o = h.obs!;
          const nx = clamp((h.base ?? 0) + Math.sin(t * 0.9 + h.ph) * 6, -this.W / 2 + 2.5, this.W / 2 - 2.5);
          const hw = (o.x1 - o.x0) / 2;
          o.x0 = nx - hw; o.x1 = nx + hw; o.cx = nx;
          h.mesh.position.x = nx;
          break;
        }
        case 'vortex': {
          h.mesh.rotation.y = t * 2.2;
          if (running) for (const e of ents) {
            const dx = h.x - e.pos.x, dz = h.z - e.pos.z, d = Math.hypot(dx, dz);
            if (d > h.r || d < 0.2 || e.pos.y > 2.5) continue;
            const f = 1 - d / h.r;
            e.vel.x += ((dx / d) * 15 * f - (dz / d) * 6 * f) * dt;
            e.vel.z += ((dz / d) * 15 * f + (dx / d) * 6 * f) * dt;
          }
          break;
        }
        case 'portal': {
          h.mesh.children.forEach((c) => { c.rotation.y = t * 1.4; });
          if (running) for (const e of ents) {
            if (e.gimmickCd > 0) continue;
            if (Math.hypot(e.pos.x - h.x, e.pos.z - h.z) < 1.3) this.teleport(e, h.x2, h.z2);
            else if (Math.hypot(e.pos.x - h.x2, e.pos.z - h.z2) < 1.3) this.teleport(e, h.x, h.z);
          }
          break;
        }
        case 'lava': {
          if (running) {
            for (const e of ents) if (Math.hypot(e.pos.x - h.x, e.pos.z - h.z) < h.r && e.pos.y < 0.5) e.slowT = Math.max(e.slowT, 0.25);
            h.cdT -= dt;
            const disc = h.mesh.children[0] as THREE.Mesh;
            if (disc) (disc.material as THREE.MeshBasicMaterial).opacity = h.cdT < 0.8 ? 0.95 : 0.55;
            if (h.cdT <= 0) {
              h.cdT = 4;
              this.spawnBurst(h.x, 0.3, h.z, '#fb923c', 22, 5, 12, 0.7, 8);
              this.spawnRing(h.x, 0.1, h.z, '#f97316', 3.4, 0.4);
              for (const e of ents) if (Math.hypot(e.pos.x - h.x, e.pos.z - h.z) < h.r) { e.vel.y = 15; e.onGround = false; e.gimmickCd = 0.4; }
              if (Math.hypot(this.player.pos.x - h.x, this.player.pos.z - h.z) < h.r * 1.5) sfx.launch();
            }
          }
          if (Math.random() < dt * 2.5) this.spawnBurst(h.x + rand(-1.6, 1.6), 0.2, h.z + rand(-1.6, 1.6), '#fb923c', 3, 2.5, 3.5, 0.6, 9);
          break;
        }
        case 'mine': {
          const disc = h.mesh.children[0] as THREE.Mesh;
          if (h.base !== undefined && h.base > 0) {
            h.base -= dt;
            if (disc) (disc.material as THREE.MeshBasicMaterial).opacity = 0.12;
          } else {
            if (disc) (disc.material as THREE.MeshBasicMaterial).opacity = 0.45 + Math.sin(t * 4 + h.ph) * 0.1;
            if (running) for (const e of ents) {
              if (Math.hypot(e.pos.x - h.x, e.pos.z - h.z) < 1.3 && e.pos.y < 0.6) {
                e.stunT = Math.max(e.stunT, 0.8); e.slowT = Math.max(e.slowT, 0.8); e.gimmickCd = 0.5;
                h.base = 3;
                this.spawnBurst(h.x, 0.3, h.z, '#bae6fd', 14, 5, 4, 0.5, 6);
                if (e.isPlayer) this.cb.onEvent({ type: 'feed', text: '❄️ Frost mine froze you!', color: '#bae6fd' });
                break;
              }
            }
          }
          break;
        }
        case 'geyser': {
          const cyc = (t + h.ph) % 4.2;
          const ring = h.mesh.children[1];
          ring.visible = cyc > 2.9;
          if (ring.visible) ring.scale.setScalar(1 + (cyc - 2.9) * 0.6);
          if (h.base !== undefined && cyc < h.base) {
            this.spawnBurst(h.x, 0.3, h.z, '#7dd3fc', 18, 3, 13, 0.7, 6);
            this.spawnRing(h.x, 0.1, h.z, '#bae6fd', 2.5, 0.4);
            if (running) {
              for (const e of ents) if (Math.hypot(e.pos.x - h.x, e.pos.z - h.z) < h.r) { e.vel.y = 19; e.onGround = false; e.gimmickCd = 0.4; }
              if (Math.hypot(this.player.pos.x - h.x, this.player.pos.z - h.z) < h.r * 1.4) sfx.launch();
            }
          }
          h.base = cyc;
          break;
        }
        case 'tornado': {
          // faster, wider path
          h.x = Math.sin(t * 0.42 + h.ph) * this.W * 0.34;
          h.z = this.L * 0.5 + Math.cos(t * 0.31 + h.ph) * this.L * 0.3;
          h.mesh.position.set(h.x, 0, h.z);
          h.mesh.rotation.y = t * 9;
          h.mesh.children.forEach((c, ci) => {
            if (ci >= 4 && ci < 11) c.position.y = 0.9 + ((t * 2.4 + ci) % 4.8) * 1.6;
          });
          if (Math.random() < dt * 26) this.spawnBurst(h.x + rand(-4, 4), rand(0.2, 7), h.z + rand(-4, 4), '#a8a29e', 2, 1.5, 2, 0.5, 2);
          if (running) for (const e of ents) {
            const dx = e.pos.x - h.x, dz = e.pos.z - h.z, d = Math.hypot(dx, dz);
            if (d > h.r + 2.6 || d < 0.1) continue;
            const pull = 9, spin = 17;
            e.vel.x += (-dz / d) * spin * dt - (dx / d) * pull * dt;
            e.vel.z += (dx / d) * spin * dt - (dz / d) * pull * dt;
            if (d < h.r && Math.random() < dt * 6) this.spawnBurst(e.pos.x, e.pos.y + 0.4, e.pos.z, '#cbd5e1', 3, 3, 3, 0.4, 4);
          }
          break;
        }
        case 'updraft': {
          h.mesh.children.slice(1).forEach((c, i2) => { c.position.y = ((t * 2.2 + i2 * 0.33) % 1) * 13 + 0.5; });
          break;
        }
        case 'meteor': {
          break; // bouncing meteors handled by updateMeteors
        }
        case 'lightning': {
          if (running) {
            h.cdT -= dt;
            if (h.cdT <= 0) {
              h.cdT = 2.8;
              const pool = ents.filter((e) => !e.isBoss);
              if (pool.length) {
                const victim = pool[Math.floor(Math.random() * pool.length)];
                sfx.shock();
                this.spawnBeam(new THREE.Vector3(victim.pos.x, 22, victim.pos.z), victim.pos.clone().add(new THREE.Vector3(0, 1, 0)), '#fef9c3', 0.4, 0.2);
                this.spawnRing(victim.pos.x, 0.1, victim.pos.z, '#fef08a', 2.6, 0.35);
                victim.stunT = Math.max(victim.stunT, 0.45); victim.gimmickCd = 0.3;
                for (const e of pool) {
                  if (e === victim || Math.hypot(e.pos.x - victim.pos.x, e.pos.z - victim.pos.z) > 5) continue;
                  this.spawnBeam(victim.pos.clone().add(new THREE.Vector3(0, 1, 0)), e.pos.clone().add(new THREE.Vector3(0, 1, 0)), '#fde047', 0.3, 0.12);
                  e.stunT = Math.max(e.stunT, 0.3); e.gimmickCd = 0.3;
                }
                if (victim.isPlayer) this.cb.onEvent({ type: 'feed', text: '⚡ Chain lightning struck you!', color: '#fde047' });
              }
            }
          }
          break;
        }
        case 'conveyor': {
          if (h.tex) h.tex.offset.x -= ((h.sp ?? 5) * dt) / 2.4;
          if (running) for (const e of ents) {
            if (!e.onGround || e.pos.y > 0.6) continue;
            if (Math.abs(e.pos.x - h.x) < (h.hw ?? 1) && Math.abs(e.pos.z - h.z) < (h.hd ?? 1)) {
              e.pos.x += (h.dx ?? 0) * (h.sp ?? 5) * dt;
              e.pos.z += (h.dz ?? 0) * (h.sp ?? 5) * dt;
            }
          }
          break;
        }
        case 'current': {
          h.cdT -= dt;
          if (h.cdT <= 0) {
            h.cdT = 5.5;
            h.dx = -(h.dx ?? 1);
            h.mesh.rotation.y = (h.dx ?? 1) > 0 ? 0 : Math.PI;
          }
          const warn = h.cdT < 0.9;
          const pm = (h.mesh.children[0] as THREE.Mesh).material as THREE.MeshBasicMaterial;
          pm.opacity = warn ? 0.25 + Math.abs(Math.sin(t * 16)) * 0.4 : 0.6;
          if (h.tex) h.tex.offset.x -= ((h.sp ?? 6) * dt) / 2.4;
          if (running) for (const e of ents) {
            if (Math.abs(e.pos.x - h.x) < (h.hw ?? 1) && Math.abs(e.pos.z - h.z) < (h.hd ?? 1)) {
              e.pos.x += (h.dx ?? 1) * (h.sp ?? 6) * dt * (e.onGround ? 1 : 0.8);
            }
          }
          break;
        }
        case 'bumper': {
          h.cdT = Math.max(0, h.cdT - dt);
          h.mesh.scale.setScalar(1 + h.cdT * 1.4);
          if (running) for (const e of ents) {
            if (e.gimmickCd > 0 || e.pos.y > 1.4) continue;
            const dx = e.pos.x - h.x, dz = e.pos.z - h.z, d = Math.hypot(dx, dz);
            if (d < h.r + R) {
              const l = d || 1;
              e.vel.x = (dx / l) * 15; e.vel.z = (dz / l) * 15; e.vel.y = Math.max(e.vel.y, 4.5);
              e.onGround = false; e.dashT = 0; e.gimmickCd = 0.3; h.cdT = 0.25;
              this.spawnBurst(h.x, 0.9, h.z, '#ffffff', 8, 5, 3, 0.35, 8);
              if (e.isPlayer) { sfx.jump(); this.shake = Math.max(this.shake, 0.15); }
            }
          }
          break;
        }
        case 'rod': {
          const tip = h.mesh.children[1] as THREE.Mesh;
          const warn = h.mesh.children[2] as THREE.Mesh;
          const tm = tip.material as THREE.MeshStandardMaterial;
          if ((h.base ?? 0) > 0) {
            h.base = (h.base ?? 0) - dt;
            const k = 1 - Math.max(0, h.base) / 1.2;
            tm.emissiveIntensity = 0.3 + k * 3;
            warn.visible = true;
            (warn.material as THREE.MeshBasicMaterial).opacity = 0.1 + k * 0.35 * (0.6 + 0.4 * Math.sin(t * 24));
            if (h.base <= 0) {
              const tipPos = new THREE.Vector3(h.x, 7.2, h.z);
              sfx.shock();
              this.spawnBeam(new THREE.Vector3(h.x, 28, h.z), tipPos, '#fef9c3', 0.4, 0.22);
              this.spawnRing(h.x, 0.1, h.z, '#fef08a', h.r, 0.4, 0, 0.3);
              this.spawnBurst(h.x, 7, h.z, '#fde047', 16, 6, 4, 0.5, 8);
              for (const e of ents) {
                const d = Math.hypot(e.pos.x - h.x, e.pos.z - h.z);
                const air = e.pos.y > 2;
                if (d < h.r || (air && d < h.r + 3.5)) {
                  this.spawnBeam(tipPos, e.pos.clone().add(new THREE.Vector3(0, 1, 0)), '#fde047', 0.3, 0.1);
                  e.stunT = Math.max(e.stunT, 0.5); e.slowT = Math.max(e.slowT, 0.8); e.gimmickCd = 0.4;
                  if (!e.onGround) e.vel.y = Math.min(e.vel.y, -6);
                  if (e.isPlayer) this.cb.onEvent({ type: 'feed', text: '⚡ Lightning rod strike!', color: '#fde047' });
                }
              }
            }
          } else {
            warn.visible = false;
            tm.emissiveIntensity = 0.3;
            if (running) {
              h.cdT -= dt;
              if (h.cdT <= 0) { h.base = 1.2; h.cdT = rand(3.2, 5.5); }
            }
          }
          break;
        }
        case 'searchlight': {
          const ang = Math.sin(t * 0.6 + h.ph) * 1.3;
          const tx = h.x + Math.sin(ang) * 7, tz = h.z + Math.cos(ang) * 7;
          if (h.aux) h.aux.position.set(tx, 0.07, tz);
          if (running && this.player.invisT > 0 && Math.hypot(this.player.pos.x - tx, this.player.pos.z - tz) < 3.4) {
            this.player.invisT = 0;
            this.cb.onEvent({ type: 'feed', text: '💡 Searchlight exposed your cloak!', color: '#fde68a' });
          }
          break;
        }
        case 'reverse': {
          h.mesh.rotation.y = t * 0.8;
          break;
        }
      }
    }
    if ((this.theme.id === 'foundry' || this.theme.id === 'neon') && this.obs.length && Math.random() < dt * 3) {
      const o = this.obs[Math.floor(Math.random() * this.obs.length)];
      this.spawnBurst(o.cx, o.h + 0.1, o.cz, this.theme.id === 'neon' ? '#f0abfc' : '#fb923c', 2, 2.5, 2.5, 0.5, 6);
    }
  }

  private thinkBoss(e: Ent, dt: number) {
    if (e.stunT > 0) { this.setWish(e, 0, 0, 0); return; }
    if (this.bossDefeated || this.bossDead) { this.setWish(e, 0, 0, 0); return; }
    const enraged = e.hp < 50;
    e.atkT -= dt * (enraged ? 1.6 : 1);
    e.atk2T -= dt * (enraged ? 1.6 : 1);
    e.roarT -= dt;
    if (enraged && Math.random() < dt * 6) this.spawnBurst(e.pos.x, e.pos.y + 1.5, e.pos.z, '#ef4444', 2, 2, 2, 0.4, 2);
    let best: Ent | null = null;
    let bd = Infinity;
    for (const r of this.ents) {
      if (!this.activeRunner(r)) continue;
      const d = Math.hypot(r.pos.x - e.pos.x, r.pos.z - e.pos.z);
      if (d < bd) { bd = d; best = r; }
    }
    const target: Ent = best ?? this.player;

    // ongoing actions
    if (e.bossAtk === 1) { // leap slam: fly to the telegraphed point, then pound
      e.bossAtkT -= dt;
      const dx = e.bossTX - e.pos.x, dz = e.bossTZ - e.pos.z;
      const d = Math.hypot(dx, dz);
      if (d < 1.4 || e.bossAtkT <= 0) {
        e.bossAtk = 0;
        this.applyTele({ x: e.bossTX, z: e.bossTZ, r: 4.8, t: 0, dur: 0, kind: 'pound', mesh: null as unknown as THREE.Mesh });
      } else this.setWish(e, dx, dz, 1.35);
      return;
    }
    if (e.bossAtk === 2) { // tail spin
      e.bossAtkT -= dt;
      e.yaw += dt * 11;
      this.setWish(e, 0, 0, 0);
      for (const r of this.ents) {
        if (r === e || r.out || r.isBoss) continue;
        if (Math.hypot(r.pos.x - e.pos.x, r.pos.z - e.pos.z) < 5.2 && r.gimmickCd <= 0) {
          this.knock(r, r.pos.x - e.pos.x, r.pos.z - e.pos.z, 12, 4, 0.35);
        }
      }
      if (e.bossAtkT <= 0) e.bossAtk = 0;
      return;
    }
    if (e.bossAtk === 3) { // bull charge
      e.bossAtkT -= dt;
      e.vel.x = e.bossDirX * 19; e.vel.z = e.bossDirZ * 19;
      this.setWish(e, 0, 0, 0);
      for (const r of this.ents) {
        if (r === e || r.out || r.isBoss || r.gimmickCd > 0) continue;
        if (Math.hypot(r.pos.x - e.pos.x, r.pos.z - e.pos.z) < 1.5) this.knock(r, r.pos.x - e.pos.x, r.pos.z - e.pos.z, 14, 6, 0.45);
      }
      if (e.bossAtkT <= 0) e.bossAtk = 0;
      return;
    }

    this.setWish(e, target.pos.x - e.pos.x, target.pos.z - e.pos.z, (bd > 6 ? 0.9 : 0.55) * (enraged ? 1.15 : 1));
    if (e.onGround && this.lowObstacleAhead(e, 0.9)) this.doJump(e);

    // main attack timer: pick from the full arsenal
    if (e.atkT <= 0) {
      e.atkT = enraged ? 3.4 : 5.2;
      const roll = Math.random();
      if (roll < 0.3) {
        // Leap Slam
        const tgt = this.activeRunner(this.player) && Math.random() < 0.55 ? this.player : target;
        e.bossTX = tgt.pos.x; e.bossTZ = tgt.pos.z; e.bossAtk = 1; e.bossAtkT = 1.5;
        e.vel.y = 8; e.onGround = false;
        this.addTele(tgt.pos.x, tgt.pos.z, 4.8, 1.2, 'pound', '#ef4444');
        this.cb.onEvent({ type: 'feed', text: '👑 Leap Slam incoming!', color: '#f87171' });
      } else if (roll < 0.55) {
        // Crown Volley
        this.crownVolley(e, target);
      } else if (roll < 0.75) {
        // Blink Strike
        const tgt = this.activeRunner(this.player) && Math.random() < 0.5 ? this.player : target;
        this.spawnBurst(e.pos.x, e.pos.y + 1.5, e.pos.z, '#e879f9', 14, 5, 4, 0.5, 4);
        const back = Math.atan2(-tgt.vel.x, -tgt.vel.z);
        e.pos.set(tgt.pos.x + Math.sin(back) * 2.2, tgt.pos.y, tgt.pos.z + Math.cos(back) * 2.2);
        e.vel.set(0, 0, 0);
        this.spawnBurst(e.pos.x, e.pos.y + 1.5, e.pos.z, '#e879f9', 14, 5, 4, 0.5, 4);
        this.knock(tgt, tgt.pos.x - e.pos.x, tgt.pos.z - e.pos.z, 13, 5, 0.4);
        sfx.impulse(true);
        this.cb.onEvent({ type: 'feed', text: '👑 Blink Strike!', color: '#e879f9' });
      } else {
        // Meteor Rain
        for (let i = 0; i < 4; i++) {
          const near = this.ents.filter((r) => this.activeRunner(r));
          const t2 = near.length ? near[Math.floor(Math.random() * near.length)] : target;
          this.addTele(t2.pos.x + rand(-3, 3), t2.pos.z + rand(-3, 3), 3, 1.4, 'meteor', '#f97316');
        }
        this.cb.onEvent({ type: 'feed', text: '☄️ Meteor Rain!', color: '#fb923c' });
      }
    }
    // secondary timer: close/far specials
    if (e.atk2T <= 0) {
      e.atk2T = enraged ? 5 : 7.5;
      if (bd < 7) {
        if (Math.random() < 0.5) {
          e.bossAtk = 2; e.bossAtkT = 0.95;
          this.spawnRing(e.pos.x, 0.3, e.pos.z, '#fb923c', 5.5, 0.5);
          this.cb.onEvent({ type: 'feed', text: '👑 Tail Spin!', color: '#fdba74' });
        } else {
          // Shockwave Nova
          this.waves.push({ x: e.pos.x, z: e.pos.z, r: 1, maxR: 13, hit: new Set() });
          this.spawnRing(e.pos.x, 0.3, e.pos.z, '#facc15', 13, 0.6, 0, 0.4);
          sfx.shock();
          this.cb.onEvent({ type: 'feed', text: '👑 Shockwave Nova!', color: '#facc15' });
        }
      } else {
        const l = bd || 1;
        e.bossDirX = (target.pos.x - e.pos.x) / l; e.bossDirZ = (target.pos.z - e.pos.z) / l;
        e.bossAtk = 3; e.bossAtkT = 0.85;
        this.cb.onEvent({ type: 'feed', text: '👑 Bull Charge!', color: '#fdba74' });
      }
    }
    if (e.roarT <= 0) {
      e.roarT = enraged ? 11 : 15;
      const chasers = this.ents.filter((c) => c.chaser && !c.out && !c.isBoss);
      for (const c of chasers) c.boostT = Math.max(c.boostT, 2.5);
      sfx.impulse(true);
      this.spawnRing(e.pos.x, 0.2, e.pos.z, '#facc15', 12, 0.7, 0, 0.4);
      for (const r of this.ents) if (this.activeRunner(r) && r.pos.distanceTo(e.pos) < 9 && !r.onGround) r.vel.y = Math.min(r.vel.y, -8);
      this.cb.onEvent({ type: 'feed', text: '👑 ROAR! Chasers surge, airborne runners slammed!', color: '#facc15' });
      if (chasers.length < 7) {
        for (let i = 0; i < 2; i++) {
          const nb = this.makeEnt(botName(), false, '#facc15');
          nb.pos.set(e.pos.x + rand(-3, 3), 0, e.pos.z + rand(-3, 3));
          this.ents.push(nb);
          this.setChaser(nb, true);
          this.spawnBurst(nb.pos.x, 1, nb.pos.z, '#f87171', 12, 5, 4, 0.5, 8);
        }
        this.cb.onEvent({ type: 'feed', text: '👑 The King summons 2 chasers!', color: '#f87171' });
      }
      for (let i = 0; i < 3; i++) this.spawnMeteor(rand(-this.W / 2 + 3, this.W / 2 - 3), rand(10, this.L - 10));
      this.cb.onEvent({ type: 'feed', text: '☄️ Meteor Call!', color: '#fb923c' });
    }
  }

  private crownVolley(e: Ent, target: Ent) {
    const n = 6;
    const base = Math.atan2(target.pos.x - e.pos.x, target.pos.z - e.pos.z);
    for (let i = 0; i < n; i++) {
      const a = base + (i - (n - 1) / 2) * 0.16 + rand(-0.05, 0.05);
      const mesh = new THREE.Mesh(new THREE.OctahedronGeometry(0.32, 0), new THREE.MeshStandardMaterial({ color: '#fde047', emissive: '#f59e0b', emissiveIntensity: 1.4 }));
      mesh.position.set(e.pos.x, e.pos.y + 2.2, e.pos.z);
      this.world.add(mesh);
      this.projectiles.push({ pos: mesh.position.clone(), vel: new THREE.Vector3(Math.sin(a) * 17, 1.5, Math.cos(a) * 17), mesh, t: 0 });
    }
    sfx.launch();
    this.cb.onEvent({ type: 'feed', text: '👑 Crown Volley!', color: '#fde047' });
  }

  private updateProjectiles(dt: number, running: boolean) {
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const pr = this.projectiles[i];
      pr.t += dt;
      pr.vel.y -= 6 * dt;
      pr.pos.addScaledVector(pr.vel, dt);
      pr.mesh.position.copy(pr.pos);
      pr.mesh.rotation.x += dt * 9; pr.mesh.rotation.y += dt * 7;
      let dead = pr.t > 2.6 || pr.pos.y < 0.1;
      if (running && !dead) for (const e of this.ents) {
        if (e.out || e.isBoss || e.gimmickCd > 0) continue;
        if (Math.hypot(e.pos.x - pr.pos.x, e.pos.z - pr.pos.z) < 1.2 && Math.abs(e.pos.y + 0.9 - pr.pos.y) < 1.8) {
          this.knock(e, e.pos.x - pr.pos.x, e.pos.z - pr.pos.z, 11, 5, 0.35);
          this.spawnBurst(pr.pos.x, pr.pos.y, pr.pos.z, '#fde047', 10, 5, 3, 0.4, 8);
          dead = true;
          break;
        }
      }
      if (dead) { this.world.remove(pr.mesh); this.projectiles.splice(i, 1); }
    }
    // shockwave novas
    for (let i = this.waves.length - 1; i >= 0; i--) {
      const w = this.waves[i];
      w.r += dt * 22;
      if (running) for (const e of this.ents) {
        if (e.out || e.isBoss || w.hit.has(e.id)) continue;
        const d = Math.hypot(e.pos.x - w.x, e.pos.z - w.z);
        if (Math.abs(d - w.r) < 0.9) {
          w.hit.add(e.id);
          this.knock(e, e.pos.x - w.x, e.pos.z - w.z, 13, 3, 0.3);
        }
      }
      if (w.r >= w.maxR) this.waves.splice(i, 1);
    }
  }

  private updateCrowns(dt: number, running: boolean) {
    if (!this.crownList.length) return;
    const p = this.player;
    for (const c of this.crownList) {
      if (c.got) continue;
      c.mesh.rotation.y += dt * 2.2;
      c.mesh.position.y = 1.1 + Math.sin(this.clock * 3 + c.x) * 0.15;
      if (running && !p.out && !p.chaser && Math.hypot(p.pos.x - c.x, p.pos.z - c.z) < 1.3 && p.pos.y < 2.5) {
        c.got = true;
        this.crownsGot++;
        this.world.remove(c.mesh);
        this.spawnBurst(c.x, 1.1, c.z, '#fde047', 14, 6, 4, 0.5, 8);
        sfx.coin();
        this.addScore(150);
        this.damageBoss(20, c.x, c.z);
        if (!this.bossDefeated) this.cb.onEvent({ type: 'feed', text: `👑 Crown ${this.crownsGot}/${CROWNS_NEED} — the King weakens!`, color: '#fde047' });
      }
    }
  }

  private spawnOrb() {
    const x = rand(-this.W / 2 + 3, this.W / 2 - 3), z = rand(8, this.L - 8);
    const g = new THREE.Group();
    const core = new THREE.Mesh(new THREE.IcosahedronGeometry(0.42, 1), new THREE.MeshStandardMaterial({ color: '#f5f3ff', emissive: '#a78bfa', emissiveIntensity: 1.1 }));
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.62, 0.05, 6, 24), new THREE.MeshBasicMaterial({ color: '#c4b5fd' }));
    ring.rotation.x = Math.PI / 2;
    g.add(core, ring);
    g.position.set(x, 1.1, z);
    this.world.add(g);
    this.orbs.push({ mesh: g, x, z, t: 0 });
  }

  private grabOrb(e: Ent, x: number, z: number) {
    let name: string, color: string;
    if (e.chaser) {
      if (Math.random() < 0.5) { e.boostT = 4; name = 'FRENZY'; color = '#f87171'; }
      else { e.magnetT = 3.5; name = 'MAGNET'; color = '#c084fc'; }
    } else if (Math.random() < 0.5) { e.boostT = 3; name = 'SURGE'; color = '#fde047'; }
    else { e.shieldT = 2.5; name = 'SHIELD'; color = '#67e8f9'; }
    this.spawnBurst(x, 1.1, z, color, 16, 6, 4, 0.5, 6);
    if (e.isPlayer) {
      sfx.coin();
      this.powerName = name;
      this.powerT = name === 'SHIELD' ? 2.5 : name === 'MAGNET' ? 3.5 : 3;
      this.cb.onEvent({ type: 'feed', text: `⚡ Power-up: ${name}!`, color });
    }
  }

  private updateOrbs(dt: number, running: boolean) {
    if (running) {
      this.orbT -= dt;
      if (this.orbT <= 0) { this.orbT = rand(6, 9); if (this.orbs.length < 3) this.spawnOrb(); }
      for (const e of this.ents) {
        if (!(e.magnetT > 0 && e.chaser && !e.out && !e.isBoss)) continue;
        for (const r of this.ents) {
          if (!this.activeRunner(r)) continue;
          const dx = e.pos.x - r.pos.x, dz = e.pos.z - r.pos.z, d = Math.hypot(dx, dz);
          if (d < 9 && d > 0.5) { r.vel.x += (dx / d) * 11 * dt; r.vel.z += (dz / d) * 11 * dt; }
        }
      }
    }
    if (this.powerT > 0) this.powerT = Math.max(0, this.powerT - dt);
    for (let i = this.orbs.length - 1; i >= 0; i--) {
      const o = this.orbs[i];
      o.t += dt;
      o.mesh.rotation.y += dt * 2;
      o.mesh.position.y = 1.1 + Math.sin(o.t * 3) * 0.18;
      let taken = false;
      if (running) for (const e of this.ents) {
        if (e.out || e.safe || e.isBoss) continue;
        if (Math.hypot(e.pos.x - o.x, e.pos.z - o.z) < 1.1 && e.pos.y < 2.4) { this.grabOrb(e, o.x, o.z); taken = true; break; }
      }
      if (taken || o.t > 14) { this.world.remove(o.mesh); this.orbs.splice(i, 1); }
    }
  }


  private spawnMeteor(x: number, z: number) {
    if (this.meteors.length >= 5) return;
    const mesh = new THREE.Mesh(this.meteorGeo, new THREE.MeshStandardMaterial({ color: '#fb923c', emissive: '#ea580c', emissiveIntensity: 1.2, roughness: 0.4 }));
    mesh.position.set(x, 1, z);
    this.world.add(mesh);
    const a = Math.random() * Math.PI * 2;
    this.meteors.push({ pos: new THREE.Vector3(x, 1, z), vel: new THREE.Vector3(Math.cos(a) * 11, 0, Math.sin(a) * 11), mesh });
  }

  private updateMeteors(dt: number, running: boolean) {
    for (let i = this.meteors.length - 1; i >= 0; i--) {
      const m = this.meteors[i];
      m.pos.addScaledVector(m.vel, dt);
      const xMax = this.W / 2 - 0.6;
      if (m.pos.x < -xMax || m.pos.x > xMax) { m.vel.x *= -1; m.pos.x = clamp(m.pos.x, -xMax, xMax); }
      if (m.pos.z < 0.6 || m.pos.z > this.L - 0.6) { m.vel.z *= -1; m.pos.z = clamp(m.pos.z, 0.6, this.L - 0.6); }
      m.mesh.position.copy(m.pos);
      m.mesh.rotation.x += dt * 6; m.mesh.rotation.y += dt * 8;
      if (Math.random() < dt * 22) this.spawnBurst(m.pos.x, m.pos.y, m.pos.z, '#fb923c', 1, 1.5, 1, 0.35, 2);
      if (running) for (const e of this.ents) {
        if (e.out || e.isBoss || e.gimmickCd > 0) continue;
        if (Math.hypot(e.pos.x - m.pos.x, e.pos.z - m.pos.z) < 1.15 && Math.abs(e.pos.y + 0.9 - m.pos.y) < 1.6) {
          this.knock(e, e.pos.x - m.pos.x, e.pos.z - m.pos.z, 12, 6, 0.35);
          this.spawnBurst(m.pos.x, m.pos.y, m.pos.z, '#fbbf24', 10, 5, 3, 0.4, 8);
        }
      }
    }
  }

  private updateGimmicks(dt: number, running: boolean) {
    this.updateHazards(dt, running);
    this.updateMeteors(dt, running);
    this.updateProjectiles(dt, running);
    this.updateTeles(dt);
    if (!this.darkMode) this.updateOrbs(dt, running);
    this.updateCrowns(dt, running);
  }



  // ================= DARK KING (secret final boss) =================
  private applyDarkness() {
    const k = this.darkness, hv = this.heaven;
    (this.skyMat.uniforms.top.value as THREE.Color).set(LAVA_TOP).lerp(DK_TOP, k).lerp(HEAVEN_TOP, hv);
    (this.skyMat.uniforms.bottom.value as THREE.Color).set(LAVA_BOT).lerp(DK_BOT, k).lerp(HEAVEN_BOT, hv);
    const fog = this.scene.fog as THREE.Fog;
    fog.color.set(LAVA_FOG).lerp(DK_FOG, k).lerp(HEAVEN_FOG, hv);
    fog.near = lerp(lerp(40, 12, k), 70, hv);
    fog.far = lerp(lerp(170, 58, k), 260, hv);
    this.hemi.intensity = lerp(lerp(1.0, 0.16, k), 1.45, hv);
    this.sun.intensity = lerp(lerp(1.2, 0.1, k), 2.1, hv);
    this.sun.color.set('#fdba74').lerp(new THREE.Color('#fff7e0'), hv);
    if (this.floorMat) {
      this.floorMat.emissive.set(LAVA_FLOOR).lerp(DK_FLOOR, k).lerp(HEAVEN_FLOOR, hv * 0.55);
      this.floorMat.emissiveIntensity = lerp(lerp(0.4, 0.14, k), 0.3, hv);
    }
    if (this.garden > 0) {
      (this.skyMat.uniforms.top.value as THREE.Color).set('#8ec9ff');
      (this.skyMat.uniforms.bottom.value as THREE.Color).set('#ffd6e8');
      fog.color.set('#ffe0ee'); fog.near = 80; fog.far = 300;
      this.hemi.intensity = 1.3; this.sun.intensity = 1.6; this.sun.color.set('#fff1e6');
    }
  }

  private buildThrone() {
    const g = new THREE.Group();
    const stone = new THREE.MeshStandardMaterial({ color: '#1c1017', roughness: 0.8, metalness: 0.2 });
    const edge = new THREE.MeshBasicMaterial({ color: '#f43f5e' });
    const base = new THREE.Mesh(new RoundedBoxGeometry(12, 1.2, 8, 2, 0.25), stone);
    base.position.set(0, 11.9, 0); base.castShadow = true; base.receiveShadow = true;
    g.add(base);
    const seat = new THREE.Mesh(new RoundedBoxGeometry(3.6, 3.2, 2.2, 2, 0.3), stone);
    seat.position.set(0, 13.6, -1.6);
    g.add(seat);
    for (const s of [-1, 1]) {
      const spire = new THREE.Mesh(new THREE.ConeGeometry(0.9, 11, 6), stone);
      spire.position.set(s * 4.8, 17.5, -2.6);
      const tip = new THREE.Mesh(new THREE.OctahedronGeometry(0.5, 0), edge);
      tip.position.set(s * 4.8, 23.4, -2.6);
      g.add(spire, tip);
    }
    const arch = new THREE.Mesh(new THREE.TorusGeometry(4.4, 0.16, 8, 36, Math.PI), edge);
    arch.position.set(0, 13.4, -3.9);
    g.add(arch);
    if (this.qi > 0) {
      const light = new THREE.PointLight('#f43f5e', 60, 30, 1.6);
      light.position.set(0, 15, 3);
      g.add(light);
    }
    g.position.set(0, 0, this.L - 8);
    this.world.add(g);
    this.throneG = g;
  }

  private buildHeart() {
    const g = new THREE.Group();
    const core = new THREE.Group();
    const hm = new THREE.MeshStandardMaterial({ color: '#fb7185', emissive: '#e11d48', emissiveIntensity: 1.6, roughness: 0.3 });
    for (const sx of [-0.38, 0.38]) {
      const lobe = new THREE.Mesh(new THREE.SphereGeometry(0.5, 14, 10), hm);
      lobe.position.set(sx, 0.25, 0);
      core.add(lobe);
    }
    const tip = new THREE.Mesh(new THREE.ConeGeometry(0.62, 1.15, 12), hm);
    tip.rotation.z = Math.PI; tip.position.set(0, -0.32, 0);
    core.add(tip);
    g.add(core);
    const glow = new THREE.Mesh(new THREE.SphereGeometry(1.6, 16, 12), new THREE.MeshBasicMaterial({ color: '#f43f5e', transparent: true, opacity: 0.2, depthWrite: false, blending: THREE.AdditiveBlending }));
    const ring = new THREE.Mesh(new THREE.TorusGeometry(1.5, 0.06, 8, 36), new THREE.MeshBasicMaterial({ color: '#fda4af', transparent: true, opacity: 0.9 }));
    ring.rotation.x = Math.PI / 2;
    g.add(glow, ring);
    g.position.set(0, 13, this.L - 13);
    g.visible = false;
    this.world.add(g);
    this.heartG = g; this.heartCore = core; this.heartGlow = glow; this.heartRing = ring;
  }

  private buildHeavenDecor() {
    const { L, W } = this;
    const g = new THREE.Group();
    const drift: { c: THREE.Group; x: number; ph: number }[] = [];
    for (let i = 0; i < 34; i++) {
      const side = i % 2 ? -1 : 1;
      const x = side * rand(W / 2 + 5, W / 2 + 24);
      const c = this.makeCloud(x, rand(0, 5), rand(-12, L + 12), rand(8, 15), rand(4, 7), 7);
      g.add(c);
      drift.push({ c, x, ph: rand(0, 6) });
    }
    this.animators.push((t) => { for (const d of drift) d.c.position.x = d.x + Math.sin(t * 0.18 + d.ph) * 2.2; });
    const goldMat = new THREE.MeshStandardMaterial({ color: '#facc15', emissive: '#b45309', emissiveIntensity: 0.7, metalness: 0.8, roughness: 0.3 });
    const heels: THREE.Object3D[] = [];
    for (let i = 0; i < 8; i++) {
      const cr = new THREE.Mesh(new THREE.OctahedronGeometry(rand(0.5, 1.0), 0), goldMat);
      cr.position.set(rand(-W / 2 + 2, W / 2 - 2), rand(2, 7), rand(4, L - 4));
      g.add(cr);
      heels.push(cr);
    }
    const beamMat = new THREE.MeshBasicMaterial({ color: '#fef3c7', transparent: true, opacity: 0.07, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending });
    for (const [bx, bz] of [[-W / 2 + 3, L * 0.25], [W / 2 - 3, L * 0.25], [-W / 2 + 3, L * 0.75], [W / 2 - 3, L * 0.75]] as [number, number][]) {
      const beam = new THREE.Mesh(new THREE.ConeGeometry(3.2, 30, 14, 1, true), beamMat);
      beam.position.set(bx, 15, bz);
      g.add(beam);
    }
    g.visible = false;
    this.world.add(g);
    this.heavenG = g;
    this.animators.push((t) => { heels.forEach((cr, i) => { cr.rotation.y = t * (0.6 + i * 0.07); cr.position.y += Math.sin(t * 1.4 + i * 1.7) * 0.004; }); });
  }

  private buildGodCore() {
    const g = new THREE.Group();
    const core = new THREE.Mesh(new THREE.SphereGeometry(1.05, 20, 16), new THREE.MeshStandardMaterial({ color: '#fef08a', emissive: '#f59e0b', emissiveIntensity: 1.8 }));
    const glow = new THREE.Mesh(new THREE.SphereGeometry(2.0, 18, 14), new THREE.MeshBasicMaterial({ color: '#fde047', transparent: true, opacity: 0.32, depthWrite: false, blending: THREE.AdditiveBlending }));
    const ring = new THREE.Mesh(new THREE.TorusGeometry(1.9, 0.09, 8, 40), new THREE.MeshBasicMaterial({ color: '#fff7cc' }));
    ring.rotation.x = Math.PI / 2;
    g.add(core, glow, ring);
    g.visible = false;
    this.world.add(g);
    this.godCore = g;
  }

  private spawnAscOrbs() {
    for (const o of this.ascOrbs) this.world.remove(o.mesh);
    this.ascOrbs = [];
    const spots: [number, number][] = [[-9, this.L * 0.3], [9, this.L * 0.3], [-9, this.L * 0.7], [9, this.L * 0.7]];
    for (const [x, z] of spots) {
      const g = new THREE.Group();
      g.add(new THREE.Mesh(new THREE.SphereGeometry(0.55, 16, 12), new THREE.MeshStandardMaterial({ color: '#fef08a', emissive: '#f59e0b', emissiveIntensity: 1.6 })));
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.95, 0.06, 8, 28), new THREE.MeshBasicMaterial({ color: '#fff7cc' }));
      ring.rotation.x = Math.PI / 2;
      g.add(ring);
      g.position.set(x, 1.3, z);
      this.world.add(g);
      this.ascOrbs.push({ mesh: g, x, z, t: Math.random() * 6, cd: 0 });
    }
  }

  private applyGodForm(k: Ent) {
    const av = k.avatar;
    if (!av || this.godForm) return;
    this.godForm = true;
    k.name = 'THE HUSS GOD';
    av.suitMat.color.set('#f5f0dc');
    av.accentMat.color.set('#facc15');
    av.visorMat.emissive.set('#7dd3fc');
    av.fin.visible = false;
    const gear = this.addGodGear(av);
    this.wingL = gear.wingL; this.wingR = gear.wingR; this.scytheG = gear.scythe; this.haloG = gear.halo;
  }

  private addGodGear(av: Avatar) {
    const featherMat = new THREE.MeshStandardMaterial({ color: '#ffffff', emissive: '#fef3c7', emissiveIntensity: 0.55, roughness: 0.6 });
    const mkWing = (side: number) => {
      const wg = new THREE.Group();
      wg.position.set(0.2 * side, 0.44, -0.2);
      const featherGeo = new THREE.ConeGeometry(0.14, 2.7, 5);
      featherGeo.translate(0, 1.35, 0);
      for (let i = 0; i < 5; i++) {
        const f = new THREE.Mesh(featherGeo, featherMat);
        f.scale.set(1, 1 - i * 0.09, 0.35);
        f.rotation.z = side * (1.25 - i * 0.24);
        f.rotation.x = -0.35;
        wg.add(f);
      }
      av.spine.add(wg);
      return wg;
    };
    const wingL = mkWing(-1);
    const wingR = mkWing(1);
    const sc = new THREE.Group();
    const staff = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 2.6, 8), new THREE.MeshStandardMaterial({ color: '#92400e', roughness: 0.7 }));
    staff.rotation.x = Math.PI / 2 - 0.25;
    const blade = new THREE.Mesh(new THREE.TorusGeometry(0.75, 0.06, 8, 24, Math.PI * 0.75), new THREE.MeshStandardMaterial({ color: '#e7e5e4', emissive: '#fef3c7', emissiveIntensity: 0.8, metalness: 0.8, roughness: 0.25 }));
    blade.position.set(0, 0.15, 0.95);
    blade.rotation.x = 0.5;
    sc.add(staff, blade);
    sc.position.set(0, -0.3, 0.05);
    av.elR.add(sc);
    const halo = new THREE.Mesh(new THREE.TorusGeometry(0.3, 0.045, 8, 28), new THREE.MeshBasicMaterial({ color: '#fde047', transparent: true, opacity: 0.95 }));
    halo.rotation.x = Math.PI / 2;
    halo.position.y = 0.48;
    av.head.add(halo);
    return { wingL, wingR, scythe: sc, halo };
  }

  private startDarkLevel() {
    this.darkPhase = 1; this.darkWon = false; this.darkness = 0;
    this.pMaxHp = this.s.difficulty === 'hardcore' ? 3 : 5;
    this.pHp = this.pMaxHp; this.pInvuln = 0;
    this.atkT = 4.2; this.lastAtk = '';
    this.dkAct = null; this.dkYaw = Math.PI; this.dkStep = 0; this.dkFlinch = 0; this.dkEnraged = false; this.darkCoinT = 0;
    this.heaven = 0; this.godForm = false; this.godAct = null; this.godCoreCd = 0; this.stairMode = false; this.stairsBuilt = false; this.ascAvatar = null; this.godAng = 0;
    this.throneSpot = null; this.throneHint = false; this.garden = 0; this.gardenBuilt = false; this.stairObjs.clear();
    this.heartState = 'hidden'; this.heartT = 8.5; this.heartHits = 0; this.heartCd = 0; this.bodyCd = 0; this.heartPop = 0;
    const king = this.makeEnt('THE DARK HUSS KING', false, '#1e1b2e');
    king.isBoss = true; king.isDarkKing = true; king.hp = 100; king.chaser = true;
    if (king.avatar) {
      decorateDarkKing(king.avatar);
      king.avatar.root.visible = false;
      king.avatar.tag.visible = false;
      king.avatar.root.scale.setScalar(2.6);
    }
    king.pos.set(0, 13, this.L - 8);
    this.ents.push(king);
    this.boss = king;
    this.buildThrone();
    this.buildHeart();
    this.buildHeavenDecor();
    this.buildGodCore();
    this.startRound();
    this.player.pos.set(0, 0, 12);
    this.player.vel.set(0, 0, 0);
    this.yaw = Math.PI; this.pitch = -0.12;
    this.applyDarkness();
    this.cut = { kind: 'dark', stage: 0, t: 0 };
    this.phase = 'countdown'; this.phaseT = 9999;
    this.cb.onEvent({ type: 'feed', text: '🌋 Something stirs at the top of the Coliseum...', color: '#fb923c' });
  }

  private setCut(pos: THREE.Vector3, look: THREE.Vector3) { this.cutCam = { pos, look }; }
  private cutBanner(text: string, sub: string, color: string) {
    if (!this.cut) { this.cb.onEvent({ type: 'banner', text, sub, color }); return; }
    // during cutscenes: big movie-style title card instead of the HUD banner
    const c = this.ensureCine();
    c.title.textContent = text;
    c.title.style.textShadow = `0 0 18px ${color}, 0 0 42px ${color}, 0 4px 0 #000`;
    c.sub.textContent = sub;
    c.card.style.transition = 'none';
    c.card.style.opacity = '0';
    c.card.style.transform = 'scale(1.6)';
    void c.card.offsetWidth; // restart the slam-in animation
    c.card.style.transition = 'opacity .25s ease-out, transform .45s cubic-bezier(.15,1.4,.4,1)';
    c.card.style.opacity = '1';
    c.card.style.transform = 'scale(1)';
    this.cineTitleCut = this.cut;
    this.cineTitleT = 2.4;
  }

  // ---- movie layer: letterbox, title cards, flashes, speed lines ----
  private ensureCine() {
    if (this.cine) return this.cine;
    if (getComputedStyle(this.container).position === 'static') this.container.style.position = 'relative';
    const div = (css: string, parent: HTMLElement) => {
      const d = document.createElement('div');
      d.style.cssText = css;
      parent.appendChild(d);
      return d;
    };
    const root = div('position:absolute;inset:0;pointer-events:none;overflow:hidden;', this.container);
    const lines = div('position:absolute;inset:-20%;opacity:0;background:repeating-conic-gradient(from 0deg,rgba(255,255,255,.55) 0deg .5deg,transparent .5deg 7deg);-webkit-mask-image:radial-gradient(circle,transparent 32%,#000 68%);mask-image:radial-gradient(circle,transparent 32%,#000 68%);', root);
    const flash = div('position:absolute;inset:0;opacity:0;background:#fff;', root);
    const bar = 'position:absolute;left:0;right:0;height:11%;background:#000;transition:transform .5s cubic-bezier(.2,.8,.2,1);';
    const top = div(bar + 'top:0;transform:translateY(-101%);', root);
    const bot = div(bar + 'bottom:0;transform:translateY(101%);', root);
    const card = div('position:absolute;left:4%;right:4%;bottom:15%;text-align:center;opacity:0;font-family:Impact,"Arial Black",sans-serif;color:#fff;', root);
    const title = div('font-size:clamp(24px,5.5vw,62px);letter-spacing:.05em;line-height:1.05;', card);
    const sub = div('font:600 clamp(12px,1.8vw,20px) system-ui,sans-serif;letter-spacing:.18em;text-transform:uppercase;margin-top:8px;text-shadow:0 2px 6px #000;', card);
    this.cine = { root, bars: [top, bot], flash, lines, card, title, sub };
    return this.cine;
  }

  private cineBeat(color: string, flash: number, kick: number, shake: number) {
    const c = this.ensureCine();
    c.flash.style.background = color;
    this.cineFlashA = flash;
    this.cineKick = kick;
    this.cineShotT = 0;
    this.shake = Math.max(this.shake, shake);
  }

  private cineTick(dt: number) {
    if (!this.cine && !this.cut) return;
    const c = this.ensureCine();
    const step = this.paused ? 0 : dt;
    if (this.cut !== this.cineCut) {
      this.cineCut = this.cut;
      this.cineShotT = 0;
      c.bars[0].style.transform = this.cut ? 'translateY(0)' : 'translateY(-101%)';
      c.bars[1].style.transform = this.cut ? 'translateY(0)' : 'translateY(101%)';
    }
    this.cineShotT += step;
    this.cineTitleT -= step;
    this.cineKick *= Math.exp(-step * 5);
    this.cineFlashA = Math.max(0, this.cineFlashA - step * 2.2);
    c.flash.style.opacity = String(this.cineFlashA);
    c.lines.style.opacity = String(this.cut ? Math.min(0.5, Math.max(0, this.cineKick / 24)) : 0);
    c.lines.style.transform = `rotate(${(this.clock * 40) % 360}deg)`;
    if (!this.cut || this.cineTitleCut !== this.cut || this.cineTitleT <= 0) c.card.style.opacity = '0';
  }

  /** jagged lightning bolt made of short beams */
  private spawnBolt(a: THREE.Vector3, b: THREE.Vector3, color: string, max = 0.22, radius = 0.12) {
    let prev = a.clone();
    for (let i = 1; i <= 7; i++) {
      const next = a.clone().lerp(b, i / 7);
      if (i < 7) next.add(new THREE.Vector3(rand(-1.6, 1.6), rand(-0.8, 0.8), rand(-1.6, 1.6)));
      this.spawnBeam(prev, next, color, max, radius);
      prev = next;
    }
  }

  // ---- real fluffy clouds (soft textured puffs, not white balls) ----
  private cloudTexture(): THREE.Texture {
    if (this.cloudTex) return this.cloudTex;
    const cv = document.createElement('canvas');
    cv.width = cv.height = 256;
    const g = cv.getContext('2d')!;
    const blob = (x: number, y: number, r: number, rgb: string, a: number) => {
      const gr = g.createRadialGradient(x, y, 0, x, y, r);
      gr.addColorStop(0, `rgba(${rgb},${a})`);
      gr.addColorStop(0.55, `rgba(${rgb},${a * 0.7})`);
      gr.addColorStop(1, `rgba(${rgb},0)`);
      g.fillStyle = gr;
      g.fillRect(x - r, y - r, r * 2, r * 2);
    };
    // shaded belly first, bright billows on top
    for (let i = 0; i < 14; i++) blob(rand(70, 186), rand(132, 160), rand(28, 48), '196,210,236', 0.55);
    for (let i = 0; i < 34; i++) blob(rand(62, 194), rand(100, 146), rand(18, 44), '255,255,255', 0.6);
    for (let i = 0; i < 10; i++) blob(rand(90, 166), rand(78, 104), rand(20, 34), '255,252,242', 0.8);
    this.cloudTex = new THREE.CanvasTexture(cv);
    this.cloudTex.colorSpace = THREE.SRGBColorSpace;
    return this.cloudTex;
  }

  private makeCloud(x: number, y: number, z: number, sx: number, sy: number, puffs: number, tint = '#ffffff', opacity = 0.9) {
    const g = new THREE.Group();
    const mat = new THREE.SpriteMaterial({ map: this.cloudTexture(), color: tint, transparent: true, opacity, depthWrite: false });
    const n = Math.max(3, Math.round(puffs * (0.5 + this.qs * 0.5)));
    for (let i = 0; i < n; i++) {
      const p = new THREE.Sprite(mat);
      const s = rand(0.55, 1);
      p.scale.set(sx * s, sy * s, 1);
      p.position.set((i / (n - 1) - 0.5) * sx + rand(-0.4, 0.4), rand(-0.18, 0.18) * sy, rand(-0.5, 0.5));
      g.add(p);
    }
    g.position.set(x, y, z);
    return g;
  }

  private markCutSeen(id: string) {
    if (!this.seenCuts.has(id)) {
      this.seenCuts.add(id);
      this.cb.onEvent({ type: 'cutSeen', id });
    }
  }

  canSkipCut(): boolean {
    if (!this.cut) return false;
    return this.seenCuts.has(this.cut.kind ?? 'hussdeath');
  }

  skipCutscene() {
    if (!this.cut) return;
    const id = this.cut.kind ?? 'hussdeath';
    if (!this.seenCuts.has(id)) return;
    const k = this.boss;
    const cz = this.L * 0.5;
    this.cleanupCutObjs();
    this.timeScale = 1; this.hitStopT = 0; this.shake = 0;
    if (id === 'dark') {
      if (this.throneG) this.throneG.visible = true;
      if (k?.avatar) {
        k.avatar.root.visible = true;
        k.avatar.root.position.set(0, 13, this.L - 8);
        k.avatar.root.scale.setScalar(2.6);
        k.avatar.root.rotation.y = Math.PI;
      }
      if (k) k.bossAtk = 0;
      this.cut = null; this.cutCam = null;
      this.darkness = 1; this.applyDarkness();
      this.phase = 'run'; this.timeT = 0;
      this.heartState = 'hidden'; this.heartT = 6.5;
      this.atkT = 2.2;
      chant(3);
      this.cutBanner('⚔️ FIGHT!', 'Dash the heart when he descends!', '#22c55e');
    } else if (id === 'phase2') {
      this.darkPhase = 2;
      if (this.throneG) this.throneG.visible = false;
      const p = this.player;
      if (Math.hypot(p.pos.x, p.pos.z - cz) < 15) { p.pos.set(p.pos.x * 0.5, 0, 16); p.vel.set(0, 0, 0); }
      if (k) {
        k.hp = 100; k.bossAtk = 0; k.pos.set(0, 0, cz); k.vel.set(0, 0, 0);
        if (k.avatar) { k.avatar.root.visible = true; k.avatar.root.scale.setScalar(4.2); }
      }
      this.dkYaw = Math.PI; this.dkAct = null; this.dkEnraged = false;
      this.pInvuln = 1.5; this.atkT = 1.4; this.bodyCd = 0;
      this.cut = null; this.cutCam = null;
      this.cutBanner('👑 PHASE 2: THE GIANT', 'Watch his swats! Dash into his body!', '#f43f5e');
    } else if (id === 'darkdeath') {
      // skipping the King's death must lead INTO phase 3, never to a win
      if (this.throneG) this.throneG.visible = false;
      for (const e of this.ents) if (e.isMinion && !e.dead) this.killMinion(e);
      if (k?.avatar) { k.avatar.root.visible = false; k.avatar.root.rotation.z = 0; }
      this.darkness = 0; this.applyDarkness();
      this.cut = null; this.cutCam = null;
      this.startHeavenRise();
    } else if (id === 'darkfail') {
      this.cut = null; this.cutCam = null;
      this.endLevel(false);
    } else if (id === 'heavenrise') {
      this.applyGodForm(k!);
      this.heaven = 1; this.darkness = 0; this.applyDarkness();
      if (this.heavenG) this.heavenG.visible = true;
      this.darkPhase = 3;
      if (k) {
        k.hp = 100; k.name = 'THE HUSS GOD'; k.bossAtk = 0; k.pos.set(0, 9.5, this.L * 0.5); k.vel.set(0, 0, 0);
        if (k.avatar) { k.avatar.root.visible = true; k.avatar.root.position.copy(k.pos); k.avatar.root.scale.setScalar(3.4); }
      }
      this.beginSeraph();
      this.pHp = this.pMaxHp; this.pInvuln = 1.6;
      this.cut = null; this.cutCam = null; this.timeScale = 1;
      this.cutBanner('👼 THE HUSS GOD', 'Dash into him when he staggers!', '#fde047');
    } else if (id === 'goddeath') {
      if (k?.avatar) k.avatar.root.visible = false;
      if (this.godCore) this.godCore.visible = false;
      for (const o of this.ascOrbs) this.world.remove(o.mesh);
      this.ascOrbs = [];
      this.darkWon = true;
      this.buildStaircase();
      this.stairMode = true;
      this.cut = null; this.cutCam = null;
      this.phase = 'run';
      this.cb.onEvent({ type: 'banner', text: '☁️ THE CLOUD STAIRCASE', sub: 'Climb to the throne. Take your place.', color: '#fde047' });
    } else if (id === 'ascend') {
      this.darkWon = true;
      this.buildGarden();
      this.cut = null; this.cutCam = null;
      this.endLevel(true);
    } else {
      if (k?.avatar) k.avatar.root.visible = false;
      for (const e of this.ents) {
        if (e.isPlayer || e.isBoss || !e.chaser) continue;
        e.out = true; e.targetId = -1; e.vel.set(0, 0, 0); e.wishMag = 0; e.deathT = 0;
        if (e.avatar) { e.avatar.root.visible = false; e.avatar.tag.visible = false; }
      }
      this.openGate();
      this.spawnDoor();
      this.cut = null; this.cutCam = null;
      this.walkOut = true;
      this.cb.onEvent({ type: 'banner', text: '🚪 THE WAY IS OPEN', sub: 'Walk into the glowing doorway at the far end', color: '#fde047' });
    }
    this.emitHud();
  }

  private cleanupCutObjs() {
    for (const o of this.cutObjs) {
      this.world.remove(o);
      o.traverse((x) => {
        const m = x as THREE.Mesh;
        if (m.geometry) m.geometry.dispose();
        if (m.material) (m.material as THREE.Material).dispose();
      });
    }
    this.cutObjs = []; this.cutOrbs = []; this.cutSphere = null; this.cutCore = null;
  }

  private clearDarkHazards() {
    for (const s of this.dShots) { this.world.remove(s.mesh); s.mesh.geometry.dispose(); (s.mesh.material as THREE.Material).dispose(); }
    for (const b of this.dBeams) { this.world.remove(b.mesh); b.mesh.geometry.dispose(); b.mat.dispose(); }
    for (const z of this.dZones) { this.world.remove(z.mesh); if (z.drop) this.world.remove(z.drop); }
    for (const w of this.dWells) this.world.remove(w.mesh);
    for (const l of this.dLasers) this.world.remove(l.mesh);
    for (const c of this.dCrescents) this.world.remove(c.mesh);
    for (const ch of this.dChains) { this.world.remove(ch.mesh); ch.mesh.geometry.dispose(); ch.mat.dispose(); }
    for (const ho of this.dHaloOrbs) this.world.remove(ho.mesh);
    for (const sl of this.dSlashes) { this.world.remove(sl.mesh); sl.mesh.geometry.dispose(); sl.mat.dispose(); }
    if (this.dkAct?.tele) { this.world.remove(this.dkAct.tele); this.dkAct.tele.geometry.dispose(); (this.dkAct.tele.material as THREE.Material).dispose(); }
    this.dkAct = null;
    this.clearSeraph();
    this.dShots = []; this.dBeams = []; this.dZones = []; this.dWells = []; this.dLasers = [];
    this.dCrescents = []; this.dChains = []; this.dHaloOrbs = []; this.dSlashes = []; this.dSpawnQ = [];
  }

  private spawnSlashArc(x: number, y: number, z: number, yaw: number, radius: number, color: string, vertical = false, dir = 1) {
    const mat = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.9, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending });
    const geo = new THREE.RingGeometry(radius * 0.52, radius, 28, 1, -Math.PI * 0.42, Math.PI * 0.84);
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(x, y, z);
    if (vertical) {
      mesh.rotation.y = yaw + Math.PI * 0.5;
      mesh.rotation.z = -0.35;
    } else {
      mesh.rotation.x = -Math.PI / 2 + 0.14 * dir;
      mesh.rotation.z = yaw - Math.PI / 2;
    }
    this.world.add(mesh);
    this.dSlashes.push({ mesh, mat, t: 0, max: 0.34 });
  }

  // ---- heart (phase 1 weak point) ----
  private updateHeart(dt: number) {
    const g = this.heartG, k = this.boss;
    if (!g || !k || !this.heartCore || !this.heartGlow || !this.heartRing) return;
    const kingY = 13, hz = this.L - 13;
    if (this.darkPhase !== 1) { g.visible = false; this.heartState = 'hidden'; return; }
    switch (this.heartState) {
      case 'hidden':
        g.visible = false;
        this.heartT -= dt;
        if (this.heartT <= 0) {
          this.heartState = 'emerge'; this.heartT = 0.9;
          g.visible = true;
          k.bossAtk = 13; k.bossAtkT = 1.1;
          sfx.impulse(false);
          this.spawnBurst(0, kingY - 1, this.L - 8, '#fb7185', 24, 7, 4, 0.7, 6);
          this.spawnBadge(0, 7.5, this.L - 8, '💗 HEART EXPOSED', '#fda4af', '#e11d48', 1.5);
          this.cutBanner('💗 HEART EXPOSED!', 'Dash or alley-oop into his heart!', '#fb7185');
        }
        break;
      case 'emerge': {
        this.heartT -= dt;
        const e = easeOutCubic(1 - Math.max(0, this.heartT) / 0.9);
        this.heartY = lerp(kingY, 2.6, e);
        g.scale.setScalar(0.2 + 0.8 * e);
        if (k.bossAtk === 0) k.bossAtk = 13;
        if (this.heartT <= 0) { this.heartState = 'open'; this.heartT = 7.2; this.heartHits = 0; }
        break;
      }
      case 'open': {
        this.heartT -= dt;
        this.heartY = 2.6 + Math.sin(this.clock * 3.4) * 0.22;
        if (k.bossAtk === 0) k.bossAtk = 13;
        if (Math.random() < dt * 8) {
          this.spawnBeam(new THREE.Vector3(k.pos.x, k.pos.y + 1.8, k.pos.z), new THREE.Vector3(0, this.heartY, hz), '#f43f5e', 0.16, 0.045);
        }
        const p = this.player;
        const dx = p.pos.x, dy = p.pos.y + 0.9 - this.heartY, dz = p.pos.z - hz;
        const dd = Math.hypot(dx, dy, dz);
        const fast = Math.hypot(p.vel.x, p.vel.z) > 13;
        if (this.heartCd <= 0 && dd < 2.45 && (p.dashT > 0 || p.oopT > 0 || fast)) this.heartHit();
        if (this.heartState === 'open' && (this.heartT <= 0 || this.heartHits >= 4)) {
          this.heartState = 'retract'; this.heartT = 0.8;
          this.spawnRing(0, this.heartY, hz, '#f43f5e', 4.5, 0.4);
        }
        break;
      }
      case 'retract': {
        this.heartT -= dt;
        const u = 1 - Math.max(0, this.heartT) / 0.8;
        this.heartY = lerp(2.6, kingY, u * u);
        g.scale.setScalar(Math.max(0.2, 1 - u * 0.8));
        if (this.heartT <= 0) { this.heartState = 'hidden'; this.heartT = 9.2 + Math.random() * 2; g.visible = false; if (k.bossAtk === 13) k.bossAtk = 0; }
        break;
      }
    }
    if (this.heartState !== 'hidden') {
      g.position.set(0, this.heartY, hz);
      this.heartCore.rotation.y = this.clock * 1.8;
      const beat = 1 + Math.sin(this.clock * 9.5) * 0.08 + this.heartPop;
      this.heartCore.scale.setScalar(beat);
      (this.heartGlow.material as THREE.MeshBasicMaterial).opacity = 0.18 + 0.14 * Math.sin(this.clock * 9.5);
      this.heartRing.rotation.z = this.clock * 2.4;
    }
    this.heartPop = Math.max(0, this.heartPop - dt * 3);
  }

  private heartHit() {
    this.heartCd = 0.42; this.heartHits++; this.heartPop = 0.65;
    const hx = 0, hy = this.heartY, hz = this.L - 13;
    const p = this.player;
    this.spawnRing(hx, hy, hz, '#fb7185', 5.2, 0.4);
    this.spawnBurst(hx, hy, hz, '#fda4af', 28, 9, 5, 0.6, 10);
    this.spawnBurst(hx, hy, hz, '#e11d48', 14, 6, 4, 0.5, 9);
    this.spawnBeam(new THREE.Vector3(p.pos.x, p.pos.y + 0.9, p.pos.z), new THREE.Vector3(hx, hy, hz), '#fb7185', 0.35, 0.1);
    this.hitStopT = Math.max(this.hitStopT, 0.07);
    this.shake = Math.max(this.shake, 0.38);
    sfx.dunk();
    p.dashT = 0; p.vel.x *= -0.45; p.vel.z *= -0.45; p.vel.y = Math.max(p.vel.y, 4.2); p.onGround = false; p.airDash = true;
    this.dkDamage(7);
    this.cb.onEvent({ type: 'feed', text: `💗 HEART HIT! ${this.heartHits}/4`, color: '#fb7185' });
    if (this.heartHits >= 4 && this.heartState === 'open') { this.heartState = 'retract'; this.heartT = 0.8; }
  }

  /** shared damage path for the King (heart in phase 1, body in phase 2) */
  private dkDamage(n: number) {
    const k = this.boss;
    if (!k || this.bossDead) return;
    if (this.cut && this.cut.kind !== 'dark') return;
    k.hp = Math.max(0, k.hp - n);
    this.bossHurtT = 0.42;
    this.dkFlinch = 0.38;
    this.spawnBadge(k.pos.x, k.pos.y + (this.darkPhase === 2 ? 5.2 : 2.6), k.pos.z, `-${n}`, '#fda4af', '#e11d48', 1.0);
    if (this.darkPhase === 2 && !this.dkEnraged && k.hp > 0 && k.hp <= 50) {
      this.dkEnraged = true;
      sfx.impulse(true);
      this.shake = Math.max(this.shake, 0.55);
      this.spawnRing(k.pos.x, 0.3, k.pos.z, '#ef4444', 16, 0.7, 0, 0.45);
      this.spawnBurst(k.pos.x, 3, k.pos.z, '#f43f5e', 30, 9, 7, 0.7, 8);
      this.cb.onEvent({ type: 'feed', text: '🔥 THE DARK HUSS KING ENRAGES! Faster swats & lunges!', color: '#f87171' });
    }
    if (k.hp <= 0) {
      if (this.darkPhase === 1) this.startPhase2();
      else if (this.darkPhase === 3) this.startGodDeath();
      else this.startDarkDeath();
    }
  }

  /** phase 2: dash or alley-oop into the Giant's body to hurt him & vault cleanly back! */
  private updateBodyHit() {
    if (this.darkPhase !== 2 || !this.boss) return;
    const k = this.boss, p = this.player;
    const dx = p.pos.x - k.pos.x, dz = p.pos.z - k.pos.z;
    const d = Math.hypot(dx, dz);
    const fast = Math.hypot(p.vel.x, p.vel.z) > 13;
    if (d < 4.1 && p.pos.y < 6.8 && (p.dashT > 0 || p.oopT > 0 || fast) && this.bodyCd <= 0) {
      this.bodyCd = 0.48;
      this.pInvuln = Math.max(this.pInvuln, 0.55);
      this.hitStopT = Math.max(this.hitStopT, 0.065);
      this.shake = Math.max(this.shake, 0.42);
      const l = d || 1;
      p.dashT = 0; p.oopT = 0;
      p.vel.x = (dx / l) * 10.5; p.vel.z = (dz / l) * 10.5; p.vel.y = Math.max(p.vel.y, 4.4);
      p.onGround = false; p.airDash = true;
      this.spawnRing(k.pos.x, 2.8, k.pos.z, '#fda4af', 7.5, 0.4, 0, 0.35);
      this.spawnBurst(p.pos.x, p.pos.y + 0.9, p.pos.z, '#fda4af', 22, 9, 5, 0.5, 9);
      this.spawnBurst(k.pos.x, 3.2, k.pos.z, '#f43f5e', 14, 7, 4, 0.45, 8);
      sfx.slam();
      this.cb.onEvent({ type: 'abilityFx', color: 'rgba(251,113,133,0.32)' });
      this.dkDamage(8);
    } else if (d < 2.8 && p.pos.y < 3.6 && this.pInvuln <= 0 && p.dashT <= 0) {
      this.darkHurt(1, dx, dz);
    }
  }

  /** push = direction from the source toward the player */
  private darkHurt(n: number, pushX: number, pushZ: number) {
    if (this.pInvuln > 0 || this.cut || this.pHp <= 0) return;
    this.pHp = Math.max(0, this.pHp - n);
    this.pInvuln = 1.15;
    this.shake = Math.max(this.shake, 0.5);
    const l = Math.hypot(pushX, pushZ) || 1;
    this.knock(this.player, pushX / l, pushZ / l, 8.5, 3.8, 0.28);
    sfx.slam();
    this.cb.onEvent({ type: 'tagged' });
    this.spawnBurst(this.player.pos.x, this.player.pos.y + 0.9, this.player.pos.z, '#f43f5e', 14, 6, 4, 0.5, 8);
    this.cb.onEvent({ type: 'feed', text: `💢 Hit! ${this.pHp}/${this.pMaxHp} hearts left`, color: '#fca5a5' });
    if (this.pHp <= 0) this.startDarkFail();
  }

  private dkCrescent(x: number, y: number, z: number, vx: number, vz: number, low: boolean) {
    const g = new THREE.Group();
    const col = low ? '#f43f5e' : '#c084fc';
    const blade = new THREE.Mesh(
      new THREE.TorusGeometry(1.15, 0.11, 8, 22, Math.PI * 1.15),
      new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.95 })
    );
    blade.rotation.x = Math.PI / 2;
    const glow = new THREE.Mesh(
      new THREE.RingGeometry(0.65, 1.25, 20, 1, 0, Math.PI * 1.15),
      new THREE.MeshBasicMaterial({ color: '#fda4af', transparent: true, opacity: 0.45, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending })
    );
    glow.rotation.x = Math.PI / 2;
    g.add(blade, glow);
    if (!low) g.rotation.z = 0.28;
    g.position.set(x, y, z);
    this.world.add(g);
    this.dCrescents.push({ pos: new THREE.Vector3(x, y, z), vel: new THREE.Vector3(vx, 0, vz), mesh: g, t: 0, low });
  }

  // ---- Phase 1 & ranged attacks ----
  private darkAttack(forced?: string) {
    const k = this.boss;
    if (!k) return;
    const p1 = ['bolts', 'beam', 'rain', 'scythes', 'chains', 'halo', 'well', 'summon'];
    let a = forced ?? pick(p1);
    if (!forced && a === this.lastAtk) a = pick(p1);
    if (a === 'chains' && this.dChains.length > 0) a = 'scythes';
    if (a === 'halo' && this.dHaloOrbs.length > 0) a = 'bolts';
    this.lastAtk = a;
    const p = this.player;
    const mx = k.pos.x, my = k.pos.y + (this.darkPhase === 2 ? 3.2 : 1.5), mz = k.pos.z;
    switch (a) {
      case 'scythes': {
        k.bossAtk = 6; k.bossAtkT = 0.85;
        const leadX = p.pos.x + p.vel.x * 0.38, leadZ = p.pos.z + p.vel.z * 0.38;
        const base = Math.atan2(leadX - mx, leadZ - mz);
        this.spawnSlashArc(mx, my, mz, base, 4.5, '#f43f5e', false, 1);
        sfx.swat();
        [-0.25, 0, 0.25].forEach((off, idx) => {
          const ang = base + off;
          const sp = idx === 1 ? 21 : 19;
          this.dkCrescent(mx, idx === 1 ? 0.9 : 1.45, mz, Math.sin(ang) * sp, Math.cos(ang) * sp, idx === 1);
        });
        this.cb.onEvent({ type: 'feed', text: '🌙 Crescent Scythes! Weave or jump the low blade!', color: '#fb7185' });
        break;
      }
      case 'chains': {
        k.bossAtk = 7; k.bossAtkT = 1.45;
        const mat = new THREE.MeshBasicMaterial({ color: '#e879f9', transparent: true, opacity: 0.85, depthWrite: false, blending: THREE.AdditiveBlending });
        const mesh = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 1, 8), mat);
        this.world.add(mesh);
        this.dChains.push({ mesh, mat, t: 0, dur: 1.35 });
        sfx.chain();
        this.cb.onEvent({ type: 'feed', text: '⛓️ Soul-Chain latched! DASH to snap it!', color: '#e879f9' });
        break;
      }
      case 'halo': {
        k.bossAtk = 8; k.bossAtkT = 1.75;
        sfx.windup();
        for (let i = 0; i < 5; i++) {
          const g = new THREE.Group();
          g.add(new THREE.Mesh(new THREE.OctahedronGeometry(0.45, 0), new THREE.MeshBasicMaterial({ color: '#fde047' })));
          g.add(new THREE.Mesh(new THREE.SphereGeometry(0.75, 12, 10), new THREE.MeshBasicMaterial({ color: '#a855f7', transparent: true, opacity: 0.45, depthWrite: false, blending: THREE.AdditiveBlending })));
          this.world.add(g);
          this.dHaloOrbs.push({ mesh: g, ang: (i / 5) * Math.PI * 2, fireAt: 0.5 + i * 0.28, fired: false, t: 0 });
        }
        this.cb.onEvent({ type: 'feed', text: '👑 Void Halo conjured — keep moving!', color: '#fde047' });
        break;
      }
      case 'bolts': {
        const n = this.darkPhase === 1 ? 4 : 5;
        k.bossAtk = 4; k.bossAtkT = 0.75;
        const leadX = p.pos.x + p.vel.x * 0.28, leadZ = p.pos.z + p.vel.z * 0.28;
        const base = Math.atan2(leadX - mx, leadZ - mz);
        const dist = Math.hypot(leadX - mx, leadZ - mz) || 1;
        const vyAim = ((p.pos.y + 0.9) - my) * 18.5 / dist;
        for (let i = 0; i < n; i++) {
          const ang = base + (i - (n - 1) / 2) * 0.16;
          this.dkBolt(mx, my, mz, Math.sin(ang) * 18.5, vyAim, Math.cos(ang) * 18.5);
        }
        sfx.launch();
        this.cb.onEvent({ type: 'feed', text: '🌑 Shadow bolts!', color: '#c084fc' });
        break;
      }
      case 'beam': {
        k.bossAtk = 7; k.bossAtkT = 1.1;
        const a0 = new THREE.Vector3(mx, my + 0.5, mz);
        const b0 = new THREE.Vector3(clamp(p.pos.x + p.vel.x * 0.25, -this.W / 2 + 1, this.W / 2 - 1), 0.9, clamp(p.pos.z + p.vel.z * 0.25, 1, this.L - 1));
        const mat = new THREE.MeshBasicMaterial({ color: '#f43f5e', transparent: true, opacity: 0.15, depthWrite: false, blending: THREE.AdditiveBlending });
        const dir = new THREE.Vector3().subVectors(b0, a0);
        const len = dir.length();
        const mesh = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.35, len, 8), mat);
        mesh.position.copy(a0).addScaledVector(dir, 0.5);
        mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.clone().normalize());
        this.world.add(mesh);
        this.dBeams.push({ a: a0, b: b0, t: 0, phase: 'tele', mesh, mat, hit: false });
        sfx.beep(true);
        this.cb.onEvent({ type: 'feed', text: '🔴 Void beam — step out of its line!', color: '#f87171' });
        break;
      }
      case 'rain': {
        k.bossAtk = 8; k.bossAtkT = 0.85;
        for (let i = 0; i < 8; i++) {
          const x = clamp(p.pos.x + p.vel.x * 0.3 + rand(-8.5, 8.5), -this.W / 2 + 2, this.W / 2 - 2);
          const z = clamp(p.pos.z + p.vel.z * 0.3 + rand(-8.5, 8.5), 2, this.L - 2);
          this.dkZone(x, z, 2.4, 1.32, 'rain', i * 0.09);
        }
        this.cb.onEvent({ type: 'feed', text: '🌧 Shadow rain!', color: '#fda4af' });
        break;
      }
      case 'summon': {
        const cap = this.darkPhase === 1 ? 3 : (this.s.difficulty === 'insane' || this.s.difficulty === 'hardcore' ? 2 : 1);
        const alive = this.ents.filter((e) => e.isMinion && !e.dead).length + this.dSpawnQ.length;
        const n = Math.max(0, Math.min(this.darkPhase === 1 ? 2 : 1, cap - alive));
        if (n <= 0) { this.darkAttack('scythes'); return; }
        k.bossAtk = 4; k.bossAtkT = 0.9;
        for (let i = 0; i < n; i++) {
          const q = { t: 0.85 + i * 0.35, x: rand(-11, 11), z: rand(this.L * 0.3, this.L * 0.78) };
          this.dSpawnQ.push(q);
          this.spawnRing(q.x, 0.1, q.z, '#a855f7', 4, 0.8, q.t - 0.3, 0.3);
        }
        sfx.impulse(true);
        this.cb.onEvent({ type: 'feed', text: n === 1 ? '👻 A shade answers the King!' : '👻 The King summons shades!', color: '#c4b5fd' });
        break;
      }
      case 'well': {
        k.bossAtk = 4; k.bossAtkT = 0.9;
        const mesh = new THREE.Group();
        const ring = new THREE.Mesh(new THREE.TorusGeometry(2.4, 0.12, 8, 36), new THREE.MeshBasicMaterial({ color: '#a855f7', transparent: true, opacity: 0.9 }));
        ring.rotation.x = Math.PI / 2;
        const disc = new THREE.Mesh(new THREE.CircleGeometry(3, 32), new THREE.MeshBasicMaterial({ color: '#4c1d95', transparent: true, opacity: 0.35, depthWrite: false, side: THREE.DoubleSide }));
        disc.rotation.x = -Math.PI / 2; disc.position.y = 0.05;
        mesh.add(ring, disc);
        mesh.position.set(p.pos.x, 0.1, p.pos.z);
        this.world.add(mesh);
        this.dWells.push({ x: p.pos.x, z: p.pos.z, t: 0, dur: 2.1, mesh });
        sfx.impulse(false);
        this.cb.onEvent({ type: 'feed', text: '🌀 Gravity well!', color: '#c084fc' });
        break;
      }
      case 'lasers': {
        k.bossAtk = 8; k.bossAtkT = 1.2;
        const cx = k.pos.x, cz = k.pos.z;
        for (let i = 0; i < 2; i++) {
          const mesh = new THREE.Mesh(new THREE.BoxGeometry(this.W * 1.15, 0.3, 0.35), new THREE.MeshBasicMaterial({ color: '#f43f5e' }));
          mesh.position.set(cx, 1.05, cz);
          this.world.add(mesh);
          this.dLasers.push({ t: 0, dur: 3.0, ang: i * Math.PI / 2 + rand(0, 0.5), rate: (i % 2 ? 1 : -1) * 0.58, cx, cz, mesh, hitT: 0 });
        }
        sfx.shock();
        this.cb.onEvent({ type: 'feed', text: '⚡ Sweeping lasers — jump them!', color: '#f87171' });
        break;
      }
      default:
        break;
    }
  }

  // ---- Phase 2 interactive Giant movement & movement-reading melee ----
  private clearGiantTele() {
    if (this.dkAct?.tele) {
      this.world.remove(this.dkAct.tele);
      this.dkAct.tele.geometry.dispose();
      (this.dkAct.tele.material as THREE.Material).dispose();
      this.dkAct.tele = undefined;
    }
  }

  private turnYawToward(cur: number, target: number, maxDelta: number) {
    let d = target - cur;
    while (d > Math.PI) d -= Math.PI * 2;
    while (d < -Math.PI) d += Math.PI * 2;
    return cur + clamp(d, -maxDelta, maxDelta);
  }

  private pickGiantMove() {
    const k = this.boss, p = this.player;
    if (!k) return;
    const dx = p.pos.x - k.pos.x, dz = p.pos.z - k.pos.z;
    const dist = Math.hypot(dx, dz) || 0.01;
    const toPlayerYaw = Math.atan2(dx, dz);
    const rightX = Math.cos(this.dkYaw), rightZ = -Math.sin(this.dkYaw);
    const sideOff = dx * rightX + dz * rightZ;
    const latVel = p.vel.x * rightX + p.vel.z * rightZ;
    const pSp = Math.hypot(p.vel.x, p.vel.z);

    if (p.pos.y > 1.75 && dist < 15.5) {
      const tele = new THREE.Mesh(
        new THREE.CircleGeometry(7.2, 32),
        new THREE.MeshBasicMaterial({ color: '#f43f5e', transparent: true, opacity: 0.25, depthWrite: false, side: THREE.DoubleSide })
      );
      tele.rotation.x = -Math.PI / 2;
      const tx = k.pos.x + Math.sin(toPlayerYaw) * Math.min(dist, 5.5);
      const tz = k.pos.z + Math.cos(toPlayerYaw) * Math.min(dist, 5.5);
      tele.position.set(tx, 0.08, tz);
      this.world.add(tele);
      this.dkAct = { kind: 'spike', stage: 'windup', t: 0, yaw: toPlayerYaw, tx, tz, dx: Math.sin(toPlayerYaw), dz: Math.cos(toPlayerYaw), hit: false, tele };
      sfx.windup();
      this.cb.onEvent({ type: 'feed', text: '🦅 Anti-Air Spike! Air-dash or steer clear!', color: '#fb7185' });
      return;
    }

    if (dist < 13.2) {
      if (Math.abs(latVel) > 2.2 || dist > 5.8 || Math.random() < 0.68) {
        const signal = latVel * 1.15 + sideOff * 0.35;
        const kind: 'swatR' | 'swatL' = signal <= 0 ? 'swatR' : 'swatL';
        const leadAngle = clamp(latVel * 0.045, -0.42, 0.42);
        const aimYaw = toPlayerYaw + leadAngle;
        const tele = new THREE.Mesh(
          new THREE.RingGeometry(1.8, 9.4, 28, 1, -Math.PI * 0.38, Math.PI * 0.76),
          new THREE.MeshBasicMaterial({ color: '#fb7185', transparent: true, opacity: 0.24, depthWrite: false, side: THREE.DoubleSide })
        );
        tele.rotation.x = -Math.PI / 2;
        tele.rotation.z = aimYaw - Math.PI / 2;
        tele.position.set(k.pos.x, 0.08, k.pos.z);
        this.world.add(tele);
        this.dkAct = { kind, stage: 'windup', t: 0, yaw: aimYaw, tx: p.pos.x, tz: p.pos.z, dx: Math.sin(aimYaw), dz: Math.cos(aimYaw), hit: false, tele };
        sfx.windup();
        this.cb.onEvent({ type: 'feed', text: kind === 'swatR' ? '🖐 Backhand Swat! Cut back or jump!' : '🖐 Forehand Swat! Cut back or jump!', color: '#fda4af' });
      } else {
        const leadX = clamp(p.pos.x + p.vel.x * 0.35, -this.W / 2 + 2, this.W / 2 - 2);
        const leadZ = clamp(p.pos.z + p.vel.z * 0.35, 3, this.L - 3);
        const fYaw = Math.atan2(leadX - k.pos.x, leadZ - k.pos.z);
        const tele = new THREE.Mesh(
          new THREE.CircleGeometry(8.2, 36),
          new THREE.MeshBasicMaterial({ color: '#ef4444', transparent: true, opacity: 0.25, depthWrite: false, side: THREE.DoubleSide })
        );
        tele.rotation.x = -Math.PI / 2;
        tele.position.set(k.pos.x + Math.sin(fYaw) * 3.2, 0.08, k.pos.z + Math.cos(fYaw) * 3.2);
        this.world.add(tele);
        this.dkAct = { kind: 'smash', stage: 'windup', t: 0, yaw: fYaw, tx: tele.position.x, tz: tele.position.z, dx: Math.sin(fYaw), dz: Math.cos(fYaw), hit: false, tele };
        sfx.windup();
        this.cb.onEvent({ type: 'feed', text: '👊 Giant Fist Smash — jump the shockwave!', color: '#f87171' });
      }
      return;
    }

    if (dist < 24 || pSp > 6.5) {
      const leadT = clamp(dist / 24, 0.35, 0.72);
      const tx = clamp(p.pos.x + p.vel.x * leadT, -this.W / 2 + 3.5, this.W / 2 - 3.5);
      const tz = clamp(p.pos.z + p.vel.z * leadT, 4, this.L - 4);
      const lx = tx - k.pos.x, lz = tz - k.pos.z;
      const ll = Math.hypot(lx, lz) || 1;
      const aimYaw = Math.atan2(lx, lz);
      const corridorLen = Math.min(20, ll + 3);
      const tele = new THREE.Mesh(
        new THREE.PlaneGeometry(3.8, corridorLen),
        new THREE.MeshBasicMaterial({ color: '#f43f5e', transparent: true, opacity: 0.26, depthWrite: false, side: THREE.DoubleSide })
      );
      tele.rotation.x = -Math.PI / 2;
      tele.rotation.z = -aimYaw;
      tele.position.set(k.pos.x + (lx / ll) * (corridorLen * 0.5), 0.08, k.pos.z + (lz / ll) * (corridorLen * 0.5));
      this.world.add(tele);
      this.dkAct = { kind: 'lunge', stage: 'windup', t: 0, yaw: aimYaw, tx, tz, dx: lx / ll, dz: lz / ll, hit: false, tele };
      sfx.windup();
      this.cb.onEvent({ type: 'feed', text: '💨 Intercept Lunge! Juke sideways!', color: '#fb7185' });
      return;
    }

    const r = Math.random();
    if (r < 0.52) this.darkAttack('scythes');
    else if (r < 0.82 && this.dLasers.length === 0) this.darkAttack('lasers');
    else this.darkAttack('summon');
  }

  private updatePhase2Giant(dt: number) {
    const k = this.boss, p = this.player;
    if (!k) return;
    const speedScale = this.dkEnraged ? 1.18 : 1.0;
    const dx = p.pos.x - k.pos.x, dz = p.pos.z - k.pos.z;
    const dist = Math.hypot(dx, dz) || 0.01;
    const toPlayerYaw = Math.atan2(dx, dz);

    if (!this.dkAct) {
      this.dkYaw = this.turnYawToward(this.dkYaw, toPlayerYaw, 3.4 * dt);
      const walkSp = dist > 4.6 ? (this.dkEnraged ? 6.4 : 5.5) : dist < 3.0 ? -2.0 : 0;
      const vx = Math.sin(this.dkYaw) * walkSp, vz = Math.cos(this.dkYaw) * walkSp;
      k.vel.set(vx, 0, vz);
      k.pos.x = clamp(k.pos.x + vx * dt, -this.W / 2 + 3.5, this.W / 2 - 3.5);
      k.pos.z = clamp(k.pos.z + vz * dt, 4, this.L - 4);
      k.pos.y = 0;
      if (Math.abs(walkSp) > 1) {
        const prevSin = Math.sin(this.dkStep);
        this.dkStep += dt * 4.6 * speedScale;
        const curSin = Math.sin(this.dkStep);
        if ((prevSin < 0 && curSin >= 0) || (prevSin > 0 && curSin <= 0)) {
          if (dist < 26) { sfx.step(); this.shake = Math.max(this.shake, 0.08); }
          this.spawnRing(k.pos.x, 0.06, k.pos.z, '#a855f7', 3.2, 0.32, 0, 0.25);
        }
      }
      this.atkT -= dt * speedScale;
      if (this.atkT <= 0) {
        this.atkT = this.dkEnraged ? 1.05 : 1.38;
        this.pickGiantMove();
      }
      return;
    }

    const act = this.dkAct;
    act.t += dt * speedScale;
    k.vel.set(0, 0, 0);

    if (act.kind === 'swatR' || act.kind === 'swatL') {
      const windDur = 0.52;
      const swingDur = 0.26;
      const recDur = 0.52;
      if (act.stage === 'windup') {
        k.bossAtk = act.kind === 'swatR' ? 5 : 9;
        if (act.t < windDur * 0.48) {
          const rightX = Math.cos(this.dkYaw), rightZ = -Math.sin(this.dkYaw);
          const latVel = p.vel.x * rightX + p.vel.z * rightZ;
          act.yaw = this.turnYawToward(act.yaw, toPlayerYaw + clamp(latVel * 0.04, -0.38, 0.38), 4.0 * dt);
          this.dkYaw = act.yaw;
          if (act.tele) act.tele.rotation.z = act.yaw - Math.PI / 2;
        }
        if (act.tele) {
          act.tele.position.set(k.pos.x, 0.08, k.pos.z);
          (act.tele.material as THREE.MeshBasicMaterial).opacity = 0.18 + 0.42 * (act.t / windDur);
        }
        if (act.t >= windDur) {
          act.stage = 'swing'; act.t = 0;
          this.clearGiantTele();
          k.bossAtk = act.kind === 'swatR' ? 6 : 10;
          sfx.swat();
          this.shake = Math.max(this.shake, 0.32);
          this.spawnSlashArc(k.pos.x, 2.2, k.pos.z, act.yaw, 9.4, '#f43f5e', false, act.kind === 'swatR' ? 1 : -1);
          this.spawnBurst(k.pos.x + Math.sin(act.yaw) * 4.5, 2.2, k.pos.z + Math.cos(act.yaw) * 4.5, '#fda4af', 18, 9, 3, 0.4, 4);
        }
      } else if (act.stage === 'swing') {
        const stepSp = 11.5;
        k.pos.x = clamp(k.pos.x + Math.sin(act.yaw) * stepSp * dt, -this.W / 2 + 3.5, this.W / 2 - 3.5);
        k.pos.z = clamp(k.pos.z + Math.cos(act.yaw) * stepSp * dt, 4, this.L - 4);
        if (!act.hit) {
          const hx = p.pos.x - k.pos.x, hz = p.pos.z - k.pos.z;
          const hd = Math.hypot(hx, hz) || 0.01;
          const dot = (hx * Math.sin(act.yaw) + hz * Math.cos(act.yaw)) / hd;
          if (hd < 9.5 && dot > 0.22 && p.pos.y < 3.0) {
            act.hit = true;
            const swSide = act.kind === 'swatR' ? -1 : 1;
            const sx = Math.cos(act.yaw) * swSide + Math.sin(act.yaw) * 0.5;
            const sz = -Math.sin(act.yaw) * swSide + Math.cos(act.yaw) * 0.5;
            this.darkHurt(1, sx, sz);
          }
        }
        if (act.t >= swingDur) { act.stage = 'recover'; act.t = 0; }
      } else {
        if (act.t >= recDur) { k.bossAtk = 0; this.dkAct = null; }
      }
    } else if (act.kind === 'spike') {
      if (act.stage === 'windup') {
        k.bossAtk = 8;
        if (act.t < 0.25) {
          act.yaw = this.turnYawToward(act.yaw, toPlayerYaw, 5 * dt);
          this.dkYaw = act.yaw;
          act.tx = k.pos.x + Math.sin(act.yaw) * Math.min(dist, 6);
          act.tz = k.pos.z + Math.cos(act.yaw) * Math.min(dist, 6);
          if (act.tele) act.tele.position.set(act.tx, 0.08, act.tz);
        }
        if (act.tele) (act.tele.material as THREE.MeshBasicMaterial).opacity = 0.2 + 0.45 * (act.t / 0.48);
        if (act.t >= 0.48) {
          act.stage = 'swing'; act.t = 0;
          this.clearGiantTele();
          k.bossAtk = 11;
          sfx.swat(); sfx.slam();
          this.shake = Math.max(this.shake, 0.55);
          this.spawnSlashArc(k.pos.x + Math.sin(act.yaw) * 3.5, 3.8, k.pos.z + Math.cos(act.yaw) * 3.5, act.yaw, 7.5, '#ef4444', true, 1);
          this.spawnRing(act.tx, 0.12, act.tz, '#f43f5e', 7.5, 0.45, 0, 0.4);
          this.spawnBurst(act.tx, 0.5, act.tz, '#fb7185', 26, 10, 6, 0.55, 12);
          const sd = Math.hypot(p.pos.x - act.tx, p.pos.z - act.tz);
          if (sd < 7.2 && p.pos.y < 8.5) {
            p.vel.y = -14;
            this.darkHurt(1, p.pos.x - k.pos.x, p.pos.z - k.pos.z);
          }
        }
      } else if (act.stage === 'swing') {
        if (act.t >= 0.26) { act.stage = 'recover'; act.t = 0; k.bossAtk = 12; }
      } else {
        if (act.t >= 0.65) { k.bossAtk = 0; this.dkAct = null; }
      }
    } else if (act.kind === 'lunge') {
      if (act.stage === 'windup') {
        k.bossAtk = 3;
        this.dkYaw = act.yaw;
        if (act.tele) (act.tele.material as THREE.MeshBasicMaterial).opacity = 0.18 + 0.48 * (act.t / 0.6);
        if (act.t >= 0.6) {
          act.stage = 'swing'; act.t = 0;
          this.clearGiantTele();
          sfx.swat();
          this.spawnRing(k.pos.x, 0.2, k.pos.z, '#a855f7', 6, 0.4);
        }
      } else if (act.stage === 'swing') {
        const rushSp = 23.5;
        k.vel.set(act.dx * rushSp, 0, act.dz * rushSp);
        k.pos.x = clamp(k.pos.x + act.dx * rushSp * dt, -this.W / 2 + 3.5, this.W / 2 - 3.5);
        k.pos.z = clamp(k.pos.z + act.dz * rushSp * dt, 4, this.L - 4);
        k.ghostT -= dt;
        if (k.ghostT <= 0) { k.ghostT = 0.05; this.spawnGhost(k); }
        if (!act.hit && Math.hypot(p.pos.x - k.pos.x, p.pos.z - k.pos.z) < 4.1 && p.pos.y < 4.2 && p.dashT <= 0) {
          act.hit = true;
          this.darkHurt(1, p.pos.x - k.pos.x, p.pos.z - k.pos.z);
        }
        if (act.t >= 0.48) {
          act.stage = 'recover'; act.t = 0; k.bossAtk = 12;
          this.spawnSlashArc(k.pos.x, 2.0, k.pos.z, act.yaw, 7.5, '#c084fc', false, 1);
          this.spawnBurst(k.pos.x, 0.3, k.pos.z, '#fde047', 16, 7, 3, 0.45, 10);
          sfx.step();
        }
      } else {
        if (act.t >= 0.75) { k.bossAtk = 0; this.dkAct = null; }
      }
    } else if (act.kind === 'smash') {
      if (act.stage === 'windup') {
        k.bossAtk = 1;
        this.dkYaw = act.yaw;
        if (act.tele) (act.tele.material as THREE.MeshBasicMaterial).opacity = 0.2 + 0.45 * (act.t / 0.65);
        if (act.t >= 0.65) {
          act.stage = 'swing'; act.t = 0;
          this.clearGiantTele();
          k.bossAtk = 11;
          sfx.slam(); sfx.shock();
          this.shake = Math.max(this.shake, 0.65);
          this.spawnRing(act.tx, 0.12, act.tz, '#ef4444', 8.5, 0.55, 0, 0.45);
          this.spawnBurst(act.tx, 0.4, act.tz, '#fb923c', 30, 11, 7, 0.65, 14);
          if (Math.hypot(p.pos.x - act.tx, p.pos.z - act.tz) < 8.2 && p.pos.y < 1.35) {
            this.darkHurt(2, p.pos.x - act.tx, p.pos.z - act.tz);
          }
          const fx = Math.sin(toPlayerYaw), fz = Math.cos(toPlayerYaw);
          for (let i = 1; i <= 3; i++) {
            const zx = clamp(act.tx + fx * (i * 5.2), -this.W / 2 + 2, this.W / 2 - 2);
            const zz = clamp(act.tz + fz * (i * 5.2), 2, this.L - 2);
            this.dkZone(zx, zz, 2.8, 0.55, 'meteor', i * 0.14);
          }
        }
      } else if (act.stage === 'swing') {
        if (act.t >= 0.25) { act.stage = 'recover'; act.t = 0; k.bossAtk = 12; }
      } else {
        if (act.t >= 0.6) { k.bossAtk = 0; this.dkAct = null; }
      }
    }
  }

  private dkBolt(x: number, y: number, z: number, vx: number, vy: number, vz: number) {
    const mesh = new THREE.Mesh(new THREE.SphereGeometry(0.35, 10, 8), new THREE.MeshBasicMaterial({ color: '#c084fc' }));
    mesh.position.set(x, y, z);
    this.world.add(mesh);
    this.dShots.push({ pos: new THREE.Vector3(x, y, z), vel: new THREE.Vector3(vx, vy, vz), mesh, t: 0 });
  }

  private dkZone(x: number, z: number, r: number, dur: number, kind: 'rain' | 'meteor' | 'stomp', delay = 0) {
    const col = kind === 'rain' ? '#f43f5e' : kind === 'meteor' ? '#fb923c' : '#ef4444';
    const mesh = new THREE.Mesh(new THREE.CircleGeometry(r, 36), new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide }));
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.set(x, 0.07, z);
    mesh.visible = delay <= 0;
    this.world.add(mesh);
    let drop: THREE.Mesh | undefined;
    if (kind === 'meteor') {
      drop = new THREE.Mesh(new THREE.IcosahedronGeometry(0.9, 1), new THREE.MeshStandardMaterial({ color: '#fb923c', emissive: '#ea580c', emissiveIntensity: 1.4 }));
      drop.position.set(x, 24, z);
      drop.visible = false;
      this.world.add(drop);
    }
    this.dZones.push({ x, z, r, t: -delay, dur, kind, mesh, drop, fired: false });
  }

  // ---- Phase 3: THE HUSS GOD (heavenly berserker: chain flail, leaps, sky judgment) ----
  private beginSeraph() {
    const k = this.boss;
    if (!k) return;
    this.godAct = null; this.godCoreCd = 0; this.stagT = 0; this.lastSeraph = ''; this.dkEnraged = false;
    k.pos.set(0, Math.max(0, k.pos.y), this.L * 0.5); k.vel.set(0, 0, 0); k.bossAtk = 0;
    this.stalk.set(0, 0);
    this.dkYaw = Math.atan2(this.player.pos.x - k.pos.x, this.player.pos.z - k.pos.z);
    this.atkT = 1.6;
    if (this.godCore) this.godCore.visible = false;
    this.spawnAscOrbs();
    if (!this.flail) {
      const g = new THREE.Group();
      const gold = new THREE.MeshStandardMaterial({ color: '#fff7cc', emissive: '#f59e0b', emissiveIntensity: 1.5, metalness: 0.7, roughness: 0.25 });
      g.add(new THREE.Mesh(new THREE.IcosahedronGeometry(0.8, 0), gold));
      for (const rx of [0, Math.PI / 2]) {
        const halo = new THREE.Mesh(new THREE.TorusGeometry(1.35, 0.12, 8, 30), gold);
        halo.rotation.x = rx;
        g.add(halo);
      }
      this.world.add(g);
      this.flail = g;
      this.flailChain = new THREE.Group();
      const linkGeo = new THREE.TorusGeometry(0.24, 0.07, 6, 12);
      for (let i = 0; i < 24; i++) this.flailChain.add(new THREE.Mesh(linkGeo, gold));
      this.world.add(this.flailChain);
    }
    this.flail.visible = true;
    this.flailChain!.visible = true;
  }

  private placeFlail(pos: THREE.Vector3) {
    if (!this.flail) return;
    this.flail.position.copy(pos);
    this.flail.rotation.x = this.clock * 7;
    this.flail.rotation.y = this.clock * 5;
  }

  /** drive the detailed body from the boss's hidden logic avatar, so cutscenes keep working */
  private syncSeraph(e: Ent, dt: number) {
    const av = e.avatar;
    if (!av) return;
    if (!this.rig) {
      this.rig = new SeraphRig();
      this.world.add(this.rig.root);
    }
    for (const c of av.root.children) c.visible = false;
    const root = av.root;
    const fighting = !this.cut && this.darkPhase === 3;
    this.rig.update(dt, {
      x: root.position.x, y: root.position.y, z: root.position.z,
      yaw: fighting ? this.dkYaw : root.rotation.y,
      scale: root.scale.x,
      visible: root.visible,
      act: fighting ? this.godAct : null,
      stagger: fighting && this.stagT > 0,
      enraged: this.dkEnraged,
      look: fighting ? this.player.pos : null,
      cine: this.cut?.kind === 'heavenrise' ? 'rise' : this.cut?.kind === 'goddeath' ? 'death' : null,
      hurt: Math.min(1, this.bossHurtT * 3),
    });

    const fl = this.flail, chain = this.flailChain;
    if (!fl || !chain) return;
    const show = fighting && root.visible;
    fl.visible = chain.visible = show;
    if (!show) return;
    const hand = this.rig.handWorld(new THREE.Vector3());
    if (this.godAct?.kind !== 'flail') {
      // idle weapon swings below the hand with a little lag
      const rest = new THREE.Vector3(hand.x + Math.sin(this.dkYaw - 1.2) * 1.6, Math.max(1, hand.y - 2.6), hand.z + Math.cos(this.dkYaw - 1.2) * 1.6);
      this.placeFlail(fl.position.clone().lerp(rest, Math.min(1, dt * 7)));
    }
    const end = fl.position;
    const sag = Math.max(0, 6 - hand.distanceTo(end)) * 0.35;
    const n = chain.children.length;
    chain.children.forEach((link, i) => {
      const u = (i + 0.5) / n;
      link.position.lerpVectors(hand, end, u);
      link.position.y = Math.max(0.25, link.position.y - Math.sin(u * Math.PI) * sag);
      link.lookAt(end);
      link.rotateY(Math.PI / 2);
      if (i % 2) link.rotateX(Math.PI / 2);
    });
  }

  private removeSFx(i: number) {
    const f = this.sFx[i];
    this.world.remove(f.mesh); f.mesh.geometry.dispose(); (f.mesh.material as THREE.Material).dispose();
    this.sFx.splice(i, 1);
  }

  private clearSeraph() {
    for (let i = this.sFx.length - 1; i >= 0; i--) this.removeSFx(i);
    this.godAct = null; this.stagT = 0;
    if (this.flail) this.flail.visible = false;
    if (this.flailChain) this.flailChain.visible = false;
  }

  private addSFx(kind: SFx['kind'], x: number, y: number, z: number) {
    if (this.pHp <= 0) return;
    const mat = new THREE.MeshBasicMaterial({ color: kind === 'shell' ? '#ffffff' : '#fde047', transparent: true, opacity: 0.3, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending });
    const geo = kind === 'pillar' ? new THREE.CylinderGeometry(1.8, 1.8, 30, 24, 1, true)
      : kind === 'wave' ? new THREE.TorusGeometry(1, 0.06, 6, 64)
      : new THREE.SphereGeometry(1, 24, 16);
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(x, kind === 'pillar' ? 15 : y, z);
    if (kind === 'wave') { mesh.rotation.x = Math.PI / 2; mesh.position.y = 0.4; }
    this.world.add(mesh);
    this.sFx.push({ kind, mesh, x, y, z, t: 0, hit: false });
  }

  private updateSFx(dt: number) {
    const p = this.player;
    for (let i = this.sFx.length - 1; i >= 0; i--) {
      const f = this.sFx[i];
      if (!f) continue;
      f.t += dt;
      const mat = f.mesh.material as THREE.MeshBasicMaterial;
      const dist = Math.hypot(p.pos.x - f.x, p.pos.z - f.z);
      let done = false;
      if (f.kind === 'pillar') {
        // 0.9s warning, then it strikes at EVERY height
        if (f.t < 1.4) { mat.opacity = 0.08 + 0.3 * (f.t / 1.4); }
        else {
          if (mat.color.getHexString() !== 'ffffff') { mat.color.set('#ffffff'); sfx.slam(); this.shake = Math.max(this.shake, 0.3); }
          mat.opacity = Math.max(0, 0.9 - (f.t - 1.4) * 2);
          if (!f.hit && f.t < 1.55 && dist < 1.7 && p.dashT <= 0) { f.hit = true; this.darkHurt(1, p.pos.x - f.x, p.pos.z - f.z); }
          done = f.t > 1.85;
        }
      } else if (f.kind === 'wave') {
        const r = 1 + f.t * 7.5;
        f.mesh.scale.set(r, r, 3);
        mat.opacity = Math.max(0, 0.95 - f.t * 0.35);
        if (!f.hit && Math.abs(dist - r) < 0.45 && p.pos.y < 0.6 && p.dashT <= 0) { f.hit = true; this.darkHurt(1, p.pos.x - f.x, p.pos.z - f.z); }
        done = f.t > 2.2;
      } else {
        const r = 1 + f.t * 9;
        f.mesh.scale.setScalar(r);
        mat.opacity = Math.max(0, 0.35 - f.t * 0.25);
        const d3 = Math.hypot(dist, p.pos.y + 0.9 - f.y);
        if (!f.hit && Math.abs(d3 - r) < 0.5 && p.dashT <= 0) { f.hit = true; this.darkHurt(1, p.pos.x - f.x, p.pos.z - f.z); }
        done = f.t > 1.3;
      }
      // darkHurt can end the fight and clear the list
      if (done && this.sFx[i] === f) this.removeSFx(i);
    }
  }

  private startSeraphAct(forced?: SeraphAct['kind']) {
    const k = this.boss, p = this.player;
    if (!k) return;
    const dist = Math.hypot(p.pos.x - k.pos.x, p.pos.z - k.pos.z);
    const pool: SeraphAct['kind'][] = dist > 13 ? ['leap', 'leap', 'feathers', 'judgment'] : ['combo', 'combo', 'flail', 'leap', 'judgment'];
    if (p.pos.y > 3) pool.push('leap', 'flail', 'feathers');
    const options = pool.filter((m) => m !== this.lastSeraph);
    const kind = forced ?? options[Math.floor(Math.random() * options.length)];
    this.lastSeraph = kind;
    const to = new THREE.Vector3(p.pos.x, p.pos.y, p.pos.z);
    this.godAct = { kind, t: 0, step: 0, n: 0, hit: false, from: k.pos.clone(), to };
    sfx.windup();
    const tips: Record<SeraphAct['kind'], string> = {
      combo: '⚔️ Triple cleave! The third swing is DELAYED',
      leap: '🦅 Skybreaker! He will meet you in the air',
      flail: '⛓️ Halo flail at YOUR height! Dash through or change height',
      feathers: '🪶 Feather storm!',
      judgment: '☀️ Judgment pillars! No height is safe, keep moving',
      scream: '📯 The heavens SCREAM! Dash through the shell',
    };
    this.cb.onEvent({ type: 'feed', text: tips[kind], color: '#fde047' });
  }

  private endSeraphAct(stagger: number) {
    const k = this.boss;
    this.godAct = null;
    this.stagT = stagger;
    this.atkT = this.dkEnraged ? 1 : 1.5;
    if (k) k.bossAtk = stagger > 0 ? 12 : 0;
    if (stagger > 0) this.cb.onEvent({ type: 'feed', text: '💫 He staggers! Dash into him NOW', color: '#4ade80' });
  }

  /** one melee strike, tested in full 3D so being airborne is no protection */
  private seraphStrike(reach: number, vertical: boolean) {
    const k = this.boss, p = this.player, act = this.godAct;
    if (!k || !act) return;
    const fx = Math.sin(this.dkYaw), fz = Math.cos(this.dkYaw);
    const c = new THREE.Vector3(k.pos.x + fx * 2.6, k.pos.y + 2.2, k.pos.z + fz * 2.6);
    this.spawnSlashArc(c.x, c.y, c.z, this.dkYaw, reach + 1, '#fff7cc', vertical, 1);
    sfx.swat();
    if (p.dashT <= 0 && Math.hypot(p.pos.x - c.x, p.pos.y + 0.9 - c.y, p.pos.z - c.z) < reach) this.darkHurt(1, p.pos.x - k.pos.x, p.pos.z - k.pos.z);
  }

  private faceAndTarget(to: THREE.Vector3) {
    const k = this.boss!, p = this.player;
    const x = clamp(p.pos.x, -this.W / 2 + 2, this.W / 2 - 2), z = clamp(p.pos.z, 2, this.L - 2);
    this.dkYaw = Math.atan2(x - k.pos.x, z - k.pos.z);
    const d = Math.hypot(x - k.pos.x, z - k.pos.z) || 1;
    const go = Math.max(0, d - 2.4);
    to.set(k.pos.x + ((x - k.pos.x) / d) * go, Math.max(0, p.pos.y - 1.2), k.pos.z + ((z - k.pos.z) / d) * go);
  }

  private updateSeraphAct(dt: number) {
    const k = this.boss, p = this.player, act = this.godAct;
    if (!k || !act) return;
    this.stalk.set(0, 0);
    const fast = this.dkEnraged ? 1.1 : 1;
    act.t += dt * fast;
    const next = () => { act.step++; act.t = 0; act.from.copy(k.pos); };

    if (act.kind === 'combo') {
      // windup lengths: quick, quicker, then a held fake-out
      const waits = [0.65, 0.5, 0.95];
      if (act.step === 0) {
        k.bossAtk = act.n % 2 ? 9 : 5;
        if (act.t < waits[act.n] - 0.14) this.faceAndTarget(act.to);
        if (act.t >= waits[act.n]) next();
      } else if (act.step === 1) {
        k.bossAtk = act.n % 2 ? 10 : 6;
        const u = Math.min(1, act.t / 0.2);
        // each lunge covers at most 11m
        const dir = new THREE.Vector3().subVectors(act.to, act.from);
        if (dir.length() > 11) dir.setLength(11);
        k.pos.copy(act.from).addScaledVector(dir, u * u * (3 - 2 * u));
        k.pos.y += Math.sin(u * Math.PI) * 0.6;
        if (u >= 1) {
          k.pos.y = Math.max(0, act.from.y + dir.y);
          this.seraphStrike(act.n === 2 ? 4.4 : 3.5, act.n === 2);
          act.n++;
          next();
          if (act.n >= 3) { act.step = 2; } else act.step = 0;
        }
      } else {
        k.pos.y = Math.max(0, k.pos.y - 18 * dt);
        if (k.pos.y <= 0) this.endSeraphAct(2.8);
      }
    } else if (act.kind === 'leap') {
      if (act.step === 0) { // crouch
        k.bossAtk = 8;
        this.faceAndTarget(act.to);
        if (act.t >= 0.45) { next(); this.spawnRing(k.pos.x, 0.15, k.pos.z, '#fde047', 5, 0.4); sfx.launch(); }
      } else if (act.step === 1) { // fly to you, wherever you are
        k.bossAtk = 3;
        const u = Math.min(1, act.t / 0.42);
        k.pos.lerpVectors(act.from, act.to, easeOutCubic(u));
        k.pos.y += Math.sin(u * Math.PI) * 2;
        if (u >= 1) {
          this.seraphStrike(4.6, true);
          next();
          act.to.set(clamp(p.pos.x + p.vel.x * 0.25, -this.W / 2 + 2, this.W / 2 - 2), 0, clamp(p.pos.z + p.vel.z * 0.25, 2, this.L - 2));
          this.addSFx('pillar', act.to.x, 0, act.to.z);
        }
      } else if (act.step === 2) { // hang, then crash down with the pillar
        k.bossAtk = 8;
        if (act.t >= 1.1) next();
      } else {
        k.bossAtk = 11;
        const u = Math.min(1, act.t / 0.28);
        k.pos.lerpVectors(act.from, act.to, u * u);
        if (u >= 1) {
          this.addSFx('wave', k.pos.x, 0, k.pos.z);
          this.spawnBurst(k.pos.x, 0.5, k.pos.z, '#ffffff', 30, 11, 7, 0.7, 12);
          sfx.shock();
          this.shake = Math.max(this.shake, 0.7);
          if (this.dkEnraged && act.n === 0) { act.n = 1; act.step = 0; act.t = 0; act.from.copy(k.pos); }
          else this.endSeraphAct(3);
        }
      }
    } else if (act.kind === 'flail') {
      const reach = 9;
      if (act.step === 0) {
        k.bossAtk = 8;
        if (act.t <= dt * fast * 1.5) {
          // lock the sweep plane to the player's height and show it
          act.to.set(k.pos.x, Math.max(1, p.pos.y + 0.9), k.pos.z);
          this.spawnRing(k.pos.x, act.to.y, k.pos.z, '#f59e0b', reach, 1.2, 0, 0.12);
          this.dkYaw = Math.atan2(p.pos.x - k.pos.x, p.pos.z - k.pos.z);
        }
        const a = this.dkYaw - 2.2;
        this.placeFlail(new THREE.Vector3(k.pos.x + Math.sin(a) * 3, act.to.y, k.pos.z + Math.cos(a) * 3));
        if (act.t >= 1.2) { next(); sfx.swat(); }
      } else {
        k.bossAtk = 2;
        const turns = this.dkEnraged ? 1.5 : 1;
        const dur = turns * 1.3;
        const u = Math.min(1, act.t / dur);
        const spin = u * turns * Math.PI * 2;
        this.dkYaw += dt * fast * 10;
        const r = 3 + (reach - 3) * Math.min(1, u * 4);
        const a = Math.atan2(act.from.x - k.pos.x, act.from.z - k.pos.z) + spin;
        const tip = new THREE.Vector3(k.pos.x + Math.sin(a) * r, act.to.y, k.pos.z + Math.cos(a) * r);
        this.placeFlail(tip);
        if (Math.random() < dt * 40) this.spawnBurst(tip.x, tip.y, tip.z, '#fde68a', 2, 2, 1, 0.35, 1);
        if (p.dashT <= 0 && Math.hypot(p.pos.x - tip.x, p.pos.y + 0.9 - tip.y, p.pos.z - tip.z) < 1.4) this.darkHurt(1, p.pos.x - k.pos.x, p.pos.z - k.pos.z);
        if (u >= 1) this.endSeraphAct(2.6);
      }
    } else if (act.kind === 'feathers') {
      k.bossAtk = 8;
      this.dkYaw = Math.atan2(p.pos.x - k.pos.x, p.pos.z - k.pos.z);
      k.pos.y += (4 - k.pos.y) * Math.min(1, dt * 4);
      const volleys = this.dkEnraged ? 4 : 3;
      if (act.t >= 0.55) {
        act.t = 0.2;
        const hx = k.pos.x, hy = k.pos.y + 4, hz = k.pos.z;
        const dx = p.pos.x + p.vel.x * 0.25 - hx, dy = p.pos.y + 0.9 - hy, dz = p.pos.z + p.vel.z * 0.25 - hz;
        const flat = Math.hypot(dx, dz) || 1, l = Math.hypot(flat, dy);
        const base = Math.atan2(dx, dz);
        for (let i = -2; i <= 2; i++) {
          const a = base + i * 0.17;
          this.dkBolt(hx, hy, hz, Math.sin(a) * (flat / l) * 15, (dy / l) * 15, Math.cos(a) * (flat / l) * 15);
          (this.dShots[this.dShots.length - 1].mesh.material as THREE.MeshBasicMaterial).color.set('#fff3b0');
        }
        sfx.launch();
        act.n++;
        if (act.n >= volleys) this.endSeraphAct(0);
      }
    } else if (act.kind === 'judgment') {
      k.bossAtk = 8;
      const count = this.dkEnraged ? 4 : 3;
      if (act.t >= (act.n ? 0.95 : 0.4)) {
        act.t = 0;
        this.addSFx('pillar', p.pos.x, 0, p.pos.z);
        act.n++;
        // he keeps coming while the sky falls
        if (act.n >= count) this.endSeraphAct(2.2);
      }
    } else {
      k.bossAtk = 8;
      if (act.step === 0 && act.t >= 0.8) {
        next();
        this.addSFx('shell', k.pos.x, k.pos.y + 3, k.pos.z);
        sfx.shock();
        this.shake = 0.8;
      } else if (act.step === 1 && act.t >= 0.9) this.endSeraphAct(0);
    }
  }

  private updateGod(dt: number) {
    const k = this.boss, p = this.player;
    if (!k) return;
    this.godCoreCd = Math.max(0, this.godCoreCd - dt);
    for (const o of this.ascOrbs) {
      o.t += dt;
      o.cd = Math.max(0, o.cd - dt);
      o.mesh.position.y = 1.3 + Math.sin(o.t * 2.4) * 0.25;
      o.mesh.rotation.y += dt * 2;
      (o.mesh.children[0] as THREE.Mesh).scale.setScalar(o.cd > 0 ? 0.55 : 1);
      if (o.cd <= 0 && Math.hypot(p.pos.x - o.x, p.pos.z - o.z) < 1.7 && p.pos.y < 2.6) {
        o.cd = 4;
        p.vel.y = 22; p.onGround = false; p.airDash = true; p.jumps = 1; p.oopT = 0;
        sfx.launch();
        this.dashFx = Math.max(this.dashFx, 0.9);
        this.spawnRing(o.x, 0.15, o.z, '#fde68a', 4.5, 0.45);
      }
    }
    if (!this.dkEnraged && k.hp <= 50) {
      this.dkEnraged = true;
      if (this.godAct) this.endSeraphAct(0);
      this.cb.onEvent({ type: 'banner', text: '📯 HEAVEN\'S WRATH', sub: 'Faster. Longer. He leaps twice.', color: '#fde047' });
      this.startSeraphAct('scream');
    }

    if (this.godAct) this.updateSeraphAct(dt);
    else if (this.stagT > 0) {
      this.stagT -= dt;
      k.pos.y = Math.max(0, k.pos.y - 18 * dt);
      k.bossAtk = this.stagT > 0 ? 12 : 0;
    } else {
      // stalk the player on foot, accelerating and braking smoothly
      const dx = p.pos.x - k.pos.x, dz = p.pos.z - k.pos.z, d = Math.hypot(dx, dz) || 1;
      this.dkYaw = Math.atan2(dx, dz);
      const sp = clamp((d - 4) * 3, 0, this.dkEnraged ? 9 : 7);
      const ease = Math.min(1, dt * 5);
      this.stalk.x += ((dx / d) * sp - this.stalk.x) * ease;
      this.stalk.y += ((dz / d) * sp - this.stalk.y) * ease;
      k.pos.x += this.stalk.x * dt;
      k.pos.z += this.stalk.y * dt;
      k.pos.y = Math.max(0, k.pos.y - Math.max(4, k.pos.y * 4) * dt);
      this.atkT -= dt;
      if (this.atkT <= 0) this.startSeraphAct();
    }
    k.pos.x = clamp(k.pos.x, -this.W / 2 + 2, this.W / 2 - 2);
    k.pos.z = clamp(k.pos.z, 2, this.L - 2);
    k.vel.set(0, 0, 0);

    this.updateSFx(dt);
  }

  private updateGodHit() {
    if (this.darkPhase !== 3 || !this.boss) return;
    const k = this.boss, p = this.player;
    const dx = p.pos.x - k.pos.x, dz = p.pos.z - k.pos.z;
    const rise = p.pos.y + 0.9 - k.pos.y;
    const fast = Math.hypot(p.vel.x, p.vel.z) > 13;
    if (this.godCoreCd > 0 || Math.hypot(dx, dz) > 2.4 || rise < 0 || rise > 6.5 || !(p.dashT > 0 || p.oopT > 0 || fast)) return;
    const open = this.stagT > 0 && !this.godAct;
    this.godCoreCd = open ? 0.5 : 0.8;
    this.pInvuln = Math.max(this.pInvuln, 0.5);
    this.hitStopT = Math.max(this.hitStopT, open ? 0.1 : 0.04);
    this.shake = Math.max(this.shake, open ? 0.45 : 0.2);
    p.dashT = 0; p.oopT = 0;
    const d = Math.hypot(dx, dz) || 1;
    p.vel.x = (dx / d) * 11; p.vel.z = (dz / d) * 11; p.vel.y = 7;
    p.onGround = false; p.airDash = true;
    this.spawnBurst(k.pos.x, k.pos.y + 3, k.pos.z, '#fef08a', open ? 26 : 10, 9, 5, 0.6, 8);
    sfx.dunk();
    if (open) p.dashCd = 0; // dash refunds so you can combo him
    this.dkDamage(open ? 16 : 6);
  }

  private updateDarkHazards(dt: number) {
    const p = this.player;
    const k = this.boss;
    if (k && this.darkPhase === 1 && k.bossAtkT > 0) {
      k.bossAtkT -= dt;
      if (k.bossAtkT <= 0) k.bossAtk = this.heartState === 'open' || this.heartState === 'emerge' ? 13 : 0;
    }

    // 3D slash arcs fade & expand
    for (let i = this.dSlashes.length - 1; i >= 0; i--) {
      const sl = this.dSlashes[i];
      sl.t += dt;
      const u = sl.t / sl.max;
      sl.mesh.scale.setScalar(1 + u * 0.28);
      sl.mat.opacity = Math.max(0, (1 - u) * 0.9);
      if (u >= 1) { this.world.remove(sl.mesh); sl.mesh.geometry.dispose(); sl.mat.dispose(); this.dSlashes.splice(i, 1); }
    }

    // Crescent scythe blades
    for (let i = this.dCrescents.length - 1; i >= 0; i--) {
      const c = this.dCrescents[i];
      c.t += dt;
      c.pos.addScaledVector(c.vel, dt);
      c.mesh.position.copy(c.pos);
      c.mesh.rotation.y += dt * 16;
      if (Math.random() < dt * 28) this.spawnBurst(c.pos.x, c.pos.y, c.pos.z, c.low ? '#f43f5e' : '#c084fc', 1, 1.8, 0.8, 0.3, 0);
      const dx = p.pos.x - c.pos.x, dz = p.pos.z - c.pos.z;
      let dead = c.t > 4.2 || Math.abs(c.pos.x) > this.W / 2 + 4 || c.pos.z > this.L + 12 || c.pos.z < -12;
      const hitY = c.low ? p.pos.y < 1.25 : Math.abs(p.pos.y + 0.9 - c.pos.y) < 1.15;
      if (!dead && Math.hypot(dx, dz) < 1.35 && hitY) {
        this.darkHurt(1, dx, dz);
        dead = true;
        this.spawnBurst(c.pos.x, c.pos.y, c.pos.z, '#fda4af', 14, 6, 4, 0.45, 8);
      }
      if (dead) { this.world.remove(c.mesh); this.dCrescents.splice(i, 1); }
    }

    // Soul-chain tether (dash to snap!)
    for (let i = this.dChains.length - 1; i >= 0; i--) {
      const ch = this.dChains[i];
      ch.t += dt;
      const a0 = new THREE.Vector3(k ? k.pos.x - 0.6 : 0, k ? k.pos.y + 2.2 : 14, k ? k.pos.z : this.L - 8);
      const b0 = new THREE.Vector3(p.pos.x, p.pos.y + 0.95, p.pos.z);
      const dir = new THREE.Vector3().subVectors(b0, a0);
      const len = dir.length();
      ch.mesh.position.copy(a0).addScaledVector(dir, 0.5);
      ch.mesh.scale.set(1, len, 1);
      ch.mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.clone().normalize());
      ch.mat.opacity = 0.55 + 0.35 * Math.sin(this.clock * 28);
      if (len > 1) {
        p.vel.x -= (dir.x / len) * 4.4 * dt;
        p.vel.z -= (dir.z / len) * 4.4 * dt;
      }
      if (Math.random() < dt * 22) {
        const u = Math.random();
        this.spawnBurst(lerp(a0.x, b0.x, u), lerp(a0.y, b0.y, u), lerp(a0.z, b0.z, u), '#e879f9', 1, 2, 2, 0.3, 2);
      }
      if ((ch.t > 0.15 && p.dashT > 0.05) || len > 36) {
        sfx.chainSnap();
        for (let m = 1; m <= 4; m++) {
          const u = m / 5;
          this.spawnBurst(lerp(a0.x, b0.x, u), lerp(a0.y, b0.y, u), lerp(a0.z, b0.z, u), '#f0abfc', 6, 5, 3, 0.4, 6);
        }
        this.cb.onEvent({ type: 'feed', text: '⛓️✨ Soul-chain snapped!', color: '#f0abfc' });
        this.world.remove(ch.mesh); ch.mesh.geometry.dispose(); ch.mat.dispose();
        this.dChains.splice(i, 1);
        continue;
      }
      if (ch.t >= ch.dur) {
        if (k) { k.bossAtk = 6; k.bossAtkT = 0.45; }
        sfx.impulse(true);
        const pullX = (a0.x - b0.x) / (len || 1), pullZ = (a0.z - b0.z) / (len || 1);
        this.darkHurt(1, pullX, pullZ);
        p.vel.x = pullX * 16; p.vel.z = pullZ * 16; p.vel.y = 5; p.onGround = false;
        this.world.remove(ch.mesh); ch.mesh.geometry.dispose(); ch.mat.dispose();
        this.dChains.splice(i, 1);
      }
    }

    // Conjured Halo Orbs orbiting then firing sequentially
    for (let i = this.dHaloOrbs.length - 1; i >= 0; i--) {
      const ho = this.dHaloOrbs[i];
      ho.t += dt;
      ho.ang += dt * 3.8;
      const hx = (k ? k.pos.x : 0) + Math.cos(ho.ang) * 3.6;
      const hy = (k ? k.pos.y : 13) + 4.2 + Math.sin(ho.ang * 2) * 0.35;
      const hz = (k ? k.pos.z : this.L - 8) + Math.sin(ho.ang) * 2.2;
      ho.mesh.position.set(hx, hy, hz);
      ho.mesh.rotation.y += dt * 6;
      if (ho.t >= ho.fireAt) {
        const tx = p.pos.x + p.vel.x * 0.3 - hx;
        const ty = p.pos.y + 0.9 - hy;
        const tz = p.pos.z + p.vel.z * 0.3 - hz;
        const l = Math.hypot(tx, ty, tz) || 1;
        this.dkBolt(hx, hy, hz, (tx / l) * 21, (ty / l) * 21, (tz / l) * 21);
        this.spawnBurst(hx, hy, hz, '#fde047', 8, 4, 3, 0.35, 2);
        sfx.launch();
        this.world.remove(ho.mesh);
        this.dHaloOrbs.splice(i, 1);
      }
    }

    // shadow bolts (aimed at where you were)
    for (let i = this.dShots.length - 1; i >= 0; i--) {
      const s = this.dShots[i];
      s.t += dt;
      s.pos.addScaledVector(s.vel, dt);
      s.mesh.position.copy(s.pos);
      if (Math.random() < dt * 30) this.spawnBurst(s.pos.x, s.pos.y, s.pos.z, this.darkPhase === 3 ? '#fde68a' : '#c084fc', 1, 1.2, 0.8, 0.35, 0);
      const dx = p.pos.x - s.pos.x, dy = p.pos.y + 0.9 - s.pos.y, dz = p.pos.z - s.pos.z;
      let dead = s.t > 4.5 || s.pos.y < -0.5 || Math.abs(s.pos.x) > this.W / 2 + 4 || s.pos.z > this.L + 12 || s.pos.z < -12;
      if (!dead && Math.hypot(dx, dy, dz) < 0.95) {
        this.darkHurt(1, dx, dz); // push = bolt -> player
        dead = true;
        this.spawnBurst(s.pos.x, s.pos.y, s.pos.z, '#e9d5ff', 12, 6, 4, 0.5, 8);
      }
      if (dead) { this.world.remove(s.mesh); s.mesh.geometry.dispose(); (s.mesh.material as THREE.Material).dispose(); this.dShots.splice(i, 1); }
    }

    // void beams: telegraph, then fire
    for (let i = this.dBeams.length - 1; i >= 0; i--) {
      const b = this.dBeams[i];
      b.t += dt;
      if (b.phase === 'tele') {
        const u = Math.min(1, b.t / 1.1);
        b.mat.opacity = 0.12 + 0.5 * u;
        b.mesh.scale.x = b.mesh.scale.z = 0.4 + 0.6 * u;
        if (b.t >= 1.1) {
          b.phase = 'fire'; b.t = 0;
          b.mat.color.set('#ffffff'); b.mat.opacity = 0.95;
          b.mesh.scale.x = b.mesh.scale.z = 1;
          sfx.shock();
          this.shake = Math.max(this.shake, 0.4);
        }
      } else {
        if (!b.hit && p.pos.y < 2.4) {
          const d = distToSeg2(p.pos.x, p.pos.z, b.a.x, b.a.z, b.b.x, b.b.z);
          if (d < 1.2) { b.hit = true; this.darkHurt(2, p.pos.x - b.a.x, p.pos.z - b.a.z); }
        }
        b.mat.opacity = Math.max(0, 0.95 - b.t * 2);
        if (b.t > 0.5) { this.world.remove(b.mesh); b.mesh.geometry.dispose(); b.mat.dispose(); this.dBeams.splice(i, 1); }
      }
    }

    // telegraphed ground zones (rain, meteors, earthshatter)
    for (let i = this.dZones.length - 1; i >= 0; i--) {
      const z = this.dZones[i];
      z.t += dt;
      if (z.t < 0) continue;
      z.mesh.visible = true;
      if (z.drop) z.drop.visible = true;
      const u = Math.min(1, z.t / z.dur);
      (z.mesh.material as THREE.MeshBasicMaterial).opacity = 0.2 + 0.55 * u * u;
      z.mesh.scale.setScalar(1 + (1 - u) * 0.15);
      if (z.drop) { z.drop.position.y = lerp(24, 0.9, u * u); z.drop.rotation.y += dt * 4; }
      if (z.t >= z.dur && !z.fired) {
        z.fired = true;
        const dist = Math.hypot(p.pos.x - z.x, p.pos.z - z.z);
        if (z.kind === 'stomp') {
          this.shake = Math.max(this.shake, 0.6);
          this.spawnRing(z.x, 0.1, z.z, '#ef4444', z.r, 0.6, 0, 0.45);
          this.spawnBurst(z.x, 0.3, z.z, '#fb923c', 26, 10, 6, 0.7, 14);
          sfx.slam();
          if (dist < z.r && p.pos.y < 1.2) this.darkHurt(2, p.pos.x - z.x, p.pos.z - z.z);
        } else {
          this.spawnBurst(z.x, 0.5, z.z, z.kind === 'meteor' ? '#fb923c' : '#f43f5e', 16, 7, 4, 0.5, 10);
          if (z.kind === 'meteor') { this.spawnRing(z.x, 0.1, z.z, '#fb923c', z.r + 1, 0.45, 0, 0.35); sfx.slam(); }
          if (dist < z.r && p.pos.y < 2.2) this.darkHurt(1, p.pos.x - z.x, p.pos.z - z.z);
        }
      }
      if (z.fired && z.t >= z.dur + 0.25) {
        this.world.remove(z.mesh); z.mesh.geometry.dispose(); (z.mesh.material as THREE.Material).dispose();
        if (z.drop) this.world.remove(z.drop);
        this.dZones.splice(i, 1);
      }
    }

    // gravity wells: pull, then detonate
    for (let i = this.dWells.length - 1; i >= 0; i--) {
      const w = this.dWells[i];
      w.t += dt;
      w.mesh.rotation.y += dt * 3;
      const dx = w.x - p.pos.x, dz = w.z - p.pos.z;
      const d = Math.hypot(dx, dz) || 1;
      if (w.t < w.dur) {
        if (d > 0.6) { p.vel.x += (dx / d) * 8 * dt; p.vel.z += (dz / d) * 8 * dt; }
        if (Math.random() < dt * 20) this.spawnBurst(w.x + rand(-2.4, 2.4), 0.3, w.z + rand(-2.4, 2.4), '#c084fc', 2, 2, 3, 0.5, 2);
      } else {
        this.spawnRing(w.x, 0.2, w.z, '#a855f7', 6, 0.5, 0, 0.4);
        this.spawnBurst(w.x, 0.5, w.z, '#c084fc', 30, 12, 7, 0.7, 10);
        sfx.shock();
        this.shake = Math.max(this.shake, 0.6);
        if (d < 3.4 && p.pos.y < 2.2) this.darkHurt(1, p.pos.x - w.x, p.pos.z - w.z);
        p.vel.x = (p.pos.x - w.x) / d * 14; p.vel.z = (p.pos.z - w.z) / d * 14;
        this.world.remove(w.mesh);
        this.dWells.splice(i, 1);
      }
    }

    // sweeping lasers: jump over them
    for (let i = this.dLasers.length - 1; i >= 0; i--) {
      const l = this.dLasers[i];
      l.t += dt;
      l.hitT = Math.max(0, l.hitT - dt);
      l.ang += l.rate * dt;
      l.mesh.rotation.y = -l.ang;
      const rx = p.pos.x - l.cx, rz = p.pos.z - l.cz;
      const cs = Math.cos(l.ang), sn = Math.sin(l.ang);
      const along = rx * cs + rz * sn;
      const perp = -rx * sn + rz * cs;
      if (l.hitT <= 0 && l.t > 0.3 && Math.abs(perp) < 0.75 && Math.abs(along) < this.W * 0.55 && p.pos.y < 1.9) {
        l.hitT = 0.7;
        const s = perp >= 0 ? 1 : -1;
        this.darkHurt(1, -sn * s, cs * s);
      }
      if (l.t >= l.dur) { this.world.remove(l.mesh); l.mesh.geometry.dispose(); (l.mesh.material as THREE.Material).dispose(); this.dLasers.splice(i, 1); }
    }
  }

  // ---- minions (shades): cannot be damaged, only avoided ----
  private createMinion(x: number, y: number, z: number) {
    const m = this.makeEnt('Shade', false, '#4c1d95');
    m.isMinion = true; m.minionT = this.darkPhase === 2 ? 10 : 12.5; m.chaser = true;
    m.pos.set(x, y, z);
    if (m.avatar) { setChaserLook(m.avatar, true); m.avatar.root.scale.setScalar(0.95); }
    this.ents.push(m);
    this.spawnBurst(x, y + 1, z, '#a855f7', 22, 7, 5, 0.6, 6);
    this.spawnRing(x, 0.1, z, '#a855f7', 3, 0.5, 0, 0.3);
    sfx.invis();
  }

  private killMinion(e: Ent) {
    e.dead = true; e.out = true;
    this.spawnBurst(e.pos.x, e.pos.y + 0.9, e.pos.z, '#c084fc', 16, 6, 4, 0.6, 8);
    if (e.avatar) this.world.remove(e.avatar.root);
  }

  private thinkMinion(e: Ent, dt: number) {
    if (e.stunT > 0) { this.setWish(e, 0, 0, 0); return; }
    const p = this.player;
    const lead = 0.35;
    const ax = p.pos.x + p.vel.x * lead - e.pos.x, az = p.pos.z + p.vel.z * lead - e.pos.z;
    const l = Math.hypot(ax, az) || 1;
    const av = this.avoidance(e, ax / l, az / l);
    this.setWish(e, ax / l + av.ax, az / l + av.az, 0.95);
    if (e.onGround && this.lowObstacleAhead(e, 0.9)) this.doJump(e);
    const dx = p.pos.x - e.pos.x, dz = p.pos.z - e.pos.z, d = Math.hypot(dx, dz);
    e.reactT -= dt;
    if (e.dashCd <= 0 && d > 3.2 && d < 8 && e.reactT <= 0 && Math.random() < dt * 1.5) {
      this.startDash(e, dx, dz, 0.9, 2.6);
      e.reactT = 0.6;
    }
  }

  private updateDarkMinions(dt: number) {
    const p = this.player;
    for (let i = this.dSpawnQ.length - 1; i >= 0; i--) {
      const q = this.dSpawnQ[i];
      q.t -= dt;
      if (q.t <= 0) { this.dSpawnQ.splice(i, 1); this.createMinion(q.x, 9, q.z); }
    }
    for (const e of this.ents) {
      if (!e.isMinion || e.dead) continue;
      e.minionT -= dt;
      if (e.minionT <= 0) { this.killMinion(e); continue; }
      const dx = p.pos.x - e.pos.x, dz = p.pos.z - e.pos.z, dy = p.pos.y - e.pos.y;
      if (Math.hypot(dx, dz) < 1.1 && Math.abs(dy) < 1.7) this.darkHurt(1, dx, dz); // push = shade -> player
    }
    this.ents = this.ents.filter((e) => !e.dead);
  }

  // ---- phase 2: the giant ----
  private startPhase2() {
    const k = this.boss;
    if (!k) return;
    this.cut = { kind: 'phase2', stage: 0, t: 0 };
    this.heartState = 'hidden'; this.heartT = 1e9;
    if (this.heartG) this.heartG.visible = false;
    this.clearDarkHazards();
    this.godAct = null; this.godCoreCd = 0;
    if (this.godCore) this.godCore.visible = false;
    if (this.heavenG) this.heavenG.visible = false;
    this.heaven = 0;
    // Banish all Phase 1 shades so Phase 2 starts as a clean duel with the Giant!
    for (const e of this.ents) if (e.isMinion && !e.dead) this.killMinion(e);
    // Restore +2 HP (or back to full health if missing < 2)
    const beforeHp = this.pHp;
    this.pHp = Math.min(this.pMaxHp, this.pHp + 2);
    const healed = this.pHp - beforeHp;
    sfx.heal();
    this.spawnRing(this.player.pos.x, this.player.pos.y + 0.1, this.player.pos.z, '#4ade80', 5.0, 0.55, 0, 0.35);
    this.spawnBurst(this.player.pos.x, this.player.pos.y + 0.9, this.player.pos.z, '#4ade80', 22, 6, 5, 0.65, 4);
    this.cb.onEvent({
      type: 'feed',
      text: healed > 0 ? `❤️ +${healed} HP restored for Phase 2! (${this.pHp}/${this.pMaxHp})` : `❤️ Full HP! Ready for Phase 2 (${this.pHp}/${this.pMaxHp})`,
      color: '#4ade80',
    });
    this.timeScale = 0.3; this.hitStopT = 0.2; this.shake = 0.8;
    k.bossAtk = 0; k.stunT = 0;
    sfx.shock();
    this.spawnRing(k.pos.x, 0.2, k.pos.z, '#f43f5e', 18, 1.0, 0, 0.5);
    this.cutBanner('💢 THE KING IS NOT DEAD', 'He tears free of the throne...', '#f43f5e');
  }

  private startDarkDeath() {
    this.cut = { kind: 'darkdeath', stage: 0, t: 0 };
    this.clearDarkHazards();
    this.heartState = 'hidden';
    if (this.heartG) this.heartG.visible = false;
    this.timeScale = 0.25; this.hitStopT = 0.25; this.shake = 0.9;
    sfx.impulse(true);
    this.cutBanner('💀 THE KING IS BREAKING...', '', '#fde047');
  }

  private startDarkFail() {
    this.darkWon = false;
    this.cut = { kind: 'darkfail', stage: 0, t: 0 };
    this.clearDarkHazards();
    this.timeScale = 0.35; this.hitStopT = 0.15; this.shake = 0.6;
    sfx.impulse(false);
    this.cutBanner('💀 THE DARK HUSS KING PREVAILS', 'The darkness claims you...', '#ef4444');
  }

  // ---- per-frame dark update (only while fighting) ----
  private updateDark(dt: number) {
    const k = this.boss;
    if (!k) return;
    if (this.stairMode) return;
    this.pInvuln = Math.max(0, this.pInvuln - dt);
    this.heartCd = Math.max(0, this.heartCd - dt);
    this.bodyCd = Math.max(0, this.bodyCd - dt);
    this.dkFlinch = Math.max(0, this.dkFlinch - dt);

    if (this.coinList.length > 0 && this.coinList.every((c) => c.taken)) {
      this.darkCoinT += dt;
      if (this.darkCoinT >= 14) { this.darkCoinT = 0; this.spawnCoins(); }
    }

    if (this.darkPhase === 1) {
      const hover = k.bossAtk === 8 ? 14.2 : 13 + Math.sin(this.clock * 1.5) * 0.28;
      k.pos.set(Math.sin(this.clock * 0.7) * 0.35, hover, this.L - 8);
      this.updateHeart(dt);
      this.atkT -= dt;
      if (this.atkT <= 0) { this.atkT = 2.28; this.darkAttack(); }
    } else if (this.darkPhase === 2) {
      this.updatePhase2Giant(dt);
      this.updateBodyHit();
    } else {
      this.updateGod(dt);
      this.updateGodHit();
    }
    this.updateDarkHazards(dt);
    this.updateDarkMinions(dt);
  }

  // ---- animation of the King's body ----
  private animateDarkKing(e: Ent, dt: number) {
    const av = e.avatar;
    if (!av) return;
    const sp = this.darkPhase === 2 ? Math.hypot(e.vel.x, e.vel.z) : 0;
    if (!this.cut) {
      av.root.position.copy(e.pos);
      const sc = this.darkPhase === 1 ? 2.6 : this.darkPhase === 3 ? 3.4 : 4.2;
      const pulse = this.bossHurtT > 0 ? 1 + Math.sin(this.bossHurtT * 30) * 0.04 : 1;
      av.root.scale.setScalar(sc * pulse);
      let ry = this.darkPhase !== 1 ? this.dkYaw : Math.atan2(this.player.pos.x - e.pos.x, this.player.pos.z - e.pos.z);
      // Phase 2 swats: the whole body twists so the raised taloned claw physically sweeps through space!
      const act = this.dkAct;
      if (act && (act.kind === 'swatR' || act.kind === 'swatL')) {
        const sign = act.kind === 'swatR' ? -1 : 1;
        if (act.stage === 'windup') ry += -sign * 0.85 * easeOutCubic(Math.min(1, act.t / 0.52));
        else if (act.stage === 'swing') ry += lerp(-sign * 0.85, sign * 0.95, easeOutCubic(Math.min(1, act.t / 0.26)));
        else ry += sign * 0.95 * Math.max(0, 1 - act.t / 0.52);
      }
      av.root.rotation.y = ry;
    }
    const hu = Math.min(1, this.bossHurtT * 3);
    av.suitMat.emissive.setRGB(hu * 0.9, hu * 0.1, hu * 0.2);
    av.suitMat.emissiveIntensity = hu + (this.dkEnraged ? 0.18 + Math.sin(this.clock * 8) * 0.08 : 0);
    this.bossHurtT = Math.max(0, this.bossHurtT - dt);
    av.visorMat.emissiveIntensity = 1.8 + Math.sin(this.clock * 4) * 0.5 + (e.bossAtk ? 1.4 : 0);
    animateAvatar(av, {
      phase: this.darkPhase === 2 && sp > 0.5 ? this.dkStep : this.clock * 2.2,
      speed01: Math.min(1, sp / 6.2),
      airborne: false, vy: 0,
      dashing: this.dkAct?.kind === 'lunge' && this.dkAct.stage === 'swing',
      lean: sp > 0.5 ? 0.45 : 0,
      land: 0, out: false,
      bossAtk: e.bossAtk, enraged: this.darkPhase === 2,
    }, dt);
    if (this.darkPhase === 3 && this.stagT > 0 && !this.godAct && !this.cut) av.body.rotation.x += 0.55;
    if (this.dkFlinch > 0) {
      av.body.rotation.x -= Math.sin((this.dkFlinch / 0.38) * Math.PI) * 0.34;
    }
    if (this.wingL && this.wingR) {
      const flap = Math.sin(this.clock * 7.5) * 0.38;
      this.wingL.rotation.z = 0.35 + flap;
      this.wingR.rotation.z = -0.35 - flap;
      if (this.scytheG) this.scytheG.rotation.y = this.clock * 1.2;
    }
    if (this.haloG) this.haloG.rotation.z = this.clock * 2;
    if (this.godForm) this.syncSeraph(e, dt);
    if (this.dkEnraged && !this.cut && Math.random() < dt * 10) {
      this.spawnBurst(e.pos.x + rand(-1.5, 1.5), e.pos.y + rand(1, 5.5), e.pos.z + rand(-1.5, 1.5), '#f43f5e', 1, 2.5, 3, 0.35, 2);
    }
  }

  private startHeavenRise() {
    this.cut = { kind: 'heavenrise', stage: 0, t: 0 };
    this.timeScale = 0.5;
  }

  private cutHeavenRise(c: DCut, st: number, k: Ent) {
    const cz = this.L * 0.5, t = c.t;
    const f = (c.flags ||= {});
    if (!f.a) {
      f.a = true;
      this.applyGodForm(k);
      this.heaven = 0;
      if (this.heavenG) this.heavenG.visible = true;
      k.pos.set(0, -2.5, cz);
      if (k.avatar) { k.avatar.root.visible = true; k.avatar.root.scale.setScalar(3.4); k.avatar.root.position.copy(k.pos); }
      this.spawnRing(0, 0.2, cz, '#ffffff', 10, 0.8, 0, 0.4);
      this.cutBanner('🌅 HEAVEN DESCENDS', 'Something rises from the light...', '#fef3c7');
      sfx.champion(); this.cineBeat('#ffffff', 1, 20, 0.6);
    }
    if (t < 2.4) {
      const u = easeOutCubic(Math.min(1, t / 2.4));
      this.heaven = u;
      k.pos.y = lerp(-2.5, 9.5, u);
      k.pos.x = Math.sin(t * 0.8) * 1.2;
      k.pos.z = cz;
      if (k.avatar) k.avatar.root.position.copy(k.pos);
      k.bossAtk = 8;
      if (Math.random() < st * 26) this.spawnBurst(k.pos.x + rand(-3, 3), k.pos.y - rand(0, 3), k.pos.z + rand(-3, 3), Math.random() < 0.6 ? '#fef3c7' : '#ffffff', 3, 5, 6, 0.8, 3);
      if (Math.random() < st * 3) this.spawnBeam(new THREE.Vector3(k.pos.x, k.pos.y + 2, k.pos.z), new THREE.Vector3(k.pos.x + rand(-8, 8), 60, k.pos.z + rand(-8, 8)), '#fef3c7', 0.8, 0.2);
      this.setCut(new THREE.Vector3(Math.cos(t * 0.55) * 13, 5 + t * 0.7, cz + Math.sin(t * 0.55) * 13), new THREE.Vector3(0, k.pos.y, cz));
    } else if (t < 3.6) {
      if (!f.b) {
        f.b = true;
        k.bossAtk = 0;
        this.spawnRing(k.pos.x, k.pos.y, cz, '#fde047', 14, 0.8, 0, 0.4);
        this.cutBanner('👼 THE HUSS GOD', 'His attacks reach the sky. Punish him when he staggers.', '#fde047');
        sfx.impulse(true);
        this.shake = 0.5; this.cineBeat('#fde047', 0.8, 28, 1); for (let i = 0; i < 6; i++) this.spawnBolt(new THREE.Vector3(rand(-20, 20), 55, cz + rand(-20, 20)), new THREE.Vector3(k.pos.x, k.pos.y + 3, cz), '#fff7cc', 0.5, 0.18);
      }
      this.setCut(new THREE.Vector3(0, 7, cz - 15), new THREE.Vector3(0, k.pos.y, cz));
    } else {
      this.markCutSeen('heavenrise');
      this.darkPhase = 3;
      this.heaven = 1;
      k.hp = 100; k.bossAtk = 0; k.vel.set(0, 0, 0);
      if (k.avatar) k.avatar.root.scale.setScalar(3.4);
      this.godAct = null; this.godCoreCd = 0; this.dkEnraged = false;
      this.beginSeraph();
      this.pHp = this.pMaxHp; this.pInvuln = 1.6;
      sfx.heal();
      this.spawnRing(this.player.pos.x, 0.2, this.player.pos.z, '#4ade80', 5, 0.6);
      this.spawnBurst(this.player.pos.x, 1, this.player.pos.z, '#4ade80', 18, 6, 5, 0.6, 4);
      this.cb.onEvent({ type: 'feed', text: '❤️ Fully healed! Survive his combos, then dash into him when he staggers', color: '#4ade80' });
      this.cut = null; this.cutCam = null; this.timeScale = 1;
      this.atkT = 2.0; this.godAng = Math.random() * Math.PI * 2;
      this.cutBanner('⚔️ PHASE 3: HUSS GOD', 'Dash into him when he staggers!', '#fde047');
    }
  }

  private startGodDeath() {
    this.cut = { kind: 'goddeath', stage: 0, t: 0 };
    this.clearDarkHazards();
    this.godAct = null;
    if (this.godCore) this.godCore.visible = false;
    for (const o of this.ascOrbs) this.world.remove(o.mesh);
    this.ascOrbs = [];
    this.timeScale = 0.3; this.hitStopT = 0.2; this.shake = 0.8;
    sfx.impulse(true);
    this.cutBanner('👼 THE HUSS GOD FALLS...', '', '#fde047');
  }

  private cutGodDeath(c: DCut, st: number, k: Ent) {
    const cz = this.L * 0.5, t = c.t;
    const f = (c.flags ||= {});
    if (t < 1.6) {
      if (!f.a) { f.a = true; k.bossAtk = 12; this.cutBanner('👼 THE HUSS GOD FALLS...', '', '#fde047'); this.cineBeat('#ffffff', 0.6, 18, 0.7); }
      k.pos.x += Math.sin(t * 34) * 0.05;
      if (k.avatar) k.avatar.root.position.copy(k.pos);
      if (Math.random() < st * 18) this.spawnBurst(k.pos.x + rand(-2, 2), k.pos.y + rand(-1, 2), k.pos.z + rand(-2, 2), Math.random() < 0.6 ? '#ffffff' : '#fde047', 3, 5, 4, 0.7, 5);
      if (Math.random() < st * 3) this.spawnBeam(new THREE.Vector3(k.pos.x, k.pos.y + 2, k.pos.z), new THREE.Vector3(k.pos.x + rand(-6, 6), 50, k.pos.z + rand(-6, 6)), '#fef3c7', 0.5, 0.12);
      this.setCut(new THREE.Vector3(0, 6, cz - 14), new THREE.Vector3(0, k.pos.y, k.pos.z));
    } else if (t < 3.2) {
      if (f.sy0 === undefined) { f.sy0 = k.pos.y; f.sx0 = k.pos.x; f.sz0 = k.pos.z; }
      const u = (t - 1.6) / 1.6;
      k.pos.set(lerp(f.sx0, 0, u), lerp(f.sy0, 4, easeInCubic(u)), lerp(f.sz0, cz, u));
      if (k.avatar) k.avatar.root.position.copy(k.pos);
      k.bossAtk = 11;
      if (Math.random() < st * 20) this.spawnBurst(k.pos.x, k.pos.y, k.pos.z, '#ffffff', 2, 4, 2, 0.6, 3);
      this.setCut(new THREE.Vector3(Math.cos(t * 1.6) * 12, 5, cz + Math.sin(t * 1.6) * 12), new THREE.Vector3(0, k.pos.y, cz));
    } else if (t < 4.2) {
      if (!f.c) {
        f.c = true;
        k.pos.set(0, 9.5, cz); k.bossAtk = 12;
        if (k.avatar) { k.avatar.root.position.copy(k.pos); k.avatar.root.rotation.z = 0.15; }
        this.spawnRing(0, 0.2, cz, '#ffffff', 22, 1.1, 0, 0.5);
        this.spawnRing(0, 0.2, cz, '#fde047', 15, 0.9, 0.1, 0.4);
        this.spawnBurst(0, 2, cz, '#fde047', 50, 12, 8, 1.0, 8);
        this.spawnBurst(0, 2, cz, '#ffffff', 30, 9, 6, 0.9, 6);
        sfx.slam(); sfx.shock();
        this.shake = 1; this.hitStopT = 0.15; this.cineBeat('#ffffff', 0.9, 28, 1.4);
        if (this.scytheG) this.scytheG.visible = false;
        const fallen = new THREE.Group();
        const staff = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 3.2, 8), new THREE.MeshStandardMaterial({ color: '#92400e', roughness: 0.7 }));
        const blade = new THREE.Mesh(new THREE.TorusGeometry(0.9, 0.07, 8, 24, Math.PI * 0.75), new THREE.MeshStandardMaterial({ color: '#e7e5e4', emissive: '#fef3c7', emissiveIntensity: 0.7, metalness: 0.8, roughness: 0.25 }));
        blade.position.set(0, 0.2, 1.3); blade.rotation.x = 0.5;
        fallen.add(staff, blade);
        fallen.position.set(2.6, 1.4, cz + 0.6);
        fallen.rotation.set(0.5, 0.4, 0.35);
        this.world.add(fallen);
        const cr = new THREE.Group();
        const gold = new THREE.MeshStandardMaterial({ color: '#fde047', emissive: '#b45309', emissiveIntensity: 0.8, metalness: 0.8, roughness: 0.3 });
        cr.add(new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.45, 0.22, 12, 1, true), gold));
        for (let kk = 0; kk < 5; kk++) {
          const a = (kk / 5) * Math.PI * 2;
          const sp = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.36, 5), gold);
          sp.position.set(Math.cos(a) * 0.4, 0.24, Math.sin(a) * 0.4);
          cr.add(sp);
        }
        cr.position.set(-2.4, 0.25, cz - 0.8);
        cr.rotation.z = 0.5;
        this.world.add(cr);
        this.cutBanner('👼 THE HUSS GOD IS SLAIN', 'Light returns to the valley...', '#fde047');
      }
      this.setCut(new THREE.Vector3(0, 4.5, cz - 15), new THREE.Vector3(0, 6, cz));
    } else if (t < 6.2) {
      if (!f.d) { f.d = true; sfx.champion(); this.cineBeat('#fde047', 0.5, 14, 0.4); }
      const u = (t - 4.2) / 2;
      if (k.avatar) {
        k.avatar.root.visible = true;
        k.avatar.root.position.set(0, 9.5 + u * 6, cz);
        k.avatar.root.scale.setScalar(Math.max(0.01, 3.4 * (1 - u)));
        k.avatar.root.rotation.y += st * 10;
      }
      if (Math.random() < st * 50) this.spawnBurst(rand(-3, 3), rand(8, 16), cz + rand(-3, 3), Math.random() < 0.6 ? '#ffffff' : '#fde047', 3, 7, 5, 0.9, 4);
      if (t > 5.6 && !f.e) {
        f.e = true;
        this.spawnBeam(new THREE.Vector3(0, 0, cz), new THREE.Vector3(0, 70, cz), '#fef3c7', 2.0, 1.8);
        this.spawnRing(0, 0.3, cz, '#ffffff', 30, 1.2, 0, 0.5);
        sfx.champion(); this.cineBeat('#ffffff', 1, 30, 1);
        if (k.avatar) k.avatar.root.visible = false;
      }
      this.setCut(new THREE.Vector3(Math.cos(t * 0.6) * 15, 6, cz + Math.sin(t * 0.6) * 15), new THREE.Vector3(0, 10, cz));
    } else {
      this.markCutSeen('goddeath');
      this.darkWon = true;
      this.cleanupCutObjs();
      if (k.avatar) k.avatar.root.visible = false;
      this.buildStaircase();
      this.stairMode = true;
      this.cut = null; this.cutCam = null; this.timeScale = 1;
      this.phase = 'run';
      this.cb.onEvent({ type: 'banner', text: '☁️ THE CLOUD STAIRCASE', sub: 'Climb to the throne. Take your place.', color: '#fde047' });
      this.cb.onEvent({ type: 'feed', text: '☁️ One step at a time... to the throne of Huss Valley.', color: '#fde047' });
    }
  }

  private buildStaircase() {
    if (this.stairsBuilt) return;
    this.stairsBuilt = true;
    const before = new Set(this.world.children);
    const topZ = this.L - 8;
    const n = 22, stepH = 0.58, depth = 1.55;
    const zStart = topZ - n * depth;
    const drift: { c: THREE.Group; x: number; ph: number; amp: number }[] = [];
    const cloud = (x: number, y: number, z: number, sx: number, sy: number, puffs: number, tint = '#ffffff', amp = 0.15, op = 0.92) => {
      const c = this.makeCloud(x, y, z, sx, sy, puffs, tint, op);
      this.world.add(c);
      drift.push({ c, x, ph: rand(0, 6), amp });
    };
    // faint footing so you can still see exactly where to jump
    const soften = (m: THREE.Mesh) => {
      const mat = m.material as THREE.MeshStandardMaterial;
      mat.transparent = true; mat.opacity = 0.3; mat.depthWrite = false;
      mat.emissive.set('#fef3c7'); mat.emissiveIntensity = 0.35;
      m.castShadow = false;
    };
    for (let i = 0; i < n; i++) {
      const h = stepH * (i + 1);
      const z = zStart + i * depth + depth / 2;
      soften(this.addObs(this.box(0, z, 5.5, depth + 0.02, h), '#ffffff', false, true));
      cloud(0, h - 0.55, z, 3.6, 1.7, 6, i % 4 === 3 ? '#fff1c9' : '#ffffff');
    }
    soften(this.addObs(this.box(0, topZ, 12, 8, 12.6), '#ffffff', false, true));
    for (let i = 0; i < 16; i++) cloud(rand(-5, 5), rand(10.6, 12), topZ + rand(-3, 4), rand(5, 7), rand(2.2, 3), 6, '#fff7e0');
    // towering cloud pillars under the throne
    for (let y = 1.5; y < 10; y += 2.2) for (const x of [-4.5, 0, 4.5]) cloud(x, y, topZ + 1, 7, 4, 5);
    // a whole sea of clouds around the climb
    for (let i = 0; i < 40; i++) {
      const side = i % 2 ? -1 : 1;
      cloud(side * rand(6, 24), rand(-0.5, 9), rand(zStart - 8, topZ + 14), rand(8, 14), rand(4, 6.5), 6, i % 5 === 0 ? '#ffe4c4' : '#ffffff', 1.8, 0.85);
    }
    this.animators.push((t) => { for (const d of drift) d.c.position.x = d.x + Math.sin(t * 0.3 + d.ph) * d.amp; });
    // the literal throne on the final cloud
    const throne = new THREE.Group();
    const marble = new THREE.MeshStandardMaterial({ color: '#fffaf0', emissive: '#fef3c7', emissiveIntensity: 0.25, roughness: 0.35 });
    const gold = new THREE.MeshStandardMaterial({ color: '#facc15', emissive: '#b45309', emissiveIntensity: 0.6, metalness: 0.8, roughness: 0.25 });
    const velvet = new THREE.MeshStandardMaterial({ color: '#be123c', roughness: 0.8 });
    const part = (geo: THREE.BufferGeometry, mat: THREE.Material, x: number, y: number, z: number) => {
      const m = new THREE.Mesh(geo, mat);
      m.position.set(x, y, z);
      throne.add(m);
      return m;
    };
    part(new THREE.BoxGeometry(2.4, 1.0, 1.6), marble, 0, 0.5, 0);
    part(new THREE.BoxGeometry(1.8, 0.12, 1.3), velvet, 0, 1.04, -0.05);
    part(new THREE.BoxGeometry(2.4, 3.6, 0.4), marble, 0, 2.6, 0.95);
    part(new THREE.BoxGeometry(1.6, 2.6, 0.08), velvet, 0, 2.5, 0.72);
    for (const sx of [-1.35, 1.35]) {
      part(new THREE.BoxGeometry(0.35, 1.7, 1.7), gold, sx, 0.85, 0);
      part(new THREE.SphereGeometry(0.28, 12, 10), gold, sx, 1.85, -0.75);
      part(new THREE.ConeGeometry(0.25, 1.2, 8), gold, sx * 0.85, 5, 0.95);
    }
    part(new THREE.TorusGeometry(1.2, 0.14, 8, 32), gold, 0, 4.8, 0.95);
    throne.position.set(0, 12.6, topZ + 1.4);
    this.world.add(throne);
    this.throneSpot = new THREE.Vector3(0, 12.6, topZ + 1.4);
    this.spawnBeam(new THREE.Vector3(0, 18, topZ + 1.4), new THREE.Vector3(0, 60, topZ + 1.4), '#fef3c7', 3, 0.8);
    for (const o of this.world.children) if (!before.has(o) && Math.abs(o.position.x) <= 5.5) this.stairObjs.add(o);
    this.spawnRing(0, 0.15, zStart - 1, '#ffffff', 7, 0.8, 0, 0.4);
    sfx.champion();
  }

  private nearThrone() {
    const t = this.throneSpot, p = this.player;
    return !!t && p.pos.y > 12 && Math.hypot(p.pos.x - t.x, p.pos.z - (t.z - 1.2)) < 2.4;
  }

  private startAscend() {
    this.stairMode = false;
    this.cut = { kind: 'ascend', stage: 0, t: 0 };
    this.timeScale = 0.85;
    this.clearDarkHazards();
    const av = createAvatar('YOU — THE HUSS GOD', '#facc15');
    const s = this.throneSpot!;
    // hips rest on the cushion, legs tuck inside the seat block
    av.root.position.set(0, s.y + 0.15, s.z - 0.15);
    av.root.rotation.y = Math.PI;
    av.root.scale.setScalar(1.25);
    av.suitMat.color.set('#3b82f6');
    av.tag.visible = false;
    this.world.add(av.root);
    this.ascAvatar = av;
    this.ascGear = null;
    this.player.vel.set(0, 0, 0);
    sfx.champion();
    this.cineBeat('#ffffff', 0.7, 14, 0.3);
    this.cutBanner('👑 YOU TAKE THE THRONE', 'The valley holds its breath...', '#bae6fd');
  }

  private cutAscend(c: DCut, st: number, k: Ent) {
    const s = this.throneSpot!;
    const t = c.t;
    const f = (c.flags ||= {});
    const av = this.ascAvatar;
    const lift = t < 5 ? 0 : easeOutCubic(Math.min(1, (t - 5) / 2.5)) * 4;
    const y = s.y + 0.15 + lift;
    const z = s.z - 0.15 - Math.min(1, lift / 2) * 1.6;
    if (av) {
      av.root.position.set(0, y, z);
      animateAvatar(av, { phase: this.clock * 2.2, speed01: 0, airborne: lift > 0, vy: 0, dashing: false, lean: 0, land: 0, out: false, bossAtk: lift > 0 ? 8 : 0 }, st);
    }
    const g = this.ascGear;
    if (g) {
      const open = easeOutBack(Math.min(1, Math.max(0, (t - 2.6) / 1.6)));
      const flap = Math.sin(this.clock * (lift > 0 ? 6 : 2)) * (lift > 0 ? 0.3 : 0.1);
      g.wingL.scale.setScalar(Math.max(0.01, open * 1.35));
      g.wingR.scale.setScalar(Math.max(0.01, open * 1.35));
      g.wingL.rotation.z = 0.35 + flap;
      g.wingR.rotation.z = -0.35 - flap;
      g.halo.rotation.z = this.clock * 2;
    }
    const front = new THREE.Vector3(0, y + 1.5, z);
    if (t < 2.6) { // seated: slow push in
      if (Math.random() < st * 30) this.spawnBurst(rand(-2, 2), s.y + rand(0, 3), s.z - 1, Math.random() < 0.5 ? '#ffffff' : '#fde047', 2, 1.5, 3, 0.8, -1);
      this.setCut(new THREE.Vector3(1.5 - t * 0.5, s.y + 2.4, s.z - 8 + t), new THREE.Vector3(0, s.y + 1.6, s.z));
    } else if (t < 5) { // wings sprout while you sit
      if (!f.a) {
        f.a = true;
        if (av) {
          av.suitMat.color.set('#f5f0dc');
          av.accentMat.color.set('#facc15');
          av.visorMat.emissive.set('#7dd3fc');
          av.fin.visible = false;
          this.ascGear = this.addGodGear(av);
          this.ascGear.scythe.visible = false;
        }
        this.spawnBurst(0, s.y + 2, s.z, '#ffffff', 50, 8, 5, 1.2, 4);
        this.spawnRing(0, s.y + 0.1, s.z, '#fde047', 14, 1.0, 0, 0.5);
        this.cineBeat('#ffffff', 0.8, 22, 0.8);
        sfx.champion();
        this.cutBanner('🪽 YOUR WINGS UNFOLD', '', '#ffffff');
      }
      this.setCut(new THREE.Vector3(Math.sin(t - 2.6) * 2.5, s.y + 2.6, s.z - 7.5), front);
    } else if (t < 7.4) { // rise off the throne
      if (!f.b) { f.b = true; chant(3); this.cutBanner('⚡ THE HUSS GOD ⚡', 'HUSS! HUSS! HUSS!', '#fde047'); this.spawnBeam(new THREE.Vector3(0, s.y, s.z), new THREE.Vector3(0, 90, s.z), '#fef3c7', 2.4, 1.6); }
      this.setCut(new THREE.Vector3(0, y - 0.6, z - 8), front);
    } else {
      if (!f.c) {
        f.c = true;
        this.buildGarden();
        this.cineBeat('#ffe4f1', 1, 26, 0.6);
        sfx.heal(); sfx.champion();
        this.cutBanner('💗 THE VALLEY BLOOMS', 'Where there was fire, there is love', '#f9a8d4');
      }
      // wide flyover looking down on the new garden
      const u = Math.min(1, (t - 7.4) / 5.6);
      const a = -Math.PI / 2 + u * 1.5;
      this.setCut(
        new THREE.Vector3(Math.cos(a) * (16 + u * 18), s.y + 6 + u * 10, s.z + Math.sin(a) * (16 + u * 18)),
        new THREE.Vector3(0, lerp(y, 2, Math.min(1, u * 1.6)), lerp(z, this.L * 0.5, Math.min(1, u * 1.6))),
      );
      if (t > 13) {
        this.markCutSeen('ascend');
        this.darkWon = true;
        this.cut = null; this.cutCam = null; this.timeScale = 1;
        this.endLevel(true);
      }
    }
    void k;
  }

  /** replace the burning coliseum with a garden full of hearts, roses and blossom trees */
  private buildGarden() {
    if (this.gardenBuilt) return;
    this.gardenBuilt = true;
    this.garden = 1;
    const { L } = this;
    for (const o of this.world.children) {
      const m = o as THREE.Mesh;
      if (m.material === this.skyMat || o === (this.hemi as THREE.Object3D) || o === (this.sun as THREE.Object3D)) continue;
      if (this.stairObjs.has(o) || o === this.ascAvatar?.root) continue;
      o.visible = false;
    }
    const g = new THREE.Group();
    const lam = (color: string, emissive = '#000000') => new THREE.MeshLambertMaterial({ color, emissive });
    const ground = new THREE.Mesh(new THREE.CircleGeometry(300, 48), lam('#6fcf6a', '#14401a'));
    ground.rotation.x = -Math.PI / 2;
    ground.position.set(0, -0.03, L / 2);
    g.add(ground);
    const path = new THREE.Mesh(new THREE.PlaneGeometry(5, L + 24), lam('#fbd5e0', '#3a1f26'));
    path.rotation.x = -Math.PI / 2;
    path.position.set(0, 0, L / 2);
    g.add(path);

    // heart outline curve, reused for arches and the pond
    const heart: THREE.Vector3[] = [];
    for (let i = 0; i <= 64; i++) {
      const a = (i / 64) * Math.PI * 2;
      heart.push(new THREE.Vector3(16 * Math.sin(a) ** 3, 13 * Math.cos(a) - 5 * Math.cos(2 * a) - 2 * Math.cos(3 * a) - Math.cos(4 * a), 0).multiplyScalar(0.26));
    }
    const archGeo = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(heart, true), 96, 0.3, 8, true);
    const rose = lam('#f43f7f', '#7a1438');
    for (let z = 2; z < L; z += 11) {
      const arch = new THREE.Mesh(archGeo, rose);
      arch.position.set(0, 4.2, z);
      g.add(arch);
    }
    for (const x of [-12, 12]) {
      const shape = new THREE.Shape(heart.map((v) => new THREE.Vector2(v.x, v.y)));
      const pond = new THREE.Mesh(new THREE.ShapeGeometry(shape), lam('#7dd3fc', '#1d5a7a'));
      pond.rotation.x = -Math.PI / 2;
      pond.position.set(x, 0.02, L * 0.5);
      g.add(pond);
    }

    // thousands of flowers
    const COUNT = this.qi === 0 ? 700 : 1800;
    const stems = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.03, 0.03, 0.5, 4), lam('#2f9e44'), COUNT);
    const heads = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(0.2, 0), new THREE.MeshLambertMaterial({ color: '#ffffff', emissive: '#331019' }), COUNT);
    const tints = ['#e11d48', '#fb7185', '#f9a8d4', '#ffffff', '#fde047', '#c084fc'];
    const m4 = new THREE.Matrix4();
    for (let i = 0; i < COUNT; i++) {
      let x = rand(-32, 32);
      const z = rand(-24, L + 24);
      if (Math.abs(x) < 3) x += x < 0 ? -3 : 3;
      stems.setMatrixAt(i, m4.makeTranslation(x, 0.25, z));
      heads.setMatrixAt(i, m4.makeTranslation(x, 0.55, z));
      heads.setColorAt(i, new THREE.Color(tints[i % tints.length]));
    }
    g.add(stems, heads);

    // cherry blossom trees
    const trunk = lam('#8b5a3c');
    const blooms = [lam('#fbb6ce', '#5c2a3c'), lam('#f9a8d4', '#5c2040'), lam('#fff1f5', '#4a3a40')];
    const leafGeo = new THREE.IcosahedronGeometry(1.7, 1);
    for (let i = 0; i < 30; i++) {
      const side = i % 2 ? -1 : 1;
      const x = side * rand(16, 42), z = -20 + (i / 30) * (L + 40) + rand(-2, 2);
      const tr = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.5, 3.4, 7), trunk);
      tr.position.set(x, 1.7, z);
      g.add(tr);
      for (let j = 0; j < 4; j++) {
        const leaf = new THREE.Mesh(leafGeo, blooms[(i + j) % 3]);
        leaf.position.set(x + rand(-1.4, 1.4), 3.8 + rand(-0.4, 1.4), z + rand(-1.4, 1.4));
        g.add(leaf);
      }
    }

    // floating hearts + falling petals
    const flatHeart = new THREE.ShapeGeometry(new THREE.Shape(heart.map((v) => new THREE.Vector2(v.x * 0.16, v.y * 0.16))));
    const floaters: THREE.Mesh[] = [];
    const heartMat = new THREE.MeshBasicMaterial({ color: '#ff5c8a', side: THREE.DoubleSide, transparent: true, opacity: 0.85 });
    for (let i = 0; i < 40; i++) {
      const h = new THREE.Mesh(flatHeart, heartMat);
      h.position.set(rand(-20, 20), rand(1, 20), rand(-10, L + 10));
      g.add(h);
      floaters.push(h);
    }
    const petals: THREE.Mesh[] = [];
    const petalGeo = new THREE.CircleGeometry(0.14, 6);
    const petalMat = new THREE.MeshBasicMaterial({ color: '#ffd1dc', side: THREE.DoubleSide });
    for (let i = 0; i < 160; i++) {
      const pt = new THREE.Mesh(petalGeo, petalMat);
      pt.position.set(rand(-28, 28), rand(0, 22), rand(-15, L + 15));
      g.add(pt);
      petals.push(pt);
    }
    this.animators.push((t, dt) => {
      floaters.forEach((h, i) => { h.position.y += dt * 0.8; if (h.position.y > 22) h.position.y = 0.5; h.rotation.y = Math.sin(t * 1.4 + i) * 0.8; });
      petals.forEach((pt, i) => { pt.position.y -= dt * 1.2; pt.position.x += Math.sin(t + i) * dt; if (pt.position.y < 0) pt.position.y = 22; pt.rotation.set(t * 2 + i, t + i, 0); });
    });
    this.world.add(g);
  }

  // ---- cutscenes ----
  private updateDarkCut(dt: number) {
    const c = this.cut, k = this.boss;
    if (!c || !k) return;
    const st = dt / Math.max(0.05, this.timeScale);
    c.t += st;
    if (c.kind === 'dark') this.cutIntro(c, st, k);
    else if (c.kind === 'phase2') this.cutPhase2(c, st, k);
    else if (c.kind === 'darkdeath') this.cutDeath(c, st, k);
    else if (c.kind === 'heavenrise') this.cutHeavenRise(c, st, k);
    else if (c.kind === 'goddeath') this.cutGodDeath(c, st, k);
    else if (c.kind === 'ascend') this.cutAscend(c, st, k);
    else this.cutFail(c, st, k);
  }

  private cutIntro(c: DCut, st: number, k: Ent) {
    const L = this.L, cz = L * 0.5, t = c.t;
    const f = (c.flags ||= {});
    if (!c.marked) {
      c.marked = true;
      const cols = ['#fb923c', '#facc15', '#67e8f9', '#a3e635', '#c084fc'];
      this.cutOrbs = cols.map((col, i) => {
        const g = new THREE.Group();
        g.add(new THREE.Mesh(new THREE.SphereGeometry(0.8, 16, 12), new THREE.MeshBasicMaterial({ color: col })));
        g.add(new THREE.Mesh(new THREE.SphereGeometry(1.9, 14, 10), new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.28, depthWrite: false, blending: THREE.AdditiveBlending })));
        g.position.set(0, -3, cz);
        this.world.add(g);
        this.cutObjs.push(g);
        return { g, a0: (i / cols.length) * Math.PI * 2 };
      });
      const sphere = new THREE.Mesh(new THREE.SphereGeometry(1, 32, 24), new THREE.MeshBasicMaterial({ color: '#000000', side: THREE.BackSide }));
      sphere.position.set(0, 4.5, cz); sphere.scale.setScalar(0.01); sphere.visible = false;
      this.world.add(sphere); this.cutObjs.push(sphere); this.cutSphere = sphere;
      const core = new THREE.Group();
      core.add(new THREE.Mesh(new THREE.SphereGeometry(1.3, 20, 16), new THREE.MeshBasicMaterial({ color: '#fef08a' })));
      core.add(new THREE.Mesh(new THREE.SphereGeometry(2.4, 18, 14), new THREE.MeshBasicMaterial({ color: '#fb923c', transparent: true, opacity: 0.35, depthWrite: false, blending: THREE.AdditiveBlending })));
      core.position.set(0, 4.5, cz); core.scale.setScalar(0.01); core.visible = false;
      this.world.add(core); this.cutObjs.push(core); this.cutCore = core;
      if (this.throneG) this.throneG.visible = false;
      k.avatar && (k.avatar.root.visible = false);
      this.darkness = 0;
    }
    // A — the five essences rise from the lava
    if (t < 2.6) {
      if (!f.a) { f.a = true; sfx.impulse(false); this.shake = 0.3; this.cineBeat('#ff7a18', 0.45, 10, 0.4); this.cutBanner('🌋 THE FIVE KINGS FALL', 'Their essence rises from the magma...', '#fb923c'); }
      const u = easeOutCubic(Math.min(1, t / 2.6));
      for (const o of this.cutOrbs) {
        const a = o.a0 + t * 0.9;
        o.g.position.set(Math.cos(a) * 12, lerp(-3, 4.5, u), cz + Math.sin(a) * 12);
      }
      if (Math.random() < st * 14) this.spawnBurst(rand(-this.W / 2 + 3, this.W / 2 - 3), 0.4, rand(cz - 18, cz + 18), '#fb923c', 6, 8, 12, 0.9, 10);
      const ang = t * 0.45;
      this.setCut(new THREE.Vector3(Math.cos(ang) * 22, 6.5 + Math.sin(t) * 0.8, cz + Math.sin(ang) * 22), new THREE.Vector3(0, 4, cz));
    }
    // B — they converge into one with crackling fusion arcs
    else if (t < 4.6) {
      if (!f.b) { f.b = true; sfx.impulse(true); this.shake = 0.45; this.cineBeat('#fde047', 0.3, 14, 0.5); for (const o of this.cutOrbs) this.spawnBolt(o.g.position.clone(), new THREE.Vector3(0, 30, cz), '#fde047'); }
      const u = (t - 2.6) / 2;
      const e = easeInCubic(u);
      for (let i = 0; i < this.cutOrbs.length; i++) {
        const o = this.cutOrbs[i];
        const a = o.g.position.x === 0 ? 0 : Math.atan2(o.g.position.z - cz, o.g.position.x);
        const spin = a + st * (1.2 + u * 7.5);
        const r = lerp(12, 0.5, e);
        o.g.position.set(Math.cos(spin) * r, lerp(4.5, 5.1, u), cz + Math.sin(spin) * r);
        if (Math.random() < st * 26) this.spawnBurst(o.g.position.x, o.g.position.y, o.g.position.z, '#fde68a', 2, 3, 2, 0.4, 2);
        if (Math.random() < st * 8) {
          const nxt = this.cutOrbs[(i + 1) % this.cutOrbs.length];
          this.spawnBeam(o.g.position.clone(), nxt.g.position.clone(), '#fde047', 0.14, 0.06);
        }
      }
      const r = lerp(22, 14, u);
      this.setCut(new THREE.Vector3(Math.cos(t * 0.95) * r, 6, cz + Math.sin(t * 0.95) * r), new THREE.Vector3(0, 4.7, cz));
    }
    // C — fusion flash
    else if (t < 4.9) {
      if (!f.c) {
        f.c = true;
        this.spawnRing(0, 4.5, cz, '#ffffff', 18, 0.6, 0, 0.5);
        this.spawnRing(0, 4.5, cz, '#facc15', 12, 0.5, 0, 0.4);
        this.spawnBurst(0, 4.5, cz, '#fde68a', 60, 12, 8, 0.9, 6);
        this.hitStopT = 0.12; this.shake = 1;
        sfx.shock(); sfx.slam();
        if (this.cutCore) this.cutCore.visible = true; this.cineBeat('#ffffff', 1, 26, 1.2); for (let i = 0; i < 6; i++) this.spawnBolt(new THREE.Vector3(0, 4.5, cz), new THREE.Vector3(rand(-18, 18), rand(8, 30), cz + rand(-18, 18)), '#ffffff', 0.4);
        for (const o of this.cutOrbs) o.g.visible = false;
      }
      const u = Math.min(1, (t - 4.6) / 0.3);
      if (this.cutCore) this.cutCore.scale.setScalar(0.01 + easeOutCubic(u) * 1.6);
      this.setCut(new THREE.Vector3(0, 5.2, cz + 13), new THREE.Vector3(0, 4.5, cz));
    }
    // D — darkness consumes the valley
    else if (t < 7.9) {
      if (!f.d) { f.d = true; sfx.decoy(); this.shake = 0.6; this.cineBeat('#7e22ce', 0.6, 18, 0.7); this.cutBanner('🌑 DARKNESS CONSUMES THE VALLEY', 'Five kings. One soul.', '#c084fc'); }
      const u = Math.min(1, (t - 4.9) / 3);
      const e = easeInCubic(u);
      if (this.cutSphere) { this.cutSphere.visible = true; this.cutSphere.scale.setScalar(0.01 + e * 175); this.cutSphere.position.set(0, 4.5, cz); }
      if (this.cutCore) { this.cutCore.position.set(0, lerp(4.5, -1.5, u), cz); this.cutCore.scale.setScalar((1.6 + u * 0.8) * (1 - u * 0.5)); }
      this.darkness = u;
      const r = lerp(14, 9, u);
      this.setCut(new THREE.Vector3(Math.cos(t * 2.6) * r, 5 + u, cz + Math.sin(t * 2.6) * r), new THREE.Vector3(0, 4.5, cz));
      this.shake = Math.max(this.shake, 0.25 * u);
      if (Math.random() < st * 30) this.spawnBurst(rand(-8, 8), rand(2, 9), cz + rand(-8, 8), '#a855f7', 3, 6, 4, 0.6, 4);
    }
    // E — the throne is revealed and the King takes his seat
    else if (t < 10.4) {
      if (!f.e) { f.e = true; if (this.throneG) this.throneG.visible = true; }
      const u = Math.min(1, (t - 7.9) / 2.1);
      if (this.cutSphere) {
        this.cutSphere.position.lerpVectors(new THREE.Vector3(0, 4.5, cz), new THREE.Vector3(0, 13, L - 8), easeOutCubic(u));
        this.cutSphere.scale.setScalar(Math.max(0.01, 175 * (1 - easeInCubic(u))));
        if (t > 10.0) this.cutSphere.visible = false;
      }
      if (this.cutCore) this.cutCore.visible = false;
      if (t > 8.2 && k.avatar) {
        k.avatar.root.visible = true;
        k.avatar.root.position.set(0, 13, L - 8);
        k.avatar.root.scale.setScalar(2.6 * easeOutBack(Math.min(1, (t - 8.2) / 1.1)));
        k.avatar.root.rotation.y = Math.PI;
      }
      if (t > 8.6 && !f.e2) {
        f.e2 = true;
        this.cutBanner('🌑 THE DARK HUSS KING', 'Dash into his heart when he descends', '#f43f5e');
        this.spawnRing(0, 13, L - 8, '#f43f5e', 12, 0.8, 0, 0.4);
        sfx.impulse(true); this.cineBeat('#f43f5e', 0.75, 24, 1); this.spawnBolt(new THREE.Vector3(-9, 45, L - 8), new THREE.Vector3(-4, 12, L - 8), '#f43f5e', 0.5, 0.2); this.spawnBolt(new THREE.Vector3(9, 45, L - 8), new THREE.Vector3(4, 12, L - 8), '#f43f5e', 0.5, 0.2);
      }
      this.setCut(new THREE.Vector3(0, lerp(5, 2.6, u), lerp(cz + 9, 24, u)), new THREE.Vector3(0, 12, L - 8));
    }
    // F — fight!
    else {
      this.markCutSeen('dark');
      this.cleanupCutObjs();
      this.cut = null; this.cutCam = null; this.timeScale = 1;
      this.darkness = 1; this.applyDarkness();
      k.bossAtk = 0;
      if (k.avatar) k.avatar.root.scale.setScalar(2.6);
      this.phase = 'run'; this.timeT = 0;
      this.heartState = 'hidden'; this.heartT = 7.0;
      this.atkT = 2.2;
      chant(3);
      this.cutBanner('⚔️ FIGHT!', 'Shades will come. Dash the heart!', '#22c55e');
    }
  }

  private cutPhase2(c: DCut, st: number, k: Ent) {
    const L = this.L, t = c.t, cz = L * 0.5, tz = L - 8;
    const f = (c.flags ||= {});
    const P0 = new THREE.Vector3(0, 13, tz), P1 = new THREE.Vector3(0, 38, tz), P2 = new THREE.Vector3(0, 0, cz);
    if (t < 1.2) {
      if (!f.a) {
        f.a = true;
        k.bossAtk = 8;
        this.spawnRing(0, 13, tz, '#ef4444', 10, 0.6, 0, 0.4);
        const p = this.player;
        if (Math.hypot(p.pos.x, p.pos.z - cz) < 15) { p.pos.set(p.pos.x * 0.5, 0, 16); p.vel.set(0, 0, 0); }
      }
      k.pos.copy(P0).add(new THREE.Vector3(rand(-0.14, 0.14), rand(-0.1, 0.1), 0));
      if (k.avatar) k.avatar.root.position.copy(k.pos);
      if (Math.random() < st * 24) this.spawnBurst(rand(-3, 3), 12 + rand(0, 4), tz + rand(-2, 2), Math.random() < 0.5 ? '#fde047' : '#ef4444', 4, 6, 6, 0.6, 8);
      if (Math.random() < st * 4) this.spawnBeam(new THREE.Vector3(rand(-4, 4), 32, tz), new THREE.Vector3(0, 13, tz), '#f43f5e', 0.25, 0.14);
      this.setCut(new THREE.Vector3(Math.sin(t * 12) * 0.4, 9, tz - 9), new THREE.Vector3(0, 13, tz));
    } else if (t < 2.8) {
      if (!f.b) { f.b = true; this.darkPhase = 2; k.bossAtk = 1; sfx.impulse(true); this.shake = 0.8; this.cineBeat('#a855f7', 0.55, 22, 1); }
      const u = (t - 1.2) / 1.6;
      k.pos.lerpVectors(P0, P1, easeInCubic(u));
      if (k.avatar) { k.avatar.root.position.copy(k.pos); k.avatar.root.scale.setScalar(2.6 + 0.6 * u); }
      if (Math.random() < st * 30) this.spawnBurst(k.pos.x + rand(-2, 2), k.pos.y, k.pos.z, '#a855f7', 3, 6, 6, 0.6, 4);
      this.setCut(new THREE.Vector3(6, 16 + u * 4, tz - 20), new THREE.Vector3(0, k.pos.y, tz));
    } else if (t < 3.6) {
      const u = (t - 2.8) / 0.8;
      k.bossAtk = 11;
      k.pos.lerpVectors(P1, P2, u * u);
      if (k.avatar) { k.avatar.root.position.copy(k.pos); k.avatar.root.scale.setScalar(lerp(3.2, 4.2, u)); }
      this.setCut(new THREE.Vector3(0, 4.5, cz - 16), new THREE.Vector3(0, k.pos.y + 2, k.pos.z));
    } else if (t < 5.4) {
      if (!f.impact) {
        f.impact = true;
        k.pos.copy(P2);
        k.bossAtk = 8;
        if (k.avatar) { k.avatar.root.position.copy(P2); k.avatar.root.scale.setScalar(4.2); k.avatar.root.rotation.y = Math.PI; }
        this.spawnRing(0, 0.2, cz, '#f43f5e', 24, 1.0, 0, 0.6);
        this.spawnRing(0, 0.2, cz, '#fde047', 16, 0.8, 0.08, 0.4);
        this.spawnBurst(0, 0.5, cz, '#ef4444', 60, 14, 9, 1.0, 14);
        this.shake = 1.0; this.hitStopT = 0.12;
        sfx.slam(); sfx.shock();
        this.cutBanner('👑 PHASE 2: THE GIANT', 'Watch his swats! Dash into his body!', '#f43f5e'); 
        this.cineBeat('#ffffff', 0.9, 30, 1.4);
        for (let i = 0; i < 5; i++) this.spawnBurst(rand(-6, 6), 0.3, cz + rand(-6, 6), '#fb923c', 14, 9, 16, 1.2, 22);
        for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2; this.spawnBolt(new THREE.Vector3(Math.cos(a) * 11, 30, cz + Math.sin(a) * 11), new THREE.Vector3(Math.cos(a) * 9, 0.2, cz + Math.sin(a) * 9), '#f43f5e', 0.6, 0.18); }
        if (this.throneG) {
          this.throneG.visible = false;
          this.spawnBurst(0, 14, tz, '#f43f5e', 30, 9, 6, 0.9, 12);
        }
      }
      const a = (t - 3.6) * 0.7;
      this.setCut(new THREE.Vector3(Math.cos(a) * 16, 6, cz + Math.sin(a) * 16), new THREE.Vector3(0, 5, cz));
      this.shake = Math.max(this.shake, 0.25);
    } else {
      this.markCutSeen('phase2');
      k.hp = 100; k.bossAtk = 0; k.pos.set(0, 0, cz); k.vel.set(0, 0, 0);
      if (k.avatar) k.avatar.root.scale.setScalar(4.2);
      this.dkYaw = Math.PI; this.dkAct = null; this.dkEnraged = false;
      this.pInvuln = 1.5; this.atkT = 1.4; this.bodyCd = 0;
      this.cut = null; this.cutCam = null; this.timeScale = 1;
      this.cb.onEvent({ type: 'feed', text: '👑 The Giant stalks you! Bait his swats & dash his body!', color: '#fda4af' });
    }
  }

  private cutDeath(c: DCut, st: number, k: Ent) {
    const L = this.L, t = c.t, cz = L * 0.5;
    const f = (c.flags ||= {});
    if (t < 1.6) {
      if (!f.a) { f.a = true; k.bossAtk = 12; this.cutBanner('👑 THE KING FALLS...', '', '#fde047'); this.cineBeat('#fde047', 0.5, 16, 0.6); }
      k.pos.set(Math.sin(t * 38) * 0.22 * (1 - t / 1.6), 0, cz + Math.cos(t * 31) * 0.12);
      if (k.avatar) { k.avatar.root.position.copy(k.pos); k.avatar.root.rotation.z = Math.sin(t * 9) * 0.08; }
      if (Math.random() < st * 16) this.spawnBurst(k.pos.x + rand(-2, 2), rand(1, 8), k.pos.z + rand(-2, 2), Math.random() < 0.5 ? '#fde047' : '#a855f7', 4, 6, 6, 0.7, 8);
      if (Math.random() < st * 2.5) this.spawnBeam(new THREE.Vector3(rand(-2, 2), rand(1, 6), cz), new THREE.Vector3(rand(-3, 3), 40, cz + rand(-3, 3)), '#fde047', 0.5, 0.12);
      this.setCut(new THREE.Vector3(0, 3.5, cz - 13 + t * 1.5), new THREE.Vector3(0, 3, cz));
    } else if (t < 3.4) {
      if (!f.b) {
        f.b = true;
        this.spawnRing(0, 0.3, cz, '#a855f7', 26, 1.2, 0, 0.6);
        this.spawnRing(0, 0.3, cz, '#fde047', 18, 1.0, 0.1, 0.4);
        sfx.shock();
        this.shake = 1; this.hitStopT = 0.15; this.cineBeat('#c084fc', 0.85, 28, 1.3);
        for (const e of this.ents) if (e.isMinion && !e.dead) {
          this.spawnBurst(e.pos.x, e.pos.y + 1, e.pos.z, '#fde047', 14, 7, 5, 0.6, 6);
          this.killMinion(e);
        }
      }
      const u = (t - 1.6) / 1.8;
      this.darkness = lerp(1, 0.6, u);
      k.pos.set(0, 0, cz);
      const a = (t - 1.6) * 1.2;
      this.setCut(new THREE.Vector3(Math.cos(a) * 14, 5, cz + Math.sin(a) * 14), new THREE.Vector3(0, 5, cz));
    } else if (t < 5.4) {
      if (!f.c) { f.c = true; sfx.champion(); }
      const u = (t - 3.4) / 1.4;
      if (k.avatar) {
        k.avatar.root.visible = true;
        k.avatar.root.position.set(0, -u * 0.5, cz);
        k.avatar.root.scale.setScalar(Math.max(0.001, 4.2 * (1 - u)));
        k.avatar.root.rotation.y += st * 15;
      }
      if (Math.random() < st * 40) this.spawnBurst(rand(-2.5, 2.5), rand(0.5, 5), cz + rand(-2.5, 2.5), Math.random() < 0.5 ? '#fde047' : '#c084fc', 3, 8, 6, 0.8, 6);
      if (t > 4.8 && !f.d) {
        f.d = true;
        if (k.avatar) k.avatar.root.visible = false;
        this.spawnBeam(new THREE.Vector3(0, 0, cz), new THREE.Vector3(0, 70, cz), '#fde047', 2.2, 1.4);
        this.spawnRing(0, 0.3, cz, '#fde047', 30, 1.2, 0, 0.6);
        sfx.champion(); this.cineBeat('#ffffff', 1, 30, 1.2);
      }
      this.darkness = lerp(0.6, 0.3, u);
      const a = (t - 3.4) * 0.5;
      this.setCut(new THREE.Vector3(Math.cos(a) * 15, 4, cz + Math.sin(a) * 15), new THREE.Vector3(0, 6, cz));
    } else if (t < 8.0) {
      if (!f.e) { f.e = true; this.cutBanner('🌅 THE DARK HUSS KING IS SLAIN', 'The valley remembers.', '#fde047'); this.cineBeat('#fef3c7', 0.5, 8, 0); }
      const u = Math.min(1, (t - 5.4) / 2.6);
      this.darkness = lerp(0.3, 0, easeOutCubic(u));
      this.setCut(new THREE.Vector3(0, lerp(4, 24, u), cz - 26), new THREE.Vector3(0, 6, cz));
    } else {
      this.markCutSeen('darkdeath');
      this.cleanupCutObjs();
      this.startHeavenRise();
    }
  }

  private cutFail(c: DCut, st: number, k: Ent) {
    const cz = this.L * 0.5, t = c.t;
    const f = (c.flags ||= {});
    if (t < 1.4) {
      if (k.avatar) k.avatar.root.visible = true;
      this.setCut(new THREE.Vector3(0, 5, cz - 14 + t * 2), new THREE.Vector3(0, 9, this.L - 8));
    } else if (t < 2.6) {
      if (!f.a) { f.a = true; this.darkness = 1; this.cineBeat('#7f1d1d', 0.9, 20, 1); }
      this.setCut(new THREE.Vector3(0, 6, cz - 14), new THREE.Vector3(0, 9, this.L - 8));
    } else {
      this.markCutSeen('darkfail');
      this.cleanupCutObjs();
      this.cut = null; this.cutCam = null; this.timeScale = 1;
      this.endLevel(false);
    }
    void st;
  }

  // ================= BOSS DEFEAT CUTSCENE =================
  private updateCutscene(dt: number) {
    if (this.cut && this.cut.kind) { this.updateDarkCut(dt); return; }
    const c = this.cut;
    if (!c) return;
    const st = dt / Math.max(0.08, this.timeScale);
    c.t += st;
    const b = this.boss;
    const bx = b ? b.pos.x : 0, bz = b ? b.pos.z : this.L * 0.5;
    if (c.stage === 0) {
      this.timeScale = Math.max(0.35, this.timeScale);
      const a = c.t * 1.1;
      this.setCut(new THREE.Vector3(bx + Math.cos(a) * 11, 3.6 + c.t * 0.6, bz + Math.sin(a) * 11), new THREE.Vector3(bx, 2.2, bz));
      if (b) {
        this.bossDeathT = Math.max(0, 2.0 - c.t);
        if (Math.random() < st * 26) this.spawnBurst(b.pos.x + rand(-0.9, 0.9), b.pos.y + rand(0.5, 3), b.pos.z + rand(-0.9, 0.9), Math.random() < 0.5 ? '#fde047' : '#ef4444', 3, 6, 5, 0.55, 6);
        if (Math.random() < st * 3) this.spawnBeam(new THREE.Vector3(b.pos.x, 1.5, b.pos.z), new THREE.Vector3(b.pos.x + rand(-6, 6), 28, b.pos.z + rand(-6, 6)), '#fde047', 0.35, 0.1);
        if (Math.random() < st * 5) { this.shake = Math.max(this.shake, 0.35); sfx.slam(); }
      }
      if (c.t > 2.0) {
        if (b) {
          this.spawnRing(b.pos.x, 0.3, b.pos.z, '#facc15', 22, 1.1, 0, 0.55);
          this.spawnRing(b.pos.x, 0.3, b.pos.z, '#ef4444', 15, 0.9, 0.12, 0.45);
          this.spawnBurst(b.pos.x, 2, b.pos.z, '#fde047', 60, 14, 10, 1.0, 10);
          this.spawnBurst(b.pos.x, 2, b.pos.z, '#ef4444', 36, 10, 8, 0.9, 9);
          if (b.avatar) b.avatar.root.visible = false;
        }
        sfx.shock();
        this.shake = 0.9;
        this.hitStopT = 0.1;
        c.stage = 1; c.t = 0; 
        this.cineBeat('#ffffff', 1, 30, 1.3);
        for (let i = 0; i < 6; i++) this.spawnBolt(new THREE.Vector3(bx + rand(-14, 14), 34, bz + rand(-14, 14)), new THREE.Vector3(bx, 0.5, bz), '#fde047', 0.5, 0.16);
        this.cutBanner('👑 THE HUSS KING HAS FALLEN!', 'His chasers crumble with him...', '#fde047');
        this.cb.onEvent({ type: 'feed', text: '👑 You defeated The Huss King!', color: '#fde047' });
      }
    } else if (c.stage === 1) {
      if (!c.marked) {
        c.marked = true;
        let k = 0;
        for (const e of this.ents) {
          if (e.isPlayer || e.isBoss || !e.chaser) continue;
          if (e.deathT > 0) continue;
          e.out = true; e.targetId = -1; e.vel.set(0, 0, 0); e.wishMag = 0;
          e.deathT = 0.5 + k * 0.09 + rand(0, 0.15);
          k++;
        }
      }
      this.setCut(new THREE.Vector3(Math.sin(c.t * 0.5) * 14, 8.5, this.L * 0.5 - 16), new THREE.Vector3(0, 1.5, this.L * 0.5));
      let allGone = true;
      for (const e of this.ents) if (!e.isPlayer && !e.isBoss && e.deathT > 0) allGone = false;
      if (c.t > 1.7 && allGone) {
        c.stage = 2; c.t = 0;
      }
    } else if (c.stage === 2) {
      if (c.t > 0.5) {
        this.openGate();
        this.spawnDoor();
        c.stage = 3; c.t = 0;
      }
    } else if (c.stage === 3) {
      if (this.door) {
        const dz = this.door.z > 0 ? this.door.z - 15 : this.door.z + 15;
        this.setCut(new THREE.Vector3(Math.sin(c.t) * 4, 4.2, dz), new THREE.Vector3(0, 2.5, this.door.z));
      }
      if (c.t > 1.6) {
        this.markCutSeen('hussdeath');
        this.cut = null;
        this.cutCam = null;
        this.timeScale = 1;
        this.walkOut = true;
        this.cb.onEvent({ type: 'banner', text: '🚪 THE WAY IS OPEN', sub: 'Walk into the glowing doorway at the far end', color: '#fde047' });
        this.cb.onEvent({ type: 'feed', text: '🚪 Walk through the open door to leave the Coliseum', color: '#fde047' });
      }
    }
  }

  private spawnDoor() {
    if (this.door) return;
    const z = this.dir > 0 ? this.L + SZ + 0.42 : -SZ - 0.42;
    const face = this.dir > 0 ? Math.PI : 0;
    const g = new THREE.Group();
    const gold = new THREE.MeshStandardMaterial({ color: '#facc15', emissive: '#b45309', emissiveIntensity: 0.7, metalness: 0.8, roughness: 0.3 });
    for (const sx of [-1, 1]) {
      const pillar = new THREE.Mesh(new THREE.BoxGeometry(0.7, 5.2, 0.7), gold);
      pillar.position.set(sx * 2.5, 2.6, 0);
      g.add(pillar);
    }
    const lintel = new THREE.Mesh(new THREE.BoxGeometry(5.7, 0.7, 0.7), gold);
    lintel.position.set(0, 5.4, 0);
    g.add(lintel);
    const glow = new THREE.Mesh(new THREE.PlaneGeometry(4.4, 5.0), new THREE.MeshBasicMaterial({ color: '#fef3c7', transparent: true, opacity: 0.85, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending }));
    glow.position.set(0, 2.5, 0.36);
    g.add(glow);
    const inner = new THREE.Mesh(new THREE.PlaneGeometry(3.4, 4.2), new THREE.MeshBasicMaterial({ color: '#fffbeb', transparent: true, opacity: 0.95, side: THREE.DoubleSide, depthWrite: false }));
    inner.position.set(0, 2.2, 0.38);
    g.add(inner);
    g.position.set(0, 0, z);
    g.rotation.y = face;
    this.world.add(g);
    this.spawnBurst(0, 2.4, z, '#fde047', 30, 8, 5, 0.8, 6);
    this.spawnRing(0, 0.1, z, '#fde047', 6, 0.6);
    sfx.champion();
    this.door = { x: 0, z, group: g, glow, t: 0 };
  }

  // ================= LOOP =================
  private loop(now: number) {
    if (this.disposed) return;
    this.raf = requestAnimationFrame(this.loop);
    const rawDt = Math.min(0.05, (now - this.last) / 1000);
    this.last = now;
    if (this.hitStopT > 0) {
      this.hitStopT -= rawDt;
    } else if (!this.paused) {
      this.update(rawDt * this.timeScale);
    }
    this.render(rawDt);
    this.hudT -= rawDt;
    if (this.hudT <= 0) { this.hudT = 0.07; this.emitHud(); }
  }

  private update(dt: number) {
    this.clock += dt;
    if (this.advanceT > 0 && this.phase !== 'levelEnd') { this.advanceT -= dt; if (this.advanceT <= 0) { this.endLevel(false); return; } }
    if (this.cut) this.updateCutscene(dt);
    else if (this.timeScale < 1) this.timeScale = Math.min(1, this.timeScale + dt * 0.9);
    if (this.phase === 'levelEnd') { this.animateBots(dt); this.updateFx(dt); return; }
    if (this.phase === 'countdown') {
      this.phaseT -= dt;
      const sec = Math.ceil(this.phaseT);
      if (sec < this.lastBeep && sec > 0) { this.lastBeep = sec; sfx.beep(); }
      if (this.phaseT <= 0) {
        this.phase = 'run';
        this.timeT = 0;
        this.assignT = 0;
        chant(3);
        this.cb.onEvent({ type: 'banner', text: 'HUSS! HUSS! HUSS!', sub: this.player.chaser ? 'Tag the runners!' : 'Cross to the other side!', color: '#22c55e' });
      }
    } else if (this.phase === 'roundEnd') {
      this.phaseT -= dt;
      if (this.phaseT <= 0) { this.round++; this.dir = this.dir > 0 ? -1 : 1; this.startRound(); }
    } else if (this.phase === 'run') {
      this.timeT += dt;
      if (!this.cut && !this.walkOut && !this.darkMode) this.timeLeft -= dt;
    }
    if (this.theme.wind) this.windX = this.theme.wind * (Math.sin(this.clock * 0.23) * 0.75 + Math.sin(this.clock * 0.71 + 1.3) * 0.35);

    const running = this.phase === 'run' && !this.cut;
    const p = this.player;
    // the door at the end of the coliseum: walk into it to finish the level
    if (this.walkOut && this.door) {
      const past = this.door.z > 0 ? p.pos.z > this.door.z - 1.0 : p.pos.z < this.door.z + 1.0;
      if (past && Math.abs(p.pos.x - this.door.x) < 2.6) {
        this.walkOut = false;
        this.cb.onEvent({ type: 'feed', text: '🚪 You step through the door...', color: '#fde047' });
        this.endLevel(true);
        return;
      }
    }
    if (this.stairMode && !this.cut) {
      const pp = this.player;
      if (this.nearThrone() && !this.throneHint) {
        this.throneHint = true;
        this.cb.onEvent({ type: 'banner', text: '👑 THE EMPTY THRONE', sub: 'Press JUMP to sit', color: '#fde047' });
      }
      if (pp.pos.y < 11) this.throneHint = false;
    }
    // player intent
    if ((running || this.phase === 'countdown') && !this.cut) {
      const mv = this.moveInput();
      if (mv.lengthSq() > 0.001) {
        const f = this.aimDir();
        const r = new THREE.Vector3(Math.cos(this.yaw), 0, -Math.sin(this.yaw));
        const d = f.multiplyScalar(mv.y).add(r.multiplyScalar(mv.x));
        this.setWish(p, d.x, d.z, Math.min(1, mv.length()));
      } else this.setWish(p, 0, 0, 0);
    } else this.setWish(p, 0, 0, 0);

    // bot intent
    if (this.cut) { for (const e of this.ents) if (!e.isPlayer) this.setWish(e, 0, 0, 0); }
    if (running) {
      this.assignT -= dt;
      if (this.assignT <= 0) { this.assignT = lerp(0.6, 0.25, this.skill); this.assignTargets(); }
    }
    for (const e of this.ents) {
      if (e.isPlayer || this.cut) continue;
      if (this.darkMode) {
        if (e.isDarkKing) continue;
        if (e.isMinion && running && !e.dead) this.thinkMinion(e, dt); else this.setWish(e, 0, 0, 0);
        continue;
      }
      if (e.deathT > 0) { this.setWish(e, 0, 0, 0); continue; }
      if (e.out) this.thinkOut(e);
      else if (running) { if (e.chaser) this.thinkChaser(e, dt); else this.thinkRunner(e, dt); }
      else this.setWish(e, 0, 0, 0);
    }

    if (running && this.darkMode) this.updateDark(dt);
    this.updateGimmicks(dt, running);
    // physics substeps for accurate collisions & tags
    const n = Math.max(1, Math.ceil(dt / SUB));
    const h = dt / n;
    for (let i = 0; i < n; i++) {
      for (const e of this.ents) this.stepEnt(e, h);
      this.separate();
      if (running && !this.darkMode) { this.checkTags(); this.checkGoals(); }
      if (running) this.checkCoins();
    }
    if (running && !this.darkMode) this.checkAnkleBreaks(dt);
    this.updateHoop(dt);

    for (let i = this.decoys.length - 1; i >= 0; i--) {
      const d = this.decoys[i];
      d.t -= dt;
      d.phase += dt * 13;
      // holo-clone weaves naturally & hops over low obstacles
      const weave = Math.sin(this.clock * 4 + d.wob) * 3.2;
      d.pos.x += (d.vel.x + weave) * dt;
      d.pos.z += d.vel.z * dt;
      if (Math.abs(d.pos.x) >= this.W / 2 - R) d.vel.x *= -1;
      d.pos.x = clamp(d.pos.x, -this.W / 2 + R, this.W / 2 - R);
      const gy = this.groundAt(d.pos.x, d.pos.z, d.pos.y + 1.2);
      if (gy > d.pos.y + 0.3 && d.vy <= 0) d.vy = 8.5;
      d.vy -= 30 * this.theme.gravity * dt;
      d.pos.y += d.vy * dt;
      const gNow = this.groundAt(d.pos.x, d.pos.z, d.pos.y);
      if (d.pos.y <= gNow) { d.pos.y = gNow; d.vy = 0; }
      d.ghostT -= dt;
      if (d.ghostT <= 0) {
        d.ghostT = 0.08;
        this.spawnBurst(d.pos.x, d.pos.y + 0.8, d.pos.z, '#38bdf8', 2, 1.5, 1, 0.28, 2);
      }
      if (d.t <= 0 || d.pos.z > this.L + 1 || d.pos.z < -1) {
        this.spawnBurst(d.pos.x, d.pos.y + 0.8, d.pos.z, '#67e8f9', 10, 4, 3, 0.35, 5);
        this.world.remove(d.avatar.root);
        this.decoys.splice(i, 1);
      }
    }

    if (running) {
      if (this.timeLeft <= 0 && !this.walkOut) for (const r of this.ents) if (this.activeRunner(r)) this.tag(r, null, 'time');
      if (!this.ents.some((e) => this.activeRunner(e))) this.endRound();
    }
    this.animateBots(dt);
    this.updateFx(dt);
  }

  private spawnGhost(e: Ent) {
    if (!e.avatar || this.ghosts.length > this.ghostCap) return;
    const mat = new THREE.MeshBasicMaterial({ color: e.chaser ? '#ff3b4a' : e.color, transparent: true, opacity: 0.4, depthWrite: false });
    const holder = new THREE.Group();
    holder.position.copy(e.avatar.root.position);
    holder.rotation.copy(e.avatar.root.rotation);
    const clone = e.avatar.body.clone(true);
    clone.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh) { m.material = mat; m.castShadow = false; } });
    holder.add(clone);
    this.world.add(holder);
    this.ghosts.push({ obj: holder, mat, t: 0.3, max: 0.3 });
  }

  private updateFx(dt: number) {
    for (let i = this.rings.length - 1; i >= 0; i--) {
      const r = this.rings[i];
      r.t += dt;
      if (r.t < 0) continue;
      const k = r.t / r.max;
      r.mesh.scale.setScalar(1 + k * r.r);
      (r.mesh.material as THREE.MeshBasicMaterial).opacity = Math.max(0, 1 - k);
      if (k >= 1) { this.world.remove(r.mesh); this.rings.splice(i, 1); }
    }
    for (let i = this.ghosts.length - 1; i >= 0; i--) {
      const g = this.ghosts[i];
      g.t -= dt;
      g.mat.opacity = Math.max(0, g.t / g.max) * 0.45;
      if (g.t <= 0) { this.world.remove(g.obj); g.mat.dispose(); this.ghosts.splice(i, 1); }
    }
    for (let i = this.bursts.length - 1; i >= 0; i--) {
      const b = this.bursts[i];
      b.t += dt;
      b.vel.y -= b.g * dt;
      b.mesh.position.addScaledVector(b.vel, dt);
      b.mesh.rotation.x += dt * 7; b.mesh.rotation.y += dt * 9;
      const k = b.t / b.max;
      b.mesh.scale.setScalar(Math.max(0.01, (1 - k) * 1.2));
      (b.mesh.material as THREE.MeshBasicMaterial).opacity = Math.max(0, 1 - k);
      if (k >= 1) { this.world.remove(b.mesh); (b.mesh.material as THREE.Material).dispose(); this.bursts.splice(i, 1); }
    }
    for (let i = this.beams.length - 1; i >= 0; i--) {
      const bm = this.beams[i];
      bm.t += dt;
      const k = bm.t / bm.max;
      bm.mat.opacity = Math.max(0, 1 - k) * 0.9;
      bm.mesh.scale.set(1 - k * 0.7, 1, 1 - k * 0.7);
      if (k >= 1) { this.world.remove(bm.mesh); bm.mesh.geometry.dispose(); bm.mat.dispose(); this.beams.splice(i, 1); }
    }
    for (let i = this.popSprites.length - 1; i >= 0; i--) {
      const ps = this.popSprites[i];
      ps.t += dt;
      const k = ps.t / ps.max;
      ps.sprite.position.y += dt * 1.4;
      ps.sprite.material.opacity = k < 0.7 ? 1 : Math.max(0, 1 - (k - 0.7) / 0.3);
      if (k >= 1) { this.world.remove(ps.sprite); ps.sprite.material.dispose(); this.popSprites.splice(i, 1); }
    }
    if (this.gateOpen && this.gateY < 3.4) {
      this.gateY = Math.min(3.4, this.gateY + dt * 3);
      for (const gt of this.gates) gt.group.position.y = this.gateY;
    }
    const t = this.clock;
    this.orbiters.forEach((orb, idx) => {
      orb.rotation.z = t * (0.45 + idx * 0.25) * (idx % 2 ? -1 : 1);
      orb.rotation.y = t * (0.25 + idx * 0.15);
    });
    for (let i = this.dunkBalls.length - 1; i >= 0; i--) {
      const b = this.dunkBalls[i];
      b.t += dt;
      b.vel.y -= 26 * dt;
      b.mesh.position.addScaledVector(b.vel, dt);
      b.mesh.rotation.x += dt * 8;
      if (b.mesh.position.y < 0.15) {
        b.mesh.position.y = 0.15;
        if (Math.abs(b.vel.y) > 1.2) { b.vel.y *= -0.55; b.vel.x *= 0.7; b.vel.z *= 0.7; } else b.vel.y = 0;
      }
      if (b.t > 2.4) { this.world.remove(b.mesh); this.dunkBalls.splice(i, 1); }
    }
    if (this.door) {
      this.door.t += dt;
      const k = Math.min(1, this.door.t * 2);
      this.door.group.scale.setScalar(0.4 + 0.6 * k);
      (this.door.glow.material as THREE.MeshBasicMaterial).opacity = 0.55 + Math.sin(this.door.t * 4) * 0.25;
      if (Math.random() < dt * 6) this.spawnBurst(this.door.x + rand(-2, 2), rand(0.2, 4.5), this.door.z + rand(-0.3, 0.3), '#fef3c7', 2, 1.5, 2, 0.7, 0);
    }
    if (this.darkMode) this.applyDarkness();
    for (const fn of this.animators) fn(t, dt);
    for (const c of this.coinList) {
      c.mesh.rotation.z = t * 3;
      c.mesh.position.y = c.y + Math.sin(t * 3 + c.x) * 0.12;
    }
    for (const pd of this.pads) if (pd.type === 'jump') { const ring = (pd.mesh as THREE.Group).children[2]; if (ring) ring.position.y = 0.2 + ((t * 1.2) % 1) * 1.2; }
    // weather particles follow the camera
    if (this.particles && this.partVel) {
      const pos = this.particles.geometry.attributes.position as THREE.BufferAttribute;
      const a = pos.array as Float32Array;
      const cx = this.player.pos.x, cz = this.player.pos.z;
      const w = this.theme.weather;
      for (let i = 0; i < a.length; i += 3) {
        if (w === 'snow') { a[i] += (this.partVel[i] + this.windX * 0.2) * dt; a[i + 1] -= (1.5 + this.partVel[i + 1]) * dt; }
        else if (w === 'dust') { a[i] += (this.windX * 3 + this.partVel[i] * 4) * dt; a[i + 1] += this.partVel[i + 1] * dt; a[i + 2] += this.partVel[i + 2] * 2 * dt; }
        else if (w === 'rain') { a[i + 1] -= (26 + this.partVel[i + 1] * 12) * dt; a[i] += this.windX * 0.6 * dt; }
        else if (w === 'embers' || w === 'gold' || w === 'bubbles') { a[i + 1] += (1.3 + Math.abs(this.partVel[i + 1]) * 2) * dt; a[i] += (Math.sin(t * 1.5 + i) * 0.4 + this.windX * 0.3) * dt; }
        else if (w === 'sparks') { a[i + 1] += (0.8 + this.partVel[i + 1]) * dt; a[i] += Math.sin(t + i) * 0.2 * dt; }
        else if (w === 'stars') { a[i] += this.partVel[i] * 0.15 * dt; a[i + 1] += Math.sin(t * 0.5 + i) * 0.08 * dt; }
        else { a[i] += Math.sin(t * 0.7 + i) * 0.5 * dt; a[i + 1] += Math.cos(t * 0.9 + i) * 0.3 * dt; }
        if (a[i] - cx > 35) a[i] -= 70; else if (a[i] - cx < -35) a[i] += 70;
        if (a[i + 2] - cz > 35) a[i + 2] -= 70; else if (a[i + 2] - cz < -35) a[i + 2] += 70;
        if (a[i + 1] < 0) a[i + 1] += 20; else if (a[i + 1] > 20) a[i + 1] -= 20;
      }
      pos.needsUpdate = true;
    }
  }

  private animateBots(dt: number) {
    for (const e of this.ents) {
      if (!e.avatar) continue;
      if (e.isDarkKing) { this.animateDarkKing(e, dt); continue; }
      const sp = Math.hypot(e.vel.x, e.vel.z);
      const face = e.stunT > 0 ? e.yaw : e.dashT > 0 ? Math.atan2(e.vel.x, e.vel.z) : e.wishMag > 0.1 ? Math.atan2(e.wishX, e.wishZ) : sp > 0.6 ? Math.atan2(e.vel.x, e.vel.z) : e.yaw;
      e.yaw = face;
      e.phase += dt * (3 + sp * 1.25);
      e.avatar.root.position.copy(e.pos);
      if (e.deathT > 0) {
        // taggers collapsing after the King falls
        e.deathT = Math.max(0, e.deathT - dt);
        const dk = Math.min(1, e.deathT / 0.45);
        e.avatar.root.position.y -= (1 - dk) * 0.5;
        e.avatar.root.rotation.z = (1 - dk) * 1.1;
        if (e.deathT <= 0) { e.avatar.root.visible = false; e.avatar.tag.visible = false; continue; }
      }
      if (e.isBoss && this.bossDead) {
        const k = Math.max(0, this.bossDeathT / 2.0);
        e.avatar.root.scale.setScalar(2.1 * k);
        e.avatar.root.rotation.y += dt * 14;
        e.avatar.root.position.y = e.pos.y - (1 - k) * 1.2;
        setOpacity(e.avatar, Math.max(0.05, k));
        continue;
      }
      let bossDowned = false;
      if (e.isBoss) {
        const av = e.avatar;
        const hu = this.bossHurtT;
        for (const m of av.mats) {
          if (m === av.visorMat) continue;
          m.emissive.setRGB(hu > 0 ? 1 : 0, hu > 0 ? 0.12 : 0, hu > 0 ? 0.1 : 0);
          m.emissiveIntensity = hu > 0 ? Math.min(1, hu * 3) : 0;
        }
        let sc = 2.1, sink = 0;
        if (this.bossDefeated) {
          bossDowned = true;
          this.bossDownT += dt;
          const kk = Math.min(1, this.bossDownT / 0.7);
          sc = 2.1 - 0.4 * kk; sink = 0.25 * kk;
          if (Math.random() < dt * 14) this.spawnBurst(e.pos.x + rand(-0.6, 0.6), e.pos.y + 1.4, e.pos.z + rand(-0.6, 0.6), Math.random() < 0.5 ? '#78716c' : '#fde047', 2, 2, 4, 0.7, 2);
        } else if (this.bossRegenT > 0) {
          this.bossRegenT = Math.max(0, this.bossRegenT - dt);
          const kk = 1 - this.bossRegenT / 1.4;
          const c1 = 1.70158, c3 = c1 + 1;
          const eo = 1 + c3 * Math.pow(kk - 1, 3) + c1 * Math.pow(kk - 1, 2);
          sc = 1.7 + 0.4 * eo;
          if (Math.random() < dt * 16) this.spawnBurst(e.pos.x, e.pos.y + 0.3, e.pos.z, '#fde047', 2, 4, 6, 0.6, 3);
        }
        const pulse = hu > 0 ? 1 + Math.sin(Math.min(1, hu / 0.5) * Math.PI) * 0.14 : 1;
        av.root.scale.setScalar(sc * pulse);
        av.root.position.y = e.pos.y - sink;
        this.bossHurtT = Math.max(0, hu - dt);
      }
      const cur = e.avatar.root.rotation.y;
      let diff = e.yaw - cur;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      e.avatar.root.rotation.y = cur + diff * Math.min(1, dt * 10);
      // lean into turns
      e.avatar.root.rotation.z = lerp(e.avatar.root.rotation.z, clamp(-diff * 0.4, -0.35, 0.35) * Math.min(1, sp / 6), Math.min(1, dt * 8));
      animateAvatar(e.avatar, {
        phase: e.phase, speed01: Math.min(1, sp / 8.5), airborne: !e.onGround, vy: e.vel.y,
        dashing: e.dashT > 0 || e.glideT > 0.3, lean: e.run, land: e.land, out: (e.out && sp < 0.5) || bossDowned,
        stumbled: e.stunT > 0, bossAtk: e.isBoss ? e.bossAtk : 0, enraged: e.isBoss && e.hp < 50,
      }, dt);
      if (e.isBoss && this.bossHurtT > 0) { e.avatar.body.rotation.x -= Math.min(1, this.bossHurtT * 2) * 0.12; }
      setOpacity(e.avatar, (e.invisT > 0 ? 0.1 : e.out ? 0.45 : 1) * (e.deathT > 0 ? Math.min(1, e.deathT / 0.45) : 1));
      e.avatar.tag.visible = e.pos.distanceTo(this.player.pos) > 3.5;
      if (e.dashT > 0 || (e.glideT > 0.2 && sp > 11)) {
        e.ghostT -= dt;
        if (e.ghostT <= 0) { e.ghostT = 0.035; this.spawnGhost(e); }
      }
    }
    for (const d of this.decoys) {
      d.avatar.root.position.copy(d.pos);
      d.avatar.root.rotation.y = Math.atan2(d.vel.x, d.vel.z);
      setOpacity(d.avatar, 0.72 + Math.sin(this.clock * 18) * 0.12);
      animateAvatar(d.avatar, { phase: d.phase, speed01: 1, airborne: d.vy > 0.5 || d.pos.y > 0.2, vy: d.vy, dashing: false, lean: 1, land: 0, out: false }, dt);
    }
  }

  private render(dt: number) {
    if (this.cut && this.cutCam) {
      // cinematic camera: detached from the player, arms hidden
      this.fpArms.visible = false;
      this.fpBall.visible = false;
      this.cineTick(dt);
      // handheld drift + impact shake + slow push-in per shot + dutch tilt
      const j = this.shake * 0.55, t = this.clock;
      this.camera.position.copy(this.cutCam.pos);
      this.camera.position.x += Math.sin(t * 1.9) * 0.09 + rand(-j, j);
      this.camera.position.y += Math.sin(t * 2.7) * 0.06 + rand(-j, j);
      this.camera.lookAt(this.cutCam.look);
      this.camera.rotateZ(Math.sin(t * 0.7) * 0.025 + this.cineKick * 0.004);
      this.camera.fov = 72 - Math.min(16, this.cineShotT * 6) + this.cineKick;
      this.camera.updateProjectionMatrix();
      if (!this.paused) this.shake = Math.max(0, this.shake - dt);
      this.sky.position.copy(this.camera.position);
      this.sun.position.set(0, 60, this.L * 0.5 + 20);
      this.sun.target.position.set(0, 0, this.L * 0.5);
      this.renderer.render(this.scene, this.camera);
      return;
    }
    this.cineTick(dt);
    this.fpArms.visible = true;
    if (this.pendLook.x || this.pendLook.y) {
      this.look(this.pendLook.x, this.pendLook.y, 0.0022);
      this.pendLook.x = this.pendLook.y = 0;
    }
    const p = this.player;
    const sp = Math.hypot(p.vel.x, p.vel.z);
    if (p.onGround) p.phase += dt * (sp * 1.35);
    const s01 = Math.min(1, sp / 9);
    // landing dip spring
    this.dipV += (-this.dipY * 140 - this.dipV * 15) * dt;
    this.dipY += this.dipV * dt;
    const bob = p.onGround ? Math.sin(p.phase) * 0.05 * s01 : 0;
    const sx = this.shake > 0 ? (Math.random() - 0.5) * this.shake * 0.4 : 0;
    const sy = this.shake > 0 ? (Math.random() - 0.5) * this.shake * 0.4 : 0;
    const crouch = p.dashT > 0 ? -0.18 : p.glideT > 0 && p.onGround ? -0.08 : 0;
    this.camera.position.set(p.pos.x + sx, p.pos.y + 1.62 + bob + sy + this.dipY + crouch, p.pos.z);
    this.camera.rotation.y = this.yaw;
    this.camera.rotation.x = this.pitch;
    // roll into strafes & dashes
    const right = new THREE.Vector3(Math.cos(this.yaw), 0, -Math.sin(this.yaw));
    const lat = p.vel.x * right.x + p.vel.z * right.z;
    const targetRoll = clamp(-lat * 0.006, -0.08, 0.08) + (p.dashT > 0 ? clamp(-lat * 0.01, -0.06, 0.06) : 0);
    this.roll = lerp(this.roll, targetRoll, Math.min(1, dt * 8));
    this.camera.rotation.z = this.roll;
    const targetFov = 74 + clamp((sp - 8) * 1.1, 0, 16) + this.dashFx * 6;
    this.fov = lerp(this.fov, targetFov, Math.min(1, dt * (targetFov > this.fov ? 14 : 4)));
    if (Math.abs(this.camera.fov - this.fov) > 0.05) { this.camera.fov = this.fov; this.camera.updateProjectionMatrix(); }
    // first-person arms: swing while running, thrust back during dash
    this.armDash = Math.max(0, this.armDash - dt * 2.6);
    const ad = Math.sin(Math.min(1, this.armDash) * Math.PI * 0.5);
    const [la, ra] = this.fpArms.children;
    const sw = Math.sin(p.phase) * 0.08 * s01;
    // resting low; during a dash both arms punch forward into view, then sweep back
    const punch = Math.sin(Math.min(1, this.armDash * 1.6) * Math.PI);
    const baseY = -0.5 + s01 * 0.06;
    la.position.set(-0.22 + punch * 0.06, baseY + punch * 0.2 + Math.abs(Math.cos(p.phase)) * 0.03 * s01, -0.34 + sw * 1.6 - punch * 0.12 + ad * 0.1);
    ra.position.set(0.22 - punch * 0.06, baseY + punch * 0.2 + Math.abs(Math.sin(p.phase)) * 0.03 * s01, -0.34 - sw * 1.6 - punch * 0.12 + ad * 0.1);
    la.rotation.x = ra.rotation.x = 0.45 - punch * 0.5 + (p.onGround ? 0 : 0.3);
    la.rotation.z = punch * 0.25; ra.rotation.z = -punch * 0.25;
    const raised = !!this.hoop && !this.hoop.dunk;
    if (raised || this.dunkAnim > 0) {
      // arms overhead with the ball on the way up, then slam down on the dunk
      const k = raised ? 1 : Math.min(1, this.dunkAnim / 0.5);
      la.position.set(-0.18, -0.4 + k * 0.34, -0.34); ra.position.set(0.18, -0.4 + k * 0.34, -0.34);
      la.rotation.x = ra.rotation.x = lerp(-0.25, 1.25, k);
      la.rotation.z = -0.2 * k; ra.rotation.z = 0.2 * k;
    }
    this.fpBall.visible = raised;
    if (raised) this.fpBall.position.set(0, 0.3 + Math.sin(this.clock * 12) * 0.012, -0.55);
    if (!raised) this.dunkAnim = Math.max(0, this.dunkAnim - dt);
    const op = p.invisT > 0 ? 0.25 : p.out ? 0.5 : 1;
    this.fpSuitMat.opacity = op;
    this.fpGloveMat.opacity = op;
    this.dashFx = Math.max(0, this.dashFx - dt * 2.2);
    this.shake = Math.max(0, this.shake - dt);
    this.sky.position.copy(this.camera.position);
    this.sun.position.set(p.pos.x + 30, 60, p.pos.z + 20);
    this.sun.target.position.set(p.pos.x, 0, p.pos.z);
    this.renderer.render(this.scene, this.camera);
  }

  private emitHud() {
    const p = this.player;
    const total = this.L + SZ * 2;
    const ch = p.chaser;
    const ab = (id: string, key: string, name: string, icon: string, cd: number, max: number, active = false): AbilityState => ({ id, key, name, icon, cd, max, active });
    const abilities: AbilityState[] = [ab('dash', 'Click', ch ? 'Lunge' : 'Dash', '💨', p.dashCd, this.dashCdFor(p), p.dashT > 0)];
    if (this.has('impulse')) abilities.push(ab('impulse', 'Q', ch ? 'Vortex' : 'Impulse', '🌊', p.impCd, IMP_CD));
    if (this.has('chrono')) abilities.push(ab('chrono', 'T', ch ? 'Chrono' : 'Chrono', '⏳', p.chronoCd, CHRONO_CD));
    if (this.has('oop')) abilities.push(ab('oop', 'E', ch ? 'Pounce' : 'Alley-Oop', '🏀', p.oopCd, OOP_CD, p.oopT > 0));
    if (this.has('invis')) abilities.push(ab('invis', 'R', ch ? 'Phantom' : 'Cloak', '👻', p.invisCd, INVIS_CD, p.invisT > 0));
    if (ch && this.has('shock')) abilities.push(ab('special', 'F', 'Slam', '💥', p.specCd, SPEC_CD));
    if (!ch && this.has('decoy')) abilities.push(ab('special', 'F', 'Decoy', '🎭', p.specCd, SPEC_CD));
    const sp = Math.hypot(p.vel.x, p.vel.z);
    this.cb.onHud({
      phase: this.phase, phaseT: this.phaseT, level: this.level, round: this.round, maxRounds: this.maxRounds,
      timeLeft: Math.max(0, this.timeLeft),
      runners: this.ents.filter((e) => !e.chaser && !e.out).length,
      chasers: this.ents.filter((e) => e.chaser).length,
      role: p.out ? 'out' : ch ? 'chaser' : 'runner',
      safe: p.safe, dir: this.dir, abilities, invisible: p.invisT > 0,
      score: this.score, coins: this.coins,
      crossings: this.s.startAsChaser ? this.tags : this.crossings,
      need: this.s.startAsChaser ? this.chaserNeed() : this.need,
      dots: this.ents.map((e) => ({ p: (e.pos.z + SZ) / total, x: e.pos.x / this.W + 0.5, c: e.chaser, me: e.isPlayer, out: e.out })),
      speedFx: clamp((sp - 9.5) / 8, 0, 1),
      speed: sp,
      dashFx: this.dashFx,
      zoneFrac: SZ / total,
      startAsChaser: this.s.startAsChaser,
      themeName: this.theme.name, themeIcon: this.theme.icon, themeRule: this.theme.rule,
      wind: this.windX,
      gravity: this.theme.gravity,
      boosted: p.boostT > 0 || p.invisT > 0,
      ankleBreaks: this.ankleBreaks,
      gimmicks: this.theme.gimmicks.map((g) => GIMMICK_LABELS[g] ?? g),
      crowns: this.crownsGot,
      crownsNeed: CROWNS_NEED,
      boss: !!this.boss && !this.darkMode,
      power: this.powerT > 0 ? this.powerName : '',
      powerT: this.powerT,
      shielded: p.shieldT > 0,
      bossHp: this.boss ? (this.bossDefeated ? 0 : this.boss.hp) : -1,
      bossWaves: BOSS_WAVES,
      cutscene: !!this.cut,
      canSkipCut: this.canSkipCut(),
      walkOut: this.walkOut,
      darkMode: this.darkMode,
      hearts: this.pHp,
      maxHearts: this.pMaxHp,
      darkPhase: this.darkPhase,
      heartOpen: this.heartState === 'open',
      bossName: this.darkMode ? (this.darkPhase === 3 ? 'THE HUSS GOD' : 'THE DARK HUSS KING') : BOSS_PERSONAS[this.s.difficulty].name,
      bossColor: this.darkMode ? (this.darkPhase === 3 ? '#facc15' : '#f43f5e') : BOSS_PERSONAS[this.s.difficulty].color,
    });
  }

  dispose() {
    this.disposed = true;
    cancelAnimationFrame(this.raf);
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    document.removeEventListener('mousemove', this.onMouseMove);
    document.removeEventListener('mousedown', this.onMouseDown);
    this.renderer.domElement.removeEventListener('contextmenu', this.onContext);
    document.removeEventListener('pointerlockchange', this.onLockChange);
    window.removeEventListener('resize', this.onResize);
    window.removeEventListener('blur', this.onBlur);
    this.cine?.root.remove();
    this.cine = null;
    this.cloudTex?.dispose();
    this.exitLock();
    this.clearWorld();
    this.burstGeo.dispose();
    this.renderer.dispose();
    this.renderer.domElement.remove();
  }
}
