# Crazy Cat Lady

A 3D, first‑person remake of the 2D *Cat Owner* game. Walk around your house and garden and look after your cats.
The cat is authored in **Blender** (headless Python script in `tools/`); the house, garden and street are built in code (`src/house.js`, `src/yard.js`) and everything is rendered with **Three.js**.

```bash
npm install
npm run dev      # then open the printed URL
```

## Things to do around the house

All silent, all built in code.

- **Ornaments** – cats knock vases, glasses, the teapot and more off the furniture. Press **E** on the mess to sweep it up; a replacement appears next morning. As a cat, press **E** to push one off yourself.
- **Jigsaw** – three pictures (in `public/puzzles`, 24 or 25 pieces) on the little table; **New picture** moves on to the next. Cats climb up and sweep pieces out, sometimes all of them, finished picture or not; while you're doing it one comes within seconds. A paw reaches in first: click or tap it to shoo the cat.
- **Solitaire** – on the bedroom computer, mid-90s style, with cats on the court cards.
- **Dinner** – ring a friend, fetch ingredients, cook (don't burn it), let them in and serve.
- **Grandson** – stays for a couple of days and pesters the cats. A biscuit calms him; so does a squirt of water.
- **Surprises** – a robot vacuum the cats ride, a ball of wool, and parcels whose boxes they claim.

In two-player these run for the host only; a guest can still play the jigsaw and solitaire.

## Graphics

Sun shadows, ambient occlusion, soft bloom, textured surfaces (painted in code, so there is nothing to download), a cloudy sky, grass and leafy trees. The game drops to cheaper settings by itself on a slow machine; phones start without ambient occlusion. Add `?gfx=low` or `?gfx=high` to the address to choose yourself. The code is in `src/gfx.js` and `src/textures.js`.

## Controls
WASD move · Shift run · mouse look (click the canvas; if pointer‑lock is unavailable, hold right‑mouse and drag)
1 Pat · 2 Kibble · 3 Medicine · 4 Spray bottle · 5 Matchmaker · 6 Litter scoop (or mouse wheel) · E interact · Q pick up / put down a cat · M top‑down map · Esc pause

## Phones, tablets and installing

- **Touch controls** switch on automatically on touch screens: drag on the left half to walk (push far to run), drag on the right to look, **✋ Use** = mouse click (hold to pat or spray), **👆 Interact** = E (hold it to take a photo out of a frame), **🐱 Lift** = Q, plus 🗺️ map and ⏸ pause buttons. Tap a tool in the toolbar to pick it.
- Phones play in landscape; held upright they show a "turn your phone sideways" screen. Tablets work either way.
- **Install**: the game is a web app (`app/manifest.webmanifest`, `sw.js`). Chrome/Edge show an install icon in the address bar and an **Install app** button on the title screen; on Android use *Add to Home screen*; on iPhone/iPad tap Share → *Add to Home Screen*. Installed, it opens full screen and can start offline once it has been played online (videos still need a connection).
- Icons live in `app/` and are drawn from `app/icon.svg`.

## Play together (two-player co-op)

Two people can look after the same house, each in their own browser, on any device. The game still runs from GitHub Pages: there is no game server of its own. Two independent routes connect the players, both run at once:
- **Direct (WebRTC)**: the browsers find each other through public [Nostr](https://nostr.com) relays (the [trystero](https://github.com/dmotz/trystero) library, from jsDelivr through the import map in `index.html`; Vite bundles it from `node_modules`), then talk peer to peer. Fastest, used whenever it works.
- **Through a relay server (MQTT)**: the browsers also meet on public MQTT brokers (`BROKERS` in `src/net.js`, free, no sign-up). If the two computers can't connect directly, because a router, firewall or VPN is in the way, the game's messages go through a broker instead, end-to-end encrypted with a key made from the room code. The brokers only see scrambled bytes on a topic named after a hash of the code.

The pause screen and the joining screen show which meeting servers this computer can reach (`Nostr 10/10 · MQTT 2/2`) and which route is in use, so a failure can be pinned down. If both show 0, that network blocks them.

**Inviting a friend**
1. On the title screen choose **👫 Play together → Host a game**. You play your own saved game (or start a new one).
2. The pause screen shows an invite link such as `https://<user>.github.io/Game-Crazy-Cat-Lady/?room=K7QM2X` and its code. **Copy link** copies it; on phones it opens the share sheet. The chip under the clock also copies it, and shows whether your friend is there yet.
3. Your friend opens the link and joins straight away. They can also type the code under **Play together → Join**.

**How it works**
- The **host** runs the simulation and owns the save. About 10 times a second it sends a snapshot: cat positions, poses and moods, the bowl, the bag, the doors, the TV channel, the time of day and the paused state. Twice a second it also sends the slower things: the cats' needs, names and ages, poops, newspapers and graves. The guest's screen glides between snapshots.
- The **guest** runs no cat AI and **never saves**: their own single-player save is left as it was. What they do is sent to the host, who carries it out: patting, kibble, medicine, the spray bottle, the matchmaker, scooping, E on doors, the bowl, the tray, the TV and the adoption carrier, Q to pick up and put down cats, renaming and burying cats, and recycling the newspaper. Messages about the guest's own actions go to the guest; news from the house (fights, kittens, nightfall) reaches both players.
- The guest's photo frames, the laptop, sitting down and the map stay local to the guest.
- Each player sees the other as a little old lady with wild grey hair and a name tag: the host in a light blue dress, the guest in light green. She faces where that player looks, bobs as she walks, holds their tool, carries cats in both arms and sits down with them.
- If the host quits or loses connection, the guest gets a message and goes back to the menu. If the guest leaves, the host carries on alone, and the same link still works for rejoining. When the host pauses, the house pauses for both players.

**Limits**
- Networks that block direct links fall back to the MQTT brokers automatically. A network that blocks the brokers' ports too (8084, 8884; some offices and schools) can only connect directly. A **TURN server** would make the direct route work almost everywhere: put its address in `TURN_SERVERS` at the top of `src/net.js`, for example `[{ urls: 'turn:turn.example.com:3478', username: '…', credential: '…' }]`, from a TURN provider's free tier or your own [coturn](https://github.com/coturn/coturn) server. (No free public TURN server without an account was working in December 2026.)
- Free public relays and brokers come and go. If co-op stops connecting, check the counts on the pause screen and swap dead entries out of `RELAYS` / `BROKERS` in `src/net.js`.
- Co-op needs an internet connection and a secure page (https, or localhost while developing).
- Browsers slow down hidden tabs, so the host should keep the game on screen. If the host switches away, the house stops for both players.
- To try it alone, open the invite link in a second tab or window.

## Care loop
- **Feed**: fill the bowl in the kitchen. The kibble bag refills every morning with one portion per cat. Hungry cats walk to the bowl; hand‑feed with the kibble tool.
- **Pat**: hold click — cats purr, get calmer and love you more.
- **Pick up**: Q on a calm cat to carry them (one at a time), Q again to set them down where you look — on the floor or a piece of furniture. Cross or fighting cats won't let you; others wriggle free after a while.
- **Medicine**: sick 🤒 cats; **Spray**: break up fights 💢 (spraying innocent cats upsets them). Fighting costs about 4 health per game hour, and the longer it goes on the likelier a cat is to fall sick.
- **Litter**: each cat poops once a day. The tray in the bedroom holds 5; when it's full (or a cat is outside) they go wherever they are. Clean up with the scoop.
- **Breed**: Matchmaker on a boy + girl adult → courtship → pregnancy → kittens (cats also pair up naturally).
- **Name**: press E on a cat. **Adopt**: press E at the carrier by the front door.
- **Life cycle**: kitten → young → adult → grey senior → hunched, shaky, cloudy‑eyed elderly cat.
- **Rest**: lay a cat who has passed to rest and a gravestone (name, age, sex, cause, "mother of…") appears in the memorial garden out back — visible from the kitchen window.

## The house and outside
- Front door (living room) opens onto a lawn and the street; the back door (kitchen) onto the garden with flowers, a birdbath and the memorial garden. Side paths connect the two. Press E on a door to open/close it.
- Day and night follow the clock. By day cats stay in. At night, if a door is open while you're outside, cats may head out to stroll, play and scrap. Cats outside come home when hungry, tired, at daybreak or when the doors are shut — climbing in through a window if they must.
- The front gate stands open: you, a co-op friend and the cats can walk out to the pavement, across the road and a little way past the house on each side. Cars stop and honk for people, but they can hit cats — mind who follows you out.
- Birds visit the birdbath and the front lawn in the daytime; cats outside will stalk and pounce on them. Now and then they catch one, carry it indoors and lay it at your feet (E to clean it up). More birds fly in on their own.
- With the front door open by day, kittens and young cats head out to play in the front yard.
- **Rats:** more than 5 poops left on the floor for two mornings brings rats in. They squeak, multiply while the mess stays, and get hunted by your cats. Clean the floor and they start to leave.
- A newspaper (date + a cat fact headline) lands on the doorstep every morning. Read it, recycle it, or let them pile up.

## Around the house
- **Sit down**: press E on a chair, stool, the sofa, the armchair, the hall bench, the garden bench or the window seat. Look around and pat cats from your seat; move (or E) to get up.
- **TV**: E on the TV turns it on and flips channels (off after the last one). On the nature channel, adult cats gather in front of it to watch and relax — they wander off when hungry. Sit down with the TV on and a cat may come and curl up on your lap.
  Channels are listed in `public/tv/channels.json`: Wild Wonders (reef video, cats watch it), World News and Snowblood. Each plays an mp4 from `public/tv/` (`"file"`). `"music"` (`news` / `documentary`) and `"voice"` (`female` / `male`) add a synthesised music bed and a muffled, wordless presenter.
- **Photo frames**: E on a picture frame lets you choose one of your own photos for it (R takes it down). Photos are kept in this browser's storage.
- **Laptop**: the desk laptop plays a clip of the original 2D *Cat Owner* (`public/laptop/cat-owner.mp4`).
- **Houseplants**: water them with the spray bottle (4) — hold click on a plant for a moment. Left a week (7 game days) without water a plant turns brown; brown for two more weeks and it dies. E clears a dead plant away, E again plants a new cutting, which grows back to full size over four weeks (it still needs watering). A game day is about 4¾ minutes, so a week is just over half an hour of play.

## Playing as a cat
- Look at a cat and press **C** (or use the button on their card). The camera moves behind the cat.
- **WASD** walk · **Shift** run · **Space** jump onto furniture, onto her lap, or through a window · **E** eat, use the tray, push a door · **click** swipe · **Q** meow · wheel: zoom. The bar (or **1–6**) has Fight, Mate, Poop, Sleep, Play and Meow.
- Meanwhile the old lady fills the bowl, cleans up poop, or sits and watches TV.
- Scratch her and she chases you. If she catches you she picks you up and you're her again. You can also walk up to her and press **E** (only your own old lady, not a co-op friend's).
- Drivers don't manage to stop for her in mid-chase. If a car hits her she dies: press **E** beside her to lay her to rest in the memorial garden, then **E** at the carrier box to adopt a new cat lady, which puts you back in control of her.
- If your cat dies you're the old lady again (or another of your cats, if she's dead too).
- In co-op both players can do this. The code is in `src/catplay.js`.

## People on the street
- Neighbours walk past all day long (about 7:00 to 20:30) on either pavement, and turn their heads to look at you. They disappear once they're well past the house.
- Spray a neighbour with the water bottle and they run off screaming.
- **The kitnapper**: somebody in a mask turns up when a cat has been out the front for a few seconds (then lies low for a while), and calls by at least once every 10 days regardless, with a stop at the gate for a good look. If they can see a cat outside (not indoors, in your arms, on your lap or hidden behind the house) they go after it, stuff it in a sack and run. If they get away the cat is gone for good.
- Spray them with the water bottle (4) at any point, even with a cat in the sack, and they drop the cat and bolt across the road. Sometimes they make it, sometimes a car gets them.
- Scaring them off cures every living cat and fills up all their stats. The TV, whatever channel it's on, breaks into a news report about it as soon as it's on and somebody is in the house (until the end of the next day).
- They stay away on nights when the graves open. The code is in `src/people.js`; the report is `drawReport` in `src/media.js`.

## The full moon
- The moon runs through its phases every 7 days and is full on the nights of day 7, 14, 21… (the clock shows the phase).
- **Pay respects**: by day (7:00–20:30), press E on a gravestone, then E again (or the button). A rose stays on the grave until the next morning.
- Do that on the day of a full moon and, after dark, fog rolls in, the lights flicker out, a tune starts and every cat you've buried climbs out (up to 20 of them). They claw at you (harmless) and pick fights with your cats, who lose health but can't be killed by it. The spray bottle drives them back for a moment; closed doors don't stop them.
- Old ladies you've buried rise as well.
- Sit on the garden bench and they stop fighting, line up on the lawn and dance until morning, led by the first cat you lost, in a red and black jacket.
- At sunrise (about 6:00) they fade away. Pay respects before another full moon and they'll be back.
- The tune is original and generated by the game's own synth (`spookTune` in `src/audio.js`); the night is in `src/spook.js`.

## Saving
The game saves to the browser's localStorage automatically (every 20 s, at dawn, on pause and when you leave the page). Use **Continue** on the menu to carry on. A co-op guest never saves: the host's browser keeps the shared game.

## Rebuilding the cat model
`npm run models` (needs Blender on PATH and Python with numpy + scikit-image). Output goes to `public/models/cat.glb`.
