import {Component,type ReactNode} from "react";

/** Keep the navigation usable if a page fails to render, without retrying writes. */
export class RouteBoundary extends Component<{children:ReactNode},{failed:boolean}>{
  state={failed:false};
  static getDerivedStateFromError(){return {failed:true};}
  render(){
    if(this.state.failed)return <section className="form-section stack"><h2>Não foi possível abrir esta tela</h2><p role="alert" className="error">Os dados ainda não salvos podem ser perdidos. Confira as gravações anteriores antes de reenviar.</p><div className="actions"><button onClick={()=>window.location.reload()}>Recarregar página</button></div></section>;
    return this.props.children;
  }
}
