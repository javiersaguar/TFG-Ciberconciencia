import { Component, type ReactNode } from 'react'

/** Si una escena 3D no se puede crear o se rompe, avisa para enseñar lo mismo en plano. */
export class SinWebGL extends Component<{ alFallar: () => void; children: ReactNode }, { fallo: boolean }> {
  state = { fallo: false }
  static getDerivedStateFromError() {
    return { fallo: true }
  }
  componentDidCatch() {
    this.props.alFallar()
  }
  render() {
    return this.state.fallo ? null : this.props.children
  }
}
