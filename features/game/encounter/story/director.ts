// The director of Act I: Rebirth. It gives every state of the encounter controller its cinematic (a timeline of values written to the live bus and the story state, and
// named cues for sound and effects), and the few moments that need the player (using the throne, pressing on through the dialogue, the fight, sitting down) their
// interaction. It draws nothing: the scene reads the live bus and the story state every frame. Every cinematic ends by asking the controller to move on from its own state,
// so a second ask (a timeline finishing twice, a mashed key) is refused by the controller and does nothing.
import { EncounterController } from "../controller";
import { ENCOUNTER_STATES } from "../states";
import type { EncounterLive } from "../live";
import type { EncounterState } from "../states";
import { Timeline, ease } from "../timeline";
import { DialogueRunner } from "./dialogue";
import { HALL } from "./layout";
import type { StoryState } from "./state";

const FLASH_FALL = 2.4;

export class StoryDirector {
  readonly dialogue = new DialogueRunner();
  /** The cat is at the foot of the hall where the throne can be used; the scene sets this. */
  nearThrone = false;
  private timeline: Timeline | null = null;
  /** The sub-state of the last scene: standing before the throne, sitting, seated, getting up. */
  private seat: "stand" | "sitting" | "seated" | "rising" = "stand";
  private seatTimeline: Timeline | null = null;
  private off: Array<() => void> = [];

  constructor(
    readonly controller: EncounterController,
    readonly live: EncounterLive,
    readonly story: StoryState,
  ) {
    this.register();
  }

  // ---------------------------------------------------------------------------------------------------------------------------------------------- driving

  /** Feeds in `dt` real seconds: the controller steps its fixed time (which ticks the cinematics), the dialogue types, and the flash and shock fall away. */
  update(dt: number): void {
    const scaled = dt * this.story.timeScale;
    this.controller.update(scaled);
    if (this.controller.state === "DIALOGUE") this.dialogue.update(scaled);
    if (this.controller.state === "DIALOGUE") this.story.ui.dialogue = this.dialogue.view();
    if (this.controller.started && !this.controller.finished) this.story.player.t += scaled;
    const s = this.live.screen;
    s.flash = Math.max(0, s.flash - scaled * FLASH_FALL);
    this.live.stateTime = this.controller.stateTime;
    this.live.state = this.controller.state;
    if (this.seatTimeline) this.seatTimeline.update(scaled);
    this.updateExplorePrompt();
  }

  private updateExplorePrompt(): void {
    if (this.controller.state === "EXPLORATION" && !this.controller.started && !this.controller.finished) this.story.ui.prompt = this.nearThrone ? "E   Awaken the throne" : null;
  }

  /** The player pressed the use key (E, a pad button, a tap on the prompt). What it does depends on where the story is. */
  interact(): void {
    const c = this.controller;
    switch (c.state) {
      case "EXPLORATION":
        if (this.nearThrone && !c.started && !c.finished) c.begin();
        break;
      case "DIALOGUE":
        if (this.dialogue.advance()) {
          this.story.ui.dialogue = null;
          this.story.ui.prompt = null;
          c.advanceFrom("DIALOGUE");
        }
        break;
      case "THRONE_INTERACTION_AFTER_VICTORY":
        this.sit();
        break;
      default:
        // everything else is a cinematic; a press does nothing (and does not skip it)
        break;
    }
  }

  /** The fight reports the Sovereign has fallen. */
  bossDefeated(): void {
    this.controller.advanceFrom("BOSS_COMBAT");
  }

  /** The fight reports the Knight has fallen: the phase starts again, which is a count, never a new state. */
  playerDefeated(): void {
    this.story.retries = this.controller.retryCombat();
  }

  /**
   * For testing only: starts the act in `state` with everything the states before it would have set (the world's condition, who is visible, the void), since a jump
   * skips their enter handlers. The run is marked jumped by the controller.
   */
  jump(state: EncounterState): void {
    const i = ENCOUNTER_STATES.indexOf(state);
    const at = (s: EncounterState) => ENCOUNTER_STATES.indexOf(s);
    const { live, story } = this;
    this.reset();
    if (i >= at("THRONE_INTERACTION")) {
      live.active = true;
      live.inputLocked = true;
    }
    if (i >= at("AWAKENING")) story.player.mode = "stand";
    if (i > at("AWAKENING")) {
      story.kitten.pose = "walk";
      story.kitten.along = 1;
      story.kitten.glow = 1;
    }
    if (i > at("BOSS_TRANSFORMATION")) {
      story.kitten.visible = false;
      story.boss.visible = true;
      story.boss.intro = 1;
      story.boss.casts = 1;
    }
    if (i > at("PLAYER_DEATH")) story.player.mode = "fallen";
    if (i > at("PLAYER_REVIVAL")) story.player.mode = "stand";
    if (i > at("CHARACTER_TRANSFORMATION")) {
      story.player.visible = false;
      live.hideCat = true;
      story.knight.visible = true;
      story.knight.reveal = 1;
    }
    if (i >= at("VOID_REVEAL") && i <= at("VOID_COLLAPSE")) {
      live.worldVisible = false;
      live.voidMix = 1;
      live.dissolve.radius = 26;
    }
    if (i >= at("VOID_COLLAPSE")) {
      story.boss.visible = false;
      story.boss.dissolve = 1;
    }
    if (i > at("BOSS_COMBAT") && i < at("VOID_COLLAPSE")) story.boss.crack = 1;
    if (i === at("BOSS_COMBAT") || i === at("BOSS_DEFEAT")) live.hud.bossVisible = true;
    this.controller.jumpTo(state);
  }

