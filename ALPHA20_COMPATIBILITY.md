# Alpha.20 browser compatibility

This prepares browser 0.6.0 against core
`4ed17f6ef7d281099b6717c892cde40a910e3c3a`, the accepted alpha.20 candidate.
It does not publish a browser artifact or change the website's 0.5.0/alpha.17 pin.

## Adapter boundary

The native VM's private failure-report implementation uses OpenSSL and native file
descriptors. The browser builder excludes that implementation alongside its
existing native-only digest, gzip and filesystem-stage adapters. The browser host
adapter provides the matching signatures and always refuses private descriptors,
identity generation and report writing. It adds no host access or report file.

The regression invokes the actual WASM entry point with standard streams, the
preopened directory descriptor, an unavailable descriptor and malformed input.
Each fails with status 2 and the private-channel diagnostic before artifact
loading. Ordinary compilation/execution then succeeds. Existing tests retain
runtime failures, source errors, host refusals, bounded I/O, cancellation, compiler
and bytecode equivalence and native-output comparisons.

No core implementation change is needed. Core #997/#998 seed, runtime and metadata
validation is reused. The compatibility run builds only the browser component and
native comparison VM; it does not run core full verification.

## Evidence and delivery

Local SDK recovery downloaded the official WASI SDK 34.0 arm64 macOS archive and
verified SHA-256 `9c59398106b417f8f14913380fdf0097a8cc0ff4af9eb3ce0065a859e88d49e9`.
The prior cached installation had a broken clang symlink and was left untouched.
The new SDK builds the alpha.20 bundle successfully. Runtime, asset and publication
contracts pass locally (30 tests, including all 145 VM corpus comparisons).
Real-engine and hosted results are recorded in the delivery PR.

CI pins the exact core commit, checks its candidate version and constructs the
matching source bundle locally. It checks deterministic WASM/assets, runtime
contracts, Chromium/Firefox/WebKit and archive packaging. Its publication job is
explicitly disabled, including on `main`. These browser-specific checks do not
repeat native compiler, concurrency, parser or full-project validation.

Before publication, review the final public core bundle/pin, obtain explicit
publication approval, re-enable the immutable publisher and verify the published
archive. Website promotion remains a separate final step. A candidate archive or
passing PR is not evidence that the browser or alpha.20 has been published.
