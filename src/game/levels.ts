export type Layout = 'scatter' | 'pillars' | 'open' | 'trenches' | 'platforms' | 'dunes' | 'rings' | 'craters' | 'foundry' | 'skyway' | 'coliseum';
export type Weather = 'none' | 'snow' | 'dust' | 'fireflies' | 'sparks' | 'embers' | 'stars' | 'gold' | 'rain' | 'bubbles';
export type FloorStyle = 'stripes' | 'grid' | 'moon' | 'magma' | 'coliseum';
export type Gimmick =
  | 'pendulum' | 'sweeper' | 'crusher' | 'vortex' | 'portal' | 'lava' | 'geyser' | 'tornado'
  | 'updraft' | 'meteor' | 'lightning' | 'searchlight' | 'reverse' | 'boss' | 'mine' | 'conveyor' | 'bumper' | 'rod' | 'current' | 'darkking';

export interface Theme {
  id: string;
  name: string;
  rule: string;
  icon: string;
  skyTop: string;
  skyBottom: string;
  fog: string;
  fogNear: number;
  fogFar: number;
  grassA: string;
  grassB: string;
  zoneA: string;
  zoneB: string;
  wall: string;
  obstacle: string[];
  hemi: number;
  sun: number;
  sunColor: string;
  night: boolean;
  layout: Layout;
  weather: Weather;
  floor: FloorStyle;
  friction: number;
  accel: number;
  drag: number;
  gravity: number;
  wind: number;
  jumpPads: number;
  speedPads: number;
  extraChasers: number;
  speedMul: number;
  gimmicks: Gimmick[];
  isFinal?: boolean;
}

const base = {
  friction: 9, accel: 7, drag: 3.0, gravity: 1, wind: 0, jumpPads: 0, speedPads: 0, extraChasers: 0, speedMul: 1,
  night: false, weather: 'none' as Weather, floor: 'stripes' as FloorStyle, hemi: 1.0, sun: 1.6, sunColor: '#fff4e0',
  gimmicks: [] as Gimmick[],
};

