export default function LoadingAccount() {
  return <div className="@container w-full pt-3 md:pt-4" role="status" aria-label="Loading your account">
    <div className="grid gap-3 @2xl:grid-cols-2">
      <div className="customer-panel customer-skeleton" aria-hidden="true"><span /><span /><span /></div>
      <div className="customer-panel customer-skeleton" aria-hidden="true"><span /><span /><span /></div>
    </div>
  </div>
}
