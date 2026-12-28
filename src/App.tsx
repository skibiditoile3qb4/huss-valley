import { useEffect, useState } from 'react';
import GameView from './components/GameView';
import Shop from './components/Shop';
import { initAudio, sfx, setAudio, chant } from './game/audio';
import { DEFAULT_SETTINGS, DIFFICULTIES, type Quality, type Settings } from './game/Game';
import { SHOP } from './game/shop';
import { THEMES, DARK_LEVEL, DARK_THEME } from './game/levels';

const LS = 'hussvalley:v1';

interface Save {
  settings: Settings;
  coins: number;
  best: number;
  level: number;
  owned: string[];
  cleared: string[];
  seenCuts: string[];
  v2?: boolean;
}

function load(): Save {
  try {
    const raw = localStorage.getItem(LS);
    if (raw) {
      const s = JSON.parse(raw);
      const merged: Settings = { ...DEFAULT_SETTINGS, ...s.settings };
      // One-time bump for returning players who still had the old 12-bot default -> 14 bots (15 players)
      if (!s.v2 && merged.botCount === 12) merged.botCount = 14;
      return {
        settings: merged,
        coins: s.coins ?? 0,
        best: s.best ?? 0,
        level: s.level ?? 1,
        owned: (Array.isArray(s.owned) ? s.owned : []).map((id: string) => (id === 'juke' ? 'chrono' : id)),
        cleared: Array.isArray(s.cleared) ? s.cleared : [],
        seenCuts: Array.isArray(s.seenCuts) ? s.seenCuts : [],
        v2: true,
      };
    }
  } catch { /* ignore */ }
  return { settings: DEFAULT_SETTINGS, coins: 0, best: 0, level: 1, owned: [], cleared: [], seenCuts: [], v2: true };
}

const isTouchDevice = () => typeof window !== 'undefined' && ('ontouchstart' in window || navigator.maxTouchPoints > 0) && window.matchMedia('(pointer: coarse)').matches;

