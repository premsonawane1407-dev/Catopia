/* eslint-disable react-hooks/immutability -- the three.js camera and shared per-frame objects are updated in place by design */

// Runs the player once per frame inside the canvas: reads the input hub, steps the simulation, moves the
// camera after the cat, keeps the blur's sharp band on it, and hands the sprite the frame to draw. The rules
// live in features/game/player; this is only the wiring to three.js.
import { useFrame, useThree } from "@react-three/fiber";
import { useEffect, useMemo, useRef, type RefObject } from "react";
import { Matrix4, Plane, Quaternion, Raycaster, Vector2, Vector3, type Group, type PerspectiveCamera } from "three";
import { frameIndex, RUN_SPEED_PX, WALK_SPEED_PX } from "../cat/clips";
import { followTarget, stepFollow, type Follow } from "../player/follow-camera";
import { resolveCollisions } from "../player/colliders";
import type { InputHub } from "../player/input-hub";
import type { ActionRequest, Interactable, Travel } from "../player/interactions";
import { offeredInteractables } from "../player/offered";
import { directionFromVector } from "../cat/clips";
import { ROWBOAT, nearMooring, stepBoat, type BoatState, type Passable } from "./boat-motion";
import { boatPassable } from "./boat-water";
import type { RideRequest, WorldFx } from "./world-fx";
import { WALK_IN_DISTANCE, createPlayer, stepPlayer, type PlayerState, type SimEnv } from "../player/player-sim";
import { cameraPose } from "./camera-pose";
import { CAT_BODY_CENTER, CAT_FOCUS_RATIO, CAT_FRAME_PX, CAT_POSITION, type Vec3 } from "./stage-constants";
import type { CatVisual } from "./cat-sprite";
import type { LoadedMap } from "./map/load-map";
import { heightAt } from "./map/terrain";
import { createDirector, stepDirector, trackClimb } from "../player/camera-director";
import { chaseAt, chasePose, chasePoseWithin, clearAlong, runOf, type ChaseZone } from "../player/chase-camera";
import { resetViewState, viewState } from "./view-state";

/** Collision radius of the cat in sprite pixels (about half the width of its body). */
export const CAT_RADIUS_PX = 8;

/** What the shell reads for checks and for the on-screen prompt. */
export interface PlayerDebug {
  state(): {
    x: number;
    z: number;
    vx: number;
    vz: number;
    mode: string;
    direction: number;
    phase: number;
    camera: Follow;
    /** The camera director's situation and the shot it is showing. */
    shot: { situation: string; pitch: number; height: number; ahead: number; bias: { x: number; z: number }; tau: number };
    prompt: string | null;
    autoWalk: boolean;
    /** How far off the ground a hop has lifted the cat, in world units, and which emote is playing. */
    lift: number;
    emote: number | null;
    /** Where a tap or an interaction is walking the cat to, if anywhere. */
    target: { x: number; z: number } | null;
    unitsPerPx: number;
  };
  teleport(x: number, z: number): void;
  /** Changes the foot lock (0 to 1) while the game runs, for comparing. */
  setFootLock(value: number): void;
  /** Where the cat's feet are on the screen, 0 to 1 from the top left. */
  screen(): { x: number; y: number };
  /** The sprite as drawn this frame: where it stands in the world and which sheet frame shows. */
  sprite(): { x: number; z: number; frame: number };
  step(seconds: number, push?: { x: number; z: number; run?: boolean }): void;
}

