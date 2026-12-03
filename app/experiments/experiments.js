export const experiments = [
  {
    slug: "starry-night",
    number: "01",
    title: "A Starry Night",
    description: "A procedural painting made from tiny, image-guided brush strokes. Give it a new seed to rearrange the canvas.",
    source: "https://github.com/ioNihal/starrynight-canvas",
    input: "randomize",
  },
  {
    slug: "procedural-tower",
    number: "02",
    title: "Procedural Tower",
    description: "A rotating stack of projected squares. Move your pointer across the canvas and the tower follows.",
    source: "https://github.com/ioNihal/procedural-tower-canvas",
    input: "move / tap",
  },
  {
    slug: "unreasonable-zoo",
    number: "03",
    title: "The Unreasonable Zoo",
    description: "A new word grows a cute, seed-shaped creature. Mutations make it stranger, with a seed-shaped transformation sound and an opt-in looping voice.",
    input: "type / move / mutate / voice",
    aiGenerated: true,
  },
  {
    slug: "particle-collider",
    number: "04",
    title: "Tiny Particle Collider",
    description: "Accelerate counter-rotating beams, choose their collision energy, and fire an event to watch simulated particles scatter through a detector.",
    input: "accelerate / adjust / collide",
    aiGenerated: true,
  },
];
