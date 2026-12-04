import {describe,expect,it} from "vitest";
import {waitWithSignal} from "./requestDeadline";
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
