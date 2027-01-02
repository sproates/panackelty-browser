import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {gunzipSync} from 'node:zlib';
import os from 'node:os';
import path from 'node:path';
import {spawnSync} from 'node:child_process';
const version = fs.readFileSync(new URL('../build/playground/asset-version.txt', import.meta.url), 'utf8').trim();
const assets = new URL(`../build/playground/assets/${version}/`, import.meta.url);
const {compileAndRun,execute,stdlibDirectory,sourceBytes,assertArtifactWriteBound,SOURCE_LIMIT,ARTIFACT_LIMIT} = await import(new URL('runtime.mjs', assets));
const {File,Directory} = await import(new URL('vendor/index.js', assets));
import {Playground} from '../controller.mjs';
import {examples, exampleGuides} from '../examples.mjs';

// Test-only native oracle and fixtures come from the same explicitly pinned core checkout.
const root=path.resolve(process.env.PANACKELTY_CORE_SOURCE || 'core');
const module=await WebAssembly.compile(fs.readFileSync(new URL('vm.wasm', assets)));
const compiler=fs.readFileSync(new URL('compiler.bc', assets));
test('compressed compiler fits the preview response limit and preserves released bytes',()=>{
  const packed=fs.readFileSync(new URL('compiler.bc.gz',assets));
  assert(packed.length < 1024*1024-4096);
  assert.deepEqual(gunzipSync(packed),compiler);
});
const stdlib=JSON.parse(fs.readFileSync(new URL('stdlib.json', assets)));
const run=source=>compileAndRun(module,compiler,stdlib,source);

test('private native failure reporting is refused before browser execution',async()=>{
  for (const descriptor of ['0','1','2','3','99','invalid']) {
    const result=await execute(module,['--failure-report',descriptor,'run','/missing.bc'],new Map());
    assert.equal(result.status,2,descriptor);
    assert.equal(result.stdout,'');
    assert.equal(result.stderr,'error: invalid private failure channel\n');
  }
  const normal=await run('main(): Void { print("ordinary execution") }');
  assert.equal(normal.status,0,normal.stderr);
  assert.equal(normal.stdout,'ordinary execution\n');
});

test('every website example matches expected output through browser and native public CLI',async t=>{
  const work=fs.mkdtempSync(path.join(os.tmpdir(),'panack-browser-examples-'));
  t.after(()=>fs.rmSync(work,{recursive:true,force:true}));
  assert.equal(Object.keys(examples).length,13);
  for(const [name,source] of Object.entries(examples)){
    const result=await run(source);
    assert.equal(result.status,0,name+': '+result.stderr);assert.equal(result.stdout,exampleGuides[name].expected,name);
    const file=path.join(work,name+'.panack');fs.writeFileSync(file,source);
    const native=spawnSync(path.join(root,'bin/panack'),['run',file],{cwd:root,encoding:'utf8'});
    assert.equal(native.status,0,native.stderr);assert.equal(native.stdout,exampleGuides[name].expected,name);
  }
});

test('suggested domain edits reject invalid values and exact invoice edits recalculate',async()=>{
  const invalid=await run(examples.guards.replace('seats: Seats = 4','seats: Seats = 0'));
  assert.notEqual(invalid.status,0);
  assert.notEqual(invalid.stderr,'');
  const invoice=await run(examples.invoice.replace('3.0 * 19.95','4.0 * 19.95'));
  assert.equal(invoice.status,0,invoice.stderr);
  assert.equal(invoice.stdout,'Subtotal: 87.300\nTax: 17.46000\nTotal: 104.76000\n');
});

