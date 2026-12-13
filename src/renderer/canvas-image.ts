import { imageMime, type ImageEntity, type Point } from '../domain/canvas'

export function imageSource({ mime, data }: ImageEntity) {
  return `data:${mime};base64,${data}`
}

export async function readLocalImage(file: File, center: Point): Promise<ImageEntity> {
  const buffer = await file.arrayBuffer()
  const mime = imageMime(new Uint8Array(buffer))
  if (!mime) throw new Error('Escolha uma imagem PNG, JPEG ou WebP.')
  const blob = new Blob([buffer], { type: mime })
  const [bitmap, digest] = await Promise.all([
    createImageBitmap(blob).catch(() => { throw new Error('Não foi possível ler essa imagem.') }),
    crypto.subtle.digest('SHA-256', buffer),
  ])
  const scale = Math.min(1, 480 / Math.max(bitmap.width, bitmap.height))
  const width = bitmap.width * scale
  const height = bitmap.height * scale
  bitmap.close()
  const url = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result))
    reader.onerror = () => reject(new Error('Não foi possível ler essa imagem.'))
    reader.readAsDataURL(blob)
  })
  return { id: crypto.randomUUID(), kind: 'image', mime, data: url.slice(url.indexOf(',') + 1),
    sha256: [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, '0')).join(''),
    box: { x: center.x - width / 2, y: center.y - height / 2, width, height } }
}
