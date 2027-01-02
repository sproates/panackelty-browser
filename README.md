# Panackelty Browser

Browser/WebAssembly playground for [Panackelty](https://github.com/sproates/panackelty).

This repository owns the browser-specific WASI build, host adapter, JavaScript runtime, playground UI and real-browser validation. Panackelty core remains the source of the language/compiler, VM implementation, standard library and bytecode contract.

## Core dependency

This unpublished PW6 candidate pins core commit
`1e3179125028a2a166a10be73aa3766e889e71ec`. CI materialises the compiler, VM and
standard library together from that exact checkout. It does not follow core main
or fetch a development release URL.

Public scoped workers execute in the browser's existing Web Worker. They are
cooperative tasks in one VM, not extra JavaScript workers or multicore tasks.
Source/saved v11 execution, typed recovery, cancellation and stop/restart are
covered in Chromium, Firefox and WebKit. See [PW1 compatibility evidence](PW1_COMPATIBILITY.md).
Typed channels and streaming pools are covered by [PW2 compatibility evidence](PW2_COMPATIBILITY.md).
Nested scopes and ancestor borrowing are covered by [PW3 compatibility evidence](PW3_COMPATIBILITY.md). Worker host output and backend refusals are covered by [PW4 compatibility evidence](PW4_COMPATIBILITY.md).
Ordered map results, error policies and higher-order captures are covered by [PW6 compatibility evidence](PW6_COMPATIBILITY.md).

The compiler seed remains encoded as v10 and emits v11 for scoped programs.
The runtime bundle explicitly declares support for both formats. Console output
inside and outside a scope uses bounded captured standard streams. Unsupported host
services and native private runtime-report descriptors remain refused.

This branch does not publish browser assets or change the website. The retained
package version does not designate a new release. The earlier
[alpha.20 compatibility record](ALPHA20_COMPATIBILITY.md) remains historical evidence.

Alpha.17 uses bytecode v10 and adds propagation, Option defaults, contextual
records and expression interpolation, checked in each supported browser engine.
Alpha.16 adds anonymous functions, retained closures and State; these are tested
in the real browser worker. The example picker includes anonymous callbacks,
retained delivery-price closures and a shared State counter, each with expected output
and an edit to try. Nested standard-library imports are supported.
The runtime imports only the WASI modules it uses, avoiding unused persistent-file
and tracing modules and reducing parallel requests on bounded preview servers.
HTTP networking is unavailable in this browser profile; use the native
toolchain for HTTP clients and servers.

## Build

Requires Node 24, WASI SDK 34.0 and a materialized core bundle at `core-runtime/`.

```sh
npm ci --ignore-scripts
WASI_SDK_PATH=/path/to/wasi-sdk-34.0-x86_64-linux npm run build
make -C core native
npm test
npx playwright install --with-deps chromium firefox webkit
npm run test:browser
```

Generated assets are content-addressed and are not committed.

## Website artifact publication

Check packages the exact tested `build/playground` tree into `playground.tar.gz`
and `SHA256SUMS`. The PW6 candidate workflow does not publish them.
A separately approved change must re-enable publication after core release
verification. On that approved publishing revision, a successful `main` run
publishes the immutable browser package version tag. Pull requests never publish.
The release job has write access; browser builds and tests have read access only.
On an approved publishing revision, if delivery needs recovery, dispatch Check on
`main` explicitly. This executes the same build, runtime, browser and packaging
checks before the existing immutable publisher; dispatching another branch does
not publish.
When squashing a development PR, supply an explicit merge subject and body without
CI-skip directives. GitHub also checks the commit body: copying development commit
messages into it can suppress the main-branch publication run.

The [Panackelty website repository](https://github.com/sproates/panackelty-website)
owns the main site, including the `/playground/` route and its deployment.
Coverage reports are published independently by
[Panackelty Coverage](https://github.com/sproates/panackelty-coverage) at
https://coverage.panackelty.com/; the main site links to those reports.

The website consumes this archive at a reviewed tag and SHA-256, rather than
rebuilding browser code or implicitly following this repository's `main`.
Updating its pinned playground release needs a deliberate website dependency-pin
PR. That final consumption step is separate from publishing this artifact.

Run `npm run package` after the tests to create the archive locally with GNU tar
on PATH (as in Linux CI). Packaging normalizes timestamps and owners; build provenance excludes installation paths.
Bump the version in `package.json` and `package-lock.json` whenever published
artifact bytes change. A rerun accepts matching existing assets, recovers an
incomplete draft, and refuses to overwrite different bytes at an existing tag.
No website deployment occurs from this repository.

## Validation ownership

This repository owns the complete suite migrated from core: the runtime tests
(including exact results for all 145 VM corpus cases), the asset identity test, release safety tests, and fourteen browser
scenarios in each of Chromium, Firefox and WebKit. These cover every example,
native CLI output and bytecode equivalence, bounds, cancellation, timeout,
diagnostics, host restrictions, layout, navigation and real HTTP cache upgrades.
The smaller initial migration tests are replaced by this superset.

For runtime tests, materialize the exact core revision above at `core/` and run
`make -C core native`. Set `PANACKELTY_CORE_SOURCE` for another checkout location.
The native CLI, `tests/fixtures/vm_contracts` and
`tests/functional/cases/core_methods` are explicit **test-only** inputs from
that same revision; they are not copied into the browser product or read by its
build. Dependency updates must validate these contracts together with the bundle.

The website publisher checks out a reviewed commit of this repository and runs
`npm ci --ignore-scripts` plus `npm run test:browser` against its assembled site.
Set absolute `PLAYGROUND_SITE_DIR` to the complete website and
`PLAYGROUND_BUILD_DIR` to its downloaded playground. No WASI build, native oracle
or runtime test fixtures are needed by this integration mode. The browser test
revision and release pin must be reviewed together when behavior changes.

Check is the only artifact publisher. The obsolete temporary Actions-artifact
publisher has been removed. SDK and engine download caches use exact installer
and lockfile identities with OS/architecture; installs and all tests still run
on restored engine caches. No test-result cache or broad fallback key is used.

## Contract and limitations

Each Run creates a module worker. The existing compiler seed compiles the source
and stdlib in one VM instance, then a fresh VM verifies/executes the bytecode.
Stop, timeout, completion and errors terminate the worker. Stale worker replies
are ignored. The page renders output as text, not markup. Limits are 32 KiB UTF-8
source and combined output, a 1 MiB compiler artifact, a 2 MiB C stack, 256 MiB
linear memory per VM instance and a 15-second foreground timer. JavaScript/files
use additional memory; garbage collection and background timers are not bounded.
These controls are not a security certification or a total-tab memory limit.

Only the compiler's preallocated output file may receive filesystem writes.
Runtime filesystem writes fail. Input files are read-only and device files are
not mounted; standard input is EOF. The complete typed native host dispatcher is
unavailable (processes, typed filesystem services, sleep, host UTF-8 decode),
using an explicit trap. Legacy bootstrap reads/path operations remain available
inside the disposable filesystem. No real networking or persistent REPL exists.

The browser-profile C adapter is selected explicitly, never through the native
VM wildcard. The core compiler/VM implementation and original corpus expectations
are unchanged. Fourteen forged native-host operand cases retain rejection but
have the profile's explicit unsupported-capability diagnostic; 131 cases must
match native status/stdout/stderr exactly. Tests name the only allowed differences.

Actual browser CI covers Chromium, Firefox and WebKit, including a narrow WebKit
viewport, real module workers, asset loading, stdlib/exactness/Unicode, diagnostics,
literal output, stop/restart, timeout, input/output limits and load errors.
WebKit on Linux is not physical iPhone/Safari validation. Review the workflow's
actual result; having test code alone is not evidence that engines passed.

## Core-library integration

The text, collections and result examples use import-free core types and methods. The browser uses the same compiler seed and core module as native execution; no browser-only source rewriting is involved. Direct compiler filesystem fixtures must supply the bundled stdlib, including core.panack. Rebuild both compiler and stdlib browser assets together.

## Deployment caching

The build hashes the complete staged asset set, including the entry template,
examples, module graph, worker, VM, compiler, stdlib, shared styles and notices.
It publishes assets under `assets/<sha256>/` and rewrites the entry document's
local asset links. Relative imports and worker fetches remain within that version.
`asset-version.txt` identifies the directory for packaging and validation; runtime
code does not fetch a mutable manifest. Rebuilding clears the generated output,
so obsolete unversioned files are not published alongside the replacement.

A new entry document therefore selects one matching dependency set even when a
browser retains the previous deployment in its HTTP cache. The browser regression
uses a real caching server, warms the cache, switches deployments and verifies new
examples and library execution in Chromium, Firefox and WebKit. Assets are not
rewritten in place under an existing hash. Pages can still cache the entry HTML;
this does not force an already open tab to update or preserve every old asset set.
An old page whose dependencies are no longer available fails visibly and needs a
reload after the entry document refreshes. No service worker is installed.


## Owned-method acceptance

The candidate runtime suite runs the twelve maintained owned-dispatch fixtures
from the exact pinned core revision, preserving imports, re-exports, generic
owners, callable/effect contracts and Server/Map coexistence. Each runs from
compiled bytecode with source files absent. Rejection tests cover receiver
arrows, removed globals and missing-method fallback. The original Fruit result
is exactly `10`, `11`, `20`, `21`, also asserted in all three real engines.
Native CLI oracle calls use the maintained `bin/panack` entry point.

The runtime/assets/publication suite covers the complete browser contract. The 145 fixed VM cases
retain their 131 exact results and 14 explicit browser host rejections. No timeout,
source/output/artifact limit or expected safety outcome is relaxed.

The browser downloads `compiler.bc.gz` and decompresses it using the browser’s
built-in gzip support. This keeps the compiler download within the static preview
server’s response limit. The uncompressed `compiler.bc` remains in the archive
for provenance and runtime contract checks; browser execution does not fetch it.
