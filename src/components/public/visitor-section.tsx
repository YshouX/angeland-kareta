import { ArrowUpRight, Bike, BusFront, CalendarDays, CarFront, ClipboardList, Clock, Flame, Footprints, Info,
  LifeBuoy, MapPin, Moon, Navigation, PawPrint, RefreshCw, Sun, Ticket, TriangleAlert, UserRoundCheck,
  Users, Volume2, VolumeX } from 'lucide-react'
import type { ReactNode } from 'react'
import { Button } from '@/components/ui/button'
import { admissionRates, adultAdmission } from '@/data/visitor-rates'
import { visitTypes } from '@/lib/customer/facility-options'
import type { SettingsValues } from '@/lib/admin/settings-fields'
import { EditorialHeading, IconTile, VisitDisclosure, VisitNotice, landingEyebrow, landingHeading, landingSection, landingShell } from './landing-layout'

const rateTitle = 'mb-3 font-display text-3xl leading-tight text-forest'
const tableStyle = 'w-full table-fixed border-collapse text-left text-sm leading-snug [&_th]:wrap-anywhere [&_td]:wrap-anywhere'
const visitColumns = [<span key="day" className="inline-flex items-center gap-1"><Sun size={14} className="shrink-0" aria-hidden />Day Tour</span>,
  <span key="night" className="inline-flex items-center gap-1"><Moon size={14} className="shrink-0" aria-hidden />Overnight</span>]

function RateTable({ label, headings, rows, firstColumn = 'w-[46%]' }: {
  label: string; headings: [ReactNode, ReactNode, ReactNode]; rows: [ReactNode, ReactNode, ReactNode][]; firstColumn?: string
}) {
  return <table aria-label={label} className={tableStyle}>
    <thead><tr className="border-b border-line text-xs text-muted">
      {headings.map((content, index) => <th key={index} scope="col" className={`pb-2 pr-2 font-semibold ${index === 0 ? firstColumn : ''}`}>{content}</th>)}
    </tr></thead>
    <tbody>{rows.map(([name, day, night], index) => <tr key={index} className="border-b border-line">
      <th scope="row" className="py-3 pr-2 font-semibold">{name}</th><td className="py-3 pr-2 tabular-nums">{day}</td>
      <td className="py-3 tabular-nums">{night}</td>
    </tr>)}</tbody>
  </table>
}

const discountDay = `₱${admissionRates.day_tour.discount / 100} / person`
const discountNight = `₱${admissionRates.overnight.discount / 100} / person`
const free = <span className="rounded-full bg-[var(--status-green-bg)] px-2 py-0.5 text-xs font-bold text-forest">Free</span>

export function EntranceFees() {
  return <section aria-labelledby="entrance-fees" className={`${landingSection} border-t border-line`}>
    <div className={landingShell}>
      <EditorialHeading id="entrance-fees" index="ENTRANCE FEES" icon={Ticket}
        heading={<>Admission, <em className="text-forest">at a glance.</em></>}
        intro="These rates apply daily, including holidays. Children aged 9 and below enter free. Swimming pool and falls access are included." />
      <div className="mt-8 grid gap-8 lg:grid-cols-2 lg:gap-12">
        <div>
          <h3 className={rateTitle}>Regular rates</h3>
          <RateTable label="Regular entrance fees" headings={['Guest', visitColumns[0], visitColumns[1]]} rows={[
            [`Adults · ${adultAdmission.age}`, `${adultAdmission.day} / person`, `${adultAdmission.overnight} / person`],
            ['Teens · ages 10–15', discountDay, discountNight], ['Children · ages 9 and below', free, free],
          ]} />
        </div>
        <div>
          <h3 className={rateTitle}>Special rates</h3>
          <RateTable label="Special entrance fees" headings={['Guest', visitColumns[0], visitColumns[1]]} rows={[
            ['Senior citizens & PWDs', discountDay, discountNight], ['Vloggers & content creators', discountDay, discountNight],
          ]} />
          <div className="mt-4"><VisitNotice icon={Info}>Senior citizens and PWDs must present an ID. Vloggers and content creators must show proof of active content creation.</VisitNotice></div>
        </div>
      </div>
      <p className="mt-4 text-xs text-muted">All fees are subject to change without prior notice.</p>
    </div>
  </section>
}

