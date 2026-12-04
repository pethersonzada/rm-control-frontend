import {describe,expect,it,vi} from "vitest";
import {createDeadline,waitWithSignal} from "./requestDeadline";
describe("prazo da requisição",()=>{
  it("interrompe uma promessa de autenticação que não responde",async()=>{
    const controller=new AbortController();
    const waiting=waitWithSignal(new Promise<string>(()=>{}),controller.signal);
    controller.abort(new DOMException("Prazo excedido","TimeoutError"));
    await expect(waiting).rejects.toMatchObject({name:"TimeoutError"});
  });
  it("preserva resultado e falha original",async()=>{
    const signal=new AbortController().signal;
    await expect(waitWithSignal(Promise.resolve("ok"),signal)).resolves.toBe("ok");
    await expect(waitWithSignal(Promise.reject(new Error("rede")),signal)).rejects.toThrow("rede");
  });
  it("respeita cancelamento anterior",async()=>{
    const controller=new AbortController();controller.abort();
    await expect(waitWithSignal(Promise.resolve("ok"),controller.signal)).rejects.toMatchObject({name:"AbortError"});
  });
});

it("encerra por tempo limite ou cancelamento e libera o temporizador",()=>{
  vi.useFakeTimers();
  try{
    const parent=new AbortController();
    const first=createDeadline(parent.signal,90);
    vi.advanceTimersByTime(90);
    expect(first.signal.reason.name).toBe("TimeoutError");
    first.dispose();
    const second=createDeadline(parent.signal,90);
    parent.abort();expect(second.signal.aborted).toBe(true);
    second.dispose();
    const third=createDeadline(undefined,90);
    third.dispose();vi.advanceTimersByTime(90);
    expect(third.signal.aborted).toBe(false);
    expect(vi.getTimerCount()).toBe(0);
  }finally{vi.useRealTimers();}
});
