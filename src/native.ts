import { Capacitor, registerPlugin } from '@capacitor/core'

interface MediaBridge {
  pick(): Promise<{ uri: string }>
  append(options: { data: string; offset: number }): Promise<void>
  finish(options: {
    name: string
    mime: string
    share: boolean
    size: number
  }): Promise<void>
  discard(options: { all: boolean }): Promise<void>
  minimize(): Promise<void>
}

const media = registerPlugin<MediaBridge>('NoirMedia')
export const native = Capacitor.getPlatform() === 'android'

export function onBack(callback: () => void | boolean) {
  if (native)
    window.addEventListener('noir-back', () => {
      if (callback() === false) void media.minimize()
    })
}

export async function pick(): Promise<Blob> {
  const { uri } = await media.pick()
  if (!uri) throw new DOMException('No photo selected', 'AbortError')
  const response = await fetch(Capacitor.convertFileSrc(uri))
  if (!response.ok)
    throw new Error('Unable to read this photo. Try a local file.')
  const photo = await response.blob()
  if (!photo.size) throw new Error('Empty photo. Choose another file.')
  return photo
}

// Limit transient strings crossing the native bridge on large PNG exports.
let saving = false
export async function clearMedia() {
  if (saving) throw new Error('Wait until the current export finishes.')
  if (native) await media.discard({ all: true })
}
export async function save(blob: Blob, name: string, share: boolean) {
  if (saving || !blob.size)
    throw new Error('Export unavailable. Please try again.')
  saving = true
  try {
    const chunk = 256 * 1024
    for (let offset = 0; offset < blob.size; offset += chunk) {
      const data = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader()
        reader.onload = () => resolve(String(reader.result).split(',')[1]!)
        reader.onerror = () => reject(reader.error)
        reader.readAsDataURL(blob.slice(offset, offset + chunk))
      })
      await media.append({ data, offset })
    }
    await media.finish({ name, mime: blob.type, share, size: blob.size })
  } catch (error) {
    await media.discard({ all: false }).catch(() => {})
    throw error
  } finally {
    saving = false
  }
}
