/**
 * Active window of the bot: every day from 09:00 to 00:00 (Paris time).
 * Outside of it Cheval does not hop between voice channels and leaves any voice channel it is in.
 */
export const TIME_ZONE = 'Europe/Paris';
export const ACTIVE_START_HOUR = 9;
export const ACTIVE_END_HOUR = 24; // midnight = end of the day

function secondsOfDay(date: Date, timeZone: string): number {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone,
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(date);
  const value = (type: Intl.DateTimeFormatPartTypes): number =>
    Number(parts.find((part) => part.type === type)?.value ?? 0);
  return value('hour') * 3600 + value('minute') * 60 + value('second');
}

/** True when `date` falls inside the 09:00–00:00 active window in `timeZone`. */
export function isActiveAt(date: Date, timeZone: string = TIME_ZONE): boolean {
  const seconds = secondsOfDay(date, timeZone);
  return seconds >= ACTIVE_START_HOUR * 3600 && seconds < ACTIVE_END_HOUR * 3600;
}

/** Milliseconds until the next 09:00 in `timeZone`; 0 when `date` is already inside the window. */
export function msUntilActive(date: Date, timeZone: string = TIME_ZONE): number {
  const seconds = secondsOfDay(date, timeZone);
  if (seconds >= ACTIVE_START_HOUR * 3600 && seconds < ACTIVE_END_HOUR * 3600) return 0;
  const ms = date.getUTCMilliseconds();
  return (ACTIVE_START_HOUR * 3600 - seconds) * 1000 - ms;
}
