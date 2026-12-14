// The story's 2D layer: a fade to black (or any colour), a flash, a vignette that tightens as dread rises, an expanding shockwave ring, the title card, the dialogue box,
// the prompt line and the big banner. Plain DOM elements made once and updated imperatively each frame from the live bus and the story state (nothing here goes through
// React), so a fade costs a style write. It is also what the Minimal quality tier would use in place of post effects.
import type { EncounterLive } from "@/features/game/encounter/live";
import type { StoryState } from "@/features/game/encounter/story/state";

const rgb = (c: [number, number, number]) => `rgb(${Math.round(c[0] * 255)},${Math.round(c[1] * 255)},${Math.round(c[2] * 255)})`;

export interface Overlay {
  update(live: EncounterLive, story: StoryState, debug: string): void;
  dispose(): void;
}

export function createOverlay(): Overlay {
  const root = document.createElement("div");
  root.style.cssText = "position:fixed;inset:0;z-index:70;pointer-events:none;overflow:hidden;font-family:Georgia,'Times New Roman',serif;color:#f4e8dc";
  const layer = (css: string) => {
    const el = document.createElement("div");
    el.style.cssText = `position:absolute;${css}`;
    root.appendChild(el);
    return el;
  };
  const vignette = layer("inset:0;background:radial-gradient(ellipse at 50% 52%, rgba(0,0,0,0) 45%, rgba(0,0,0,0.95) 110%);opacity:0.35");
  const shock = layer("left:50%;top:50%;width:40vmin;height:40vmin;margin:-20vmin 0 0 -20vmin;border-radius:50%;border:0.9vmin solid rgba(255,190,220,0.9);box-shadow:0 0 6vmin rgba(255,70,140,0.8), inset 0 0 5vmin rgba(255,70,140,0.6);opacity:0");
  const flash = layer("inset:0;opacity:0");
  const fade = layer("inset:0;opacity:0");
  const banner = layer("left:0;right:0;top:34%;text-align:center;font-size:clamp(22px,4.2vw,58px);letter-spacing:0.35em;text-shadow:0 0 22px rgba(255,80,130,0.8),0 3px 10px #000;opacity:0;transition:opacity .5s");
  const title = layer("left:0;right:0;top:41%;text-align:center;font-size:clamp(28px,6vw,84px);letter-spacing:0.28em;font-variant:small-caps;color:#f2d9b8;text-shadow:0 0 30px rgba(200,40,70,0.85),0 4px 14px #000;opacity:0");
  const prompt = layer("left:0;right:0;bottom:6%;text-align:center;font-size:clamp(14px,1.6vw,20px);letter-spacing:0.18em;text-shadow:0 2px 8px #000;opacity:0");
  const dialogue = layer("left:50%;bottom:9%;width:min(820px,86vw);transform:translateX(-50%);padding:18px 26px 20px;background:linear-gradient(180deg,rgba(14,10,22,0.88),rgba(24,12,26,0.92));border:1px solid rgba(214,170,120,0.55);box-shadow:0 0 30px rgba(0,0,0,0.7), inset 0 0 40px rgba(120,20,50,0.25);display:none");
  const speaker = document.createElement("div");
  speaker.style.cssText = "font-size:clamp(13px,1.3vw,17px);letter-spacing:0.3em;text-transform:uppercase;margin-bottom:8px";
  const line = document.createElement("div");
  line.style.cssText = "font-size:clamp(16px,1.9vw,24px);line-height:1.55;min-height:3.1em";
  const more = document.createElement("div");
  more.style.cssText = "text-align:right;font-size:14px;letter-spacing:0.25em;opacity:0.7;margin-top:4px;height:1em";
  dialogue.append(speaker, line, more);
  const debugEl = layer("left:10px;bottom:8px;font:11px ui-monospace,monospace;color:#9aa2d8;opacity:0.8;white-space:pre");
  document.body.appendChild(root);

  let lastLine = "";
  let lastSpeaker = "";
  let lastTitle = "";
  let lastBanner = "";
  let lastPrompt = "";
  return {
    update(live, story, debug) {
      const s = live.screen;
      fade.style.background = rgb(s.fadeColor);
      fade.style.opacity = String(Math.min(1, Math.max(0, s.fade)));
      flash.style.background = `radial-gradient(circle at 50% 52%, rgba(255,255,255,0.95), ${rgb(s.flashColor)} 70%)`;
      flash.style.opacity = String(Math.min(1, Math.max(0, s.flash)) * 0.85);
      vignette.style.opacity = String(Math.min(1, 0.3 + live.dread * 0.5 + s.vignette * 0.4));
      if (s.shock > 0.001) {
        shock.style.left = `${s.shockOrigin[0] * 100}%`;
        shock.style.top = `${s.shockOrigin[1] * 100}%`;
        shock.style.transform = `scale(${0.05 + s.shock * 5.5})`;
        shock.style.opacity = String(Math.max(0, 1 - s.shock) * 0.9);
      } else shock.style.opacity = "0";
      const t = story.ui.title ?? "";
      if (t !== lastTitle) {
        title.textContent = t;
        lastTitle = t;
      }
      title.style.opacity = String(story.ui.title ? story.ui.titleAlpha : 0);
      const b = story.ui.banner ?? "";
      if (b !== lastBanner) {
        banner.textContent = b;
        lastBanner = b;
      }
      banner.style.opacity = b ? "1" : "0";
      const p = story.ui.prompt ?? "";
      if (p !== lastPrompt) {
        prompt.textContent = p;
        lastPrompt = p;
      }
      prompt.style.opacity = p ? "0.92" : "0";
      const d = story.ui.dialogue;
      if (d) {
        dialogue.style.display = "block";
        if (d.speaker !== lastSpeaker) {
          speaker.textContent = d.speaker;
          speaker.style.color = d.speaker.includes("Sovereign") ? "#ff7aa8" : "#9ae8ff";
          lastSpeaker = d.speaker;
        }
        if (d.shown !== lastLine) {
          line.textContent = d.shown;
          lastLine = d.shown;
        }
        more.textContent = d.complete ? (d.index === d.total - 1 ? "E  end" : "E  ▼") : "";
      } else {
        dialogue.style.display = "none";
        lastLine = "";
      }
      debugEl.textContent = debug;
    },
    dispose() {
      root.remove();
    },
  };
}