test('existing compiler, exact numbers, Unicode and stdlib work',async()=>{
  const result=await run('main(): Void { print("λ🙂"); print((1/3 * 30).nat()); print((1/8).dec()); print(999999999999999999999999999999 + 1); print("hello.panack".ends_with(".panack")) }');
  assert.equal(result.status,0);assert.equal(result.stderr,'');
  assert.equal(result.stdout,'λ🙂\n10\n0.125\n1000000000000000000000000000000\ntrue\n');
});
test('source diagnostics prevent runtime execution',async()=>{
  const phases=[];
  const r=await compileAndRun(module,compiler,stdlib,'main(): Void { n: Nat = "bad"; print(n) }',p=>phases.push(p));
  assert.equal(r.status,1);assert.match(r.stderr,/\/main.panack:1:/);assert.deepEqual(phases,['Compiling…']);
});
test('unsupported host and runtime writes fail explicitly',async()=>{
  const host=await run('import stdlib/host as host\nmain(): Void { host.decode_utf8("hi".encode_utf8()); }');
  assert.equal(host.status,1);assert.match(host.stderr,/host capability unavailable/);
  const write=await run('import stdlib/filesystem as filesystem\nimport stdlib/path as path\nmain(): Void { match path.from_text("/cannot-write") { Ok(value) => { filesystem.write(value, "data".encode_utf8()); () }, Error(_) => () }; print("done") }');
  assert.equal(write.status,1);assert.match(write.stderr,/host capability unavailable/);
});
test('source bound measures UTF-8 bytes, output flood aborts',async()=>{
  assert.equal(sourceBytes('a'.repeat(SOURCE_LIMIT)).length,SOURCE_LIMIT);
  assert.throws(()=>sourceBytes('a'.repeat(SOURCE_LIMIT+1)),/Source exceeds/);
  assert.throws(()=>sourceBytes('🙂'.repeat(SOURCE_LIMIT/4+1)),/Source exceeds/);
  assert.throws(()=>sourceBytes(null),/Source exceeds/);
  await assert.rejects(run('main(): Void { while true { print("flood") } }'),/Output exceeds/);
});
test('compiler output filesystem has a hard artifact byte bound',async()=>{
  assert.doesNotThrow(()=>assertArtifactWriteBound(0n,ARTIFACT_LIMIT));
  assert.doesNotThrow(()=>assertArtifactWriteBound(BigInt(ARTIFACT_LIMIT-1),1));
  assert.throws(()=>assertArtifactWriteBound(0n,ARTIFACT_LIMIT+1),/Compiled artifact exceeds 1 MiB/);
  assert.throws(()=>assertArtifactWriteBound(BigInt(ARTIFACT_LIMIT),1),/Compiled artifact exceeds 1 MiB/);
});
test('fixed VM corpus matches all 145 native results',async()=>{
  const dir=path.join(root,'tests/fixtures/vm_contracts');
  const manifest=JSON.parse(fs.readFileSync(path.join(dir,'manifest.json')));
  let exact=0;
  for(const entry of manifest){
    const bytes=Buffer.from(fs.readFileSync(path.join(dir,entry.name+'.hex'),'utf8').replace(/\s/g,''),'hex');
    const r=await execute(module,[entry.mode,'/fixture.bc'],new Map([['fixture.bc',new File(bytes,{readonly:true})]]));
    assert.equal(r.status,entry.status,entry.name);
    assert.equal(r.stdout,fs.readFileSync(path.join(dir,entry.name+'.stdout'),'utf8'),entry.name);
    const expected=fs.readFileSync(path.join(dir,entry.name+'.stderr'),'utf8');
    assert.equal(r.stderr,expected,entry.name);exact++;
  }
  assert.equal(exact,145);
});
test('wrong bytecode version is rejected',async()=>{
  const bytes=Buffer.from(compiler);bytes[9]=8;
  const r=await execute(module,['check','/old.bc'],new Map([['old.bc',new File(bytes)]]));
  assert.equal(r.status,1);assert.match(r.stderr,/unsupported bytecode version/);
});
test('linear memory cannot grow beyond the configured maximum',async()=>{
  const imports=Object.fromEntries(WebAssembly.Module.imports(module).map(entry=>{
    assert.equal(entry.kind,'function');assert.equal(entry.module,'wasi_snapshot_preview1');
    return [entry.name,()=>0];
  }));
  const instance=await WebAssembly.instantiate(module,{wasi_snapshot_preview1:imports});
  assert.throws(()=>instance.exports.memory.grow(4097),RangeError);
});
test('native public CLI and WASI compiler emit identical bytecode',async()=>{
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'panack-playground-'));
  try{
    const source='main(): Void { print((1/3 * 30).nat()); print("λ🙂") }\n';
    fs.writeFileSync(path.join(dir,'main.panack'),source);
    const result=spawnSync('./bin/panack',['compile',path.join(dir,'main.panack'),'-o',path.join(dir,'main.bc')],{cwd:root,encoding:'utf8'});
    assert.equal(result.status,0,result.stderr);
    const cli=spawnSync('./bin/panack',['run',path.join(dir,'main.panack')],{cwd:root,encoding:'utf8'});
    assert.equal(cli.status,0,cli.stderr);assert.equal(cli.stdout,'10\nλ🙂\n');
    const output=new File([]);
    const compiled=await execute(module,['run','/compiler.bc','compile','/main.panack','-o','/main.bc'],new Map([
      ['stdlib',stdlibDirectory(stdlib)],
    ['compiler.bc',new File(compiler,{readonly:true})],['main.panack',new File(new TextEncoder().encode(source),{readonly:true})],['main.bc',output]
    ]),{writable:output});
    assert.equal(compiled.status,0,compiled.stderr);
    assert.deepEqual(Buffer.from(output.data),fs.readFileSync(path.join(dir,'main.bc')));
  }finally{fs.rmSync(dir,{recursive:true});}
});
test('namespace imports match native bytecode and run without source files in WASI',async t=>{
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'panack-namespace-wasi-'));
  t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
  const source='import project/math as math\nmain(): Void { print(math.answer()) }\n';
  const dependency='pub pure answer(): Nat { 43 }\n';
  fs.writeFileSync(path.join(dir,'main.panack'),source);
  fs.writeFileSync(path.join(dir,'math.panack'),dependency);
  const nativeArtifact=path.join(dir,'main.bc');
  const native=spawnSync(path.join(root,'bin/panack'),['compile',path.join(dir,'main.panack'),'-o',nativeArtifact],{cwd:root,encoding:'utf8'});
  assert.equal(native.status,0,native.stderr);
  const nativeRun=spawnSync(path.join(root,'bin/panack'),['run',nativeArtifact],{cwd:root,encoding:'utf8'});
  assert.equal(nativeRun.status,0,nativeRun.stderr);assert.equal(nativeRun.stdout,'43\n');

  const artifact=new File([]);
  const files=new Map([
    ['compiler.bc',new File(compiler,{readonly:true})],
    ['main.panack',new File(new TextEncoder().encode(source),{readonly:true})],
    ['math.panack',new File(new TextEncoder().encode(dependency),{readonly:true})],
    ['main.bc',artifact],
    ['stdlib',stdlibDirectory(stdlib)]
  ]);
  const compiled=await execute(module,['run','/compiler.bc','compile','/main.panack','-o','/main.bc'],files,{writable:artifact});
  assert.equal(compiled.status,0,compiled.stderr);
  assert.deepEqual(Buffer.from(artifact.data),fs.readFileSync(nativeArtifact));
  const bytecode=await execute(module,['run','/main.bc'],new Map([['main.bc',new File(artifact.data,{readonly:true})]]));
  assert.equal(bytecode.status,0,bytecode.stderr);assert.equal(bytecode.stdout,'43\n');
});
test('controller cancellation, stale messages, errors and timeout',async()=>{
  const workers=[],events=[];
  const p=new Playground(e=>events.push(e),{timeout:10,createWorker:()=>{
    const worker={postMessage(){},terminate(){this.terminated=true;}};workers.push(worker);return worker;
  }});
  p.run('one');p.run('duplicate');assert.equal(workers.length,1);
  p.stop();assert(workers[0].terminated);
  p.run('two');const before=events.length;
  workers[0].onmessage({data:{type:'done',stdout:'stale'}});assert.equal(events.length,before);
  workers[1].onmessage({data:{type:'done',status:0,stdout:'fresh'}});assert(workers[1].terminated);assert.equal(events.at(-1).stdout,'fresh');
  p.run('timeout');await new Promise(resolve=>setTimeout(resolve,30));assert(workers[2].terminated);assert.match(events.at(-1).stderr,/Time limit/);
  p.run('error');workers[3].onerror({message:'load failed'});assert(workers[3].terminated);assert.equal(events.at(-1).stderr,'load failed');
});

