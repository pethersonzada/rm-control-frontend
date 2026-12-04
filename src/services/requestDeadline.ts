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
