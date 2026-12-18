# Cat Owner 3D

A 3D, first‑person remake of the 2D *Cat Owner* game. Walk around your house and look after your cats.
Models are authored in **Blender** (headless Python scripts in `tools/`) and rendered with **Three.js**.

```bash
npm install
npm run dev      # then open the printed URL
```

## Controls
WASD move · Shift run · mouse look (click the canvas; if pointer‑lock is unavailable, hold right‑mouse and drag)
1 Pat · 2 Kibble · 3 Medicine · 4 Spray bottle · 5 Matchmaker (or mouse wheel) · E interact/name card · M top‑down map · Esc pause

## Care loop
- **Feed**: fill the bowl in the kitchen (bag restocks daily); hungry cats walk to it. Hand‑feed with the kibble tool.
- **Pat**: hold click — cats purr, get calmer and love you more.
- **Medicine**: sick 🤒 cats; **Spray**: break up fights 💢 (spraying innocent cats upsets them).
- **Breed**: Matchmaker on a boy + girl adult → courtship → pregnancy → kittens (cats also pair up naturally).
- **Name**: press E on a cat. **Adopt**: press E at the carrier by the front door.
- **Life cycle**: kitten → young → adult → grey senior → hunched, shaky, cloudy‑eyed elderly cat.

## Rebuilding the models
`npm run models` (needs Blender on PATH and Python with numpy + scikit-image). Outputs go to `public/models/`.
