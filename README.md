<p align="center">
  <img src="docs/assets/header-banner.png" alt="Detour — Terminal-first HTTP debugging proxy for mobile and web" width="100%" />
</p>

# Detour

[![License](https://img.shields.io/badge/license-Apache--2.0-blue.svg)](LICENSE)
[![Homebrew](https://img.shields.io/badge/homebrew-rwadada%2Fdetour-orange.svg)](https://github.com/rwadada/homebrew-detour)
[![npm](https://img.shields.io/npm/v/@rwadada/detour.svg)](https://www.npmjs.com/package/@rwadada/detour)
[![Node](https://img.shields.io/badge/node-%3E%3D22.12-brightgreen.svg)](package.json)
[![CI](https://github.com/rwadada/Detour/actions/workflows/pr.yml/badge.svg)](https://github.com/rwadada/Detour/actions/workflows/pr.yml)
[![Buy Me A Coffee](https://img.shields.io/badge/Buy%20Me%20A%20Coffee-Donate-yellow.svg)](https://buymeacoffee.com/rwadada)

**An HTTP(S) debugging proxy your coding agent can read.**

Point a phone, a simulator, a browser or a CI job at Detour, and every request it makes, HTTPS included, shows up live in a web dashboard. Run `detour mcp`, and Claude Code, Cursor or any other MCP client can search and read that same traffic while it debugs, so "why does this request fail?" is answered from the real request and response instead of a guess.

- **Agents read the real traffic.** `detour mcp` gives your coding agent tools to search captured exchanges, open one in full and diff two of them. It only reads, and credentials are redacted before anything reaches the agent. [How it works →](#detour-mcp-letting-a-coding-agent-read-the-traffic)
- **Devices set up in one command.** `detour setup --target android|ios|mac` trusts Detour's CA certificate and points the proxy at it: on an Android device over `adb`, on every booted iOS Simulator, and on macOS. No hand-copied certificates.
- **The same traffic, checked in CI.** `detour test -- npm run e2e` runs your tests through a fresh proxy and asserts on what they sent: missing auth headers, PII going to third parties, P95 latency.

Terminal-first and lightweight: no native dependencies, one CLI, and the dashboard opens in your browser.

- **Website & Documentation**: [detour.rwadada.com](https://detour.rwadada.com/)
- **Technical Article**: [rwadada.com - Detour Network Debug Tool](https://rwadada.com/#Route.TechArticle/DetourNetworkDebugTool202609)
- **Release Notes**: [CHANGELOG.md](CHANGELOG.md)

<p align="center">
  <img src="docs/assets/dashboard-preview.png" alt="Detour Real-Time Web Dashboard" width="100%" />
</p>

---

## Quick Start

```bash
# 1. Install via Homebrew (or: npm install -g @rwadada/detour, Node 22.12+)
brew tap rwadada/detour && brew install detour

# 2. Start the proxy on :8080 and the web dashboard on :9080 (opens in your browser).
#    --control-port 0 lets `detour mcp` connect; leave it off if you don't need it.
detour start --control-port 0

# 3. In another terminal, point your target at it: CA certificate and proxy in one step
detour setup --target android   # or: --target ios (booted Simulators), --target mac

# 4. Let your coding agent read the traffic (Claude Code shown; other MCP clients below)
claude mcp add detour -- detour mcp --port 8080
```

Just trying it out? `npx @rwadada/detour start` runs it without installing. Other MCP clients take the same command in their config; see [`detour mcp`](#detour-mcp-letting-a-coding-agent-read-the-traffic).

---

## Features at a Glance

- **Readable by Coding Agents (`detour mcp`)** — A read-only MCP server on stdio: Claude Code, Cursor and other MCP clients can check status, search exchanges with the dashboard's filter language, read one in full and compare two. Credentials are redacted by default.
- **Terminal-First & Ultra-Lightweight** — Boots in milliseconds with zero native C/C++ dependencies. Streamlined CLI with a zero-config real-time web dashboard.
- **Automated Environment Setup (`detour setup`)** — Trust CA certs and configure proxies on macOS, iOS Simulators, Android devices (ADB or camera QR code), and Linux with a single command.
- **Modern Protocols: HTTP/2 & gRPC** — Full HTTP/2 ALPN negotiation across client and upstream legs. Native gRPC (`application/grpc*`) frame decoding with custom `.proto` schemas.
- **CI & Communication Contract Tests (`detour test`)** — Assert against real captured traffic in CI pipelines: verify headers, detect PII leaks (email, credit card, SSN), and validate P95 latency budgets.
- **Record & Mock Server (`detour record` / `detour serve`)** — Capture live API traffic as portable JSON fixtures and replay them as a deterministic standalone HTTP mock server.
- **Declarative Rule Engine** — Mock endpoints (inline, or from a local file or folder: "Map Local"), redirect routes, rewrite headers/bodies (with JSON Merge Patch support), pause at breakpoints, or extend via CommonJS scripts.
- **Network Condition Simulation** — Simulate Slow 3G / Fast 3G, custom bandwidth limits, latency, packet loss, host blocklists, and host focus allowlists.
- **Security-Minded** — LAN mode with scrypt-hashed proxy credentials and dashboard passwords, automatic local HTTPS dashboard certificates, mTLS client certs, and upstream TLS certificate inspection.

---

## Table of Contents

- [Quick Start](#quick-start)
- [Getting Started](#getting-started)
  - [Homebrew (Recommended)](#homebrew-recommended)
  - [npx / npm](#npx--npm)
  - [From source](#from-source)
- [`detour setup` / `doctor` / `cleanup`](#detour-setup--doctor--cleanup-issue-65)
- [Web Dashboard](#web-dashboard)
- [LAN Access, Proxy Authentication & Dashboard Security](#lan-access-proxy-authentication-and-the-dashboard-password-issues-66-158-159)
- [Upstream TLS Trust, mTLS, and Certificate Visibility](#upstream-tls-trust-mtls-and-certificate-visibility-issue-160)
- [Upstream HTTP/2](#upstream-http2-issue-166)
- [Daemon Mode, CI, and Automation](#daemon-mode-ci-and-automation-issue-20)
  - [`detour mcp`: letting a coding agent read the traffic](#detour-mcp-letting-a-coding-agent-read-the-traffic)
- [Communication Contract Tests (`detour test`)](#communication-contract-tests-detour-test-issue-148)
- [Recording and Replaying Fixtures (`detour record` / `detour serve`)](#recording-and-replaying-fixtures-detour-record--detour-serve-issue-149)
- [Rule Engine (`rules.json`)](#rule-engine-rulesjson)
- [Performance Benchmarks](#performance-npm-run-bench-issue-163)
- [Development Checks](#checks)

---

## Getting Started

### Homebrew (recommended)

```bash
brew tap rwadada/detour
brew install detour
detour start
```

This installs from [rwadada/homebrew-detour](https://github.com/rwadada/homebrew-detour), which ships a self-contained release build — no `npm install` or Node toolchain setup required beyond Node itself (pulled in automatically as the formula's dependency). `brew tap` only needs to run once; `brew install detour`/`brew upgrade detour` work with no `rwadada/` prefix from then on.

#### Updating

Use `detour update` rather than a bare `brew upgrade detour` while Detour is running: Homebrew deletes the old version's files, and a still-running process keeps pointing at them (the dashboard stops loading). `detour update` checks the latest GitHub release, runs `brew update` + `brew upgrade` for you, then stops each running instance and relaunches it in the background on the new version with the same `start` arguments and working directory.

```bash
detour update --check   # just report whether a newer release exists
detour update           # upgrade + restart running instances (asks first)
detour update --yes     # same, without the prompt (for scripts)
```

Notes: an instance that was running in the foreground comes back as a background daemon (`detour status`/`detour stop` manage it as usual); captured traffic held in memory is lost on restart when you run `detour update` (use `--persist` to keep it) — except for the instance behind the dashboard's **Update now** button, see below; instances started by a Detour older than this feature aren't touched — restart them by hand. Installs other than Homebrew (a source checkout, `npm start`) can still use `--check` but must be updated manually. The `start` arguments are kept in `~/.detour/run/<port>.json` (owner-only permissions), so `--proxy-auth` credentials end up there as well as in the process list.

The dashboard also checks for new releases (the answer is cached for 6 hours, a failed lookup is retried after 10 minutes; set `DETOUR_NO_UPDATE_CHECK=1` to turn it off). The sidebar shows the running version with a **Check for updates** button that re-checks right away, skipping the cache (at most one lookup per 30 seconds, to stay within GitHub's anonymous rate limit). When a newer version exists a banner appears with an **Update now** button, which runs the same `detour update --yes` in a detached process (output goes to `~/.detour/update.log`) and reloads the page once the new version is up; if that process ends without restarting Detour, the banner reports it instead of waiting. Like the CLI, it restarts every tracked instance, not just the one serving the page. The instance serving the page keeps its traffic list across that restart: just before it stops, it writes its finished requests to `~/.detour/update-resume/<port>.json` (owner-only permissions — decrypted traffic can include credentials), and the relaunched instance (started with an internal `--resume-backlog` flag) loads that file back into its backlog and deletes it, so the open page reconnects to the same list instead of an empty one. Requests still in flight or paused at a breakpoint when the old process stops are not carried over, nor are WebSocket connections; a snapshot older than 10 minutes, or one left behind by an update that never relaunched, is ignored and removed on the next start. Other instances restarted by the same update start with an empty list. The button is offered only for Homebrew installs, only when the proxy port is not `0`, and only to a dashboard connection from this machine (loopback, without reverse-proxy `X-Forwarded-*`/`Forwarded` headers) or one that has signed in with the dashboard password (changing the password signs those sessions out of this right) — any other client just sees the banner with a pointer to `detour update`. A raw TCP forwarder or tunnel on the same machine is indistinguishable from a local client, so don't expose a password-less dashboard that way.

### npx / npm

Run Detour on the spot with `npx`, or install the `detour` CLI globally from npm (`@rwadada/detour`, requires Node 22.12+):

```bash
# Run without installing globally
npx @rwadada/detour start

# Or install globally and run `detour` directly
npm install -g @rwadada/detour
detour start
```

### From source

```bash
npm install
npm run build
npm start -- start
```

`npm start --` runs the `detour` command (`bin/detour.js`). If installed globally, `detour start` does the same thing.

- `--port <number>`: Port the proxy listens on (default: `8080`)
- `--dashboard-port <number>`: Port the web dashboard listens on (default: `--port` + `1000`, e.g. `9080` for the default proxy port `8080`)
- `--rules <path>`: Path to a rules file. When given, mock/route/rewrite/script rules are applied to matching requests (see below). Changes to the file are detected and reloaded automatically. When omitted, `passthrough.rule.json` in the current directory is loaded automatically if present
- `--dump <level>`: Verbosity of the request/response log (default: `summary`, one line per exchange, as today). `full` additionally prints each exchange's headers and body to the console; `file` skips the console spam and instead writes that same dump to its own file under `~/.detour/dumps`, one file per exchange (overwritten as it moves from request to response; the directory is 0700 and each file 0600, since bodies are not redacted). Both `full` and `file` redact sensitive headers (`Authorization`, `Proxy-Authorization`, `Cookie`, `Set-Cookie`, `X-Api-Key`, `X-Auth-Token`) as `[REDACTED]`; a JSON body is pretty-printed, anything else is shown as raw text
- `--no-http2`: Disables HTTP/2 (ALPN) on MITM'd HTTPS connections, falling back to HTTP/1.1 only. HTTP/2 is negotiated with the client by default — shown as `HTTP/2: on`/`off` in the startup banner, and tagged `[h2]` in the log/dashboard for exchanges that negotiated it. Independent of `--no-http2-upstream` below, which controls the separate proxy→upstream leg (see [Upstream HTTP/2](#upstream-http2-issue-166))
- `--no-http2-upstream`: Pins the proxy→upstream leg to HTTP/1.1, skipping the ALPN probe that otherwise negotiates HTTP/2 with a real upstream server that offers it (issue #166). See [Upstream HTTP/2](#upstream-http2-issue-166)
- `--auto-passthrough` / `--no-auto-passthrough`: Auto TLS passthrough, on by default (a passthrough tunnel goes through `--upstream-proxy` too, when one is set). When a client refuses Detour's certificate for a host with a TLS alert — an app that doesn't trust user-installed CAs, or one whose pinning fails the handshake (a Network Security Config `<pin-set>`) — later connections from that client address to that host and port are relayed as raw TLS for 10 minutes instead of being MITM'd (only if the connection actually opens with a TLS handshake — it can't carry anything else), so the app keeps working through the proxy (undecrypted), the way it would through a proxy that doesn't decrypt that host. Other devices, other ports and hosts you put in Focus stay MITM'd; apps on the same device (or local processes on this machine) share an address, so they share the passthrough too. The dashboard's Settings panel shows whether it is on, lists the client/host/port targets being relayed untouched with the time each has left, and has a **Forget all** button that forgets every refusal at once (say, right after installing the CA); toggling Intercept off and on, or changing Focus, does the same. The refusal itself shows up as a `CONNECT` row naming the host and the TLS alert, with or without passthrough. The connection the client refused is still lost, and so is one per host every 10 minutes after that, when the record expires and the client refuses again. A client that checks its pins only after the handshake succeeds (OkHttp's `CertificatePinner`) sends no alert, so it isn't detected. `detour config --auto-passthrough off` makes `--no-auto-passthrough` the default
- `--no-intercept` / `--intercept`: starts with Intercept off — every HTTPS connection is relayed untouched and nothing is decrypted, from the very first connection — for using Detour only as a route (say, to reach this machine's VPN), including for apps that won't accept its CA. Intercept is on by default; the dashboard can still toggle it either way. `detour config --intercept off` makes `--no-intercept` the default (issue #301)
- `--focus <patterns>` / `--no-focus`: starts with these host patterns in Focus, so only matching hosts are decrypted and every other host is relayed untouched. Comma-separated and repeatable (`--focus api.example.com --focus '*.example.net'`); a pattern without `:port` matches the scheme's default port only. `detour config --focus <patterns>` saves a default (`--focus off` clears it), and `--no-focus` ignores the saved default for one run. The dashboard can still change Focus. While Intercept is off, Focus has no effect until Intercept is turned back on. (issue #301)
- `--no-open`: skips auto-opening the dashboard in your default browser after startup (on by default; see [Web dashboard](#web-dashboard) below). Has no effect under `--headless`
- `--proto <path>`: Path to a `.proto` file used to decode gRPC (`application/grpc*`) message bodies, pretty-printing them instead of showing the raw protobuf-encoded bytes. Repeatable for a schema split across multiple files sharing imports. Applies both to the console/file dump (`--dump full`/`file`) and to the dashboard's body viewer, which is handed the loaded schema on connect and decodes each frame client-side (gRPC-Web trailer frames included). Without a `--proto`, gRPC traffic is still *detected* either way — the body viewer then says why it can't decode it rather than silently showing bytes
- `--allow-external-script-paths`: lets a rule's `script.path`/`mock.bodyFile`/`mock.bodyDir`/`rewrite` `body.setFile` resolve outside the directory `rules.json` lives in (an absolute path included) instead of being rejected. Off by default — see the security note under [`action.type: "script"`](#rule-engine-rulesjson) for why
- `--allow-scripts`: actually runs a `script` rule's `beforeRequest`/`beforeResponse` hooks. Off by default — without it, a matching `script` rule is skipped (with a warning) rather than executed. See the security note under [`action.type: "script"`](#rule-engine-rulesjson) for why
- `--script-timeout-ms <ms>`: how long a `script` rule's `beforeRequest`/`beforeResponse` hook may run before its exchange is forwarded untouched and the timeout is logged as an error (default: `5000`)
- `--persist [path]`: persists every finished exchange to a SQLite database, so the dashboard's History feature can search traffic that has already fallen out of the live 500-item backlog. Opt-in and off by default; defaults to `~/.detour/history.db` when passed with no path. The database holds decrypted traffic, so it is created 0600 wherever it lives, and an existing one you own is tightened to 0600. Requires Node 22.5+ (`node:sqlite`) — it deliberately adds no native npm dependency. The live backlog and the 256 KB per-body capture cap are unchanged: an exchange is persisted exactly as captured, truncated body and all
- `--max-capture-memory <MB>`: caps the live backlog's *total* captured-body memory (default `64`; issue #165), independent of its 500-item count cap — a handful of large bodies can otherwise account for hundreds of MB well before that count is ever reached (500 exchanges × two ~256 KB bodies each, base64-inflated, is well over 300 MB on its own). Evicts the oldest exchange(s) once exceeded, the same as hitting the count cap; still queryable via `--persist` above if that's on
- `--upstream-proxy <url>`: routes every proxy→upstream connection through another HTTP(S)/SOCKS proxy instead of connecting to the real destination directly — for a network (e.g. a corporate egress) only reachable that way. That includes connections relayed untouched (Intercept off, hosts outside Focus, auto TLS passthrough): an HTTP(S) upstream proxy gets a `CONNECT` for each, a SOCKS one a SOCKS connect. Accepts `http://`, `https://`, `socks://`, `socks4://`, `socks4a://`, `socks5://` and `socks5h://`, with optional `user:pass@` auth embedded in the URL (credentials are redacted from the startup banner and from any error it prints)

On first run, a local CA root certificate is generated at `~/.detour/certs/certs/ca.pem`. To decrypt HTTPS traffic, install this certificate as a trusted root certificate on your target browser/OS/device. `detour cert export [path]` writes it to `<path>` (or stdout, if omitted) — generating it first if this is the very first time Detour has run on this machine — for scripting that install rather than digging into `~/.detour/certs` by hand.

Where to install it, and the gotchas that specifically bite this step:
- **macOS**: `detour cert export ~/detour-ca.pem`, then double-click it to add it to Keychain Access, open it there, expand **Trust**, and set **When using this certificate** to **Always Trust**. Just adding it isn't enough — without this step macOS keeps it untrusted and HTTPS traffic through it will fail.
- **Windows**: export it, then `certmgr.msc` → **Trusted Root Certification Authorities** → **Certificates** → right-click → **All Tasks → Import…** and select the file.
- **iOS (physical device)**: AirDrop or email the exported file to the device and install the profile via **Settings → General → VPN & Device Management**. This alone isn't enough either — iOS installs it as *un*trusted for TLS until you separately flip it on under **Settings → General → About → Certificate Trust Settings**. Missing this second step is the single most common reason "nothing shows up" for HTTPS on iOS.
- **Android**: **Settings → Security → Encryption & credentials → Install a certificate → CA certificate**. Since Android 7 (API 24), apps don't trust user-added CAs by default unless they explicitly opt in via a `network_security_config` — so some apps (especially ones with their own certificate pinning) still won't show decrypted traffic even once the cert is installed; a rooted device installing the cert into the *system* store instead is the more reliable path for those. Certificate pinning in particular is often added to a production app *after* an earlier release already worked fine through Detour (or any other MITM proxy) — a release-build app that stopped showing decrypted traffic between two of its own versions, with no change on the proxy side, is a strong sign the newer build added pinning (Network Security Config `<pin-set>`, OkHttp's `CertificatePinner`, or a third-party app-shielding SDK). No MITM proxy can bypass that from the network side regardless of tool — it's enforced inside the app process — so the fix has to be on the app/device side: a debug- or QA-only build variant that skips pinning (see Android's own [Network Security Config docs](https://developer.android.com/training/articles/security-config)), or, for a build whose source you don't control, a rooted device with a runtime bypass (Frida/objection).
- **Simulators/emulators**: usually easiest — most accept a user-installed CA the same way a real device's OS does, without the pinning restrictions some individual apps add.

Once started, point an HTTP/HTTPS client at the `--port` you chose (e.g. `curl -x http://localhost:8080 https://example.com`, or your device's Wi-Fi proxy settings) and requests passing through will be logged to the console — and appear live in the web dashboard.

### `detour setup` / `doctor` / `cleanup` (issue #65)

Doing the above by hand for every target gets old fast, so `detour setup [--target <target>]` (`android`, `ios`, `mac`, `linux`, `windows`) automates it where it can:

- **mac**: trusts the CA cert in your login keychain (`security add-trusted-cert`, no `sudo` prompt) and points your active network service's HTTP/HTTPS proxy at it (`networksetup`).
- **android**: with a device connected over `adb`, pushes the CA cert to it (`adb push`) and opens Security settings there so you just have to tap through the install (Android won't accept a CA cert without that in-device confirmation), and sets the device's global HTTP proxy (`adb shell settings put global http_proxy`). For a device attached over **USB** it runs `adb reverse` and points the proxy at `localhost:<port>`, so traffic goes through the `adb` connection instead of the network — it keeps working when this machine's VPN blocks local-network traffic (a phone can then no longer reach this machine's LAN address at all). For a device reached over Wi-Fi (`adb` over the network), or if `adb reverse` fails, the proxy is this machine's LAN IP as before; `detour cleanup` removes the reverse again. A reverse you set by hand (`adb reverse tcp:8080 tcp:8080`) or left from an earlier run is simply reused; if the device's port is already forwarded to somewhere *else*, `detour setup` says where and prints the `adb … reverse --remove` command that clears it, and `detour doctor` points out a USB device that is still going through the network. A reverse is lost whenever the cable is pulled or the `adb` server restarts; run `detour start --adb-reverse` to have Detour put it back by itself each time a USB device is (re)connected (off by default; it starts the `adb` server, and it must forward the same port the device's proxy points at, so use the same `--port` for `detour setup` and `detour start`). The dashboard's Settings panel has the same switch ("Android (USB)" → "Keep adb reverse", with the number of USB devices connected), so it can be turned on or off without restarting; only a browser that opened the Dashboard URL with the access token (or logged in with the dashboard password) can flip it, since it runs `adb` on this machine. With no `adb` device found and `--target android` given explicitly, it falls back to a no-`adb` Wi-Fi pairing flow instead: it serves the CA cert over a local HTTP server and prints a QR code — scan it with the phone's camera (same Wi-Fi network) and Android offers to install the download as a CA cert directly, no USB or Developer Options required. (Only offered for an explicit `--target android`, not the blanket `detour setup` sweep, since it blocks waiting for a scan for a few minutes.) The Wi-Fi proxy step still needs the manual Settings steps above either way. If setting the proxy over `adb` fails with `WRITE_SECURE_SETTINGS`, the device is withholding that permission from `adb` — common on Xiaomi and other vendor builds. Turn on the matching switch in Developer options — "Disable permission monitoring" (newer ColorOS: "Disable system optimization") on OPPO, OnePlus and Realme, "USB debugging (Security settings)" on Xiaomi — and run it again, or set the proxy by hand (Wi-Fi → this network → Proxy → Manual).
- **linux**: sets GNOME's proxy (`gsettings`) to point at it, when `gsettings` is available.
- **ios**: trusts the CA cert on every booted Simulator (`xcrun simctl keychain <udid> add-root-cert`) — the Simulator shares this Mac's network stack, so it picks up whatever proxy `--target mac` configures with no separate step. A physical device still needs the manual steps above; Apple's device CLI (`devicectl`) has no equivalent to `simctl keychain` or a way to set a device's Wi-Fi proxy.
- **windows**: prints the manual steps above instead — no automation yet.

`detour setup` with no `--target` deliberately changes nothing: it walks all five targets and *reports* what each would need — the manual steps, plus the `detour setup --target <target>` to run for real — so a bare `detour setup` can't quietly rewrite this machine's own proxy settings or push a cert to an attached device. Naming a target is what opts into the automation above. (`doctor` and `cleanup` have no such guard — one only reads, the other only reverts what `setup` applied — so both sweep every target with no `--target`.) `-p, --port <port>` picks which port to configure (matches `detour start --port`, default `8080`); `--host <host>` overrides the address advertised to the target if auto-detection (`localhost` for a target that's this machine, this machine's LAN IP for a separate device) guesses wrong.

`detour doctor [--target <target>]` checks the same things without changing anything — whether the cert is trusted, whether the proxy is actually pointed at `detour`, and so on — exiting non-zero if anything's off, so it's scriptable. `detour cleanup [--target <target>]` reverts the proxy configuration `setup` applied (so a target that isn't running `detour` right now doesn't get stuck routing everything through a proxy that's gone) — it leaves the CA cert's trust and `rules.json`/`detour config` alone.

During development, run `npm run dev` to watch and run the TypeScript sources directly.

### Checks

- `npm run format:check` / `npm run format`: Biome — check or auto-fix formatting across `src/` and `web/src/`
- `npm run typecheck`: type-checks both the CLI and the dashboard
- `npm run lint`: ESLint (`typescript-eslint` + `eslint-plugin-sonarjs`, plus `@vitest/eslint-plugin` on test files — catches an assertion-free test or a `.skip`/`.only` left in) across `src/` and `web/src/`
- `npm run check:single-copies`: fails when `package-lock.json` installs a second copy of a package the root and `web/` must share, or when `web/src` grows its own copy of a module it imports from `src/domain` (today the search box's filter language and HAR export)
- `npm run dep-cruise`: dependency-cruiser — fails on circular imports (each package's own module graph; the dashboard imports only a few environment-neutral `src/domain` modules, through its `@detour/domain/*` alias)
- `npm run dup-check`: jscpd — fails if duplicated code exceeds the configured threshold (see `.jscpd.json` for what's already accounted for, e.g. `ringBuffer.ts`'s intentional backend/frontend mirror)
- `npm test` / `npm run test:coverage`: the CLI package's unit tests (Vitest, `src/**/*.test.ts` — the rule engine and the rest of the pure domain/usecase logic, plus the adapters with behavior worth testing directly: the dashboard server, the fixture store, the assertion evaluator). `test:coverage` additionally enforces branch (C1) coverage ≥85% on the pure-logic surface `vitest.config.ts`'s `coverage.include` names
- `npm run test:web`: the dashboard package's own unit tests (`web/src/**/*.test.ts` — its stores and pure helpers, run against fakes rather than a real WebSocket or DOM)
- `npm run test:e2e`: spawns the real CLI (`tsx src/cli.ts start`, no build needed) against a real HTTP server and a real socket — catches the class of bug unit tests structurally can't (see `vitest.e2e.config.ts`)
- `npm run knip`: finds unused files/exports/dependencies. Not part of `verify` — it's repo-wide and can surface pre-existing issues unrelated to the current change, so it's a periodic/manual check rather than a per-turn gate
- `npm run test:mutation`: Stryker Mutator — checks whether the unit suite actually *catches* bugs (mutates a condition/operator/literal, expects a test to fail) rather than just executing lines. Also not part of `verify`: it re-runs the suite once per mutant, so it's minutes rather than seconds — run it periodically or in CI
- `npm run verify`: format:check + typecheck + lint + lint:fsd + dep-cruise + dup-check + test:coverage + test:web + test:e2e, in order — this is what `.claude/hooks/verify-stop.sh` runs automatically after every Claude Code turn (see `.claude/settings.json`), and what `.github/workflows/pr.yml` runs in CI on every push/PR (issue #53)
- `npm run build:release`: builds the self-contained tarball published to GitHub Releases and consumed by the Homebrew formula (issue #52, see `scripts/build-release.mjs`) — bundles the CLI into a single file with esbuild alongside the built dashboard, so installing needs nothing beyond a `node` binary. `.github/workflows/release.yml` runs this on every `vX.Y.Z` tag push

## Web dashboard

`detour start` serves a real-time dashboard at `http://localhost:9080` by default (`--port` + `1000`; or whatever `--dashboard-port` is set to) for browsing captured traffic without leaving the browser, and opens it in your default browser automatically once it's ready (on macOS, if you have installed the dashboard as a PWA from Chrome / Edge / Brave at that same `http://localhost:<port>` address, the PWA window opens instead). Pass `--no-open` to skip that (it's also skipped automatically under `--headless`, when the dashboard hasn't been built yet, or for an ephemeral `--dashboard-port 0`).

- Every request/response streams into the log table live over a WebSocket as it passes through the proxy; a bounded backlog (last 500 exchanges) is replayed on connect so refreshing the page doesn't lose recent history
- The table is virtualized (`@tanstack/react-virtual`), so it stays smooth with thousands of rows
- Filter by method, status class, or a URL substring; click a row to inspect its request/response headers, query params, and body (pretty-printed JSON where applicable) in the resizable side panel
- Request/response bodies are captured up to 256 KB per exchange (larger bodies are still proxied in full — only the captured copy shown in the dashboard is truncated)
- The body viewer renders a body by its `Content-Type` rather than dumping text at you: images are shown as images; HTML/CSS/JavaScript/XML/JSON get syntax highlighting (XML and JSON pretty-printed); `application/x-www-form-urlencoded` and `multipart/form-data` are broken out into their fields (a file part listed by filename/type rather than inlined). A `gzip`/`br`-compressed body is decompressed for display first, and anything unrecognized falls back to "pretty-print as JSON if it parses, raw text otherwise"
- A gRPC (`application/grpc*`) exchange is decoded frame by frame in the body viewer when `detour start --proto <path>` loaded a schema — the descriptor is relayed to the browser on connect and decoded there. Without one, the viewer says which schema/RPC it was missing instead of showing raw bytes
- The inspector's **Timing** tab breaks an exchange's total duration down into DNS, TCP, TLS, TTFB, and response-transfer phases as a waterfall (issue #140). Phases that don't apply are simply absent — no TLS for a plain-HTTP upstream, no DNS for a bare IP literal, no DNS/TCP/TLS (with a "connection reused" note instead) when the request rode an existing keep-alive connection to the same upstream host ([issue #162](https://github.com/rwadada/Detour/issues/162)), and no timing at all for an exchange that never reached upstream (a `mock`/`block-hosts`/aborted-`breakpoint` response)
- The inspector's **Certificate** tab (HTTPS exchanges only) shows the real upstream server's certificate — subject, issuer, validity, SANs, SHA-256 fingerprint, and whether it actually verified ([issue #160](https://github.com/rwadada/Detour/issues/160)) — the one thing the client-facing side can never show, since it only ever sees Detour's own substituted leaf cert. See "Upstream TLS trust, mTLS, and certificate visibility" below.
- On macOS, an exchange captured from a client on *this* machine shows which local process sent it (issue #147) — handy when a simulator and a desktop app are both talking through the proxy at once. Not available on other platforms, or for a client connecting from another machine
- A row handled by a `rules.json` rule is badged with that rule's name, so a mocked/rewritten response is obvious in the list without opening it
- An exchange paused by a `breakpoint` rule (see below) shows up live with a "paused" indicator; opening it lets you edit its method/path/headers/body (or status/headers/body, for a paused response) and either resume it or abort it outright
- The "Intercept On/Off" toggle in the header is a master switch for the rule engine, live for the whole proxy (every connected dashboard tab stays in sync). Turning it off drops the proxy to a plain relay: HTTPS becomes a raw TLS passthrough (no MITM decryption — traffic isn't observable and a `mock`/`rewrite`/`breakpoint` rule can't touch it), and on plain HTTP those same rule types are skipped. A `route` rule keeps redirecting the destination host either way
- The "Focus" control in the header narrows interception down to a host allowlist instead of an all-or-nothing switch: with one or more `*`/`?` glob patterns added (e.g. `*.example.com`, or `localhost:3000` to target a non-default port), only a matching host is MITM-decrypted/intercepted — every other host gets exactly the "Intercept Off" treatment described above, scoped to just that host. Empty (the default) means unrestricted, identical to Focus not existing. Also live for the whole proxy and synced across every connected tab
- The "Throttle" control in the header simulates degraded network conditions — bandwidth cap, latency, packet loss — on proxied traffic, for testing how a client behaves on a slow/lossy connection. Off by default (a true no-op); pick the "Fast 3G"/"Slow 3G" preset or set Download/Upload (Kbps), Latency (ms), and Packet loss (%) directly (`0` = unlimited/none). Also live for the whole proxy and synced across every connected tab. Bandwidth cap/packet loss are applied chunk-by-chunk as a body streams through — on the MITM'd HTTP(S) path (issue #146) exactly as on the raw byte-level CONNECT tunnel used while Intercept/Focus is off — and bypassed by `mock`/`breakpoint` responses and by a body a `rewrite` rule is also rewriting (only Latency still applies to those)
- The "Block Hosts" control in the header outright denies requests to a set of `*`/`?` glob host patterns (issue #14), for simulating a host being unreachable. Empty by default (a true no-op); add host patterns (e.g. `*.example.com`, or `localhost:3000` for a non-default port — matched the same way as Focus) and pick a mode: `403 Forbidden` responds immediately without ever contacting the real server (a CONNECT tunnel gets a `403` status line before it's ever established), or `Connection reset` drops the connection instead, with no response at all. Checked before every other feature — Intercept off, Focus, and even a `route` rule never get a chance to run for a blocked host. Also live for the whole proxy and synced across every connected tab
- Export the log as HAR 1.2 (for other HTTP-debugging tools) or as Detour's own JSON — respects whatever filter is currently narrowing the table down, so grabbing just the one failing request for a bug report doesn't drag along everything else that happened to be captured alongside it. "Import" reads either format straight back, entirely client-side (nothing is sent to a server) — a Detour-exported file round-trips losslessly via a `_detour` extension HAR's own schema has no slot for, and a HAR from another tool (Chrome/Firefox DevTools, a load tester, etc.) imports too — the DNS/TCP/TLS/TTFB breakdown behind the inspector's Timing tab and Waterfall (issue #141) is recovered from HAR's own standard `timings` fields when present (issue #167), so Waterfall renders for imported traffic the same as live traffic. Imported data behaves like any other log entry, Compare included — pairing a HAR someone else's tool captured against what Detour captures locally for the same request is one of the more useful things to do with this
- `detour record --from-har <path> --out <dir>` (issue #167) converts a HAR 1.2 file straight into `detour serve` fixtures, no live proxy run at all — turning a bug report's attached HAR into a working mock server: `detour record --from-har ./bug-report.har --out ./fixtures && detour serve ./fixtures`. Mutually exclusive with the live-recording form (a command to run) below
- "Save session" snapshots the full captured log *and* the live proxy environment (Intercept/Focus/Throttle/Block Hosts) into one file; "Load session…" restores both — reopening it later resumes the exact conditions it was captured under, not just the traffic
- Ctrl/Cmd-click two rows to mark them for Compare, then diff their headers/bodies side by side
- Copy any request as a ready-to-run `curl` command, or replay it as-is back through the proxy
- Rule Profiles (in the sidebar) save the active `rules.json` as a named, switchable ruleset — handy for flipping between e.g. a `staging` and `production` rule set without hand-editing the file each time
- The inspector's "Create rule" button turns the exchange you're looking at into a new mock/route/rewrite/breakpoint rule matching its exact method and URL — queued into the Rules editor, which opens with it selected, for review before it's saved (disabled with no rules file configured for the session)
- History (in the toolbar, only shown when `detour start --persist` is on) searches the SQLite-persisted traffic by method, exact host, and a URL substring — for the exchange that already scrolled out of the live 500-item backlog. Results load into the same table and inspector as live traffic, a page at a time
- The Settings panel (the sidebar's gear) does everything `detour config` does from the terminal — LAN access, dashboard password, run-detached-by-default — plus the theme and the traffic controls, for anyone who'd rather not touch the CLI
- The sidebar's Proxy URL has a "Show QR code" button next to it, for pointing a phone's Wi-Fi proxy settings at Detour by scanning instead of typing
- "Group by host" collapses the log table into per-host sections; the "Tail" toggle pauses auto-scroll so new traffic doesn't yank you away from a row you're reading

The dashboard's source lives in [`web/`](./web) (React 19 + Vite + Tailwind CSS + Zustand) and is built to `web-dist/`, which `npm run build` produces alongside the CLI's `dist/`. To iterate on the UI with `npm run dev:dashboard` (Vite's dev server with hot reload) instead of rebuilding, run `detour start` in one terminal and `npm run dev:dashboard` in another — Vite proxies `/ws` through to the default dashboard port.

## LAN access, proxy authentication, and the dashboard password (issues #66, #158, #159)

The **dashboard** binds to `localhost` only by default, **and requires an access token** (see below) — a network bind alone was never a boundary, because the proxy itself listens on every interface (issue #205). `detour start --lan` (or `detour config --lan on` to make it the default for every future `start`) binds it to every network interface (`0.0.0.0`) instead, so another device on the same Wi-Fi/LAN can open it in a browser.

The **proxy** always binds to every interface, with or without `--lan` — a proxy no other device can point its Wi-Fi settings at defeats the main use case, and unlike the dashboard it has no traffic-viewing or rule-editing surface of its own: reaching it usefully still means having this machine's CA cert installed and trusted.

Once bound to the network, both the terminal's startup banner and the dashboard's sidebar ("LAN Access" section, only shown while `--lan` is active) list every reachable address, so you don't have to go find this machine's IP yourself — copy the URL straight from either place.

**Out of the box, the proxy authenticates no one, but the dashboard does.** Anyone who can reach this machine can use the proxy — which means *their* HTTPS traffic gets decrypted with your CA and recorded into your dumps and dashboard, and your machine becomes their egress hop. The dashboard (which shows that traffic and edits rules) is not open to whoever can reach it: it asks for an access token, and the proxy refuses to relay requests to its own listeners, so a neighbour on the network cannot reach it *through* the proxy either (CVE-2025-23217 was exactly that hole in mitmweb). There are three locks.

### The dashboard access token (issue #205)

`detour start` prints a Dashboard URL that ends in `/?token=…`. Open it once: the dashboard trades the token for an `HttpOnly` cookie, redirects to the plain URL (so the token doesn't stay in the address bar, history or a `Referer`), and stays signed in for a year. A page opened without the token only shows how to get one, and sends no traffic or rules.

- The token is a random 256-bit value kept in `~/.detour/dashboard-token` (mode `0600`, next to the CA key), created on first use and reused across restarts and `detour update`, so an open tab isn't locked out after a restart. Delete the file to rotate it. Set `DETOUR_DASHBOARD_TOKEN` (16+ characters from `A-Z a-z 0-9 . _ ~ -`) to use a value you choose, e.g. in scripts.
- Scripted clients can pass it as `?token=` on the WebSocket URL (`ws://localhost:4040/ws?token=…`).
- The one-click self-update from the dashboard is available only to a client that proved the token (or the dashboard password) — being on loopback no longer counts, since the proxy relays other machines' requests from loopback.
- With a **dashboard password** configured (below), the password is the secret instead and the URL stays plain; the token alone is then not enough.
- Treat the URL like a password: anyone holding it can use the dashboard. The terminal banner prints it, so it ends up in your terminal scrollback and, for `--detach`, the log file (`~/.detour/logs/<port>.log` — created owner-only, `0600` in a `0700` directory).

### `--proxy-auth`: credentials for the proxy itself

```bash
detour start --proxy-auth me:s3cret     # this run only
detour config --proxy-auth me:s3cret    # persisted — applies to every later `detour start`
detour config --proxy-auth off          # remove it again
```

Every client must then send `Proxy-Authorization: Basic <base64 of user:pass>` — exactly what a browser's proxy-credentials prompt, `curl -x http://me:s3cret@host:8080`, or a phone's "proxy requires authentication" setting already produces. Anything else gets `407 Proxy Authentication Required` with a `Proxy-Authenticate: Basic realm="Detour"` challenge.

- Enforced on both `CONNECT` (HTTPS) and plain HTTP requests, **before** Block Hosts, Focus and the rule engine — an unauthenticated client never reaches any of them, and never shows up in the dashboard or in a dump.
- **No exception for loopback.** `127.0.0.1` is asked for credentials too: another user or process on the same machine isn't automatically you.
- The password is stored only as an scrypt hash (in `~/.detour/config.json`, mode `0600`), never in plaintext, and comparison is timing-safe. `Proxy-Authorization` is never forwarded upstream and never captured or dumped in plaintext — it shows up as `[REDACTED]`.
- Read at startup, so changing it needs a restart (it gates a connection handshake, not a message) — unlike the dashboard password below.
- A value passed on the command line is visible in this machine's process list; `detour config --proxy-auth` avoids that for a long-running session.

### `--dashboard-password`: a password for the dashboard

`detour config --dashboard-password <value>` (or the dashboard's Settings panel) requires a password before the dashboard will send any traffic, rules, or accept any control message over its connection — takes effect for new connections immediately, no restart needed. Pass `--dashboard-password off` (or clear it from the Settings panel) to remove it. This protects the dashboard only; the proxy port needs `--proxy-auth`.

A failed `login` doesn't get unlimited retries: five wrong guesses (counted per IP, so reconnecting doesn't reset it) closes the socket, each guess backs off a little longer than the last, and an IP can't hold more than a few unauthenticated connections open at once — closing the door `scrypt`'s own thread-pool cost alone doesn't (issue #159).

### `--dashboard-tls`: HTTPS for the dashboard

`--lan` serves the dashboard over HTTPS by default now (issue #159) — plain HTTP meant the `login` password, and everything sent after it (the full decrypted-HTTPS backlog, cookies and `Authorization` headers included), crossed a shared network in the clear. The leaf cert is minted by Detour's own CA and covers every LAN address shown in the startup banner, so a device that's already trusted that CA (which decrypting HTTPS through the proxy requires anyway) opens the dashboard with no separate certificate warning.

```bash
detour start --lan                        # HTTPS by default
detour start --lan --dashboard-tls off    # force plain HTTP back on
detour start --dashboard-tls on           # force HTTPS even for a localhost-only dashboard
```

A `localhost`-only dashboard (no `--lan`) stays plain HTTP by default — TLS buys nothing over loopback.

Neither password is a hardened auth system — both are scrypt-hashed and compared in constant time, but they exist to keep a shared network's other occupants out, not to withstand a determined attacker. The dashboard password has the per-IP backoff/disconnect described above (issue #159); `--proxy-auth` doesn't, and (outside `--dashboard-tls`) the dashboard connection can still be plain HTTP.

## Upstream TLS trust, mTLS, and certificate visibility (issue #160)

By default Detour verifies every upstream HTTPS server's certificate against Node's own bundled root CA store — exactly what a real client does — and, because it's MITM'ing the connection, can show you that real certificate even though the client only ever sees Detour's own substituted one.

**A dev/staging server with a self-signed or private-CA cert fails that verification**, same as it would for any other client, and previously Detour could only report a generic connection error for it. Two flags fix that:

```bash
detour start --upstream-ca ./internal-ca.pem     # trust one more CA, on top of the system root store
detour start --insecure-upstream                 # skip verification entirely for this session
```

Prefer `--upstream-ca` — it lets you reach a server signed by a CA you actually trust without weakening verification for anything else. `--insecure-upstream` is the last resort: it accepts *any* certificate from *any* upstream server for the whole session, self-signed, expired, or otherwise, and is flagged loudly wherever it applies — the startup banner, a persistent (not a toast) "⚠ Upstream TLS unverified" indicator in the dashboard's status bar for as long as a client stays connected, and a badge on every affected row. A verification failure without either flag now shows a specific message (e.g. "the server presented a self-signed certificate") instead of a raw connection error.

**mTLS-requiring upstreams** (internal APIs, financial/IoT backends) need a client certificate Detour didn't have a way to present:

```bash
detour start --client-cert ./client.pem --client-key ./client.key
```

Both flags are required together. This applies to every upstream HTTPS request for the session — there's no per-host override yet.

**The upstream certificate itself is visible** in the dashboard's inspector: a new **Certificate** tab (alongside Headers/Body/Timing, shown for any HTTPS exchange) lists the real subject, issuer, validity period, SANs, and SHA-256 fingerprint, plus whether it actually verified. Since connection reuse (issue #162) means only the *first* request on a keep-alive connection re-handshakes, a reused connection's exchanges show the same certificate, cached from that original handshake, rather than nothing at all. Certificate data round-trips through both session-file export/import and HAR export (as a `_detour` extension field, same as the other Detour-specific fields HAR's own schema has no slot for).

## Upstream HTTP/2 (issue #166)

The proxy→upstream leg used to always speak HTTP/1.1, regardless of what the client negotiated with Detour — even against a real upstream server that itself speaks HTTP/2. That meant Detour's own view of the traffic (header compression, stream multiplexing) never matched what a direct client would actually see, and an upstream that only accepts HTTP/2 (h2-only gRPC servers, in particular — see [gRPC](#grpc-detection-and-decoding-issue-18)) couldn't be reached through Detour at all.

Detour now ALPN-negotiates HTTP/2 with each upstream host on its first request, the same way a real browser does, and reuses that one session (multiplexed) for every later request to the same host — falling back to the existing HTTP/1.1 keep-alive path (issue #162) for a host that doesn't offer it, with no extra handshake paid either way:

```bash
detour start --no-http2-upstream   # pin the proxy→upstream leg to HTTP/1.1, as before this existed
```

On by default. Independent of `--no-http2` (which only ever governs the client-facing side) and of `--upstream-proxy` (issue #145) — an upstream proxy is always used with a plain HTTP/1.1 connection to it regardless of this flag, since ALPN-probing through a CONNECT tunnel is a larger, separate change.

Every exchange's `upstreamProtocol` is independent of its client-facing `protocol` (issue #16) — the two can differ in either direction (an HTTP/1.1 client through an HTTP/2 upstream, or vice versa), and a mismatch is exactly the kind of thing worth being able to spot while debugging. The dashboard shows it two ways: a small `h2↑` badge next to any HTTP/2-upstream row in the log table (silent for the overwhelmingly common HTTP/1.1 case, same convention as the client-facing `[h2]` badge), and a line in the inspector's Timing tab. It also round-trips through HAR export as a `_detour` extension field, same as `certificate` above.

gRPC's trailing `grpc-status`/`grpc-message` headers (sent after the response body, as a second HEADERS frame) are forwarded from an HTTP/2 upstream on to an HTTP/2 client — the combination gRPC itself requires on both legs.

## Daemon mode, CI, and automation (issue #20)

A handful of `start` flags and top-level commands exist specifically for running Detour unattended — from a CI pipeline or test harness, or as a long-lived background process — rather than in an interactive terminal.

- `--headless`: skips starting the web dashboard entirely (proxy-only) — for a run where nothing is going to open the dashboard in a browser anyway
- `--exit-on-idle <ms>`: exits automatically once this many milliseconds pass with no proxied HTTP/WebSocket activity, so a CI job never needs to send it a `Ctrl+C` of its own
- `--fail-on-running`: exits with code `3` instead of starting if detour is already tracked as running on the same `--port`, rather than the generic port-in-use error — lets a script tell "already running" apart from any other startup failure
- `--detach`: starts as a background daemon and returns only once it's actually ready to serve traffic, instead of blocking the terminal. Its output goes to `~/.detour/logs/<port>.log` instead of the console. Manage it afterwards with:
  - `detour status --port <port>`: reports whether an instance (detached or foreground) is running on `<port>` — its PID, proxy/dashboard URLs, and start time
  - `detour stop --port <port>`: stops it (`SIGTERM`, escalating to `SIGKILL` after a 10s grace period) — works on a foreground instance too, not just a detached one
- `--foreground`: forces this one `start` to run in the foreground even if `defaultDetach` (below) is on — the opposite of `--detach`
- Every successful `start` — detached or not — prints a `DETOUR_READY proxyPort=<n> [dashboardPort=<n>] pid=<n>` line once the proxy (and dashboard, unless `--headless`) has actually bound its port(s), so a script can wait on that line instead of guessing how long startup takes

`--fail-on-running`/`--detach`/`status`/`stop` are all keyed by the `--port` value given to `start` — an ephemeral `--port 0` has no stable value to be looked up by later, so combining it with `--fail-on-running` or `--detach` is rejected outright.

If you always want `start` to run detached, `detour config --default-detach on` persists that to `~/.detour/config.json` so plain `detour start` (no `--detach`) runs detached from then on — override it back for one run with `--foreground`, or turn it off again with `detour config --default-detach off`. Running `detour config` alone prints the current value.

### The control API: driving a running Detour from a test (issue #212)

A scenario test (a mobile CI run, an end-to-end suite) needs to change what Detour does *between cases* — switch the rules, start a mock sequence over, then check what went through — without restarting it or rewriting `rules.json` and hoping the file watcher caught up. `--control-port` turns on a small REST API for that:

```bash
detour start --port 8080 --no-open --control-port 8090
# → "Control API → http://127.0.0.1:8090 (…)"      (and DETOUR_READY … pid=<n> controlPort=8090)
```

It is **off by default** and, when on, deliberately narrow: bound to `127.0.0.1` only, **every request needs the dashboard's access token** as `Authorization: Bearer <token>` (the one in `~/.detour/dashboard-token`, or whatever `DETOUR_DASHBOARD_TOKEN` is set to — one secret, not two), and it is not a browser API (a request carrying an `Origin` header, or a `Host` that is not loopback, is refused, and no CORS headers are ever sent). Like the dashboard, it can't be reached by asking the proxy to relay to it (that is refused with `403`), so a device on your LAN that uses Detour as its proxy can't get to it. It needs the dashboard server, so it can't be combined with `--headless` (use `--no-open` to keep a browser from opening). Writes answer **only once they have taken effect**, so traffic sent right after `PUT /rules` is never a race.

| Request | What it does |
| --- | --- |
| `GET /health` | `{ ok, version, intercept, focus, persist, backlog: { count, capacity, oldestStartedAt } }` |
| `GET /rules` | the active rules and `activeProfile` |
| `PUT /rules` `{ "rules": [...] }` | replaces the rules (validated like `rules.json`; a `script` rule can't be added or have its path changed, same as the dashboard). `400` with every problem if they're invalid — the old rules keep serving; `409` if the session has no rules file (start with `--rules`) |
| `GET /profiles` | saved rule profiles (name, rule count, last modified) |
| `POST /profiles/<name>/activate` | applies a saved profile; `404` if there's no such profile |
| `POST /reset` | starts every sequential mock (`responses`) over from its first step and forgets the captured exchanges — what a test wants between cases |
| `GET /exchanges?url=…&method=…&status=…&since=<epoch ms>&limit=<n>` | what went through, oldest first (`url` is a case-insensitive substring; `limit` keeps the most recent *n*). Bodies are base64, as in the dashboard |
| `GET /exchanges?order=newest&q=<filter>&until=<epoch ms>&fields=summary&source=live\|history` | newest first, a page at a time: `{ exchanges, hasMore, next: { before, beforeId } }` — pass `before`/`beforeId` back for the next page. `q` takes the dashboard's filter language (`status:5xx host:api.example.com -method:OPTIONS`); `fields=summary` leaves out headers and bodies; `source=history` reads the `--persist` database (`409` without it); `match=redacted` matches `q` and `url` against the exchange as `detour mcp` shows it with redaction on, and says `matched: "redacted"` in its answer (the exchanges returned are not redacted) |
| `GET /exchanges?format=har&q=<filter>` | the same selection as a HAR 1.2 document — the file the dashboard's Export menu writes, so `q` gives a script the filtered export the toolbar filter gives you. Every parameter above applies (not `fields=summary`: `400`); entries are oldest first even for an `order=newest` page, whose `source`/`hasMore`/`next` go in `log._detour`. Like the JSON answer and the dashboard's export, it is not redacted: headers and bodies are as captured |
| `GET /exchanges/<id>` | one exchange in full, from the live backlog or the `--persist` history: `{ exchange, source }`; `404` if there's no such id |
| `PUT /throttle` `{ enabled, downKbps, upKbps, latencyMs, packetLossPct }` | sets the network-conditions profile |
| `PUT /block-hosts` `{ "hosts": [...], "mode": "forbidden" \| "reset" }` | sets the Block Hosts list (patterns match `host`, or `host:port` for a non-default port) |

With `curl`:

```bash
TOKEN=$(cat ~/.detour/dashboard-token)
AUTH="Authorization: Bearer $TOKEN"

# switch to a saved profile for this test case, and make sure nothing from the last one is left over
curl -sf -X POST -H "$AUTH" http://127.0.0.1:8090/profiles/checkout-failure/activate
curl -sf -X POST -H "$AUTH" http://127.0.0.1:8090/reset

# ... run the app under test through the proxy on :8080 ...

# assert on what it actually sent
curl -sf -H "$AUTH" 'http://127.0.0.1:8090/exchanges?url=/api/orders&method=POST' | jq '.exchanges | length'

# save just the failing requests as a HAR, for a bug report or `detour record --from-har`
curl -sf -G -H "$AUTH" --data-urlencode 'q=status:5xx host:api.example.com' -d format=har \
  http://127.0.0.1:8090/exchanges -o failures.har
```

With Node (18+, global `fetch`):

```js
const control = 'http://127.0.0.1:8090';
const headers = { Authorization: `Bearer ${process.env.DETOUR_DASHBOARD_TOKEN}`, 'Content-Type': 'application/json' };

async function call(method, path, body) {
  const res = await fetch(`${control}${path}`, { method, headers, body: body && JSON.stringify(body) });
  if (!res.ok) throw new Error(`${method} ${path}: ${res.status} ${(await res.json()).error}`);
  return res.json();
}

beforeEach(async () => {
  await call('POST', '/reset');
  await call('PUT', '/rules', { rules: [{ name: 'orders-fail-once', match: { url: 'https://api.example.com/orders' },
    action: { type: 'mock', status: 200, responses: [{ status: 503 }, { status: 200, body: { ok: true } }] } }] });
});

it('retries a failed order', async () => {
  await placeOrder(); // the app under test, proxied through Detour
  const { exchanges } = await call('GET', '/exchanges?url=/orders');
  expect(exchanges.map((e) => e.statusCode)).toEqual([503, 200]);
});
```

Set `DETOUR_DASHBOARD_TOKEN` to a value you choose (16+ characters from `A-Z a-z 0-9 . _ ~ -`) when starting Detour and again in the test process, so neither has to read `~/.detour/dashboard-token`.

### `detour mcp`: letting a coding agent read the traffic

`detour mcp` is an [MCP](https://modelcontextprotocol.io/) server on stdio, so a coding agent (Claude Code, Cursor, …) can look at what Detour captured while it debugs — "why does this request fail?" answered from the real request and response instead of a guess. It reads a running `detour start` through the control API, so start Detour with `--control-port` (any free port: `0` is fine, `detour mcp` finds it through `~/.detour/run/`):

```bash
detour start --port 8080 --control-port 0            # add --persist to search beyond the newest 500 exchanges
claude mcp add detour -- detour mcp --port 8080        # Claude Code; --port names the `detour start` to read
```

Other clients take the same command in their MCP config:

```json
{ "mcpServers": { "detour": { "command": "detour", "args": ["mcp", "--port", "8080"] } } }
```

| Tool | What it does |
| --- | --- |
| `status` | whether Detour is reachable, its ports, Intercept/Focus, whether `--persist` history is kept and how much the live backlog holds — with warnings for what limits the search, and how to start Detour when it isn't running |
| `search_exchanges` | summaries, newest first, filtered with the dashboard's filter language (`status:5xx`, `host:api.example.com`, `duration:>1000`, `resbody:"error_code"`, …); pages on into the `--persist` history once the live backlog runs out |
| `get_exchange` | one exchange in full: headers, decoded (decompressed, pretty-printed) bodies, timing, and the upstream certificate if asked |
| `compare_exchanges` | what differs between two exchanges — method, path, query, headers (ignoring ones like `date` that change every time), status and a JSON body diff |

All four only read: nothing is replayed, no rule changes, Detour itself stays as it is. **Credentials are redacted** before anything reaches the agent — `Authorization`, cookies, API-key headers, token-like query parameters and the fields of JSON, form, multipart and event-stream (SSE) bodies become `[REDACTED len=N fp=XXXXXXXX]`, where equal `fp` means equal value (a keyed hash that changes each time `detour mcp` starts), so "the same token" vs "a different token" still shows. Text with no field names to go by (plain text, HTML, XML, uploaded files) can't be redacted field by field, so it is left out: `get_exchange` returns such a body as `withheld` with no text, and such a part of a multipart body as `[WITHHELD len=N fp=XXXXXXXX]`. Searches match the exchange as redaction leaves it (a withheld or binary body matches no body term), so `search_exchanges` can't be used to test guesses at a redacted value. Only you can turn that off, with `detour mcp --no-redact`; the tools then say so in every answer. Everything captured came from the network, so the server tells the agent to treat it as data, not instructions.

`detour mcp` uses the same access token as the control API (`~/.detour/dashboard-token`, or `DETOUR_DASHBOARD_TOKEN`), so run it as the same user as `detour start` — or give both the same `DETOUR_DASHBOARD_TOKEN`.

## Communication contract tests (`detour test`, issue #148)

`detour test` checks real captured traffic against a set of assertions — a communication contract test suitable for CI, rather than a debugging session:

```bash
detour test -- npm run e2e
```

It starts a fresh, single-run proxy instance, runs the given command with `HTTP_PROXY`/`HTTPS_PROXY` (and `NODE_EXTRA_CA_CERTS`, so a Node-based command trusts the MITM'd HTTPS connections automatically) pointed at it, waits for that command to exit, then evaluates every assertion in `detour.test.json` (or `--assertions <path>`) against the traffic captured during the run. Exits with the command's own exit code if it failed, `1` if any assertion failed, `0` otherwise. Pass `--rules <path>` to also apply a rules.json file (e.g. to mock a flaky third-party dependency) while under test.

```json
{
  "assertions": [
    {
      "type": "headerPresent",
      "name": "orders API requires auth",
      "match": { "url": "https://api.example.com/orders*" },
      "header": "Authorization"
    },
    {
      "type": "noPiiLeak",
      "name": "no PII leaves to third-party analytics",
      "match": { "urlRegex": "^https://analytics\\.example\\.net/" },
      "patterns": ["email", "creditCard", "ssn"]
    },
    {
      "type": "latencyP95",
      "name": "orders API stays fast",
      "match": { "url": "https://api.example.com/orders*" },
      "maxMs": 500
    }
  ]
}
```

- `match`: same shape as a rules.json rule's own `match` (`url` glob or `urlRegex`/`urlRegexFlags`, optional `method`) — omit both `url`/`urlRegex` to match every captured exchange
- `headerPresent`: fails if any matching exchange is missing `header` on its request (or response, with `phase: "response"`)
- `noPiiLeak`: fails if a matching exchange's headers or body look like they contain a built-in (`patterns`: `email`/`creditCard`/`ssn`) or custom (`customPatterns`, raw regex source) PII pattern — heuristic, not a compliance-grade scanner, and the matched value itself is never printed, only which field it was found in
- `latencyP95`: fails if the 95th-percentile `durationMs` across every matching exchange exceeds `maxMs`

`headerPresent`/`latencyP95` also fail if `match` selects nothing at all (almost always a typo) unless `allowNoMatches: true` is set; `noPiiLeak` passes vacuously with zero matches.

## Recording and replaying fixtures (`detour record` / `detour serve`, issue #149)

Records real traffic once, then replays it later as a standalone mock server — no proxy, no TLS interception, and no `HTTP_PROXY` for a test's own HTTP client to set. Useful for turning a real backend's actual responses into a fast, deterministic E2E test fixture.

```bash
detour record --out ./fixtures -- npm run e2e   # capture real traffic while a command runs
detour serve ./fixtures                          # replay it as a plain HTTP server on :8081
```

`detour record` works just like `detour test`: it starts a fresh proxy, runs `<command>` with `HTTP_PROXY`/`HTTPS_PROXY` pointed at it, and writes one JSON fixture file per captured exchange to `--out` (default `./fixtures`) as the command runs. `--rules <path>` applies mock/route/rewrite rules while recording, the same as `detour test --rules`.

`--from-har <path>` (issue #167) takes over entirely instead of the live-recording form above — no command, proxy, or `--rules` involved — converting an existing HAR 1.2 file straight into fixtures:

```bash
detour record --from-har ./bug-report.har --out ./fixtures   # a colleague's/CI's HAR, not your own traffic
detour serve ./fixtures
```

The HAR can be one Detour's own dashboard exported, or one another tool captured (Chrome/Firefox DevTools, a load tester, an API client) — turning, say, a colleague's bug-report HAR into a working mock server with no re-recording needed. `--from-har` and a command are mutually exclusive.

`detour serve <dir>` loads every fixture in `<dir>` and starts a plain HTTP server (`-p, --port`, default `8081`) that matches an incoming request by `method` + path (falling back from an exact match including the query string to a pathname-only match, so a non-deterministic query param like a timestamp doesn't break replay) and responds with the recorded status/headers/body. Point a test's own HTTP client base URL directly at it — there's no proxy involved on this side at all. Multiple recordings of the same endpoint (e.g. paginated calls) replay round-robin in the order they were recorded, sticking on the last one once exhausted; a request with no matching fixture gets a `404` naming what it looked for.

A fixture is a plain JSON file (safe to commit, diff, and hand-edit):

```json
{
  "method": "GET",
  "path": "/orders/1?expand=items",
  "status": 200,
  "responseHeaders": { "content-type": "application/json" },
  "responseBody": "{\"id\":1,\"name\":\"widget\"}"
}
```

A response body that isn't valid UTF-8 (binary content, or one still compressed — like `CapturedExchange` elsewhere, detour never decompresses a captured body) is stored as base64 instead, with `"responseBodyEncoding": "base64"` alongside it.

## Rule engine (rules.json)

Traffic routing, rewriting, and mock substitution can be declared declaratively.

```bash
detour rules init          # generate a sample rules.json
detour rules validate rules.json  # check its schema/consistency
detour start --rules rules.json   # start the proxy with rules applied
```

A rules file is an array of rules, evaluated in order for each request. Every matching, enabled `rewrite` rule applies — a broad rule (e.g. "add this header to every request") and a narrower one further down (e.g. "also rewrite this one endpoint's query param") both take effect, rather than the first one shadowing the rest. The first matching `mock`/`route`/`breakpoint`/`script` rule, if any, still wins and stops evaluation there (later rules, `rewrite` included, are not evaluated). When two matching `rewrite` rules set the same header/query key or replace the same body, the one later in the file wins.

Since a `mock`/`route`/`breakpoint`/`script` rule can shadow another rule positioned after it this way, `detour rules validate` (and `detour start`/a reload) warns — without failing validation or blocking the reload — about a rule it can *prove* will never run: an earlier rule with byte-identical `match` criteria, or an earlier catch-all (`url: "*"`, no method restriction) rule of one of those four types. It deliberately doesn't try to catch every possible case (e.g. a narrower glob fully covered by a broader one further up) — a missed warning is preferable to a false one about a rule that actually works. The dashboard's Rules editor shows the same warning as a ⚠ next to the affected rule.

```json
{
  "rules": [
    {
      "name": "mock-users",
      "match": { "method": "GET", "url": "https://api.example.com/users/*" },
      "action": { "type": "mock", "status": 200, "body": { "id": 1, "name": "Mock User" } }
    }
  ]
}
```

- `match.url`: a wildcard pattern supporting `*` (any run of characters) and `?` (any single character). `match.urlRegex` (with optional `urlRegexFlags`) matches with a regular expression instead (specify exactly one of `url`/`urlRegex`). `method` matches any method if omitted
- `action.type: "mock"`: responds immediately with the given status/headers/body — without ever contacting the real server (`body` is JSON-serialized for objects/arrays, sent verbatim for strings; `bodyFile` returns a file's contents instead, resolved relative to rules.json — see the security note under `action.type: "script"` below for the restriction on where it may point). `delayMs` adds an artificial delay before responding. `simulate: "close"`/`"timeout"` drops the connection instead of ever sending a response — `close` resets it immediately, `timeout` just leaves it hanging until the client's own timeout fires — and takes precedence over `status`/`headers`/`body`/`bodyFile` when set
  - `bodyDir` ("Map Local" for a whole folder): answers from a local directory, picking the file by the request's URL path, still without contacting the real server. `bodyDirPrefix` (default `"/"`) is removed from the path first, so with `"match": { "url": "https://api.example.com/v1/*" }`, `"bodyDir": "fixtures/api"` and `"bodyDirPrefix": "/v1/"`, a request for `/v1/users/42?page=2` gets `fixtures/api/users/42`, or `fixtures/api/users/42.json` if that doesn't exist; a request for a folder (`/v1/`, or a path naming a sub-folder) gets its `index.html` or `index.json`. The query string plays no part. Content-Type comes from the file's extension (`.json`, `.html`, `.js`, `.css`, images, fonts, …) unless `headers` sets one, and `status` (default 200) applies to a file that was found. A path with no matching file gets a 404 listing what was tried; a path that tries to leave the folder (`..`, an encoded `/` or `\`) gets a 400, and a symlink inside the folder that points outside it is never followed. Files are read on every request, so edits and new files apply immediately. `bodyDir` resolves like `bodyFile` (relative to rules.json, same restriction on where it may point), and can't be combined with `body`/`bodyFile`/`simulate`/`responses`
  - `responses`: an array of overrides, consumed one per match of this rule — the 1st matching request gets `responses[0]`, the 2nd gets `responses[1]`, and so on; once exhausted, every further match keeps reusing the last entry. Lets a stateful multi-screen scenario (issue #181 — a mobile CI test where a list endpoint must reflect an item a prior request "added") be declared upfront instead of rewriting rules.json between requests. Each entry only needs to set what's *different* from this action's own top-level fields — anything it omits falls back to those:
    ```json
    {
      "name": "items-after-add",
      "match": { "method": "GET", "url": "https://api.example.com/items" },
      "action": {
        "type": "mock",
        "status": 200,
        "responses": [{ "body": { "items": ["A"] } }, { "body": { "items": ["A", "B"] } }]
      }
    }
    ```
    The call count is kept in memory only (per rule, per running `detour start`) and resets to 0 on the next rules.json reload, so a fresh reload always restarts the scenario at `responses[0]`
- `action.type: "route"`: redirects the request's destination host/port (`preserveHostHeader: false` also rewrites the Host header)
- `action.type: "rewrite"`: for `request`/`response` independently, adds/removes headers (`headers.set`/`headers.remove`) and rewrites the body (`body.set` replaces it wholesale; `body.setFile` replaces it with a local file's contents, see below; `body.replace` does sequential string/regex substitution; `body.merge` applies a JSON Merge Patch, RFC 7396 — a `null` value deletes a key, everything else deep-merges). `request.path` (`path.set` replaces the pathname outright; `path.replace` does the same sequential string/regex substitution as `body.replace`, so a path parameter can be rewritten with e.g. `find: "/users/(\\d+)"`, `replacement: "/people/$1"`, `regex: true`) and `request.query` (`query.set`/`query.remove`) additionally rewrite the request URL's path and query string, respectively — there's no `response.path`/`response.query` since a response has no URL
  - `body.setFile` ("map local"): the body becomes the contents of a local file, resolved relative to rules.json (same restriction on where it may point as `mock.bodyFile`). It's read again on every matching request, so editing the file takes effect on the next request without touching rules.json. Unlike a `mock` with `bodyFile`, the request still goes to the real server: the response keeps the server's status and headers (change them with `response.status`/`response.headers` in the same rule) except `Content-Length`/`Content-Encoding`, which are dropped because they no longer describe the file (the same two headers are dropped from a request whose body comes from `request.body.setFile`). The dashboard shows the file's contents as the response body. If the file can't be read, the body is passed through unchanged and the dashboard reports the error. `setFile` can't be combined with `set`, and like `set` it skips `replace`/`merge`. A browser may answer from its cache with a `304 Not Modified`, which carries no body; add `"request": { "headers": { "remove": ["If-None-Match", "If-Modified-Since"] } }` to the rule if that gets in the way. Example: `{ "type": "rewrite", "response": { "body": { "setFile": "fixtures/users.json" } } }`
- `action.type: "breakpoint"`: pauses a matching exchange instead of letting it flow straight through, so it can be inspected and edited live from the dashboard before continuing (or aborting it outright). `request`/`response` (both default `true`) independently control which phase(s) pause — a request-phase pause exposes method/path/headers/body for editing before it's sent upstream; a response-phase pause exposes status/headers/body for editing before it's returned to the client. A pause waits indefinitely for the dashboard (there's no timeout), so only enable it on rules you're actively debugging with the dashboard open
- `action.type: "script"`: runs a `beforeRequest`/`beforeResponse` hook from a CommonJS module at `path` (resolved relative to rules.json) for transformations the declarative actions above can't express. **Requires `detour start --allow-scripts`** — without it, a matching `script` rule is skipped (with a warning) rather than executed; see the security note below. Each hook is optional — a module with only one of them leaves the other phase untouched — and may be `async`:
  ```js
  // rules.script.js
  module.exports = {
    beforeRequest(req) {
      // req: { method, url, headers, body: Buffer }. Return a partial
      // { method?, headers?, body? } — omitted fields keep their original
      // value; return undefined/null (or nothing) to leave the request as-is.
      return { headers: { ...req.headers, 'X-Detour': '1' } };
    },
    async beforeResponse(req, res) {
      // res: { status, statusMessage, headers, body: Buffer }. Return a
      // partial { status?, statusMessage?, headers?, body? }, same rule.
      return { body: res.body.toString('utf8').replace('"pending"', '"confirmed"') };
    },
  };
  ```
  `body` may be returned as a `Buffer` or a `string` either way, and is always the full, untruncated body — unlike the dashboard's own display copy of an exchange, it's never cut off at the 256 KiB capture cap. Response `headers` values may be a `string` or a `string[]` (a repeated header like `Set-Cookie` is kept as an array — set one back the same way rather than joining it with commas, which would corrupt it). A hook that throws (or whose returned promise rejects), or that doesn't settle within `--script-timeout-ms` (default `5000`), leaves that phase forwarded untouched and logs the error, rather than dropping the exchange. The script itself is reloaded automatically when its file changes, the same as rules.json. See [`example.script.js`](./example.script.js) for a complete, runnable example.

  **SECURITY (issues #98, #161):** a `script` module is loaded with plain Node `require()` and runs as arbitrary CommonJS JavaScript with detour's own process permissions — up to and including its CA private key — so anything that code can do, so can whoever can get their rule into rules.json. Two independent restrictions apply:

  - **`detour start --allow-scripts` gates execution, off by default.** Without it, a `script` rule is matched but its hooks never run — it's skipped, with a warning printed at startup/reload and shown next to the rule in the dashboard's Rules editor. Only pass it once you trust the rules.json this session is loading, the same way you'd trust any other local script before running it.
  - **No dashboard action that changes the active rules — `setRules` or switching profiles (`applyRuleProfile`) — can ever add a new `script` rule or change an existing one's `path`, regardless of `--allow-scripts`.** A remote client that can reach either (over the network, behind nothing but a dashboard password — or nothing at all, if none is set) could otherwise use them to inject or repoint a `script` rule and get it to run with `--allow-scripts` on — including reactivating a `script` rule from an old saved profile that's no longer the one currently running. `--allow-scripts` is meant to gate a rules.json (or saved profile) you already trust, not code delivered over the wire — either write attempting to add/repoint a `script` rule is rejected outright, with the reason shown in the dashboard, and never reaches disk. Editing rules.json directly (a text editor, or `detour test`/`detour record`'s own file writes) is unaffected.

  `script.path`, `mock.bodyFile`, `mock.bodyDir` and `rewrite`'s `body.setFile` are also resolved relative to rules.json's own directory and **rejected** if they'd resolve outside it — an absolute path or `../` traversal included — so a rules.json write can't point either at an arbitrary file elsewhere on disk (e.g. `~/.detour/certs/keys/ca.private.key` read back as a mock response body). Pass `detour start --allow-external-script-paths` to opt back into unrestricted paths for these fields if you deliberately want them to point outside rules.json's directory; it's off by default.

Editing a rules file while the proxy is running triggers an automatic reload (if validation fails, the previous rules keep serving traffic and the error is printed to the console).

The repository ships two rules files for different purposes at its root:

- [`passthrough.rule.json`](./passthrough.rule.json): has no rules at all — a true no-op. `detour start` (without `--rules`) auto-detects it in the current directory, guaranteeing the proxy behaves as a plain passthrough by default
- [`example.rule.json`](./example.rule.json) (plus the [`example.mock-body.json`](./example.mock-body.json) and [`example.script.js`](./example.script.js) it references): a reference implementation touching every mock/route/rewrite/breakpoint/script option. All rules are `enabled: false`, so it's safe to copy and adapt. Try it with `detour start --rules example.rule.json` (after enabling the rule(s) you want)

### Known issues
- WebSocket-over-HTTP/2 ([RFC 8441](https://datatracker.ietf.org/doc/html/rfc8441) extended CONNECT) isn't supported — a WebSocket connection to a host also using HTTP/2 for its regular traffic still works, but negotiates plain HTTP/1.1 for the WebSocket connection itself (as browsers typically do anyway).
- Certificate pinning (an app's own defense, not something Detour or any other MITM proxy can see through from the network side) means some apps will never show decrypted traffic no matter how the CA cert is installed — see the Android cert-install note above for what that actually looks like and the app/device-side options. An app that refuses Detour's certificate during the handshake (one that ignores user-installed CAs, or a Network Security Config `<pin-set>`) still *works* through Detour: its refusal shows up as a `CONNECT` row ("the client refused Detour's certificate for …"), and auto TLS passthrough (`--no-auto-passthrough` to turn it off) relays that host untouched for it from then on. Pinning checked only after the handshake (OkHttp's `CertificatePinner`) isn't detected this way — turn Intercept off, or set Focus to other hosts only, to relay them untouched.
- Upstream HTTP/2 (issue #166) only negotiates over TLS (ALPN) — a cleartext `h2c` upstream always goes out as HTTP/1.1 — and doesn't compose with `--upstream-proxy` (issue #145), which always uses a plain HTTP/1.1 connection to the configured proxy regardless.

### Proxy core
The MITM proxy engine (CONNECT tunneling, on-the-fly per-host TLS certs, HTTP/1.1 and HTTP/2 forwarding — [`src/infra/proxy/engine/`](./src/infra/proxy/engine/)) is a from-scratch implementation on top of Node's own `http`/`https`/`http2`/`tls`/`net` modules and `node-forge` for certificate signing, rather than a third-party MITM library (issue #42) — this avoids depending on a library patched for macOS support and HTTP/2, and allows the request/response pipeline to genuinely stream/throttle chunk-by-chunk instead of buffering whole bodies.

## Performance (`npm run bench`, issue #163)

```bash
npm run bench                            # all scenarios
npm run bench -- --quick                 # the three short ones CI runs
npm run bench -- --json new.json         # save a run
npm run bench -- --compare old.json new.json   # diff two runs
```

[`scripts/bench.mjs`](./scripts/bench.mjs) starts a local upstream, runs load through a real `detour start`, and — this is the part that matters — measures the **same request with no proxy in the middle** as the denominator. Absolute req/s mostly describes the machine; the ratio against a direct request measured on that same machine seconds apart is what survives being run somewhere else.

Measured on a 2.10 GHz Intel Xeon cloud VM, Linux 6.18, Node 22.22, loopback upstream, 8 connections, 10 s per scenario, client-side keep-alive on throughout. **Your absolute numbers will differ; the ratios are the point.**

| # | Scenario | req/s | p50 | p95 | p95 vs direct |
|---|---|---|---|---|---|
| 1 | HTTP passthrough | 2,076 | 3.7 ms | 5.1 ms | 10x |
| 2 | HTTPS (MITM) passthrough | 450 | 16.9 ms | 24.4 ms | 29x |
| 3 | HTTPS + 100 non-matching rules | 462 | 16.5 ms | 23.6 ms | 28x |
| 4 | HTTPS + `rewrite` rule applied | 456 | 16.5 ms | 24.0 ms | 28x |
| 5 | HTTPS + dashboard connected | 450 | 16.9 ms | 24.5 ms | 29x |
| 6 | HTTPS streaming, 10 MB body | 30 | 264.8 ms | 332.8 ms | 2.0x |
| 7 | HTTPS to 100 fresh hosts | 25 | 315.8 ms | 359.3 ms | 422x |
| 8 | Direct, no proxy (the denominator) | 23,166 | 0.3 ms | 0.5 ms | — |

What this says, including the unflattering parts:

- **Rules, rewriting, and the dashboard are free.** Scenarios 3, 4 and 5 are indistinguishable from plain MITM passthrough (2) — 100 rules evaluated per request, a body rewrite, and a live dashboard broadcasting every exchange all land inside the run-to-run noise. None of them is where the time goes.
- **Streaming holds up.** A 10 MB body costs 2.0x, not 29x, because the pipeline streams chunk-by-chunk instead of buffering whole bodies (issue #42). Per-request overhead simply stops mattering when there's real data to move.
- **Reusing the upstream connection roughly halved the overhead.** Scenario 2 was 60x direct when every proxied request opened a fresh TCP+TLS connection upstream; with the proxy's agents now `keepAlive: true` and holding a small per-host pool ([issue #162](https://github.com/rwadada/Detour/issues/162)), a 2nd+ request to the same host rides an existing connection instead, and it's down to 29x — a ~45% req/s / ~27% p95 improvement measured on the same machine seconds apart. Connection reuse is upstream-only for now: the downstream (client→proxy) leg still closes after every response, since reusing it needs its own pass on response-framing correctness under `rewrite`/`script`/gzip'd bodies.
- **A first-ever request to a host is expensive.** ~300 ms of it is issuing that host's leaf certificate with pure-JS RSA-2048 ([issue #164](https://github.com/rwadada/Detour/issues/164)). It's a once-per-host cost that the cache then absorbs, but it's the first thing a user feels — and it dominates scenario 7, where every request is to a host never seen before, so there's no keep-alive connection to reuse either.

`bench` is deliberately **not** part of `npm run verify` — it takes minutes and its numbers move with the machine, the same reason `knip` and `test:mutation` sit outside that gate. CI runs `--quick --gate` as its own job, failing only when a scenario's p95 blows past a generous per-scenario multiple of the direct baseline measured on the same runner.

---

## Support / Sponsor

If Detour saved you time, streamlined your debugging workflow, or made your development easier, consider [buying me a coffee ☕](https://buymeacoffee.com/rwadada). Your support directly fuels future maintenance and improvements!

