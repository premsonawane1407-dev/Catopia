"use client";

import { PawPrint, Volume2, VolumeX } from "lucide-react";
import { useCallback, useEffect, useRef, useState, type CSSProperties, type KeyboardEvent } from "react";
import type { Travel } from "../player/interactions";
import { PLACES } from "./pause-menu-model";
import { interpretMenuKey, JOURNEY, lineCount, mainEntries, nextLine, optionRows, optionStep, placeNote, type MenuScreen } from "./start-menu-model";
import type { GameSettings } from "../settings/settings";

const MOTES = Array.from({ length: 14 }, (_, i) => ({ left: (i * 37 + 11) % 100, size: 2 + ((i * 7) % 4), delay: -((i * 5.3) % 22), duration: 16 + ((i * 3) % 11) }));

/**
 * The main menu, the way a game's is: the world itself behind it, slowly drifting; the name of the game top left; a short quiet list bottom left. A first visit reads
 * "New Game", a visit with something already found reads "Continue"; "Journey" starts somewhere else and "Options" is the cat, the sound and the picture. The arrow keys (or
 * W and S) choose, Enter or Space takes it, Left and Right change a setting, Escape goes back; the mouse and a touch work too. Focus is the selection, so a screen reader
 * hears each line as it is chosen.
 */
