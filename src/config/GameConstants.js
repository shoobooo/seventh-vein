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
  // Late-afternoon atmosphere (~16:30)
  skyZenith: 0x56687e,
  skyMid: 0x8b98a6,
  skyHorizon: 0xd7b384,
  fogColor: 0xc2b6a3,
  sunColor: 0xffe2b8,
  hemiSky: 0x9db4cc,
  hemiGround: 0x625f4e,

  // Ground & terrain
  grassLow: 0x5c6640,
  grassMid: 0x6c7347,
  grassDry: 0x7e784f,
  dirtRoad: 0x73634d,
  mudBank: 0x625645,
  rockCliff: 0x68655e,
  rockDark: 0x56534d,
  riverWater: 0x416065,

  // Architecture (matte medieval tones)
  stoneWall: 0x7e7970,
  stonePlinth: 0x66625a,
  stoneRoyal: 0x8d887f,
  stoneTrim: 0x6f6b62,
  timberDark: 0x4b3a2c,
  timberMid: 0x664d36,
  timberFreshCut: 0xc2a57a,
  plaster: 0xc9bfa9,
  thatch: 0x85734c,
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
