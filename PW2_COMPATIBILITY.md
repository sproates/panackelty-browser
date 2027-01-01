# PW2 browser acceptance

Candidate core: `b200b7fb27c6997a8e7374601fe527d6222b6175`, the merged native
streaming-pool acceptance in core #1039. Compiler seed SHA-256:
`4d1e313abca7f8a0014b996f83060b9e8cab0149509cb67d3e4694e96de64dc9`.
This is an unpublished development pair, with no package-version or website change.
The workflow pins and materialises compiler, VM and standard library together.

The browser runs the same public typed-channel implementation as native code.
No browser-specific queue, worker owner or channel adapter is introduced. Tasks
remain cooperative inside one JavaScript Web Worker. PW1's scope, capability
escape, recovery and host-service restrictions remain covered.

PW2 acceptance adds the exact two-file streaming example compiled by the WASI
compiler, verified and executed with source files absent, and byte-for-byte
comparison against the native compiler, for normal completion and an injected
transform failure. The editor accepts one source file, so
real-engine fixtures flatten the same module's namespace references. They check
64 items through two transforms and capacity-one input/result queues, empty drain,
worker failure, typed channel-task cancellation, Stop and a fresh successful run.
The normal six-item program prints `6 results; total 91`; the 64-item variant
prints `64 results; total 89440`.

The cancellation fixture checks the typed outcome but does not claim that the
receiver had already blocked. Likewise Stop can terminate compilation or execution;
it proves browser invocation retirement and restart, not queue-pressure timing.
Core #1039 owns deterministic observations of full queues, pending sends, deadline
and cancellation under pressure, allocation reclamation and bounded native timing.
Browser timings are not substituted for that baseline or a multicore claim.

Validation uses the focused public-worker runtime cases locally, followed by the
matched hosted WASI build, runtime/asset contracts, and Chromium/Firefox/WebKit
suite. Exact-head hosted results are recorded in the delivery PR. Publication
remains disabled even on main. Nested scopes and owner-aware host I/O remain
PW3/PW4; this candidate adds no such support.
