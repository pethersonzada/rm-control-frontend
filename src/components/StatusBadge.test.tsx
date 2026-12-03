import "@testing-library/jest-dom/vitest";
import {cleanup,render,screen} from "@testing-library/react";
import {afterEach,expect,it} from "vitest";
import {StatusBadge} from "./StatusBadge";
afterEach(cleanup);
it("distingue finalização, aprovação, pendência e reprovação com rótulos explícitos",()=>{
  render(<>{["FINALIZADO","APROVADO","PENDENTE","REPROVADO","DIVERGENTE"].map(status=><StatusBadge key={status} status={status}/>)}</>);
  for(const [label,tone] of [["Finalizado","completed"],["Aprovado","approved"],["Pendente","pending"],["Reprovado","rejected"],["DIVERGENTE","rejected"]])expect(screen.getByText(label)).toHaveAttribute("data-tone",tone);
});
