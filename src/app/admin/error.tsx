'use client'

export default function AdminError({ retry }: { retry: () => void }) {
  return <section className="mx-auto max-w-lg px-6 py-12" role="alert">
    <h1 className="text-2xl font-semibold">Admin dashboard unavailable</h1>
    <p className="my-4 text-muted">Something went wrong. Try loading the page again.</p>
    <button onClick={retry} className="rounded-field bg-forest px-4 py-2 text-ivory">Try again</button>
  </section>
}
