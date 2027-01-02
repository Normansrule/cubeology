# Security

## Reporting a problem

Please report security problems privately through GitHub: on the repository's Security tab, choose
"Report a vulnerability." Do not open a public issue for them. Expect an answer within a week; a fix and a release
follow as soon as one is ready, with credit if you would like it.

## Supported versions

Only the latest release receives fixes.

## What Cubeology does and does not do

- **The website** loads only its own files. Its Content-Security-Policy allows scripts, styles, images, the worker, and
  connections from its own origin only (plus `'wasm-unsafe-eval'` so the WebAssembly can compile), and nothing
  else: no outside fonts, scripts, analytics, or trackers. It sends nothing anywhere. It
  stores nothing either, unless you turn on practice history, which is kept in your own browser until you turn it off.
- **`cubeology serve`** listens on 127.0.0.1 only, so other machines on the network cannot reach it. It answers only
  requests whose Host is `127.0.0.1:PORT` or `localhost:PORT`, which blocks DNS-rebinding attacks from other sites. Its
  `/api/` endpoints accept only `application/json` POSTs with no foreign `Origin` and no cross-site fetch metadata,
  so another site's page cannot use them. Requests are limited in size and time, and a move sequence may come to at
  most 10,000 turns, so a short request cannot ask for more work or memory than the computer has. Every response
  carries the same Content-Security-Policy as the page, plus `frame-ancestors 'none'`,
  `X-Content-Type-Options: nosniff`, and `Referrer-Policy: no-referrer`.
- **The terminal commands** read only their arguments and write only to the terminal.
- **Releases** are built by GitHub Actions from the tagged source, with the third-party actions pinned to commit SHAs,
  and each release lists the SHA-256 of every file in `SHA256SUMS`. The binaries are not code-signed yet.
