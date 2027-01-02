const imports=`import stdlib/workers as w
import stdlib/workers/scope::{ScopeError.Fault}
import stdlib/console/async as console
import stdlib/filesystem/async as files
import stdlib/process/async as process
import stdlib/path as path
import stdlib/time/async as time
`;
export const hostOutput=imports+`async task(n:Nat):Result[Nat,Str] {
 await console.write_line("worker output") or p {return Error(p.render())}
 Ok(n)
}
async body(s:w.Scope):Result[Nat,Str] {
 t <- w.spawn(s,@task,42) or p {return Error(p.render())}
 n <- await w.join(t) or p {return Error(p.render())}
 Ok(n)
}
async main():Unit {
 match await w.scope(@body) {Ok(n)=>{written=await console.write_line("\${n}"); ()},Error(p)=>{written=await console.write_line("wrong"); ()}}
}`;
const operations={
 filesystem:'r=await files.read(path.current(),1)',
 input:'r=await console.read(1)',
 process:'r=await process.run({executable:path.current(),arguments:[],stdin:"".encode_utf8(),working_directory:path.current(),environment:process.ExactEnvironment([]),timeout:time.seconds(1),output_limit:1})',
 timer:'r=await time.sleep(time.milliseconds(1))'
};
export const hostRefusals=Object.entries(operations).map(([name,operation])=>[name,imports+`async body(s:w.Scope):Result[Nat,Str] {
 ${operation}
 await console.write_line("MUST NOT CONTINUE") or p {return Error(p.render())}
 Ok(0)
}
async main():Unit {
 outcome=await w.scope(@body)
 match outcome {Error(p)=>{message=match p {w.ScopeError.Fault(fault)=>"refused",w.ScopeError.AtCapacity(limit)=>"capacity",w.ScopeError.InvalidOptions(problem)=>"options",w.ScopeError.DeadlineBeforeStart()=>"before",w.ScopeError.Deadline()=>"deadline",w.ScopeError.Cancelled()=>"cancelled",w.ScopeError.Body(problem)=>"body",w.ScopeError.TaskFailed(problem)=>"task",w.ScopeError.UnobservedFailure(problem)=>"unobserved"}; written=await console.write_line(message); ()},Ok(n)=>{written=await console.write_line("wrong success"); ()}}
}`]);
