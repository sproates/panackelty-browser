# PW6 browser acceptance

Candidate core: `1e3179125028a2a166a10be73aa3766e889e71ec`, the merged public map
implementation. The pinned bundle supplies its compiler, VM and standard library
together. The seed is still encoded as v10; scoped programs use the existing v11.
No adapter capability or bytecode-format extension is needed.

Six fixtures exercise ordered map results with a captured handler, typed collected
errors, stop-on-error, aggregate report retention, refused State captures and
forwarded ancestor channel endpoints. Each runs from source and from saved bytecode
without compiler, library or source files in WASI. Chromium, Firefox and WebKit
repeat them and stop/restart a nonterminating map before a successful fresh run.
This exercises the higher-order capture support added in core #1050 as well as map.

Existing scope, channel, nested-scope, console and unsupported-host contracts remain
in the browser check. Browser workers remain cooperative tasks inside one existing
JavaScript Web Worker. Native process/filesystem support is neither advertised nor
granted by this change. Browser checks do not establish native overlap performance.

Local focused WASI and three-engine results and exact-head hosted evidence are
recorded in the PR. This is an unpublished candidate. Publication stays disabled,
including on main; no website pin, package version or public release is changed.
