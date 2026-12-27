// The renderer uses only drawing APIs shared by both canvas implementations.
export const surfaceCanvas = () =>
  typeof document === 'undefined'
    ? (new OffscreenCanvas(1, 1) as unknown as HTMLCanvasElement)
    : document.createElement('canvas')
