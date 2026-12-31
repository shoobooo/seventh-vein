// Palette, world layout, ore purity tiers, and tool definitions.
// Grounded medieval late-afternoon palette (~16:30): desaturated earth, stone, matte thatch.

export const WORLD = {
  size: 420,
  halfSize: 210,
  segments: 128,
  waterLevel: 0.0,
  spawn: { x: -24, z: 22, yaw: -2.05 }, // Facing NE along the lane toward forge, bridge, and castle
};

export const PALETTE = {
  // Horizon-inspired crisp late-afternoon naturalism (~16:30)
  skyZenith: 0x355b84,
  skyMid: 0x6f98bc,
  skyHorizon: 0xe3bf8e,
  fogColor: 0xa4b8be, // Subtle teal-blue aerial perspective haze
  sunColor: 0xffdba3,
  hemiSky: 0x8eb8e0,
  hemiGround: 0x5c5d49,

  // Ground & terrain
  grassLow: 0x486234,
  grassMid: 0x58703b,
  grassDry: 0x7c7446,
  dirtRoad: 0x8c6d48,
  mudBank: 0x5c564a,
  rockCliff: 0x5c6670,
  rockDark: 0x475059,
  riverWater: 0x2c646d,

  // Architecture (matte medieval tones)
  stoneWall: 0x7d7a72,
  stonePlinth: 0x62635d,
  stoneRoyal: 0x8d8980,
  stoneTrim: 0x6c6c67,
  timberDark: 0x4a392b,
  timberMid: 0x664d36,
  timberFreshCut: 0xc2a57a,
  plaster: 0xcfc5b0,
  thatch: 0x8a754c,
  slateRoof: 0x4b535e,
  iron: 0x393e44,
  steel: 0x949ba3,
  ember: 0xd96b27,
  lanternGlass: 0xe0b566,
  bannerRoyal: 0x823430,
  bannerTrim: 0xb0924e,

  // Foliage (desaturated olive, spruce, autumn ochre — never neon)
  pineDark: 0x3d4e3a,
  pineMid: 0x4a5d42,
  oakDark: 0x55623a,
  oakMid: 0x667241,
  birchLeaf: 0x8e8749,
  shrub: 0x4f5c3b,
  barkDark: 0x544435,
  barkBirch: 0xc4bba8,

  // Humanoid clothing & skin (never unshaded black)
  skin: 0xcda788,
  hair: 0x4f3b2c,
  tunic: 0x556350,
  cloak: 0x734a3b,
  apron: 0x75573a,
  trousers: 0x484540,
  boots: 0x382e24,
};

export const ORE_TIERS = [
  {
    id: 'impure',
    label: 'Impure Iron',
    color: 0x6f5542,
    emissive: 0x000000,
    emissiveIntensity: 0,
    roughness: 0.62,
    metalness: 0.38,
    hits: 3,
    yield: 1,
    pitch: 0.82,
    valueHint: 'Slag-heavy seam',
  },
  {
    id: 'standard',
    label: 'Standard Iron',
    color: 0x6d7782,
    emissive: 0x101418,
    emissiveIntensity: 0.08,
    roughness: 0.42,
    metalness: 0.72,
    hits: 4,
    yield: 1,
    pitch: 1.0,
    valueHint: 'Clean grey ore',
  },
  {
    id: 'fine',
    label: 'Fine Vein Ore',
    color: 0x8da4ba,
    emissive: 0x243442,
    emissiveIntensity: 0.14,
    roughness: 0.28,
    metalness: 0.86,
    hits: 4,
    yield: 2,
    pitch: 1.24,
    valueHint: 'Bright steel seam',
  },
  {
    id: 'pure',
    label: 'Pure Seventh Vein',
    color: 0xc8b27e,
    emissive: 0x574624,
    emissiveIntensity: 0.22,
    roughness: 0.22,
    metalness: 0.9,
    hits: 5,
    yield: 2,
    pitch: 1.48,
    valueHint: 'Warm gilt vein',
  },
];

export const TOOLS = {
  pickaxe: {
    id: 'pickaxe',
    label: 'Iron Pickaxe',
    short: 'Pick',
    range: 4.3,
    cooldown: 0.46,
    swingDuration: 0.36,
    slot: 1,
  },
  axe: {
    id: 'axe',
    label: 'Felling Axe',
    short: 'Axe',
    range: 4.2,
    cooldown: 0.5,
    swingDuration: 0.4,
    slot: 2,
  },
  hands: {
    id: 'hands',
    label: 'Bare Hands',
    short: 'Hand',
    range: 3.1,
    cooldown: 0.34,
    swingDuration: 0.26,
    slot: 3,
  },
};

export const SWING_DIRS = ['overhead', 'left', 'right', 'thrust'];
