import fs from 'node:fs';
import path from 'node:path';
export const coreRoot=path.resolve(process.env.PANACKELTY_CORE_SOURCE || 'core');
export const workerSource=fs.readFileSync(path.join(coreRoot,'examples/concurrency/scoped_worker/main.panack'),'utf8');
export const workerRecovery=`import stdlib/workers as w
import stdlib/console/async as console
import stdlib/host/async as host
async fail(value:Nat):Result[Nat,Str] {Error("expected")}
async body(scope:w.Scope):Result[Nat,Str] {
 task <- w.spawn(scope,@fail,21) or p {return Error(p.render())}
 match await w.join(task) {
  Ok(value)=>Error("missing failure"),
  Error(problem)=>match problem {
   w.JoinError.Failed(reason)=>if reason=="expected" {Ok(42)} else {Error(reason)},
   w.JoinError.Cancelled()=>Error("cancelled"), w.JoinError.InvalidHandle(fault)=>Error("handle")
  }
 }
}
async main():Unit {
 match await w.scope(@body,failure:w.FailurePolicy.Isolate()) {
  Ok(value)=>{written=await console.write_line("\${value}"); ()},
  Error(problem)=>{written=await console.write_error_line(problem.render()); await host.exit(1)}
 }
}`;
export const workerCancellation=workerRecovery
 .replace('Error("expected")','while true {} Ok(value)')
 .replace(' match await w.join(task)', ' stopped <- w.cancel(task) or p {return Error(p.render())}\n match await w.join(task)')
 .replace('w.JoinError.Cancelled()=>Error("cancelled")','w.JoinError.Cancelled()=>Ok(42)');
export const workerUnsupported=workerSource.replace('Ok(value * 2)', 'written=await console.write_line("forbidden"); Ok(value * 2)');
export const workerLoop=workerSource.replace('Ok(value * 2)', 'while true {} Ok(value * 2)');