  /** Back to the start of the whole act. */
  reset(): void {
    this.timeline = null;
    this.seatTimeline = null;
    this.seat = "stand";
    this.dialogue.reset();
    this.controller.reset();
  }

  dispose(): void {
    for (const o of this.off) o();
    this.off = [];
  }

  // ---------------------------------------------------------------------------------------------------------------------------------------------- the acts

  private cue(name: string): void {
    this.story.cues.push(name);
  }

  /** Registers one cinematic: builds its timeline when the state begins, ticks it, and moves the encounter on when it has played out. */
  private cinematic(state: EncounterState, build: (tl: Timeline) => void, enter?: () => void): void {
    this.off.push(
      this.controller.on(state, {
        enter: () => {
          enter?.();
          const tl = new Timeline();
          build(tl);
          this.timeline = tl;
        },
        tick: (dt) => {
          const tl = this.timeline;
          if (!tl) return;
          tl.update(dt);
          if (tl.done) {
            this.timeline = null;
            this.controller.advanceFrom(state);
          }
        },
      }),
    );
  }

  private register(): void {
    const { live, story } = this;
    const c = this.controller;

    // ---- the cat uses the throne: control is taken, and it walks to where it will stand for everything that follows
    this.cinematic(
      "THRONE_INTERACTION",
      (tl) => tl.at(0.9, () => {}),
      () => {
        live.active = true;
        live.inputLocked = true;
        story.ui.prompt = null;
        story.player.walkTo = [HALL.fightKnight[0], HALL.fightKnight[2]];
        this.cue("use");
      },
    );

    // ---- the throne wakes: the hall turns wrong, the flames go down, the kitten stirs, stands, and comes down the steps
    this.cinematic(
      "AWAKENING",
      (tl) => {
        tl.span(0, 7, (p) => (live.dread = p), ease.in)
          .span(0, 9, (p) => (live.trauma = 0.1 + 0.4 * p))
          .span(0.5, 6, (p) => (live.flameDim = 0.85 * p))
          .span(3, 7, (p) => {
            live.redGlow = p;
            story.kitten.glow = p;
          })
          .at(0.2, () => this.cue("rumble"))
          .at(2, () => {
            story.kitten.pose = "wake";
            this.cue("creak");
          })
          .at(4.5, () => (story.kitten.pose = "stand"))
          .at(6, () => (story.kitten.pose = "walk"))
          .span(6, 10, (p) => (story.kitten.along = p), ease.inOut)
          .at(10, () => {});
      },
      () => {
        story.player.walkTo = null;
        story.player.mode = "stand";
      },
    );

    // ---- the kitten bursts and the Sovereign steps out of the dark; she throws a blast
    this.cinematic("BOSS_TRANSFORMATION", (tl) => {
      tl.at(1.5, () => {
        story.kitten.visible = false;
        story.boss.visible = true;
        live.screen.flash = 1;
        live.screen.flashColor = [1, 0.4, 0.5];
        this.cue("boom");
      })
        .span(1.5, 4, (p) => (story.boss.intro = p), ease.out)
        .span(1.5, 4.5, (p) => (live.trauma = 1 - 0.7 * p))
        .span(1.5, 3.2, (p) => {
          live.screen.shock = p;
          live.screen.shockOrigin = [0.62, 0.5];
        })
        .at(3.3, () => (live.screen.shock = 0))
        .at(3.85, () => {
          story.boss.casts++;
          this.cue("blast");
        })
        .at(5.25, () => {
          live.screen.flash = 1;
          live.screen.flashColor = [1, 0.15, 0.25];
          story.player.mode = "struck";
          story.player.t = 0;
          this.cue("death");
        })
        .at(6.1, () => {
          story.player.mode = "fallen";
          story.player.t = 0;
        })
        .span(5, 7, (p) => (live.trauma = 0.3 + 0.6 * p))
        .at(7, () => {});
    });

    // ---- the blast kills the cat; the screen goes to black
    this.cinematic("PLAYER_DEATH", (tl) => {
      tl.span(0, 2, (p) => (live.trauma = 0.9 * (1 - p)))
        .span(2.5, 4.5, (p) => (live.screen.fade = p))
        .at(5, () => {});
    });

    // ---- black, and the title
    this.cinematic(
      "ACT_TITLE",
      (tl) => {
        tl.at(1, () => this.cue("title"))
          .span(1, 2.4, (p) => (story.ui.titleAlpha = p))
          .span(4.4, 5.5, (p) => (story.ui.titleAlpha = 1 - p))
          .at(5.5, () => (story.ui.title = null));
      },
      () => {
        live.screen.fade = 1;
        story.ui.title = "ACT I : REBIRTH";
        story.ui.titleAlpha = 0;
        // behind the black, the hall is quiet again
        live.trauma = 0;
        live.dread = 0.35;
        live.redGlow = 0.25;
        live.flameDim = 0.4;
      },
    );

    // ---- light comes back; the fallen cat is lit from within and gets up
    this.cinematic(
      "PLAYER_REVIVAL",
      (tl) => {
        tl.span(0, 2.2, (p) => (live.screen.fade = 1 - p), ease.out)
          .at(0.5, () => this.cue("revive"))
          .at(3, () => {
            live.screen.flash = 0.8;
            live.screen.flashColor = [0.6, 0.85, 1];
            this.cue("lightning");
          })
          .at(4.5, () => {
            live.screen.flash = 1;
            live.screen.flashColor = [0.7, 0.9, 1];
            this.cue("lightning");
          })
          .at(5.4, () => {
            story.player.mode = "stand";
            story.player.t = 0;
          })
          .at(6, () => {});
      },
      () => {
        story.player.mode = "revive";
        story.player.t = 0;
      },
    );

    // ---- the cat is a knight
    this.cinematic("CHARACTER_TRANSFORMATION", (tl) => {
      tl.span(0, 2.5, (p) => (live.trauma = 0.1 + 0.3 * p))
        .at(2.6, () => {
          story.player.visible = false;
          live.hideCat = true;
          story.knight.visible = true;
          live.screen.flash = 1;
          live.screen.flashColor = [0.75, 0.92, 1];
          live.screen.shock = 0.01;
          this.cue("transform");
        })
        .span(2.6, 3.6, (p) => (live.screen.shock = p))
        .at(3.7, () => (live.screen.shock = 0))
        .span(2.6, 5.2, (p) => (story.knight.reveal = p), ease.out)
        .at(3, () => this.cue("blade"))
        .span(2.6, 6, (p) => (live.trauma = 0.4 * (1 - p)))
        .at(6, () => {});
    });

    // ---- they talk; the player moves it on
    this.off.push(
      c.on("DIALOGUE", {
        enter: () => {
          this.dialogue.reset();
          story.ui.dialogue = this.dialogue.view();
          story.ui.prompt = "E   continue";
          live.inputLocked = true;
        },
      }),
    );

    // ---- the world comes apart
    this.cinematic(
      "WORLD_COLLAPSE",
      (tl) => {
        tl.at(0, () => this.cue("collapse"))
          .span(0, 6.5, (p) => (live.dissolve.radius = 26 * p), ease.in)
          .span(0, 8, (p) => (live.trauma = 0.25 + 0.35 * p))
          .span(0, 5, (p) => (live.dread = 0.9 * (1 - p)))
          .span(1.5, 6.5, (p) => (live.voidMix = p), ease.inOut)
          .at(6.6, () => (live.worldVisible = false))
          .at(8, () => {});
      },
      () => {
        live.dissolve.active = true;
        live.dissolve.reverse = false;
        live.dissolve.radius = 0;
        live.dissolve.center = [HALL.fightKnight[0], 0, HALL.fightKnight[2]];
        live.dissolve.edge = 2.2;
      },
    );

    // ---- the void: the sky, the water, the stage
    this.cinematic(
      "VOID_REVEAL",
      (tl) => {
        tl.at(0, () => this.cue("stars"))
          .span(0, 7, (p) => (live.trauma = 0.2 * (1 - p)))
          .at(5.2, () => (story.ui.banner = "THE FALLEN SOVEREIGN"))
          .at(7, () => {
            story.ui.banner = null;
            live.hud.visible = true;
          })
          .at(7, () => {});
      },
      () => {
        live.worldVisible = false;
        live.dissolve.active = false;
        live.voidMix = 1;
        live.hud.bossVisible = true;
        live.hud.bossName = "The Fallen Sovereign";
      },
    );

    // ---- the fight: the player has control; the fight's own simulation decides how it ends
    this.off.push(
      c.on("BOSS_COMBAT", {
        enter: () => {
          live.inputLocked = false;
          live.hud.visible = true;
          story.ui.banner = null;
          story.ui.prompt = null;
          live.trauma = 0;
          this.cue("fight");
        },
        exit: () => {
          live.hud.visible = false;
          live.inputLocked = true;
        },
      }),
    );

    // ---- she falls and comes apart
    this.cinematic(
      "BOSS_DEFEAT",
      (tl) => {
        tl.at(0, () => (story.timeScale = 0.3))
          .at(2.2, () => (story.timeScale = 1))
          .span(0, 3, (p) => (story.boss.crack = p))
          .at(3, () => this.cue("disintegrate"))
          .span(3, 7.2, (p) => (story.boss.dissolve = p), ease.in)
          .span(0, 7.2, (p) => (live.trauma = 0.2 + 0.4 * p))
          .at(7.2, () => {
            live.screen.flash = 1;
            live.screen.flashColor = [1, 0.85, 0.95];
          })
          .at(7.6, () => (story.boss.visible = false))
          .at(8, () => {});
      },
      () => {
        story.timeScale = 1;
      },
    );

    // ---- the void falls away and the hall builds itself back round the knight
    this.cinematic(
      "VOID_COLLAPSE",
      (tl) => {
        tl.at(1, () => {
          this.cue("collapse");
          live.worldVisible = true;
          live.dissolve.active = true;
          live.dissolve.reverse = true;
          live.dissolve.radius = 0;
          live.dissolve.center = [HALL.fightKnight[0], 0, HALL.fightKnight[2]];
        })
          .span(0, 6, (p) => (live.voidMix = 1 - p), ease.inOut)
          .span(1, 7, (p) => (live.dissolve.radius = 26 * p), ease.out)
          .span(0, 8, (p) => (live.trauma = 0.4 * (1 - p)))
          .at(7.9, () => (live.dissolve.active = false))
          .at(8, () => {});
      },
      () => {
        story.boss.visible = false;
      },
    );

    // ---- calm: the hall is as it was; the knight walks to the foot of the dais
    this.cinematic(
      "CASTLE_RETURN",
      (tl) => {
        tl.span(0, 3, () => {
          live.dread = 0;
          live.redGlow = 0;
          live.flameDim = 0;
        })
          .at(0.5, () => this.cue("calm"))
          .at(1, () => (story.knight.walkTo = [0, 3.4]))
          .at(7, () => {});
      },
      () => {
        live.dread = 0;
        live.redGlow = 0;
        live.flameDim = 0;
        live.voidMix = 0;
        live.worldVisible = true;
        live.dissolve.active = false;
        story.knight.reveal = 1;
      },
    );

    // ---- the throne, empty: sit, then stand and the act is over
    this.off.push(
      c.on("THRONE_INTERACTION_AFTER_VICTORY", {
        enter: () => {
          this.seat = "stand";
          story.ui.prompt = "E   Sit on the throne";
        },
        exit: () => {
          story.ui.prompt = null;
        },
      }),
    );
  }

