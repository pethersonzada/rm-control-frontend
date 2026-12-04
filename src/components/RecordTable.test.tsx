import "@testing-library/jest-dom/vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { RecordTable } from "./RecordTable";
import { demoPreview } from "../services/demo";

afterEach(cleanup);

it("expõe a expansão e o valor informado do item", () => {
  render(<RecordTable records={demoPreview("details").records} />);
  const button = screen.getByRole("button", { name: "90001" });
  expect(button).toHaveAttribute("aria-expanded", "false");
  fireEvent.click(button);
  expect(button).toHaveAttribute("aria-expanded", "true");
  expect(screen.getByText(/R\$ 20,10/)).toBeInTheDocument();
  expect(screen.getByText(/BDV 321/)).toBeInTheDocument();
});

it("distingue o acompanhamento, o status oficial e a decisão do produto",()=>{
  const record=demoPreview("details").records[0];
  render(<RecordTable records={[{...record,status:"PENDENTE",official_status:"FINALIZADO",
    items:record.items.map(item=>({...item,official_approval:"REPROVADO" as const}))}]}/>);
  fireEvent.click(screen.getByRole("button",{name:record.code}));
  expect(screen.getByText(/Acompanhamento: Pendente · Status oficial: Finalizado/)).toBeInTheDocument();
  expect(screen.getByRole("region",{name:"Produtos do chamado"})).toHaveTextContent("Reprovado");
});

it("permite revisar motivo, status e quantidade sem abrir outro formulário",()=>{
  const record=demoPreview("details").records[0];
  const changes: typeof record[]=[];
  render(<RecordTable records={[record]} onEdit={value=>changes.push(value)}/>);
  fireEvent.change(screen.getByLabelText("Motivo "+record.code),{target:{value:"SOBRA"}});
  expect(changes.at(-1)?.reason).toBe("SOBRA");
  fireEvent.click(screen.getByRole("button",{name:record.code}));
  fireEvent.change(screen.getByLabelText("Quantidade "+record.items[0].code),{target:{value:"3"}});
  expect(changes.at(-1)?.items[0].quantity).toBe("3");
});

it("evita repetição de gravação e confirma a atualização na área do chamado",async()=>{
  const record=demoPreview("details").records[0];
  const target=record.status==="PENDENTE"?"EM ANALISE":"PENDENTE";
  let finish!:()=>void;
  const save=vi.fn(()=>new Promise<void>(resolve=>{finish=resolve;}));
  render(<RecordTable records={[record]} onStatus={save}/>);
  fireEvent.click(screen.getByRole("button",{name:record.code}));
  fireEvent.change(screen.getByLabelText("Novo status"),{target:{value:target}});
  const form=screen.getByRole("button",{name:"Salvar status"}).closest("form")!;
  fireEvent.submit(form);fireEvent.submit(form);
  expect(save).toHaveBeenCalledTimes(1);
  finish();
  await waitFor(()=>expect(screen.getByRole("status")).toHaveTextContent("Status atualizado."));
});