export default function App() {
  const [save, setSave] = useState<Save>(load);
  const [screen, setScreen] = useState<'menu' | 'settings' | 'play' | 'help' | 'shop' | 'arenas'>('menu');
  const [runKey, setRunKey] = useState(0);
  const [startLevel, setStartLevel] = useState(1);
  const [runScore, setRunScore] = useState(0);
  const [touch, setTouch] = useState(isTouchDevice);

  useEffect(() => { localStorage.setItem(LS, JSON.stringify(save)); }, [save]);

  const setS = <K extends keyof Settings>(k: K, v: Settings[K]) => setSave((s) => ({ ...s, settings: { ...s.settings, [k]: v } }));

  const play = (level: number) => {
    initAudio();
    setStartLevel(level);
    setRunScore(0);
    setRunKey((k) => k + 1);
    setScreen('play');
  };

  if (screen === 'play') {
    return (
      <GameView
        key={runKey}
        settings={save.settings}
        owned={save.owned}
        onBuy={(owned, coins) => setSave((s) => ({ ...s, owned, coins }))}
        onToggleSound={() => setS('sound', !save.settings.sound)}
        startLevel={startLevel}
        score={runScore}
        coins={save.coins}
        touch={touch}
        cleared={save.cleared}
        seenCuts={save.seenCuts}
        onCutSeen={(id) => setSave((s) => (s.seenCuts.includes(id) ? s : { ...s, seenCuts: [...s.seenCuts, id] }))}
        difficulty={save.settings.difficulty}
        onProgress={({ score, coins, level, beatBoss }) => {
          setRunScore(score);
          setSave((s) => ({
            ...s, coins, best: Math.max(s.best, score), level: Math.max(s.level, Math.min(level, THEMES.length)),
            cleared: beatBoss && !s.cleared.includes(s.settings.difficulty) ? [...s.cleared, s.settings.difficulty] : s.cleared,
          }));
        }}
        onQuit={() => setScreen('menu')}
      />
    );
  }

  const st = save.settings;

  return (
    <div className="min-h-screen w-full font-game menu-bg flex items-center justify-center p-4 overflow-auto">
      <div className="w-full max-w-3xl">
        {/* header */}
        <div className="flex justify-between items-center mb-4">
          <div className="rbx-panel px-3 py-1.5 flex items-center gap-2">
            <span className="coin-icon" />
            <span className="text-yellow-300 font-black text-xl">{save.coins.toLocaleString()}</span>
          </div>
          <div className="rbx-panel px-3 py-1.5 text-white font-bold text-sm">
            🏆 Best <span className="text-emerald-300 font-black">{save.best.toLocaleString()}</span>
          </div>
        </div>

        {screen === 'menu' && (
          <div className="text-center">
            <div className="inline-block -rotate-2 mb-2">
              <h1 className="title-logo text-6xl sm:text-8xl font-black leading-none">HUSS VALLEY</h1>
            </div>
            <p className="text-sky-200/80 font-semibold tracking-[0.3em] uppercase text-xs sm:text-sm mb-6">Sharks &amp; Minnows • Octopus Tag</p>

            <div className="rbx-card max-w-md mx-auto flex flex-col gap-3">
              <button className="rbx-btn text-2xl py-4" onClick={() => play(1)}>▶ PLAY</button>
              {save.level > 1 && (
                <button className="rbx-btn rbx-btn-blue text-lg" onClick={() => play(save.level)}>Continue — Level {save.level}</button>
              )}
              <div className="grid grid-cols-2 gap-3">
                <button className="rbx-btn rbx-btn-blue" onClick={() => setScreen('shop')}>🛒 Shop <span className="text-xs opacity-80">({save.owned.length}/{SHOP.length})</span></button>
                <button className="rbx-btn rbx-btn-grey" onClick={() => setScreen('arenas')}>🏟 Arenas <span className="text-xs opacity-75">({Math.min(save.level, THEMES.length)}/{THEMES.length})</span></button>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <button className="rbx-btn rbx-btn-grey" onClick={() => setScreen('settings')}>⚙ Settings</button>
                <button className="rbx-btn rbx-btn-grey" onClick={() => setScreen('help')}>❓ How to Play</button>
              </div>
              <div className="text-white/80 text-sm mt-1">
                {st.botCount + 1} players ({st.botCount} bots) • {st.difficulty.toUpperCase()} • {st.quality.toUpperCase()} graphics • {touch ? 'Touch' : 'Keyboard + Mouse'}
              </div>
            </div>
          </div>
        )}

        {screen === 'arenas' && (
          <div className="rbx-card text-white max-h-[85vh] overflow-y-auto">
            <div className="flex items-center justify-between mb-3">
              <h2 className="text-3xl font-black">🏟 {THEMES.length} Arenas</h2>
              <span className="text-xs font-bold text-sky-300">Unlocked up to Level {save.level}</span>
            </div>
            <div className="grid sm:grid-cols-2 gap-2.5">
              {THEMES.map((t, idx) => {
                const lvl = idx + 1;
                const unlocked = lvl <= save.level;
                return (
                  <button
                    key={t.id}
                    disabled={!unlocked}
                    onClick={() => play(lvl)}
                    className={`text-left rounded-2xl p-3 border transition flex items-start gap-3 ${
                      t.isFinal
                        ? unlocked
                          ? 'bg-gradient-to-br from-amber-500/30 to-red-700/35 border-yellow-400/70 hover:brightness-110 cursor-pointer'
                          : 'bg-amber-950/30 border-yellow-500/25 opacity-60 cursor-not-allowed'
                        : unlocked
                          ? 'bg-white/5 border-white/20 hover:bg-white/10 cursor-pointer'
                          : 'bg-black/30 border-white/10 opacity-50 cursor-not-allowed'
                    }`}
                  >
                    <span className="text-3xl leading-none mt-0.5">{t.icon}</span>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-black text-base truncate">{lvl}. {t.name}</span>
                        <span className={`text-[10px] font-black px-1.5 py-0.5 rounded ${unlocked ? 'bg-emerald-500/30 text-emerald-300' : 'bg-white/10 text-white/60'}`}>
                          {unlocked ? 'PLAY' : '🔒'}
                        </span>
                      </div>
                      <p className="text-xs text-white/70 mt-0.5">{t.rule}</p>
                    </div>
                  </button>
                );
              })}
            </div>
            {(() => {
              const done = save.cleared.length;
              const unlocked = done >= DIFFICULTIES.length;
              return (
                <button
                  disabled={!unlocked}
                  onClick={() => play(DARK_LEVEL)}
                  className={`mt-3 w-full text-left rounded-2xl p-4 border flex items-center gap-3 ${unlocked ? 'bg-gradient-to-r from-fuchsia-900/60 via-rose-900/50 to-black border-rose-400/60 hover:brightness-110 cursor-pointer' : 'bg-black/40 border-white/10 opacity-70 cursor-not-allowed'}`}
                >
                  <span className="text-4xl">{unlocked ? '🌑' : '🔒'}</span>
                  <div className="flex-1 min-w-0">
                    <div className="font-black text-lg">{unlocked ? 'The Dark Huss King' : '??? The Dark Huss King'}</div>
                    <p className="text-xs text-white/70">{unlocked ? DARK_THEME.rule : `Beat The Huss Coliseum on all five difficulties to unlock it (${done}/${DIFFICULTIES.length}).`}</p>
                    <div className="flex flex-wrap gap-1 mt-1.5">
                      {DIFFICULTIES.map((d) => (
                        <span key={d} className={`text-[10px] font-black px-1.5 py-0.5 rounded uppercase ${save.cleared.includes(d) ? 'bg-emerald-500/30 text-emerald-300' : 'bg-white/10 text-white/50'}`}>{d}</span>
                      ))}
                    </div>
                  </div>
                </button>
              );
            })()}
            <button className="rbx-btn rbx-btn-grey w-full mt-4" onClick={() => setScreen('menu')}>Back</button>
          </div>
        )}

        {screen === 'shop' && (
          <div className="flex justify-center">
            <Shop
              coins={save.coins}
              owned={save.owned}
              onBuy={(id, price) => {
                if (save.coins < price || save.owned.includes(id)) return;
                initAudio();
                sfx.buy();
                setSave((s) => ({ ...s, coins: s.coins - price, owned: [...s.owned, id] }));
              }}
              onClose={() => setScreen('menu')}
            />
          </div>
        )}

        {screen === 'help' && (
          <div className="rbx-card text-white max-h-[85vh] overflow-y-auto">
            <h2 className="text-3xl font-black mb-3">How to Play</h2>
            <ul className="space-y-2 text-sm sm:text-base">
              <li>🐟 <b>Runners</b> must cross the field from one <span className="text-sky-300">safe zone</span> to the other before the timer runs out.</li>
              <li>🦈 <b>Chasers</b> start in the middle and try to tag runners. Tagged players sit out the rest of the wave, then <b>join the chasers</b> next wave.</li>
              <li>🔥 <b>Ankle Breakers:</b> hard-turn while a fast chaser is right on your tail to snap their ankles for a split second. No coins, just pride.</li>
              <li>🪙 Earn <b>coins</b> from crossings, ankle breakers, floating coins &amp; tags—spend them in the <b>Shop</b>!</li>
              <li>👑 Battle through <b>17 unique arenas</b> with their own gimmicks, then face <b>The Huss King</b> in The Huss Coliseum. He has 100 HP and <b>regenerates every wave</b> — collect 5 crowns each wave for <b>3 waves</b> to kill him for good, then walk through the open doorway at the far end to escape!</li>
              <li>🔥 <b>Hardcore</b> difficulty: only <b>Alley-Oop</b> and the permanent upgrades work (no cloak, decoy, chrono, impulse or shock). You get 3 hearts against the King.</li>
              <li>🌑 Beat the Huss Coliseum on <b>all five difficulties</b> to unlock the secret <b>Dark Huss King</b> battle. Dash his heart when exposed (+snap his soul-chains by dashing!). Phase 2: the Giant stalks &amp; reads your movement — bait his swats, then dash his body. He rises again as the <b>Huss God</b> — ride the ascension orbs and dash his glowing core. Then climb the cloud staircase to the throne and ascend. Press <b>Space</b> to skip any cutscene you've already seen.</li>
            </ul>
            <h3 className="text-xl font-black mt-4 mb-2">Abilities</h3>
            <div className="grid sm:grid-cols-2 gap-2 text-sm">
              <div className="bg-black/30 rounded-lg p-2">💨 <b>Dash</b> (Left Click, free): momentum burst toward your aim. Curve it mid-dash with the mouse!</div>
              <div className="bg-black/30 rounded-lg p-2">⏳ <b>Chrono Field</b> (T): slow every chaser within 11m for 3s while you get a speed surge. As Chaser: slow all runners nearby.</div>
              <div className="bg-black/30 rounded-lg p-2">🌊 <b>Impulse Wave / Vortex</b> (Q): knock chasers back &amp; kill their momentum, or yank runners in as Chaser.</div>
              <div className="bg-black/30 rounded-lg p-2">🏀 <b>Alley-Oop</b> (E / Right Click): a glowing hoop appears high where you aim. Soar up and DUNK through it for a speed burst. Chasers get a Pounce instead.</div>
              <div className="bg-black/30 rounded-lg p-2">👻 <b>Phantom Cloak</b> (R): spectral smoke vanish + 22% speed boost that confuses chasers.</div>
              <div className="bg-black/30 rounded-lg p-2">🎭 <b>Holo-Decoy</b> (F, runner): weaving clone that explodes into a flash-stun when tagged!</div>
              <div className="bg-black/30 rounded-lg p-2">💥 <b>Seismic Slam</b> (F, chaser): twin shockwaves that knock airborne runners down &amp; trigger Hunter Frenzy.</div>
              <div className="bg-black/30 rounded-lg p-2 sm:col-span-2">🦘 <b>Double Jump</b> (air ring), ⚡ <b>Turbo Dash</b> &amp; 👟 <b>Swift Sneakers</b>: permanent upgrades.</div>
            </div>
            <button className="rbx-btn mt-4 w-full" onClick={() => setScreen('menu')}>Back</button>
          </div>
        )}

        {screen === 'settings' && (
          <div className="rbx-card text-white max-h-[85vh] overflow-y-auto">
            <h2 className="text-3xl font-black mb-4">Settings</h2>
            <div className="space-y-4">
              <div>
                <div className="font-bold mb-1">Graphics quality</div>
                <div className="grid grid-cols-3 gap-2">
                  {(['low', 'medium', 'high'] as Quality[]).map((q) => (
                    <button key={q} onClick={() => setS('quality', q)}
                      className={`rounded-xl py-2 font-black uppercase text-sm border-2 ${st.quality === q ? 'bg-emerald-500 border-white' : 'bg-black/30 border-white/30'}`}>
                      {q}
                    </button>
                  ))}
                </div>
                <div className="text-xs text-white/60 mt-1">Lagging? Pick Low: lower resolution, no shadows, fewer effects and particles. Applies the next time you start a game.</div>
              </div>
              <Slider label={`Starting players (${st.botCount} bots + you)`} value={st.botCount + 1} min={4} max={31} step={1} unit=" players" onChange={(v) => setS('botCount', v - 1)} />
              <div>
                <div className="font-bold mb-1">Bot difficulty</div>
                <div className="grid grid-cols-5 gap-2">
                  {DIFFICULTIES.map((d) => (
                    <button key={d} onClick={() => setS('difficulty', d)}
                      className={`rounded-xl py-2 font-black uppercase text-sm border-2 ${st.difficulty === d ? 'bg-emerald-500 border-white' : 'bg-black/30 border-white/30'}`}>
                      {d}
                    </button>
                  ))}
                </div>
                <div className="text-xs text-white/60 mt-1">Hardcore: only Alley-Oop (plus permanent upgrades), 3 hearts vs the Dark King. Beat the Huss Coliseum on all five difficulties to unlock the secret boss.</div>
              </div>
              <Slider label="Look sensitivity" value={st.sensitivity} min={0.3} max={2.5} step={0.1} onChange={(v) => setS('sensitivity', v)} />
              <Toggle label="Start as the Chaser" value={st.startAsChaser} onChange={(v) => setS('startAsChaser', v)} />
              <Toggle label="Obstacles" value={st.obstacles} onChange={(v) => setS('obstacles', v)} />
              <Toggle label="Shadows (turn off for speed)" value={st.shadows} onChange={(v) => setS('shadows', v)} />
              <Toggle label="Touch controls" value={touch} onChange={setTouch} />
              <Toggle label="Sound effects" value={st.sound} onChange={(v) => setS('sound', v)} />
              <Toggle label='Voice "Huss Huss Huss" (text-to-speech)' value={st.voice} onChange={(v) => setS('voice', v)} />
              <div className="grid grid-cols-2 gap-2">
                <button className="rbx-btn rbx-btn-grey text-sm" onClick={() => { initAudio(); setAudio(true, st.voice); chant(3); }}>🔊 Test "Huss Huss Huss"</button>
                <button className="rbx-btn rbx-btn-grey text-sm" onClick={() => { initAudio(); setAudio(true, st.voice); sfx.ankleBreak(); }}>🔥 Test Ankle Breaker</button>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3 mt-5">
              <button className="rbx-btn rbx-btn-grey" onClick={() => setSave((s) => ({ ...s, settings: DEFAULT_SETTINGS }))}>Reset</button>
              <button className="rbx-btn" onClick={() => setScreen('menu')}>Done</button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

function Slider({ label, value, min, max, step, unit = '', onChange }: { label: string; value: number; min: number; max: number; step: number; unit?: string; onChange: (v: number) => void }) {
  return (
    <div>
      <div className="flex justify-between font-bold mb-1">
        <span>{label}</span>
        <span className="text-emerald-300">{step < 1 ? value.toFixed(1) : value}{unit}</span>
      </div>
      <input type="range" className="w-full accent-emerald-400" min={min} max={max} step={step} value={value} onChange={(e) => onChange(Number(e.target.value))} />
    </div>
  );
}

function Toggle({ label, value, onChange }: { label: string; value: boolean; onChange: (v: boolean) => void }) {
  return (
    <button onClick={() => onChange(!value)} className="w-full flex justify-between items-center font-bold">
      <span>{label}</span>
      <span className={`w-14 h-8 rounded-full border-2 border-white/60 relative transition ${value ? 'bg-emerald-500' : 'bg-black/40'}`}>
        <span className={`absolute top-0.5 w-6 h-6 rounded-full bg-white transition-all ${value ? 'left-7' : 'left-0.5'}`} />
      </span>
    </button>
  );
}