export interface PlayerRigProps {
  /** The area being played: its colliders, interactions, spawn point, walkable strip and camera preset. */
  map: LoadedMap;
  hub: InputHub;
  visual: RefObject<CatVisual>;
  /** World size of one sprite pixel, and of one screen pixel at the cat's depth. */
  unitsPerPx: number;
  deviceUnit: number;
  /** The drawing buffer's height in pixels at the density the sprite grid is worked out for (the third-person camera's distance is worked out from it). */
  deviceHeight: number;
  /** Mutated every frame to the point of the cat the blur keeps sharp. */
  focus: Vec3;
  /** A group that rides along with the camera (the objects framing the screen's corners). */
  framing?: RefObject<Group | null>;
  motion: boolean;
  /** 0 to 1: how much of the step cycle's leftover is taken out of the picture to hold planted paws still (see cycleResidual). */
  footLock: number;
  onPrompt: (prompt: Interactable | null) => void;
  onCaption: (text: string | null) => void;
  /** The cat has taken a way out to another map. */
  onTravel?: (travel: Travel) => void;
  /** The cat has asked for an action (pick something up, talk, shop, fish, ride, feed). */
  onAction?: (request: ActionRequest) => void;
  /** The effects the shell and the scene share (a boat ride asked for, where the cat is). */
  fx?: WorldFx;
  debugRef?: RefObject<PlayerDebug | null>;
}

