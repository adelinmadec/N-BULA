# Creature assets added for NÉBULA: REBORN

All models below are bundled locally by `npm run assets`; the game never downloads them at runtime.

| In-game asset | Source | Licence / included animation data |
|---|---|---|
| enemy-skeleton | https://tevy.dev/models/skeleton/v1/lod0.glb | CC0 1.0; idle, look_around, walk, wave |
| enemy-wolf (werewolf) | https://gobkit.com/freebies/human011/WerewolfCaptain.glb | CC0 1.0; rigged animated character |
| enemy-tiger | https://gobkit.com/freebies/animal008/Tiger.glb | CC0 1.0; idle, attack, dead, walk |
| enemy-lion | https://gobkit.com/freebies/animal006/Lion.glb | CC0 1.0; rigged animal |
| enemy-dingo | https://gobkit.com/freebies/animal007/Dingo.glb | CC0 1.0; idle, attack, dead, walk |
| enemy-devil | https://gobkit.com/freebies/animal007/TasmanianDevil.glb | CC0 1.0; idle, attack, dead, walk |
| enemy-scorpion | https://gobkit.com/freebies/animal007/Scorpion.glb | CC0 1.0; idle, attack, dead, walk |
| enemy-trex | https://gobkit.com/freebies/dino/Trex.glb | CC0 1.0; rigged animated dinosaur |

Gobkit model catalogue: https://gobkit.com/api/free

The creature models are skeleton-aware cloned with Three.js `SkeletonUtils.clone`, and their animation clips are selected by case-insensitive names. The game controls locomotion and attack timing; models without a dedicated attack clip use the game's melee attack effects and fallback motion.
