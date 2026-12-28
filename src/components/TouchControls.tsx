import { useRef, useState } from 'react';
import type { Game, AbilityState } from '../game/Game';

interface Props {
  game: Game | null;
  abilities: AbilityState[];
}

export default function TouchControls({ game, abilities }: Props) {
  const joyId = useRef<number | null>(null);
  const joyOrigin = useRef({ x: 0, y: 0 });
  const [knob, setKnob] = useState<{ ox: number; oy: number; dx: number; dy: number } | null>(null);
  const lookId = useRef<number | null>(null);
  const lookLast = useRef({ x: 0, y: 0 });

  const onJoyDown = (e: React.PointerEvent) => {
    if (joyId.current !== null) return;
    joyId.current = e.pointerId;
    (e.target as HTMLElement).setPointerCapture(e.pointerId);
    joyOrigin.current = { x: e.clientX, y: e.clientY };
    setKnob({ ox: e.clientX, oy: e.clientY, dx: 0, dy: 0 });
  };
  const onJoyMove = (e: React.PointerEvent) => {
    if (joyId.current !== e.pointerId) return;
    let dx = e.clientX - joyOrigin.current.x;
    let dy = e.clientY - joyOrigin.current.y;
    const max = 55;
    const len = Math.hypot(dx, dy);
    if (len > max) { dx = (dx / len) * max; dy = (dy / len) * max; }
    setKnob((k) => (k ? { ...k, dx, dy } : k));
    game?.setMove(dx / max, -dy / max);
  };
  const onJoyUp = (e: React.PointerEvent) => {
    if (joyId.current !== e.pointerId) return;
    joyId.current = null;
    setKnob(null);
    game?.setMove(0, 0);
  };

  const onLookDown = (e: React.PointerEvent) => {
    if (lookId.current !== null) return;
    lookId.current = e.pointerId;
    (e.target as HTMLElement).setPointerCapture(e.pointerId);
    lookLast.current = { x: e.clientX, y: e.clientY };
  };
  const onLookMove = (e: React.PointerEvent) => {
    if (lookId.current !== e.pointerId) return;
    game?.look(e.clientX - lookLast.current.x, e.clientY - lookLast.current.y);
    lookLast.current = { x: e.clientX, y: e.clientY };
  };
  const onLookUp = (e: React.PointerEvent) => {
    if (lookId.current === e.pointerId) lookId.current = null;
  };

  const has = (id: string) => abilities.some((a) => a.id === id);
  const btn = (id: string, label: string, cls: string) => {
    const a = abilities.find((x) => x.id === id);
    const pct = a && a.cd > 0 ? a.cd / a.max : 0;
    return (
      <button
        key={id}
        onPointerDown={(e) => { e.stopPropagation(); game?.action(id); }}
        className={`absolute rounded-2xl border-2 border-white/70 bg-black/45 text-white font-bold flex flex-col items-center justify-center overflow-hidden select-none active:scale-95 ${cls}`}
      >
        {pct > 0 && <div className="absolute bottom-0 left-0 right-0 bg-black/60" style={{ height: `${pct * 100}%` }} />}
        <span className="relative text-xl leading-none">{a?.icon ?? '⬆️'}</span>
        <span className="relative text-[9px] uppercase mt-0.5">{a?.name ?? label}</span>
        {pct > 0 && <span className="absolute inset-0 flex items-center justify-center text-sm">{Math.ceil(a!.cd)}</span>}
      </button>
    );
  };

  return (
    <div className="absolute inset-0 z-10 select-none" style={{ touchAction: 'none' }}>
      {/* look area (right side) */}
      <div className="absolute right-0 top-0 bottom-0 w-[60%]" onPointerDown={onLookDown} onPointerMove={onLookMove} onPointerUp={onLookUp} onPointerCancel={onLookUp} />
      {/* joystick area */}
      <div className="absolute left-0 bottom-0 w-[40%] h-[65%]" onPointerDown={onJoyDown} onPointerMove={onJoyMove} onPointerUp={onJoyUp} onPointerCancel={onJoyUp}>
        {!knob && (
          <div className="absolute left-10 bottom-10 w-28 h-28 rounded-full border-2 border-white/40 bg-white/10 flex items-center justify-center pointer-events-none">
            <span className="text-white/60 text-xs font-bold">MOVE</span>
          </div>
        )}
      </div>
      {knob && (
        <div className="fixed pointer-events-none" style={{ left: knob.ox - 60, top: knob.oy - 60 }}>
          <div className="w-[120px] h-[120px] rounded-full border-2 border-white/50 bg-white/10" />
          <div className="absolute w-12 h-12 rounded-full bg-white/80 shadow-lg" style={{ left: 36 + knob.dx, top: 36 + knob.dy }} />
        </div>
      )}
      {/* buttons */}
      <div className="absolute right-3 bottom-3 w-64 h-64 pointer-events-none [&>button]:pointer-events-auto">
        <button
          onPointerDown={(e) => { e.stopPropagation(); game?.action('jump'); }}
          onPointerUp={() => game?.releaseJump()}
          className="absolute right-2 bottom-2 w-20 h-20 rounded-full border-2 border-white/80 bg-emerald-500/70 text-white font-black text-sm active:scale-95"
        >JUMP</button>
        {btn('dash', 'Dash', 'right-24 bottom-1 w-16 h-16')}
        {has('impulse') && btn('impulse', 'Wave', 'right-20 bottom-20 w-14 h-14')}
        {has('chrono') && btn('chrono', 'Chrono', 'right-[10.5rem] bottom-[6.5rem] w-14 h-14')}
        {has('oop') && btn('oop', 'Oop', 'right-1 bottom-24 w-16 h-16')}
        {has('invis') && btn('invis', 'Cloak', 'right-1 bottom-[10.5rem] w-14 h-14')}
        {has('special') && btn('special', 'Special', 'right-[10.5rem] bottom-3 w-14 h-14')}
      </div>
    </div>
  );
}
