# PW1 browser acceptance

Candidate core: `db935bfb518b3144befd9526c5317a979ded3810`.
Compiler seed: `daa67fc4540e6e729c0e9ff5451fcd4e5a4cdc6e39bfda8b2720f9a81d8c4c07`.
This is an unpublished development pair. Core owns the scoped VM, seed, console
adapter and source bundle; this repository owns the WASI build and browser tests.

The builder requires a bundle declaring v10 seed encoding and v10/v11 runtime
support. The worker example emits v11. It executes the same scope/spawn/join code
as native Panackelty; no browser-specific worker owner or crawler is involved.
These tasks cooperate inside the playground's existing JavaScript Web Worker.
Stopping the playground terminates that worker and permits a fresh invocation.

The exact core example produces `42` from source and source-free saved bytecode.
Native and WASI compiler bytes agree. Tests also cover typed recovery, cancellation,
version downgrade refusal and denial of host I/O inside workers. The outer async
console API now writes to captured standard streams with the existing 16 KiB
message limit; the browser's aggregate output cap remains enforced.

Local runtime/asset/publication contracts pass: 33 tests, including all 145 VM
fixtures and existing example/native comparisons. The public-worker real-engine
case passes in Chromium, Firefox and WebKit. The broader 36-case browser replay
uses the same candidate; four initial failures were traced to the local preview
server returning HTTP 503 for JavaScript, and all four passed when rechecked using the repository's
standard browser-test server. Final hosted evidence is linked from the PR.

The build remains deterministic and publication remains disabled in CI, including
on main. No website pin, published browser artifact or stable toolchain is changed.
Channels, nested scopes and owner-aware host services require later worker batches.
