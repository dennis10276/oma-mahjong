/* The 3D emoji tile sets: where their pictures are (made by tools/tilesets/build_emoji_sets.mjs; do not edit).
   The pictures are Microsoft Fluent Emoji (MIT License, Copyright (c) Microsoft Corporation; full text in
   sets/LICENSE-fluent-emoji.txt). They are fetched when needed (SetLoader in tilesets.js), never part of the update. */
const EMOJI_SET_FILES = {"previews":"sets/previews-2b3855a644.json","sets":{"tiles_winter":{"file":"sets/winter-427c710464.json","pv":[0,11,12]},"tiles_veluwe":{"file":"sets/veluwe-8eea55abb8.json","pv":[0,6,8]},"tiles_sea":{"file":"sets/sea-3c542e6766.json","pv":[3,9,1]},"tiles_travel":{"file":"sets/travel-435bc939d5.json","pv":[0,3,10]},"tiles_sport":{"file":"sets/sport-4b500d37ea.json","pv":[0,13,10]},"tiles_music":{"file":"sets/music-01105bd824.json","pv":[0,2,20]},"tiles_home":{"file":"sets/home-ca3c4d162b.json","pv":[0,5,9]}}};
if (typeof module !== 'undefined') module.exports = EMOJI_SET_FILES;
