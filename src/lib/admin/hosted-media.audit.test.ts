import { createHash, randomBytes } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import { parse } from 'dotenv'
import { Client } from 'pg'
import sharp from 'sharp'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import { GET as facilitySource, POST as editFacility } from '@/app/api/admin/facilities/[facilityId]/photos/route'
import { GET as websiteSource, POST as editWebsite } from '@/app/api/admin/website/photos/[scope]/route'
import { GET as publicFacility } from '@/app/api/public/facility-photos/[file]/route'
import { GET as publicWebsite } from '@/app/api/public/website-photos/[file]/route'
import { customerDb } from '@/lib/customer/db'
import { facilityPhotoLimit } from '@/lib/facility-photo-crop'
import { uploadImagePipeline } from '@/lib/image-upload'
import { adminDatabase } from './database'
import { readAdminFacility } from './facility-management'
import { readWebsiteGalleries } from './website'

const session = vi.hoisted(() => ({ token: undefined as string | undefined }))
vi.mock('next/headers', () => ({
  cookies: async () => ({ get: (name: string) => name === 'reserba-admin-session' ? { value: session.token } : undefined }),
}))
vi.mock('next/cache', () => ({ revalidatePath: vi.fn() }))
vi.mock('next/navigation', () => ({ redirect: (path: string) => { throw new Error(path) } }))

