# Warstwa językowa (NL → intencja → komendy) — przygotowanie pod LLM

> **Aktualny stan:** pełny kontrakt i provider w przeglądarce (transformers.js + Qwen3-0.6B ONNX,
> WebGPU/WASM, cache offline) opisuje `docs/ai-interface.md`. Doszły intencje `move_to` (landmarki:
> `pod_oknem`, `prawa_sciana`, …, `rog`, `przy`), `select`, `focus`, rotacja względna (`rotate` → `turn`),
> deterministyczna geometria w `public/js/nlp-geometry.js` i panel „Asystent AI (eksperymentalny)”.

## Co już jest
- `public/js/nlp.js`:
  - **parser regułowy** (`nlp.parse`, `nlp.run`) — działa offline, bez modelu: dodawanie szablonów z wymiarami
    (`dodaj szafkę 80x220x60`), przesuwanie (`przesuń o 20 cm w lewo`), obrót (`obróć o 90`), usuwanie, cofnij/ponów,
    pomieszczenie (`pomieszczenie 4 x 3.5 x 2.5 m`), widok (`widok z góry`), pomoc;
  - **kontrakt intencji** (JSON) + `nlp.validateIntent` + `nlp.toCommands` → istniejące komendy Stolarza (`tpl`, `move`, `rotate`, `room`, `view`, `delete`, `undo`/redo…);
  - **rejestr providerów LLM**: `nlp.registerProvider(name, fn)`, `nlp.setProvider(name)`, `nlp.interpret(text)`
    (reguły → model, jeśli reguły nie rozpoznały zdania);
  - `nlp.buildSystemPrompt()` — gotowy prompt systemowy (EN/JSON) dla małego modelu.
- Komenda w linii komend: `nl "…"` (alias `powiedz "…"`), status: `llm`.
- Model **nie liczy geometrii** — zwraca intencję (JSON), którą wykonują komendy i waliduje DRC/kolizje.

## Schemat intencji
```json
{ "intent": "add_template", "kind": "szafka", "params": { "width": 800, "height": 2200, "depth": 600 } }
{ "intent": "move", "dx": -200, "dy": 0, "dz": 0 }
{ "intent": "rotate", "axis": "y", "deg": 90 }
{ "intent": "delete" }
{ "intent": "query", "text": "gdzie ustawić szafkę?", "answer": "…" }
```
Osie: lewo −X, prawo +X, przód +Z, tył −Z, góra +Y, dół −Y. Jednostki: mm.

## Podłączenie modelu w przeglądarce (na mocniejszym sprzęcie)
Model ładuje się w przeglądarce (WebGPU/WASM) i **nie trafia do repo**:

```js
// w app.js (lub osobnym module ładowanym leniwie), po załadowaniu biblioteki:
import * as nlp from './js/nlp.js';

// Wariant A: WebLLM (WebGPU, np. Llama-3.2-1B / Qwen2.5-1.5B Instruct — pobierane z HuggingFace i cache'owane w przeglądarce)
nlp.registerProvider('webllm', async (system, user) => {
  const { CreateMLCEngine } = await import('https://esm.run/@mlc-ai/web-llm');
  const engine = window.__llm || (window.__llm = await CreateMLCEngine('Qwen2.5-1.5B-Instruct-q4f16_1-MLC'));
  const r = await engine.chat.completions.create({ messages: [{ role: 'system', content: system }, { role: 'user', content: user }], temperature: 0 });
  return r.choices[0].message.content;
});

// Wariant B: transformers.js (WASM/WebGPU, model ONNX q4)
nlp.registerProvider('transformers', async (system, user) => {
  const { pipeline } = await import('https://cdn.jsdelivr.net/npm/@huggingface/transformers');
  const gen = window.__gen || (window.__gen = await pipeline('text-generation', 'Qwen/Qwen2.5-1.5B-Instruct', { dtype: 'q4' }));
  const out = await gen([{ role: 'system', content: system }, { role: 'user', content: user }], { max_new_tokens: 200, temperature: 0 });
  return out[0].generated_text.at(-1).content;
});

// Wariant C: zdalne API (opcjonalnie, klucz użytkownika w localStorage — poza repo)
```

Po rejestracji: `nlp.interpret("ustaw szafkę 80 przy prawej ścianie")` → intencja → `nlp.toCommands` →
`runCommand`. Sterowanie głosem: Web Speech API (`SpeechRecognition`, `pl-PL`) → tekst → `nl`.

## Modele poza gitem
`.gitignore` zawiera: `public/models-llm/`, `*.gguf`, `*.onnx`, `*.onnx.data`, `*.wasm` (modele lokalne kładź w
`public/models-llm/`, ale równie dobrze mogą być pobierane z CDN i cache'owane przez przeglądarkę).
