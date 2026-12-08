/**
 * Genera un archivo .ics (iCalendar) descargable para que los invitados agreguen
 * el Baby Shower de Vicente Ignacio a Google Calendar, Apple Calendar u Outlook.
 */

export function buildCalendarIcs(settings) {
  const dateStr = (settings.event_date || '2027-01-09').replace(/-/g, '');
  const timeParts = (settings.event_time || '16:30').split(':');
  const hh = String(Number(timeParts[0] || 16)).padStart(2, '0');
  const mm = String(Number(timeParts[1] || 30)).padStart(2, '0');
  const endHour = String((Number(hh) + 3) % 24).padStart(2, '0');

  const dtStart = `${dateStr}T${hh}${mm}00`;
  const dtEnd = `${dateStr}T${endHour}${mm}00`;
  const stamp = new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d{3}Z$/, 'Z');

  const summary = `Baby Shower de ${settings.baby_name || 'Vicente Ignacio Olave Alzamora'}`;
  const location = [settings.event_location_name, settings.event_address].filter(Boolean).join(' - ');
  const description = [
    settings.welcome_message || '¡Te esperamos para celebrar la pronta llegada de Vicente Ignacio!',
    settings.parking_note ? `Estacionamiento: ${settings.parking_note}` : '',
    settings.event_maps_url ? `Mapa: ${settings.event_maps_url}` : ''
  ]
    .filter(Boolean)
    .join('\\n\\n');

  return [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Baby Shower Vicente Ignacio//ES',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    'BEGIN:VEVENT',
    `UID:baby-shower-vicente-${dateStr}@vicenteignacio`,
    `DTSTAMP:${stamp}`,
    `DTSTART:${dtStart}`,
    `DTEND:${dtEnd}`,
    `SUMMARY:${escapeIcs(summary)}`,
    `LOCATION:${escapeIcs(location)}`,
    `DESCRIPTION:${escapeIcs(description)}`,
    'END:VEVENT',
    'END:VCALENDAR'
  ].join('\r\n');
}

function escapeIcs(text = '') {
  return String(text)
    .replace(/\\/g, '\\\\')
    .replace(/;/g, '\\;')
    .replace(/,/g, '\\,')
    .replace(/\r?\n/g, '\\n');
}
