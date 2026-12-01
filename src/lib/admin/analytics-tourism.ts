import { Prisma } from '@/generated/prisma/client'
import { guestCategories } from '@/lib/customer/booking-options'
import { analyticsWhere, actualArrival, bucket, localMidnight, manilaDay, recordedVisit, type AnalyticsScope } from './analytics-sql'

export type CountGroup = { label: string; count: number }
export type TouristAnalytics = {
  pax: number; previousPax: number; arrivalBookings: number; weekdays: CountGroup[];
  customers: number; returning: number; origins: CountGroup[]; ages: CountGroup[]; admission: CountGroup[];
  visits: { period: string; visit: string; count: number }[];
  cohorts: { period: string; returning: boolean; count: number }[];
  months: CountGroup[];
}

const earliestAge = Prisma.sql`extract(year FROM age(${manilaDay(Prisma.sql`first_visit`)}, birth_date))`
const admissionCase = Prisma.sql`CASE line->>'label'
  ${Prisma.join(Object.entries(guestCategories).map(([key, label]) => Prisma.sql`WHEN ${label} THEN ${key}`), ' ')}
  ELSE 'unrecorded' END`
const json = (select: Prisma.Sql) => Prisma.sql`coalesce((${select}), '[]'::jsonb)`

export async function analyticsTourism(tx: Prisma.TransactionClient, scope: AnalyticsScope, details: boolean) {
  const { period } = scope
  const [result] = await tx.$queryRaw<TouristAnalytics[]>`
    WITH arrivals AS MATERIALIZED (
      SELECT r.guest_count, ${manilaDay(actualArrival)} AS day
        ${details ? Prisma.sql`, r.id, r.customer_id, r.origin_location_id, r.booking_charges,
          ${actualArrival} AS arrived_at, ${recordedVisit} AS visit` : Prisma.empty}
      FROM public.tblreservations r
      WHERE r.guest_count IS NOT NULL AND ${actualArrival} >= ${localMidnight(period.previous)} AND ${actualArrival} < ${localMidnight(period.until)}
        AND ${actualArrival} <= transaction_timestamp() ${analyticsWhere(scope)}
    ), in_period AS (
      SELECT * FROM arrivals WHERE day >= ${period.start}::date
    )
    ${details ? Prisma.sql`, customer_arrivals AS (
      SELECT DISTINCT ON (customer_id) customer_id, origin_location_id,
        min(arrived_at) OVER (PARTITION BY customer_id) AS first_visit
      FROM in_period ORDER BY customer_id, arrived_at DESC, id DESC
    ), customer_stats AS (
      SELECT c.first_visit, profile.date_of_birth AS birth_date,
        CASE WHEN nullif(btrim(l.city_municipality), '') IS NOT NULL AND nullif(btrim(l.province), '') IS NOT NULL
          THEN btrim(l.city_municipality) || ', ' || btrim(l.province)
          ELSE 'Unrecorded origin' END AS origin,
        EXISTS (SELECT 1 FROM public.tblreservations r WHERE r.customer_id = c.customer_id
          AND ${actualArrival} < ${localMidnight(period.start)}) AS repeat_visitor
      FROM customer_arrivals c
      JOIN public.tblcustomers profile ON profile.id = c.customer_id
      LEFT JOIN public.tbllocations l ON l.id = c.origin_location_id
    ), breakdown AS (
      SELECT r.id, ${admissionCase} AS category,
        CASE WHEN jsonb_typeof(line->'quantity') = 'number' AND line->>'quantity' ~ '^[1-9][0-9]{0,9}$'
          THEN (line->>'quantity')::bigint END AS quantity
      FROM in_period r
      CROSS JOIN LATERAL jsonb_array_elements(CASE WHEN jsonb_typeof(r.booking_charges->'entrance') = 'array'
        THEN r.booking_charges->'entrance' ELSE '[]'::jsonb END) line
    ), complete AS (
      SELECT b.id FROM breakdown b JOIN in_period r ON r.id = b.id
      GROUP BY b.id, r.guest_count HAVING count(*) = count(b.quantity) AND sum(b.quantity) = r.guest_count
    ), admission_totals AS (
      SELECT category AS label, quantity FROM breakdown JOIN complete USING (id)
      UNION ALL
      SELECT 'unrecorded', r.guest_count FROM in_period r WHERE NOT EXISTS (SELECT 1 FROM complete WHERE id = r.id)
    )` : Prisma.empty}
    SELECT
      coalesce((SELECT sum(guest_count)::int FROM in_period), 0) AS pax,
      coalesce((SELECT sum(guest_count)::int FROM arrivals WHERE day < ${period.start}::date), 0) AS "previousPax",
      (SELECT count(*)::int FROM in_period) AS "arrivalBookings",
      ${json(Prisma.sql`SELECT jsonb_agg(w ORDER BY label)
        FROM (SELECT extract(isodow FROM day)::text AS label, sum(guest_count)::int AS count FROM in_period GROUP BY 1) w`)} AS weekdays
      ${details ? Prisma.sql`,
        (SELECT count(*)::int FROM customer_stats) AS customers,
        (SELECT count(*)::int FROM customer_stats WHERE repeat_visitor) AS "returning",
        ${json(Prisma.sql`SELECT jsonb_agg(g ORDER BY count DESC, label)
          FROM (SELECT origin AS label, count(*)::int AS count FROM customer_stats GROUP BY 1) g`)} AS origins,
        ${json(Prisma.sql`SELECT jsonb_agg(g) FROM (SELECT CASE
          WHEN age_years BETWEEN 0 AND 17 THEN 'under18' WHEN age_years BETWEEN 18 AND 29 THEN '18–29'
          WHEN age_years BETWEEN 30 AND 44 THEN '30–44' WHEN age_years BETWEEN 45 AND 59 THEN '45–59'
          WHEN age_years BETWEEN 60 AND 120 THEN '60+' ELSE 'unrecorded' END AS label, count(*)::int AS count
          FROM (SELECT ${earliestAge} AS age_years FROM customer_stats) a GROUP BY 1) g`)} AS ages,
        ${json(Prisma.sql`SELECT jsonb_agg(g) FROM (SELECT label, sum(quantity)::int AS count FROM admission_totals GROUP BY 1) g`)} AS admission,
        ${json(Prisma.sql`SELECT jsonb_agg(g)
          FROM (SELECT ${bucket(Prisma.sql`day`, period)} AS period, visit, sum(guest_count)::int AS count FROM in_period GROUP BY 1, 2) g`)} AS visits,
        ${json(Prisma.sql`SELECT jsonb_agg(g) FROM (SELECT ${bucket(manilaDay(Prisma.sql`first_visit`), period)} AS period,
          repeat_visitor AS "returning", count(*)::int AS count FROM customer_stats GROUP BY 1, 2) g`)} AS cohorts,
        ${json(Prisma.sql`SELECT jsonb_agg(g ORDER BY label)
          FROM (SELECT to_char(day, 'YYYY-MM') AS label, sum(guest_count)::int AS count FROM in_period GROUP BY 1) g`)} AS months
      ` : Prisma.empty}
  `
  return result
}
