import fs from 'node:fs';
import path from 'node:path';
import {coreRoot} from './public_workers.mjs';
export const nestedModule=fs.readFileSync(path.join(coreRoot,'examples/concurrency/nested_workers/pipeline.panack'),'utf8');
export const nestedMain=fs.readFileSync(path.join(coreRoot,'examples/concurrency/nested_workers/main.panack'),'utf8');
export const nestedSource=nestedModule+'\n'+nestedMain.replace('import "pipeline.panack" as pipeline\n','').replace('import stdlib/workers as workers\n','').replaceAll('pipeline.','');
export const nestedStream=nestedSource.replace('run(scope, 6)','run(scope, 64)');
export const nestedEmpty=nestedSource.replace('run(scope, 6)','run(scope, 0)');
export const nestedFailure=nestedStream.replace('await workers.send(context.output, value * value)','if value == 3 {return Error("expected nested failure")}\n        await workers.send(context.output, value * value)');
export const nestedBlocked=nestedStream.replace('    next <- await workers.receive(input)','    while true {}\n    next <- await workers.receive(input)');
const imports=`import stdlib/workers as w
import stdlib/console/async as console
import stdlib/host/async as host
`;
const main=`async main():Unit {
 match await w.scope(@body,failure:w.FailurePolicy.Isolate()) {
  Ok(n)=>{written=await console.write_line("\${n}"); ()},
  Error(p)=>{written=await console.write_error_line(p.render()); await host.exit(1)}
 }
}`;
export const nestedCapacity=imports+`async leaf(s:w.Scope):Result[Nat,Str] {Ok(0)}
async middle(s:w.Scope):Result[Nat,Str] {
 if await w.scope(@leaf)==Error(w.ScopeError.AtCapacity(w.LimitKind.ActiveTasks())) {Ok(42)} else {Error("capacity")}
}
async body(s:w.Scope):Result[Nat,Str] {
 n <- await w.scope(@middle,options:{..w.scope_defaults(),active_tasks:1,task_records:1,pending_operations:1}) or p {return Error(p.render())}
 Ok(n)
}
`+main;
// Recycle parent-owned reply channels and child scopes under tight retained limits.
export const nestedReplies=imports+`async body(s:w.Scope):Result[Nat,Str] {
 for i in 0..12 {
  reply <- w.channel[Nat](s,1) or p {return Error(p.render())}
  sender=reply.sender
  await w.scope[Unit,Str](async (child:w.Scope):Result[Unit,Str] => {
   await w.send(sender,42) or p {return Error(p.render())}
   w.close(sender) or p {return Error(p.render())}
   Ok(())
  }) or p {return Error(p.render())}
  value <- await w.receive(reply.receiver) or p {return Error(p.render())}
  done <- await w.receive(reply.receiver) or p {return Error(p.render())}
  if value!=Some(42) || done!=None() {return Error("reply")}
  w.release_channel(reply) or p {return Error(p.render())}
 }
 Ok(42)
}
`+main.replace('failure:w.FailurePolicy.Isolate()', 'failure:w.FailurePolicy.Isolate(),options:{..w.scope_defaults(),active_tasks:2,task_records:2,scopes:2,channels:1,queued_messages:1}');
export const nestedCancellation=imports+`async body(s:w.Scope):Result[Nat,Str] {
 data <- w.channel[Nat](s,1) or p {return Error(p.render())}
 ready <- w.channel[Nat](s,1) or p {return Error(p.render())}
 sender=data.sender
 signal=ready.sender
 handler=async (ignored:Nat):Result[Nat,Str] => {
  n <- await w.scope[Nat,Str](async (child:w.Scope):Result[Nat,Str] => {
   await w.send(sender,42) or p {return Error(p.render())}
   await w.send(signal,1) or p {return Error(p.render())}
   await w.send(sender,99) or p {return Error(p.render())}
   Ok(0)
  }) or p {return Error(p.render())}
  Ok(n)
 }
 task <- w.spawn(s,handler,0) or p {return Error(p.render())}
 await w.receive(ready.receiver) or p {return Error(p.render())}
 for i in 0..1000 {n=i+1}
 w.cancel(task) or p {return Error(p.render())}
 if await w.join(task)!=Error(w.JoinError.Cancelled()) {return Error("cancel")}
 value <- await w.receive(data.receiver) or p {return Error(p.render())}
 await w.send(data.sender,7) or p {return Error(p.render())}
 next <- await w.receive(data.receiver) or p {return Error(p.render())}
 if value==Some(42) && next==Some(7) {Ok(42)} else {Error("ancestor message lost")}
}
`+main;

export const nestedRecovery=imports+`async fail(s:w.Scope):Result[Nat,Str] {Error("typed child error")}
async body(s:w.Scope):Result[Nat,Str] {
 if await w.scope(@fail)==Error(w.ScopeError.Body("typed child error")) {Ok(42)} else {Error("lost typed error")}
}
`+main;
