const prelude=`import stdlib/workers as w
import stdlib/console/async as console
import stdlib/host/async as host
`;
const main=body=>prelude+`async main():Unit {${body}\n ignored=await console.write_line("ok");()}`;
export const mapCases=[
 ['captured-order',main(`factor=7
 handler=async (n:Nat):Result[Nat,Str] => Ok(n*factor)
 report <- await w.map([3,1,2],handler) or p {await host.exit(1)}
 if report.outcomes!=[w.MapOutcome.Succeeded(21),w.MapOutcome.Succeeded(7),w.MapOutcome.Succeeded(14)] || report.stopped {await host.exit(2)}`)],
 ['typed-errors',prelude+`enum Problem { Odd(Nat) }
 async even(n:Nat):Result[Nat,Problem] {if n%2==1 {Error(Odd(n))} else {Ok(n)}}
 async main():Unit {
 report <- await w.map([1,2,3],@even,options:{..w.map_defaults(),policy:w.MapPolicy.CollectErrors(),capacity:1}) or p {await host.exit(1)}
 if report.outcomes!=[w.MapOutcome.Failed(Odd(1)),w.MapOutcome.Succeeded(2),w.MapOutcome.Failed(Odd(3))] || report.stopped {await host.exit(2)}
 ignored=await console.write_line("ok");()}`],
 ['stop',prelude+`async fail(n:Nat):Result[Nat,Str] {if n==0 {Error("stop")} else {while true {} Ok(n)}}
 async main():Unit {
 report <- await w.map([0,1,2,3],@fail,options:{..w.map_defaults(),jobs:1,capacity:1}) or p {await host.exit(1)}
 if !report.stopped || report.outcomes[0]!=w.MapOutcome.Failed("stop") || report.outcomes[3]!=w.MapOutcome.NotStarted() {await host.exit(2)}
 ignored=await console.write_line("ok");()}`],
 ['retention',main(`handler=async (n:Nat):Result[Str,Str] => Ok("${'x'.repeat(512)}")
 result=await w.map([1,2,3,4,5,6,7,8,9,10,11,12,13,14,15,16],handler,options:{..w.map_defaults(),report_bytes:4096})
 match result {Ok(report)=>await host.exit(1),Error(problem)=>{if !problem.render().starts_with("Map report exceeds") {await host.exit(2)}}}`)],
 ['state-refused',prelude+`import stdlib/state/async as state
 async main():Unit {
 cell=await state.create(7)
 handler=async (n:Nat):Result[Nat,Str] => {value=await state.read(cell);ignored=await console.write_line("MUST NOT RUN");Ok(n+value)}
 result=await w.map([1],handler)
 match result {Ok(report)=>await host.exit(1),Error(problem)=>()}
 ignored=await console.write_line("ok");()}`],
 ['borrowed-endpoint',prelude+`async body(owner:w.Scope):Result[Nat,Str] {
 messages <- w.channel[Nat](owner,2) or p {return Error(p.render())}
 output=messages.sender
 handler=async (n:Nat):Result[Nat,Str] => {await w.send(output,n) or p {return Error(p.render())};Ok(n)}
 report <- await w.map([7,9],handler) or p {return Error(p.render())}
 if report.outcomes!=[w.MapOutcome.Succeeded(7),w.MapOutcome.Succeeded(9)] {return Error("report")}
 w.close(output) or p {return Error(p.render())}
 mut total=0
 while true {next <- await w.receive(messages.receiver) or p {return Error(p.render())};match next {None()=>{break},Some(n)=>{total+=n}}}
 Ok(total)
 }
 async main():Unit {if await w.scope(@body)!=Ok(16) {await host.exit(1)};ignored=await console.write_line("ok");()}`]
];
export const mapLoop=prelude+`async forever(n:Nat):Result[Nat,Str] {while true {} Ok(n)}
 async main():Unit {report=await w.map([1,2],@forever);()}`;
