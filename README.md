# R-Model model: source

Source for the interactive R-Model explorer, deployed at https://model.therelationshiplab.co
(`site` branch, built `index.html`) and as the claude.ai artifact.

## Build and test

```
npm install
npx playwright install chromium
npm test            # type-check, build, voice tests, explorer acceptance tests
```

`npm run build` writes `r-model-relational-field.html` (artifact page) and `site/index.html` (self-hosted page).
Copy `site/index.html` to the `site` branch to deploy.

## Voice: how it works everywhere

`src/speech.js` is the only place that speaks. It chooses:

1. **Claude voice** (claude.ai `tts` capability) when the page runs on claude.ai and it is granted.
2. **Browser voice** (Web Speech API `speechSynthesis`) everywhere else: the self-hosted site, Safari, Firefox,
   Edge, iOS and Android. It waits for voices that load late, prefers en-GB voices, splits long text so Chrome
   does not cut it off, keeps Chrome's queue alive, and primes the voice on the first tap for iOS Safari.
3. If the Claude voice is refused mid-session, the same words are spoken by the browser voice.
4. With no voice at all, the words stay on screen and the footer says reading aloud is not available.

`window.__rmodelSpeech.status()` in the browser console shows which engine is in use and why.

`tests/voice.cjs` checks every one of those paths (Chrome, Safari/iOS gesture rules, Firefox late voices,
claude.ai voice, refusal fallback, hanging lookup, no engine, all four voices, channels, Stop, Voices-tab Hear).
GitHub Actions runs it in Chromium, Firefox and WebKit on every push to `model-src` and every Monday.