export function PlayerRig(props: PlayerRigProps) {
  const camera = useThree((s) => s.camera) as PerspectiveCamera;
  const latest = useRef(props);
  useEffect(() => {
    latest.current = props;
  });
  // The ways of this place go in, so the cat that arrives inside one is not taken back through it, and one that walked in keeps walking a few steps.
  const sim = useRef<PlayerState>(
    createPlayer(props.map.spawn.x, props.map.spawn.z, props.map.spawn.direction, heightAt(props.map.terrainGrid, props.map.spawn.x, props.map.spawn.z), props.map.interactables, props.map.spawn.walkIn ? WALK_IN_DISTANCE : 0),
  );
  const follow = useRef<Follow | null>(null);
  // A boat being rowed: its request, where it is, where it is moored, and what the hull may float over.
  const ride = useRef<{ request: RideRequest; boat: BoatState; moor: { x: number; z: number }; passable: Passable; stroke: number; strokes: number } | null>(null);
  const camLift = useRef<number | null>(null);
  // The third-person camera: how far it has blended in (0 the diorama's, 1 the chase), the zone that asked for it, and how far toward the cat walls have pushed it.
  const chaseW = useRef(0);
  const chaseZone = useRef<ChaseZone | null>(null);
  const chasePull = useRef(1);
  const qBase = useMemo(() => new Quaternion(), []);
  const qChase = useMemo(() => new Quaternion(), []);
  const lookM = useMemo(() => new Matrix4(), []);
  const eye = useMemo(() => new Vector3(), []);
  const aim = useMemo(() => new Vector3(), []);
  const upAxis = useMemo(() => new Vector3(0, 1, 0), []);
  // The camera director: which shot the camera is showing (see player/camera-director.ts).
  const director = useRef(createDirector());
  const lock = useRef(props.footLock);
  const lastPrompt = useRef<string | null>(null);
  const feet = useMemo(() => new Vector3(), []);
  const lastCaption = useRef<string | null>(null);
  const raycaster = useMemo(() => new Raycaster(), []);
  const ground = useMemo(() => new Plane(new Vector3(0, 1, 0), 0), []);
  const hit = useMemo(() => new Vector3(), []);

  const advance = (dt: number, push: { x: number; z: number; gait: "walk" | "run" } | null, tap: { x: number; y: number } | null, interact: boolean, jump = false, emote: number | null = null) => {
    const p = latest.current;
    const upp = p.unitsPerPx;
    const { map } = p;
    const env: SimEnv = {
      unitsPerPx: upp,
      pitchDeg: map.camera.pitch,
      motion: p.motion,
      params: { walkSpeed: WALK_SPEED_PX * upp, runSpeed: RUN_SPEED_PX * upp, radius: CAT_RADIUS_PX * upp },
      colliders: map.colliders,
      bounds: map.walkBounds,
      // (the story decides which are offered; the map itself is never rebuilt for it)
      interactables: p.fx ? offeredInteractables(map.interactables, p.fx.flags) : map.interactables,
    };

    // A tap or click: find the spot on the cobbles under it, and the nearest free place to stand there.
    let target: { x: number; z: number } | null = null;
    if (tap) {
      camera.updateMatrixWorld();
      raycaster.setFromCamera(new Vector2(tap.x, tap.y), camera);
      if (raycaster.ray.intersectPlane(ground, hit)) target = resolveCollisions({ x: hit.x, z: hit.z }, env.params.radius, map.colliders, map.walkBounds);
    }

    // Rowing a boat: the cat sits in it and steers with the same push that walks it; the boat stays on the water. Pressing the action
    // button near the pier ties it up, and the cat steps back onto the dock.
    const fx = p.fx;
    if (fx && fx.rideRequest && !ride.current) {
      const request = fx.rideRequest;
      fx.rideRequest = null;
      const spec = map.coast.boats.find((b) => b.id === request.boat);
      if (spec) {
        const passable = boatPassable(map, request.bounds, request.boat);
        const moor = { x: spec.position[0], z: spec.position[2] };
        ride.current = { request, boat: { x: moor.x, z: moor.z, heading: spec.rotationY, speed: 0 }, moor, passable, stroke: 0, strokes: 0 };
      }
    }
    const riding = ride.current;
    if (riding) {
      const steer = push ? { x: push.x * (push.gait === "run" ? 1 : 0.7), z: push.z * (push.gait === "run" ? 1 : 0.7) } : null;
      riding.boat = stepBoat(riding.boat, steer, dt, ROWBOAT, riding.passable);
      riding.stroke += dt * riding.boat.speed;
      if (riding.stroke > 2.2) {
        riding.stroke = 0;
        riding.strokes++;
      }
      const canMoor = nearMooring(riding.boat, riding.moor);
      if (interact && canMoor) {
        const r = riding.request;
        sim.current.motion = { x: r.returnTo.x, z: r.returnTo.z, vx: 0, vz: 0 };
        const floor = heightAt(map.terrainGrid, r.returnTo.x, r.returnTo.z);
        sim.current.anim.air.y = floor;
        sim.current.anim.air.support = floor;
        sim.current.rest = null;
        if (fx) fx.ride = null;
        ride.current = null;
      } else {
        const bt = riding.boat;
        sim.current.motion = { x: bt.x, z: bt.z, vx: 0, vz: 0 };
        sim.current.rest = "sit";
        sim.current.autoWalk = null;
        sim.current.pending = null;
        sim.current.anim.direction = directionFromVector(Math.cos(bt.heading), -Math.sin(bt.heading));
        if (fx) fx.ride = { boat: riding.request.boat, x: bt.x, z: bt.z, heading: bt.heading, speed: bt.speed, canMoor, strokes: riding.strokes };
      }
    }
    const out = stepPlayer(sim.current, riding ? { dt, move: null, target: null, interact: false } : { dt, move: push, target, interact, jump, emote }, env);
    if (fx) {
      fx.cat.x = out.x;
      fx.cat.z = out.z;
    }

    // The camera drifts after the cat (rigidly with reduced motion).
    trackClimb(director.current, out.lift, out.airborne, dt);
    const shot = stepDirector(director.current, { mode: out.mode, speaking: sim.current.caption !== null, fishing: Boolean(fx?.fishing.active), riding: ride.current !== null }, map.camera.zones, { x: out.x, z: out.z }, dt, p.motion);
    const want = followTarget({ x: out.x, z: out.z, vx: out.vx, vz: out.vz }, p.motion, map.camera.follow, shot.ahead, shot.bias);
    follow.current = follow.current ? stepFollow(follow.current, want, dt, p.motion, shot.tau) : want;
    const f = follow.current;
    // The camera rises and falls with the floor the cat is on (a terrace, a flight of stairs), a little behind it.
    camLift.current = camLift.current === null ? out.lift : camLift.current + (out.lift - camLift.current) * Math.min(1, dt * 3);
    const livePitch = map.camera.pitch + shot.pitch;
    const pose = cameraPose([f.x, map.camera.target[1] + camLift.current + shot.height, f.z + (map.camera.target[2] - CAT_POSITION[2])], livePitch, map.camera.distance);
    camera.position.set(...pose.position);
    camera.lookAt(...pose.target);

    // Inside the castle the third-person camera takes over from the diorama's: it blends in over the doorway, never a cut.
    const chaseZones = map.camera.chase ?? [];
    const wantChase = chaseAt(chaseZones, out.x, out.z);
    if (wantChase.zone) chaseZone.current = wantChase.zone;
    chaseW.current = p.motion ? chaseW.current + (wantChase.weight - chaseW.current) * (1 - Math.exp(-dt / 0.25)) : wantChase.weight;
    const cw = chaseW.current < 0.002 ? 0 : chaseW.current;
    let fov = map.camera.fov;
    let spritePitch = livePitch;
    let unit = p.deviceUnit;
    const zone = chaseZone.current;
    if (cw > 0 && zone) {
      qBase.copy(camera.quaternion);
      const body: Vec3 = [f.x, camLift.current + CAT_BODY_CENTER[1], f.z];
      const input = { focus: body, zone, unitsPerPx: p.unitsPerPx, deviceHeight: p.deviceHeight, spritePx: CAT_FRAME_PX };
      const usual = chasePose(input);
      // walls behind the cat shorten how far back the camera may stand: it then rises and looks down (quickly in, slowly back out) rather than squash against the cat
      const open = clearAlong({ x: body[0], z: body[2] }, { x: usual.position[0], z: usual.position[2] }, map.colliders, usual.position[1]);
      chasePull.current = p.motion ? chasePull.current + (open - chasePull.current) * (1 - Math.exp(-dt / (open < chasePull.current ? 0.1 : 0.8))) : open;
      const cp = chasePull.current < 0.995 ? chasePoseWithin(input, runOf(usual, body) * chasePull.current) : usual;
      const t = 1;
      eye.set(cp.position[0], cp.position[1], cp.position[2]);
      aim.set(eye.x + cp.forward[0], eye.y + cp.forward[1], eye.z + cp.forward[2]);
      lookM.lookAt(eye, aim, upAxis);
      qChase.setFromRotationMatrix(lookM);
      camera.position.set(camera.position.x + (eye.x - camera.position.x) * cw, camera.position.y + (eye.y - camera.position.y) * cw, camera.position.z + (eye.z - camera.position.z) * cw);
      camera.quaternion.slerpQuaternions(qBase, qChase, cw);
      fov = map.camera.fov + (cp.fov - map.camera.fov) * cw;
      spritePitch = livePitch + (cp.pitchDeg - livePitch) * cw;
      unit = p.deviceUnit + (cp.deviceUnit * t - p.deviceUnit) * cw;
    } else {
      chasePull.current = 1;
    }
    if (Math.abs(camera.fov - fov) > 0.01) {
      camera.fov = fov;
      camera.updateProjectionMatrix();
    }
    viewState.pitchDeg = spritePitch;
    viewState.chase = cw;
    viewState.interior = cw * (zone?.interior ?? 0);

    // (development only) a check can set `window.__catopiaFreecam = { position: [x,y,z], target: [x,y,z], fov }` to look at the castle from anywhere, e.g. from above
    if (process.env.NODE_ENV !== "production") {
      const free = (window as unknown as { __catopiaFreecam?: { position: Vec3; target: Vec3; fov?: number } }).__catopiaFreecam;
      if (free) {
        camera.position.set(...free.position);
        camera.lookAt(...free.target);
        if (free.fov && Math.abs(camera.fov - free.fov) > 0.01) {
          camera.fov = free.fov;
          camera.updateProjectionMatrix();
        }
        // no miniature blur and thin fog, so the architecture can be looked at
        viewState.chase = 1;
        const fog = (camera.parent as { fog?: { density?: number } } | null)?.fog;
        if (fog && fog.density !== undefined) fog.density = 0.0025;
      }
    }

    p.framing?.current?.position.set(f.x, camLift.current, f.z - CAT_POSITION[2]);

    // The sprite is drawn at whole screen pixels from the camera, so its own pixels never shimmer as it moves.
    const pitch = (spritePitch * Math.PI) / 180;
    const sx = Math.round((out.x + lock.current * out.lock.x - f.x) / unit) * unit;
    const sz = Math.round((out.z + lock.current * out.lock.z - f.z) / (unit / Math.sin(pitch))) * (unit / Math.sin(pitch));
    const visual = p.visual.current;
    if (visual) {
      visual.x = f.x + sx;
      visual.z = f.z + sz;
      visual.frame = frameIndex(out.clip, out.direction, out.frame);
      // Sitting in the boat, the cat is a little above the water.
      visual.lift = out.lift + (ride.current ? 0.28 : 0);
      visual.shadowY = out.shadowY;
      visual.pitchDeg = spritePitch;
      visual.bubble = out.bubble;
    }
    p.focus[0] = f.x + sx;
    p.focus[1] = CAT_FRAME_PX * upp * CAT_FOCUS_RATIO + out.lift;
    p.focus[2] = f.z + sz;

    const promptId = sim.current.prompt?.id ?? null;
    if (promptId !== lastPrompt.current) {
      lastPrompt.current = promptId;
      p.onPrompt(sim.current.prompt);
    }
    if (sim.current.action) {
      const request = sim.current.action;
      sim.current.action = null;
      p.onAction?.(request);
    }
    if (sim.current.travel) {
      const travel = sim.current.travel;
      sim.current.travel = null;
      p.onTravel?.(travel);
    }
    const caption = sim.current.caption?.text ?? null;
    if (caption !== lastCaption.current) {
      lastCaption.current = caption;
      p.onCaption(caption);
    }
  };

  // The camera's lens starts as the map's; the third-person view changes it as it blends in. The view state is put back when the place is left.
  useEffect(() => {
    camera.fov = props.map.camera.fov;
    camera.updateProjectionMatrix();
    resetViewState(props.map.camera.pitch);
    return () => resetViewState();
  }, [camera, props.map.camera.fov, props.map.camera.pitch]);

  useFrame((_, delta) => {
    const reading = latest.current.hub.read();
    advance(delta, reading.push, reading.tap, reading.interact, reading.jump, reading.emote);
  }, -5);

  useEffect(() => {
    const debug = props.debugRef;
    if (!debug) return;
    debug.current = {
      state: () => ({
        x: sim.current.motion.x,
        z: sim.current.motion.z,
        vx: sim.current.motion.vx,
        vz: sim.current.motion.vz,
        mode: sim.current.anim.mode,
        direction: sim.current.anim.direction,
        phase: sim.current.anim.phase,
        camera: follow.current ?? { x: 0, z: 0 },
        shot: { situation: director.current.situation, ...director.current.shown },
        prompt: sim.current.prompt?.id ?? null,
        autoWalk: sim.current.autoWalk !== null,
        lift: latest.current.visual.current?.lift ?? 0,
        emote: sim.current.anim.emote,
        target: sim.current.autoWalk ? { x: sim.current.autoWalk.x, z: sim.current.autoWalk.z } : null,
        unitsPerPx: latest.current.unitsPerPx,
      }),
      sprite: () => {
        const v = latest.current.visual.current;
        return { x: v?.x ?? 0, z: v?.z ?? 0, frame: v?.frame ?? 0 };
      },
      setFootLock: (value) => {
        lock.current = Math.min(1, Math.max(0, value));
      },
      screen: () => {
        camera.updateMatrixWorld();
        const v = latest.current.visual.current;
        feet.set(v?.x ?? 0, 0, v?.z ?? 0).project(camera);
        return { x: (feet.x + 1) / 2, y: (1 - feet.y) / 2 };
      },
      teleport: (x, z) => {
        sim.current.motion = { x, z, vx: 0, vz: 0 };
        // Stand on the floor there (a terrace or a stair), not at the height it was.
        const floor = heightAt(latest.current.map.terrainGrid, x, z);
        sim.current.anim.air.y = floor;
        sim.current.anim.air.support = floor;
      },
      step: (seconds, push) => {
        for (let t = 0; t < seconds; t += 1 / 60) advance(1 / 60, push ? { x: push.x, z: push.z, gait: push.run ? "run" : "walk" } : null, null, false);
      },
    };
    return () => {
      debug.current = null;
    };
    // advance only reads refs, so it is safe to leave out.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [props.debugRef]);

  return null;
}
