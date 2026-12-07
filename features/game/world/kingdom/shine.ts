// What the castle's metal reflects. Metal has no colour of its own to show, only what is round it, so without an environment a candle stand, a brazier, a suit of
// armour or the gold on the throne is dark except where a flame's own highlight lands. This makes a small environment in code, once: a dark vaulted room, warm toward
// the floor where the fires are, with tall windows of coloured light along both sides and a few bright flames, rendered into the filtered cube three.js lights metal
// by (PMREM). Nothing is loaded or stored: it is a few hundred triangles drawn once at load, and given only to the castle's metal (not to stone or cloth, which would
// only be brightened by it).
import { useThree } from "@react-three/fiber";
import { useEffect, useMemo } from "react";
import { BackSide, BoxGeometry, Color, Float32BufferAttribute, Mesh, MeshBasicMaterial, PMREMGenerator, PlaneGeometry, Scene, SphereGeometry, type Texture, type WebGLRenderer } from "three";

export interface CastleEnvironment {
  texture: Texture;
  dispose(): void;
}

/** The windows' colours and strengths: amber, blue, red, green, as in the glass (they are brighter than white, as the glass is, so the highlights bloom). */
const WINDOWS: readonly [string, number][] = [
  ["#ffb23a", 9],
  ["#3f7bff", 7],
  ["#ff4a3c", 8],
  ["#47d66d", 5],
];

/** Builds the environment (the caller disposes it). Needs the renderer, to draw the cube. */
export function createCastleEnvironment(renderer: WebGLRenderer): CastleEnvironment {
  const scene = new Scene();
  const disposables: { dispose(): void }[] = [];
  const keep = <T extends { dispose(): void }>(thing: T): T => {
    disposables.push(thing);
    return thing;
  };

  // the room: dark blue stone in the vault, warm brown toward the floor
  const room = keep(new BoxGeometry(22, 16, 44, 1, 8, 1));
  const position = room.getAttribute("position");
  const colors: number[] = [];
  const top = new Color("#0b0c18");
  const mid = new Color("#241913");
  const floor = new Color("#3a2316");
  const c = new Color();
  for (let i = 0; i < position.count; i++) {
    const h = position.getY(i) / 16 + 0.5; // 0 at the floor, 1 at the vault
    if (h < 0.5) c.copy(floor).lerp(mid, h * 2);
    else c.copy(mid).lerp(top, (h - 0.5) * 2);
    colors.push(c.r, c.g, c.b);
  }
  room.setAttribute("color", new Float32BufferAttribute(colors, 3));
  scene.add(new Mesh(room, keep(new MeshBasicMaterial({ vertexColors: true, side: BackSide }))));

  // the windows: tall panes of coloured light in both long walls, high up
  const pane = keep(new PlaneGeometry(1.8, 6.5));
  WINDOWS.forEach(([hex, strength], i) => {
    const material = keep(new MeshBasicMaterial({ color: new Color(hex).multiplyScalar(strength), side: BackSide }));
    for (const side of [-1, 1]) {
      const mesh = new Mesh(pane, material);
      mesh.position.set(side * 10.9, 5.2, -14 + i * 9.5 + (side > 0 ? 3.5 : 0));
      mesh.rotation.y = side * (Math.PI / 2);
      scene.add(mesh);
    }
  });

  // the fires: a row of bright warm points low down on either side, and the great braziers further in
  const flame = keep(new SphereGeometry(0.55, 10, 8));
  const fire = keep(new MeshBasicMaterial({ color: new Color("#ff9a3c").multiplyScalar(14) }));
  for (const side of [-1, 1]) {
    for (let i = 0; i < 4; i++) {
      const mesh = new Mesh(flame, fire);
      mesh.position.set(side * 5.5, 1.6 + (i % 2) * 0.4, -15 + i * 9);
      scene.add(mesh);
    }
  }
  const lamp = keep(new MeshBasicMaterial({ color: new Color("#ffcf8a").multiplyScalar(5) }));
  const chandelier = new Mesh(keep(new SphereGeometry(1.4, 12, 8)), lamp);
  chandelier.position.set(0, 9, -4);
  scene.add(chandelier);

  const generator = new PMREMGenerator(renderer);
  const target = generator.fromScene(scene, 0.035);
  generator.dispose();
  disposables.forEach((d) => d.dispose());
  return { texture: target.texture, dispose: () => target.dispose() };
}

/** The castle's environment, made when it is wanted (and let go of when it is not, or when the castle is). Null while it is not wanted. */
export function useCastleEnvironment(enabled: boolean): Texture | null {
  const gl = useThree((state) => state.gl);
  const environment = useMemo(() => (enabled ? createCastleEnvironment(gl) : null), [gl, enabled]);
  useEffect(() => () => environment?.dispose(), [environment]);
  return environment?.texture ?? null;
}
