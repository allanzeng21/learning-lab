// Runs a Lesson 16 engine.py beside the site's order book and shows the first step where they differ.
//   node tests/compare_engine.mjs <path to engine.py>
// It reports what should have happened, never how to write it: this repo holds no Python solution.
import fs from "node:fs";
import path from "node:path";
import {spawnSync} from "node:child_process";
import {isDeepStrictEqual} from "node:util";
import {fileURLToPath} from "node:url";

export const ENGINE_SOURCE=fs.readFileSync(new URL("../site/js/orderbook-engine.js",import.meta.url),"utf8");
export const loadEngine=(source=ENGINE_SOURCE)=>new Function(source.replace(/^export /gm,"")+"\nreturn {createBook,OPENING,randomFrom,nextAction};")();

// Every part starts with an empty book. Short, named parts come first, so a mistake shows up in the smallest case.
const SCRIPTED={
  "Lesson 16 demo":[["submit","s1","SELL",100,10010],["submit","s2","SELL",50,10005],["submit","s3","SELL",70,10005],["submit","b1","BUY",80,9995],["submit","b2","BUY",40,9990],
    ["submit","b3","BUY",90,10005],["cancel","s3"],["cancel","s3"],["submit","m1","SELL",100,null],["submit","b4","BUY",120,10010]],
  "trades at the resting price":[["submit","s1","SELL",10,100],["submit","b1","BUY",4,105],["submit","b2","BUY",20,103],["submit","s2","SELL",5,90]],
  "a partly filled order keeps its place":[["submit","b1","BUY",30,100],["submit","b2","BUY",30,100],["submit","s1","SELL",10,100],["submit","s2","SELL",30,100]],
  "a market order never rests":[["submit","m1","BUY",5,null],["submit","s1","SELL",10,100],["submit","s2","SELL",10,102],["submit","m2","BUY",25,null],["submit","s3","SELL",5,101]],
  "cancelled orders never fill":[["submit","s1","SELL",10,100],["submit","s2","SELL",10,100],["submit","s3","SELL",10,101],["cancel","s1"],["cancel","nobody"],["submit","b1","BUY",15,101],["cancel","s2"],["submit","s4","SELL",10,100]],
  "bad input changes nothing":[["submit","s1","SELL",10,100],["submit","x","HOLD",10,100],["submit","x","BUY",0,100],["submit","x","BUY",-5,100],["submit","s1","BUY",10,100],["submit","b1","BUY",10,100],["submit","s1","SELL",3,100]],
};

export function script(){
  const {createBook,randomFrom,nextAction}=loadEngine(),parts=Object.entries(SCRIPTED);
  for(let seed=1;seed<=5;seed++){
    const book=createBook(),random=randomFrom(seed),steps=[];
    for(let i=1;i<=60;i++){
      const a=nextAction(book,random);
      if(a.cancel){book.cancel(a.cancel);steps.push(["cancel",a.cancel]);}
      else{book.submit("t"+i,a.side,a.qty,a.price);steps.push(["submit","t"+i,a.side,a.qty,a.price]);}
    }
    parts.push(["simulated traders "+seed,steps]);
  }
  return parts;
}

// One entry per step, in script order: {result, best_bid, best_ask, bids, asks}.
export function siteAnswers(parts,{createBook}=loadEngine()){
  return parts.flatMap(([,steps])=>{
    const book=createBook(),levels=side=>book.depth(side).map(l=>[l.price,l.qty]);
    return steps.map(([call,id,side,qty,price])=>{
      let result;
      if(call==="cancel")result=book.cancel(id);
      else try{result=book.submit(id,side,qty,price).trades.map(t=>[...(side==="BUY"?[id,t.restingId]:[t.restingId,id]),t.price,t.qty]);}catch{result="ValueError";}
      const bids=levels("BUY"),asks=levels("SELL");
      return {result,best_bid:bids[0]?.[0]??null,best_ask:asks[0]?.[0]??null,bids,asks};
    });
  });
}

