import { Component, type ErrorInfo, type ReactNode } from 'react'

interface Props {
  children: ReactNode
  fallback: ReactNode
}

interface State {
  failed: boolean
}

function hasWebGLSupport(): boolean {
  if (typeof document === 'undefined') return false
  try {
    const canvas = document.createElement('canvas')
    const context = canvas.getContext('webgl2') ?? canvas.getContext('webgl')
    return Boolean(context)
  } catch {
    return false
  }
}

/**
 * Error boundary plus WebGL capability/context-loss guard for the 3D canvases.
 *
 * React error boundaries catch render/lifecycle failures but not a lost WebGL
 * context. The capability check avoids mounting a scene when the browser has no
 * WebGL context, and the capture listener catches `webglcontextlost` from the
 * canvas and swaps to the same styled 2D fallback. When WebGL is healthy, this
 * component renders a `display: contents` wrapper so the scene layout is
 * unchanged.
 */
export class SceneBoundary extends Component<Props, State> {
  private node: HTMLDivElement | null = null

  constructor(props: Props) {
    super(props)
    this.state = { failed: !hasWebGLSupport() }
  }

  static getDerivedStateFromError(): State {
    return { failed: true }
  }

  componentDidMount() {
    this.node?.addEventListener('webglcontextlost', this.handleContextLost, true)
  }

  componentWillUnmount() {
    this.node?.removeEventListener('webglcontextlost', this.handleContextLost, true)
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.warn('3D scene failed, using 2D fallback.', error, info)
  }

  private handleContextLost = (event: Event) => {
    event.preventDefault()
    console.warn('WebGL context lost, using 2D fallback.')
    this.setState({ failed: true })
  }

  render() {
    if (this.state.failed) return this.props.fallback
    return (
      <div ref={(node) => { this.node = node }} className="contents">
        {this.props.children}
      </div>
    )
  }
}
