# PW3 browser acceptance

Candidate core: `1abe7d628a1d1bf33963ce3ca3ced803acf71953`, the merged public
nested-scope integration in core #1043. Compiler seed SHA-256 remains
`4d1e313abca7f8a0014b996f83060b9e8cab0149509cb67d3e4694e96de64dc9`.
The workflow materialises compiler, VM and standard library from that exact
revision. No package version, release or website publication is changed.

This consumer uses the core implementation for nested continuations, shared
ancestor limits, typed capacity errors and borrowed endpoints. Tasks still run
cooperatively inside one JavaScript Web Worker. No browser-specific scheduler,
channel implementation, host grant or bytecode format is introduced.

The exact two-file nested pipeline compiles in WASI and native code to identical
v11 bytes, for both normal completion and a transform failure. WASI verifies and
executes those bytes without source files present. Runtime fixtures compare
native and WASI results for streaming, empty input, nested capacity rejection,
reply-channel/scope recycling under tight limits and cancellation that preserves
committed ancestor messages. The editor fixtures flatten namespace references
because it accepts one source file; the exact module pair remains independently
covered.

Chromium, Firefox and WebKit exercise the nested pipeline, typed capacity errors,
12 reply-channel/child-scope retirements, borrower cancellation, worker failure,
Stop and restart. Stop may occur during compilation or execution; it demonstrates
invocation retirement, not a specific blocked scheduler state. Core #1043 owns
the deterministic native queue/cancellation, allocation and sanitizer evidence.
Browser results do not replace bounded native timings or establish multicore or
performance acceptance. Worker host services and PW4–PW6 remain separate.

Local focused runtime/engine checks and the exact-head hosted result are recorded
in the PR. The hosted browser build retains its runtime, asset, publication-safety
and three-engine contracts; it does not run full core verification. Publication
stays disabled even on main.