test('core methods share native lookup and generic behaviour without imports', async()=>{
  const main=fs.readFileSync(path.join(root,'tests/functional/cases/core_methods/main.panack'),'utf8');
  const helper=fs.readFileSync(path.join(root,'tests/functional/cases/core_methods/helpers.panack'),'utf8');
  const flattenedMain=main.replace(/^import "helpers\.panack" as helpers\n/m,'').replaceAll('helpers.describe(','describe(');
  assert.doesNotMatch(flattenedMain,/^import /m);
  const result=await run(helper+flattenedMain);
  assert.equal(result.status,0,result.stderr);
  assert.equal(result.stdout,fs.readFileSync(path.join(root,'tests/functional/cases/core_methods/expected.stdout'),'utf8'));
  const missing=await compileAndRun(module,compiler,{},'main(): Void { print(1) }');
  assert.equal(missing.status,1);
  assert.match(missing.stderr,/missing source module.*core.panack/);
});

test('native TCP is explicitly unavailable in WASI', async()=>{
  const result=await run(`
    import stdlib/tcp as tcp
    pure expect(value: Bool): Unit { checked = [0][if value { 0 } else { 1 }]; () }
    async main(): Unit {
      match await tcp.exchange("127.0.0.1", 9000, bytes(), 32, 10) {
        Ok(data) => expect(false),
        Error(problem) => expect(problem == "TCP is unavailable on this host")
      }
      ()
    }`);
  assert.equal(result.status,0,result.stderr);
  assert.equal(result.stdout,'');
});

