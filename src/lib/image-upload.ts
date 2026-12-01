import { createRequire } from 'node:module'
import { join } from 'node:path'

export async function boundedBody(request: Pick<Request, 'headers' | 'body'>, limit: number) {
  if (!request.body || Number(request.headers.get('content-length')) > limit) return null
  const stream = request.body.getReader()
  const chunks: Uint8Array[] = []
  let size = 0
  try {
    for (;;) {
      const { value, done } = await stream.read()
      if (done) break
      size += value.byteLength
      if (size > limit) {
        await stream.cancel().catch(() => undefined)
        return null
      }
      chunks.push(value)
    }
  } finally {
    stream.releaseLock()
  }
  return Buffer.concat(chunks, size)
}

type ImagePipeline = {
  metadata(): Promise<{ format?: string; width?: number; height?: number; pages?: number; autoOrient?: { width: number; height: number } }>
  autoOrient(): ImagePipeline
  rotate(angle: number): ImagePipeline
  extract(region: { left: number; top: number; width: number; height: number }): ImagePipeline
  resize(options: { width: number; height: number; fit: 'inside' | 'fill'; withoutEnlargement: boolean }): ImagePipeline
  flatten(options: { background: string }): ImagePipeline
  jpeg(options: { quality: number }): ImagePipeline
  png(): ImagePipeline
  toBuffer(): Promise<Buffer>
}

export function uploadImagePipeline(image: Buffer) {
  // Reuse the decoder shipped with Next.js image optimization.
  const appRequire = createRequire(join(process.cwd(), 'package.json'))
  const nextRequire = createRequire(appRequire.resolve('next/package.json'))
  const sharp = nextRequire('sharp') as (data: Buffer, options: { limitInputPixels: number; failOn: 'warning' }) => ImagePipeline
  return sharp(image, { limitInputPixels: 25_000_000, failOn: 'warning' })
}

export async function decodeJpegUpload(file: FormDataEntryValue | null, byteLimit: number) {
  if (!(file instanceof File) || !file.size || file.size > byteLimit) return null
  const supported = { 'image/jpeg': 'jpeg', 'image/png': 'png', 'image/webp': 'webp' }
  const format = supported[file.type as keyof typeof supported]
  if (!format || !Object.hasOwn(supported, file.type)) return null
  const image = Buffer.from(await file.arrayBuffer())
  const signature = format === 'jpeg' ? image.subarray(0, 3).equals(Buffer.from([0xff, 0xd8, 0xff])) :
    format === 'png' ? image.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])) :
      image.toString('ascii', 0, 4) === 'RIFF' && image.toString('ascii', 8, 12) === 'WEBP'
  if (!signature) return null

  try {
    const pipeline = uploadImagePipeline(image)
    const metadata = await pipeline.metadata()
    if (metadata.format !== format || !metadata.width || !metadata.height || (metadata.pages ?? 1) !== 1) return null
    const jpeg = await pipeline.autoOrient().resize({ width: 2400, height: 2400, fit: 'inside', withoutEnlargement: true })
      .flatten({ background: '#ffffff' }).jpeg({ quality: 90 }).toBuffer()
    return jpeg.length <= byteLimit ? jpeg : null
  } catch {
    return null
  }
}
