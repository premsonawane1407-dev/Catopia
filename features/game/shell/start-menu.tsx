"use client";

import { PawPrint, Play } from "lucide-react";
import { useState } from "react";
import type { Travel } from "../player/interactions";
import { CAT_CHOICES, MOTION_CHOICES, PLACES, QUALITY_CHOICES, TIME_CHOICES, type Choice } from "./pause-menu-model";
import type { GameSettings } from "../settings/settings";

function Setting<T extends string>({ label, value, choices, onChange }: { label: string; value: T; choices: readonly Choice<T>[]; onChange: (value: T) => void }) {
  return <label className="cg-start-setting"><span>{label}</span><select value={value} onChange={(e) => onChange(e.target.value as T)}>{choices.map((choice) => <option key={choice.value} value={choice.value}>{choice.label}</option>)}</select></label>;
}

export function StartMenu({ settings, onChange, onStart }: { settings: GameSettings; onChange: (patch: Partial<GameSettings>) => void; onStart: (place: Travel) => void }) {
  const [selected, setSelected] = useState(PLACES[0]);
  return <div className="cg-pause cg-start" role="dialog" aria-modal="true" aria-labelledby="cg-start-title">
    <section className="cg-start-inner">
      <p className="cg-start-kicker"><PawPrint size={14}/> CATOPIA · A LITTLE WORLD TO WANDER</p>
      <h1 id="cg-start-title" className="cg-pause-title">Choose your journey</h1>
      <p className="cg-start-intro">Pick a place and make the world feel like yours before you set off.</p>
      <div className="cg-start-section"><div className="cg-start-section-head"><span>01 / DESTINATION</span><span>{selected.label}</span></div>
        <div className="cg-start-places" role="group" aria-label="Choose a starting place">{PLACES.map((place) => <button key={place.id} type="button" aria-pressed={selected.id === place.id} className="cg-start-place" data-selected={selected.id === place.id} onClick={() => setSelected(place)}><span>{place.label}</span><small>{place.id === "village" ? "VILLAGE" : place.id.includes("beach") ? "COAST" : place.id.includes("castle") || place.id.includes("hall") ? "KINGDOM" : place.id.toUpperCase().replaceAll("-", " ")}</small></button>)}</div>
      </div>
      <div className="cg-start-section"><div className="cg-start-section-head"><span>02 / YOUR WORLD</span><span>PERSONAL SETTINGS</span></div>
        <div className="cg-start-settings">
          <Setting label="Cat skin" value={settings.cat} choices={CAT_CHOICES} onChange={(cat) => onChange({ cat})}/>
          <Setting label="Graphics" value={settings.quality} choices={QUALITY_CHOICES} onChange={(quality) => onChange({ quality})}/>
          <Setting label="Environment" value={settings.time} choices={TIME_CHOICES} onChange={(time) => onChange({ time})}/>
          <Setting label="Motion" value={settings.motion} choices={MOTION_CHOICES} onChange={(motion) => onChange({ motion})}/>
          <label className="cg-start-setting cg-start-sound"><span>Sound</span><input type="checkbox" checked={!settings.muted} onChange={(e) => onChange({ muted: !e.target.checked })}/></label>
        </div>
      </div>
      <button type="button" className="cg-btn cg-btn--primary cg-start-go" onClick={() => onStart(selected.arrive)}><Play size={16}/> Begin in {selected.label}</button>
      <p className="cg-start-foot">You can adjust these any time from the pause menu.</p>
    </section>
  </div>;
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
