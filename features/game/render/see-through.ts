// Compatibility type for older call sites. Scenery now remains fully opaque around the player.
import type { Material } from "three";
import type { Vec3 } from "../world/stage-constants";

export interface SeeThroughOptions {
  /** Retained for call-site compatibility. */
  near: number;
  /** Retained for call-site compatibility. */
  far: number;
  /** Retained for call-site compatibility. */
  amount: number;
  /** Retained for call-site compatibility. */
  key: string;
}

/** No cut-away shader: a prop never fades because the cat has walked near it. */
export function seeThroughCat(_material: Material, _focus: Vec3, _options: SeeThroughOptions): void {
  void _material;
  void _focus;
  void _options;
}
