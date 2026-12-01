BEGIN;

ALTER TABLE public.tblmedia_assets ADD COLUMN facility_crop jsonb;
ALTER TABLE public.tblmedia_placements
  ADD COLUMN facility_cover boolean NOT NULL DEFAULT false,
  ADD CONSTRAINT ck_media_facility_cover CHECK (
    NOT facility_cover OR (placement_type = 'facility_photo' AND published_asset_id IS NOT NULL)
  );

-- Preserve the cover customers saw before cover selection became independent.
WITH covers AS (
  SELECT DISTINCT ON (facility_id) id
  FROM public.tblmedia_placements
  WHERE placement_type = 'facility_photo' AND published_asset_id IS NOT NULL
  ORDER BY facility_id, display_order, id
)
UPDATE public.tblmedia_placements AS placement
SET facility_cover = true FROM covers WHERE placement.id = covers.id;

CREATE UNIQUE INDEX uq_media_facility_cover
  ON public.tblmedia_placements (facility_id) WHERE facility_cover;

CREATE OR REPLACE VIEW public.v_angeland_public_media AS
SELECT placement.id, placement.placement_type, placement.facility_id, placement.display_order,
       area.area_key AS map_area_key, area.area_name AS map_area_name,
       asset.storage_key, asset.mime_type, placement.published_alt_text AS alt_text,
       placement.facility_cover
FROM public.tblmedia_placements placement
JOIN public.tblmedia_assets asset ON asset.id = placement.published_asset_id
LEFT JOIN public.tblresort_map_areas area ON area.area_key = placement.map_area_key;

COMMIT;
