# Contributing to FormReady

Thank you for helping. FormReady turns a phone photo, a signature and a pile of
marksheets into files that pass exam portal upload rules, all on the user's
own device. Most people who use it are students filling in a form against a
deadline, often on a cheap phone and slow data. Keep them in mind with every
change.

## What helps most

1. **Report changed rules.** Exam bodies change their upload rules every
   cycle. If a notice now says something different from FormReady, that is
   the most useful thing you can tell us. Open a
   [rules changed issue](../../issues/new?template=rules-changed.yml) with a
   link to the official notice.
2. **Add an exam.** See [Add or update an exam](#add-or-update-an-exam).
3. **Report a bug.** Open a [bug report](../../issues/new?template=bug-report.yml).
   **Never attach a real photo, signature or document**, yours or anyone
   else's. Describe the problem, or use a test image.
4. **Fix something.** Small, focused pull requests are easiest to review.

## Ground rules

These are promises to users. A change that breaks one will not be merged.

- **Files never leave the device.** No code may upload, send or log a user's
  files, or anything read from them (sizes and counts included). All
  processing happens in the browser, in the worker in `src/workers/`.
- **No third-party code at runtime.** No CDNs, trackers or external fonts.
  Every script, WASM engine and model is bundled and served from our own
  site, so the app works offline and nothing leaks through a third party.
- **Rules come only from official sources.** The exam body's own notice or
  portal, never a coaching site or another resizer tool. They often disagree
  with the official text.
- **Plain language.** Messages tell people what happened and what to do next,
  in short sentences, with no jargon. "Your head looks tilted. Hold your head
  straight." not "Roll angle exceeds threshold."
- **Be honest about what the app did.** If FormReady chose a size the portal
  did not state, or padded a file to reach a minimum, it says so.

## Set up

You need Node.js 20.19+ or 22.12+.

```bash
npm install
npm run dev
```

Then open <http://localhost:5173>.

| Command | What it does |
| --- | --- |
| `npm run dev` | Runs the app with live reload. Offline mode is off in development. |
| `npm test` | Runs the tests, including a check of every exam preset |
| `npm run privacy-proof` | After a build: records every network request while a real browser uses each tool ([docs/privacy.md](docs/privacy.md)) |
| `npm run lint` | Lints the code with Oxlint |
| `npm run build` | Type-checks and builds the site into `dist/`, including the offline service worker |
| `npm run preview` | Serves the built site on <http://localhost:4173>, with offline mode on |

Before you open a pull request, run `npm test`, `npm run lint` and
`npm run build`. All three must pass.

## How the code is organised

| Folder | What is in it |
| --- | --- |
| `src/presets/` | One JSON file per exam with its upload rules, the schema that checks them, and `output-size.ts`, which turns a rule into an exact pixel size |
| `src/flow/` | The guided flow: pick an exam, prepare each upload, the validation report, and download all as a ZIP |
| `src/workers/` | The processing worker: PDF merging and compression (pdf-lib, Ghostscript), and image work in `image/` (decoding, face crop, background, signature cleanup, fitting to a KB limit) |
| `src/tools/` | The standalone PDF merge and compress tool |
| `src/offline/` | Registering the service worker, and the offline and update notices |
| `build/` | The build step that writes the offline service worker |
| `docs/portal-rules.md` | Every exam's rules as read from the official source, with the conflicts found |

Heavy work runs in a Web Worker so the page never freezes. The page calls it
through `getProcessor()` in `src/workers/client.ts`.

## Add or update an exam

Each exam is one JSON file in `src/presets/`. The tests check every file
against the schema in `src/presets/schema.ts`, so a mistake fails the tests
instead of reaching students.

1. **Find the official source.** Use the notice or portal page for the
   current cycle. Download it; links on government sites move.
2. **Record what it says in `docs/portal-rules.md`.** Add or update the
   exam's section: the source, every figure with where it appears (page,
   paragraph or annexure), and any place where the notice contradicts
   itself. Write "Not stated" when the notice gives no figure; never fill a
   gap from memory or another site.