export const THEMES: Theme[] = [
  {
    ...base, id: 'valley', name: 'Green Valley', icon: '🌿', rule: 'Classic field. Learn the ropes and grab the glowing power orbs.',
    skyTop: '#3b8eea', skyBottom: '#cfe9ff', fog: '#cfe9ff', fogNear: 90, fogFar: 300,
    grassA: '#4f9d4a', grassB: '#5aac54', zoneA: '#2563eb', zoneB: '#f59e0b', wall: '#e5e7eb',
    obstacle: ['#e2e8f0', '#cbd5e1', '#f8fafc'], layout: 'scatter',
  },
  {
    ...base, id: 'grove', name: 'Pillar Grove', icon: '🏛️', rule: 'Pillars and a giant swinging wrecking ball. Mind the pendulums.',
    skyTop: '#5b7fd6', skyBottom: '#f3e6d0', fog: '#efe2cc', fogNear: 70, fogFar: 240,
    grassA: '#6e9c4f', grassB: '#7aa95a', zoneA: '#0f766e', zoneB: '#b45309', wall: '#d6c7a8',
    obstacle: ['#e7dcc4', '#d9ccb0', '#f1e8d6'], layout: 'pillars', weather: 'fireflies', gimmicks: ['pendulum'],
  },
  {
    ...base, id: 'ice', name: 'Frozen Lake', icon: '❄️', rule: 'ICE! Slide your dashes and watch for frost geysers.',
    skyTop: '#7fb6e6', skyBottom: '#eef7ff', fog: '#e6f3ff', fogNear: 60, fogFar: 220,
    grassA: '#cfe8f7', grassB: '#bfe0f3', zoneA: '#1d4ed8', zoneB: '#7c3aed', wall: '#f8fafc',
    obstacle: ['#a5d8ff', '#c7e9ff', '#8ecdf7'], layout: 'open', weather: 'snow', gimmicks: ['geyser', 'mine'],
    friction: 0.7, accel: 1.9, drag: 0.35, hemi: 1.15,
  },
  {
    ...base, id: 'trenches', name: 'The Trenches', icon: '🧱', rule: 'Long walls with gaps, plus crushing blocks sliding through the gaps.',
    skyTop: '#55708f', skyBottom: '#c9d3dc', fog: '#bfc9d2', fogNear: 60, fogFar: 230,
    grassA: '#6b7f4a', grassB: '#748a52', zoneA: '#334155', zoneB: '#9a3412', wall: '#9ca3af',
    obstacle: ['#8b8f97', '#a1a5ad', '#7c818a'], layout: 'trenches', gimmicks: ['crusher'],
  },
  {
    ...base, id: 'sunset', name: 'Sunset Boost', icon: '🌅', rule: 'Jump pads, speed strips and rising updraft columns to ride.',
    skyTop: '#f46b45', skyBottom: '#fcd59a', fog: '#f7b98a', fogNear: 70, fogFar: 260,
    grassA: '#7a9a3f', grassB: '#86a748', zoneA: '#be185d', zoneB: '#ea580c', wall: '#fde7c8',
    obstacle: ['#ffd7a8', '#ffc58a', '#ffe7c9'], layout: 'platforms', sunColor: '#ffc89a', jumpPads: 6, speedPads: 5, gimmicks: ['updraft'],
  },
  {
    ...base, id: 'arcade', name: 'Arcade Overdrive', icon: '🕹️', rule: 'Conveyor lanes help or hinder you (they flip with each wave). Pinball bumpers ricochet everyone. Pick your lane!',
    skyTop: '#1e1b4b', skyBottom: '#7e22ce', fog: '#312e81', fogNear: 55, fogFar: 210,
    grassA: '#0f172a', grassB: '#22d3ee', zoneA: '#22d3ee', zoneB: '#f472b6', wall: '#6366f1',
    obstacle: ['#f472b6', '#22d3ee', '#facc15'], layout: 'open', weather: 'sparks', floor: 'grid',
    speedPads: 3, hemi: 0.9, sun: 1.0, sunColor: '#c7d2fe', gimmicks: ['conveyor', 'bumper'],
  },
  {
    ...base, id: 'night', name: 'Midnight Run', icon: '🌙', rule: 'Darkness. Searchlights expose your cloak, so hide in the shadows.',
    skyTop: '#05070f', skyBottom: '#1b2340', fog: '#0b1022', fogNear: 12, fogFar: 46,
    grassA: '#1f3b2a', grassB: '#244531', zoneA: '#1e3a8a', zoneB: '#713f12', wall: '#334155',
    obstacle: ['#334155', '#3f4b5f', '#2a3546'], layout: 'scatter', night: true, weather: 'fireflies', gimmicks: ['searchlight'],
    hemi: 0.4, sun: 0.4, sunColor: '#9fb4ff',
  },
  {
    ...base, id: 'storm', name: 'Dust Storm', icon: '🌪️', rule: 'Shifting crosswinds and a roaming tornado that flings bodies around.',
    skyTop: '#a8875a', skyBottom: '#e8cf9f', fog: '#d9bd8a', fogNear: 25, fogFar: 110,
    grassA: '#c9a86a', grassB: '#d3b475', zoneA: '#7c2d12', zoneB: '#365314', wall: '#b08d5a',
    obstacle: ['#b8935d', '#a9844f', '#c7a46c'], layout: 'dunes', weather: 'dust', wind: 5, speedMul: 0.97, gimmicks: ['tornado'],
  },
  {
    ...base, id: 'neon', name: 'Neon Grid', icon: '💠', rule: 'Gravity vortex wells pull everyone in. Portals scramble your route.',
    skyTop: '#0d0624', skyBottom: '#3e1569', fog: '#1f0d42', fogNear: 55, fogFar: 210,
    grassA: '#120e2b', grassB: '#06b6d4', zoneA: '#06b6d4', zoneB: '#ec4899', wall: '#a855f7',
    obstacle: ['#8b5cf6', '#06b6d4', '#f43f5e'], layout: 'rings', weather: 'sparks', floor: 'grid',
    speedPads: 6, jumpPads: 4, extraChasers: 1, hemi: 0.85, sun: 1.0, sunColor: '#d8b4fe', gimmicks: ['vortex', 'portal'],
  },
  {
    ...base, id: 'moon', name: 'Lunar Base', icon: '🪐', rule: 'LOW GRAVITY and meteor strikes. Glowing circles mean incoming!',
    skyTop: '#02040a', skyBottom: '#131d36', fog: '#0b1224', fogNear: 65, fogFar: 240,
    grassA: '#64748b', grassB: '#475569', zoneA: '#38bdf8', zoneB: '#f59e0b', wall: '#94a3b8',
    obstacle: ['#cbd5e1', '#94a3b8', '#64748b'], layout: 'craters', weather: 'stars', floor: 'moon',
    gravity: 0.54, friction: 6.5, drag: 1.8, jumpPads: 4, hemi: 0.95, sun: 1.35, sunColor: '#e2e8f0', gimmicks: ['meteor'],
  },
  {
    ...base, id: 'abyss', name: 'Abyss Currents', icon: '🐙', rule: 'Underwater! Giant currents flip direction, bubble columns lift you. Ride the flow.',
    skyTop: '#042f2e', skyBottom: '#0e7490', fog: '#0b4f6c', fogNear: 14, fogFar: 80,
    grassA: '#115e59', grassB: '#0f766e', zoneA: '#06b6d4', zoneB: '#f472b6', wall: '#164e63',
    obstacle: ['#fb7185', '#f97316', '#fde68a'], layout: 'dunes', weather: 'bubbles',
    friction: 5, accel: 4.5, drag: 1.2, gravity: 0.62, hemi: 0.95, sun: 1.1, sunColor: '#a5f3fc', gimmicks: ['current', 'updraft'],
  },
  {
    ...base, id: 'foundry', name: 'Magma Foundry', icon: '🌋', rule: 'Conveyor belts drag you toward erupting lava pools. Dash across, or ride the eruption!',
    skyTop: '#1c0707', skyBottom: '#9a280e', fog: '#521409', fogNear: 35, fogFar: 160,
    grassA: '#1c1917', grassB: '#f97316', zoneA: '#ea580c', zoneB: '#eab308', wall: '#44403c',
    obstacle: ['#292524', '#3f3632', '#57241a'], layout: 'foundry', weather: 'embers', floor: 'magma',
    speedPads: 7, jumpPads: 3, extraChasers: 1, speedMul: 1.05, hemi: 0.75, sun: 1.25, sunColor: '#fdba74', gimmicks: ['lava', 'conveyor', 'crusher'],
  },
  {
    ...base, id: 'skyway', name: 'Sky Citadel', icon: '☁️', rule: 'Ride the updraft columns up to the decks, then let the crosswind carry your jumps.',
    skyTop: '#1d4ed8', skyBottom: '#fef3c7', fog: '#fde68a', fogNear: 65, fogFar: 250,
    grassA: '#e0f2fe', grassB: '#bae6fd', zoneA: '#0284c7', zoneB: '#d97706', wall: '#f8fafc',
    obstacle: ['#ffffff', '#fef3c7', '#e0f2fe'], layout: 'skyway', weather: 'gold',
    jumpPads: 9, speedPads: 4, wind: 3.4, gravity: 0.85, hemi: 1.2, sun: 1.7, sunColor: '#fffbeb', gimmicks: ['updraft'],
  },
  {
    ...base, id: 'carnival', name: 'Carnival Chaos', icon: '🎡', rule: 'Sweeper bars at different speeds, pinball bumpers and trampolines. Hop the bars, bounce the posts!',
    skyTop: '#f97316', skyBottom: '#fde68a', fog: '#fdba74', fogNear: 80, fogFar: 280,
    grassA: '#e11d48', grassB: '#f43f5e', zoneA: '#facc15', zoneB: '#22c55e', wall: '#fef3c7',
    obstacle: ['#fde047', '#f472b6', '#60a5fa'], layout: 'open', weather: 'gold', floor: 'stripes',
    jumpPads: 8, sunColor: '#fff7ed', gimmicks: ['sweeper', 'bumper'],
  },
  {
    ...base, id: 'rift', name: 'Quantum Rift', icon: '🌌', rule: 'Reverse-gravity zones throw you upward. Portals shuffle your route.',
    skyTop: '#0f0320', skyBottom: '#4c1d95', fog: '#2e1065', fogNear: 50, fogFar: 200,
    grassA: '#1e1b4b', grassB: '#312e81', zoneA: '#d946ef', zoneB: '#14b8a6', wall: '#7c3aed',
    obstacle: ['#a855f7', '#6366f1', '#ec4899'], layout: 'platforms', weather: 'stars', floor: 'grid',
    hemi: 0.8, sun: 0.9, sunColor: '#e9d5ff', gimmicks: ['reverse', 'portal', 'vortex'],
  },
  {
    ...base, id: 'thunder', name: 'Thunder Peak', icon: '⛈️', rule: 'Lightning rods charge, then strike everyone nearby (airborne too). A tornado roams the field.',
    skyTop: '#1e293b', skyBottom: '#475569', fog: '#334155', fogNear: 40, fogFar: 200,
    grassA: '#334155', grassB: '#3f4f63', zoneA: '#0ea5e9', zoneB: '#eab308', wall: '#64748b',
    obstacle: ['#475569', '#64748b', '#94a3b8'], layout: 'dunes', weather: 'rain', wind: 3, hemi: 0.6, sun: 0.6, sunColor: '#cbd5e1',
    gimmicks: ['rod', 'tornado'],
  },
  {
    ...base, id: 'coliseum', name: 'The Huss Coliseum', icon: '👑', rule: 'FINAL BOSS. The Huss King regenerates every wave — 5 crowns per wave, 3 waves to kill him!',
    skyTop: '#120318', skyBottom: '#7f1d1d', fog: '#320b24', fogNear: 55, fogFar: 240,
    grassA: '#1c1629', grassB: '#f59e0b', zoneA: '#eab308', zoneB: '#ef4444', wall: '#d97706',
    obstacle: ['#2e243d', '#b45309', '#7f1d1d', '#f59e0b'], layout: 'coliseum', weather: 'gold', floor: 'coliseum',
    jumpPads: 7, speedPads: 7, wind: 2.8, extraChasers: 0, speedMul: 1.08,
    hemi: 0.9, sun: 1.5, sunColor: '#fde68a', isFinal: true, gimmicks: ['boss'],
  },
];

export const TOTAL_LEVELS = THEMES.length;

/** Secret level: only unlocked by beating the Huss Coliseum on all five difficulties. */
export const DARK_LEVEL = TOTAL_LEVELS + 1;

export const DARK_THEME: Theme = {
  ...base, id: 'darkking', name: 'The Dark Huss King', icon: '🌑', rule: 'Just you and the Dark Huss King. Dash his heart, then survive the Giant — and what rises after...',
  skyTop: '#7f1d1d', skyBottom: '#f97316', fog: '#7c2d12', fogNear: 40, fogFar: 170,
  grassA: '#0a0608', grassB: '#b91c1c', zoneA: '#7f1d1d', zoneB: '#7f1d1d', wall: '#1c1017',
  obstacle: ['#2a1420', '#3b1d2e', '#4c1d30'], layout: 'pillars', weather: 'embers', floor: 'magma',
  hemi: 1.0, sun: 1.2, sunColor: '#fdba74', gimmicks: ['darkking'],
};

export function themeFor(level: number): Theme {
  if (level >= DARK_LEVEL) return DARK_THEME;
  return THEMES[(level - 1) % THEMES.length];
}
