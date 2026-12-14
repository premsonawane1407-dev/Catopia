// Everything the cat can carry, and what the shops and the fishing spots deal in. Plain data: the rules that use it are in
// progress.ts, dialogue.ts and fishing.ts. Prices are in coins (the game's pretend money; nothing here is real).

export type ItemKind = "tool" | "bait" | "food" | "fish" | "shell" | "treasure" | "key" | "charm" | "junk";

export const ITEM_KINDS: readonly ItemKind[] = ["tool", "bait", "food", "fish", "shell", "treasure", "key", "charm", "junk"];

export interface ItemInfo {
  id: string;
  name: string;
  kind: ItemKind;
  /** One line for the pack. */
  about: string;
  /** What a shop pays for one (0: cannot be sold). */
  sell: number;
}

const item = (id: string, name: string, kind: ItemKind, about: string, sell = 0): ItemInfo => ({ id, name, kind, about, sell });

export const ITEMS: readonly ItemInfo[] = [
  item("rod", "Fishing rod", "tool", "A little bamboo rod with a red float. Needed to fish."),
  item("silver-rod", "Silver rod", "tool", "A rod that shines like a fish. The fish come sooner and the float stays down longer."),
  item("bait", "Bait", "bait", "A pinch of bait. One is used for each cast."),
  item("lure", "Glow lure", "bait", "A little lure that glows under the water. Used instead of bait: rare fish come much more often, and no old boots."),
  item("crumbs", "Bread crumbs", "food", "A few bread crumbs, to scatter for the gulls (just in this game: real gulls are better left to their own fishing)."),
  item("sardine", "Sardine", "fish", "A small silver fish.", 2),
  item("mackerel", "Mackerel", "fish", "Striped like a very small tiger.", 3),
  item("sea-bass", "Sea bass", "fish", "A handsome, heavy fish.", 5),
  item("moonfish", "Moonfish", "fish", "Pale and glowing, a rare catch.", 18),
  item("rock-goby", "Rock goby", "fish", "A speckled little fish from the tide pools.", 3),
  item("old-boot", "Old boot", "junk", "Somebody lost this a long time ago.", 0),
  item("shell-scallop", "Scallop shell", "shell", "A ribbed fan of a shell.", 2),
  item("shell-spiral", "Spiral shell", "shell", "Hold it to your ear: the sea.", 2),
  item("shell-pearly", "Pearly shell", "shell", "It shines pink and green.", 3),
  item("shell-cone", "Cone shell", "shell", "Small, speckled and neat.", 2),
  item("starfish", "Orange starfish", "shell", "Dried by the sun, still cheerful.", 3),
  item("sand-dollar", "Sand dollar", "shell", "A flat white coin from the sea.", 3),
  item("sea-glass", "Sea glass", "shell", "A frosted green chip, worn smooth by waves.", 4),
  item("pearl", "Pearl", "treasure", "A tiny, perfect pearl.", 15),
  item("gold-button", "Gold button", "treasure", "A shiny button from a little chest. Someone might want it.", 10),
  item("bottle-note", "Message in a bottle", "treasure", "\"The lighthouse light always shows the way home.\"", 0),
  item("royal-collar", "Royal collar", "treasure", "A velvet collar set with tiny rubies and a gold bell that no longer rings. It waited in the castle's hidden vault for a very small queen.", 0),
  item("shell-charm", "Shell charm", "charm", "A string of Pip's favourite shells."),
  item("boat-key", "Boat key", "key", "A brass key on a cork float. It opens Skipper Salem's rowboat."),
];

const BY_ID = new Map(ITEMS.map((i) => [i.id, i]));
export const itemInfo = (id: string): ItemInfo | undefined => BY_ID.get(id);
export const isItemId = (id: string): boolean => BY_ID.has(id);

/** The shells and treasures that can be picked up around the beach, in the order of the collection page. */
export const COLLECTION_ITEMS: readonly string[] = ["shell-scallop", "shell-spiral", "shell-pearly", "shell-cone", "starfish", "sand-dollar", "sea-glass", "pearl"];

// ---- shops

export interface ShopEntry {
  /** What the cat must already have to be sold this (the silver rod needs the plain one). */
  requires?: string;
  item: string;
  /** How many the cat gets for one purchase, and what that costs. */
  count: number;
  price: number;
}

export interface ShopInfo {
  id: string;
  name: string;
  /** What the shopkeeper says on the way in. */
  greeting: string;
  sells: readonly ShopEntry[];
  /** The kinds of things the shop will buy from the cat. */
  buys: readonly ItemKind[];
}

export const SHOPS: readonly ShopInfo[] = [
  {
    id: "fishing-shop",
    name: "Marlin's Rods & Bait",
    greeting: "Rods, bait and crumbs! And I will buy any fish or shell you find.",
    sells: [
      { item: "rod", count: 1, price: 18 },
      { item: "bait", count: 5, price: 8 },
      { item: "lure", count: 3, price: 12 },
      { item: "crumbs", count: 5, price: 2 },
      { item: "silver-rod", count: 1, price: 60, requires: "rod" },
    ],
    buys: ["fish", "shell", "treasure"],
  },
];

export const shopInfo = (id: string): ShopInfo | undefined => SHOPS.find((s) => s.id === id);

// ---- fishing

export interface CatchEntry {
  item: string;
  /** How likely it is, compared with the others. */
  weight: number;
}

export interface FishingSpot {
  id: string;
  name: string;
  catches: readonly CatchEntry[];
}

export const FISHING_SPOTS: readonly FishingSpot[] = [
  {
    id: "pier",
    name: "the end of the pier",
    catches: [
      { item: "sardine", weight: 34 },
      { item: "mackerel", weight: 28 },
      { item: "sea-bass", weight: 16 },
      { item: "moonfish", weight: 3 },
      { item: "old-boot", weight: 6 },
    ],
  },
  {
    id: "rocks",
    name: "the rocky shore",
    catches: [
      { item: "rock-goby", weight: 40 },
      { item: "sardine", weight: 20 },
      { item: "sea-bass", weight: 12 },
      { item: "moonfish", weight: 2 },
      { item: "old-boot", weight: 8 },
    ],
  },
];

export const fishingSpot = (id: string): FishingSpot | undefined => FISHING_SPOTS.find((s) => s.id === id);