3. **Edit or add the preset JSON.** The file name is the preset's `id`, such
   as `upsc.json` for `"id": "upsc"`. Set `source.checkedOn` to the date you
   read the source; the app shows it as "Rules as of".
4. **Run `npm test`.** If you added an exam, also add its id to the list in
   `src/presets/presets.test.ts`.
5. **Try it in the app.** Run `npm run dev`, pick the exam, and prepare each
   upload. Check the validation report under each file.

### Preset fields

| Field | Meaning |
| --- | --- |
| `id`, `name`, `body`, `exam` | Identity: `id` matches the file name; `name` is short (`"UPSC"`); `body` is the full name; `exam` says which exam or cycle the rules were checked against |
| `source` | `title`, `url` (https), `publishedOn` (the date printed on it, if any) and `checkedOn` |
| `liveCapture` | `true` if the portal also takes a live photo by webcam or phone. FormReady tells users it cannot do that part. |
| `uploads` | One entry per file the portal asks for (below) |
| `notes` | Anything else students should know |

Each upload:

| Field | Meaning |
| --- | --- |
| `id`, `label` | `id` is unique in the preset, like `"class10-certificate"`; `label` is what users see |
| `kind` | `photo`, `signature`, `thumbImpression`, `declaration` or `document`. It decides which tools prepare the file. |
| `format` | `jpeg` or `pdf` |
| `size` | `maxKB`, and `minKB` if the portal sets a minimum |
| `dimensions` | Only for JPEGs, in the form the notice uses: `pixels` (exact width and height; `preferred: true` if the notice says "preferred"), `centimetres` (with `dpi` only if the notice names one; `approximate: true` for "about"), or `pixelRange` (a min and max, with `appliesTo` saying which side, or `unspecified`). Leave it out if the notice gives no size. |
| `pageSize` | `"A4"` for PDFs if the notice requires it |
| `fileName` | Only if the portal enforces an exact name, without the extension, such as `"photo"` |
| `required` | `always`, or `conditional` for files only some candidates need, like a caste certificate |
| `minFaceCoverage` | Photos only: the smallest share of the photo the face must fill, from 0 to 1, if stated |
| `rules` | The notice's own rules for this file, in plain words. Users see them on the upload card. |
| `conflicts` | Where the notice contradicts itself: what each place says, and which figure the preset uses |

### When the notice contradicts itself

Notices often give two figures for the same thing. Choose the value that
passes both readings where you can. For example, if one place says 10–100 KB
and another 50–200 KB, use 50–100 KB. Write what you did in `conflicts` and in
`docs/portal-rules.md`.

### How "KB" is read

Notices never say whether a KB is 1,000 or 1,024 bytes. FormReady reads a
maximum as 1,000-byte KB and a minimum as 1,024-byte KB, so a file passes
either way. Write the notice's numbers in the preset as they are; the code
in `src/workers/kilobytes.ts` applies the rule.

## Changing code

- **Test what you change.** Tests sit next to the code as `*.test.ts` and run
  with Vitest. Image and PDF logic is written as plain functions where
  possible, so it can be tested without a browser.
- **Check it in a browser at phone width** (about 375 px wide), as well as on
  a desktop. Most users are on phones.
- **Large files.** If you add a new WASM engine or model, add it to the
  `HEAVY` list in `build/offline-plan.ts`, or the build stops. Large files are
  saved for offline use only when a tool needs them, so a first visit stays
  small on mobile data.
- **Keep the first page light.** Load large libraries on demand (`import()`
  or `React.lazy`), as the PDF tool and the image engines already do.

## Pull requests

- Work on a branch, not `main`.
- Write commit messages that say what changed and why, in plain words.
- In the pull request, say how you tested it: which exams, which kinds of
  file, and on which devices or screen sizes.
- Every push gets a preview build on Cloudflare. Check that it works there
  too.

## Licence

FormReady is free software under the AGPL-3.0-or-later licence. By
contributing, you agree that your contribution is released under the same
licence. See [LICENSE](LICENSE).
