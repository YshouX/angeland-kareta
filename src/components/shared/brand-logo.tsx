import { LoadingImage } from '@/components/shared/loading-image'
import { bundledLogo } from '@/lib/website-content'

export const defaultBrandLogo = bundledLogo

/** Fixed visual slot for the published resort badge. */
export function BrandLogo({ src = defaultBrandLogo }: { src?: string }) {
  return <LoadingImage src={src} alt="" fill sizes="(max-width: 600px) 54px, (max-width: 1100px) 72px, 84px"
    unoptimized={src !== defaultBrandLogo} className="object-contain" frameSlot="brand-logo"
    frameClassName="block h-14 w-[84px] shrink-0 max-[1100px]:h-12 max-[1100px]:w-[72px] max-[600px]:h-9 max-[600px]:w-[54px]" />
}
