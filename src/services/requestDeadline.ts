/** Abort a waiting client operation even if token retrieval itself cannot be cancelled. */
export function waitWithSignal<T>(work:Promise<T>,signal:AbortSignal):Promise<T>{
  return new Promise<T>((resolve,reject)=>{
    const abort=()=>{signal.removeEventListener("abort",abort);reject(signal.reason);};
    signal.addEventListener("abort",abort,{once:true});
    work.then(value=>{signal.removeEventListener("abort",abort);resolve(value);},
      error=>{signal.removeEventListener("abort",abort);reject(error);});
    if(signal.aborted)abort();
  });
}

export function createDeadline(parent:AbortSignal|null|undefined,timeout:number){
  const controller=new AbortController();
  const cancel=()=>controller.abort(parent?.reason);
  if(parent?.aborted)cancel();else parent?.addEventListener("abort",cancel,{once:true});
  const timer=setTimeout(()=>controller.abort(new DOMException("Tempo limite","TimeoutError")),timeout);
  return {signal:controller.signal,dispose(){clearTimeout(timer);parent?.removeEventListener("abort",cancel);}};
}
