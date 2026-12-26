# Changelog

## [2.8.0](https://github.com/rwadada/Detour/compare/v2.7.0...v2.8.0) (2026-12-26)


### Features

* **control:** export the filtered exchanges as HAR with GET /exchanges?format=har ([4d9594c](https://github.com/rwadada/Detour/commit/4d9594cdfa7d7d14ada287f4ae81aa75214cdfb2))
* **control:** export the filtered exchanges as HAR with GET /exchanges?format=har ([970f5f4](https://github.com/rwadada/Detour/commit/970f5f4a372600d690776e31eb8a06288391d14a))
* **rules:** map a local folder to a URL path with mock bodyDir ([44ff516](https://github.com/rwadada/Detour/commit/44ff516507dcf71c1570666339f55edde2b0a6d5))
* **rules:** map a local folder to a URL path with mock bodyDir ([30372a1](https://github.com/rwadada/Detour/commit/30372a1de4c6eb783c9ae885556a5e4c125c6b07))
* **rules:** serve a local file as a rewrite body with body.setFile ([74df864](https://github.com/rwadada/Detour/commit/74df86455746334448caffdc4d7dceb361bb1ca7))
* **rules:** serve a local file as a rewrite body with body.setFile ([c5e0662](https://github.com/rwadada/Detour/commit/c5e0662681b559581bce18826b9c58c1ab7e5485))


### Bug Fixes

* **ci:** install npm 11 on Node 22.12.0 jobs and fix the lockfile for the dependency bump ([fadfc6a](https://github.com/rwadada/Detour/commit/fadfc6a935f5a1d1e5ec0cecea0e05d8e22bd86c))
* **dashboard:** keep the inspector panel scrollable to the end ([39e79a2](https://github.com/rwadada/Detour/commit/39e79a2a806e2dc3ec2069b500bb1328b1d4b23e))
* **dashboard:** keep the inspector panel scrollable to the end ([bfb673b](https://github.com/rwadada/Detour/commit/bfb673b0fb1bc1e97905e423b1ee04907c3c060c))
* **proxy:** drop a request's Content-Encoding when its body comes from setFile ([18121dd](https://github.com/rwadada/Detour/commit/18121ddcd1106bae60e1175491eb4b8be7471f5e))


### Performance Improvements

* **control:** decode HAR bodies with Buffer, and keep the listing's own order ([64afe20](https://github.com/rwadada/Detour/commit/64afe20196c76f50394bf79096821934a45e876e))

## [2.7.0](https://github.com/rwadada/Detour/compare/v2.6.0...v2.7.0) (2026-12-13)


### Features

* **control:** add read endpoints for single exchanges, filtered and paged search ([ca089b3](https://github.com/rwadada/Detour/commit/ca089b39e9314638f6fa9e446b8c3710ca669690))
* groundwork for the read-only MCP server (control port in run state, shared filter, redaction) ([9445ffd](https://github.com/rwadada/Detour/commit/9445ffdc6d4c5ad2f86fe3e87be01409455472f2))
* **mcp:** add read-only `detour mcp` stdio server ([e04f405](https://github.com/rwadada/Detour/commit/e04f405727b27bbb2e19004a9e4750c43957744c))
* **mcp:** read-only `detour mcp` server and control API read endpoints ([bda12c5](https://github.com/rwadada/Detour/commit/bda12c510ed6b828dac1dd2e3fdc1be14ef72aa9))


### Bug Fixes

* **mcp:** close gaps the local review found in body redaction ([0c341f5](https://github.com/rwadada/Detour/commit/0c341f5ca3fc4b673c73588ec782d69ecf0294dc))
* **mcp:** keep history paging gap-free and mark bodies it cannot redact ([8fa7525](https://github.com/rwadada/Detour/commit/8fa7525ad16f60b244af0ac17949ecebc3031d7e))
* **mcp:** match search filters against the redacted exchange ([8c78562](https://github.com/rwadada/Detour/commit/8c78562e043525908e98cb3faca2a9b291f88448))
* **mcp:** match search filters against the redacted exchange ([889ee28](https://github.com/rwadada/Detour/commit/889ee2895a40d4ac262a8bab542905aac9923c33))
* **mcp:** read multi-line SSE data as one value, and parse header params in order ([b8b7b5b](https://github.com/rwadada/Detour/commit/b8b7b5b3a193eb31c73fa259510077d088c19ab7))
* **mcp:** redact multipart and event-stream bodies, withhold text it cannot redact ([29332df](https://github.com/rwadada/Detour/commit/29332df68a83d69529a0f74682c1a0c84ce2eeab))
* **mcp:** redact multipart and event-stream bodies, withhold text it cannot redact ([28e5d19](https://github.com/rwadada/Detour/commit/28e5d19250cc0217aec2bc1cdcd3c8907f4126f7))
* **mcp:** reuse redacted search views, and say what redacted search matches ([f15e033](https://github.com/rwadada/Detour/commit/f15e033c98c8bdb93be0f1fc6f58250a7151a359))
* **mcp:** withhold text that only looks like JSON, and harden multipart splitting ([0c56ffc](https://github.com/rwadada/Detour/commit/0c56ffc2c5b9e96642312660910a58b0f7e5b738))

## [2.6.0](https://github.com/rwadada/Detour/compare/v2.5.1...v2.6.0) (2026-12-13)


### Features

* **cli:** add --no-intercept / --focus start options and config defaults ([fd4b49c](https://github.com/rwadada/Detour/commit/fd4b49c6366f6150a67bede37b6f54376e992c7a))
* **cli:** add --no-intercept / --focus start options and config defaults ([afc8dab](https://github.com/rwadada/Detour/commit/afc8daba886845ec8661a687ddec52a75eada6c4)), closes [#301](https://github.com/rwadada/Detour/issues/301)
* **dashboard:** show auto TLS passthrough state and records, with Forget all ([ed7d413](https://github.com/rwadada/Detour/commit/ed7d413d5958e2bd194e3dc39751a77acf824553))
* **dashboard:** show auto TLS passthrough state and records, with Forget all ([8e7041f](https://github.com/rwadada/Detour/commit/8e7041f77e66e3922890ad09d9bbfb2b29a0fd38)), closes [#302](https://github.com/rwadada/Detour/issues/302)
* **proxy:** send tunnels relayed untouched through --upstream-proxy ([acf04de](https://github.com/rwadada/Detour/commit/acf04de787b81afb38289e71bb752bcb105629e7))
* **proxy:** send tunnels relayed untouched through --upstream-proxy ([328fbc2](https://github.com/rwadada/Detour/commit/328fbc29218d3b27b0e2ee40e097c50c6dc97ce9))


### Bug Fixes

* **cli:** keep saved intercept/focus defaults from bypassing --upstream-proxy ([1970316](https://github.com/rwadada/Detour/commit/1970316e131fb65ed2043ec08040ae81ef9cf8e3))
* **cli:** reject Focus patterns that can never match, warn on ignored defaults ([14fcea8](https://github.com/rwadada/Detour/commit/14fcea8fdb64f3118c82a37e7467855a62d38fe3))
* **daemon:** judge a reservation in place before moving it aside ([d13db3c](https://github.com/rwadada/Detour/commit/d13db3c5be10a7e06970b9766d56e4a547bcfb7b))
* **daemon:** never expose a half-written run state file ([87e82eb](https://github.com/rwadada/Detour/commit/87e82ebfc2e6528210d6ed4c2e82c07397943b9b))
* **daemon:** never expose a half-written run state file ([3ce2fa0](https://github.com/rwadada/Detour/commit/3ce2fa03ceb2a5e94d7fe1b1000db224a433aab8))
* **daemon:** re-judge a parked reservation instead of comparing inodes ([fff23f6](https://github.com/rwadada/Detour/commit/fff23f691486bfb75799a475114dbaf2783d2990))
* **daemon:** share the atomic publish, take over stale reservations safely ([85455e3](https://github.com/rwadada/Detour/commit/85455e3507d2773253eb4f11409ded38e1953636))
* **dashboard:** cap and coalesce auto TLS passthrough updates ([abd9f03](https://github.com/rwadada/Detour/commit/abd9f0306e75f5bca5e081b01dfca90a788c91e3))
* **dashboard:** send remaining time, refresh hidden records, forget at once ([806441a](https://github.com/rwadada/Detour/commit/806441a074e70dcf8c36e66f30b0545810154ad1))
* **dashboard:** stop calling LAN access unauthenticated ([fec241c](https://github.com/rwadada/Detour/commit/fec241c65dbca6770105e58dddbd55cde76cd308))
* **dashboard:** stop calling LAN access unauthenticated ([f01e8db](https://github.com/rwadada/Detour/commit/f01e8db39386005ef6500779499c9622622ae616))
* **deps:** load steiger config as plain JS on Node 22.12.0 ([be5e9d1](https://github.com/rwadada/Detour/commit/be5e9d1771e89a514ec979154a8a8adade62315e))
* **deps:** regenerate lockfile with npm 10.9 for the minor-and-patch group ([27bd43d](https://github.com/rwadada/Detour/commit/27bd43d725ad7f985125baae3083f3681ec2f395))
* **deps:** resolve open security advisories in dependencies ([527aa34](https://github.com/rwadada/Detour/commit/527aa34a63d5d161f829a9aa16420d8ee6eff5e4))
* **deps:** resolve open security advisories in dependencies ([3edf2f0](https://github.com/rwadada/Detour/commit/3edf2f06674fe058d0ec2f926b6f325c6914e91f))
* **fs:** keep symlinked secrets linked, share one token, sweep leaked temps ([61e5918](https://github.com/rwadada/Detour/commit/61e5918439629041005094721d75000f4fbac89f))
* **persistence:** create the --persist history DB and dump files owner-only ([a020746](https://github.com/rwadada/Detour/commit/a020746936c5c0ff486d601908fffcefed70bb55))
* **persistence:** create the --persist history DB and dump files owner-only ([613805b](https://github.com/rwadada/Detour/commit/613805bacac5e0d9409c7d6c26b9759891c79420)), closes [#303](https://github.com/rwadada/Detour/issues/303)
* **persistence:** open the history DB under a 0077 umask instead of pre-creating it ([a44852b](https://github.com/rwadada/Detour/commit/a44852b7298294b039d6dae67fc47476685e6299))
* **persistence:** tighten before opening, tolerate foreign-owned files ([21201c5](https://github.com/rwadada/Detour/commit/21201c5f0144fdff7fe2fc2a364baf4e3d80bd1a))
* **proxy:** catch socket errors while handing over a SOCKS tunnel ([8c18426](https://github.com/rwadada/Detour/commit/8c18426f7f1f984059dd436d1af5f37a90edc328))
* **proxy:** keep early bytes, guard self-targets and abort upstream tunnels ([98d16c3](https://github.com/rwadada/Detour/commit/98d16c303deb577283e7177f8f4cd8dc2bc5ac8c))
* **proxy:** keep the lapse refresh from holding back new auto passthrough records ([3ab3f42](https://github.com/rwadada/Detour/commit/3ab3f423f658715611c2682f423fb3b3e9bb33c3))

## [2.5.1](https://github.com/rwadada/Detour/compare/v2.5.0...v2.5.1) (2026-11-19)


### Bug Fixes

* **security:** fourth review round for dashboard login limits ([9fde203](https://github.com/rwadada/Detour/commit/9fde20396d38cf62b4b398f0cdc9147443dcefaa))
* **security:** harden upstream DNS resolution, dashboard content isolation and login limits ([7df8344](https://github.com/rwadada/Detour/commit/7df83440d34e336d664030a147bc17b04566d0f3))
* **security:** pin upstream DNS to the self-target check, isolate captured SVGs, expire login lockouts ([3bd6b14](https://github.com/rwadada/Detour/commit/3bd6b14d684ef8bbf5f50d0909471208da4dc1c1))
* **security:** review follow-ups for DNS pinning, dashboard CSP and login lockouts ([a6cd900](https://github.com/rwadada/Detour/commit/a6cd900791c2e28916feb1357fa7042d87ba02a4))
* **security:** second review round for login lockouts and image isolation ([60405f8](https://github.com/rwadada/Detour/commit/60405f8009a064dc35fdd1eada24d04eddc25acc))
* **security:** third review round — remote-wide login cap, consistent guard targets ([e11eca0](https://github.com/rwadada/Detour/commit/e11eca027189a36cf3474fef84260bbcc8a349de))

## [2.5.0](https://github.com/rwadada/Detour/compare/v2.4.0...v2.5.0) (2026-11-18)


### Features

* **proxy:** auto TLS passthrough for hosts whose client refuses Detour's certificate ([2a482e6](https://github.com/rwadada/Detour/commit/2a482e6944c97f242b7f7ee537ae916a5b22a3e4))
* **proxy:** auto TLS passthrough for hosts whose client refuses Detour's certificate ([87df662](https://github.com/rwadada/Detour/commit/87df6621f1d0b572a967902422ab8d2363b16ea6))


### Bug Fixes

* **deps:** dedupe vite and bump the biome config schema ([7b6be18](https://github.com/rwadada/Detour/commit/7b6be18a1afcd0fcfb4f36b1fe54ba86f6bed142))
* **proxy:** agy review follow-ups for auto TLS passthrough ([bc4b685](https://github.com/rwadada/Detour/commit/bc4b68534783296af7661745e06658a91fdb43f9))
* **proxy:** always drop the zone ID when canonicalizing self-target addresses ([dc354df](https://github.com/rwadada/Detour/commit/dc354dfb12e93e1e04b47437b35105ab359b8989))
* **proxy:** bound the auto-passthrough host set ([4aa297f](https://github.com/rwadada/Detour/commit/4aa297f10979238f1a37c55dd95038d40c8675be))
* **proxy:** canonicalize IP literals in the self-target guard ([3f8fef3](https://github.com/rwadada/Detour/commit/3f8fef3c321f6ca6892b8d88235b07311ccbeed2))
* **proxy:** drop zone IDs except on link-local addresses in the self-target guard ([2153334](https://github.com/rwadada/Detour/commit/2153334df47551f8372d9ad360d5bc88ee4b5bb3))
* **proxy:** fail closed in the self-target guard and validate CONNECT targets ([06e014d](https://github.com/rwadada/Detour/commit/06e014d0ef6f7aa45a0771736a4550ab2e5be4df))
* **proxy:** fail closed on unparseable IPv6 and cover 0.0.0.0/8 in the self-target guard ([1f4e0cc](https://github.com/rwadada/Detour/commit/1f4e0ccb2354787e896f85ded05b649d25dd2037))
* **proxy:** fifth review round for auto TLS passthrough ([3c3bd67](https://github.com/rwadada/Detour/commit/3c3bd6726b5844db5a5b85aeb6027b9222d8993f))
* **proxy:** fourth review round for auto TLS passthrough ([82f19cd](https://github.com/rwadada/Detour/commit/82f19cdafef75050457d67ffd3ebf10626a1e25d))
* **proxy:** harden the self-target guard and CONNECT target handling ([ef96469](https://github.com/rwadada/Detour/commit/ef964696e790635c15c26e36633fab67d367c84c))
* **proxy:** keep zone IDs and use WHATWG URL to canonicalize addresses ([dafa09f](https://github.com/rwadada/Detour/commit/dafa09f61a78b06d9fc35a2412d6ce435d3a1bc6))
* **proxy:** key auto passthrough on the CONNECT's client, host and port, with a 10-minute expiry ([d1c1211](https://github.com/rwadada/Detour/commit/d1c12114735759d35eef683a563f39dc3d79a713))
* **proxy:** review follow-ups for auto TLS passthrough ([7afa379](https://github.com/rwadada/Detour/commit/7afa379f09757bd6c74493ab7cae9bd6aed61110))
* **proxy:** route CONNECT by its request-target, not the Host header ([f6ce9f6](https://github.com/rwadada/Detour/commit/f6ce9f6183433f444b2aaa7bae1bb3dbf077b5f8))
* **proxy:** third review round for auto TLS passthrough ([5a4215d](https://github.com/rwadada/Detour/commit/5a4215d3d0cf2c06a95ebbf010d8dc2d574fb8f0))

## [2.4.0](https://github.com/rwadada/Detour/compare/v2.3.2...v2.4.0) (2026-11-07)


### Features

* **claude:** add project skills and optimize verify-stop hook ([#216](https://github.com/rwadada/Detour/issues/216)) ([21071c2](https://github.com/rwadada/Detour/commit/21071c2481d47e4331b3ca6d2592d88ec6de40c4))
* **claude:** add project skills and optimize verify-stop hook ([#216](https://github.com/rwadada/Detour/issues/216)) ([9226688](https://github.com/rwadada/Detour/commit/92266884ffc702a41fb4ff6f8e8991e85d1dd6ce))
* **github:** add issue forms for bug reports, feature requests, and feedback ([c7b563d](https://github.com/rwadada/Detour/commit/c7b563d1297a1aa861acb1f44f214d19d49c11ed))
* **github:** add issue forms for bug reports, feature requests, and feedback ([bcfec4a](https://github.com/rwadada/Detour/commit/bcfec4a859ccf6fdfbe0cea0d079aa8945f43a9d))
* publish @rwadada/detour to npm for npx and global install ([644c127](https://github.com/rwadada/Detour/commit/644c127b7909b0ae9838de1cf1efe345c169140a))
* publish @rwadada/detour to npm for npx and global install ([c3749c9](https://github.com/rwadada/Detour/commit/c3749c90070403315b9f7e73b9a1a5e69911cd90))


### Bug Fixes

* **ci:** configure npm auth token only when NPM_TOKEN is set ([0a7bd2f](https://github.com/rwadada/Detour/commit/0a7bd2f84abd1114a099b7359843b16fafc84425))
* **claude:** address Copilot review comments on PR [#287](https://github.com/rwadada/Detour/issues/287) ([4582f03](https://github.com/rwadada/Detour/commit/4582f0327549e61e2a7cb5f2030b0815f4c48208))
* **proxy:** address Copilot review comments on PR [#286](https://github.com/rwadada/Detour/issues/286) ([0ca0c0d](https://github.com/rwadada/Detour/commit/0ca0c0d63e467ddc24b8b4fbf05333a056c5afd8))
* **proxy:** omit SNI servername when target host is an IP address ([7402ce6](https://github.com/rwadada/Detour/commit/7402ce6a4b504bb898192dede9fd020736feb79b))
* **rules:** address Copilot review comments on PR [#283](https://github.com/rwadada/Detour/issues/283) ([2f750e7](https://github.com/rwadada/Detour/commit/2f750e77074b7d1b425941f93b5b1e1dde7dc2e2))
* **rules:** prevent rule edit rollback and unintended state on invalid JSON ([#282](https://github.com/rwadada/Detour/issues/282)) ([98e306a](https://github.com/rwadada/Detour/commit/98e306afca08afc338e0b5afe8eca1ceff5c49a4))
* **rules:** prevent rule edit rollback and unintended state on invalid JSON ([#282](https://github.com/rwadada/Detour/issues/282)) ([fdd4dde](https://github.com/rwadada/Detour/commit/fdd4dde09f92de292d0f1f8e505133fdc53df760))

## [2.3.2](https://github.com/rwadada/Detour/compare/v2.3.1...v2.3.2) (2026-11-01)


### Bug Fixes

* **security:** resolve Dependabot and CodeQL alerts ([6c6ad59](https://github.com/rwadada/Detour/commit/6c6ad59413711acf75bd309e7135820e35e62b1d))
* **security:** resolve Dependabot and CodeQL security alerts ([0de7490](https://github.com/rwadada/Detour/commit/0de74908a62c41ae10a3be27e3a386cd30f1f7e8))

## [2.3.1](https://github.com/rwadada/Detour/compare/v2.3.0...v2.3.1) (2026-10-15)


### Bug Fixes

* **dashboard:** do not charge a login superseded by a password change to the IP ([#207](https://github.com/rwadada/Detour/issues/207)) ([b2298f3](https://github.com/rwadada/Detour/commit/b2298f39f88738da8e79b80a1b8631c984dcebdd))
* **dashboard:** refuse a login that began under a password that was changed meanwhile ([#207](https://github.com/rwadada/Detour/issues/207)) ([a71ec97](https://github.com/rwadada/Detour/commit/a71ec9722f66cf301ea36d83489acd5431544a68))
* **start:** leave nothing running when startup fails after the rules are loaded ([#207](https://github.com/rwadada/Detour/issues/207)) ([8af752d](https://github.com/rwadada/Detour/commit/8af752d37b421d4d3a864931d282b197f54f15cb))

## [2.3.0](https://github.com/rwadada/Detour/compare/v2.2.0...v2.3.0) (2026-10-10)


### Features

* **setup:** say how to clear a conflicting adb reverse, and flag a USB device still on the LAN address ([3de05b3](https://github.com/rwadada/Detour/commit/3de05b3ffa8db796ae6bb91a6a2f62a1c48f4bda))


### Bug Fixes

* **setup:** an adb reverse already in place counts as a success, and a failed one says why ([e8a772d](https://github.com/rwadada/Detour/commit/e8a772dadb1483d650d0aec18c559c9ae5ac4364))
* **setup:** an adb reverse that is already in place is a success, and a failed one says why ([10026b7](https://github.com/rwadada/Detour/commit/10026b7a3635db8c7851741f91b09010a2008ee8))

## [2.2.0](https://github.com/rwadada/Detour/compare/v2.1.0...v2.2.0) (2026-10-10)


### Features

* **dashboard:** a sidebar switch for keeping adb reverse in place for USB Android devices ([36b8206](https://github.com/rwadada/Detour/commit/36b820650a837be1a2327c32972bccf067df9cc6))
* **dashboard:** a sidebar switch for keeping adb reverse in place for USB Android devices ([ad58a9a](https://github.com/rwadada/Detour/commit/ad58a9af58d3cc363e46d53d13d87059205a71fb))
* **setup:** reach a USB android device through adb reverse instead of the LAN address ([3fb5f8b](https://github.com/rwadada/Detour/commit/3fb5f8bc01b5c0c5b0c86b65449098ff91e223ad))
* **setup:** reach a USB android device through adb reverse instead of the LAN address ([5a3aa97](https://github.com/rwadada/Detour/commit/5a3aa97cf2dfb4b21e1c399803d27fba4080ff5b))
* **start:** --adb-reverse keeps adb reverse in place for USB Android devices as they reconnect ([bdda51b](https://github.com/rwadada/Detour/commit/bdda51b6cf109505b6ec8f40af2fc48015e39b2a))
* **start:** --adb-reverse keeps adb reverse in place for USB Android devices as they reconnect ([722e2da](https://github.com/rwadada/Detour/commit/722e2da34f53cb7d5019559d54db5ea371e3884f))
* **update:** verify the release's build attestation before `detour update` installs it ([#211](https://github.com/rwadada/Detour/issues/211)) ([8560f2f](https://github.com/rwadada/Detour/commit/8560f2f8ce59ef8d12e6bddc75e6401be2ecad59))
* **update:** verify the release's build attestation before detour update installs it ([592f0c2](https://github.com/rwadada/Detour/commit/592f0c28f0f821b21ef6e56cf5b9dc2d9aa68019))


### Bug Fixes

* **adb:** ignore a track-devices list that arrives after the watcher was stopped ([9dba761](https://github.com/rwadada/Detour/commit/9dba761c8aad36876a5f63ce69da974b0b0874b6))
* **dashboard:** put the StartupDefaultsSection doc back above it, and test onDevicesChanged ([4d73aa7](https://github.com/rwadada/Detour/commit/4d73aa7a7252c6803187a0582b7fa57c5ac35908))
* **setup:** name the OPPO/OnePlus/Realme developer option in the android secure-settings hint ([fbbf6a4](https://github.com/rwadada/Detour/commit/fbbf6a4dab294e773597087e30fc36d46996d528))
* **setup:** only treat a certain USB device as one, never rebind or remove another tool's adb reverse ([f2dc45d](https://github.com/rwadada/Detour/commit/f2dc45dede6ef17fa4897864ebb0db6795a72e06))
* **setup:** turn the android WRITE_SECURE_SETTINGS stack trace into a short hint ([ba243d3](https://github.com/rwadada/Detour/commit/ba243d385cecbdea5869e326972a927c13250b41))
* **setup:** turn the android WRITE_SECURE_SETTINGS stack trace into a short hint ([3d5ced7](https://github.com/rwadada/Detour/commit/3d5ced7ce34102091e9442a01cbee1ac47e57b97))

## [2.1.0](https://github.com/rwadada/Detour/compare/v2.0.1...v2.1.0) (2026-10-07)


### Features

* control API (--control-port) for driving a running Detour from a test ([#212](https://github.com/rwadada/Detour/issues/212)) ([07ea84b](https://github.com/rwadada/Detour/commit/07ea84b3c9d93041b8f5f22fd40cbc38dbb5f4e1))


### Bug Fixes

* **dashboard:** say why "Check for updates" failed instead of always "couldn't reach GitHub" ([baf6380](https://github.com/rwadada/Detour/commit/baf6380cb962ac10ea26905bd8170b2b7f88809e))
* keep the proxy from relaying to the control API port ([#212](https://github.com/rwadada/Detour/issues/212)) ([dff0ca5](https://github.com/rwadada/Detour/commit/dff0ca529d2d3ac23718325e6ac92902116ea908))
* **proxy:** judge self-targets by the address each listener is bound to, not just its port ([#205](https://github.com/rwadada/Detour/issues/205)) ([e3edc09](https://github.com/rwadada/Detour/commit/e3edc09ba9d389117d59426501ad7131a501ed71))
* reload after a rules write even when fs.watch drops the notification; fix a lost-listener race in the history test ([8b2de8c](https://github.com/rwadada/Detour/commit/8b2de8c05198482efb45752cf91e96ae06b99e3e))

## [2.0.1](https://github.com/rwadada/Detour/compare/v2.0.0...v2.0.1) (2026-10-06)


### Bug Fixes

* **dashboard:** require an access token by default; self-update only for authenticated clients ([#205](https://github.com/rwadada/Detour/issues/205)) ([e791a7a](https://github.com/rwadada/Detour/commit/e791a7a21fb339465865b20a3839d8ee6cfec43d))
  * The proxy listens on every interface, so a localhost-only dashboard bind never kept a network neighbour out (the same class as mitmweb's CVE-2025-23217). `detour start` now prints a Dashboard URL carrying a random access token (kept in `~/.detour/dashboard-token`, mode `0600`); opening it once signs the browser in. A client without it is sent nothing and can run nothing. With a dashboard password set, the password is the secret instead.
  * The dashboard's one-click self-update is now offered only to a client that proved the password or the token — coming from loopback no longer counts.
  * **What you will notice:** a bare `http://localhost:<port>` now shows an "access token required" page — open the Dashboard URL that `detour start` printed. Scripts that connect to the dashboard WebSocket directly need `?token=…`. See SECURITY.md.
* **daemon:** create the `--detach` log owner-only, since it now holds the tokenised Dashboard URL ([410742b](https://github.com/rwadada/Detour/commit/410742b2992074ed6e4af737a3400c429a06372f))

## [2.0.0](https://github.com/rwadada/Detour/compare/v1.9.0...v2.0.0) (2026-10-06)


### ⚠ BREAKING CHANGES

* engines.node is now >=22.12 (Node 18 and 20 are EOL; the dashboard build already needed 22.12, and --persist needs node:sqlite).

### Features

* **dashboard:** validate client WS messages and check protocol version ([#209](https://github.com/rwadada/Detour/issues/209)) ([20e03bb](https://github.com/rwadada/Detour/commit/20e03bbf7ea73a8beb8c09f13910737aac066972))
* **dashboard:** クライアントWSメッセージの検証とプロトコルバージョン確認 ([#209](https://github.com/rwadada/Detour/issues/209)) ([71effc1](https://github.com/rwadada/Detour/commit/71effc1a2e397c7307b6a2af09ec9ac664b82c39))
* Edit & Send — edit a captured request before replaying it ([#214](https://github.com/rwadada/Detour/issues/214)) ([577a371](https://github.com/rwadada/Detour/commit/577a3719decd19a2b9dd0ff3793d420d33afe9cc))
* Edit & Send — 記録済みリクエストを編集して再送できるようにする ([#214](https://github.com/rwadada/Detour/issues/214)) ([0b96b17](https://github.com/rwadada/Detour/commit/0b96b173889f85cb45509067fa51d52b76ddf89a))
* require Node &gt;=22.12 and verify on Node 24 and macOS in CI ([#210](https://github.com/rwadada/Detour/issues/210)) ([9a933e3](https://github.com/rwadada/Detour/commit/9a933e3f1dbf39fb65d2275b9ca7f9b241230c37))
* **web:** filter expressions in the search box ([#213](https://github.com/rwadada/Detour/issues/213)) ([ca93b18](https://github.com/rwadada/Detour/commit/ca93b1863cd41c3ae517b267dcd1287f2fbe2a06))
* **web:** 検索欄でフィルタ式（status: header: body: duration: など）を使えるようにする ([#213](https://github.com/rwadada/Detour/issues/213)) ([186e9d3](https://github.com/rwadada/Detour/commit/186e9d335a0126744f22e5731ce1b1b46055f8e6))


### Bug Fixes

* **dashboard:** name the length limit in profile-name validation errors (Copilot on [#222](https://github.com/rwadada/Detour/issues/222)) ([d1c948e](https://github.com/rwadada/Detour/commit/d1c948ebb96a284b2e453e6c697128465c606568))
* **proxy:** address Copilot review on [#217](https://github.com/rwadada/Detour/issues/217) (destroyed-socket guard, stale banner comments) ([83d28e0](https://github.com/rwadada/Detour/commit/83d28e0d5160dc29b7b9894b54d27386665d1f3a))
* **proxy:** check self-target on wss:// upgrades inside MITM tunnels ([#205](https://github.com/rwadada/Detour/issues/205)) ([387d7d7](https://github.com/rwadada/Detour/commit/387d7d7e5b2d8158c45fcbade6a3ee062a6c834c))
* **proxy:** refuse to relay to the proxy's own listeners ([#205](https://github.com/rwadada/Detour/issues/205)) ([da6a49e](https://github.com/rwadada/Detour/commit/da6a49e49762129b859b5096f4297e4b3f216a40))
* **proxy:** terminate relayed WebSockets when a leg dies and on shutdown ([#206](https://github.com/rwadada/Detour/issues/206)) ([968a505](https://github.com/rwadada/Detour/commit/968a50578478ac9a950ecc30d7e215c3b4822f96))
* **proxy:** プロキシ自身のlistener宛ての中継を拒否する ([#205](https://github.com/rwadada/Detour/issues/205)) ([c1c5d43](https://github.com/rwadada/Detour/commit/c1c5d436e19d34017ba9ac774263acabd2ed23fa))
* **proxy:** 中継WebSocketのleak解消とSIGTERM時の確実な終了 ([#206](https://github.com/rwadada/Detour/issues/206)) ([4a71a9d](https://github.com/rwadada/Detour/commit/4a71a9db4f2344207c8201579f9d4bb0c882f6a6))
* **web:** address agy review on filter expressions ([#213](https://github.com/rwadada/Detour/issues/213)) ([3c872c1](https://github.com/rwadada/Detour/commit/3c872c18c73db4df9f2dcfd5287116a6bb12359e))
* **web:** make proto:1 / proto:http1 match HTTP/1.1 (Copilot on [#223](https://github.com/rwadada/Detour/issues/223)) ([5707812](https://github.com/rwadada/Detour/commit/5707812be7ddb5d00ed7ebd54fedbcdc32c681bd))

## [1.9.0](https://github.com/rwadada/Detour/compare/v1.8.0...v1.9.0) (2026-10-05)


### Features

* add a "Check for updates" button to the dashboard sidebar ([e1301bb](https://github.com/rwadada/Detour/commit/e1301bbf12520ad6fb03eb8d67d770b4d7992ae2))
* add a "Check for updates" button to the dashboard sidebar ([971258b](https://github.com/rwadada/Detour/commit/971258bbdef49bfa15e780de914cebf457bb2c52))
* keep the captured traffic list across a dashboard-initiated update ([924696c](https://github.com/rwadada/Detour/commit/924696ca4b108a891ca9b4ad275bfeddb68b4485))
* keep the traffic list across a dashboard-initiated update ([51d1793](https://github.com/rwadada/Detour/commit/51d1793421350b1af6cc7dfcbfdbc14d5eb8c25c))


### Bug Fixes

* blank gap above the log list after a server restart ([77e0a89](https://github.com/rwadada/Detour/commit/77e0a89355e6b3e9671a11aaaa8130055a116376))
* reset the log table's virtualizer when the list empties ([ee151ec](https://github.com/rwadada/Detour/commit/ee151ec10793568d992cadf02dcc2d7f88c48d28))

## [1.8.0](https://github.com/rwadada/Detour/compare/v1.7.0...v1.8.0) (2026-10-05)


### Features

* open the dashboard in its installed PWA window on macOS ([f1a2467](https://github.com/rwadada/Detour/commit/f1a246780cb04dc502b29d2014e4e8598e9a3825))
* open the dashboard in its installed PWA window on macOS ([aa7fb95](https://github.com/rwadada/Detour/commit/aa7fb95e99dade788782793c98e53701d1b82d25))

## [1.7.0](https://github.com/rwadada/Detour/compare/v1.6.1...v1.7.0) (2026-10-04)


### Features

* add `detour update` (Homebrew upgrade + restart running instances) ([e60d107](https://github.com/rwadada/Detour/commit/e60d107a7d9111eb2da7b936abba1d0cbd890b0e))
* add `detour update` to upgrade Homebrew installs and restart running instances ([70ed3d6](https://github.com/rwadada/Detour/commit/70ed3d68e0fc3d3876dd7f917536061b69a06b47))
* offer a one-click Detour update from the dashboard ([b4ff43b](https://github.com/rwadada/Detour/commit/b4ff43beabda0add464e2b0a4f0d5e2913a7472c))
* one-click Detour update from the dashboard ([a3d5182](https://github.com/rwadada/Detour/commit/a3d51827ef38a4b07f491116fe2734d5ec848b0c))

## [1.6.1](https://github.com/rwadada/Detour/compare/v1.6.0...v1.6.1) (2026-10-01)


### Bug Fixes

* regenerate PWA install icons to match the current "detour" mark ([1413eba](https://github.com/rwadada/Detour/commit/1413eba3cdcd420b66595f311636abe16b19c1a0))
* regenerate PWA install icons to match the current "detour" mark ([e4abde8](https://github.com/rwadada/Detour/commit/e4abde885480f0cad5f5cb0bcd181cf8b5ba6f0b))

## [1.6.0](https://github.com/rwadada/Detour/compare/v1.5.0...v1.6.0) (2026-09-27)


### Features

* async cert key generation, LRU-bounded caches, CA validity monitoring ([#164](https://github.com/rwadada/Detour/issues/164)) ([88f3fa2](https://github.com/rwadada/Detour/commit/88f3fa29dd867ab899cb70355a2744e6bdab49db))
* benchmark harness for the proxy hot path ([#163](https://github.com/rwadada/Detour/issues/163)) ([aca5bac](https://github.com/rwadada/Detour/commit/aca5bac7821e7865f67dc24854aa328f3d008c10))
* benchmark harness for the proxy hot path (`npm run bench`) ([0167878](https://github.com/rwadada/Detour/commit/0167878fa637903421219917abbf3beb34254518))
* cap the live backlog's total captured-body memory ([#165](https://github.com/rwadada/Detour/issues/165) Proposal A) ([a4cba03](https://github.com/rwadada/Detour/commit/a4cba03413748a7914a80273b6046a474f3cfa32))
* cap the live backlog's total captured-body memory ([#165](https://github.com/rwadada/Detour/issues/165) Proposal A) ([025cf84](https://github.com/rwadada/Detour/commit/025cf841568c316431c849e76c1a205cdb4b6c84))
* HAR timing mapping + detour record --from-har ([#167](https://github.com/rwadada/Detour/issues/167)) ([14dfe8c](https://github.com/rwadada/Detour/commit/14dfe8c734a496a911b74f3c9e8530743209c070))
* HAR timing mapping + detour record --from-har ([#167](https://github.com/rwadada/Detour/issues/167)) ([fe4b407](https://github.com/rwadada/Detour/commit/fe4b4079bb1fcec1e197bf7def95e954f29282e1))
* measure dashboard WS permessage-deflate; leave it off by default ([#165](https://github.com/rwadada/Detour/issues/165) Proposal D) ([24499db](https://github.com/rwadada/Detour/commit/24499db2d0ff69399ca1bf2203823192efca4933))
* measure dashboard WS permessage-deflate; leave it off by default ([#165](https://github.com/rwadada/Detour/issues/165) Proposal D) ([1105e20](https://github.com/rwadada/Detour/commit/1105e208e9d0b445568d91ab41d86a2250c0239a))
* require --proxy-auth credentials before the proxy serves any client ([a3abebe](https://github.com/rwadada/Detour/commit/a3abebe843aacfbaf5b2fbdca740cb27d3e53652))
* require --proxy-auth credentials before the proxy serves any client ([3f38755](https://github.com/rwadada/Detour/commit/3f38755b2f5f29d2d7ba585048d8779637b7e1c4))
* reuse upstream connections via HTTP(S) Agent keep-alive ([#162](https://github.com/rwadada/Detour/issues/162)) ([90e5e90](https://github.com/rwadada/Detour/commit/90e5e9057b5ae47b3ee4ecba08f2930f856aa998))
* reuse upstream connections via HTTP(S) Agent keep-alive ([#162](https://github.com/rwadada/Detour/issues/162)) ([8be4d4d](https://github.com/rwadada/Detour/commit/8be4d4deae05879c8ff5168492bfce702b4f10c2))
* sequential mock responses via mock.responses ([#181](https://github.com/rwadada/Detour/issues/181)) ([a9b7fee](https://github.com/rwadada/Detour/commit/a9b7fee6637ae77bd7019a7f8dca58d6a9577e2b))
* sequential mock responses via mock.responses ([#181](https://github.com/rwadada/Detour/issues/181)) ([01e3669](https://github.com/rwadada/Detour/commit/01e3669606951f62d6f1d54c668bf9028c7558ff))
* serve the dashboard over HTTPS on --lan and rate-limit login attempts ([ebe69d9](https://github.com/rwadada/Detour/commit/ebe69d9106658293941cf75a27e2398249eaaf55))
* serve the dashboard over HTTPS on --lan and rate-limit login attempts ([ee1070f](https://github.com/rwadada/Detour/commit/ee1070fa9ce53edfcda66793b2c7212fb44b88d7))
* upstream HTTP/2 with ALPN negotiation and multiplexing ([#166](https://github.com/rwadada/Detour/issues/166)) ([41ff789](https://github.com/rwadada/Detour/commit/41ff789f5ee24c56b1dc2fba4c32ab511667c376))
* upstream HTTP/2 with ALPN negotiation and multiplexing ([#166](https://github.com/rwadada/Detour/issues/166)) ([940d692](https://github.com/rwadada/Detour/commit/940d692a083f0ea72113839e05bc356a4f743d86))
* upstream TLS trust, mTLS, and certificate visibility ([#160](https://github.com/rwadada/Detour/issues/160)) ([d0c0d7d](https://github.com/rwadada/Detour/commit/d0c0d7d4c47968a902db225516407a0fa47829d3))
* upstream TLS trust, mTLS, and certificate visibility ([#160](https://github.com/rwadada/Detour/issues/160)) ([e50e280](https://github.com/rwadada/Detour/commit/e50e28030d6576dedd815bf644b2bf300fde22e5))


### Bug Fixes

* address 2nd Copilot round on [#176](https://github.com/rwadada/Detour/issues/176) - dead branch, flaky test ([de9c3dc](https://github.com/rwadada/Detour/commit/de9c3dc5bd247590d72b4305ba0a1f7a18563570))
* address Copilot review on [#176](https://github.com/rwadada/Detour/issues/176) - timing baseline and attach guard ([9336e3e](https://github.com/rwadada/Detour/commit/9336e3eb6cb34dee090809894321169feac1a6ba))
* address Copilot review on [#177](https://github.com/rwadada/Detour/issues/177) - stale doc comment, Tabs remount ([36a05c5](https://github.com/rwadada/Detour/commit/36a05c5536c77eb12dad48ce6a9a41cb58d98a5d))
* apply the RDN-join fix that got dropped during the merge conflict resolution ([3961157](https://github.com/rwadada/Detour/commit/3961157bf4e9d6ab7d0c008f5a1a12a505a1c44e))
* **bench:** dial the dashboard by hostname, and stop the gate passing a run that measured nothing ([4d7f7e4](https://github.com/rwadada/Detour/commit/4d7f7e405a3a385e788ba75b19d074788e5a4855))
* **bench:** exit on failure instead of hanging, and label the payload honestly ([ed62f8d](https://github.com/rwadada/Detour/commit/ed62f8d0afad468930e5026bb879f96ac9165920))
* **bench:** fail fast on a broken baseline, fix the --scenarios example ([620a46b](https://github.com/rwadada/Detour/commit/620a46bc09a930ea47573f157b2b793528e0ac6a))
* **bench:** isolate HOME, target the upstream's actual bind address, and validate --scenarios ([ca78149](https://github.com/rwadada/Detour/commit/ca78149b12e2457939dbe54ebd580aafb0cb4ddf))
* **bench:** reject a fractional --connections and an unknown --scenarios id ([7c1b479](https://github.com/rwadada/Detour/commit/7c1b4790a37688d66afe9faeb7166dc02e029b99))
* **bench:** reject empty --scenarios entries, name throughput by its real unit, gate bench on verify ([a0eb413](https://github.com/rwadada/Detour/commit/a0eb4131ca8be4d3406f1cee15c4b9a61877e2d6))
* **bench:** sample the proxy process asynchronously during the measured window ([716c4c8](https://github.com/rwadada/Detour/commit/716c4c8ba35ad32e8aa508401044c9b51bf06209))
* **bench:** time out a stalled request and validate scenario 7's warmup ([b06e625](https://github.com/rwadada/Detour/commit/b06e62526dd00e37ff42acbd0cd49223272a6c9a))
* bound loginFailuresByIp, clean up test listeners, tighten SAN to reachable hosts ([1b4fc8a](https://github.com/rwadada/Detour/commit/1b4fc8ab4eeb3c1a2c3bc765130e593bb3240484))
* cache each slot's own byte size instead of re-measuring the stored value (agy review) ([799e75f](https://github.com/rwadada/Detour/commit/799e75fab9ba885e7d1b8957780bc9b5828b4f46))
* capture exchange bodies as Buffer instead of base64 string ([#165](https://github.com/rwadada/Detour/issues/165) Proposal B) ([1133f12](https://github.com/rwadada/Detour/commit/1133f12881b6f50a634d845a217ae882b143f478))
* capture exchange bodies as Buffer instead of base64 string ([#165](https://github.com/rwadada/Detour/issues/165) Proposal B) ([c8efffc](https://github.com/rwadada/Detour/commit/c8efffc852f7de148d706420406dd55a72623f3a))
* clear a mock's stale statusMessage when a rewrite overrides its status ([8e45a20](https://github.com/rwadada/Detour/commit/8e45a20a0d2b4281d9b73ff23e71e81561bdda78))
* clear simulate/body/bodyFile as a group when a responses step overrides either ([27e32bd](https://github.com/rwadada/Detour/commit/27e32bd1db19a6441349d110631fded72a1ea78d))
* compute lanAddresses once per start, and never mint an empty-SAN cert ([391c0de](https://github.com/rwadada/Detour/commit/391c0de123aa81c6599d7268f39e1e3ae95bede6))
* dedupe h2 stream error listener, clean up in-flight ALPN probes ([7f1b1d5](https://github.com/rwadada/Detour/commit/7f1b1d510d2098112cf21f0507eff5587c143a29))
* delete content-length case-insensitively in breakpoint handlers ([1cc71bb](https://github.com/rwadada/Detour/commit/1cc71bb4725573c86184dc92cfdc71a9f50a525b))
* docs site's mobile sidebar never actually hid, overlapping content ([732e14c](https://github.com/rwadada/Detour/commit/732e14c8501e2dd901a1642ea629bc1d9a445dbe))
* docs site's mobile sidebar never actually hid, overlapping content ([02e3570](https://github.com/rwadada/Detour/commit/02e3570d69e8cc5e71ab8f2c6dbb1a2979186c5e))
* extend the simulate-clearing group to status/statusMessage/headers too ([3ecaae7](https://github.com/rwadada/Detour/commit/3ecaae72b3674f417263adf0c2a7beb36257eb74))
* guard runCommandUnderProxy against an empty command, make stepIcon exhaustive ([e4e942c](https://github.com/rwadada/Detour/commit/e4e942c4ec46e2d5dac5c44f9c6cef0616cfc35a))
* harden dashboard permessage-deflate against context-takeover leakage; fix jsonBodyFor off-by-one; add default-off e2e coverage ([37b5af6](https://github.com/rwadada/Detour/commit/37b5af62b15b068575a22a399d2efc08c443789e))
* harden HAR import against malformed/foreign data (agy review) ([d7ec387](https://github.com/rwadada/Detour/commit/d7ec387cd3e40b34ad5d26f8f981ee346e7bb43b))
* hedge the shared LAN warning, plug a temp-dir leak, unstale a comment ([9e2dc4b](https://github.com/rwadada/Detour/commit/9e2dc4b9158e495a38f27fdd89663bc0d7d9c190))
* idle-evict h2 sessions, merge case-variant headers, harden mux test ([295ac45](https://github.com/rwadada/Detour/commit/295ac4581efb449ac348af4d128ff348a0b46b88))
* make dashboardServer.tls.test.ts hermetic, correct README lockout claim ([2e47ce2](https://github.com/rwadada/Detour/commit/2e47ce2f31f61922be622d95cf0607d829a4f73a))
* point three stale doc-comment references at their post-[#168](https://github.com/rwadada/Detour/issues/168) locations ([99865bb](https://github.com/rwadada/Detour/commit/99865bbb13c3243eda9e1d4364e5a9a0d5d31046))
* restore the console.log spy, and stop the LAN warning contradicting itself ([9e2ff61](https://github.com/rwadada/Detour/commit/9e2ff6176783afa25417fc166904c412003daa85))
* stop base64-encoding requestBody just to discard it in toResponsePatch ([d945314](https://github.com/rwadada/Detour/commit/d94531453e6b2657a84570a1e587a02149f8da70))
* stop double-sending the full exchange on request+response broadcasts ([#165](https://github.com/rwadada/Detour/issues/165) Proposal C) ([fea6621](https://github.com/rwadada/Detour/commit/fea6621b7256048a886d002b9c2a9ca7e4b0e4bd))
* stop double-sending the full exchange on request+response broadcasts ([#165](https://github.com/rwadada/Detour/issues/165) Proposal C) ([0f9563f](https://github.com/rwadada/Detour/commit/0f9563f2da208d52aa5d2905d6bce23c959a085d))
* **test:** restore the mocked console.log in setupReport.test.ts ([e26a69b](https://github.com/rwadada/Detour/commit/e26a69bfdb304d5909e7cdbe8c800f88b08b50aa))
* validate the actual executable name in runCommandUnderProxy, not just array length ([a31ff3f](https://github.com/rwadada/Detour/commit/a31ff3f5501e3701248d0cec1fc02759731370e6))
* **web:** contain tab-strip scroll to TabsList, not the whole panel ([9089712](https://github.com/rwadada/Detour/commit/908971250c4025ca73876a74b1cadc79adf45d70))


### Performance Improvements

* async cert key generation, LRU-bounded caches, CA validity monitoring ([#164](https://github.com/rwadada/Detour/issues/164)) ([bb48f43](https://github.com/rwadada/Detour/commit/bb48f43e046bed4732233757c04aedb850386f65))

## [1.5.0](https://github.com/rwadada/Detour/compare/v1.4.0...v1.5.0) (2026-09-19)


### Features

* `detour record` / `detour serve` — traffic recording and proxy-less replay ([e43406b](https://github.com/rwadada/Detour/commit/e43406bdedbefdeb295bf6d8a5d0a7481ac74e9b))

## [1.4.0](https://github.com/rwadada/Detour/compare/v1.3.0...v1.4.0) (2026-09-18)


### Features

* `detour test` — rules.json-based communication contract tests ([77a0103](https://github.com/rwadada/Detour/commit/77a0103e74cced20e40485ee9be06e6b6ed24da2))
* **cli:** add `detour test` — rules.json-based communication contract tests ([722f24e](https://github.com/rwadada/Detour/commit/722f24e46fa47c05e8ade7f59169265f4ef23058))
* **dashboard:** extend body viewer with image/HTML/CSS/JS/XML/form/multipart rendering ([#142](https://github.com/rwadada/Detour/issues/142)) ([1cef3bd](https://github.com/rwadada/Detour/commit/1cef3bd822c3a41a49b66a62f607d8edeefdbb99))
* **history:** add opt-in SQLite persistence and a dashboard History feature ([#144](https://github.com/rwadada/Detour/issues/144)) ([77faa3d](https://github.com/rwadada/Detour/commit/77faa3d99fa74bfb44565962a7178d15d42d98b6))
* identify the local client process behind a request (macOS, issue [#147](https://github.com/rwadada/Detour/issues/147)) ([2292b37](https://github.com/rwadada/Detour/commit/2292b379931e2de91596997fe1a5611330ebaaf4))
* **proxy:** support routing through an upstream HTTP(S)/SOCKS proxy ([#145](https://github.com/rwadada/Detour/issues/145)) ([f2277e5](https://github.com/rwadada/Detour/commit/f2277e54655fc5bd9cda3f0056f114a0447eeb06))
* **rules:** apply every matching rewrite rule instead of only the first ([e7a41e3](https://github.com/rwadada/Detour/commit/e7a41e37d16d3ebd1da20ba9c833ad086daa9405))
* **rules:** warn about a rule that can never run ([b2c8523](https://github.com/rwadada/Detour/commit/b2c852391211690441c430906fc8e20023cf8976))
* timing waterfall, body viewer formats, history persistence, upstream proxy ([#140](https://github.com/rwadada/Detour/issues/140)-[#142](https://github.com/rwadada/Detour/issues/142), [#144](https://github.com/rwadada/Detour/issues/144)-[#145](https://github.com/rwadada/Detour/issues/145)) ([dff9acc](https://github.com/rwadada/Detour/commit/dff9acc9b4f59f25c80e22b762f606ed20a39f45))
* **timing:** add DNS/TCP/TLS/TTFB/transfer timing breakdown and dashboard waterfall ([#140](https://github.com/rwadada/Detour/issues/140), [#141](https://github.com/rwadada/Detour/issues/141)) ([ef4a55d](https://github.com/rwadada/Detour/commit/ef4a55d5b07835fd07e5bdcb11ffe447d6fd118c))


### Bug Fixes

* address Copilot review findings on PR [#152](https://github.com/rwadada/Detour/issues/152) ([e4ebe59](https://github.com/rwadada/Detour/commit/e4ebe59bbbb9dea4b67cb3cc02e51f8550a323b8))
* address Copilot review findings on PR [#153](https://github.com/rwadada/Detour/issues/153) ([08bb45a](https://github.com/rwadada/Detour/commit/08bb45a2c2b8b936cd5d9561cadaffd6ff8c9bfc))
* break same-millisecond ties in history pagination ([4be5649](https://github.com/rwadada/Detour/commit/4be5649c4573ca910ef1eee8d8aa89b0ff2c5e8c))
* clamp queryHistory's limit server-side ([9ab09db](https://github.com/rwadada/Detour/commit/9ab09dbe3e0fc6ca2741d135ca8e49f947b500d0))
* **clientProcessLookup:** normalize IPv4-mapped IPv6 addresses before matching ([5c065cb](https://github.com/rwadada/Detour/commit/5c065cb2f81a66b81c2d2accd3ecc0c9c08c8299))
* close historyStore on proxy bind failure, stop leaking creds in errors ([13fc0e1](https://github.com/rwadada/Detour/commit/13fc0e168b9f411bcf2787d6ffc46992c74de877))
* **detour test:** address Copilot review findings on PR [#154](https://github.com/rwadada/Detour/issues/154) ([2a32b66](https://github.com/rwadada/Detour/commit/2a32b6620dbda0cc48a7ef78ded4d4b1b42072c4))
* **detour test:** clean up temp CA dir on synchronous spawn() throw, drop leading blank line ([68c64d2](https://github.com/rwadada/Detour/commit/68c64d29e27c78c36479570316c9421b02daa565))
* **detour test:** grammatically correct PII message, clearer CA-merge error ([c5a7e8d](https://github.com/rwadada/Detour/commit/c5a7e8dd85679219f5b363496546e7dfb17ef24c))
* **detour test:** reset RegExp.lastIndex before each match, correct stale comment ([59726e3](https://github.com/rwadada/Detour/commit/59726e32b79ba975add123341001b308f3fe56a6))
* **detour test:** strip inherited NO_PROXY, wire proxy errors, cap memory use ([2448cf9](https://github.com/rwadada/Detour/commit/2448cf9ef0a20cebc4650c2087856694cea2584a))
* fail soft when history persistence write fails ([b9fcbb2](https://github.com/rwadada/Detour/commit/b9fcbb255d55779139b8e6b5676d257d87b10789))
* harden CA-merge temp file, reset lastIndex in rules matcher too ([4b67ad5](https://github.com/rwadada/Detour/commit/4b67ad58720b00b631b3b386bc04f36efc4b95ce))
* history URL search case-folding, stale image decode, lost selection ([0552a06](https://github.com/rwadada/Detour/commit/0552a06a9b49f93b57cf3cd7062946b5f15f812d))
* **matchSchema:** reject an empty string in match.method ([1c43d78](https://github.com/rwadada/Detour/commit/1c43d780960a2342eecebcf7c207c7ca44dd3b8a))
* more Copilot findings — refresh overlap, early poll start, test leak ([d01b0e6](https://github.com/rwadada/Detour/commit/d01b0e6b7c99b53f3d36fe26b7dd8974ca10a94d))
* pin upstream-proxy agents to keepAlive: false explicitly ([25ae878](https://github.com/rwadada/Detour/commit/25ae8780ca5fff820e03c6376ddc0a769f36125f))
* **proxy:** apply response rewrites to mock responses; fix rewriteContexts leak ([d4d9568](https://github.com/rwadada/Detour/commit/d4d956814b9b7804abf895a1ab937bd163405ed4))
* **proxy:** apply stacked rewrites before dispatching to a terminal rule ([2eb7298](https://github.com/rwadada/Detour/commit/2eb7298cf07069ce0ccee5c1b3abf7a70a01250a))
* **rules:** header rewrite set is case-insensitive; rewrite rules stack; warn on unreachable rules ([33ed262](https://github.com/rwadada/Detour/commit/33ed262f5d07cc968bd463177b60aeaf958732fb))
* **rules:** header rewrite's `set` now replaces an existing header case-insensitively ([6bd933f](https://github.com/rwadada/Detour/commit/6bd933fa598e977311eb9a4adb53a69edd26e749))
* **rules:** return a defensive copy from getUnreachableWarnings() ([df7a805](https://github.com/rwadada/Detour/commit/df7a805ba1df9fa0fa6fe9469e040347cc9a9be2))
* **schema:** reject urlRegexFlags without urlRegex, noPiiLeak with no patterns ([b936eb8](https://github.com/rwadada/Detour/commit/b936eb8a67338083887051fb87fe19d11ac82942))
* surface decode failures instead of hanging BodyViewer forever ([d9e9019](https://github.com/rwadada/Detour/commit/d9e90197ccc3077637b8b2a864ee1cd1c6602f17))
* **web:** default unreachableWarnings to [] and dedupe its per-row lookup ([64f7439](https://github.com/rwadada/Detour/commit/64f743964b19f84faae14f6b7360b9c669fa8c2a))

## [1.3.0](https://github.com/rwadada/Detour/compare/v1.2.0...v1.3.0) (2026-09-16)


### Features

* **dashboard:** show which rule matched directly in the request list ([e103701](https://github.com/rwadada/Detour/commit/e1037015fa0b0b37e5c7a7b9df5a7b3d823e742c))


### Bug Fixes

* **proxy:** dashboard never reflected a rewrite rule's own changes ([c4151b8](https://github.com/rwadada/Detour/commit/c4151b8552484d30e7b68efbe96dddf4b469a88e))
* **proxy:** dashboard never reflected a rewrite rule's own changes; show which rule matched in the request list ([46ceb75](https://github.com/rwadada/Detour/commit/46ceb751fa546aa6fb54d29133930a77e2ecc214))
* **review:** address Copilot findings on PR [#138](https://github.com/rwadada/Detour/issues/138) ([e554166](https://github.com/rwadada/Detour/commit/e554166bf79e39dce364433b53ecf391ac2010a2))

## [1.2.0](https://github.com/rwadada/Detour/compare/v1.1.0...v1.2.0) (2026-09-15)


### Features

* **rules-editor:** add a GUI form for the rewrite action's path rewrite ([828ea78](https://github.com/rwadada/Detour/commit/828ea786e2bb57ff81d889257e03f6dd240252e0))
* **rules-editor:** add a GUI form for the rewrite action's path rewrite ([04e370e](https://github.com/rwadada/Detour/commit/04e370e46cbd1db8fd556347938db60e5a2b85ce))


### Bug Fixes

* **rules-editor:** address Copilot review findings on Path rewrite UI ([c761795](https://github.com/rwadada/Detour/commit/c7617959e622c0fa9c617a9093e262ac39626706))

## [1.1.0](https://github.com/rwadada/Detour/compare/v1.0.1...v1.1.0) (2026-09-15)


### Features

* **rewrite:** allow rewrite rules to rewrite the request path ([05e0c6d](https://github.com/rwadada/Detour/commit/05e0c6d21d41e056b12bcc7a041f7a227e19cfc6))
* **rewrite:** allow rewrite rules to rewrite the request path ([0dc6513](https://github.com/rwadada/Detour/commit/0dc6513d602f8a2137b1086c548dc1594861a51f))


### Bug Fixes

* **rules:** require path.set to be a bare pathname, and cover path rewrite wiring ([0b7a48a](https://github.com/rwadada/Detour/commit/0b7a48a20a9745069a106b23d5729f3cce954d8d))
* **rules:** validate rewrite regex flags and reject a query string in path.set ([b81b471](https://github.com/rwadada/Detour/commit/b81b47105908423359d219c6d1905e436a774975))

## [1.0.1](https://github.com/rwadada/Detour/compare/v1.0.0...v1.0.1) (2026-09-13)


### Bug Fixes

* **rules-editor:** JSON editors silently stopped scrolling/handling cursor keys past ~10 lines ([8eeff38](https://github.com/rwadada/Detour/commit/8eeff388bfffc6c846ae93d1d8a03f45c5807b49))
* **rules-editor:** JSON editors silently stopped scrolling/handling cursor keys past ~10 lines ([4f40849](https://github.com/rwadada/Detour/commit/4f4084945eb3542d19ff86241b83a50723f78a85))

## [1.0.0](https://github.com/rwadada/Detour/compare/v0.3.0...v1.0.0) (2026-09-13)


### Features

* **dashboard:** decode gRPC message bodies given a --proto schema ([49c177b](https://github.com/rwadada/Detour/commit/49c177be28dd02f76bacb8636f93f4ce48f1c4cb))
* **dashboard:** decode gRPC message bodies given a --proto schema ([fa75a80](https://github.com/rwadada/Detour/commit/fa75a803a9b451808d421ac703a3ec1d974579eb))


### Bug Fixes

* address Copilot findings on test cleanup and gRPC prop wiring ([3c94450](https://github.com/rwadada/Detour/commit/3c944506ffe1bde3b57c2301beda7d2b04919935))
* **dashboard:** address Copilot review findings on gRPC decoding ([f4383cb](https://github.com/rwadada/Detour/commit/f4383cb48f68751652436e34b051dd6f546c82e2))
* **dashboard:** surface gRPC-Web trailer frames instead of dropping them ([1afa1c9](https://github.com/rwadada/Detour/commit/1afa1c90a99b5f5a3725b0f36e9caad5eea4e1e4))
* **rules-editor:** clicking the Mock body editor was focusing the body-source dropdown instead ([f77518d](https://github.com/rwadada/Detour/commit/f77518dca4ae716dacb2eff7aed14fe43847d7fe))
* **rules-editor:** restore a label on the Mock body value editor/input ([3a21074](https://github.com/rwadada/Detour/commit/3a210741926f1af6113dd63d375b1e8721ab0452))


### Miscellaneous Chores

* release this as v1.0.0 ([98822e3](https://github.com/rwadada/Detour/commit/98822e348815761e3f7bca690ee261cdca2aa9ef))

## [0.3.0](https://github.com/rwadada/Detour/compare/v0.2.2...v0.3.0) (2026-09-13)


### Features

* **rules-editor:** syntax-highlighted JSON editor for body fields ([89e6f5c](https://github.com/rwadada/Detour/commit/89e6f5cf79db72afbc5cab58a62397b45d6f1d67))
* **rules-editor:** syntax-highlighted JSON editor for body fields ([d35bf5b](https://github.com/rwadada/Detour/commit/d35bf5b1c16813d74cd5a08ed6406985be3bba63))

## [0.2.2](https://github.com/rwadada/Detour/compare/v0.2.1...v0.2.2) (2026-09-13)


### Bug Fixes

* let switching a Rule Profile provision a rules file if none exists yet ([bfa63f7](https://github.com/rwadada/Detour/commit/bfa63f782f4a8f9385482b94229690131fa048ac))
* let switching a Rule Profile provision a rules file if none exists yet ([ee74d6e](https://github.com/rwadada/Detour/commit/ee74d6e4d00932acc86be253a4392eca972a0ebb))

## [0.2.1](https://github.com/rwadada/Detour/compare/v0.2.0...v0.2.1) (2026-09-12)


### Bug Fixes

* address Copilot review on [#118](https://github.com/rwadada/Detour/issues/118) — knownHosts leak and body-decode flicker ([94381a4](https://github.com/rwadada/Detour/commit/94381a49173935725ae006e2ef9778668b5e51c5))
* address Copilot review on PR [#114](https://github.com/rwadada/Detour/issues/114) ([960fd47](https://github.com/rwadada/Detour/commit/960fd47637881133ab6c2c6ca5f296bce0a7f12e))
* address remaining Copilot review on PR [#114](https://github.com/rwadada/Detour/issues/114) ([d7b8847](https://github.com/rwadada/Detour/commit/d7b88473a5aa0fe762266b9436947414a17d3772))
* chain sed/git commit failures into fail_and_correct_note too ([99bebf6](https://github.com/rwadada/Detour/commit/99bebf6a01362c17a0c0a011d04352da6bbf31a2))
* keep newly-arriving host groups collapsed after Collapse all ([80ca2b0](https://github.com/rwadada/Detour/commit/80ca2b014be6862eb4be7e4cca74bea72c5fceae)), closes [#117](https://github.com/rwadada/Detour/issues/117)
* keep the new-profile form open with its input after a failed create ([a0bdc39](https://github.com/rwadada/Detour/commit/a0bdc39f4b688ab3af4ed91a52765b5f9037c834)), closes [#116](https://github.com/rwadada/Detour/issues/116)
* never reject decodeCapturedBodyAsync; pick the outermost Content-Encoding ([b356ed2](https://github.com/rwadada/Detour/commit/b356ed217208dcd9ce471e4a3051dad0014f1f7b))
* pin GH_REPO so failure-path note correction targets the right repo ([5e6c339](https://github.com/rwadada/Detour/commit/5e6c33944335a0567966bc77ac17963caeb4e729))
* stop the docs site's version badge from going stale too ([1ce4e2a](https://github.com/rwadada/Detour/commit/1ce4e2a1cd5fc4555b6738e8f5e56cb6c2443429))
* transparently decompress gzip/deflate/br bodies before display ([08c3589](https://github.com/rwadada/Detour/commit/08c358951cf7f19068af621889f71a222a2b59e4)), closes [#115](https://github.com/rwadada/Detour/issues/115)
* write the idempotency marker on the gh release create path too ([1e85055](https://github.com/rwadada/Detour/commit/1e85055d6fc5ad7bdaa62417cc874181ba7bd324))

## [0.2.0](https://github.com/rwadada/Detour/compare/v0.1.13...v0.2.0) (2026-09-09)


### Features

* add expand all / collapse all to Group by host ([5047f41](https://github.com/rwadada/Detour/commit/5047f41abec01f5fe3cd3c02e7a06cf5d3ab35d7))
* Android Wi-Fi/mobile-data diagnostic, multi-device picker for setup ([de5c026](https://github.com/rwadada/Detour/commit/de5c026e6344d7ab743e0bcdb7a09fbc92653d1f))
* Android Wi-Fi/モバイルデータ診断と複数デバイス選択機能 ([afa8b4a](https://github.com/rwadada/Detour/commit/afa8b4a6d51d541e46b70c8fee06635c0c0c6b13))
* automate releases with release-please, add CHANGELOG.md ([9aa83b7](https://github.com/rwadada/Detour/commit/9aa83b757d313f457a2117545ef8ef7e92f56273))
* automate releases with release-please, add CHANGELOG.md ([33930c6](https://github.com/rwadada/Detour/commit/33930c68ff0e163b77a167e749afcb9383e42746))
* copy request/response headers and body independently (issue [#67](https://github.com/rwadada/Detour/issues/67)) ([2a5dafa](https://github.com/rwadada/Detour/commit/2a5dafa61fe90a515ae1739baa1289e338102f40))
* create a Rule directly from a captured exchange ([ce4b815](https://github.com/rwadada/Detour/commit/ce4b81588367118b155309e5b92950f7b3eea58a))
* create a Rule directly from a captured exchange ([8e0b702](https://github.com/rwadada/Detour/commit/8e0b70250e584efbd259912982e17cd3a48d42e4))
* detour setup/doctor/cleanup for issue [#65](https://github.com/rwadada/Detour/issues/65) ([af9bc39](https://github.com/rwadada/Detour/commit/af9bc390e18922df6a2f5faa4771ff108efae510))
* detour setup/doctor/cleanup for proxy config simplification ([#65](https://github.com/rwadada/Detour/issues/65)) ([cda0ad5](https://github.com/rwadada/Detour/commit/cda0ad52397c9585d8fc4f2604e5ff96cb540a2f))
* expand all / collapse all for Group by host ([38143bb](https://github.com/rwadada/Detour/commit/38143bb863d30c1c4c366cbae4657a56864e1835))
* LAN access URL display + optional dashboard password (issue [#66](https://github.com/rwadada/Detour/issues/66)) ([9a93b00](https://github.com/rwadada/Detour/commit/9a93b00a01206ffc3a6fda7f3461218452fe1272))
* make Group by host's group headers actually collapsible ([799ab0a](https://github.com/rwadada/Detour/commit/799ab0a974c0dfa67b0e77794c06cd422288a586))
* make Group by host's group headers actually collapsible ([9b9d3e8](https://github.com/rwadada/Detour/commit/9b9d3e8a0a1834f67f68ae4ea21ecef4b01d1fe3))
* proxy always binds to every network interface; --lan/lanAccess now gates the dashboard only ([2af6cd9](https://github.com/rwadada/Detour/commit/2af6cd97a31bc3050ee880c11cb18f217883ace6))
* show a passthrough tunnel's destination in the dashboard ([d03eb40](https://github.com/rwadada/Detour/commit/d03eb40728910f5e948444f8365f1fd568fc9a37))
* show a passthrough tunnel's destination in the dashboard ([1c7cf45](https://github.com/rwadada/Detour/commit/1c7cf455091697c062d071bd31e354360b0a532e))
* show LAN access URLs on the dashboard, add optional dashboard password (issue [#66](https://github.com/rwadada/Detour/issues/66)) ([02731fa](https://github.com/rwadada/Detour/commit/02731fa492ee49ddc6cdd01b502ef38ae3dc3bba))
* switch/create Rules Profiles through one dropdown instead of a list ([baa7d13](https://github.com/rwadada/Detour/commit/baa7d13750dd601117e457436130d8ee6765108e))
* switch/create Rules Profiles through one dropdown instead of a list ([703842c](https://github.com/rwadada/Detour/commit/703842c04ce2e73377808644ede0d1c69ef1ddd4))
* track and show which Rules Profile is currently active ([a97a465](https://github.com/rwadada/Detour/commit/a97a4654f9831abb3a9393e72bc66dd5ae4e3feb))
* track and show which Rules Profile is currently active ([8c446b6](https://github.com/rwadada/Detour/commit/8c446b6690d855324c0ddbf82abf8905e1b33b75))
* プロキシを常時LAN公開に、--lan/lanAccessはダッシュボード専用に ([ac1afc5](https://github.com/rwadada/Detour/commit/ac1afc5076bdbc726eb3038f504c385d4fb624cf))


### Bug Fixes

* 10th review round — surface login verification errors, guard copyToClipboard for non-DOM runtimes ([a576a11](https://github.com/rwadada/Detour/commit/a576a11e4559308a4c101a36dbe89feac694f455))
* 4th review round — banner crash, hex validation, a11y label ([8d68966](https://github.com/rwadada/Detour/commit/8d6896661686b05b0a5fd1ea259733a43ca87932))
* 5th/6th review rounds — lazy copy text, LAN key dedup, WebSocket.OPEN ([d06cf2f](https://github.com/rwadada/Detour/commit/d06cf2f125f9afcc9f81815e9873f60395960e7e))
* 7th review round — race between concurrent login frames ([73076da](https://github.com/rwadada/Detour/commit/73076da655e39a7960af61e7b4c9fdc493b650f4))
* 8th review round — copy hook robustness, AuthGate dialog semantics ([cc64597](https://github.com/rwadada/Detour/commit/cc64597eae066512c752b8857027224e64ebdbd5))
* 9th review round — validate full dashboardPasswordHash shape on config read ([69dde92](https://github.com/rwadada/Detour/commit/69dde92e943139d73e9e829cab86ed8c6457fc3c))
* add aria-label to the expand/collapse-all icon buttons ([0b8feb1](https://github.com/rwadada/Detour/commit/0b8feb1c187f0be4c06d3bfef99de8f679fabab4))
* address code review findings on the dashboard password gate ([72b72b9](https://github.com/rwadada/Detour/commit/72b72b92814627d5cd5449fdb16516ee25797c62))
* address Copilot review — cancel the previous confirmation timer ([51edb53](https://github.com/rwadada/Detour/commit/51edb53db1e8fe7c5b732cf2ebad23442168fa80))
* address Copilot review — confirm success only once the server confirms it ([76db989](https://github.com/rwadada/Detour/commit/76db9895b5af3e4cc02abbc90b528d84a0ef675d))
* address Copilot review — explicit accessible name and type on CopyIconButton ([93deacb](https://github.com/rwadada/Detour/commit/93deacbfdc89847356d2489cf7ac102ff6e40f25))
* address Copilot review — guard "save active" when rulesFile disappears ([8c907b9](https://github.com/rwadada/Detour/commit/8c907b94eb749b5068720250edaf1c88d4d47996))
* address Copilot review — HTML metadata, TOC deep-linking, clipboard ([cf6cfc9](https://github.com/rwadada/Detour/commit/cf6cfc9b486694e9cf9f39bbcc3b0f865b794050))
* address Copilot review — LAN wording, gitignore comment accuracy ([e214b87](https://github.com/rwadada/Detour/commit/e214b870ccbc119d93c177778e80b91453d6a0b5))
* address Copilot review — passthrough status rendering everywhere ([551a3bc](https://github.com/rwadada/Detour/commit/551a3bc2dde5a84e054d51ec3e032ec513373499))
* address Copilot review — readonly collapsedHosts, aria-expanded ([41783d5](https://github.com/rwadada/Detour/commit/41783d515eea644346e00faab243926422702dec))
* address Copilot review — retry invalid picker input, skip diagnostics when non-interactive ([b3442f6](https://github.com/rwadada/Detour/commit/b3442f69271b1ef999f8742334346dce7ecc7dd2))
* address Copilot review — test stability, and surface swallowed write failures ([0ce0d4a](https://github.com/rwadada/Detour/commit/0ce0d4abdb76f4dad4130b1b48f1008253263e3e))
* address Copilot review follow-up on PR [#104](https://github.com/rwadada/Detour/issues/104) (certAuthority generation path) ([ddfcddb](https://github.com/rwadada/Detour/commit/ddfcddbb2d7e7ae02308f788ec028251c8d83b97))
* address Copilot review on PR [#100](https://github.com/rwadada/Detour/issues/100) ([f86114e](https://github.com/rwadada/Detour/commit/f86114e4e932683806e7459aae7c720d92b78331))
* address Copilot review on PR [#101](https://github.com/rwadada/Detour/issues/101) ([d66ea27](https://github.com/rwadada/Detour/commit/d66ea27e0a3fadd24ca483aae457e28560663f31))
* address Copilot review on PR [#102](https://github.com/rwadada/Detour/issues/102) ([eafc212](https://github.com/rwadada/Detour/commit/eafc212f781499811bef2a893706f3e8ed3fb65e))
* address Copilot review on PR [#103](https://github.com/rwadada/Detour/issues/103) ([f3f5af6](https://github.com/rwadada/Detour/commit/f3f5af62387f29027c47d55197c71a88e6ee7fe2))
* address Copilot review on PR [#104](https://github.com/rwadada/Detour/issues/104) ([ca58ae5](https://github.com/rwadada/Detour/commit/ca58ae54a7756599539f60907cf80285ca1565f8))
* address Copilot review on PR [#106](https://github.com/rwadada/Detour/issues/106) ([e8ab24b](https://github.com/rwadada/Detour/commit/e8ab24bf3fb2a585c84d0eaafa1edd527e721987))
* address Copilot review on PR [#107](https://github.com/rwadada/Detour/issues/107) ([6880ba8](https://github.com/rwadada/Detour/commit/6880ba88acce3b7602d174dfd939063a48dab046))
* address Copilot review on PR [#109](https://github.com/rwadada/Detour/issues/109) ([010bd32](https://github.com/rwadada/Detour/commit/010bd329078b5cfe53d39f6598abec23cace8ab1))
* address Copilot review round 2 — reset create form on popover dismiss ([4aada13](https://github.com/rwadada/Detour/commit/4aada13f03b1cc62120e41c9b969f4f71dc08991))
* address Copilot review round 3 — derive source instead of an effect ([e1a079d](https://github.com/rwadada/Detour/commit/e1a079d662a0e0e985fea705d54e5db52b6e3e09))
* address Copilot review round 4 — exit create mode on profile apply ([1334782](https://github.com/rwadada/Detour/commit/1334782d2d341b27bca890b97c6a2e5d27881848))
* address Copilot review round 4 — pending survives popover close, unmount cleanup ([8e13032](https://github.com/rwadada/Detour/commit/8e13032b3659ba08b98a9d602a22d4fc61e8ad38))
* address Copilot review round 5 — don't discard create form on a declined confirm ([2c44026](https://github.com/rwadada/Detour/commit/2c44026164b39367afbe5afb3af0c95c771b85cd))
* address Copilot review round 5 — stale lastError, no-op re-apply ([65305b0](https://github.com/rwadada/Detour/commit/65305b09e1c9a770e66aa7ccd01c958117174731))
* address Copilot review round 6 — timestamp-correlate lastError to pending ([c61f351](https://github.com/rwadada/Detour/commit/c61f351dec92e7148bdc1be16103d848fcc24356))
* address Copilot review round 7 — require a genuinely post-dispatch update ([1fb75c7](https://github.com/rwadada/Detour/commit/1fb75c7d1a68d927109f86df190e95a2649450ea))
* address fifth Copilot review round on PR [#102](https://github.com/rwadada/Detour/issues/102) (doc accuracy) ([8e4435a](https://github.com/rwadada/Detour/commit/8e4435aaa69d9b7aa09cf797b18ebfc405d65bed))
* address fourth Copilot review — third proxyValueMatches outcome, tidy nested ternary ([1613ee9](https://github.com/rwadada/Detour/commit/1613ee9b778da2124051e5cb277c45f47be2e16d))
* address fourth Copilot review round on PR [#100](https://github.com/rwadada/Detour/issues/100) ([27d88ae](https://github.com/rwadada/Detour/commit/27d88ae1ce74c27559e73dbf87e86cc9cf7683d0))
* address fourth Copilot review round on PR [#102](https://github.com/rwadada/Detour/issues/102) ([a059879](https://github.com/rwadada/Detour/commit/a059879ea782a28b16a6439a44a736df77815a8a))
* address round-2 Copilot review — LAN wording, DETOUR_READY, link style ([d8a9e9a](https://github.com/rwadada/Detour/commit/d8a9e9a2265b4c621d01b2dbc2841fc22eb22665))
* address round-3 Copilot review — scrollspy init order ([01383ed](https://github.com/rwadada/Detour/commit/01383ed0939b2ac844e43f894fe3da0a60ccbb39))
* address round-6 Copilot review — mobile nav ARIA state, font preconnect ([c06f033](https://github.com/rwadada/Detour/commit/c06f0330978130d0b94bf8de54a6f43289a3eeec))
* address second Copilot review — fix mid-prompt hang, inaccurate wording ([3119d1f](https://github.com/rwadada/Detour/commit/3119d1f5cdeab5b3aa2cbf725d50693a25d21e42))
* address second Copilot review round on PR [#100](https://github.com/rwadada/Detour/issues/100) ([e2767e0](https://github.com/rwadada/Detour/commit/e2767e06d08e14e74d533b6f891b94e9b87dfde9))
* address second Copilot review round on PR [#102](https://github.com/rwadada/Detour/issues/102) ([17aaba0](https://github.com/rwadada/Detour/commit/17aaba0609b921c9b40abf0d5e7bb26d9dcad9a9))
* address second Copilot review round on PR [#103](https://github.com/rwadada/Detour/issues/103) ([457e759](https://github.com/rwadada/Detour/commit/457e7593c67640ce638b23a00afa175ca410b3cd))
* address second Copilot review round on PR [#106](https://github.com/rwadada/Detour/issues/106) ([f4302e9](https://github.com/rwadada/Detour/commit/f4302e962e1e828d005d1ac2b1e0b157dfcf715f))
* address second Copilot review round on PR [#107](https://github.com/rwadada/Detour/issues/107) ([6c2ea3f](https://github.com/rwadada/Detour/commit/6c2ea3f92948d2af11076c95ab8eab69777893c2))
* address third Copilot review — check stdout too, fix misleading wording ([92f547b](https://github.com/rwadada/Detour/commit/92f547b568a0661c7b60f0f0adbbd788af3573b6))
* address third Copilot review round on PR [#100](https://github.com/rwadada/Detour/issues/100) ([4000019](https://github.com/rwadada/Detour/commit/40000195f959d540c1af0a3f4f2b395a205c0f77))
* address third Copilot review round on PR [#102](https://github.com/rwadada/Detour/issues/102) ([54690dd](https://github.com/rwadada/Detour/commit/54690dd2a633b50791e06681e1adc4c4609565af))
* address third Copilot review round on PR [#104](https://github.com/rwadada/Detour/issues/104) ([58a4634](https://github.com/rwadada/Detour/commit/58a463493d89681354cb22c87757ed5b5bcc5e93))
* address third Copilot review round on PR [#106](https://github.com/rwadada/Detour/issues/106) (error message accuracy) ([ffb6633](https://github.com/rwadada/Detour/commit/ffb66339467cbb58948d4e89e46b82180bf20919))
* address third Copilot review round on PR [#107](https://github.com/rwadada/Detour/issues/107) ([0652ac1](https://github.com/rwadada/Detour/commit/0652ac193b30087ff7601380d95aece09633195b))
* Android証明書配布の視認性向上とsetup/doctorのノイズ・安全性修正 ([126e5ee](https://github.com/rwadada/Detour/commit/126e5ee7ad66bedcc053fc1376103c57334b180d))
* apply biome formatting to installProcessCrashGuards ([8f3b4c9](https://github.com/rwadada/Detour/commit/8f3b4c9680fa92acde763570914f80f8d54a6b3f))
* avoid illegal DER padding in CertAuthority's serial numbers ([1f1c911](https://github.com/rwadada/Detour/commit/1f1c9117a6756599bb56c9c51bf85f224e561a60))
* avoid illegal DER padding in CertAuthority's serial numbers ([5c53f73](https://github.com/rwadada/Detour/commit/5c53f73a1f8351827d75eb29da8f44074a3b4e7e))
* CI formatting, and back-compat fallback for lanInfo's new dashboardOnLan ([5007984](https://github.com/rwadada/Detour/commit/50079844279d4f0cca9c9b02f601904e6e01554a))
* CI formatting, and swallow MediaStore rescan failures for real ([a7de27f](https://github.com/rwadada/Detour/commit/a7de27fcca58a74665b5934008140a9582481591))
* CI type error — useRef requires an explicit initial value ([6ed8a16](https://github.com/rwadada/Detour/commit/6ed8a16a339bd383f4d0e57908d956a089a82e3f))
* cleanup no longer prints cert-trust instructions ([d40c5a9](https://github.com/rwadada/Detour/commit/d40c5a9b0ae433806272e3abce8ca2b92b9084a5))
* clear stop-state file on the no-implementation-change path too ([32b7a2e](https://github.com/rwadada/Detour/commit/32b7a2e331dd6e195b899b0e2ce80d9db0915c28))
* clear useCopyToClipboard's timer on unmount (3rd review round) ([b5d8e38](https://github.com/rwadada/Detour/commit/b5d8e38e10071ba9e49915851821b89a80d272fb))
* close coverage gaps found by an exhaustive audit against source ([8963b89](https://github.com/rwadada/Detour/commit/8963b8921b86cf0c09a9d3a4bb082d37aeb7ec6a))
* correct package.json license metadata to Apache-2.0 ([57fa54b](https://github.com/rwadada/Detour/commit/57fa54be56b7652e5927a68f3795e7ae6fe2a647))
* correct package.json license metadata to Apache-2.0 ([3276cb5](https://github.com/rwadada/Detour/commit/3276cb51fc42ad3822bcc9cc7c5542f005006fe5))
* dashboardPasswordSet consistency + copy-button timer race (2nd review round) ([9e6f4a4](https://github.com/rwadada/Detour/commit/9e6f4a4d0efcbee0c060aa1bb04bd6a065ce7583))
* derive dashboardOnLan from host === '0.0.0.0', not != 'localhost' ([bd3c6c4](https://github.com/rwadada/Detour/commit/bd3c6c4c884515dbccd27febffb432ff3786e259))
* distinguish RULES_WRITE_ERROR from RULE_PROFILE_ERROR when resolving a pending save (PR [#109](https://github.com/rwadada/Detour/issues/109) review) ([1971e96](https://github.com/rwadada/Detour/commit/1971e96552c004b2b8a8483ce43e1bec85045e1c))
* doctor checks both HTTP+HTTPS proxy; iOS Simulator no longer needs a LAN IP ([4942944](https://github.com/rwadada/Detour/commit/49429443632f5402c0d9d83674a283b30404f814))
* doctor exits non-zero with no CA cert generated; fix stale doc comment ([e8f29d9](https://github.com/rwadada/Detour/commit/e8f29d99d7d83dfdb86c3d6917839dac7efad4b8))
* doctor summary line no longer masks a skipped check as "just needs a look" ([f48648b](https://github.com/rwadada/Detour/commit/f48648b33f11c393142b2d21629e53696101c4fa))
* don't let an already-destroyed HTTP/2 stream crash the whole proxy ([1427f47](https://github.com/rwadada/Detour/commit/1427f47218285cf622d630946a0fde627a1b6d97))
* drop stale content-length for HTTP/2 clients on modified response bodies ([e8c8e56](https://github.com/rwadada/Detour/commit/e8c8e5646fb7969f71ce75eaa5e5269bd801833f)), closes [#93](https://github.com/rwadada/Detour/issues/93)
* enforce Origin/Host allowlist on dashboard WebSocket (CSWSH, issue [#92](https://github.com/rwadada/Detour/issues/92)) ([e80e55c](https://github.com/rwadada/Detour/commit/e80e55c1b5b92b8b9ffe859d30af5f03a4d95869))
* enforce Origin/Host allowlist on dashboard WebSocket (CSWSH, issue [#92](https://github.com/rwadada/Detour/issues/92)) ([c9470e5](https://github.com/rwadada/Detour/commit/c9470e5965a43e7793957efcb4929f2b6db6d08c))
* force serial number's first byte non-zero, not just high-bit-clear ([3f83143](https://github.com/rwadada/Detour/commit/3f83143f472e66863312180ec2185e87fcadf7b1))
* guard against unset/empty CLAUDE_PROJECT_DIR in stop hooks ([92cceee](https://github.com/rwadada/Detour/commit/92cceee6899a843e85c9fe68d905fa0147a4d657))
* guard Stop hooks against unset/empty CLAUDE_PROJECT_DIR ([35772d7](https://github.com/rwadada/Detour/commit/35772d78a224c202b3a03d54112a492f9d02e9cb))
* HTTP/2 clients get stale content-length on modified response bodies (issue [#93](https://github.com/rwadada/Detour/issues/93)) ([1558ecc](https://github.com/rwadada/Detour/commit/1558ecc926589639bef4399afbaecf33670e297f))
* HTTP/2ストリーム破棄後の書き込みでプロキシプロセス全体がクラッシュする問題を修正 ([6684bfa](https://github.com/rwadada/Detour/commit/6684bfa3b3aa39d5a0739ebdbcaff9ae05a5ed38))
* isWifiActiveNetwork no longer treats VPN/Ethernet as mobile data ([bd48cce](https://github.com/rwadada/Detour/commit/bd48cce81e068d1c25f6171ac653561ab689d7ce))
* keep hooks silent on malformed/empty JSON and truncate failures ([af4532c](https://github.com/rwadada/Detour/commit/af4532c4e7f7e71063f62afe7b0847d7f5d12870))
* log-table Method column width, route host:port validation, stuck-pending route errors ([cd5afab](https://github.com/rwadada/Detour/commit/cd5afab499e39629389f79bc581592ea2a185a8f))
* log-table Method column width, route host:port validation, stuck-pending route errors ([a0a8264](https://github.com/rwadada/Detour/commit/a0a8264abc0a7249340b8e303fafdaa137e39fea))
* match subjectAltName loosely instead of an exact substring ([21402bf](https://github.com/rwadada/Detour/commit/21402bf392cd94074e68f2a15d7cc8b8ac6aaa0e))
* nodeCertPairingServer.start() rejects instead of throwing synchronously ([ef29f16](https://github.com/rwadada/Detour/commit/ef29f16add8aad79ac377fdc49bc499f88a71eb0))
* only run npm run verify on Stop when implementation files changed ([bf6d8cb](https://github.com/rwadada/Detour/commit/bf6d8cbc78e701c08ee45d17ecc4bbbdbf83c9c6))
* only run npm run verify on Stop when implementation files changed ([5107d28](https://github.com/rwadada/Detour/commit/5107d28f61b1ac5d5bee0cb8daf0de06f8f62d38))
* prevent unauthenticated URI decode crash in dashboard static server ([2bfa7f8](https://github.com/rwadada/Detour/commit/2bfa7f8273a2aa4a1ee6c2d666923286ab371cbd))
* prevent unauthenticated URI decode crash in dashboard static server ([ce989fa](https://github.com/rwadada/Detour/commit/ce989faa479cacfbaf0ce3bb6b2dacbb860b067a)), closes [#94](https://github.com/rwadada/Detour/issues/94)
* push Android CA cert into a Detour subfolder, not bare Downloads ([a10b944](https://github.com/rwadada/Detour/commit/a10b9441740550adb547c41dc19e540f837763b6))
* reject --host values with a colon (IPv6 literal or accidental host:port) ([76fdaeb](https://github.com/rwadada/Detour/commit/76fdaeb08fcc5f9a6fb914c5fede9055e207af78))
* reject 0.0.0.0/whole 127.0.0.0/8; mode-specific wrong-host message ([2704e31](https://github.com/rwadada/Detour/commit/2704e3185cfa5c8c14c10634ec1877981b76f8c1))
* reject any bracket character in route action.host, not just a matched pair (PR [#109](https://github.com/rwadada/Detour/issues/109) review) ([9c25048](https://github.com/rwadada/Detour/commit/9c250488d07e600debd8855b291f556215468dce))
* reject bracketed IPv6 hosts in route actions entirely (PR [#109](https://github.com/rwadada/Detour/issues/109) review) ([d9de52a](https://github.com/rwadada/Detour/commit/d9de52a7ce9d89d1f0c89c46d2859c2d4ac5fca3))
* reject loopback --host in adb path/doctor too; cleanup gets its own proxy wording ([da4b748](https://github.com/rwadada/Detour/commit/da4b7481421fb971c70ea75760d9a10795bbf725))
* reject session_id with unsafe characters before using it in a path ([c7d52aa](https://github.com/rwadada/Detour/commit/c7d52aa1aae51b8ebc946a93f78156935ca5812f))
* remove deprecated baseUrl from web/tsconfig.app.json ([923a006](https://github.com/rwadada/Detour/commit/923a006ee18fe777d8b97af755a1763bb6eec0c4))
* remove deprecated baseUrl from web/tsconfig.app.json ([2efc5e7](https://github.com/rwadada/Detour/commit/2efc5e7ed9b22caee40fe76f0bee3aee315b7288))
* remove duplicate applyWithDirtyGuard call left over from round 5's edit ([ad2d986](https://github.com/rwadada/Detour/commit/ad2d9864e2b70bd330452ef0daf265ad94f9d3a4))
* rename moduleResolution "Node" to its current name "Node10" ([953b872](https://github.com/rwadada/Detour/commit/953b872d59e1d6a5489539efbd585df89f8998a4))
* rename tsconfig moduleResolution "Node" to "Node10" ([32d39be](https://github.com/rwadada/Detour/commit/32d39be38a997721b4dcada0fa0c659a8f7782e5))
* repair the init crash that disabled most of the page's JS ([c14bd05](https://github.com/rwadada/Detour/commit/c14bd056b387f8d53f71198adb31df748487b036))
* restrict permissions on CA private key and config.json ([#96](https://github.com/rwadada/Detour/issues/96)) ([e14a11f](https://github.com/rwadada/Detour/commit/e14a11faa8f408f69a061770e1d55efa3194c89b))
* restrict permissions on CA private key and config.json ([#96](https://github.com/rwadada/Detour/issues/96)) ([f147d50](https://github.com/rwadada/Detour/commit/f147d50ff00769f1aab5a9ef5589dc8140357f50))
* restrict script.path/mock.bodyFile to rules.json's directory (issue [#98](https://github.com/rwadada/Detour/issues/98)) ([68b7965](https://github.com/rwadada/Detour/commit/68b7965769820acbe8986a73ff0f2e8db790d309))
* restrict script.path/mock.bodyFile to rules.json's directory (issue [#98](https://github.com/rwadada/Detour/issues/98)) ([ddb5c37](https://github.com/rwadada/Detour/commit/ddb5c37eed80640a95eb669ef066c541e55fe988))
* rules validate now catches urlRegex/urlRegexFlags that would fail detour start ([e339cb9](https://github.com/rwadada/Detour/commit/e339cb9ab8b597a4c5a87ffe2fcdfd6e7a40d9f3))
* set type="button" on the expand/collapse-all buttons ([156b68e](https://github.com/rwadada/Detour/commit/156b68eb667fe9c3cb4a471e1870a9868aeec229))
* setup no longer acts on every target at once; trim doctor/cleanup noise ([6cf7252](https://github.com/rwadada/Detour/commit/6cf725243103caec317c999218d13fc58b21bccd))
* show confirmation when a Rules Profile is applied/created/saved ([9d066cc](https://github.com/rwadada/Detour/commit/9d066cc0631024acaa14f99b3632bfae5016730f))
* silence node10 moduleResolution deprecation with ignoreDeprecations ([5d18d3c](https://github.com/rwadada/Detour/commit/5d18d3c316884aaa1ba4da60e7ace72a61ff5eb0))
* silence node10 moduleResolution deprecation with ignoreDeprecations ([46c875a](https://github.com/rwadada/Detour/commit/46c875a4957d53e42df23526fefee7b830ad9bf9))
* stop breakpoint rules from truncating forwarded bodies at 256KB ([28dda44](https://github.com/rwadada/Detour/commit/28dda44b8f16c20314233323e593782eb86cfd9b))
* stop breakpoint rules from truncating forwarded bodies at 256KB ([2410da0](https://github.com/rwadada/Detour/commit/2410da01667f59c777aad4beda6d99ef4c1ba413)), closes [#95](https://github.com/rwadada/Detour/issues/95)
* use printf instead of echo for JSON/path handling, drop needless cat|jq ([13f20aa](https://github.com/rwadada/Detour/commit/13f20aa5b3a9cd6f28f5397e2b2a9a61e6d7ac91))
* validate urlRegex/urlRegexFlags actually compile (issue [#97](https://github.com/rwadada/Detour/issues/97)) ([1b4e322](https://github.com/rwadada/Detour/commit/1b4e32278a057323bb1df5529d169f52d7a09099))
* verify save-ack content, not just timing, in RulesEditorPanel (PR [#109](https://github.com/rwadada/Detour/issues/109) review) ([6f00715](https://github.com/rwadada/Detour/commit/6f007154320b647b4116bdeadcfa194dd8c18660))


### Performance Improvements

* compute the host list with a plain Set instead of groupExchangesByHost ([3c67de5](https://github.com/rwadada/Detour/commit/3c67de55377148f50a75bb93b7995ac955e167f4))
* don't subscribe this component to live exchanges while grouping is off ([cd7e847](https://github.com/rwadada/Detour/commit/cd7e847cd8726bad490cdf963029a44a12c7627d))
* skip the host-list computation while Group by host is off ([6f596f1](https://github.com/rwadada/Detour/commit/6f596f10e7ad57f1ecf2185957038070c44db233))

## Changelog

Entries below this point are generated automatically by
[release-please](https://github.com/googleapis/release-please) from
[Conventional Commits](https://www.conventionalcommits.org/) on `main` —
see `release-please-config.json`. Merging release-please's version-bump PR
is what cuts a release; don't hand-edit the version headers below it.

Versions prior to `0.1.13` predate this automated changelog. See the
[GitHub Releases](https://github.com/rwadada/Detour/releases) and
[tags](https://github.com/rwadada/Detour/tags) (`v0.1.0`–`v0.1.13`) for
that history.
