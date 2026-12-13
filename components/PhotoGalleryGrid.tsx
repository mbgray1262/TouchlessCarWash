'use client';

import { useState } from 'react';
import Image from 'next/image';
import PhotoLightbox from './PhotoLightbox';

const OPTIMIZED_HOSTS = new Set([
  'gteqijdpqjmgxfnyuhvy.supabase.co',
  'res.cloudinary.com',
  'lh3.googleusercontent.com',
  'streetviewpixels-pa.googleapis.com',
  'places.googleapis.com',
  'maps.googleapis.com',
]);

function isOptimizedHost(url: string): boolean {
  try {
    return OPTIMIZED_HOSTS.has(new URL(url).hostname);
  } catch {
    return false;
  }
}

interface PhotoGalleryGridProps {
  photos: string[];
  listingName: string;
  /** Compact single row: 3 thumbnails on phones, 4 on larger screens, "+N" on the last. */
  strip?: boolean;
}

export default function PhotoGalleryGrid({ photos, listingName, strip = false }: PhotoGalleryGridProps) {
  const [lightboxIndex, setLightboxIndex] = useState<number | null>(null);
  const [failedPhotos, setFailedPhotos] = useState<Set<number>>(new Set());

  const visiblePhotos = photos.filter((_, i) => !failedPhotos.has(i));
  // Map from visible index back to original index (for lightbox)
  const visibleToOriginal = photos
    .map((_, i) => i)
    .filter((i) => !failedPhotos.has(i));

  const gridClass =
    visiblePhotos.length === 1
      ? 'grid grid-cols-1'
      : visiblePhotos.length === 2
      ? 'grid grid-cols-2'
      : 'grid grid-cols-2 sm:grid-cols-3';

  const aspectClass =
    visiblePhotos.length === 1
      ? 'aspect-video sm:aspect-[21/9]'
      : visiblePhotos.length === 2
      ? 'aspect-video'
      : 'aspect-video';

  // Tell the browser how wide each image will render so it picks the right srcset size
  const imageSizes =
    visiblePhotos.length === 1
      ? '100vw'
      : visiblePhotos.length === 2
      ? '50vw'
      : '(max-width: 640px) 50vw, 33vw';

  if (visiblePhotos.length === 0) return null;

  const total = visiblePhotos.length;
  const stripGrid =
    total === 1 ? 'grid grid-cols-1' : total === 2 ? 'grid grid-cols-2' : total === 3 ? 'grid grid-cols-3' : 'grid grid-cols-3 sm:grid-cols-4';
  const moreOverlay = 'absolute inset-0 items-center justify-center bg-black/60 text-white font-semibold text-sm sm:text-base';

  return (
    <>
      <div className={strip ? `${stripGrid} gap-2 sm:gap-3` : `${gridClass} gap-3`}>
        {(strip ? visiblePhotos.slice(0, 4) : visiblePhotos).map((photo, vi) => (
          <button
            key={visibleToOriginal[vi]}
            onClick={() => setLightboxIndex(visibleToOriginal[vi])}
            className={`${strip ? (total <= 2 ? 'aspect-video' : 'aspect-[4/3]') : aspectClass} ${strip && vi === 3 ? 'hidden sm:block' : ''} relative rounded-xl overflow-hidden bg-gray-100 focus:outline-none focus:ring-2 focus:ring-[#22C55E] focus:ring-offset-2`}
            aria-label={`View photo ${vi + 1} of ${total}`}
          >
            <Image
              src={photo}
              alt={`${listingName} photo ${vi + 1}`}
              fill
              sizes={strip ? '(max-width: 640px) 50vw, 320px' : imageSizes}
              className="object-cover hover:scale-105 transition-transform duration-300"
              loading="lazy"
              unoptimized={!isOptimizedHost(photo)}
              onError={() => {
                setFailedPhotos((prev) => new Set(prev).add(visibleToOriginal[vi]));
              }}
            />
            {strip && vi === 2 && total > 3 && <span className={`${moreOverlay} flex sm:hidden`}>+{total - 3} more</span>}
            {strip && vi === 3 && total > 4 && <span className={`${moreOverlay} hidden sm:flex`}>+{total - 4} more</span>}
          </button>
        ))}
      </div>

      {lightboxIndex !== null && (
        <PhotoLightbox
          photos={visiblePhotos}
          index={visibleToOriginal.indexOf(lightboxIndex)}
          listingName={listingName}
          onClose={() => setLightboxIndex(null)}
          onNavigate={(vi) => setLightboxIndex(visibleToOriginal[vi])}
        />
      )}
    </>
  );
}
