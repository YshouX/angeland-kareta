import { analyticsBasis, analyticsReports, type AnalyticsQuery } from './analytics-filters'
import type { AnalyticsData } from './analytics'
import { rangeLabel } from './report-filters'
import { dateTimeText } from '@/lib/customer/reservation-options'
import {
  ageLabels, arrivalCategories, bookingStatus, channelLabel, collectionTotals, decimalMoney, displayMoney,
  filtersLabel, groups, hours, lookup, moneyCents, number, percent, rate, sumGroups, utilizationTotals, visitLabel,
} from './analytics-values'

type Cell = number | string
type Column = { label: string; kind?: 'money' | 'hours' | 'count' | 'percent' }
export type ReportTable = { title: string; columns: Column[]; rows: Cell[][] }
export type AnalyticsReport = { title: string; period: string; basis: string; filters: string; updated: string; tables: ReportTable[]; note?: string; emptyMessage?: string }

const counts = (title: string, label: string, kind: string, values: { label: string; count: number }[]): ReportTable => ({
  title, columns: [{ label }, { label: kind, kind: 'count' }], rows: values.map(value => [value.label, value.count]),
})

export function reportCell(value: Cell, column: Column, row: Cell[]) {
  switch (column.kind) {
    case 'count': return number(Number(value))
    case 'hours': return number(Number(value))
    case 'percent': return typeof value === 'number' ? percent(value) : value
    case 'money': return /^-?\d+(\.\d+)?$/.test(String(value)) ? displayMoney(String(row[0]), moneyCents(String(value))) : String(value)
    default: return String(value)
  }
}

