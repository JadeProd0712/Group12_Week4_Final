import { useQuery } from '@tanstack/react-query'
import api from '@/api/axios'
import { site as defaults } from '@/config/site'

/**
 * Office details shown to students (phone, email, address, hours, default claim instructions).
 * The registrar edits them in Settings; until the server answers we show the defaults from
 * config/site.js, so the page never waits or flashes empty.
 *   const site = useSite()   → site.phone, site.office, site.hours, site.claimInstructions …
 */
export function useSite() {
  const { data } = useQuery({
    queryKey: ['site'],
    queryFn: () => api.get('/site/').then((r) => r.data),
    staleTime: 5 * 60_000,
  })
  if (!data) return { ...defaults, claimInstructions: '' }
  return {
    ...defaults,
    office: data.office_name,
    phone: data.phone,
    email: data.email,
    address: data.address,
    hours: data.hours,
    claimInstructions: data.default_claim_instructions,
  }
}
