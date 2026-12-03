# Siri: plan for a free, open-source AI brain

## Where Siri stands today (Phase 0, built)

- **Opening Siri:** the Siri icon in the menu bar or the Dock, ⌥Space, Spotlight or Launchpad. On phones it appears as a sheet at the bottom of the screen.
- **Voice:** the mic button uses the browser's built-in speech recognition. Replies to spoken questions are read aloud with the browser's `speechSynthesis`.
- **The contract:** every answer is a `SiriReply { text, actions?, suggestions? }`. The UI (`components/siri.tsx`) only renders replies and runs actions, so a smarter brain can replace the matcher without touching the UI.

### The local brain (`lib/siri/`)

A small rule-based assistant that runs entirely in the browser: free, instant, offline, and nothing leaves the page.

| File | What it does |
|---|---|
| `index.ts` | `answer()`: cleans the question, scores every intent, runs the best one, handles chaining, memory and the fallback. Also `explain()` for debugging and `resetConversation()` |
| `intents.ts` | Every intent: an id, example phrasings, a `score(query, memory)` from 0 to 1, and a `run()` that returns a `SiriReply` |
| `text.ts` | Normalising (contractions, "u"→"you", "cv"→"resume"), typo-tolerant word matching, number words → digits, and parsers for durations, clock times and repeat days |
| `knowledge.ts` | Everything Siri knows about Adwaith, read from `constants/terminal.ts` and `constants/profile.ts`: intro, skills, projects, experience, education, contact. Siri never invents facts |
| `math.ts` | A safe expression parser (no `eval`): "15% of 240", "2 to the power of 10", "square root of 81" |
| `types.ts` | `SiriReply`, `SiriAction`, `Intent`, `Query`, `Memory` |

How it answers:
1. **Scoring:** each intent scores the question; the highest at or above 0.5 wins.
2. **Typos:** words of 5–7 letters may be one edit off, longer words two ("opne notse", "calculater", "skils"). Shorter words must match exactly, so "lock" never means "clock".
3. **Chaining:** "dark mode and open notes", "night shift on, volume 30 and open music". Split on commas, "and", "then" and "also", but only when every part is a confident command, so "rock and roll" and "an hour and a half" stay whole.
4. **Memory (5 minutes):** follow-ups like "and in London?", "turn it off", "tell me more", "next project", "open the demo", "again", or answering "For how long?" with "5 minutes".
5. **Fallback:** "Did you mean…?" suggestions taken from the closest intent examples.

