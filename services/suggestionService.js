// Booking suggestions: "I'm free this weekend afternoon" -> bookable time slots.
//
// The model (Google Gemini, called through lib/geminiClient.js and wired up in
// lib/suggestions.js) only reads the student's words and turns them into time windows. Which
// workstations are actually free is decided here, against the real bookings, so the
// model can never invent availability (SPEC.md, "The model feature"). When there is no
// model, or it fails, times out or answers nonsense, a simple keyword parser takes over
// and the feature still works.

const TIME_ZONE = 'Europe/Sofia';
const OPEN_FROM = 8 * 60;
const OPEN_UNTIL = 22 * 60;
const HORIZON_DAYS = 14;
const MAX_WINDOWS = 7;
const MAX_SUGGESTIONS = 6;
const MAX_TEXT_LENGTH = 300;
const DEFAULT_DURATION_HOURS = 2;

const WEEKDAY_NAMES = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];
const PERIODS = {
  morning: [9 * 60, 12 * 60],
  midday: [12 * 60, 15 * 60],
  afternoon: [13 * 60, 18 * 60],
  evening: [18 * 60, 21 * 60]
};
// Whole words only: "afternoon" must not also count as "noon".
const PERIOD_WORDS = {
  morning: 'morning',
  noon: 'midday',
  midday: 'midday',
  lunch: 'midday',
  afternoon: 'afternoon',
  evening: 'evening',
  night: 'evening',
  tonight: 'evening'
};
const DAY_WORDS = { today: 0, tonight: 0, tomorrow: 1 };

function invalidInput(message) {
  const error = new Error(message);
  error.code = 'INVALID_INPUT';
  return error;
}

// ---- dates and times in Europe/Sofia -------------------------------------------

const zoneFormat = new Intl.DateTimeFormat('en-CA', {
  timeZone: TIME_ZONE,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23'
});

function zonedParts(date) {
  const parts = Object.fromEntries(
    zoneFormat.formatToParts(date).map((part) => [part.type, part.value])
  );
  return {
    year: Number(parts.year),
    month: Number(parts.month),
    day: Number(parts.day),
    hour: Number(parts.hour),
    minute: Number(parts.minute),
    date: `${parts.year}-${parts.month}-${parts.day}`
  };
}

function zoneOffsetMs(ms) {
  const p = zonedParts(new Date(ms));
  return Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute) - Math.floor(ms / 60000) * 60000;
}

// A wall-clock time in Sofia -> the real instant. Two passes get DST days right.
function localToUtc(date, minutes) {
  const [year, month, day] = date.split('-').map(Number);
  const guess = Date.UTC(year, month - 1, day, 0, minutes);
  const firstPass = guess - zoneOffsetMs(guess);
  return new Date(guess - zoneOffsetMs(firstPass));
}

function addDays(date, days) {
  const [year, month, day] = date.split('-').map(Number);
  return new Date(Date.UTC(year, month - 1, day + days)).toISOString().slice(0, 10);
}

function weekdayOf(date) {
  return new Date(`${date}T00:00:00Z`).getUTCDay();
}

function isRealDate(value) {
  return typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) && addDays(value, 0) === value;
}

function toMinutes(value) {
  const match = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(String(value));
  return match ? Number(match[1]) * 60 + Number(match[2]) : null;
}

function formatMinutes(minutes) {
  const hours = String(Math.floor(minutes / 60)).padStart(2, '0');
  const rest = String(minutes % 60).padStart(2, '0');
  return `${hours}:${rest}`;
}

function normalizeDuration(value) {
  return Number.isInteger(value) && value >= 1 && value <= 4 ? value : DEFAULT_DURATION_HOURS;
}

// ---- reading the model's answer, never trusting it -----------------------------

function normalizeWindow(window, today) {
  if (!window || !isRealDate(window.date)) return null;
  if (window.date < today || window.date > addDays(today, HORIZON_DAYS)) return null;

  const from = toMinutes(window.from);
  const to = toMinutes(window.to);
  if (from === null || to === null) return null;

  const start = Math.max(from, OPEN_FROM);
  const end = Math.min(to, OPEN_UNTIL);
  if (end <= start) return null;

  return { date: window.date, from: start, to: end };
}

function planFromModel(answer, today) {
  if (!answer || !Array.isArray(answer.windows)) return null;

  const windows = answer.windows
    .slice(0, MAX_WINDOWS)
    .map((window) => normalizeWindow(window, today))
    .filter(Boolean);

  if (windows.length === 0) return null;
  return { windows, durationHours: normalizeDuration(answer.durationHours) };
}

// ---- the deterministic fallback ------------------------------------------------

