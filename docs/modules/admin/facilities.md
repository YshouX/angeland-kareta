# Admin facilities

Open **Resort → Facilities** to manage units, their bookable visit prices,
capacity, and published photos. The four category filters use the same
classification as the public and Customer catalogs. Legacy types outside those
categories remain available to edit in Admin.

## Browsing facilities

- Use the icon switcher inside the filter card to select List view or Grid view.
  The controls wrap to fit the workspace, with the switcher aligned on the right
  and the result count below the card. The browser remembers the selected layout,
  with List view as the default.
- Both views use the same search, category, and operational status filters.
  Switching views keeps the current results and URL. Each View Details link
  opens the same facility management page.
- Grid cards use an edge-to-edge 16:9 cover with status and Pax badges, then
  show the facility category and configured visit rates. Whole-number rates
  omit centavos in Grid view. The workspace fits one to four columns and
  adjusts when the Admin sidebar expands or collapses. The catalog loads
  with card-shaped skeletons.

## Inventory and rates

- Facility Details uses the full Admin workspace. The summary and current
  rates sit side by side when the workspace has room. Inclusions and resort
  access share a separate card, with icons chosen from the saved descriptions.
- `tblfacilities` supplies the name, description, minimum and maximum Pax, inclusions,
  access, and operational status. There is no separate minimum Pax field.
  Active facilities appear on the public landing page. Customer Facilities
  also lists maintenance units with booking controls unavailable. Inactive
  is the reversible archive state and hides units from both catalog lists.
  Prior reservations continue to reference their facility.
- Day Tour and Overnight are offered when the corresponding rates are
  configured. An existing fixed add-on rate can also be edited. Legacy
  non-peso and unrecognized rates retain their recorded values.
- Changing a rate ends the previous effective interval and creates a new
  one. An explicitly scheduled rate keeps its date and takes precedence
  when it starts. Reservation items and confirmed charges retain their
  stored prices. Availability continues to check status, Pax, effective
  rate, and occupied periods on the server.
- Changes are role-checked, revision-checked, and audited. The form does
  not delete facilities or modify reservation and payment records.

## Catalog source and initial records

- Admin, Public Facilities & Rates, Customer Facilities, and the sign-in
  facility handoff all resolve the same `tblfacilities` records. Production
  UI code contains no fallback facility catalog.

The public **View Details** dialog opens on the configured cover photo while
keeping the published thumbnail order. Visitors can swipe, use the arrow keys,
or choose a thumbnail. The full-size viewer shows the complete saved crop.
The booking action keeps the selected facility through password sign-in
or account creation and opens the booking form for signed-in Customers.
- The standalone initializer seeds the 14 confirmed facilities and 20 Day
  Tour/Overnight rates across the four catalog categories. The seed runs only
  when `tblfacilities` is empty. Reapplying its guarded block cannot overwrite
  an administrator-managed catalog or create duplicate facilities.
- `minimum_capacity` is optional because no confirmed minimum exists for Tent
  Pitching Only. When present, Customer filtering and availability enforce the
  stored minimum and maximum Pax range.
- The former catalog had no facility-specific image files, so initialization
  does not create fake media assets. Admin-published images supply the covers
  and ordered galleries for Public and Customer pages.

## Published photographs

- Each facility photo shows its position in the saved order. The grip
  handles dragging, and the star, pencil, and single photo menu handle
  cover selection, descriptions, and secondary actions.
- Thumbnails fill their 16:9 frames from the center at the photo's natural
  proportions. Use **More photo actions → View photo** to see the entire
  saved photograph.
- Drag the grip or use Space and the arrow keys to reorder. The action menu
  also offers Move earlier and Move later. Each drop saves immediately, with
  Undo available after a successful save. The saved cover is independent of
  order. Catalog cards use the cover and detail galleries use the saved order.
- Every photo can have an optional description. A blank description saves as
  empty text under the existing placement constraint. The gallery hides it,
  and facility images use the facility name as fallback alternative text.
- The shared editor starts new photos with the whole image selected. The
  16:9 recommendation describes the card frame. Move the crop or resize
  it freely from any edge or corner. The arrow keys adjust a focused
  control by one source pixel. Shift uses ten-pixel steps. Zoom enlarges the
  workspace view, and **Reset Crop** restores the full source at its
  original orientation.
- The final preview follows the selection. **Upload Photo**, **Replace
  Photo**, and **Save Crop** publish the current selection directly. JPG,
  PNG, and WebP uploads are limited to 4 MiB and 25 megapixels. Each request
  sends one original and its crop coordinates. The server stores the
  original in `originals/` and publishes the selected pixels as
  a JPEG, reducing dimensions when needed to meet the output limit.
  Recropping opens the saved selection. Older photos use their published
  file when an original is unavailable.
- Replacing a photo keeps its position and cover status. Removing a photo
  requires confirmation, unpublishes it, and retains audit records, drafts,
  and stored assets. Removing the cover promotes the next first photo.
- Vercel stores original and cropped photo bytes in PostgreSQL. File-based
  self-hosting uses `FACILITY_MEDIA_DIR`, which defaults to the ignored
  `uploads/facility-photos` directory. Share that directory across instances
  and back it up with PostgreSQL. See [capstone deployment](../../architecture/deployment.md).
- Previously published external photos still resolve via
  `PUBLIC_MEDIA_BASE_URL`. Newly uploaded photos use the same media catalog
  and a serving route that checks the current published placement.
  Permit multipart requests of at least 4 MB plus 32 KB at the proxy.
  The Admin-only source route serves originals for recropping. Unpublished
  images remain in storage. Check asset metadata, original references, and
  retention requirements before removing stored bytes.

## Database privileges and tests

Existing databases need the photo editor migration before the updated app
starts. It retains the former first photo as cover for existing galleries.
[Photo editor migration](../../../prisma/sql/facility-photo-editor.sql)

Fresh databases already have the photo editor schema in the initializer.
[Database initializer](../../../db/angeland_db.sql)

The application role needs SELECT on facility, rate, media, and audit data,
INSERT on facilities, rates, media assets and placements, and audit records,
and UPDATE on the edited facility columns (including `minimum_capacity`),
rate `effective_to`, and placement publish, order, and editor columns
(including `facility_cover`). If grants are column-scoped, asset inserts also
need `facility_crop`. Grant usage on the corresponding identity sequences
and execute access to `angeland_require_admin`.
[Database setup](../../architecture/database.md)

The Admin browser checks use `RESPONSIVE_ADMIN_STATE` and
`RESPONSIVE_CUSTOMER_STATE`. Set `RESPONSIVE_FACILITY_WRITES=1` only against
an isolated test database and an isolated writable media directory.
