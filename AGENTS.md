# Agent instructions

## Project and scope

Обиняки is a Russian-language, framework-free JavaScript SPA for showing cards during a physical tabletop game. Dice, timers, movement and scoring happen at the table. Keep the application static and client-side: no application backend, database server or required external services.

Work in the actual repository checkout. Verify `pwd` and `git status` before editing; do not create a replacement checkout in a tool's default workspace. Preserve unrelated user edits. Keep this file focused on current architecture and reusable instructions, not implementation history or session logs.

## Runtime and commands

Node.js 20+ and npm are required. The project uses ES modules and Node built-ins; no dependency installation is needed. Use the user's installed Node, including an NVM installation if necessary; do not hardcode a contributor's home directory or Node version in project files.

- `npm run dev`: serve on `http://127.0.0.1:5173`, building at startup and when the root document is requested. Refresh the browser to rebuild changes.
- `npm run preview`: serve the existing `dist` without rebuilding. Build first.
- `PORT=8080 npm run dev`: use a different local port.
- `npm run gentasks`: validate all deck JSON files and regenerate `tasks/index.json`.
- `npm run build`: regenerate the catalogue, compile templates and write the static site to `dist`.
- `npm test`: run Node's built-in test runner.

Both server modes use the same default port. Stop the relevant server before starting another on that port. Restart the server after changing its implementation. The local server is a development utility, not a production backend. Deploy only the contents of `dist`; relative asset URLs must work under a hosting subdirectory. Open the app over HTTP(S), not `file://`; use HTTPS for public hosting because progress keys use Web Crypto.

## Source layout

- `src/js/main.js`: screens, events, deck loading, drawing and browser persistence.
- `src/js/database.js`: IndexedDB deck storage and MD5 identifiers from exact UTF-8 deck titles; explicitly assembled into `dist/main.js`.
- `src/js/cards.js`: deck validation and random drawing without replacement.
- `src/templates/index.html`: authoritative document template.
- `src/templates/header.html`, `footer.html`: shared shell.
- `src/templates/home.html`, `decks.html`, `choose.html`: complete screens.
- `src/templates/card-5.html`, `card-6.html`: complete card screens, including navigation.
- `src/templates/dice.html`: shared SVG die icon.
- `src/style.css`: readable, multiline CSS.
- `scripts/templates.js`: build-time template compiler.
- `scripts/build.js`: static build and explicit assembly of application modules.
- `scripts/gentasks.js`: deck discovery, validation and catalogue generation.
- `utils/server.js`: localhost-only static development/preview server.
- `tasks/cards/`: editable deck JSON files; filenames must match `[a-z0-9]+.json`.
- `tasks/index.json`: generated catalogue; do not edit manually.
- `tests/`: card logic and template compiler tests.
- `research/`: ignored scratch files, deck prompts, research notes and generation helpers.
- `docs/DECK_PROMPT.md`: short user-facing prompt template for a new deck.
- `skills/DECK_GENERATION.md`: authoritative deck content rules and JSON specification.

Build output consists of `dist/index.html`, `dist/main.js`, `dist/style.css`, `dist/assets/fonts/`, `dist/assets/icons/`, `dist/favicon.ico` and `dist/tasks/`. Do not edit generated files. The root `index.html` is not used by the build or server; edit `src/templates/index.html` instead.

Templates support escaped `{{name}}`, trusted raw `{{{name}}}`, `{{#if name}}…{{/if}}` and `{{#each items}}…{{/each}}`. Compilation happens during the build; the browser receives ordinary rendering functions, without fetching or parsing templates. Pass user/deck text through escaped substitutions; reserve raw substitutions for trusted application markup such as SVG icons. Keep templates grouped by screen or card rather than splitting individual labels and buttons into files.

The build concatenates known JS modules and removes their imports/exports; it is not a general-purpose module bundler. When adding a module, explicitly update the assembly and verify the resulting `dist/main.js` rather than assuming arbitrary imports are bundled.

## UI and state

Screen navigation uses hash URLs and the browser History API. History follows navigation levels: catalogue → card type → card. Next card replaces the current card history entry; Back returns to the parent level. Restoring a card from history must render that card without drawing again or changing progress. The deck catalogue is the start screen and logo destination; the mode chooser is currently unused. Keep the header Back control visible but disabled on the catalogue screen.

Use the existing dark theme with orange accents. Support mobile and desktop Chrome and Firefox. Preserve hover, keyboard focus, readable wrapping and large navigation buttons. CSS pseudo-classes must not contain spaces after the colon (for example `button:hover:not(:disabled)`).

