import type { Metadata } from 'next'
import { DM_Sans, Instrument_Serif } from 'next/font/google'
import { connection } from 'next/server'
import { readPublicWebsiteName } from '@/lib/public-website'
import './globals.css'

const dmSans = DM_Sans({ subsets: ['latin'], variable: '--font-dm-sans', display: 'swap' })
const instrumentSerif = Instrument_Serif({ subsets: ['latin'], weight: '400', style: ['normal', 'italic'], variable: '--font-instrument-serif', display: 'swap' })

export async function generateMetadata(): Promise<Metadata> {
  await connection()
  const websiteName = await readPublicWebsiteName()
  return {
    title: `${websiteName} — Angeland Kareta Falls Nature Park`,
    applicationName: websiteName,
    description: 'Explore facilities, rates, and visitor information for Angeland Kareta Falls Nature Park in Doña Remedios Trinidad, Bulacan.',
    icons: {
      icon: { url: '/assets/public%20picture/angeland-logo.png', type: 'image/png' },
    },
  }
}

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return <html lang="en" data-scroll-behavior="smooth" className={`${dmSans.variable} ${instrumentSerif.variable}`}><body>{children}</body></html>
}
