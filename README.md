# MSA Yodha

A 3D fighting game that runs in the browser. 2 to 6 fighters, online or against the CPU, free-for-all or teams. Eleven fighters and six maps. The fighters: Vajra (lightning), Jwala (fire), Saaya (shadow), Parvat (earth), Himani (ice), Ranveer (sword), Kaal (chains), Mayavi (nightmares), MSA (technology), Gudiya (a haunted doll) and Baba (staff and ring). In the code they keep their first names: volt, ember, shade, titan, frost, ronin, reaver, hex, msa, doll, baba.

## Play it

Needs [Node.js](https://nodejs.org) 20 or newer.

```
npm install
npm start
```

Open http://localhost:3000. The window also prints an address that works for anyone on the same Wi-Fi.

## Play with friends over the internet

`localhost` only works on your own computer, so friends need a public address. Two ways:

**Quick, for tonight.** Keep `npm start` running, then in a second window:

```
winget install Cloudflare.cloudflared
cloudflared tunnel --url http://localhost:3000
```

It prints an `https://....trycloudflare.com` address. Open that address yourself, create a room and send the invite link. It stops working when you close the window.

**Permanent.** Push this folder to its own GitHub repository and make a Web Service from it on a host that supports Node and WebSockets (Render, Railway and Fly.io all do). Build command `npm install`, start command `npm start`. Choose a region close to your friends: fighting games feel best with low lag. Run a single instance, because rooms live in memory. `render.yaml` holds these settings for Render. `/health` answers `ok` for uptime checks. Behind a proxy that you trust, set `IP_HEADER` to the header that carries the visitor’s address (for example `x-forwarded-for`), so the per-person limits work. `ALLOWED_ORIGINS` adds other websites that may use your rooms.

## Controls

| | Keyboard | Gamepad |
|---|---|---|
| Back and forward | A and D, or arrows | Left stick |
| Step around: away from the screen, or towards it | W and S, or arrows | Left stick |
| Crouch | C | D-pad down |
| Hit (changes with forward, back, crouch, jump) | J | X |
| Kick (changes the same way) | K | Y |
| Heavy punch or kick (every fighter has their own) | Hold J or K | Hold X or Y |
| Power | L | B |
| Grab and throw (ultimate when the meter is full) | I | RB |
| Block (just in time: parry) | Shift | LB |
| Throw | Shift + J | LB + X |
| Jump | E | A |
| Dodge (the way you're moving, or backwards) | Space | LT |
| Weapon out or away | Q | RT |

Esc or P (Start on a gamepad) pauses. 

**Losing the internet.** The fight stops for everyone for up to 40 seconds (`WAIT` in `shared/room.js`) and counts back in when the player returns, which happens by itself. Closed the game by accident? Open it again and the menu offers **Rejoin the match**. Someone who misses the 40 seconds is out of that round, but can come back into the match for the next one with their rounds kept. A match waits for the same person at most three times.

**Kill calls.** With three or more fighting, the announcer calls first blood, then double, triple, monster kill and godlike for one fighter's knock-outs in a round. One on one has its own: **Counter**, **Killer combo** (six hits in a row), **What a comeback** (won from far behind), and **Dominating** and **Unstoppable** for two and three rounds won in a row.

**Pausing online.** Anyone can pause, and it stops the fight for everyone. Each player gets 5 pauses a match, up to a minute each. If you are the only person in the room, pausing has no limit. The player who paused or the host can end it early, and a 3, 2, 1 count brings everyone back. If someone loses connection the match waits 20 seconds for them (up to three times per player per match; a very slow connection counts too). If they aren't back, or leave on purpose, they're out: the others fight on, or win if nobody is left to fight. The room shows who left. The CPU never takes over for a person.

**Getting ready.** Online, the host can start only when every friend has pressed **I’m ready**. A rematch asks again. Only the host sees the match rules.

**Damage.** An ultimate takes exactly 28% of anyone’s health, whoever uses it. No other single hit takes more than 18%. Fighters differ in speed, reach and powers, and `npm test` checks that nobody wins too often.

**Ultimates.** One on one, everyone watches the cutscene. With three or more fighters, only the two in it do, and the others keep fighting.

**Grabs.** They beat blocking. The one who's caught can slip out by dodging in time.

**Who gets hurt in a group.** A plain punch, kick, grab or ultimate hurts one enemy, the nearest. Weapons, heavies, spins, sweeps and shockwaves hurt everyone they touch, for full damage each. Teammates are never hurt.

**Graphics** pick their own level: the game times itself while loading, again in the menu, and keeps watching during fights. If you choose a level yourself it stays on that level, and only the sharpness drops when frames are slow.

**Turning the phone.** Tapping to start fills the screen and turns it sideways. Where a browser won't turn the screen (iPhone, some in-app browsers), the game turns its own page instead, and turns it back when the phone is held sideways.

**Practice** in the main menu teaches 12 moves one at a time. The host picks the map (or Random) and can turn weapons off.

Phones and tablets get on-screen buttons.

**First visit.** Everyone sees short rules and must accept the rules and privacy policy (`public/privacy.html`) before playing. The contact on that page is the creator’s Instagram and LinkedIn.

## If it isn't smooth

The game picks a quality level from your graphics chip and lowers it if frames are slow. You can also set it from the menu. On a laptop with two graphics chips, make the browser use the fast one: Windows Settings > System > Display > Graphics > your browser > High performance. Then restart the browser.

## Where things are

- `shared/fight.js`: the rules, fighters, move timings, damage and CPU brain. Change numbers here.
- `shared/room.js`: rooms, rounds and settings. Runs on the server online and in the browser for CPU fights.
- `shared/ahead.js`: runs your own fighter ahead of the server in online fights, so moving, blocking and jumping answer at once on slow internet. The server still decides every hit.
- `server.js`: web server and online rooms.
- `fighters.js`: counts which fighters win online.
- `public/js/`: `view.js` camera and drawing, `fighter.js` characters, `turn.js` sideways play on phones that can't turn the screen, `outfits.js` clothes, `stage.js` and `maps.js` arenas, `weapons.js` weapons and cloth, `vfx.js` effects, `cine.js` ultimate cutscenes, `audio.js` sound and voices, `load.js` loading pictures, `welcome.js` first visit, `main.js` menus and controls.
- `tools/`: `clips.js` is where every move is made, and `bake.js` packs them into `public/models/moves.bin`, the file the game loads. After changing a move or its source models, run `node tools/bake.js`; `npm test` fails if you forget.
- `later/party-games/`: unfinished party games from an earlier idea. Not used by MSA Yodha.

`npm test` checks the rules, fighter balance and online rooms. `node tools/balance.js` lets the CPU fight every pairing and prints who wins too often; add changes to try them first, such as `titan.hp=120`.

## Credits

Created by **Mohamed Sadiq Ahmed** ([Instagram](https://www.instagram.com/msanodehub), [LinkedIn](https://linkedin.com/in/mohamed-sadiq-ahmed-21bbb4421)).

Character models, hair and base animations by [Quaternius](https://quaternius.com) (CC0). Map photos and textures by [Poly Haven](https://polyhaven.com) (CC0). Barlow Condensed font (SIL OFL). [three.js](https://threejs.org) (MIT), [postprocessing](https://github.com/pmndrs/postprocessing) (Zlib), [ws](https://github.com/websockets/ws) (MIT).

Music from [OpenGameArt](https://opengameart.org), all CC0: *Mystical Enigmatic Background Music* by Cleyton Kauffman (menu), *T & T Free Cyberpunk Pack 2* posted by tricksntraps (rooftop, foundry), *March of may* by MyCannonSing and *Electronic Indian tabla tune* by GoatBoy (courtyard), *Black Diamond* by Joth (lake), *Tribal* by Of Far Different Nature (jungle), *A Newcomer* by Emmntt (haveli). Punches and metal by qubodup, hits by Independent.nu, swishes by artisticdude (CC0). Shouts and hurt sounds, all CC0: men by Pompei2, megaboots and EmoPreben (posted by Marscaleb), women by Cici Fyre (posted by Cethiel) and AuraVoice.

Spoken lines, laughs, crying and the announcer are acted by computer voices made for this game, not by real people: invented with [Kokoro](https://github.com/hexgrad/kokoro) (Apache-2.0), performed with [Chatterbox](https://github.com/resemble-ai/chatterbox) (MIT). They carry Chatterbox’s inaudible watermark, except the announcer, who is Kokoro alone with effects added. Two laughs are recordings of real people: *Ghostly cackle laugh 1* and *Group giggling* by Nocturnal_Vanguard (OpenGameArt, CC0).

## Installing it as an app

Open the game and choose **Install the app** in the menu. It gets its own icon and fills the screen. After the first visit the whole game is kept on the device (about 30 MB), so Fight the CPU and Practice work without internet. Playing friends still needs a connection.

Browsers only allow installing from `localhost` or an `https://` address. A phone opening `http://192.168…` can play, but can't install, until the game is hosted on an https address.

The server builds the file list and version for `sw.js` itself, so changing any file is enough for installed copies to update.

**Android app.** `android/` builds a real installable app (APK) with the whole game inside. See `android/README.md`.

## Laptops with two graphics chips

Windows often runs the browser on the weaker chip. Settings > System > Display > Graphics > Chrome > High performance, then restart Chrome.

## Emotes

Keys 1 to 6, or the speech bubble button (next to pause, in the room, and on the results). Six short moves with words and a sound, for players only. They stop as soon as you move or get hit, can be sent every 1.5 seconds, and never change the fight. Settings can hide other people’s. The list is `EMOTES` in `shared/room.js`, the moves are the `em_` clips in `tools/clips.js`.

## Limits on a small server

`MAX_PLAYERS` is how many people may be in online rooms at once (16 on Render unless you set it, which suits its free plan; try 80 on Starter; 1000 elsewhere). When it's full, others are told so and can still fight the CPU. Fight news is compressed, a first visit downloads only what it uses, and files are only downloaded again when they really change.

## Ratings and who's online

The main screen shows how many people have the game open (each open game says hello every 30 seconds) and the average star rating. Both are real counts. One device has one rating, which it can change.

On your own computer the ratings go in `data/ratings.json`. Free hosting wipes its files at every restart, so online they need a small database. Make a project at supabase.com, run this in its SQL editor:

```sql
create table ratings (id text primary key, stars smallint not null check (stars between 1 and 5), at timestamptz not null default now());
alter table ratings enable row level security;
grant select, insert, update on public.ratings to service_role;
```

Then give the server `SUPABASE_URL` (the project address) and `SUPABASE_KEY` (the secret key). The secret key belongs only in the host's settings, never in these files.

## Which fighters win

Every online round between real players is counted: which fighter, and whether it won. No names or players are kept. See the totals at `/api/fighters` (`volt` is one on one, `volt+` is in a group). To keep them when the server restarts, run this in the same Supabase project:

```sql
create table fighters (id text primary key, rounds integer not null default 0, wins integer not null default 0);
alter table fighters enable row level security;
grant select, insert, update on public.fighters to service_role;
```

## How bodies move

`public/js/ragdoll.js` takes over when someone is knocked off their feet: joints, weight, floor and barrier, then it eases back into the get-up animation. Fists and feet are steered onto what they hit (`land` in `fighter.js`). Both are only for show; `shared/fight.js` still decides every hit, so online play stays fair.

Winning a round without losing any health is called **Perfect**. On phones, **Fighter stats** opens a sheet with every fighter’s speed, damage, health and attacks.