describe.skipIf(process.env.TARA_MEDIA_AUDIT !== '1')('hosted Website and Facility photographs', () => {
  const origin = 'https://preview.example.test'
  const dbName = 'tara_media_audit_' + randomBytes(6).toString('hex')
  const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAgAAAAICAIAAABLbSncAAAACXBIWXMAAAPoAAAD6AG1e1JrAAAAEUlEQVQImWPgddDCihiGlgQAmS0dwSl6fSkAAAAASUVORK5CYII=', 'base64')
  const nearLimit = Buffer.concat([png, Buffer.alloc(facilityPhotoLimit - png.length - 16)])
  let root: Client | undefined
  let client: Client | undefined
  let initialized = false
  let facilityId: string
  let adminToken: string

  const count = async () => (await client!.query('SELECT count(*)::int AS count FROM tblpublic_media_objects')).rows[0].count
  const crop = { rotation: 0, box: { left: 1, top: 1, width: 6, height: 5 } }

  beforeAll(async () => {
    const url = new URL(process.env.DATABASE_URL ?? parse(await readFile('.env')).DATABASE_URL)
    if (!['localhost', '127.0.0.1', '[::1]'].includes(url.hostname)) throw new Error('Expected local PostgreSQL.')
    root = new Client({ connectionString: url.href })
    await root.connect()
    await root.query('CREATE DATABASE ' + dbName)
    initialized = true
    url.pathname = '/' + dbName
    vi.stubEnv('DATABASE_URL', url.href)
    vi.stubEnv('VERCEL', '1')
    client = new Client({ connectionString: url.href })
    await client.connect()
    await client.query(await readFile('db/angeland_db.sql', 'utf8'))
    adminToken = randomBytes(32).toString('hex')
    const tokenHash = 'reserba-admin:sha256:' + createHash('sha256').update(adminToken).digest('hex')
    const { rows: [admin] } = await client.query("INSERT INTO tblusers(email,display_name,email_verified) VALUES ('media-admin@example.test','Media Test',true) RETURNING id")
    await client.query("INSERT INTO tblstaff_roles(user_id,role_id) SELECT $1,id FROM tblroles WHERE role_name='administrator'", [admin.id])
    await client.query("INSERT INTO tbluser_sessions(user_id,session_token,expires_at) VALUES ($1,$2,now()+interval '1 hour')", [admin.id, tokenHash])
    const { rows: [facility] } = await client.query("SELECT id FROM tblfacilities WHERE name='Amihan Teepee Room'")
    facilityId = String(facility.id)
  }, 25_000)

  afterAll(async () => {
    if (client) {
      await customerDb().$disconnect()
      await adminDatabase().end()
      await client.end()
    }
    if (initialized) await root?.query('DROP DATABASE ' + dbName)
    await root?.end()
    vi.unstubAllEnvs()
  })

  const websiteParams = { params: Promise.resolve({ scope: 'landing' }) }
  const facilityParams = () => ({ params: Promise.resolve({ facilityId }) })
  const gallery = [
    {
      label: 'Website', path: () => '/api/admin/website/photos/landing',
      publish: (request: Request) => editWebsite(request, websiteParams),
      original: (request: Request) => websiteSource(request, websiteParams),
      read: () => readWebsiteGalleries().then(result => result.landing),
      publicPhoto: publicWebsite,
    },
    {
      label: 'Facility', path: () => '/api/admin/facilities/' + facilityId + '/photos',
      publish: (request: Request) => editFacility(request, facilityParams()),
      original: (request: Request) => facilitySource(request, facilityParams()),
      read: () => readAdminFacility(BigInt(facilityId)).then(result => result!),
      publicPhoto: publicFacility,
    },
  ]

  function editRequest(path: string, revision: string, fields: Record<string, string>, photo?: File) {
    const body = new FormData()
    body.set('revision', revision)
    for (const [key, value] of Object.entries(fields)) body.set(key, value)
    if (photo) body.set('photo', photo)
    return new Request(origin + path, { method: 'POST', body, headers: { host: 'preview.example.test', origin } })
  }

  it.each(gallery)('publishes and recrops $label photos with the saved original in PostgreSQL', async entry => {
    const initial = await entry.read()
    const before = await count()
    const target = initial.photos[0]?.id
    const upload = editRequest(entry.path(), initial.revision,
      { operation: 'upload', ...(target && { target }), crop: JSON.stringify(crop), alt: 'Synthetic deployment photo' },
      new File([new Uint8Array(nearLimit)], 'synthetic.png', { type: 'image/png' }))
    const requestSize = (await upload.clone().arrayBuffer()).byteLength
    expect(requestSize).toBeGreaterThan(facilityPhotoLimit)
    expect(requestSize).toBeLessThan(4_500_000)
    session.token = adminToken
    expect((await entry.publish(upload)).status).toBe(200)
    expect(await count()).toBe(before + 2)
    const current = await entry.read()
    const saved = current.photos[0]
    expect(saved.crop).toEqual(crop)

    const getPublic = (file: string) => entry.publicPhoto(new Request(origin), { params: Promise.resolve({ file }) })
    const file = (saved.image?.url ?? '').split('/').at(-1)!
    session.token = undefined
    const published = await getPublic(file)
    expect(published.status).toBe(200)
    expect(await uploadImagePipeline(Buffer.from(await published.arrayBuffer())).metadata()).toMatchObject({ width: 6, height: 5 })

    const sourceRequest = new Request(origin + entry.path() + '?source=' + saved.id)
    await expect(entry.original(sourceRequest)).rejects.toThrow('/sign-in')
    session.token = adminToken
    const original = await entry.original(sourceRequest)
    expect(original.headers.get('cache-control')).toBe('private, no-store')
    expect(Buffer.from(await original.arrayBuffer()).equals(nearLimit)).toBe(true)

    const nextCrop = { rotation: 90, box: { left: 0, top: 0, width: 4, height: 7 } }
    expect((await entry.publish(editRequest(entry.path(), current.revision,
      { operation: 'crop', target: saved.id, crop: JSON.stringify(nextCrop) }))).status).toBe(200)
    expect(await count()).toBe(before + 3)
    expect((await getPublic(file)).status).toBe(404)
    const replaced = (await entry.read()).photos[0]
    expect(replaced.id).toBe(saved.id)
    expect(replaced.isCover).toBe(saved.isCover)
    expect(replaced.crop).toEqual(nextCrop)
    const revised = await getPublic(replaced.image!.url.split('/').at(-1)!)
    expect(revised.status).toBe(200)
    expect(await uploadImagePipeline(Buffer.from(await revised.arrayBuffer())).metadata()).toMatchObject({ width: 4, height: 7 })
  })

  it.each(gallery)('rejects invalid $label replacements without changing the existing photo', async entry => {
    session.token = adminToken
    const initial = await entry.read()
    const small = new File([new Uint8Array(png)], 'small.png', { type: 'image/png' })
    expect((await entry.publish(editRequest(entry.path(), initial.revision,
      { operation: 'upload', ...(initial.photos[0] && { target: initial.photos[0].id }) }, small))).status).toBe(200)
    const { revision, photos } = await entry.read()
    const saved = photos[0]
    const before = await count()
    const upload = (file: File) => entry.publish(editRequest(entry.path(), revision, { operation: 'upload', target: saved.id }, file))
    session.token = undefined
    await expect(upload(new File([new Uint8Array(png)], 'synthetic.png', { type: 'image/png' }))).rejects.toThrow('/sign-in')
    session.token = adminToken
    const unsupported = await upload(new File(['synthetic'], 'not-a-photo.txt', { type: 'text/plain' }))
    expect(unsupported.status).toBe(400)
    expect((await unsupported.json()).error).toMatch(/JPG, PNG, or WebP/)
    const oversized = await upload(new File([new Uint8Array(facilityPhotoLimit + 64 * 1024)], 'oversized.png', { type: 'image/png' }))
    expect(oversized.status).toBe(413)
    expect((await oversized.json()).error).toMatch(/4 MB/)
    const pixels = await sharp({ create: { width: 5001, height: 5000, channels: 3, background: 'green' } }).png().toBuffer()
    const tooManyPixels = await upload(new File([new Uint8Array(pixels)], 'large.png', { type: 'image/png' }))
    expect(tooManyPixels.status).toBe(400)
    expect((await tooManyPixels.json()).error).toMatch(/25 megapixels/)
    const unreadable = await upload(new File(['invalid image contents'], 'invalid.png', { type: 'image/png' }))
    expect(unreadable.status).toBe(400)
    expect((await unreadable.json()).error).toMatch(/could not be opened/)
    expect(await count()).toBe(before)
    expect((await entry.read()).revision).toBe(revision)
    expect((await entry.read()).photos[0]).toEqual(saved)
  })
})