test('TCP listening is explicitly unavailable in WASI', async()=>{
  const result=await run(`
    import stdlib/tcp::{TcpServerLimits}
    import stdlib/tcp as tcp
    pure expect(value: Bool): Unit { checked = [0][if value { 0 } else { 1 }]; () }
    async reply(request: Bytes): Result[Bytes,Str] { Ok(request) }
    async main(): Unit {
      limits = TcpServerLimits(1, 1, 32, 32, 10, 10, 10)
      match await tcp.serve("127.0.0.1", 9000, @reply, limits) {
        Ok(reports) => expect(false),
        Error(problem) => expect(problem == "TCP server is unavailable on this host")
      }
      ()
    }`);
  assert.equal(result.status,0,result.stderr);
  assert.equal(result.stdout,'');
});

// Use the maintained acceptance programs without flattening their imports or
// rewriting their syntax. Only the compiled artifact survives into execution.
test('owned dispatch fixtures retain imports, generics, effects and Server/Map behavior in WASI', async()=>{
  const names=['owned_method_dispatch','owned_imports','owned_generic_methods',
    'owned_intrinsics','owned_callbacks','owned_async_handlers','owned_core_methods',
    'owned_server_map','owned_server_map_alias','owned_server_map_facade',
    'owned_server_map_identity','owned_server_map_namespace'];
  const cases=path.join(root,'tests/functional/cases');
  const directory=dir=>new Directory(new Map(fs.readdirSync(dir,{withFileTypes:true})
    .map(entry=>[entry.name,entry.isDirectory()?directory(path.join(dir,entry.name)):
      new File(fs.readFileSync(path.join(dir,entry.name)),{readonly:true})])));
  for(const name of names){
    const dir=path.join(cases,name);
    const entry=fs.existsSync(path.join(dir,'source.path'))?
      fs.readFileSync(path.join(dir,'source.path'),'utf8').trim().replace('tests/functional/cases/',''):
      `${name}/main.panack`;
    const artifact=new File([]);
    const files=new Map([
      ['compiler.bc',new File(compiler,{readonly:true})],['result.bc',artifact],
      ['fixtures',new Directory(new Map(names.map(n=>[n,directory(path.join(cases,n))])))],
      ['stdlib',stdlibDirectory(stdlib)]
    ]);
    const compiled=await execute(module,['run','/compiler.bc','compile',`/fixtures/${entry}`,
      '-o','/result.bc'],files,{writable:artifact});
    assert.equal(compiled.status,0,name+': '+compiled.stderr);
    const result=await execute(module,['run','/result.bc'],
      new Map([['result.bc',new File(artifact.data,{readonly:true})]]));
    assert.equal(result.status,0,name+': '+result.stderr);
    assert.equal(result.stdout,fs.readFileSync(path.join(dir,'expected.stdout'),'utf8'),name);
    assert.equal(result.stderr,'',name);
  }
});

