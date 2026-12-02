# FormReady

**Exam-ready photos, signatures and PDFs, made in your browser.**

### [Open FormReady](https://formready.prasoonk2810.workers.dev)

Exam portals reject files for small reasons: a signature that is 22 KB instead
of 20, a photo in the wrong shape, a marksheet PDF that is too big. FormReady
takes a phone photo, a signature on paper and your PDFs, and prepares them to
each exam's published rules. Your files are processed on your device and are
not uploaded.

![Choosing an exam: IBPS PO/MT, JEE (Main), NEET (UG), SSC CGL, UPSC or UPSSSC, each with the date its rules were checked](docs/images/pick-exam.png)

## What it does

1. **Pick your exam.** FormReady shows the uploads it asks for and the rules
   for each, taken from the official notice and dated.
2. **Choose your files.** Photos are cropped around the face, with an optional
   white background. Signatures are lifted off the paper, shadows removed.
   PDFs are merged and compressed under the limit.
3. **See the proof.** Every finished file is read again and checked rule by
   rule: type, size, dimensions, resolution, file name and page size.
4. **Download** one file, or all of them as a ZIP.

![A signature photographed on shaded paper, the cleaned 140 by 60 pixel result, and a table checking it against the exam's rules](docs/images/signature-checked.png)

It says what it did. If it had to choose a size the notice does not give, or
add blank data to reach a minimum, the report tells you.

<img src="docs/images/phone.png" alt="The same signature result on a phone" width="260">

It works on phones, can be installed as an app, and works offline for the
tools you have saved. A separate tool merges and compresses PDFs for any exam.

## Exams

| Exam | Rules checked |
| --- | --- |
| IBPS PO/MT | 2 December 2026 |
| JEE (Main) 2027 | 2 December 2026 |
| NEET (UG) 2026 | 2 December 2026 |
| SSC CGL 2026 (signature only; the photo is taken live) | 2 December 2026 |
| UPSC | 2 December 2026 |
| UPSSSC | 2 December 2026 |

Rules change every cycle. Check the latest notice before you apply. Sources,
and the places where notices contradict themselves, are in
[docs/portal-rules.md](docs/portal-rules.md).

## Privacy

There is no account, database or analytics. A repeatable check drives a real
browser through every tool and records each network request: on the live site,
all were plain GETs for the site's own files. A Content-Security-Policy also
blocks background requests to other sites. What this covers, and what it does
not, is in [docs/privacy.md](docs/privacy.md).

## Limits

FormReady is in development.

- Files are checked against published rules. They have **not yet been tried on
  the live portals**.
- It has been tested on studio portraits and drawn signatures, **not yet on a
  range of real phone photos**.
- It cannot take the live photo some portals ask for.
- HEIC photos are not supported. Use JPG or PNG.
- Prepared files are lost if you reload the page, so download them first.
- A PDF below a portal's minimum size gets a warning, not a fix.
- The SSC signature width, and the UPSSSC photo and signature dimensions,
  still need checking against the live forms.

## How it is built

React and TypeScript, built with Vite, served as static files from Cloudflare.

| Part | How |
| --- | --- |
| Heavy work | A Web Worker, called through Comlink, that recovers from crashes and hangs |
| Faces and backgrounds | MediaPipe, with its models served from this site |
| Signatures | Adaptive thresholding and connected components, written for this project |
| PDFs | pdf-lib to merge, PDF.js for previews, Ghostscript (WebAssembly) to compress |
| Fitting a KB limit | A binary search over JPEG quality, or stepped PDF resolutions |
| Exam rules | One JSON file per exam, checked by a Zod schema |
| Offline | A service worker generated from each build's own file list |

The two large engines, about 15 MB each, download only when a tool needs them.

## Develop

Requires Node.js 20.19+ or 22.12+.

```bash
npm install
npm run dev
```

| Command | What it does |
| --- | --- |
| `npm test` | Runs the tests, including a check of every exam preset |
| `npm run lint` | Lints the code with Oxlint |
| `npm run build` | Type-checks and builds the site into `dist/` |
| `npm run preview` | Serves the built site locally, with offline mode on |
| `npm run privacy-proof` | After a build, records every network request while a real browser uses each tool (needs Chrome or Edge, and Node.js 22+) |

Cloudflare runs `npm run build` and serves `dist/` as set in `wrangler.jsonc`.
Every push to `main` deploys; other branches get a preview build.

## Help

The most useful thing you can do is report a changed exam rule. See
[CONTRIBUTING.md](CONTRIBUTING.md). Please never attach real photos, signatures
or documents to an issue.

## Licence

AGPL-3.0-or-later. See [LICENSE](LICENSE).