What it covers:
- **About Adwaith:** intro, what he does, skills (by category), "does he know X?" (honest no when it isn't listed), what he's learning, projects (by name or by technology), demos, experience, education, availability, contact, email/call, résumé, how this site was built.
- **Apps and settings:** open any app (GitHub and LinkedIn open in a new tab); dark/light/auto, accent colour, volume, brightness, Night Shift, Wi-Fi, Bluetooth, Focus, Dock size, wallpaper, desktop widgets, lock screen, music.
- **Clock:** timers ("remind me to stretch in 20 minutes"), pause/resume/cancel and time left; alarms with times, labels and repeat days ("wake me up at 6:30 on weekdays"), listing and turning them off; the stopwatch; local and world time; the date.
- **Small talk:** greetings, jokes, coin/dice/random numbers, help, and honest answers about what Siri is.

**Adding an intent:** add an object to `INTENTS` in `intents.ts` with a few `examples`, a `score` and a `run`. Set `command: true` if it can be part of a chain. New action types go in `SiriAction` and `runSiriAction()` in `components/os-experience.tsx`.

What it can't do: understand anything it wasn't written for. "What's a good project to learn Rust?" gets the fallback answer.

## Ground rules for the AI version

1. **Free to run:** no paid API, no card on file. Every hosted option below is a free tier, and when a tier is exhausted Siri falls back to the Phase 0 matcher instead of failing.
2. **Open models only:** open-weight models such as Llama, Qwen, Mistral, Gemma, gpt-oss and DeepSeek. Closed models like GPT, Claude or Gemini are not used.
3. **No secrets in the browser:** API keys live in server environment variables and are only used inside a Next.js route handler. The inspiration project shipped its Groq key to every visitor (`VITE_GROQ_API_KEY`); this one won't.
4. **The model proposes, the app decides:** the model can only *ask* for actions from a fixed list (the `SiriAction` union). The server checks every action before sending it back, and URLs are allow-listed. Prompt injection can then, at worst, open an app or toggle dark mode.

## Options compared

| Option | What it is | Cost | Pros | Cons |
|---|---|---|---|---|
| **A. Hosted free tier (Groq)** | Open-weight models (Llama, Qwen, gpt-oss) behind an OpenAI-compatible API, plus Whisper for speech-to-text | Free tier with per-minute and per-day limits | Very fast; supports tool calling; one key covers chat and speech | The service itself isn't open source; limits can change |
| **B. OpenRouter free models** | `:free` variants of open models from several providers | Free with a daily request cap | Many models; OpenAI-compatible; good as a backup | Low daily cap; free models come and go |
| **C. Cloudflare Workers AI** | Open models, Whisper and open TTS on Cloudflare's free daily allowance | Free daily allowance | Chat, speech-to-text and text-to-speech in one place | Needs a Cloudflare account; smaller model choice |
| **D. Hugging Face Inference** | Open models through HF's providers | Small free monthly credit | Biggest model catalogue | Credit runs out quickly with real traffic |
| **E. In-browser with WebLLM** (Apache-2.0) | The model runs on the visitor's own GPU via WebGPU, e.g. Qwen or Llama 1–3B | Free forever, no server, no limits | Fully open source end to end; private; works offline after download | Downloads 0.5–2 GB the first time; needs WebGPU; slow on weak laptops and most phones |

Free-tier limits and model lists change often. Check each provider's current limits and available models when building Phase 1.

## Recommendation

Use a **hybrid** setup, so a free-tier outage never breaks Siri:

```
question
  ├─ simple command? ("open notes", "dark mode") ── Phase 0 matcher, instant, no API call
  └─ otherwise ── POST /api/siri ──► Groq (A) ──► if limited: OpenRouter free (B) ──► if both fail: Phase 0 fallback
                                                         (optional) WebLLM in the browser (E) when the visitor turns it on
```

Commands keep going through the matcher, so free-tier quota is only spent on real questions.

## Phases

### Phase 1: AI answers (text)
- **Route:** `app/api/siri/route.ts` takes a POST `{ message, history }` (last 6 turns, capped length).
  - It calls the provider through the OpenAI-compatible `chat/completions` format, so switching between Groq, OpenRouter and Cloudflare is a base-URL change.
  - It streams the reply.
- **System prompt:** Siri's personality and rules, plus the whole portfolio profile, built from `constants/terminal.ts` at request time. The profile is a few KB, so no vector database or RAG is needed.
- **Tools:**
  - `open_app(app_id: enum of AppIds)`
  - `set_setting(key: enum, value)`
  - `open_resume()`
  - `lock_screen()`

  The server turns tool calls into `SiriAction`s and drops anything not on the list.
- **Client:** add `askSiri()` in `lib/siri/index.ts`, which tries the matcher first, then the route. On any error or timeout (about 8 s) it uses the matcher's fallback.
- **Abuse limits:** a per-IP rate limit (in-memory to start), a 500-character input cap and a `max_tokens` cap of about 300. Prompts aren't logged.
- **Env:** `GROQ_API_KEY`, `OPENROUTER_API_KEY` (optional), `SIRI_MODEL`. Document these in `.env.example`.

### Phase 2: Better voice
- **Speech-to-text:**
  - Keep the browser's SpeechRecognition where it exists. It's free, but in Chrome the audio is processed by Google, so it isn't open source.
  - Where it's missing (Firefox), record with `MediaRecorder` and send the audio to **Whisper** (open source) on Groq's or Cloudflare's free tier, through a second route `app/api/siri/transcribe`.
- **Text-to-speech:** `speechSynthesis` stays the default. As an option, add **Kokoro-82M** (Apache-2.0) running in the browser through `kokoro-js` for a more natural voice. It downloads about 80–300 MB the first time, so it's opt-in.
- **Sound:** an activation chime generated with the Web Audio API. The `siri.mp3` in the inspiration project looks like Apple's own sound, so it isn't used.

### Phase 3 (optional): Fully offline Siri
- **Setting:** a "Run Siri on this device" toggle in System Settings, under a new Siri panel.
- **Model:** WebLLM with a small Qwen or Llama model, downloaded once on first use with a progress bar and cached by the browser.
- **Tools:** the same prompt and tool list, so replies keep the `SiriReply` shape. Only offered when `navigator.gpu` is available.

### Phase 4: Polish
- **Panel:** stream text into the panel word by word, and keep a short conversation history in the panel.
- **Orb:** make it react to the microphone level using an `AnalyserNode`.
- **Suggestions:** adapt to context, for example "Tell me about this project" while Finder is open.

## Files the work touches

| File | Change |
|---|---|
| `lib/siri/index.ts` | Keep `answer()` as the first pass and fallback; add `askSiri()` and the tool → `SiriAction` mapping |
| `app/api/siri/route.ts` | New: provider call, tool validation, rate limit |
| `app/api/siri/transcribe/route.ts` | New (Phase 2): Whisper fallback |
| `components/siri.tsx` | Streaming text, conversation history, recording fallback |
| `components/apps/SystemSettings.tsx` | Siri panel: voice on/off, on-device mode (Phase 3) |
| `.env.example` | Provider keys and model name |