test('dot-only compiler rejects arrows, removed globals and global fallback in WASI', async()=>{
  for(const [source,diagnostic] of [
    ['main(): Void { print("abc"->len()) }',/arrow receiver calls are not supported/],
    ['main(): Void { print(quotient(4, 2)) }',/removed global primitive/],
    ['record Fruit { value: Nat } pure apple(f: Fruit): Nat { f.value } main(): Void { print(Fruit(10).apple()) }',/owned method/]
  ]){
    const result=await run(source);
    assert.equal(result.status,1);assert.match(result.stderr,diagnostic);
    assert.equal(result.stdout,'');
  }
  const fruit=await run('record Fruit { value: Nat } impl Fruit { pure apple(): Nat { self.value } pure banana(): Nat { self.value + 1 } } main(): Void { a = Fruit(10); b = Fruit(20); print(a.apple()); print(a.banana()); print(b.apple()); print(b.banana()) }');
  assert.equal(fruit.status,0,fruit.stderr);
  assert.equal(fruit.stdout,'10\n11\n20\n21\n');
});

test('alpha.15 validates text, collections and record relationships at runtime',async()=>{
  const source=`type Label = Str where text => text.len() >= 1 && text.is_non_blank()
type Labels = [Str] where items => items.len() >= 1
record Window { first: Nat, last: Nat }
type Ordered = Window where w => w.first <= w.last
check_label(input: Str): Void {
  match validate[Label](input) {
    Ok(label) => print(label),
    Error(problem) => print(problem.failures.len())
  }
}
main(): Void {
  check_label("Ada")
  check_label("")
  match validate[Labels](["one"]) { Ok(_) => print("list accepted"), Error(_) => print("unexpected list failure") }
  match validate[Ordered](Window(5,2)) { Ok(_) => print("unexpected record success"), Error(problem) => print(problem.failures.len()) }
}`;
  const result=await run(source);
  assert.equal(result.status,0,result.stderr);
  assert.equal(result.stdout,'Ada\n2\nlist accepted\n1\n');
});

test('native digest and gzip adapters return structured unsupported errors',async()=>{
  const result=await run(`import stdlib/digest as digest
import stdlib/gzip as gzip
main(): Void {
  match digest.sha256_open() { Ok(_) => print("unexpected digest handle"), Error(problem) => { print(problem.operation); print(problem.code) } }
  match gzip.open(1024) { Ok(_) => print("unexpected gzip handle"), Error(problem) => { print(problem.operation); print(problem.code) } }
}`);
  assert.equal(result.status,0,result.stderr);
  assert.equal(result.stdout,'digest_sha256_open\nunsupported\ngzip_open\nunsupported\n');
});

test('alpha.16 anonymous functions, retained captures and shared State execute',async()=>{
  const source = 'import stdlib/state as state\nmain(): Void { count = state.create[Nat](0); next = () => state.update(count, (n: Nat) => n + 1); print(next.call()); print(next.call()); print(state.read(count)); greeting = "Hello, "; greet = (name: Str) => greeting + name; print(greet.call("Ian")) }';
  const result=await run(source);
  assert.equal(result.status,0,result.stderr);
  assert.equal(result.stdout,'1\n2\n2\nHello, Ian\n');
});

test('nested stdlib imports resolve and native resources remain unsupported',async()=>{
  const decode=await run('import stdlib/encoding/utf8 as utf8\nmain(): Void { match utf8.decode("hello".encode_utf8()) { Ok(text) => print(text), Error(_) => print("failed") } }');
  assert.equal(decode.status,1);
  assert.match(decode.stderr,/host capability unavailable/);
  const clock=await run('import stdlib/time/async as time\nasync main(): Unit { result = await time.now(); () }');
  assert.equal(clock.status,0,clock.stderr);
  const sleep=await run('import stdlib/time/async as time\nasync main(): Unit { result = await time.sleep(time.milliseconds(1)); () }');
  assert.equal(sleep.status,1);
  assert.match(sleep.stderr,/host capability unavailable/);
  const sha=await run('import stdlib/digest/sha256 as sha\nmain(): Void { print(sha.create()) }');
  assert.equal(sha.status,0,sha.stderr);
  assert.match(sha.stdout,/Unsupported|unsupported/);
});

 test('stdlib directory paths reject traversal and collisions',()=>{
  for(const name of ['../outside.panack','/absolute.panack','x//y.panack','x/./y.panack'])
    assert.throws(()=>stdlibDirectory({[name]:''}),/Invalid stdlib path/);
  assert.throws(()=>stdlibDirectory({'x':'','x/y.panack':''}),/Conflicting stdlib paths/);
  assert.throws(()=>stdlibDirectory({'x/y.panack':'','x':''}),/Conflicting stdlib paths/);
});

