# Privacy: what is checked, and what is not

FormReady processes photos, signatures and PDFs in the browser. This page says
how that is checked, so you do not have to take it on trust.

## The check

```bash
npm run build
npm run privacy-proof
```

It drives a real Chrome or Edge through FormReady and records every request
the page, its workers and the service worker make, while it:

- prepares every upload of every exam, and builds the ZIP;
- merges and compresses PDFs in the PDF tool;
- saves everything for offline use;
- crashes the worker and opens the problem report panel.

It passes only if every request is a plain GET for one of the site's own
published files: no body, no cookies, no unusual headers, and nothing added to
the address except the chosen exam and step. To check a live site, add its
address: `npm run privacy-proof -- https://formready.prasoonk2810.workers.dev`

Controls show the check can fail. A deliberate leak with the security policy
off must be recorded. The same leak with the policy on must be blocked, from
the page and from the worker.

**Result on 30 November 2026:** all checks passed on the live site (version
4242f2a, 270 requests) and on a local build. The count varies slightly between
runs. The test browser has Chrome's local network protection switched off, so
the leak controls test FormReady's security policy and not Chrome's.

## The second layer

The Content-Security-Policy in `public/_headers` includes `connect-src 'self'`,
which stops scripts on the page from making background requests to other sites.

## What this does not cover

- **Page navigation and WebRTC.** The policy does not block these, and the
  check does not record WebRTC. FormReady's own code uses neither to send data.
- **The web host.** Like any website, Cloudflare sees that a visitor loaded
  the site's files: IP address, browser and time. The address can include the
  chosen exam and step, never a file or a file's name.
- **Links people choose to open**, such as an official notice or GitHub. The
  report link carries no details. Anything pasted into a report is public.
- **The browser and its extensions.** An extension with access to the page can
  read what is on it.
- **Real faces.** The check uses drawn test images, so it exercises the face
  detector but not the crop around a found face.
