import { useEffect, useRef, useState } from 'react';
import { Game, type GameEvent, type HudState, type LevelResult, type Settings, type Difficulty, DIFFICULTIES } from '../game/Game';
import TouchControls from './TouchControls';
import Shop from './Shop';
import { initAudio, setAudio, sfx } from '../game/audio';

interface Props {
  settings: Settings;
  owned: string[];
  onBuy: (owned: string[], coins: number) => void;
  onToggleSound: () => void;
  startLevel: number;
  score: number;
  coins: number;
  touch: boolean;
  cleared: string[];
  seenCuts: string[];
  onCutSeen: (id: string) => void;
  difficulty: Difficulty;
  onProgress: (p: { score: number; coins: number; level: number; beatBoss?: boolean }) => void;
  onQuit: () => void;
}

interface Feed { id: number; text: string; color: string; t: number }
interface Pop { id: number; amount: number; reason: string }
interface Banner { id: number; text: string; sub?: string; color?: string }

let uid = 0;

export default function GameView({ settings, owned, onBuy, onToggleSound, startLevel, score, coins, touch, cleared, seenCuts, onCutSeen, difficulty, onProgress, onQuit }: Props) {
  const mount = useRef<HTMLDivElement>(null);
  const gameRef = useRef<Game | null>(null);
  const [game, setGame] = useState<Game | null>(null);
  const [hud, setHud] = useState<HudState | null>(null);
  const [feed, setFeed] = useState<Feed[]>([]);
  const [pops, setPops] = useState<Pop[]>([]);
  const [banner, setBanner] = useState<Banner | null>(null);
  const [result, setResult] = useState<LevelResult | null>(null);
  const [locked, setLocked] = useState(false);
  const [paused, setPaused] = useState(!touch);
  const [flash, setFlash] = useState(0);
  const [abilityFlash, setAbilityFlash] = useState<{ id: number; color: string } | null>(null);
  const [shopOpen, setShopOpen] = useState(false);
  const onProgressRef = useRef(onProgress);
  onProgressRef.current = onProgress;
  const onCutSeenRef = useRef(onCutSeen);
  onCutSeenRef.current = onCutSeen;

  useEffect(() => {
    if (!mount.current) return;
    setAudio(settings.sound, settings.voice);
    const g = new Game(mount.current, settings, owned, startLevel, score, coins, {
      onHud: (s) => setHud(s),
      onEvent: (e: GameEvent) => {
        if (e.type === 'feed') {
          const id = ++uid;
          setFeed((f) => [...f.slice(-5), { id, text: e.text, color: e.color, t: Date.now() }]);
          setTimeout(() => setFeed((f) => f.filter((x) => x.id !== id)), 4500);
        } else if (e.type === 'coins') {
          const id = ++uid;
          setPops((p) => [...p, { id, amount: e.amount, reason: e.reason }]);
          setTimeout(() => setPops((p) => p.filter((x) => x.id !== id)), 1600);
        } else if (e.type === 'banner') {
          const id = ++uid;
          setBanner({ id, text: e.text, sub: e.sub, color: e.color });
          setTimeout(() => setBanner((b) => (b && b.id === id ? null : b)), 2300);
        } else if (e.type === 'ankle') {
          // silent in the UI: the 3D badge over the bot is the only feedback
        } else if (e.type === 'abilityFx') {
          const id = ++uid;
          setAbilityFlash({ id, color: e.color });
          setTimeout(() => setAbilityFlash((f) => (f && f.id === id ? null : f)), 650);
        } else if (e.type === 'cutSeen') {
          onCutSeenRef.current(e.id);
        } else if (e.type === 'levelEnd') {
          setResult(e.result);
          const keepLevel = e.result.isFinal || e.result.darkKing;
          onProgressRef.current({ score: g.score, coins: g.coins, level: e.result.passed && !keepLevel ? e.result.level + 1 : e.result.level, beatBoss: !!e.result.isFinal && e.result.passed });
        } else if (e.type === 'tagged') {
          setFlash(Date.now());
        } else if (e.type === 'lock') {
          setLocked(e.locked);
          if (!e.locked && !touch) { g.paused = true; setPaused(true); }
        }
      },
    }, touch, seenCuts);
    g.paused = !touch;
    gameRef.current = g;
    setGame(g);
    return () => { g.dispose(); gameRef.current = null; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => { setAudio(settings.sound, settings.voice); }, [settings.sound, settings.voice]);

  const buy = (id: string, price: number) => {
    const g = gameRef.current;
    if (!g || g.coins < price || owned.includes(id)) return;
    g.coins -= price;
    const list = [...owned, id];
    g.setOwned(list);
    sfx.buy();
    onBuy(list, g.coins);
  };

  const resume = () => {
    const g = gameRef.current;
    if (!g) return;
    initAudio();
    setShopOpen(false);
    g.paused = false;
    setPaused(false);
    g.requestLock();
  };

  const pauseTouch = () => {
    const g = gameRef.current;
    if (!g) return;
    g.paused = true;
    setPaused(true);
  };

  const next = (passed: boolean) => {
    const g = gameRef.current;
    if (!g || !result) return;
    const lvl = passed ? (result.isFinal || result.darkKing ? result.level : result.level + 1) : result.level;
    setResult(null);
    g.startLevel(lvl);
    g.paused = false;
    setPaused(false);
    g.requestLock();
  };

  const showPause = paused && !result && !shopOpen;
  const dkSet = new Set([...cleared, difficulty]);
  const justUnlocked = !!result && !!result.isFinal && !!result.passed && dkSet.size === DIFFICULTIES.length && cleared.length < DIFFICULTIES.length;
  const fmt = (n: number) => n.toLocaleString();

  return (
    <div className="fixed inset-0 bg-black overflow-hidden font-game select-none">
      <div ref={mount} className="absolute inset-0" onClick={() => { if (!touch && !locked && !result) resume(); }} />

      {/* overlays */}
      {hud?.cutscene && (
        <>
          <div className="absolute inset-x-0 top-0 h-[11vh] bg-black pointer-events-none animate-slidein" />
          <div className="absolute inset-x-0 bottom-0 h-[11vh] bg-black pointer-events-none animate-slidein" />
          <div className="absolute inset-0 pointer-events-none" style={{ background: 'radial-gradient(ellipse at center, transparent 55%, rgba(0,0,0,0.55) 100%)' }} />
          {hud.canSkipCut && !showPause && (
            <button
              onClick={(e) => { e.stopPropagation(); gameRef.current?.skipCutscene(); }}
              className="absolute bottom-4 left-4 z-20 flex items-center gap-2 px-3.5 py-2 rounded-xl bg-white/10 hover:bg-white/20 border border-white/30 backdrop-blur-md text-white text-xs sm:text-sm font-bold tracking-wide transition cursor-pointer"
            >
              <span className="px-2 py-0.5 rounded-md bg-white text-slate-950 font-black text-[11px] uppercase shadow">Space</span>
              <span>to skip</span>
            </button>
          )}
        </>
      )}
      {hud?.walkOut && !result && (
        <div className="absolute left-1/2 bottom-[16%] -translate-x-1/2 pointer-events-none rbx-panel px-4 py-2 text-center">
          <div className="font-display text-yellow-300 text-lg sm:text-2xl">🚪 WALK INTO THE DOORWAY</div>
          <div className="text-white/80 text-xs sm:text-sm">The Coliseum is safe now. Head to the glowing door at the far end.</div>
        </div>
      )}
      {hud?.invisible && <div className="absolute inset-0 pointer-events-none" style={{ boxShadow: 'inset 0 0 180px 65px rgba(168,85,247,0.58)' }} />}
      {hud?.shielded && <div className="absolute inset-0 pointer-events-none" style={{ boxShadow: 'inset 0 0 120px 20px rgba(103,232,249,0.5)' }} />}
      {hud?.boosted && !hud.invisible && <div className="absolute inset-0 pointer-events-none" style={{ boxShadow: `inset 0 0 130px 30px ${hud.role === 'chaser' ? 'rgba(249,115,22,0.42)' : 'rgba(56,189,248,0.38)'}` }} />}
      {flash > 0 && <div key={flash} className="absolute inset-0 pointer-events-none bg-red-600 animate-flash" />}
      {abilityFlash && (
        <div key={abilityFlash.id} className="absolute inset-0 pointer-events-none animate-flash" style={{ background: `radial-gradient(ellipse at center, transparent 35%, ${abilityFlash.color} 100%)` }} />
      )}
      {hud && (hud.speedFx > 0.02 || hud.dashFx > 0.05) && (
        <div className="absolute inset-0 pointer-events-none speed-lines" style={{ opacity: Math.min(1, hud.speedFx * 0.9 + hud.dashFx * 0.8) }} />
      )}
      {hud && hud.dashFx > 0.05 && (
        <div className="absolute inset-0 pointer-events-none" style={{ background: `radial-gradient(ellipse at center, transparent 45%, rgba(${hud.role === 'chaser' ? '255,60,70' : '120,200,255'},${0.35 * hud.dashFx}) 100%)` }} />
      )}

      {hud && !hud.cutscene && (
        <>
          {/* theme + wind + gravity */}
          <div className="absolute bottom-24 left-3 pointer-events-none flex flex-col gap-1">
            <div className="rbx-panel px-2.5 py-1 text-white text-xs font-semibold">{hud.themeIcon} {hud.themeName}</div>
            {hud.gimmicks.map((g) => (<div key={g} className="rbx-panel px-2.5 py-1 text-fuchsia-200 text-xs font-bold">{g}</div>))}
            {hud.boss && <div className="rbx-panel px-2.5 py-1 text-yellow-300 text-xs font-black">👑 Wave {Math.min(hud.round, hud.bossWaves)}/{hud.bossWaves} • Crowns {hud.crowns}/{hud.crownsNeed}</div>}
            {hud.power && <div className="rbx-panel px-2.5 py-1 text-cyan-200 text-xs font-black">⚡ {hud.power} {hud.powerT.toFixed(1)}s</div>}
            {Math.abs(hud.wind) > 0.3 && (
              <div className="rbx-panel px-2.5 py-1 text-amber-200 text-xs font-bold">🌬 Wind {hud.wind > 0 ? '→' : '←'} {Math.abs(hud.wind).toFixed(1)}</div>
            )}
            {hud.gravity < 0.95 && (
              <div className="rbx-panel px-2.5 py-1 text-sky-200 text-xs font-bold">🪐 Low-G ({Math.round(hud.gravity * 100)}%)</div>
            )}
            {hud.ankleBreaks > 0 && (
              <div className="rbx-panel px-2.5 py-1 text-yellow-300 text-xs font-bold">🔥 Ankles Broken: {hud.ankleBreaks}</div>
            )}
            <div className="rbx-panel px-2.5 py-1 text-white/90 text-xs font-mono">{hud.speed.toFixed(1)} m/s</div>
          </div>
          {/* crosshair */}
          <div className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 pointer-events-none">
            <div className={`w-2 h-2 rounded-full border-2 ${hud.role === 'chaser' ? 'border-red-400' : 'border-white'} shadow`} />
          </div>

          {/* top-left: role */}
          <div className="absolute top-3 left-3 flex flex-col gap-2 pointer-events-none max-w-[45vw]">
            <div className={`rbx-panel px-3 py-2 flex items-center gap-2 ${hud.role === 'chaser' ? '!bg-red-600/85' : hud.role === 'out' ? '!bg-gray-700/85' : '!bg-blue-600/85'}`}>
              <span className="text-2xl">{hud.role === 'chaser' ? '🦈' : hud.role === 'out' ? '💀' : '🐟'}</span>
              <div>
                <div className="text-white font-black text-sm sm:text-lg leading-none tracking-wide">{hud.role === 'chaser' ? 'CHASER' : hud.role === 'out' ? 'OUT' : 'RUNNER'}</div>
                <div className="text-white/85 text-[10px] sm:text-xs">
                  {hud.darkMode ? (hud.heartOpen ? '💗 DASH THE HEART!' : 'Dash the heart • dodge the shades') : hud.role === 'out' ? 'Join the Chasers next wave' : hud.role === 'chaser' ? (hud.startAsChaser ? `Tags ${hud.crossings}/${hud.need}` : 'Tag every runner!') : hud.safe ? 'Safe! Wait for the round' : hud.boss ? `Slay the King • Wave ${Math.min(hud.round, hud.bossWaves)}/${hud.bossWaves}` : hud.crossings >= hud.need ? `✅ Quota met ${hud.crossings}/${hud.need}` : `Crossings ${hud.crossings}/${hud.need}`}
                </div>
              </div>
            </div>
            {hud.darkMode && (
              <div className="rbx-panel px-3 py-1.5 flex gap-1 text-lg">
                {Array.from({ length: hud.maxHearts }).map((_, i) => (
                  <span key={i} className={i < hud.hearts ? '' : 'opacity-30'}>{i < hud.hearts ? '❤️' : '🖤'}</span>
                ))}
              </div>
            )}
            <div className="rbx-panel px-3 py-1.5 flex gap-3 text-xs sm:text-sm font-bold text-white">
              <span>🐟 {hud.runners}</span>
              <span className="text-red-300">🦈 {hud.chasers}</span>
            </div>
            <div className="flex flex-col gap-1">
              {feed.map((f) => (
                <div key={f.id} className="bg-black/50 rounded-lg px-2 py-1 text-[11px] sm:text-xs font-bold animate-slidein" style={{ color: f.color }}>{f.text}</div>
              ))}
            </div>
          </div>

          {/* top-right: stats */}
          <div className="absolute top-3 right-3 flex flex-col items-end gap-2">
            <div className="rbx-panel px-3 py-1.5 flex items-center gap-2 relative">
              <span className="coin-icon" />
              <span className="text-yellow-300 font-black text-lg sm:text-xl">{fmt(hud.coins)}</span>
              {pops.map((p) => (
                <div key={p.id} className="absolute right-2 top-full mt-1 whitespace-nowrap text-yellow-300 font-black text-base animate-pop drop-shadow">
                  +{p.amount} <span className="text-white text-xs">{p.reason}</span>
                </div>
              ))}
            </div>
            <div className="rbx-panel px-3 py-1.5 text-white font-bold text-xs sm:text-sm text-right">
              <div>Score <span className="text-emerald-300 font-black">{fmt(hud.score)}</span></div>
              <div>Level <span className="text-sky-300 font-black">{hud.level}</span></div>
            </div>
            <div className="flex gap-2 relative z-20">
              <button onClick={(e) => { e.stopPropagation(); onToggleSound(); }} className="rbx-btn rbx-btn-grey !px-3 !py-1 text-sm">{settings.sound ? '🔊' : '🔇'}</button>
              {touch && <button onClick={pauseTouch} className="rbx-btn !px-3 !py-1 text-sm">⏸</button>}
            </div>
          </div>

          {/* top-center: round + track */}
          <div className="absolute top-3 left-1/2 -translate-x-1/2 flex flex-col items-center gap-1 pointer-events-none w-[min(380px,46vw)]">
            <div className="rbx-panel px-4 py-1 text-center w-full">
              <div className="text-white/80 text-[10px] sm:text-xs font-bold">ROUND {hud.round}/{hud.maxRounds}</div>
              <div className={`font-black text-xl sm:text-2xl leading-none ${hud.timeLeft < 6 && hud.phase === 'run' ? 'text-red-400 animate-pulse' : 'text-white'}`}>
                {hud.darkMode ? (hud.phase === 'countdown' ? 'READY' : '⚔ FIGHT') : hud.phase === 'countdown' ? `Ready ${Math.ceil(hud.phaseT)}` : `${Math.ceil(hud.timeLeft)}s`}
              </div>
            </div>
            <div className="relative w-full h-7 rounded-lg overflow-hidden border-2 border-white/70 shadow">
              <div className="absolute inset-y-0 left-0 bg-blue-600" style={{ width: `${hud.zoneFrac * 100}%` }} />
              <div className="absolute inset-y-0 bg-green-600" style={{ left: `${hud.zoneFrac * 100}%`, right: `${hud.zoneFrac * 100}%` }} />
              <div className="absolute inset-y-0 right-0 bg-amber-500" style={{ width: `${hud.zoneFrac * 100}%` }} />
              {hud.dots.map((d, i) => (
                <div
                  key={i}
                  className={`absolute rounded-full -translate-x-1/2 -translate-y-1/2 ${d.me ? 'w-3 h-3 z-10 ring-2 ring-white' : 'w-1.5 h-1.5'} ${d.out ? 'bg-gray-400 opacity-60' : d.c ? 'bg-red-500' : d.me ? 'bg-sky-300' : 'bg-white'}`}
                  style={{ left: `${d.p * 100}%`, top: `${15 + d.x * 70}%` }}
                />
              ))}
              <div className="absolute inset-0 flex items-center justify-center text-white text-xs font-black drop-shadow">
                {hud.dir > 0 ? '▶▶ GO ▶▶' : '◀◀ GO ◀◀'}
              </div>
            </div>
            {hud.bossHp >= 0 && (
              <div className="w-full rbx-panel px-3 py-1.5">
                <div className="flex justify-between text-[10px] font-black text-yellow-300">
                  <span>{hud.bossName}{hud.darkMode ? ` • PHASE ${hud.darkPhase}` : ''}</span><span>{Math.ceil(hud.bossHp)}%</span>
                </div>
                <div className="h-2.5 rounded-full bg-black/50 overflow-hidden mt-0.5">
                  <div className="h-full transition-all duration-300" style={{ width: `${hud.bossHp}%`, background: hud.bossColor }} />
                </div>
              </div>
            )}
          </div>

          {/* abilities (desktop) */}
          {!touch && (
            <div className="absolute bottom-4 left-1/2 -translate-x-1/2 flex gap-2 pointer-events-none">
              <div className="ability-slot">
                <span className="text-2xl">⬆️</span>
                <span className="text-[10px] font-bold">Jump</span>
                <span className="key-badge">Space</span>
              </div>
              {hud.abilities.map((a) => {
                const pct = a.cd > 0 ? a.cd / a.max : 0;
                return (
                  <div key={a.id} className={`ability-slot ${a.active ? 'ring-4 ring-yellow-300' : ''}`}>
                    {pct > 0 && <div className="absolute bottom-0 left-0 right-0 bg-black/65" style={{ height: `${pct * 100}%` }} />}
                    <span className="relative text-2xl">{a.icon}</span>
                    <span className="relative text-[10px] font-bold">{a.name}</span>
                    {pct > 0 && <span className="absolute inset-0 flex items-center justify-center text-xl font-black">{a.cd.toFixed(a.cd < 1 ? 1 : 0)}</span>}
                    <span className="key-badge">{a.key}</span>
                  </div>
                );
              })}
            </div>
          )}
        </>
      )}

      {hud?.darkMode && hud.heartOpen && !result && (
        <div className="absolute left-1/2 top-[24%] -translate-x-1/2 pointer-events-none font-display text-2xl sm:text-4xl text-rose-300 rbx-stroke animate-pulse">💗 HEART EXPOSED — DASH IT!</div>
      )}

      {/* banner */}
      {banner && !result && (
        <div key={banner.id} className="absolute left-1/2 top-[28%] -translate-x-1/2 text-center pointer-events-none animate-banner">
          <div className="font-display text-4xl sm:text-6xl rbx-stroke" style={{ color: banner.color ?? '#fff' }}>{banner.text}</div>
          {banner.sub && <div className="text-white font-semibold text-base sm:text-xl rbx-stroke mt-1 max-w-[80vw] mx-auto">{banner.sub}</div>}
        </div>
      )}

      {touch && hud && !paused && !result && !shopOpen && <TouchControls game={game} abilities={hud.abilities} />}

      {/* pause */}
      {showPause && (
        <div className="absolute inset-0 bg-black/55 flex items-center justify-center z-30 p-4">
          <div className="rbx-card w-full max-w-md text-center">
            <h2 className="text-3xl font-black text-white mb-1">{hud && hud.round === 1 && hud.phase === 'countdown' ? 'Ready?' : 'Paused'}</h2>
            {!touch && (
              <div className="grid grid-cols-2 gap-x-4 gap-y-1 text-left text-sm text-white/90 my-4 bg-black/30 rounded-xl p-3">
                <span><b>WASD</b> Move</span><span><b>Mouse</b> Look</span>
                <span><b>Space</b> Jump (hold = higher)</span><span><b>Left Click</b> Dash / Lunge</span>
                <span><b>Q</b> Impulse / Vortex*</span><span><b>E / R-Click</b> Alley-Oop*</span>
                <span><b>R</b> Phantom Cloak*</span><span><b>T</b> Juke Step*</span><span><b>F</b> Decoy / Slam*</span>
                <span className="col-span-2 text-white/60 text-xs mt-1">Cut sharply or cross-dash right in front of a sprinting chaser to <b>break their ankles</b>! *Unlock in the Shop</span>
              </div>
            )}
            <div className="flex flex-col gap-2">
              <button onClick={resume} className="rbx-btn text-xl">▶ {touch ? 'Resume' : 'Click to Play'}</button>
              <button onClick={() => setShopOpen(true)} className="rbx-btn rbx-btn-blue">🛒 Shop</button>
              <button onClick={onQuit} className="rbx-btn rbx-btn-grey">Quit to Menu</button>
            </div>
          </div>
        </div>
      )}

      {shopOpen && (
        <div className="absolute inset-0 bg-black/60 flex items-center justify-center z-40 p-4">
          <Shop coins={gameRef.current?.coins ?? coins} owned={owned} onBuy={buy} onClose={() => setShopOpen(false)} />
        </div>
      )}

      {/* level result */}
      {result && !shopOpen && (
        <div className="absolute inset-0 bg-black/60 flex items-center justify-center z-30 p-4">
          <div className="rbx-card w-full max-w-md text-center animate-banner">
            <div className="text-6xl mb-1">{result.darkKing && result.passed ? '🌅' : result.isFinal && result.passed ? '👑' : result.lastStanding ? '👑' : result.passed ? '🏆' : '💀'}</div>
            <h2 className={`text-3xl sm:text-4xl font-black ${result.isFinal && result.passed ? 'text-yellow-300' : result.passed ? 'text-emerald-300' : 'text-red-400'}`}>
              {result.darkKing && result.passed
                ? 'THE DARK HUSS KING IS SLAIN!'
                : result.isFinal && result.passed
                ? 'CHAMPION OF HUSS VALLEY!'
                : result.lastStanding
                  ? 'LAST MINNOW STANDING!'
                  : result.passed
                    ? `LEVEL ${result.level} CLEAR!`
                    : 'LEVEL FAILED'}
            </h2>
            <p className="text-white/80 mt-1 text-sm">
              {result.darkKing && result.passed
                ? 'The darkness lifts. The valley is free.'
                : result.isFinal && result.passed
                ? 'You conquered The Huss Coliseum! Keep pushing into Endless Mastery if you dare.'
                : result.passed
                  ? 'Next arena awaits: faster chasers & a brand new twist.'
                  : settings.startAsChaser
                    ? `You needed ${result.need} tags.`
                    : `You needed ${result.need} crossing${result.need > 1 ? 's' : ''} before being tagged.`}
            </p>
            <div className="grid grid-cols-2 gap-2 my-4 text-white">
              <Stat label={settings.startAsChaser ? 'Tags needed' : 'Crossings'} value={`${result.crossings}/${result.need}`} />
              <Stat label={result.ankleBreaks > 0 ? 'Ankles Broken' : 'Tags'} value={result.ankleBreaks > 0 ? `🔥 ${result.ankleBreaks}` : String(result.tags)} />
              <Stat label="Score" value={`+${fmt(result.scoreGained)}`} />
              <Stat label="Coins" value={`+${fmt(result.coinsGained)}`} gold />
            </div>
            <div className="flex flex-col gap-2">
              {result.isFinal && result.passed && (
                <p className="text-sm font-bold mb-3 text-amber-200">👑 {Math.min(dkSet.size, DIFFICULTIES.length)}/{DIFFICULTIES.length} difficulties beaten{justUnlocked ? ' — 🌑 THE DARK HUSS KING IS UNLOCKED! Check Arenas.' : ''}</p>
              )}
              {result.darkKing && result.passed ? null : result.passed ? (
                <button onClick={() => next(true)} className="rbx-btn text-xl">{result.isFinal ? 'Endless Mode ▶' : 'Next Level ▶'}</button>
              ) : (
                <button onClick={() => next(false)} className="rbx-btn text-xl">↻ Retry Level</button>
              )}
              <button onClick={() => setShopOpen(true)} className="rbx-btn rbx-btn-blue">🛒 Shop</button>
              <button onClick={onQuit} className="rbx-btn rbx-btn-grey">Menu</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function Stat({ label, value, gold }: { label: string; value: string; gold?: boolean }) {
  return (
    <div className="bg-black/35 rounded-xl py-2">
      <div className="text-xs text-white/70 font-bold uppercase">{label}</div>
      <div className={`text-xl font-black ${gold ? 'text-yellow-300' : ''}`}>{value}</div>
    </div>
  );
}
