import "@testing-library/jest-dom/vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { InstitutionalWorkbook } from "./InstitutionalWorkbook";

const mocks=vi.hoisted(()=>({plan:vi.fn(),fill:vi.fn(),copy:vi.fn()}));
vi.mock("../hooks/workspace",()=>({useWorkspace:()=>({
  remote:{institutionalPlan:mocks.plan,institutionalFill:mocks.fill},identity:{role:"importer",stores:["2"]}
})}));
afterEach(()=>{cleanup();vi.clearAllMocks();});
it("mostra os intervalos reais e copia o TSV do bloco selecionado",async()=>{
  Object.defineProperty(navigator,"clipboard",{configurable:true,value:{writeText:mocks.copy.mockResolvedValue(undefined)}});
  mocks.plan.mockResolvedValue({inserted:2,updated:0,warnings:[],fingerprint:"abc",blocks:[{range:"A9:D10",text:"a\tb\r\nc\td"}]});
  render(<InstitutionalWorkbook standalone storeNames={{"2":"Exemplo"}}/>);
  fireEvent.change(screen.getByLabelText("Planilha institucional"),{target:{files:[new File(["x"],"modelo.xlsx")]}});
  const submit=screen.getByRole("button",{name:"Analisar destinos e alterações"});
  expect(submit).toBeEnabled();
  fireEvent.submit(submit.closest("form")!);
  await screen.findByText("A9:D10");
  fireEvent.click(screen.getByRole("button",{name:"Copiar A9:D10"}));
  await waitFor(()=>expect(mocks.copy).toHaveBeenCalledWith("a\tb\r\nc\td"));
  expect(screen.getByRole("status")).toHaveTextContent("Copiado para o Excel");
  expect(screen.getByRole("button",{name:"Copiar A9:D10"})).toHaveAttribute("data-copied","true");
  expect(screen.getByRole("button",{name:"Gerar Excel institucional atualizado"})).toBeEnabled();
});

it("não mantém confirmação de cópia após falha na área de transferência",async()=>{
  Object.defineProperty(navigator,"clipboard",{configurable:true,value:{writeText:mocks.copy.mockResolvedValueOnce(undefined).mockRejectedValueOnce(new Error("permissão"))}});
  mocks.plan.mockResolvedValue({inserted:1,updated:0,warnings:[],fingerprint:"abc",blocks:[{range:"A9:D9",text:"a\tb"}]});
  render(<InstitutionalWorkbook standalone storeNames={{"2":"Exemplo"}}/>);
  fireEvent.change(screen.getByLabelText("Planilha institucional"),{target:{files:[new File(["x"],"modelo.xlsx")]}});
  fireEvent.submit(screen.getByRole("button",{name:"Analisar destinos e alterações"}).closest("form")!);
  const copy=await screen.findByRole("button",{name:"Copiar A9:D9"});
  fireEvent.click(copy);await waitFor(()=>expect(copy).toHaveAttribute("data-copied","true"));
  fireEvent.click(copy);await waitFor(()=>expect(screen.getByRole("alert")).toHaveTextContent("área de transferência"));
  expect(copy).toHaveAttribute("data-copied","false");
  expect(screen.queryByRole("status")).not.toBeInTheDocument();
});

it("bloqueia exportação legada de mudanças de situação sem triagem",async()=>{
 mocks.plan.mockResolvedValue({inserted:0,updated:1,warnings:[],fingerprint:"abc",blocks:[{range:"L8",text:"FINALIZADO"}]});
 render(<InstitutionalWorkbook standalone storeNames={{"2":"Exemplo"}}/>);
 fireEvent.change(screen.getByLabelText("Planilha institucional"),{target:{files:[new File(["x"],"modelo.xlsx")]}});
 fireEvent.submit(screen.getByRole("button",{name:"Analisar destinos e alterações"}).closest("form")!);
 await screen.findByRole("alert");
 expect(screen.queryByRole("button",{name:"Copiar L8"})).not.toBeInTheDocument();
 expect(screen.queryByRole("button",{name:"Gerar Excel institucional atualizado"})).not.toBeInTheDocument();
});