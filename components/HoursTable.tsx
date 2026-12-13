'use client';

import { useEffect, useState } from 'react';
import { ChevronDown, Clock } from 'lucide-react';
import { HoursStatusBadge } from '@/components/HoursStatusBadge';

const DAYS = ['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday'];

/**
 * Today's weekday on the visitor's clock. The page is cached and rendered in UTC,
 * which is already tomorrow during a US evening, so the server's answer is only
 * the first-paint fallback.
 */
function useToday(serverToday: string): string {
  const [today, setToday] = useState(serverToday);
  useEffect(() => {
    setToday(DAYS[(new Date().getDay() + 6) % 7]);
  }, []);
  return today;
}

interface HoursProps {
  hours: Record<string, string>;
  todayKey: string;
}

/** Mon-Sun list with today highlighted. Expects lower-case day keys (normalizeHours). */
export function HoursTable({ hours, todayKey }: HoursProps) {
  const today = useToday(todayKey);
  return (
    <div className="space-y-1.5">
      {DAYS.filter((d) => hours[d]).map((day) => (
        <div
          key={day}
          className={`flex justify-between text-sm py-1.5 px-2 rounded-lg ${day === today ? 'bg-[#22C55E]/10 font-semibold text-[#0F2744]' : 'text-gray-600'}`}
        >
          <span className="capitalize">{day}</span>
          <span>{hours[day]}</span>
        </div>
      ))}
    </div>
  );
}

/** One line with today's hours that opens to the full week. */
export function HoursToday({ hours, todayKey }: HoursProps) {
  const today = useToday(todayKey);
  return (
    <details className="group">
      <summary className="flex items-center gap-2 cursor-pointer list-none [&::-webkit-details-marker]:hidden text-sm text-[#0F2744]">
        <Clock className="w-4 h-4 text-gray-400 shrink-0" />
        <span>
          <span className="font-semibold">{hours[today] ? 'Today: ' : 'Opening hours'}</span>
          {hours[today]}
        </span>
        {/* Without hours for today the badge would claim "Closed", which we don't know. */}
        {hours[today] && <HoursStatusBadge hours={hours} />}
        <span className="sr-only">Show all opening hours</span>
        <ChevronDown className="w-4 h-4 text-gray-400 shrink-0 transition-transform group-open:rotate-180" />
      </summary>
      <div className="mt-3">
        <HoursTable hours={hours} todayKey={todayKey} />
      </div>
    </details>
  );
}
