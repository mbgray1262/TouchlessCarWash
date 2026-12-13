/**
 * Phone/tablet-only card with today's hours plus call / website / directions.
 * Below `lg` the sidebar drops underneath the whole main column, which buried
 * this information many screens down, so it is shown here, under the photos,
 * and the sidebar's own contact and hours boxes are hidden at those widths.
 *
 * Keep the wrapper a <div>: the ad script puts its in-content ads after each
 * `section.bg-white` in this column, so a <section> here would pull an ad above the score.
 */
import { ExternalLink, Globe, MapPin, Navigation, Phone } from 'lucide-react';
import { TrackableLink } from '@/components/TrackableLink';
import { HoursToday } from '@/components/HoursTable';
import type { Listing } from '@/lib/supabase';
import { hasStreetAddress } from '@/lib/utils';
import { directionsUrl } from './listing-content';

interface ListingQuickInfoProps {
  listing: Listing;
  hours: Record<string, string> | null;
  todayKey: string;
  streetViewUrl: string;
  viewOnGoogleUrl: string;
}

const BUTTON = 'flex-auto px-2 flex items-center justify-center gap-1.5 text-sm font-semibold py-2.5 rounded-xl transition-colors';
const SECONDARY = `${BUTTON} bg-gray-100 text-[#0F2744] hover:bg-gray-200`;

export function ListingQuickInfo({ listing, hours, todayKey, streetViewUrl, viewOnGoogleUrl }: ListingQuickInfoProps) {
  return (
    <div role="region" aria-label="Hours and contact" className="lg:hidden bg-white rounded-2xl border border-gray-200 p-4 space-y-4">
      {hours && <HoursToday hours={hours} todayKey={todayKey} />}
      <div className="flex flex-wrap gap-2">
        {listing.phone && (
          <TrackableLink href={`tel:${listing.phone}`} listingId={listing.id} eventType="phone" className={SECONDARY}>
            <Phone className="w-4 h-4" />
            Call
          </TrackableLink>
        )}
        {listing.website && (
          <TrackableLink href={listing.website} listingId={listing.id} eventType="website" target="_blank" rel="noopener noreferrer" className={SECONDARY}>
            <Globe className="w-4 h-4" />
            Website
          </TrackableLink>
        )}
        <TrackableLink href={directionsUrl(listing)} listingId={listing.id} eventType="directions" target="_blank" rel="noopener noreferrer" className={`${BUTTON} bg-[#22C55E] text-white hover:bg-[#16A34A]`}>
          <Navigation className="w-4 h-4" />
          Directions
        </TrackableLink>
      </div>
      <div className="flex flex-wrap items-center justify-center gap-x-5 gap-y-1 text-xs font-medium text-gray-600">
        {listing.phone && <span className="hidden sm:inline">{listing.phone}</span>}
        <a href={viewOnGoogleUrl} target="_blank" rel="noopener noreferrer" className="flex items-center gap-1 hover:underline">
          <ExternalLink className="w-3 h-3" />
          View on Google
        </a>
        <a href={streetViewUrl} target="_blank" rel="noopener noreferrer" className="flex items-center gap-1 hover:underline">
          <MapPin className="w-3 h-3" />
          {streetViewUrl.includes('map_action=pano') ? 'Street View' : 'View on Map'}
        </a>
        {!hasStreetAddress(listing.address, listing.city, listing.state, listing.zip) && (
          <span className="text-amber-600">📍 Approximate location</span>
        )}
      </div>
    </div>
  );
}