Cards 1–5 show a topic and all five tasks with die icons. Cards 6 show the action title, its description and all task strings. Keep Back on the left and Next on the right. Draw randomly from unseen cards independently in both piles; do not reintroduce sequential selection or repeat cards before a reset. The counter describes the number of cards shown in that pile, not the card's original array index.

Progress is stored in localStorage using a hash of the entire deck JSON. Changing content, order or metadata changes the progress key. Warn about this when revising an existing playable deck. Uploaded JSON stays in the browser and is saved in IndexedDB. Imported decks use MD5 of their exact title as the storage ID; overwrites and deletion require the shared HTML confirmation dialog. Deck contents never go into localStorage. If storage is unavailable, drawing should still work within the session.

## Generating or revising a deck

Read [the generation rules](skills/DECK_GENERATION.md) before generating, changing or validating deck content. Treat that document as the single source of truth for schema, allowed actions, word lengths and difficulty guidance; do not duplicate all its rules here. The runtime validator checks structural validity, not editorial quality or full semantic compliance.

Use the user's filled prompt, typically following [this structure](docs/DECK_PROMPT.md), for the title, filename, exact topic names and topic descriptions. Preserve spelling and case of topic titles, including deliberate jokes. Descriptions may specify audience, humour, exclusions and preferred terminology.

Unless the user specifies otherwise:

- Generate 150 cards in `tasks_5` and 150 cards in `tasks_6`.
- Balance topics approximately evenly, and write a short spoiler-free deck description.
- Use Russian, broadly recognisable vocabulary and the difficulty guidance in the generation rules.
- Do not inherit the tone, adult content or private in-jokes of another existing deck. Derive those from the current prompt; do not assume an adult audience if it is unspecified.
- Research each topic online to verify unfamiliar terms, brand spelling and the recognisability of slang. Reuse existing research when the user requests it or when revising only weights/layouts. Save source links and brief notes in `research/<filename>-sources.md`.
- Write original tasks rather than copying commercial card collections. Avoid exact duplicate answers, including across piles, and obvious rephrasings used to pad the requested volume.
- Choose actions that suit their answers. Judge difficulty for the requested audience, vary action layouts and avoid making every card follow the same fixed pattern.

Resolve routine choices independently. Ask only when a missing parameter or conflicting constraint materially prevents a valid result. Do not silently overwrite an unrelated existing deck. For a revision, preserve content outside the requested change and verify that it remains intact.

Write the resulting UTF-8 JSON to `tasks/cards/<filename>.json`. A deck has `title`, `description`, `topics`, `tasks_5` and `tasks_6`; consult the generation rules for exact nested types. Do not extend the schema or change application code just to accommodate a generated deck without a separate request.

### No spoilers

By default, the requester intends to play without knowing the answers beforehand. Do not reveal actual generated answers, sample cards, JSON excerpts, answer-bearing diffs, screenshots or terminal output. Check content privately and report errors by filename, card number and field, not by quoting answers. Use the demonstration deck for visible UI checks. In the final response give only the deck title, filename, counts and verification results. This is a workflow preference, not encryption: the answers remain readable in JSON and Git diffs.

### Validation and completion

Check both structure and content: requested counts, exact topics, references, five tasks per ordinary card, 1–6 strings per special card, six strings per blitz, action descriptions, word lengths, casing, duplicate answers, thematic balance and feasibility. Validate the actual generated deck with `validateDeck`, not just the test fixtures.

Run `npm run gentasks` and `npm run build` after a deck change. Run appropriate tests after logic/compiler changes, and use `git diff --check` for edited files. Inspect the built site when changing rendering; exercise both card types, navigation and responsive layout. Be precise about verification: automated string/render checks are not a visual browser inspection.

Do not print generated deck content while running checks. If a check fails, fix the affected source, regenerate and verify before reporting completion. Keep scratch scripts and source notes under `research/`; do not commit personal paths, local environment settings or temporary backups.

## Public repository and personal decks

The public built-in decks are `tasks/cards/hookah.json` (demonstration) and `tasks/cards/provodach.json` (radio community deck). Other contents of `tasks/cards/`, the generated `tasks/index.json`, `dist/` and `research/` are ignored. Do not force-add personal decks or generated catalogues. Builds still discover all local decks, so a locally built `dist` may contain private content; do not treat it as a public demo build. To publish an additional deck, first obtain an explicit request to include that specific deck.