function planFromKeywords(text, today) {
  const lower = text.toLowerCase();
  const days = new Set();

  if (lower.includes('weekend')) {
    for (let offset = 0; offset < 7; offset += 1) {
      const day = addDays(today, offset);
      if (weekdayOf(day) === 0 || weekdayOf(day) === 6) days.add(day);
    }
  }

  Object.entries(DAY_WORDS)
    .filter(([word]) => new RegExp(`\\b${word}\\b`).test(lower))
    .forEach(([, offset]) => days.add(addDays(today, offset)));

  const nextDays = /\bnext (\d+) days?\b/.exec(lower);
  if (nextDays) {
    const count = Math.min(Number(nextDays[1]), 7);
    for (let offset = 0; offset < count; offset += 1) days.add(addDays(today, offset));
  }

  if (/\bthis week\b/.test(lower)) {
    for (let offset = 0; offset < 7; offset += 1) days.add(addDays(today, offset));
  }

  WEEKDAY_NAMES.forEach((name, index) => {
    if (lower.includes(name)) {
      days.add(addDays(today, (index - weekdayOf(today) + 7) % 7));
    }
  });

  if (days.size === 0) {
    [0, 1, 2].forEach((offset) => days.add(addDays(today, offset)));
  }

  const periodNames = [...new Set(
    Object.keys(PERIOD_WORDS)
      .filter((word) => new RegExp(`\\b${word}\\b`).test(lower))
      .map((word) => PERIOD_WORDS[word])
  )];
  const ranges = periodNames.length > 0
    ? periodNames.map((name) => PERIODS[name])
    : [[PERIODS.morning[0], PERIODS.evening[1]]];

  const windows = [...days].sort()
    .flatMap((date) => ranges.map(([from, to]) => ({ date, from, to })))
    .slice(0, MAX_WINDOWS);

  const hours = /(\d+)\s*(?:h|hours?)\b/.exec(lower);
  return { windows, durationHours: normalizeDuration(hours ? Number(hours[1]) : undefined) };
}

// ---- the service ---------------------------------------------------------------

function createSuggestionService({
  client,
  listWorkstations,
  listBookings,
  now = () => new Date(),
  log = console.error
}) {
  async function askModel(text, today) {
    try {
      const answer = await client.parseAvailability({
        text,
        today,
        weekday: WEEKDAY_NAMES[weekdayOf(today)],
        timeZone: TIME_ZONE,
        openFrom: formatMinutes(OPEN_FROM),
        openUntil: formatMinutes(OPEN_UNTIL)
      });
      return planFromModel(answer, today);
    } catch (error) {
      // Never log the student's message: a JSON error can quote the model's echo of it.
      log(`Booking suggestion model failed: ${error.name === 'SyntaxError' ? 'invalid JSON' : error.message}`);
      return null;
    }
  }

  async function findFreeSlots(plan, currentTime) {
    const labs = await listWorkstations();
    const bookings = await listBookings();
    const workstations = labs.flatMap((lab) =>
      lab.workstations.map((workstation) => ({
        id: workstation.id,
        name: workstation.name,
        labName: lab.name
      }))
    );

    const isFree = (workstationId, start, end) => !bookings.some((booking) =>
      booking.workstation_id === workstationId &&
      new Date(booking.start_time) < end &&
      start < new Date(booking.end_time)
    );

    const perWindow = Math.max(1, Math.ceil(MAX_SUGGESTIONS / plan.windows.length));
    const lengthMinutes = plan.durationHours * 60;
    // Spread the offers across each window (9:00, 12:00, 15:00 rather than 9:00, 10:00).
    const stepFor = (window) =>
      Math.max(60, Math.floor((window.to - window.from - lengthMinutes) / perWindow / 60) * 60);
    const suggestions = [];

    for (const window of plan.windows) {
      let found = 0;
      const step = stepFor(window);
      for (let start = window.from; start + lengthMinutes <= window.to; start += step) {
        if (found === perWindow || suggestions.length === MAX_SUGGESTIONS) break;

        const startTime = localToUtc(window.date, start);
        const endTime = new Date(startTime.getTime() + lengthMinutes * 60000);
        if (startTime <= currentTime) continue;

        const workstation = workstations.find((candidate) => isFree(candidate.id, startTime, endTime));
        if (!workstation) continue;

        suggestions.push({
          workstationId: workstation.id,
          workstationName: workstation.name,
          labName: workstation.labName,
          startTime: startTime.toISOString(),
          endTime: endTime.toISOString()
        });
        found += 1;
      }
    }

    return suggestions;
  }

  async function suggestTimes({ userId, text }) {
    if (!userId) throw invalidInput('User ID is required');
    if (typeof text !== 'string' || text.trim() === '') {
      throw invalidInput('Tell us when you are free, for example "tomorrow afternoon".');
    }
    if (text.length > MAX_TEXT_LENGTH) {
      throw invalidInput(`Please keep it under ${MAX_TEXT_LENGTH} characters.`);
    }

    const currentTime = now();
    const today = zonedParts(currentTime).date;

    let plan = client ? await askModel(text.trim(), today) : null;
    const source = plan ? 'model' : 'fallback';
    if (!plan) plan = planFromKeywords(text, today);

    return {
      source,
      durationHours: plan.durationHours,
      windows: plan.windows.map((window) => ({
        date: window.date,
        from: formatMinutes(window.from),
        to: formatMinutes(window.to)
      })),
      suggestions: await findFreeSlots(plan, currentTime)
    };
  }

  return { suggestTimes };
}

module.exports = {
  createSuggestionService,
  planFromModel,
  planFromKeywords,
  localToUtc,
  TIME_ZONE
};