// The exact core example runs with the bundled compiler and VM, without a
// native scope owner or an HTTP/crawler adapter supplying its execution.
test('public scoped workers execute, recover and cancel in WASI',async()=>{
  const {workerSource,workerRecovery,workerCancellation,workerUnsupported}=await import('./public_workers.mjs');
  for(const source of [workerSource,workerRecovery,workerCancellation]) {
    const result=await run(source);
    assert.equal(result.status,0,JSON.stringify(result));assert.equal(result.stdout,'42\n');
  }
  const refused=await run(workerUnsupported);
  assert.equal(refused.status,1);assert.equal(refused.stdout,'');
  assert.match(refused.stderr,/runtime fault/);assert.doesNotMatch(refused.stderr,/forbidden/);
});

test('public worker capability escapes are rejected by the bundled compiler',async()=>{
  for(const [type,value] of [['w.Scope','scope'],['[w.Scope]','[scope]']]) {
    const result=await run(`import stdlib/workers as w
      async body(scope:w.Scope):Result[${type},Str] {Ok(${value})}
      async main():Unit {result=await w.scope(@body); ()}`);
    assert.notEqual(result.status,0);
    assert.match(result.stderr,/worker results cannot contain capabilities, callables or State/);
    assert.equal(result.stdout,'');
  }
});

test('public worker saved v11 artifact agrees with the native compiler and rejects downgrade',async()=>{
  const {workerSource}=await import('./public_workers.mjs');
  const output=new File([]);
  const compiled=await execute(module,['run','/compiler.bc','compile','/main.panack','-o','/main.bc'],new Map([
    ['stdlib',stdlibDirectory(stdlib)],['compiler.bc',new File(compiler,{readonly:true})],
    ['main.panack',new File(new TextEncoder().encode(workerSource),{readonly:true})],['main.bc',output]
  ]),{writable:output});
  assert.equal(compiled.status,0,compiled.stderr);
  const bytes=Buffer.from(output.data);assert.equal(bytes.readUInt16BE(9),11);
  const saved=new Map([['main.bc',new File(bytes,{readonly:true})]]);
  const checked=await execute(module,['check','/main.bc'],saved);assert.equal(checked.status,0,JSON.stringify(checked));
  const result=await execute(module,['run','/main.bc'],saved);
  assert.equal(result.status,0,result.stderr);assert.equal(result.stdout,'42\n');
  const work=fs.mkdtempSync(path.join(os.tmpdir(),'panack-worker-wasi-'));
  try {
    fs.writeFileSync(path.join(work,'main.panack'),workerSource);
    const native=spawnSync('./bin/panack',['compile',path.join(work,'main.panack'),'-o',path.join(work,'main.bc')],{cwd:root,encoding:'utf8'});
    assert.equal(native.status,0,native.stderr);assert.deepEqual(fs.readFileSync(path.join(work,'main.bc')),bytes);
  } finally {fs.rmSync(work,{recursive:true,force:true});}
  const downgraded=Buffer.from(bytes);downgraded.writeUInt16BE(10,9);
  const refused=await execute(module,['check','/bad.bc'],new Map([['bad.bc',new File(downgraded,{readonly:true})]]));
  assert.equal(refused.status,1);assert.match(refused.stderr,/scoped capabilities require bytecode v11/);
});

test('WASI console completion preserves streams, newlines and the message bound',async()=>{
  const result=await run(`import stdlib/console/async as console
   async main():Unit {
    first=await console.write("a")
    second=await console.write_line("b")
    third=await console.write_error_line("c")
    ()
   }`);
  assert.equal(result.status,0,result.stderr);assert.equal(result.stdout,'ab\n');assert.equal(result.stderr,'c\n');
  const refused=await run(`import stdlib/console/async as console
   import stdlib/host/async as host
   async main():Unit {
    match await console.write_line("${'x'.repeat(16385)}") {
     Error(problem)=>{written=await console.write_line("refused"); ()},
     Ok(done)=>await host.exit(1)
    }
   }`);
  assert.equal(refused.status,0,refused.stderr);assert.equal(refused.stdout,'refused\n');
});

