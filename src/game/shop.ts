export interface ShopItem {
  id: string;
  name: string;
  icon: string;
  price: number;
  desc: string;
  kind: 'ability' | 'upgrade';
  key?: string;
  role: 'Runner' | 'Chaser' | 'Both';
}

export const SHOP: ShopItem[] = [
  { id: 'oop', name: 'Alley-Oop', icon: '🏀', price: 180, kind: 'ability', key: 'E', role: 'Both', desc: 'A glowing hoop appears high where you aim. Soar up and DUNK through it for a burst of speed. Can\'t chain with double jump or air dash.' },
  { id: 'djump', name: 'Double Jump', icon: '🦘', price: 150, kind: 'upgrade', role: 'Both', desc: 'Kick off a glowing mid-air shock ring for a second jump.' },
  { id: 'chrono', name: 'Chrono Field', icon: '⏳', price: 200, kind: 'ability', key: 'T', role: 'Both', desc: 'Slam time to a crawl in an 11m field: every chaser near you is slowed for 3 seconds and you get a speed surge. As Chaser it slows every nearby runner instead.' },
  { id: 'impulse', name: 'Impulse Wave', icon: '🌊', price: 220, kind: 'ability', key: 'Q', role: 'Both', desc: 'Runner: blast chasers in front of you back and kill their momentum. Chaser: Vortex Pull that yanks runners toward you.' },
  { id: 'dashcd', name: 'Turbo Dash', icon: '⚡', price: 240, kind: 'upgrade', role: 'Both', desc: 'Dash cooldown is 35% shorter and leaves an energized trail.' },
  { id: 'decoy', name: 'Holo-Decoy', icon: '🎭', price: 260, kind: 'ability', key: 'F', role: 'Runner', desc: 'Deploy a weaving hologram clone. When tagged it explodes in a flash-stun that stuns nearby chasers.' },
  { id: 'shock', name: 'Seismic Slam', icon: '💥', price: 280, kind: 'ability', key: 'F', role: 'Chaser', desc: 'Smash the arena with twin shockwaves that knock airborne runners down and trigger a speed burst.' },
  { id: 'invis', name: 'Phantom Cloak', icon: '👻', price: 320, kind: 'ability', key: 'R', role: 'Both', desc: 'Vanish for 4s with +22% speed. Confuses chasers. Searchlights can expose you.' },
  { id: 'speed', name: 'Swift Sneakers', icon: '👟', price: 400, kind: 'upgrade', role: 'Both', desc: 'Permanently run 8% faster with snappier acceleration.' },
];
