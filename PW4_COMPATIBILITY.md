# PW4 browser acceptance

Candidate core: `8cd5de3b7ee4d1f581abbca729a407e0d26673bd`.
CI materialises the compiler, VM and standard library from this exact revision.
The compiler seed and supported bytecode formats are unchanged from PW3.

Workers can write to the browser's existing bounded captured output. Filesystem,
console input, subprocesses and asynchronous sleep remain unavailable in this
adapter. Each refusal is tested before a subsequent output effect. Native worker
host grants do not enable browser host services.

Source and source-free saved-bytecode fixtures cover successful scoped output
and all four refusals. Chromium, Firefox and WebKit repeat these cases and then
run the successful output case again. Existing scope, channel, nested-worker,
Stop/restart and native/WASI bytecode contracts remain in the hosted check.
An older unsupported-service fixture now uses console input: worker output is
intentionally supported by this change.

The browser adapter supplies the new deferred-cleanup entry point without creating
filesystem state. Native core tests separately establish task-owned filesystem,
input/output and staged-resource cleanup, including cancellation and allocation
failure. Browser tests do not establish native cleanup or performance acceptance.

Local focused runtime and three-engine checks passed; exact-head hosted results
are recorded in the PR. No full core verification, release, package-version change
or website publication is included. Publication remains disabled, including on main.
