# The First Society

Ten to twenty people wake in a cave. Each has their own needs, memories, beliefs, feelings, promises and secrets, and each decides for themselves what to do. What follows (tools, huts, fields, families, quarrels, trade, leaders, laws, faiths, money) happens only if they come to it on their own. You watch, and now and then you whisper.

The world runs on a small server on your computer. The browser only shows it. It keeps running when you close the page.

## Run it

You need [Node.js](https://nodejs.org) 22 or newer.

```bash
npm install
npm run dev
```

Open http://localhost:5173. `npm run dev` starts the world server (port 8787) and the page together. To build the page and serve everything from the one server instead, run `npm start` and open http://localhost:8787.

That is enough to play. With nothing else installed, every decision is made by **FallbackMind**, and the game says so.

## Who does the thinking

| Mind | What it is | Needed |
|---|---|---|
| **LocalMind** | An open model running in Ollama on your computer | [Ollama](https://ollama.com) and a model |
| **HostedMind** | An open model at another address you list yourself | An address, usually a key |
| **ClaudeMind** | Claude, called only by the server | `ANTHROPIC_API_KEY` |
| **FallbackMind** | A scoring system that weighs needs, nature, memories, ties and goals. **Not a language model.** | Nothing |

Every decision is stamped with the mind and model that made it, and you can see the stamp in the game. A fallback decision is never shown as a model's.

### Ollama

```bash
ollama pull qwen3:1.7b
```

Start the game and it finds the model by itself. Bigger models think better and answer more slowly. On a computer without a graphics card, expect several seconds for each decision even from a small one. The world slows its clock while people are thinking, so they act on their own answers. You can turn that off in the Minds panel.

### Different models for different people

Install more than one model and the sharpest people get the strongest, the slowest the weakest:

```bash
ollama pull qwen3:0.6b
ollama pull qwen3:4b
```

People are ranked by wits and learning, so it shifts as they learn, grow up and grow old. The game uses up to three installed models by itself and skips any too big for your memory. To choose them yourself, copy `.env.example` to `.env` and list them, weakest first:

```
LOCAL_MINDS=qwen3:0.6b,qwen3:1.7b,qwen3:4b
```

Models stay loaded, so leave plenty of memory for everything else you have open. Three models plus several answers at once can freeze a 24 GB computer. Models on one computer usually take turns. To have them think at the same time, give each its own address:

```
LOCAL_MINDS=qwen3:0.6b,qwen3:4b@http://192.168.1.20:11434
```

List as many as there are people and everyone gets their own. If one stops answering, its people borrow the others until it is back.

### Hosted open models

Addresses ending in `/v1` are treated as chat-completions services, such as OpenRouter or Groq:

```
LOCAL_MINDS=qwen3:1.7b,some/model:free@https://openrouter.ai/api/v1
OPENROUTER_API_KEY=...
```

Two things to know. What people think and say is sent to that service. And free plans are small: at the time of writing OpenRouter's free models allow [20 requests a minute and 50 a day](https://openrouter.ai/pricing), which a busy valley uses up in minutes. When a limit is reached the game waits as long as it is told to and uses your other models or FallbackMind meanwhile.

### Claude

Put your key in `.env`, which is never committed:

```
ANTHROPIC_API_KEY=...
```

Restart the server and pick a mode under **Minds**. The default model is `claude-haiku-5-5`, and `CLAUDE_MODEL` picks another one. The game never uses Opus, even if you name it.

To make some people sharper than others, list several minds, weakest first. `:low`, `:medium` and `:high` say how hard the model thinks:

```
CLAUDE_MINDS=claude-haiku-5-5:low,claude-haiku-5-5:medium,claude-haiku-5-5:high
```

You can put `claude-sonnet-5-6:low` last for a bigger gap, at about twenty times Haiku's price for those people. The slowest group also sees fewer options and memories at once.

The server stops calling Claude at about `CLAUDE_BUDGET_USD` (2 dollars) for each run. That figure is the game's own estimate and starts over with each restart, so set a limit in the Claude Console too. If Sonnet's safety systems decline a request, an older Sonnet may answer instead, and the game shows whichever one replied.

The key is read by the server and used only to call Claude. It is never sent to the page, written to a save or logged, and the tests check that.

### Modes

- **Automatic fallback** uses whichever mind is ready. When models fall behind, FallbackMind takes the overflow.
- **Local model only** never calls Claude.
- **Both: Ollama and Claude** sends politics, conflict, inventions and life events to Claude and everything else to local models. It makes a Claude budget last much longer. One small local model is enough:

  ```bash
  OLLAMA_MODEL=qwen3:1.7b MIND_MODE=claude_important npm start
  ```

- **Claude whenever available** uses Claude until the budget is spent.
- **No language model** uses FallbackMind for everything.

Whatever the mode, small children and split-second danger always use FallbackMind.

## Watching

Drag to move and scroll to zoom. Click a person or a building.

- **Watch** shows a person's plan, goals, needs, ties, memories and whole life. Their thoughts stay private until you press **Listen in**, and until then the server does not send them.
- **Show**, under the small map, colours the valley by hunger, danger, groups, ownership, jobs, wealth, territory or influence.
- **Director** cuts between the most interesting things by itself.
- The film icon beside an event replays it.
- **People** has a few helping hands at the top: bring in up to 20 more people at a time (the valley holds 60), heal everyone, and set how fast people learn and build. New worlds start on Fast, three times the usual rate. More people means more model calls. **Jump ahead in time** is there too.
- **Voice** is how you speak to them: whisper a priority, suggest a law, leave a gift, give water, send an idea in a dream, mark the land. People may ignore you, misunderstand you or resent it.

### The ages

Stone, Metal, Medieval, Steam, the 1990s, the present day, the Near Future and the Far Future. An age begins once people have found its key crafts, and it changes their homes, clothes, tools, roads, weapons, pace of work and the way they talk. Each age also has its own great works to build, from a windmill to a spaceport. With learning on Fast, the Metal Age usually comes within about two weeks of world time.

To get there sooner, open **People**, choose an age under **Jump ahead in time** and press the button. Everyone keeps their memories, ties and quarrels, learns the crafts of the new age and gets a home. There is no way back, so save first if you might want one.

Keys: `space` pause, `.` one second, `n` until the next decision, `d` director, `+` and `-` zoom, `0` whole valley, `Esc` let go.

The world saves itself every minute to `saves/autosave.json`. Named saves are in the **Saves** panel.

## Put it online

`deploy/google-cloud.sh` puts the world on Google Cloud's free machine, with its own `https` address and a password, so you can play from a phone too. That machine is too small for Ollama, so people there think with Claude or the fallback rules.

1. Sign in at https://console.cloud.google.com and start the free trial. Google asks for a card.
2. Choose or make a project at the top of the page, then press the **Activate Cloud Shell** button (`>_`).
3. Paste this into the terminal that opens:

   ```bash
   git clone https://github.com/vittesh12345/agentsworld.git; bash agentsworld/deploy/google-cloud.sh
   ```

4. Paste your Claude key when it asks. It stays invisible, travels encrypted and is kept in a file only the machine's administrator can read. The script ends by printing the address and password.

**What it costs.** One `e2-micro` machine and 30 GB of standard disk are [free every month](https://docs.cloud.google.com/free/docs/free-cloud-features) in three US regions, and the first 200 GB of traffic is free on the [Standard network](https://cloud.google.com/vpc/network-pricing) the script picks. Google's pages disagree on whether the public address is free, so allow up to about $3.65 a month. The trial's $300 credit covers it for 90 days. After that you must upgrade to a paid account or Google stops the machine. Set a budget alert under **Billing**. Claude is billed separately by Anthropic.

**Good to know.** The world pauses a minute after the last page closes, so it spends nothing on Claude while you are away. To update, run `git -C agentsworld pull; bash agentsworld/deploy/google-cloud.sh` and press Enter at the key. Your world, key and password stay. If you stop and start the machine its address changes; run the script again to get the new one. To remove everything from Cloud Shell:

```bash
gcloud compute instances delete first-society --zone=us-central1-a
```

## Living as one of them

Open **You** to arrive under a name of your own, or press **Play as** on anyone aged 14 or over. You choose from the same kinds of actions as everyone else, under the same rules of the world. Only temperament stops hiding things from you: a gentle person can still pick a fight if you say so.

When you become someone, the map gives way to a view on foot. Switch between **Map**, **Behind** and **Eyes** at the bottom of the screen, or press `V`.

| To | Keys and mouse | Touch |
| --- | --- | --- |
| Walk | `W A S D`, or click the ground | Drag the round pad, or tap the ground |
| Run | Hold `Shift` | Push the pad to its edge |
| Look around | Drag, or left and right arrows | Drag the view |
| Use what is in front of you | `E`, or click it | Tap it |
| Hunt, chop, gather, dig, fish, eat, drink, talk, sleep, lead | `1` to `9` and `0`, or the buttons | The buttons |
| Stop what you are doing | `X` | **Stop** |

The quick buttons say what they would act on. Hunt leaves wolves and bears alone unless you click one yourself. Prey tires as it runs and slows down when hurt, so keep after it. A spear helps, and later ages bring bows, rifles and stun beams. Walking runs in real time whatever speed the world is set to, and you cannot walk away in the middle of a talk. The view on foot needs WebGL 2; without it you stay on the map.

- **Talk.** Pick a person, type your own words if you like, and choose what you want from them. Claude and local models read what you wrote and answer it. The fallback rules only see what kind of talk it was. When someone speaks to you, a card appears over the map and time slows while you answer.
- **Lead.** Press **Lead** to call everyone together and ask them to follow you, or win people over one at a time. When a fifth of the grown people follow you, and at least two, they treat you as leader. Sharing food, teaching and good hunting earn respect. You can call gatherings, propose laws and councils, and ask people to do work.
- **Move society on.** Try ideas, build, teach and trade. Discoveries spread the way everyone else's do.
- **Fight or kill.** You can turn on any grown person. The people who see it remember, and it counts as a crime. You can also end a life from outside, with **Kill** on a person's panel. That asks first.
- **Autopilot.** Your character thinks with the same kind of mind as the others, and with a model you can give it an aim. It also takes over whenever no page is open. If you leave the page open and do nothing, simple reflexes keep you fed, watered and rested.

Your choices are labelled **You**, never as a model's. The others are not told that you are the player. If you die, you can become someone else.

## See it happen without a screen

```bash
npm run demo
```

This runs ordinary worlds that nobody steers and waits for one story to happen by itself: two people talk, one gives their word, both remember it differently, their feelings change, a plan is made, and later the promise is kept.

```bash
npm test
npm run sim -- --days 40 --seed 7 --events
```

## How it works

```
engine/   the world: what is physically possible. Pure TypeScript, no network, plain data.
server/   keeps the one true world running, saves it, and talks to the page
  minds/  the gateway and the minds
src/      the page: map, people, panels. It holds no secrets and makes no decisions.
```

1. When someone needs to decide, the engine lists what their body could do right now.
2. The gateway queues the question. It favours urgent matters, replies, and whoever you are watching.
3. The mind gets **only that person's own view**: their feelings, memories, beliefs, promises, and what they can see and hear. Nobody else's thoughts, memories or lies are ever included.
4. It answers with structured data: a private thought, a choice, words, a plan, and any changes of heart.
5. The engine checks the answer. If it is impossible it asks once more, then lets FallbackMind decide.
6. The choice has consequences, and everyone involved remembers their own version.

Models are asked once per decision, never per frame. Plans carry on without asking again until something changes.

## Limits

- The population stops at 60.
- The people share a computer, and usually a model, but never a memory. They are not separate programs.
- Small local models sometimes reason oddly. The engine keeps their choices possible, not wise.
- The server listens only to your own computer. There are no accounts, so do not put it on the open internet.