  /** Sitting down on the empty throne, then (on the second press) getting up, which ends the act. */
  private sit(): void {
    const { story } = this;
    if (this.seat === "stand") {
      this.seat = "sitting";
      story.ui.prompt = null;
      this.cue("sit");
      const tl = new Timeline();
      tl.span(0, 2.8, (p) => (story.knight.climb = p), ease.inOut)
        .span(2.8, 4.6, (p) => (story.knight.sit = p), ease.inOut)
        .at(4.7, () => {
          this.seat = "seated";
          story.ui.prompt = "E   Stand up";
        });
      this.seatTimeline = tl;
    } else if (this.seat === "seated") {
      this.seat = "rising";
      story.ui.prompt = null;
      const tl = new Timeline();
      tl.span(0, 1.8, (p) => (story.knight.sit = 1 - p), ease.inOut).at(2, () => {
        this.seatTimeline = null;
        story.ui.banner = "ACT I COMPLETE";
        // the act is over: the cat is back, the player has control, nothing of the fight is left on the screen
        this.live.hideCat = false;
        story.player.visible = true;
        story.player.mode = "stand";
        story.knight.visible = false;
        this.live.active = false;
        this.live.inputLocked = false;
        this.live.hud.bossVisible = false;
        this.controller.advanceFrom("THRONE_INTERACTION_AFTER_VICTORY");
      });
      this.seatTimeline = tl;
    }
  }

  /** Where the sitting is (the scene reads it for the camera and the pose). */
  get sitting(): "stand" | "sitting" | "seated" | "rising" {
    return this.seat;
  }
}
