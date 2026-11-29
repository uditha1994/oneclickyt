// Focus schedule, shared by the content script (to apply it) and the popup (to describe it).
// A schedule is { on, days: [0–6, Sunday = 0], from: 'HH:MM', to: 'HH:MM' }.
// `from` after `to` runs overnight (22:00 → 06:00 belongs to the day it starts);
// `from` equal to `to` means the whole day.
globalThis.OneClickSchedule ??= (() => {
  const minutes = (hhmm) => {
    const [h, m] = String(hhmm || '0:0').split(':').map(Number);
    return (h || 0) * 60 + (m || 0);
  };

  function isActive(schedule, now = new Date()) {
    if (!schedule?.on) return true; // no schedule: focus mode is always on
    const days = new Set(schedule.days || []);
    const from = minutes(schedule.from);
    const to = minutes(schedule.to);
    const day = now.getDay();
    const t = now.getHours() * 60 + now.getMinutes();
    if (from === to) return days.has(day);
    if (from < to) return days.has(day) && t >= from && t < to;
    return (days.has(day) && t >= from) || (days.has((day + 6) % 7) && t < to);
  }

  // The next time the state flips, checked minute by minute over the coming week.
  function nextChange(schedule, now = new Date()) {
    if (!schedule?.on) return null;
    const start = isActive(schedule, now);
    const probe = new Date(now);
    probe.setSeconds(0, 0);
    for (let i = 0; i < 7 * 24 * 60; i += 1) {
      probe.setMinutes(probe.getMinutes() + 1);
      if (isActive(schedule, probe) !== start) return new Date(probe);
    }
    return null; // always on (or always off) for the whole week
  }

  return { isActive, nextChange, minutes };
})();