test('PW2 channels stream, drain, fail and cancel in WASI',async()=>{
  const {poolSource,poolSaturated,poolEmpty,poolFailure,channelCancellation}=await import('./public_channels.mjs');
  for(const [source,expected] of [[poolSource,'6 results; total 91\n'],[poolSaturated,'64 results; total 89440\n'],[poolEmpty,'0 results; total 0\n'],[channelCancellation,'42\n']]) {
    const result=await run(source);assert.equal(result.status,0,result.stderr);assert.equal(result.stdout,expected);
  }
  const failed=await run(poolFailure);assert.equal(failed.status,1);assert.equal(failed.stdout,'');assert.match(failed.stderr,/expected transform failure/);
});

test('PW2 exact module pair compiles identically and runs source-free in WASI',async()=>{
  const {poolModule,poolMain}=await import('./public_channels.mjs');
  for(const failure of [false,true]) {
  const source=failure ? poolModule.replace('result = value * value','if value == 3 {return Error("expected transform failure")}\n        result = value * value') : poolModule;
  const output=new File([]);
  const compiled=await execute(module,['run','/compiler.bc','compile','/main.panack','-o','/main.bc'],new Map([
    ['stdlib',stdlibDirectory(stdlib)],['compiler.bc',new File(compiler,{readonly:true})],
    ['main.panack',new File(new TextEncoder().encode(poolMain),{readonly:true})],
    ['pool.panack',new File(new TextEncoder().encode(source),{readonly:true})],['main.bc',output]
  ]),{writable:output});
  assert.equal(compiled.status,0,compiled.stderr);
  const bytes=Buffer.from(output.data);assert.equal(bytes.readUInt16BE(9),11);
  const saved=new Map([['main.bc',new File(bytes,{readonly:true})]]);
  const checked=await execute(module,['check','/main.bc'],saved);assert.equal(checked.status,0,checked.stderr);
  const result=await execute(module,['run','/main.bc'],saved);
  assert.equal(result.status,failure ? 1 : 0,result.stderr);assert.equal(result.stdout,failure ? '' : '6 results; total 91\n');
  if(failure) assert.match(result.stderr,/expected transform failure/);
  const work=fs.mkdtempSync(path.join(os.tmpdir(),'panack-channels-wasi-'));
  try {
    fs.writeFileSync(path.join(work,'main.panack'),poolMain);fs.writeFileSync(path.join(work,'pool.panack'),source);
    const native=spawnSync('./panack-vm',['run','bootstrap/compiler-v10.bc','compile',path.join(work,'main.panack'),'-o',path.join(work,'main.bc')],{cwd:root,encoding:'utf8',env:{...process.env,PANACKELTY_STDLIB_PATH:path.join(root,'src/stdlib')}});
    assert.equal(native.status,0,native.stderr);assert.deepEqual(fs.readFileSync(path.join(work,'main.bc')),bytes);
  } finally {fs.rmSync(work,{recursive:true,force:true});}
  }
});

test('PW3 exact module pair compiles identically and runs source-free in WASI',async()=>{
  const {nestedModule,nestedMain}=await import('./public_nested.mjs');
  for(const failure of [false,true]) {
  const source=failure ? nestedModule.replace('await workers.send(context.output, value * value)','if value == 3 {return Error("expected nested failure")}\n        await workers.send(context.output, value * value)') : nestedModule;
  const output=new File([]);
  const compiled=await execute(module,['run','/compiler.bc','compile','/main.panack','-o','/main.bc'],new Map([
    ['stdlib',stdlibDirectory(stdlib)],['compiler.bc',new File(compiler,{readonly:true})],
    ['main.panack',new File(new TextEncoder().encode(nestedMain),{readonly:true})],
    ['pipeline.panack',new File(new TextEncoder().encode(source),{readonly:true})],['main.bc',output]
  ]),{writable:output});
  assert.equal(compiled.status,0,compiled.stderr);
  const bytes=Buffer.from(output.data);assert.equal(bytes.readUInt16BE(9),11);
  const saved=new Map([['main.bc',new File(bytes,{readonly:true})]]);
  const checked=await execute(module,['check','/main.bc'],saved);assert.equal(checked.status,0,checked.stderr);
  const result=await execute(module,['run','/main.bc'],saved);
  assert.equal(result.status,failure ? 1 : 0,result.stderr);assert.equal(result.stdout,failure ? '' : '6 results; total 91\n');
  if(failure) assert.equal(result.stderr,'The scope body failed. Its typed error is available in Body.\n');
  const work=fs.mkdtempSync(path.join(os.tmpdir(),'panack-channels-wasi-'));
  try {
    fs.writeFileSync(path.join(work,'main.panack'),nestedMain);fs.writeFileSync(path.join(work,'pipeline.panack'),source);
    const native=spawnSync('./panack-vm',['run','bootstrap/compiler-v10.bc','compile',path.join(work,'main.panack'),'-o',path.join(work,'main.bc')],{cwd:root,encoding:'utf8',env:{...process.env,PANACKELTY_STDLIB_PATH:path.join(root,'src/stdlib')}});
    assert.equal(native.status,0,native.stderr);assert.deepEqual(fs.readFileSync(path.join(work,'main.bc')),bytes);
  } finally {fs.rmSync(work,{recursive:true,force:true});}
  }
});