const coordinates = '14.994813360266322,121.09874925767087'
const shuttleFares = [
  { route: 'Parking Area to Kareta Falls', type: 'Regular Trip', group: [120, 240], individual: [20, 40] },
  { route: 'Kareta Falls to Batikwasan', type: 'Special Trip', group: [300, 600], individual: [50, 100] },
  { route: 'Kareta Falls to DRT Market', type: 'Special Trip', group: [350, 700], individual: [70, 140] },
]

export function GettingHere({ settings }: { settings: SettingsValues }) {
  return <section id="getting-here" aria-labelledby="directions-title" className={landingSection}>
    <div className={landingShell}>
      <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)] lg:gap-12">
        <div>
          <p className={landingEyebrow}>03 / FIND YOUR WAY</p>
          <h2 id="directions-title" className={`mt-3 ${landingHeading}`}>The road ends. <em className="text-forest">The escape begins.</em></h2>
          <address className="mt-6 flex items-start gap-3 text-sm wrap-anywhere not-italic">
            <MapPin size={18} aria-hidden className="mt-0.5 shrink-0 text-forest" />
            <div><strong className="text-forest">{settings.publicName}</strong>
              {settings.publicAddress && <p className="mt-1 whitespace-pre-line">{settings.publicAddress}</p>}</div>
          </address>
          <Button asChild className="mt-4 min-h-11"><a href={`https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(coordinates)}`}
            target="_blank" rel="noopener noreferrer"><Navigation size={17} aria-hidden />Get Directions <ArrowUpRight size={15} aria-hidden /></a></Button>
          <div className="mt-5 grid gap-3">
            <div className="grid gap-3 rounded-field border border-line bg-explore p-3 text-sm">
              <div className="flex gap-3"><Footprints size={17} className="mt-0.5 shrink-0 text-forest" aria-hidden />
                <div><p className="font-bold">From parking to the falls</p><p>The falls are about a 7–10 minute walk from the parking area.</p></div></div>
              <div className="flex gap-3"><BusFront size={17} className="mt-0.5 shrink-0 text-forest" aria-hidden />
                <p>Shuttle service is available between the parking area and the falls, including for pregnant visitors, senior citizens, people with asthma, and anyone who finds the walk difficult.</p></div>
            </div>
            <VisitNotice icon={UserRoundCheck} warning>
              <p className="font-bold">A guide is required for every visit to the falls.</p>
              <p className="mt-1">Stop your vehicle completely at the Tour Guide Outpost. Your assigned guide will meet you, give a short orientation, and direct you to your destination.</p>
            </VisitNotice>
          </div>
          <h3 className={`mt-5 ${rateTitle}`}>Shuttle Hours</h3>
          <ul className="grid gap-2 text-sm">
            <li className="flex gap-3"><Clock size={17} aria-hidden className="mt-0.5 shrink-0 text-forest" />
              <p>Monday–Friday, 8:00 a.m.–5:00 p.m.<br />Saturdays, Sundays, and holidays, 6:00 a.m.–6:00 p.m.</p></li>
            <li className="flex gap-3 text-muted"><Users size={17} aria-hidden className="mt-0.5 shrink-0 text-forest" />Shuttle capacity: 10–15 Pax</li>
          </ul>
        </div>
        <figure className="grid grid-rows-[1fr_auto]">
          <div className="relative min-h-[20rem] aspect-[4/5] overflow-hidden rounded-panel border border-line bg-sage sm:min-h-[29rem] lg:aspect-auto">
            <iframe title={`Map to ${settings.publicName}`} src={`https://www.google.com/maps?q=${coordinates}&z=14&output=embed`}
              loading="lazy" referrerPolicy="no-referrer-when-downgrade" allowFullScreen className="absolute inset-0 h-full w-full border-0" />
          </div>
          <figcaption>
            <a href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(coordinates)}`} target="_blank" rel="noopener noreferrer"
              className="inline-flex min-h-11 items-center gap-2 text-sm font-semibold text-forest hover:underline">
              <MapPin size={16} aria-hidden />Open in Google Maps <ArrowUpRight size={14} aria-hidden />
            </a>
          </figcaption>
        </figure>
      </div>
      <div id="shuttle-fares" className="mx-auto mt-8 max-w-3xl scroll-mt-5 lg:mt-12">
        <VisitDisclosure icon={BusFront} title="View Shuttle Fares">
          <p className="font-semibold">Groups of 1–5 Pax pay one flat fare per trip for the whole group. Groups of 6 or more Pax pay per Pax.</p>
          <table aria-label="Shuttle fares" className={tableStyle}>
            <thead><tr className="border-b border-line text-xs text-muted">
              {['Group size', 'One way', 'Round trip'].map(value => <th key={value} scope="col" className="py-2 pr-2">{value}</th>)}
            </tr></thead>
            {shuttleFares.map(({ route, type, group, individual }) => <tbody key={route} className="border-b border-line">
              <tr><th colSpan={3} scope="rowgroup" className="pt-3 pb-1 text-forest">{route}{' '}
                <small className="inline-block rounded-full bg-sage px-2 py-0.5 text-xs font-medium">{type}</small></th></tr>
              <tr><th scope="row" className="py-1 pr-2 font-normal">1–5 Pax</th>
                {group.map(rate => <td key={rate} className="py-1 pr-2 font-semibold">₱{rate} per trip</td>)}</tr>
              <tr><th scope="row" className="pt-1 pb-3 pr-2 font-normal">6 or more Pax</th>
                {individual.map(rate => <td key={rate} className="pt-1 pb-3 pr-2 font-semibold">₱{rate} per Pax</td>)}</tr>
            </tbody>)}
          </table>
          <p>A round-trip fare (balikan) covers both the ride to your destination and the return ride.</p>
          <p className="text-xs text-muted">All shuttle fares are subject to change without prior notice.</p>
        </VisitDisclosure>
      </div>
    </div>
  </section>
}

const parkingRates = [
  [Bike, 'Bicycle', '₱10', '₱20'], [Bike, 'Motorcycle', '₱20', '₱40'],
  [CarFront, 'Tricycle', '₱30', '₱60'], [CarFront, 'Car / four-wheeled vehicle', '₱50', '₱100'],
] as const
const parkingRules = [
  'Park only in designated parking areas.',
  'Keep roads, emergency lanes, fire exits, walkways, and access points clear.',
  'Overnight parking is available only to registered guests or visitors with prior management approval.',
  'Lock your vehicle and secure your belongings.',
  'Report accidents, damage, or suspicious activity immediately to management or security personnel.',
  'Management is not responsible for loss, theft, or damage involving vehicles or personal property.',
  'The parking area is monitored by CCTV 24 hours a day.',
  'Violations may result in penalties, suspension of parking privileges, or denial of park entry.',
]

export function OtherVisitCosts() {
  return <section aria-labelledby="other-costs-title" className={`${landingSection} border-t border-line`}>
    <div className={landingShell}>
      <EditorialHeading id="other-costs-title" index="OTHER VISIT COSTS" heading={<>Know the costs <em className="text-forest">on the way in.</em></>} />
      <div className="mt-8 grid gap-8 lg:grid-cols-2 lg:gap-12">
        <div>
          <h3 id="parking-rates" className={`flex scroll-mt-5 items-start gap-2 ${rateTitle}`}><CarFront className="mt-1 shrink-0" size={22} aria-hidden />Parking · per vehicle</h3>
          <RateTable label="Parking rates" headings={['Vehicle', visitColumns[0], visitColumns[1]]} rows={parkingRates.map(([Icon, name, day, night]) =>
            [<span key={name} className="inline-flex items-start gap-2"><Icon size={15} className="mt-0.5 shrink-0 text-forest" aria-hidden />{name}</span>, day, night])} />
          <p className="mt-3 text-xs text-muted">Overnight parking is for registered guests or visitors with prior management approval.</p>
          <p className="mt-2 text-xs text-muted">Parking and tour guide fees are subject to change without prior notice.</p>
        </div>
        <div>
          <h3 id="tour-guide-rates" className={`flex scroll-mt-5 items-start gap-2 ${rateTitle}`}><UserRoundCheck className="mt-1 shrink-0" size={22} aria-hidden />Tour guide · required for falls visits</h3>
          <RateTable label="Tour guide rates" firstColumn="w-[28%] sm:w-[23%]" headings={['Visit', 'Minimum group rate', 'Larger groups']} rows={[
            ['Day Tour', '₱300 for a minimum of 5 guests', '₱50 / person for 6+'],
            ['Overnight', '₱800 for a minimum of 7 guests', '₱100 / person for 8+'],
          ]} />
          <p className="mt-3 text-xs text-muted">Children under 9 years old are exempt from tour guide fees. Rates apply daily, including holidays.</p>
        </div>
      </div>
      <div className="mt-8 grid items-start gap-4 lg:grid-cols-2">
        <VisitDisclosure icon={CarFront} title="Parking Rules">
          <ol className="list-decimal space-y-1 pl-5">{parkingRules.map(rule => <li key={rule}>{rule}</li>)}</ol>
          <p className="font-semibold">By parking on park grounds, you agree to follow these rules.</p>
        </VisitDisclosure>
        <VisitDisclosure icon={UserRoundCheck} title="Guide Extensions">
          <p>If your stay goes beyond the set check-in or check-out time, extra guide fees may apply according to the number of extension hours. Ask your assigned tour guide for approval and the exact charge.</p>
        </VisitDisclosure>
      </div>
    </div>
  </section>
}

const campfireRules = [
  'Build campfires only in designated fire pits or campfire areas.',
  'Never leave a campfire unattended.',
  'Keep children a safe distance from the fire and supervise them at all times.',
  'Keep plastic, glass, cans, and hazardous materials out of the fire.',
  'Keep the fire small and under control.',
  'Avoid starting a campfire in strong winds or other unsafe weather conditions.',
  'Keep water, sand, or a fire extinguisher nearby in case of an emergency.',
  'Keep running and rough play away from the campfire area.',
  'Put out the fire completely before leaving the area or going to sleep.',
  'Let ashes cool completely before disposing of them, and keep the campsite clean.',
  'Follow all staff instructions on fire safety and respect quiet hours.',
]
const petRules = [
  'Take responsibility for your pet’s behavior, safety, and cleanliness.',
  'Bring only pets that are healthy, vaccinated, and free from contagious diseases.',
  'Do not leave pets unattended for extended periods in rooms, cottages, or campsites.',
  'Clean up after your pet immediately and dispose of waste properly.',
  'Keep pets under control so they do not disturb other guests.',
]
const houseRules = [
  ['Check-in and check-out.', 'Follow the designated check-in and check-out times.'],
  ['Registered guests only.', 'Only registered guests may enter the accommodations.'],
  ['Energy use.', 'Turn off lights and fans when they are not in use. Unplug chargers and devices once charging is complete.'],
  ['Pet policy.', 'Each group may bring up to two pets.'],
  ['Smoking.', 'Smoking is prohibited inside guest rooms.'],
  ['Cooking.', 'Cooking is prohibited inside guest rooms.'],
  ['Parties and gatherings.', 'Parties, events, and gatherings are prohibited inside guest rooms.'],
  ['Quiet hours.', 'Observe quiet hours from 10:00 p.m. to 5:00 a.m. Keep music at a reasonable volume and avoid shouting.'],
  ['Care of property.', 'Guests are responsible for missing or damaged property in their accommodations.'],
  ['Personal belongings.', 'Keep your belongings secure. Management is not liable for lost or stolen items.'],
  ['Clean as you go.', 'Dispose of trash properly using the bins provided.'],
  ['Room keys.', 'A replacement fee applies to lost keys.'],
]
const reminders = [
  [VolumeX, 'Keep evenings quiet', 'Quiet hours are 10:00 p.m. to 5:00 a.m.'],
  [PawPrint, 'Bring pets thoughtfully', 'Up to two pets per group in designated pet-friendly areas.'],
  [LifeBuoy, 'Wear a life vest', 'Life vests are required when swimming at the falls.'],
] as const
const bullets = 'list-disc space-y-1 pl-5'

export function BeforeYouVisit({ bookingPolicy }: { bookingPolicy: string }) {
  return <section id="policies" aria-labelledby="policies-title" className={`${landingSection} border-t border-forest`}>
    <div className={landingShell}>
      <EditorialHeading id="policies-title" index="05 / BEFORE YOU VISIT" icon={Info}
        heading={<>Good to <em className="text-forest">know before you go.</em></>} intro="A few essentials to help everyone enjoy the park safely and comfortably." />
      <ul className="mt-7 grid gap-4 md:grid-cols-3 md:gap-6">
        {reminders.map(([icon, title, copy], index) => <li key={title} className="border-t border-forest/55 pt-3">
          <span aria-hidden="true" className="mb-2 block text-xs font-semibold text-error">0{index + 1}</span>
          <IconTile icon={icon} />
          <h3 className="mt-2 font-display text-2xl leading-tight">{title}</h3><p className="mt-1 text-sm text-muted">{copy}</p>
        </li>)}
      </ul>
      <div className="mt-8 rounded-panel bg-sage px-2 py-1 sm:px-4">
        <VisitDisclosure title="Check-In, Check-Out & Extensions" icon={CalendarDays} grouped>
          <p>Early check-in may be allowed if your reserved room or cottage is already available. When approved, your booking duration begins at the actual check-in time: <strong>11 hours for Day Tour</strong> or <strong>22 hours for Overnight Stay</strong>.</p>
          <p>If you arrive after the regular check-in time, the regular check-out time still applies.</p>
          <dl className="grid gap-2 sm:grid-cols-2">
            <div><dt className="font-semibold">Day Tour</dt><dd>{visitTypes.day_tour.arrival} to {visitTypes.day_tour.departure}</dd></div>
            <div><dt className="font-semibold">Overnight Stay</dt><dd>{visitTypes.overnight.arrival} to {visitTypes.overnight.departure} the following day</dd></div>
          </dl>
          <p>You may request a stay extension, subject to room or cottage availability. An approved extension costs <strong>₱100 per hour</strong>. Additional tour guide extension fees may apply. Ask your assigned guide for the exact charge.</p>
        </VisitDisclosure>
        <VisitDisclosure title="Reservations & Rebooking" icon={RefreshCw} grouped>
          <h3 className="font-bold text-forest">Reservations</h3>
          <p>Ask the resort about any down payment for your reservation. Reservation requests are subject to resort approval. <strong>Confirmed reservations are final.</strong></p>
          <h3 className="font-bold text-forest">Rebooking</h3>
          <ul className={bullets}><li>Requires at least 48 hours’ notice, date availability, and management approval.</li>
            <li>The new visit must be within 30 days of the original booking date.</li><li>One rebooking is free.</li></ul>
        </VisitDisclosure>
        <VisitDisclosure title="Campsite Campfire Rules" icon={Flame} grouped>
          <ol className="list-decimal space-y-1 pl-5">{campfireRules.map(rule => <li key={rule}>{rule}</li>)}</ol>
        </VisitDisclosure>
        <VisitDisclosure title="Pet Policy" icon={PawPrint} grouped>
          <p>Pets are welcome in designated pet-friendly areas only. Each group may bring up to two pets.</p>
          <h3 className="font-bold text-forest">Where pets are allowed</h3>
          <ul className={bullets}><li>Keep pets on a leash or in a carrier at all times outside your accommodation.</li>
            <li>Keep pets out of the swimming pool, kitchen, and other restricted areas.</li></ul>
          <h3 className="font-bold text-forest">Pet owner responsibilities</h3>
          <ul className={bullets}>{petRules.map(rule => <li key={rule}>{rule}</li>)}</ul>
          <VisitNotice icon={TriangleAlert} warning>The park may refuse entry to aggressive, noisy, or uncontrolled pets, or require their owners to remove them from the premises. Pet owners will be charged for damage their pets cause.</VisitNotice>
        </VisitDisclosure>
        <VisitDisclosure title="Speaker Size & Quiet Hours" icon={Volume2} grouped>
          <p>Speakers must fit within both limits to be allowed inside the resort:</p>
          <ul className={bullets}><li>Maximum height: 2 ft (approximately 60 cm).</li><li>Maximum width: 1 ft (approximately 30 cm).</li></ul>
          <p>Keep the volume at a reasonable level. Observe quiet hours from 10:00 p.m. to 5:00 a.m. and be considerate of other guests and resort staff.</p>
        </VisitDisclosure>
        <VisitDisclosure title="House Rules" icon={ClipboardList} grouped>
          <p>Please follow these rules for the comfort and enjoyment of all guests.</p>
          <ul className={bullets}>{houseRules.map(([name, rule]) => <li key={name}><strong>{name}</strong> {rule}</li>)}</ul>
          <p>Life vests are required when swimming at the falls. Please follow staff directions around the water and shared spaces.</p>
        </VisitDisclosure>
      </div>
      {bookingPolicy && <div className="mt-6">
        <h3 className="text-lg font-bold text-forest">Booking policy</h3>
        <p className="mt-2 max-w-3xl whitespace-pre-line text-sm wrap-anywhere text-muted">{bookingPolicy}</p>
      </div>}
    </div>
  </section>
}
