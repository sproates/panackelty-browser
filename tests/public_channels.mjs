import fs from 'node:fs';
import path from 'node:path';
import {coreRoot} from './public_workers.mjs';
export const poolModule=fs.readFileSync(path.join(coreRoot,'examples/concurrency/streaming_pool/pool.panack'),'utf8');
export const poolMain=fs.readFileSync(path.join(coreRoot,'examples/concurrency/streaming_pool/main.panack'),'utf8');
// The playground editor accepts one file. Keep the exact module pair for saved
// artifact acceptance; flatten only namespace references for the UI fixtures.
export const poolSource=poolModule+'\n'+poolMain.replace('import "pool.panack" as pool\n','').replace('import stdlib/workers as workers\n','').replaceAll('pool.','');
export const poolSaturated=poolSource.replace('count: 6, jobs: 2, capacity: 2','count: 64, jobs: 2, capacity: 1');
export const poolEmpty=poolSource.replace('count: 6, jobs: 2, capacity: 2','count: 0, jobs: 2, capacity: 1');
export const poolFailure=poolSaturated.replace('result = value * value','if value == 3 {return Error("expected transform failure")}\n        result = value * value');
export const poolBlocked=poolSaturated.replace('  mut seen: Set[Nat] = set()','  while true {}\n  mut seen: Set[Nat] = set()');
export const channelCancellation=`import stdlib/workers as w
import stdlib/console/async as console
import stdlib/host/async as host
async receive(input:w.Receiver[Nat]):Result[Nat,Str] {
 value <- await w.receive(input) or p {return Error(p.render())}
 Ok(value ?? 0)
}
async body(scope:w.Scope):Result[Nat,Str] {
 channel <- w.channel[Nat](scope,1) or p {return Error(p.render())}
 task <- w.spawn(scope,@receive,channel.receiver) or p {return Error(p.render())}
 cancelled <- w.cancel(task) or p {return Error(p.render())}
 match await w.join(task) {
  Ok(value)=>Error("missing cancellation"),
  Error(problem)=>match problem {
   w.JoinError.Cancelled()=>{w.close(channel.sender) or p {return Error(p.render())}; w.release_channel(channel) or p {return Error(p.render())}; Ok(42)},
   w.JoinError.Failed(reason)=>Error(reason), w.JoinError.InvalidHandle(fault)=>Error("handle")
  }
 }
}
async main():Unit {
 match await w.scope(@body,failure:w.FailurePolicy.Isolate()) {
  Ok(value)=>{written=await console.write_line("\${value}"); ()},
  Error(problem)=>{written=await console.write_error_line(problem.render()); await host.exit(1)}
 }
}`;
