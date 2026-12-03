# Siri: plan for a free, open-source AI brain

## Where Siri stands today (Phase 0, built)

- **Opening Siri:** the Siri icon in the menu bar, ⌥Space, Spotlight or Launchpad. On phones it appears as a sheet at the bottom of the screen.
- **The brain:** `lib/siri.ts` matches intents in the browser. It's free, instant, works offline and needs no key.
  - It answers questions about Adwaith from `constants/terminal.ts`, the same data the Terminal app shows: intro, skills, projects and contact.
  - It carries out commands: open an app, dark/light mode, volume, brightness, Night Shift, Wi-Fi, Bluetooth, wallpaper, lock screen, and the résumé.
- **Voice:** the mic button uses the browser's built-in speech recognition. Replies to spoken questions are read aloud with the browser's `speechSynthesis`.
- **The contract:** every answer is a `SiriReply { text, actions?, suggestions? }`. The UI (`components/siri.tsx`) only renders replies and runs actions, so a smarter brain can replace the matcher without touching the UI.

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
- **Client:** add `askSiri()` in `lib/siri.ts`, which tries the matcher first, then the route. On any error or timeout (about 8 s) it uses the matcher's fallback.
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
| `lib/siri.ts` | Keep `answer()` as the fallback; add `askSiri()` and the tool → `SiriAction` mapping |
| `app/api/siri/route.ts` | New: provider call, tool validation, rate limit |
| `app/api/siri/transcribe/route.ts` | New (Phase 2): Whisper fallback |
| `components/siri.tsx` | Streaming text, conversation history, recording fallback |
| `components/apps/SystemSettings.tsx` | Siri panel: voice on/off, on-device mode (Phase 3) |
| `.env.example` | Provider keys and model name |
