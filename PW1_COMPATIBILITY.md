# PW1 browser acceptance

Candidate core: `14ae8db65800eb702c2707184f96b1d848f12a39`.
Compiler seed: `49b3ba1e084cefa6889987f679ff7024bccac552293581b71f439007d924bca0`.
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

The final candidate includes the core compiler correction that rejects concrete
capability-containing scope/spawn results after inference. The WASI suite adds
public Scope and array-of-Scope escape diagnostics. Core owns the broader direct,
indirect, lifecycle and allocation matrix; the browser retains the existing source,
saved, recovery, cancellation, console and real-engine checks.

The required hosted browser job validates the matched pair with deterministic
builds, all runtime/asset contracts and Chromium/Firefox/WebKit. Its exact-head
result is linked from the delivery PR. The previous pair's passing run is retained
as history in browser #23, not substituted for this changed compiler seed.

The build remains deterministic and publication remains disabled in CI, including
on main. No website pin, published browser artifact or stable toolchain is changed.
Channels, nested scopes and owner-aware host services require later worker batches.
