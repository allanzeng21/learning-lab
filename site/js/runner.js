// Owns the Pyodide worker. Recover lazily after timeouts, crashes or failed startup.
export const TIMEOUT_MS = 5000;
const INIT_TIMEOUT_MS=60000, PACKAGE_TIMEOUT_MS=90000;
const workerUrl = new URL("./py-worker.js", import.meta.url);
const checkerUrl = new URL("../py/checker.py", import.meta.url).href;
let worker=null,ready=null,nextId=1,queue=Promise.resolve();
const pending=new Map(),statusListeners=new Set();
export function onStatus(fn){statusListeners.add(fn);}
function status(state,text){statusListeners.forEach(fn=>fn(state,text));}
function stop(error){
  const w=worker;worker=null;ready=null;
  if(w)w.terminate();
  pending.forEach(p=>p.reject(error));pending.clear();
}
function send(msg){
  const id=nextId++;
  return new Promise((resolve,reject)=>{
    pending.set(id,{resolve,reject});
    try{worker.postMessage({...msg,id});}
    catch(err){pending.delete(id);reject(err);}
  });
}
async function deadline(promise,ms,error){
  let timer;
  try{return await Promise.race([promise,new Promise((_,reject)=>{timer=setTimeout(()=>reject(error),ms);})]);}
  finally{clearTimeout(timer);}
}
function start(){
  status("loading","Loading Python… (first time takes a few seconds)");
  let current;
  try{current=new Worker(workerUrl);}
  catch(err){status("error","Python failed to start: "+err.message);return Promise.reject(err);}
  worker=current;
  current.onmessage=e=>{
    if(worker!==current)return;
    const p=pending.get(e.data.id);if(!p)return;
    pending.delete(e.data.id);
    e.data.ok?p.resolve(e.data.result):p.reject(new Error(e.data.error));
  };
  current.onerror=e=>{
    if(worker!==current)return;
    const error=new Error(e.message||"Python worker crashed");
    stop(error);status("error",error.message+"; retry Run or Check.");
  };
  ready=deadline(send({type:"init",checkerUrl}),INIT_TIMEOUT_MS,new Error("Python startup timed out")).then(
    ()=>status("ready","Python ready"),
    err=>{if(worker===current){stop(err);status("error","Python failed to load: "+err.message+"; retry Run or Check.");}throw err;}
  );
  ready.catch(()=>{}); // callers can still await the original rejection
  return ready;
}
export function warmUp(){
  const p=worker?ready:start();p.catch(()=>{});return p;
}
async function job(type,payload){
  await warmUp();
  if(payload.packages?.length){
    status("loading","Loading "+payload.packages.join(", ")+"…");
    try{await deadline(send({type:"packages",packages:payload.packages}),PACKAGE_TIMEOUT_MS,new Error("Package loading timed out"));}
    catch(err){stop(err);status("error","Package loading failed: "+err.message+"; retry Run or Check.");throw err;}
    status("ready","Python ready");
  }
  const timeout=new Error("Python execution timed out");
  const {seconds=TIMEOUT_MS/1000,...msg}=payload;const current=worker;
  try{return await deadline(send({type,...msg}),seconds*1000,timeout);}
  catch(err){
    // Restart now, so Python is ready again by the time the learner has fixed the loop.
    if(err===timeout){stop(err);warmUp();return {timedOut:true,seconds};}
    // checker.py catches Python errors, so this one broke Python itself: nothing would run until a restart.
    if(worker===current){stop(err);warmUp();throw new Error(`Python crashed (${err.message}) and is restarting. Your code is still here. Very deep recursion can cause this.`);}
    throw err;
  }
}
function enqueue(type,payload){
  const p=queue.then(()=>job(type,payload));queue=p.catch(()=>{});return p;
}
// The Stop button. The code that was running rejects with "Stopped."
export function stopPython(){stop(new Error("Stopped."));warmUp();}
// opts: files, packages, and for labs `lab` (path, argv, outputs, import_only) and `seconds` (time limit).
const payload=(code,{files,packages,lab,seconds})=>({code,files,packages,lab,seconds});
export const runPython=(code,opts={})=>enqueue("run",payload(code,opts));
export const checkPython=(code,tests,opts={})=>enqueue("check",{...payload(code,opts),tests});
