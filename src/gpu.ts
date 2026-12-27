import { surfaceCanvas } from './surface'
import { cpu } from './cpu'
import fragment from './noir.frag?raw'

const vertex = `#version 300 es
void main(){
  gl_Position=vec4(gl_VertexID==1?3.:-1.,gl_VertexID==2?3.:-1.,0.,1.);
}`
let cached: HTMLCanvasElement | undefined
let context: ReturnType<typeof initialize> | undefined
export function invalidate() {
  cached = undefined
  if (context && !context.gl.isContextLost()) {
    const { surface, gl } = context
    surface.width = surface.height = 1
    gl.deleteTexture(context.texture)
    context.texture = createTexture(gl)
  }
}
function createTexture(gl: WebGL2RenderingContext) {
  const texture = gl.createTexture()
  const target = gl.TEXTURE_2D
  gl.bindTexture(target, texture)
  gl.texParameteri(target, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
  gl.texParameteri(target, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
  gl.texParameteri(target, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR)
  return texture
}
function initialize(keys: string[]) {
  const surface = surfaceCanvas()
  const gl = surface.getContext('webgl2', {
    alpha: true,
    antialias: false,
    premultipliedAlpha: false,
    depth: false,
    preserveDrawingBuffer: true,
  })
  if (!gl) return null
  surface.addEventListener('webglcontextlost', (event) => {
    event.preventDefault()
    invalidate()
  })
  surface.addEventListener('webglcontextrestored', () => {
    if (context?.surface === surface) {
      context = undefined
      invalidate()
    }
  })
  const program = gl.createProgram()!
  const declarations = keys
    .map(
      (k, i) =>
        '#define ' +
        (k === 'texture' ? 'texture_amount' : k) +
        ' params[' +
        i +
        ']',
    )
    .join('\n')
  const shader = fragment.replace(
    '// PARAMS',
    'uniform float params[' + keys.length + '];\n' + declarations,
  )
  for (const [type, src] of [
    [gl.VERTEX_SHADER, vertex],
    [gl.FRAGMENT_SHADER, shader],
  ] as const) {
    const object = gl.createShader(type)!
    gl.shaderSource(object, src)
    gl.compileShader(object)
    if (!gl.getShaderParameter(object, gl.COMPILE_STATUS))
      throw Error(gl.getShaderInfoLog(object) ?? 'Shader error')
    gl.attachShader(program, object)
    gl.deleteShader(object)
  }
  gl.linkProgram(program)
  if (!gl.getProgramParameter(program, gl.LINK_STATUS))
    throw Error(gl.getProgramInfoLog(program) ?? 'Program error')
  gl.useProgram(program)
  const texture = createTexture(gl)
  gl.disable(gl.DITHER)
  const limit = gl.getParameter(gl.MAX_TEXTURE_SIZE)
  const dim = gl.getUniformLocation(program, 'dim'),
    center = gl.getUniformLocation(program, 'center'),
    params = gl.getUniformLocation(program, 'params[0]')
  return { gl, surface, limit, dim, center, params, texture }
}
export function available(keys: string[]) {
  if (context === undefined) {
    try {
      context = initialize(keys)
    } catch (e) {
      console.warn(e)
      context = null
    }
  }
  return Boolean(context && !context.gl.isContextLost())
}
export function draw(
  source: HTMLCanvasElement,
  p: Record<string, number>,
  focus: [number, number],
) {
  if (!available(Object.keys(p)) || !context) return cpu(source, p, focus)
  const { gl, surface, limit, dim, center, params } = context
  const { width: w, height: h } = source
  if (w > limit || h > limit) throw Error('Choose a smaller resolution')
  if (cached !== source) {
    if (surface.width !== w) surface.width = w
    if (surface.height !== h) surface.height = h
    gl.viewport(0, 0, w, h)
    gl.uniform2f(dim, w, h)
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, source)
    gl.generateMipmap(gl.TEXTURE_2D)
    cached = source
  }
  gl.uniform2fv(center, focus)
  gl.uniform1fv(
    params,
    Object.values(p).map((v) => v / 100),
  )
  gl.drawArrays(gl.TRIANGLES, 0, 3)
  if (
    gl.getError() !== gl.NO_ERROR ||
    gl.drawingBufferWidth !== w ||
    gl.drawingBufferHeight !== h
  ) {
    invalidate()
    throw Error('Graphics memory unavailable. Choose a smaller resolution.')
  }
  return surface
}