// One line of JSON per step, flushed, so an endless loop still shows which step it was on.
const DRIVER=`
import contextlib, importlib.util, json, sys
parts = json.load(sys.stdin)
def attempt(work):
    try:
        with contextlib.redirect_stdout(sys.stderr):
            return work()
    except ValueError:
        return "ValueError"
    except Exception as error:
        return f"{type(error).__name__}: {error}"
spec = importlib.util.spec_from_file_location("engine", sys.argv[1])
module = sys.modules["engine"] = importlib.util.module_from_spec(spec)
with contextlib.redirect_stdout(sys.stderr):
    spec.loader.exec_module(module)
for _, steps in parts:
    with contextlib.redirect_stdout(sys.stderr):
        engine = module.Engine()
    for call, *args in steps:
        def act():
            got = getattr(engine, call)(*args)
            return [[t.buy_id, t.sell_id, t.price, t.qty] for t in got] if isinstance(got, list) else got
        answer = {"result": attempt(act), "best_bid": attempt(engine.best_bid), "best_ask": attempt(engine.best_ask),
                  "bids": attempt(lambda: engine.depth("BUY")), "asks": attempt(lambda: engine.depth("SELL"))}
        print(json.dumps(answer, default=repr), flush=True)
`;
export function pythonAnswers(file,parts,timeout=20000){
  const run=spawnSync(process.env.PYTHON||"python3",["-c",DRIVER,path.resolve(file)],{input:JSON.stringify(parts),encoding:"utf8",timeout,maxBuffer:1<<26});
  const stopped=run.error?.code==="ETIMEDOUT"?`no answer within ${timeout/1000} seconds (an endless loop?)`:run.error?String(run.error):run.stderr.trim().split("\n").at(-1)||"the engine stopped early";
  // The last piece is empty, or half a line if the engine was stopped while writing.
  return {answers:run.stdout?run.stdout.split("\n").slice(0,-1).map(line=>JSON.parse(line)):[],stopped};
}

const python=([call,id,side,qty,price])=>call==="cancel"?`cancel("${id}")`:`submit("${id}", "${side}", ${qty}${price===null?"":`, ${price}`})`;
const LABEL={result:"returned",best_bid:"best_bid()",best_ask:"best_ask()",bids:'depth("BUY")',asks:'depth("SELL")'};

// null when every step agrees, otherwise the first one that doesn't.
export function firstMismatch(parts,want,got,stopped="no answer"){
  let n=0;
  for(const [part,steps] of parts)for(let i=0;i<steps.length;i++,n++){
    const where={part,step:i+1,call:python(steps[i]),before:steps.slice(0,i).map(python)};
    if(!got[n])return {...where,what:"stopped",want:want[n].result,got:stopped};
    for(const key in LABEL)if(!isDeepStrictEqual(got[n][key],want[n][key]))return {...where,what:LABEL[key],want:want[n][key],got:got[n][key]};
  }
  return null;
}

if(process.argv[1]&&fs.realpathSync(process.argv[1])===fileURLToPath(import.meta.url)){
  const file=process.argv[2];
  if(!file||!fs.existsSync(file)){console.error("Usage: node tests/compare_engine.mjs <path to engine.py>");process.exit(2);}
  const parts=script(),want=siteAnswers(parts),{answers,stopped}=pythonAnswers(file,parts),miss=firstMismatch(parts,want,answers,stopped);
  if(!miss)console.log(`All ${want.length} steps match.`);
  else{
    console.log(`First mismatch: ${miss.part}, step ${miss.step}\n\n  e = Engine()`);
    for(const call of miss.before)console.log(`  e.${call}`);
    console.log(`  e.${miss.call}   <-- here\n\n${miss.what}\n  expected ${JSON.stringify(miss.want)}\n  got      ${JSON.stringify(miss.got)}`);
    if(miss.what==="returned"&&Array.isArray(miss.want))console.log("\nTrades are [buy_id, sell_id, price, qty].");
    process.exitCode=1;
  }
}