export function StartMenu({ settings, onChange, onStart, onMove, onSound, returning }: { settings: GameSettings; onChange: (patch: Partial<GameSettings>) => void; onStart: (place: Travel) => void; onMove?: (step: 1 | -1) => void; /** Turns the sound on or off (the shell unlocks the audio first, so the click is heard). Without it the setting is simply changed. */ onSound?: (on: boolean) => void; returning: boolean }) {
  const [screen, setScreen] = useState<MenuScreen>("main");
  const [index, setIndex] = useState(0);
  const [remembered, setRemembered] = useState(0);
  const list = useRef<HTMLElement>(null);
  const count = lineCount(screen, returning);

  const focusLine = useCallback((i: number) => {
    const el = list.current?.querySelectorAll<HTMLButtonElement>("[data-line]")[i];
    el?.focus({ preventScroll: false });
  }, []);
  // Each screen opens with a line chosen: the first one, or (coming back) the one that was taken.
  useEffect(() => {
    focusLine(index);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only when the screen changes (the index is where it opens)
  }, [screen, focusLine]);

  const go = (next: MenuScreen) => {
    setRemembered(screen === "main" ? index : remembered);
    setScreen(next);
    setIndex(next === "main" ? remembered : 0);
    onMove?.(1);
  };
  const back = () => {
    setScreen("main");
    setIndex(remembered);
    onMove?.(-1);
  };
  const choose = (i: number, quiet = false) => {
    setIndex(i);
    if (!quiet && i !== index) onMove?.(i > index ? 1 : -1);
  };

  const toggleSound = () => {
    const on = settings.muted;
    if (onSound) onSound(on);
    else onChange({ muted: !on });
  };

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.altKey || event.ctrlKey || event.metaKey) return;
    const action = interpretMenuKey(event.key, screen);
    if (action.kind === "none") return;
    event.preventDefault();
    event.stopPropagation();
    if (action.kind === "sound") toggleSound();
    else if (action.kind === "move") {
      const next = nextLine(index, action.delta, count);
      choose(next);
      focusLine(next);
    } else if (action.kind === "step") {
      const patch = optionStep(settings, index, action.direction);
      if (patch) {
        onChange(patch);
        onMove?.(action.direction);
      }
    } else back();
  };

  const focusProps = (i: number) => ({
    "data-line": "",
    "data-selected": index === i,
    "aria-current": index === i ? ("true" as const) : undefined,
    onFocus: () => choose(i),
    onMouseEnter: () => {
      if (index !== i) focusLine(i);
    },
    style: { "--i": i } as CSSProperties,
  });

  const entries = mainEntries(returning);
  const highlighted = screen === "journey" ? JOURNEY[index] : undefined;
  const note = highlighted ? placeNote(highlighted.id) : null;

  return (
    <div className="cg-front" role="dialog" aria-modal="true" aria-label="Catopia main menu" data-screen={screen} onKeyDown={onKeyDown}>
      <div className="cg-front-shade" aria-hidden="true" />
      <div className="cg-front-motes" aria-hidden="true">
        {MOTES.map((m, i) => (
          <i key={i} style={{ left: `${m.left}%`, width: m.size, height: m.size, animationDelay: `${m.delay}s`, animationDuration: `${m.duration}s` }} />
        ))}
      </div>

      <header className="cg-front-title">
        <span className="cg-front-crest" aria-hidden="true">
          <PawPrint size={26} strokeWidth={1.5} />
        </span>
        <h1 className="cg-front-wordmark">Catopia</h1>
        <p className="cg-front-tagline">
          <i aria-hidden="true" />
          <span>A little world to wander</span>
          <i aria-hidden="true" />
        </p>
      </header>

      <button type="button" className="cg-front-sound" data-on={!settings.muted} aria-pressed={!settings.muted} aria-label={settings.muted ? "Sound is off. Turn it on." : "Sound is on. Turn it off."} onClick={toggleSound}>
        {settings.muted ? <VolumeX size={20} strokeWidth={1.6} aria-hidden="true" /> : <Volume2 size={20} strokeWidth={1.6} aria-hidden="true" />}
        <span className="cg-front-sound-text">Sound <b>{settings.muted ? "Off" : "On"}</b></span>
      </button>

      <nav ref={list} className="cg-front-list" aria-label={screen === "main" ? "Main menu" : screen === "journey" ? "Choose where to begin" : "Options"} key={screen}>
        {screen === "main" &&
          entries.map((entry, i) => (
            <button key={entry.id} type="button" className="cg-front-line" {...focusProps(i)} onClick={() => (entry.id === "play" ? onStart(PLACES[0].arrive) : go(entry.id))}>
              <span className="cg-front-mark" aria-hidden="true" />
              <span className="cg-front-label">{entry.label}</span>
            </button>
          ))}
        {screen === "journey" && (
          <>
            {JOURNEY.map((place, i) => (
              <button key={place.id} type="button" className="cg-front-line" {...focusProps(i)} onClick={() => onStart(place.arrive)}>
                <span className="cg-front-mark" aria-hidden="true" />
                <span className="cg-front-label">{place.label}</span>
                <small className="cg-front-note">{placeNote(place.id).kind}</small>
              </button>
            ))}
            <button type="button" className="cg-front-line cg-front-back" {...focusProps(JOURNEY.length)} onClick={back}>
              <span className="cg-front-mark" aria-hidden="true" />
              <span className="cg-front-label">Back</span>
            </button>
          </>
        )}
        {screen === "options" && (
          <>
            {optionRows(settings).map((row, i) => (
              <button
                key={row.id}
                type="button"
                className="cg-front-line cg-front-option"
                {...focusProps(i)}
                onClick={() => {
                  const patch = optionStep(settings, i, 1);
                  if (patch) {
                    onChange(patch);
                    onMove?.(1);
                  }
                }}
                aria-label={`${row.label}: ${row.value}. Left and right change it.`}
              >
                <span className="cg-front-mark" aria-hidden="true" />
                <span className="cg-front-label">{row.label}</span>
                <span className="cg-front-value">
                  <b aria-hidden="true">‹</b>
                  <em>{row.value}</em>
                  <b aria-hidden="true">›</b>
                </span>
              </button>
            ))}
            <button type="button" className="cg-front-line cg-front-back" {...focusProps(optionRows(settings).length)} onClick={back}>
              <span className="cg-front-mark" aria-hidden="true" />
              <span className="cg-front-label">Back</span>
            </button>
          </>
        )}
      </nav>

      {screen === "main" && entries[index] && (
        <p className="cg-front-blurb" key={entries[index].id} aria-hidden="true">
          {entries[index].note}
        </p>
      )}
      {screen === "journey" && highlighted && note && (
        <aside className="cg-front-detail" key={highlighted.id} aria-live="polite">
          <p className="cg-front-detail-kind">{note.kind}</p>
          <h2 className="cg-front-detail-name">{highlighted.label}</h2>
          <p className="cg-front-detail-note">{note.note}</p>
          <p className="cg-front-detail-go">Enter to begin here</p>
        </aside>
      )}

      <footer className="cg-front-hints" aria-hidden="true">
        <span><kbd>↑</kbd><kbd>↓</kbd> Choose</span>
        <span><kbd>Enter</kbd> Select</span>
        <span><kbd>M</kbd> Sound</span>
        {screen === "options" && <span><kbd>←</kbd><kbd>→</kbd> Change</span>}
        {screen !== "main" && <span><kbd>Esc</kbd> Back</span>}
      </footer>
    </div>
  );
}

export function DestinationDialog({ region, onChoose, onCancel }: { region: string; onChoose: (place: Travel) => void; onCancel: () => void }) {
  const titleId = "cg-destination-title";
  const places = PLACES.filter((place) => place.arrive.map !== region || region === "pawsfield");
  return <div className="cg-pause cg-destination" role="dialog" aria-modal="true" aria-labelledby={titleId}>
    <section className="cg-start-inner cg-destination-inner"><p className="cg-start-kicker"><PawPrint size={14}/> WAYFINDER · SIGNPOST</p><h2 id={titleId} className="cg-pause-title">Go somewhere?</h2><p className="cg-start-intro">Choose a place to travel to. Your cat will arrive at its entrance.</p>
      <div className="cg-destination-list">{places.map((place) => <button key={place.id} type="button" className="cg-destination-place" onClick={() => onChoose(place.arrive)}><span>{place.label}</span><b aria-hidden="true">→</b></button>)}</div>
      <button type="button" className="cg-destination-cancel" onClick={onCancel}>Stay here</button>
    </section>
  </div>;
}
