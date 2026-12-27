import { render } from './engine'
self.onmessage = async ({ data: { src, edit, scene, type, quality } }) => {
  try {
    const canvas = new OffscreenCanvas(src.width, src.height)
    canvas.getContext('2d')!.drawImage(src, 0, 0)
    src.close()
    const result = render(
      canvas as unknown as HTMLCanvasElement,
      edit,
      scene,
    ) as unknown as OffscreenCanvas
    const blob = await result.convertToBlob({ type, quality })
    self.postMessage({ blob })
  } catch (e) {
    self.postMessage({ error: String(e) })
  }
}