test('PW3 nested scopes preserve limits, replies and ancestor messages in WASI',async()=>{
 const {nestedStream,nestedEmpty,nestedCapacity,nestedReplies,nestedCancellation,nestedRecovery}=await import('./public_nested.mjs');
 for(const [source,expected] of [[nestedStream,'64 results; total 89440\n'],[nestedEmpty,'0 results; total 0\n'],[nestedCapacity,'42\n'],[nestedReplies,'42\n'],[nestedCancellation,'42\n'],[nestedRecovery,'42\n']]) {
  const result=await run(source);assert.equal(result.status,0,result.stderr);assert.equal(result.stdout,expected);
  const work=fs.mkdtempSync(path.join(os.tmpdir(),'panack-nested-oracle-'));
  try {
   const file=path.join(work,'main.panack');fs.writeFileSync(file,source);
   const native=spawnSync('./panack-vm',['run','bootstrap/compiler-v10.bc','run',file],{cwd:root,encoding:'utf8',env:{...process.env,PANACKELTY_STDLIB_PATH:path.join(root,'src/stdlib')}});
   assert.equal(native.status,0,native.stderr);assert.equal(native.stdout,expected);
  } finally {fs.rmSync(work,{recursive:true,force:true});}
 }
});

test('PW4 scoped output and native-service refusal survive source-free WASI replay',async()=>{
 const {hostOutput,hostRefusals}=await import('./public_host.mjs');
 for(const [name,source,expected] of [['output',hostOutput,'worker output\n42\n'],...hostRefusals.map(([name,source])=>[name,source,'refused\n'])]) {
  const result=await run(source);assert.equal(result.status,0,result.stderr);assert.equal(result.stdout,expected,name);
  const output=new File([]);
  const compiled=await execute(module,['run','/compiler.bc','compile','/main.panack','-o','/main.bc'],new Map([
   ['stdlib',stdlibDirectory(stdlib)],['compiler.bc',new File(compiler,{readonly:true})],
   ['main.panack',new File(new TextEncoder().encode(source),{readonly:true})],['main.bc',output]
  ]),{writable:output});
  assert.equal(compiled.status,0,compiled.stderr);
  const saved=await execute(module,['run','/main.bc'],new Map([['main.bc',new File(output.data,{readonly:true})]]));
  assert.equal(saved.status,0,saved.stderr);assert.equal(saved.stdout,expected,name);
 }
});

test('PW6 map and higher-order handlers survive source-free WASI replay',async()=>{
 const {mapCases}=await import('./public_map.mjs');
 for(const [name,source] of mapCases) {
  const result=await run(source);assert.equal(result.status,0,name+': '+result.stderr);assert.equal(result.stdout,'ok\n',name);
  const output=new File([]);
  const compiled=await execute(module,['run','/compiler.bc','compile','/main.panack','-o','/main.bc'],new Map([
   ['stdlib',stdlibDirectory(stdlib)],['compiler.bc',new File(compiler,{readonly:true})],
   ['main.panack',new File(new TextEncoder().encode(source),{readonly:true})],['main.bc',output]
  ]),{writable:output});
  assert.equal(compiled.status,0,name+': '+compiled.stderr);
  const saved=await execute(module,['run','/main.bc'],new Map([['main.bc',new File(output.data,{readonly:true})]]));
  assert.equal(saved.status,0,name+': '+saved.stderr);assert.equal(saved.stdout,'ok\n',name);
 }
});
