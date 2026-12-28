import { SHOP } from '../game/shop';

interface Props {
  coins: number;
  owned: string[];
  onBuy: (id: string, price: number) => void;
  onClose: () => void;
}

export default function Shop({ coins, owned, onBuy, onClose }: Props) {
  return (
    <div className="rbx-card text-white w-full max-w-2xl max-h-[90vh] overflow-y-auto">
      <div className="flex items-center justify-between mb-3 gap-2">
        <h2 className="text-3xl font-black">🛒 Ability Shop</h2>
        <div className="rbx-panel px-3 py-1.5 flex items-center gap-2">
          <span className="coin-icon" />
          <span className="text-yellow-300 font-black text-xl">{coins.toLocaleString()}</span>
        </div>
      </div>
      <p className="text-white/70 text-sm mb-4">Dash (Left Click / Shift) is free. Earn coins by crossing the field, breaking bots' ankles, picking up coins &amp; tagging runners, then power up here!</p>
      <div className="grid sm:grid-cols-2 gap-3">
        {SHOP.map((it) => {
          const have = owned.includes(it.id);
          const afford = coins >= it.price;
          return (
            <div key={it.id} className={`rounded-2xl p-3 border-2 flex gap-3 ${have ? 'bg-emerald-900/40 border-emerald-400/60' : 'bg-black/30 border-white/15'}`}>
              <div className="text-4xl w-14 h-14 flex items-center justify-center rounded-xl bg-white/10 shrink-0">{it.icon}</div>
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="font-black text-lg leading-tight">{it.name}</span>
                  {it.key && <span className="text-[10px] font-black bg-yellow-400 text-black rounded px-1.5">{it.key}</span>}
                  <span className={`text-[10px] font-bold rounded px-1.5 ${it.role === 'Chaser' ? 'bg-red-600' : it.role === 'Runner' ? 'bg-blue-600' : 'bg-purple-600'}`}>{it.role}</span>
                </div>
                <p className="text-xs text-white/75 mt-0.5">{it.desc}</p>
                <div className="mt-2">
                  {have ? (
                    <span className="text-emerald-300 font-black text-sm">✔ OWNED</span>
                  ) : (
                    <button
                      disabled={!afford}
                      onClick={() => onBuy(it.id, it.price)}
                      className={`rbx-btn !py-1 !px-3 text-sm flex items-center gap-1.5 ${!afford ? 'opacity-50 !cursor-not-allowed' : ''}`}
                    >
                      <span className="coin-icon !w-4 !h-4" /> {it.price}
                    </button>
                  )}
                </div>
              </div>
            </div>
          );
        })}
      </div>
      <button className="rbx-btn rbx-btn-grey w-full mt-4" onClick={onClose}>Back</button>
    </div>
  );
}
