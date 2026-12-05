import { Component, type ReactNode } from 'react'
import Icono from '../components/Icono'

/** Evita que un fallo de render deje la pantalla en blanco; ofrece volver a intentarlo sin perder la sesión. */
export default class LimiteError extends Component<{ children: ReactNode; onReiniciar?: () => void }, { error: boolean }> {
  state = { error: false }
  static getDerivedStateFromError() { return { error: true } }
  componentDidCatch(e: unknown) { console.error(e) }
  render() {
    if (!this.state.error) return this.props.children
    return <div className="pagina pagina-estrecha"><div className="tarjeta estado-vacio">
      <span className="estado-icono"><Icono nombre="alerta" /></span><h3>Algo no salió como esperábamos</h3>
      <p>Tus datos y tu viaje están a salvo en el servidor. Vuelve a cargar esta sección.</p>
      <div className="acciones"><button className="btn btn-primario" onClick={() => { this.setState({ error: false }); this.props.onReiniciar?.() }}>Volver a intentar</button></div>
    </div></div>
  }
}
