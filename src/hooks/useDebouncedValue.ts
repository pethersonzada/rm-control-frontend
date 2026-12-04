import {useEffect,useState} from "react";

export function useDebouncedValue<T>(value:T,delay:number):T {
  const [settled,setSettled]=useState(value);
  useEffect(()=>{
    const id=window.setTimeout(()=>setSettled(value),delay);
    return ()=>window.clearTimeout(id);
  },[value,delay]);
  return settled;
}
