BEGIN;

ALTER TABLE public.tblresort_settings ADD COLUMN IF NOT EXISTS website_copy jsonb;

UPDATE public.tblresort_settings SET website_copy = jsonb_build_object(
  'landing', jsonb_build_object('heading', 'Spend a day by Kareta Falls.',
    'description', 'Come for a day tour, stay overnight, or bring your group to Angeland Kareta Falls Nature Park in Doña Remedios Trinidad, Bulacan.'),
  'gallery', jsonb_build_object('heading', 'More than a view of the falls.',
    'description', 'Take the trail, linger by the water, then settle in for the rest of the day.'),
  'location', jsonb_build_object('heading', 'Explore the resort map.',
    'description', 'Choose an area to see its cottages, swimming spots, and amenities.')
) WHERE id = 1 AND website_copy IS NULL;

INSERT INTO public.tblmedia_assets (storage_key, mime_type) VALUES
  ('bundled/logo.png', 'image/png'), ('bundled/park.jpg', 'image/jpeg'),
  ('bundled/pook-agos.png', 'image/png'), ('bundled/pook-balete.png', 'image/png'), ('bundled/pook-siklab.png', 'image/png')
ON CONFLICT (storage_key) DO NOTHING;

WITH defaults (placement_type, storage_key, display_order, alt_text) AS (VALUES
  ('logo', 'bundled/logo.png', 0, 'Angeland Kareta Falls Nature Park'),
  ('landing_hero', 'bundled/park.jpg', 0, 'Resort grounds and swimming area at Angeland Kareta Falls Nature Park'),
  ('landing_gallery', 'bundled/park.jpg', 0, 'Swimming pool & falls'),
  ('landing_gallery', 'bundled/park.jpg', 1, 'Kawa Bath'),
  ('landing_gallery', 'bundled/park.jpg', 2, 'The falls'),
  ('auth_slide', 'bundled/park.jpg', 0, 'A place to pause by the water.'),
  ('auth_slide', 'bundled/park.jpg', 1, 'Stay a little longer.'),
  ('auth_slide', 'bundled/park.jpg', 2, 'Make room for the whole group.')
)
INSERT INTO public.tblmedia_placements (placement_type, display_order, published_alt_text, published_asset_id)
SELECT d.placement_type, d.display_order, d.alt_text, asset.id
FROM defaults d JOIN public.tblmedia_assets asset ON asset.storage_key = d.storage_key
WHERE NOT EXISTS (SELECT 1 FROM public.tblmedia_placements p WHERE p.placement_type = d.placement_type);

UPDATE public.tblmedia_placements p
SET published_asset_id = asset.id, published_alt_text = 'Aerial map of ' || area.area_name || ' with its original labels and legend'
FROM public.tblmedia_assets asset, public.tblresort_map_areas area
WHERE p.placement_type = 'resort_map' AND area.area_key = p.map_area_key
  AND asset.storage_key = 'bundled/' || p.map_area_key || '.png'
  AND p.published_asset_id IS NULL AND p.draft_asset_id IS NULL AND p.updated_by IS NULL;

COMMIT;
