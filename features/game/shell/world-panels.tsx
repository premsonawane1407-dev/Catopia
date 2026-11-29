// The two cream panels over the paused game: the shop (buy and sell) and the pack (what the cat carries, the shell collection and the
// fish book). The rules are in progress/; these draw the state and report presses. Both work with the keyboard (Tab, Enter, Esc).
import { Backpack, Coins, Fish, Shell, Store, X } from "lucide-react";
import { useEffect, useRef } from "react";
import { COLLECTION_ITEMS, ITEMS, itemInfo, type ShopEntry, type ShopInfo } from "../progress/items";
import { collectionFound, count, type Progress } from "../progress/progress";

/** The coin counter shown while playing. */
export function CoinChip({ coins }: { coins: number }) {
  return (
    <p className="cg-coins" aria-label={`${coins} coins`}>
      <Coins size={15} strokeWidth={2.2} aria-hidden="true" />
      <span>{coins}</span>
    </p>
  );
}

function PanelFrame({ title, icon, onClose, children, labelId }: { title: string; icon: React.ReactNode; onClose: () => void; children: React.ReactNode; labelId: string }) {
  const first = useRef<HTMLButtonElement>(null);
  useEffect(() => first.current?.focus(), []);
  return (
    <div className="cg-panel-backdrop" role="dialog" aria-modal="true" aria-labelledby={labelId}>
      <div className="cg-panel">
        <header className="cg-panel-head">
          <span aria-hidden="true">{icon}</span>
          <h2 id={labelId}>{title}</h2>
          <button ref={first} type="button" className="cg-panel-close" onClick={onClose} aria-label="Close">
            <X size={18} strokeWidth={2.4} />
          </button>
        </header>
        {children}
      </div>
    </div>
  );
}

const REASONS: Record<string, string> = { "too-poor": "Not enough coins.", full: "You cannot carry any more of that.", "not-enough": "You do not have enough.", "not-for-sale": "That is not for sale.", "not-wanted": "Marlin does not buy that.", "needs-more": "You will need the rod first." };
export const tradeMessage = (reason: string): string => REASONS[reason] ?? "That did not work.";

export interface ShopPanelProps {
  shop: ShopInfo;
  progress: Progress;
  message: string | null;
  onBuy: (entry: ShopEntry) => void;
  onSell: (item: string) => void;
  onClose: () => void;
}

export function ShopPanel({ shop, progress, message, onBuy, onSell, onClose }: ShopPanelProps) {
  const sellable = ITEMS.filter((i) => i.sell > 0 && shop.buys.includes(i.kind) && count(progress, i.id) > 0);
  return (
    <PanelFrame title={shop.name} icon={<Store size={20} strokeWidth={2.2} />} onClose={onClose} labelId="cg-shop-title">
      <p className="cg-panel-note">{shop.greeting}</p>
      <p className="cg-panel-purse">
        <Coins size={16} strokeWidth={2.2} aria-hidden="true" /> You have <strong>{progress.coins}</strong> coins
      </p>
      <div className="cg-panel-cols">
        <section aria-label="Buy">
          <h3>Buy</h3>
          <ul className="cg-panel-list">
            {shop.sells.map((e) => {
              const info = itemInfo(e.item);
              const owned = info?.kind === "tool" && count(progress, e.item) > 0;
              const locked = e.requires !== undefined && count(progress, e.requires) === 0;
              return (
                <li key={`${e.item}-${e.count}`}>
                  <span className="cg-panel-name">
                    {info?.name}
                    {e.count > 1 ? ` x${e.count}` : ""}
                    <small>{info?.about}</small>
                  </span>
                  <button type="button" className="cg-panel-btn" disabled={owned || locked || progress.coins < e.price} onClick={() => onBuy(e)}>
                    {owned ? "Have it" : locked ? "Needs a rod" : `${e.price} coins`}
                  </button>
                </li>
              );
            })}
          </ul>
        </section>
        <section aria-label="Sell">
          <h3>Sell</h3>
          {sellable.length === 0 ? (
            <p className="cg-panel-empty">Nothing to sell yet. Fish and shells are welcome here.</p>
          ) : (
            <ul className="cg-panel-list">
              {sellable.map((i) => (
                <li key={i.id}>
                  <span className="cg-panel-name">
                    {i.name} x{count(progress, i.id)}
                  </span>
                  <button type="button" className="cg-panel-btn" onClick={() => onSell(i.id)}>
                    Sell one for {i.sell}
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
      <p className="cg-panel-message" role="status">
        {message ?? " "}
      </p>
    </PanelFrame>
  );
}

export function PackPanel({ progress, onClose }: { progress: Progress; onClose: () => void }) {
  const carried = ITEMS.filter((i) => count(progress, i.id) > 0 && i.kind !== "fish" && !COLLECTION_ITEMS.includes(i.id));
  const fish = ITEMS.filter((i) => i.kind === "fish");
  const collected = collectionFound(progress);
  return (
    <PanelFrame title="Your pack" icon={<Backpack size={20} strokeWidth={2.2} />} onClose={onClose} labelId="cg-pack-title">
      <p className="cg-panel-purse">
        <Coins size={16} strokeWidth={2.2} aria-hidden="true" /> <strong>{progress.coins}</strong> coins
      </p>
      <div className="cg-panel-cols">
        <section aria-label="Carrying">
          <h3>Carrying</h3>
          {ITEMS.every((i) => count(progress, i.id) === 0) ? (
            <p className="cg-panel-empty">Nothing yet. There is plenty to find on the beach.</p>
          ) : (
            <ul className="cg-panel-list">
              {[...carried, ...ITEMS.filter((i) => (i.kind === "fish" || COLLECTION_ITEMS.includes(i.id)) && count(progress, i.id) > 0)].map((i) => (
                <li key={i.id}>
                  <span className="cg-panel-name">
                    {i.name} x{count(progress, i.id)}
                    <small>{i.about}</small>
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>
        <section aria-label="Collections">
          <h3>
            <Shell size={15} strokeWidth={2.2} aria-hidden="true" /> Shells and treasures: {collected} of {COLLECTION_ITEMS.length}
          </h3>
          <ul className="cg-panel-grid">
            {COLLECTION_ITEMS.map((id) => {
              const found = progress.found.includes(id);
              return (
                <li key={id} data-found={found ? "true" : "false"} title={found ? itemInfo(id)?.name : "Not found yet"}>
                  {found ? itemInfo(id)?.name : "?"}
                </li>
              );
            })}
          </ul>
          <h3>
            <Fish size={15} strokeWidth={2.2} aria-hidden="true" /> Fish book
          </h3>
          <ul className="cg-panel-list cg-panel-compact">
            {fish.map((i) => (
              <li key={i.id}>
                <span className="cg-panel-name">{progress.caught[i.id] ? i.name : "Not caught yet"}</span>
                <span className="cg-panel-count">{progress.caught[i.id] ?? 0}</span>
              </li>
            ))}
          </ul>
        </section>
      </div>
    </PanelFrame>
  );
}
