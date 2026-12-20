# Cat Owner 3D

A 3D, first‑person remake of the 2D *Cat Owner* game. Walk around your house and garden and look after your cats.
The cat is authored in **Blender** (headless Python script in `tools/`); the house, garden and street are built in code (`src/house.js`, `src/yard.js`) and everything is rendered with **Three.js**.

```bash
npm install
npm run dev      # then open the printed URL
```

## Controls
WASD move · Shift run · mouse look (click the canvas; if pointer‑lock is unavailable, hold right‑mouse and drag)
1 Pat · 2 Kibble · 3 Medicine · 4 Spray bottle · 5 Matchmaker · 6 Litter scoop (or mouse wheel) · E interact · Q pick up / put down a cat · M top‑down map · Esc pause

## Phones, tablets and installing

- **Touch controls** switch on automatically on touch screens: drag on the left half to walk (push far to run), drag on the right to look, **✋ Use** = mouse click (hold to pat or spray), **👆 Interact** = E (hold it to take a photo out of a frame), **🐱 Lift** = Q, plus 🗺️ map and ⏸ pause buttons. Tap a tool in the toolbar to pick it.
- Phones play in landscape; held upright they show a "turn your phone sideways" screen. Tablets work either way.
- **Install**: the game is a web app (`app/manifest.webmanifest`, `sw.js`). Chrome/Edge show an install icon in the address bar and an **Install app** button on the title screen; on Android use *Add to Home screen*; on iPhone/iPad tap Share → *Add to Home Screen*. Installed, it opens full screen and can start offline once it has been played online (videos still need a connection).
- Icons live in `app/` and are drawn from `app/icon.svg`.

## Care loop
- **Feed**: fill the bowl in the kitchen. The kibble bag refills every morning with one portion per cat. Hungry cats walk to the bowl; hand‑feed with the kibble tool.
- **Pat**: hold click — cats purr, get calmer and love you more.
- **Pick up**: Q on a calm cat to carry them (one at a time), Q again to set them down where you look — on the floor or a piece of furniture. Cross or fighting cats won't let you; others wriggle free after a while.
- **Medicine**: sick 🤒 cats; **Spray**: break up fights 💢 (spraying innocent cats upsets them).
- **Litter**: each cat poops once a day. The tray in the bedroom holds 5; when it's full (or a cat is outside) they go wherever they are. Clean up with the scoop.
- **Breed**: Matchmaker on a boy + girl adult → courtship → pregnancy → kittens (cats also pair up naturally).
- **Name**: press E on a cat. **Adopt**: press E at the carrier by the front door.
- **Life cycle**: kitten → young → adult → grey senior → hunched, shaky, cloudy‑eyed elderly cat.
- **Rest**: lay a cat who has passed to rest and a gravestone (name, age, sex, cause, "mother of…") appears in the memorial garden out back — visible from the kitchen window.

## The house and outside
- Front door (living room) opens onto a lawn and the street; the back door (kitchen) onto the garden with flowers, a birdbath and the memorial garden. Side paths connect the two. Press E on a door to open/close it.
- Day and night follow the clock. By day cats stay in. At night, if a door is open while you're outside, cats may head out to stroll, play and scrap. Cats outside come home when hungry, tired, at daybreak or when the doors are shut — climbing in through a window if they must.
- Cars drive along the street. You can't leave your lot, but cats can — and cars can hit them.
- Birds visit the birdbath in the daytime; cats outside will stalk and pounce on them.
- A newspaper (date + a cat fact headline) lands on the doorstep every morning. Read it, recycle it, or let them pile up.

## Around the house
- **Sit down**: press E on a chair, stool, the sofa, the armchair, the hall bench, the garden bench or the window seat. Look around and pat cats from your seat; move (or E) to get up.
- **TV**: E on the TV turns it on and flips channels (off after the last one). On the nature channel, adult cats gather in front of it to watch and relax — they wander off when hungry. Sit down with the TV on and a cat may come and curl up on your lap.
  Channels are listed in `public/tv/channels.json`: Wild Wonders (reef video, cats watch it), World News and Snowblood. Each plays an mp4 from `public/tv/` (`"file"`). `"music"` (`news` / `documentary`) and `"voice"` (`female` / `male`) add a synthesised music bed and a muffled, wordless presenter.
- **Photo frames**: E on a picture frame lets you choose one of your own photos for it (R takes it down). Photos are kept in this browser's storage.
- **Laptop**: the desk laptop plays a clip of the original 2D *Cat Owner* (`public/laptop/cat-owner.mp4`).
- **Houseplants**: water them with the spray bottle (4) — hold click on a plant for a moment. Left a week (7 game days) without water a plant turns brown; brown for two more weeks and it dies. E clears a dead plant away, E again plants a new cutting, which grows back to full size over four weeks (it still needs watering). A game day is about 4¾ minutes, so a week is just over half an hour of play.

## Saving
The game saves to the browser's localStorage automatically (every 20 s, at dawn, on pause and when you leave the page). Use **Continue** on the menu to carry on.

## Rebuilding the cat model
`npm run models` (needs Blender on PATH and Python with numpy + scikit-image). Output goes to `public/models/cat.glb`.