export function buildAnalyticsReport(query: AnalyticsQuery, data: AnalyticsData): AnalyticsReport {
  const common = { title: analyticsReports[query.report], period: rangeLabel({ preset: 'custom', start: query.start, end: query.end }),
    basis: analyticsBasis[query.report], filters: filtersLabel(query), updated: dateTimeText(data.updatedAt) + ' PHT' }
  const totals = (rows: Cell[][]): ReportTable => ({ title: 'Summary', columns: [{ label: 'Measure' }, { label: 'Value' }], rows })
  if (data.kind === 'reservations') {
    const rows = data.bookings.rows
    const periods = new Map(data.period.buckets.map(item => [item.key, item.label]))
    const byPeriod = counts('Reservation activity', 'Period', 'Reservations',
      groups(rows, row => row.period, row => row.count).sort((a, b) => a.label.localeCompare(b.label))
        .map(row => ({ ...row, label: periods.get(row.label) ?? row.label })))
    return { ...common, emptyMessage: rows.length ? undefined : 'No reservations were created in the selected period.', tables: [
      totals([['Total reservations', sumGroups(rows)]]), byPeriod,
      counts('Visit types', 'Visit type', 'Reservations', groups(rows, row => visitLabel(row.visit), row => row.count)),
      counts('Reservation status', 'Status', 'Reservations', groups(rows, row => bookingStatus(row.status), row => row.count)),
      counts('Booking channels', 'Channel', 'Reservations', groups(rows, row => channelLabel(row.channel), row => row.count)),
    ] }
  }
  if (data.kind === 'revenue') {
    const money: Column = { label: 'Verified collections', kind: 'money' }
    const payments: Column = { label: 'Payments', kind: 'count' }
    const periods = new Map(data.period.buckets.map(item => [item.key, item.label]))
    const hasData = data.revenue.some(row => !row.previous) || data.outstanding.count > 0 || data.outstanding.unavailable > 0
    return { ...common, emptyMessage: hasData ? undefined : 'No verified collections or outstanding balances match the selected period.', tables: [
      { title: 'Verified collections by currency', columns: [{ label: 'Currency' }, money, payments],
        rows: [...collectionTotals(data.revenue)].map(([currency, value]) => [currency, decimalMoney(value.amount), value.count]) },
      { title: 'Verified collections by period', columns: [{ label: 'Currency' }, { label: 'Period' }, money, payments],
        rows: data.revenue.filter(row => !row.previous).map(row => [row.currency, periods.get(row.period) ?? row.period, row.amount, row.count]) },
      { title: 'Outstanding balances as of generation', columns: [{ label: 'Currency' }, { label: 'Known outstanding balance', kind: 'money' },
        { label: 'Reservations with an outstanding balance', kind: 'count' }, { label: 'Balance unavailable', kind: 'count' }],
        rows: [['PHP', !data.outstanding.count && data.outstanding.unavailable ? 'Unavailable' : decimalMoney(BigInt(data.outstanding.amount)),
          data.outstanding.count, data.outstanding.unavailable]] },
    ], note: 'Collections are verified payment receipts, separate from reservation charges. Balances reflect current amounts due on payable reservations scheduled to start in this range.' }
  }
  if (data.kind === 'tourists') {
    const { tourism } = data
    const periods = new Map(data.period.buckets.map(item => [item.key, item.label]))
    return { ...common, emptyMessage: tourism.arrivalBookings ? undefined : 'No recorded arrivals match the selected period.', tables: [
      totals([['Tourist arrivals (Pax)', tourism.pax], ['Arrived reservations', tourism.arrivalBookings],
        ['Unique customers', tourism.customers], ['Returning customers', tourism.returning],
        ['Most common recorded origin', tourism.origins.find(item => item.label !== 'Unrecorded origin')?.label ?? 'Unavailable']]),
      counts('Customer origins', 'Origin', 'Unique customers', tourism.origins),
      counts('Booking customer ages', 'Age group', 'Unique customers', tourism.ages.map(row => ({ ...row, label: lookup(ageLabels, row.label, 'Unrecorded age') }))),
      counts('Recorded admission categories', 'Admission category', 'Pax', tourism.admission.map(row => ({ ...row, label: lookup(arrivalCategories, row.label, 'Unrecorded admission category') }))),
      { title: 'Arrivals by period and visit type', columns: [{ label: 'Period' }, { label: 'Visit type' }, { label: 'Pax', kind: 'count' }],
        rows: [...tourism.visits].sort((a, b) => a.period.localeCompare(b.period) || a.visit.localeCompare(b.visit))
          .map(row => [periods.get(row.period) ?? row.period, visitLabel(row.visit), row.count]) },
      { title: 'Customer retention by period', columns: [{ label: 'Period' }, { label: 'Cohort' }, { label: 'Unique customers', kind: 'count' }],
        rows: [...tourism.cohorts].sort((a, b) => a.period.localeCompare(b.period) || Number(a.returning) - Number(b.returning))
          .map(row => [periods.get(row.period) ?? row.period, row.returning ? 'Returning' : 'New', row.count]) },
      counts('Monthly arrivals', 'Month', 'Pax', tourism.months),
    ], note: 'Ages and origins describe booking customers. Admission categories describe the recorded party breakdown on arrived reservations.' }
  }
  if (data.kind === 'facilities') {
    const current = utilizationTotals(data.utilization)
    const facilities = data.utilization.filter(row => !row.previous)
    return { ...common, emptyMessage: facilities.length ? undefined : 'No eligible facility hours match the selected period.', tables: [
      totals([['Eligible facilities', facilities.length], ['Available hours', hours(current.available)], ['Booked hours', hours(current.booked)],
        ['Weighted utilization', current.percent === null ? 'Unavailable' : percent(current.percent)]]),
      { title: 'Utilization by facility', columns: [{ label: 'Facility' }, { label: 'Reservations', kind: 'count' },
        { label: 'Available hours', kind: 'hours' }, { label: 'Booked hours', kind: 'hours' }, { label: 'Utilization (%)', kind: 'percent' }],
        rows: facilities.map(row => [row.name, row.reservations, hours(row.available), hours(row.booked),
          Number((rate(row.booked, row.available) ?? 0).toFixed(1))]) },
    ], note: 'Utilization divides booked hours by eligible hours for current active inventory. A reservation may count toward the booking frequency of multiple facilities.' }
  }
  throw new Error('Unsupported analytics report')
}

function csvCell(value: Cell) {
  const text = String(value)
  const formula = /^[\s\u0000-\u001f]*[=+@-]/.test(text) && !/^-?\d+(?:\.\d+)?$/.test(text)
  return '"' + (formula ? "'" : '') + text.replaceAll('"', '""') + '"'
}

export function analyticsCsv(report: AnalyticsReport) {
  const rows: Cell[][] = [
    [report.title], ['Date range', report.period], ['Date basis', report.basis], ['Filters', report.filters],
    ['Generated', report.updated], ...(report.emptyMessage ? [['Status', report.emptyMessage]] : []),
    ...(report.note ? [['Notes', report.note]] : []),
  ]
  for (const table of report.tables) rows.push([], [table.title], table.columns.map(column => column.label), ...table.rows)
  return '\ufeff' + rows.map(row => row.map(csvCell).join(',')).join('\r\n') + '\r\n'
}
