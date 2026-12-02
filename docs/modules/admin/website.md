# Admin Website

Open **Resort → Website** to publish presentation content. Branding manages
the website name and shared resort logo. Landing Page manages the hero photo, headline, and
intro. Explore the Park manages its heading, introduction, and ordered photo
gallery. Location & Map manages the map introduction and the three area
images. Authentication manages the Sign In and Sign Up slideshow.

Settings owns the resort name, contact information, and booking policy.
Facilities owns facility photographs, descriptions, rates, and availability.
The public facility catalog still reads those same database records.

The public landing page follows the visitor journey from facilities and
admission through park amenities, directions, shuttle fares, other costs,
area maps, the booking action, and park policies. Facility categories scroll
horizontally on narrow screens. Tables and expandable sections use the
existing resort rates and rules. The embedded directions map also has a
direct Google Maps link. General park hours require confirmed information
before they can be displayed.

## Publication

- Save Changes publishes the current text section. Cancel restores the
  previous text. The preview shows unpublished edits locally.
- Website Name accepts 1 to 80 characters on one line. It is published through
  the same revision-checked save as other website text and stored in
  `website_copy.branding.heading`. Older records use the default website name.
  The public site, sign-in, sign-up, portal navigation, and page metadata read
  this value. The official resort name remains in Settings.
- Photo uploads and crops publish after a successful save. Photos accept JPG,
  PNG, and WebP up to 4 MiB and 25 megapixels. Captions are optional. Logos
  retain transparency, and maps retain the supplied aspect ratio by default.
- The [shared photo editor](facilities.md#published-photographs) shows the
  entire image with a freeform crop and a live final preview. The workspace
  recommends 16:9 for landing, park gallery, and sign-in slideshow
  photographs, and the original proportions for logos and maps. New
  images start fully selected. Uploading, replacing, and saving a crop
  publish the current selection and preserve its proportions.
- Published photographs fill their frames in the landing hero, park gallery,
  facility cards, and account access slideshow through display-only fitting.
  Logos, resort maps, and enlarged photo views show the complete saved image.
  Admin gallery thumbnails also fill their frames, and **View photo** opens
  the complete saved image.
- Drag or use the photo menu to change display order. The change saves
  automatically, with Undo. The landing page features the first three park
  photographs. Replacing a logo, hero image, or map preserves the old photo if
  validation or saving fails. Removing one restores the original bundled image.
- The public hero loads with high priority and uses responsive Next.js image
  variants of the published crop. Publishing a replacement or a new crop gives
  the hero a new source URL through the existing publication workflow.
- Public images come from `v_angeland_public_media`. The API serves uploaded
  derivatives only while published and protects original files with Admin
  authorization. The existing PostgreSQL audit triggers record publication.
- Website and Facilities photo edits require the browser origin to match the
  requested host, port, and scheme. Preserve the public Host header when
  proxying requests to Next.js.
- Visible public, authentication, and portal pages receive publication events over
  `/api/public/website-events`. PostgreSQL `LISTEN/NOTIFY` shares events across
  application instances. There is one database listener per active process and
  no periodic page refresh. Background pages update when visible again.

## Deployment

For an existing database, apply the incremental
[Website migration](../../../prisma/sql/website-management.sql). The standalone
initializer includes the same defaults for a fresh database. The migration
adds `tblresort_settings.website_copy` and seeds bundled media where no managed
placement exists. It preserves saved text, published images, and drafts.
Regenerate Prisma Client with `pnpm exec prisma generate --config prisma7.config.ts`.

The application role needs SELECT on settings, map areas, media tables, and
the published view. It also needs INSERT on assets and placements, UPDATE on
published placement fields, UPDATE on `tblresort_settings.website_copy` and
`updated_by`, applicable identity sequence grants, and the existing Admin
authorization and audit privileges. Live delivery uses a session-capable
PostgreSQL connection. Serve the event stream without proxy buffering.

Vercel stores managed Website photo bytes in PostgreSQL. For file-based
self-hosting, `WEBSITE_MEDIA_DIR` defaults to `./uploads/website-photos`.
Use a shared writable directory and keep `originals/` private.
See [capstone deployment](../../architecture/deployment.md).
