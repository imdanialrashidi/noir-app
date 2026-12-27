import { drawFrame } from './photo'
import { render } from './engine'
self.onmessage = async ({
  data: { src, width, height, frame, edit, scene, type, quality },
}) => {
  try {
    const canvas = new OffscreenCanvas(width, height)
    drawFrame(canvas, src, frame)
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
