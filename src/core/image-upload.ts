const MAX_IMAGE_DIMENSION = 1600
const IMAGE_QUALITY = 0.85

function readFile(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(typeof reader.result === 'string' ? reader.result : '')
    reader.onerror = () => reject(reader.error ?? new Error('image_read_failed'))
    reader.readAsDataURL(file)
  })
}

function loadImage(source: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new Image()
    image.onload = () => resolve(image)
    image.onerror = () => reject(new Error('image_decode_failed'))
    image.src = source
  })
}

export async function optimizeImageFile(file: File): Promise<string> {
  const source = await readFile(file)
  if (!source || file.type === 'image/svg+xml' || file.size <= 512 * 1024) return source
  try {
    const image = await loadImage(source)
    const scale = Math.min(1, MAX_IMAGE_DIMENSION / Math.max(image.naturalWidth, image.naturalHeight))
    if (scale >= 1) return source
    const canvas = document.createElement('canvas')
    canvas.width = Math.max(1, Math.round(image.naturalWidth * scale))
    canvas.height = Math.max(1, Math.round(image.naturalHeight * scale))
    const context = canvas.getContext('2d')
    if (!context) return source
    context.drawImage(image, 0, 0, canvas.width, canvas.height)
    return canvas.toDataURL('image/webp', IMAGE_QUALITY)
  } catch {
    return source
  }
}
