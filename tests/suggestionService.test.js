// Booking suggestions: service rules. No database and no provider: the model is a fake
// client and the data comes from fake lists (AGENTS.md: tests never call the provider).

const { test } = require('node:test');
const assert = require('node:assert/strict');

const {
  createSuggestionService,
  planFromModel,
  planFromKeywords,
  localToUtc
} = require('../services/suggestionService');

// Wednesday 16 December 2026, 10:00 in Sofia (UTC+2).
const NOW = new Date('2026-12-16T08:00:00.000Z');
const TODAY = '2026-12-16';

const LABS = [
  {
    id: 1,
    name: 'Main Computer Lab',
    workstations: [
      { id: 1, name: 'Workstation 1' },
      { id: 2, name: 'Workstation 2' }
    ]
  }
];

function booking(workstationId, startTime, endTime) {
  return { workstation_id: workstationId, start_time: startTime, end_time: endTime };
}

function fakeClient(answer) {
  const calls = [];
  return {
    calls,
    async parseAvailability(request) {
      calls.push(request);
      if (answer instanceof Error) throw answer;
      return answer;
    }
  };
}

function makeService({ client = null, bookings = [], logs = [] } = {}) {
  return createSuggestionService({
    client,
    listWorkstations: async () => LABS,
    listBookings: async () => bookings,
    now: () => NOW,
    log: (line) => logs.push(line)
  });
}

const WEEKEND_AFTERNOONS = {
  windows: [
    { date: '2026-12-19', from: '13:00', to: '18:00' },
    { date: '2026-12-20', from: '13:00', to: '18:00' }
  ],
  durationHours: 2
};

// ---- AC-31: words in, bookable suggestions out ------------------------------------

test('[AC-31] turns the model\'s time windows into bookable suggestions with lab and workstation', async () => {
  const client = fakeClient(WEEKEND_AFTERNOONS);
  const result = await makeService({ client }).suggestTimes({ userId: 1, text: 'free this weekend afternoon' });

  assert.equal(result.source, 'model');
  assert.equal(result.durationHours, 2);
  assert.deepEqual(result.windows, [
    { date: '2026-12-19', from: '13:00', to: '18:00' },
    { date: '2026-12-20', from: '13:00', to: '18:00' }
  ]);
  assert.equal(result.suggestions.length, 6);
  assert.deepEqual(result.suggestions[0], {
    workstationId: 1,
    workstationName: 'Workstation 1',
    labName: 'Main Computer Lab',
    startTime: '2026-12-19T11:00:00.000Z',
    endTime: '2026-12-19T13:00:00.000Z'
  });
  // Three per day, so both days are offered.
  assert.equal(result.suggestions.filter((s) => s.startTime.startsWith('2026-12-20')).length, 3);
});

// ---- AC-32: availability is checked against real bookings and the clock ----------

test('[AC-32] never suggests a workstation that is already booked at that time', async () => {
  const bookings = [booking(1, '2026-12-19T11:00:00.000Z', '2026-12-19T13:00:00.000Z')];
  const client = fakeClient(WEEKEND_AFTERNOONS);
  const result = await makeService({ client, bookings }).suggestTimes({ userId: 1, text: 'weekend' });

  assert.equal(result.suggestions[0].workstationId, 2);
  assert.equal(result.suggestions[0].startTime, '2026-12-19T11:00:00.000Z');
});

test('[AC-32] skips a time when every workstation is taken', async () => {
  const bookings = [
    booking(1, '2026-12-19T11:00:00.000Z', '2026-12-19T13:00:00.000Z'),
    booking(2, '2026-12-19T11:00:00.000Z', '2026-12-19T13:00:00.000Z')
  ];
  const client = fakeClient({ windows: [{ date: '2026-12-19', from: '13:00', to: '18:00' }] });
  const result = await makeService({ client, bookings }).suggestTimes({ userId: 1, text: 'saturday' });

  // 13:00 and 14:00 overlap both bookings; 15:00 is the first free start.
  assert.equal(result.suggestions[0].startTime, '2026-12-19T13:00:00.000Z');
});

test('[AC-32] never suggests a slot that has already started', async () => {
  const client = fakeClient({ windows: [{ date: TODAY, from: '08:00', to: '13:00' }], durationHours: 1 });
  const result = await makeService({ client }).suggestTimes({ userId: 1, text: 'today morning' });

  // It is 10:00 now: 08:00, 09:00 and 10:00 are not offered.
  assert.equal(result.suggestions[0].startTime, '2026-12-16T09:00:00.000Z');
});

test('[AC-32] returns an empty list when nothing is free', async () => {
  const bookings = [
    booking(1, '2026-12-19T06:00:00.000Z', '2026-12-19T20:00:00.000Z'),
    booking(2, '2026-12-19T06:00:00.000Z', '2026-12-19T20:00:00.000Z')
  ];
  const client = fakeClient({ windows: [{ date: '2026-12-19', from: '13:00', to: '18:00' }] });
  const result = await makeService({ client, bookings }).suggestTimes({ userId: 1, text: 'saturday' });

  assert.deepEqual(result.suggestions, []);
});

test('[AC-32] offers at most six suggestions however many windows there are', async () => {
  const windows = [17, 18, 19, 20, 21, 22, 23].map((day) => ({ date: `2026-12-${day}`, from: '09:00', to: '18:00' }));
  const client = fakeClient({ windows });
  const result = await makeService({ client }).suggestTimes({ userId: 1, text: 'any day this week' });

  assert.equal(result.suggestions.length, 6);
});

// ---- AC-33: the feature survives the provider ------------------------------------

test('[AC-33] without a model client the keyword fallback answers', async () => {
  const result = await makeService().suggestTimes({ userId: 1, text: 'I am free this weekend afternoon' });

  assert.equal(result.source, 'fallback');
  assert.deepEqual(result.windows, [
    { date: '2026-12-19', from: '13:00', to: '18:00' },
    { date: '2026-12-20', from: '13:00', to: '18:00' }
  ]);
  assert.equal(result.suggestions.length, 6);
});

test('[AC-33] a failing model call (429, timeout) falls back and logs no personal text', async () => {
  const logs = [];
  const client = fakeClient(new Error('model request failed with status 429'));
  const result = await makeService({ client, logs }).suggestTimes({ userId: 1, text: 'tomorrow, my name is Ivan' });

  assert.equal(result.source, 'fallback');
  assert.deepEqual(logs, ['Booking suggestion model failed: model request failed with status 429']);
  assert.ok(!logs.join(' ').includes('Ivan'));
});

test('[AC-33] a model that answers with broken JSON falls back without logging the answer', async () => {
  const logs = [];
  const client = fakeClient(new SyntaxError('Unexpected token in "Ivan tomorrow"'));
  const result = await makeService({ client, logs }).suggestTimes({ userId: 1, text: 'tomorrow' });

  assert.equal(result.source, 'fallback');
  assert.deepEqual(logs, ['Booking suggestion model failed: invalid JSON']);
});

test('[AC-33] a model answer with no usable window falls back', async () => {
  for (const answer of [null, {}, { windows: 'soon' }, { windows: [{ date: 'someday' }] }]) {
    const result = await makeService({ client: fakeClient(answer) }).suggestTimes({ userId: 1, text: 'tomorrow' });
    assert.equal(result.source, 'fallback');
    assert.deepEqual(result.windows, [{ date: '2026-12-17', from: '09:00', to: '21:00' }]);
  }
});

test('[AC-33] the default logger is console.error', async () => {
  const lines = [];
  const original = console.error;
  console.error = (line) => lines.push(line);
  try {
    const service = createSuggestionService({
      client: fakeClient(new Error('down')),
      listWorkstations: async () => LABS,
      listBookings: async () => [],
      now: () => NOW
    });
    await service.suggestTimes({ userId: 1, text: 'tomorrow' });
  } finally {
    console.error = original;
  }
  assert.deepEqual(lines, ['Booking suggestion model failed: down']);
});

test('[AC-33] the default clock is the real time', async () => {
  const service = createSuggestionService({
    client: null,
    listWorkstations: async () => LABS,
    listBookings: async () => []
  });
  const result = await service.suggestTimes({ userId: 1, text: 'tomorrow' });
  for (const suggestion of result.suggestions) {
    assert.ok(new Date(suggestion.startTime) > new Date());
  }
});

// ---- AC-34: the model's answer is checked before it is used ----------------------

test('[AC-34] drops impossible, past, far-future and malformed windows', () => {
  const plan = planFromModel({
    windows: [
      null,
      { date: '2026-02-30', from: '10:00', to: '12:00' },
      { date: 20261218, from: '10:00', to: '12:00' },
      { date: '2026-12-15', from: '10:00', to: '12:00' },
      { date: '2027-01-01', from: '10:00', to: '12:00' },
      { date: '2026-12-18', from: '25:00', to: '26:00' },
      { date: '2026-12-18', from: '10:00', to: 'noon' },
      { date: '2026-12-18', from: '14:00', to: '12:00' }
    ]
  }, TODAY);

  assert.equal(plan, null);
});

test('[AC-34] clamps windows to opening hours and keeps the last day of the horizon', () => {
  const plan = planFromModel({
    windows: [
      { date: '2026-12-17', from: '06:00', to: '10:00' },
      { date: '2026-12-30', from: '20:00', to: '23:30' },
      { date: '2026-12-18', from: '22:00', to: '23:00' }
    ],
    durationHours: 3
  }, TODAY);

  assert.deepEqual(plan, {
    windows: [
      { date: '2026-12-17', from: 8 * 60, to: 10 * 60 },
      { date: '2026-12-30', from: 20 * 60, to: 22 * 60 }
    ],
    durationHours: 3
  });
});

test('[AC-34] keeps at most seven windows and a sane booking length', () => {
  const windows = Array.from({ length: 10 }, (_, i) => ({ date: '2026-12-18', from: `${10 + i}:00`, to: `${11 + i}:00` }));
  assert.equal(planFromModel({ windows }, TODAY).windows.length, 7);

  for (const durationHours of [0, 5, 1.5, '2', undefined]) {
    assert.equal(planFromModel({ windows, durationHours }, TODAY).durationHours, 2);
  }
  assert.equal(planFromModel({ windows, durationHours: 1 }, TODAY).durationHours, 1);
  assert.equal(planFromModel({ windows, durationHours: 4 }, TODAY).durationHours, 4);
});

// ---- the keyword fallback ---------------------------------------------------------

test('[AC-33] keyword fallback understands days, times of day and length', () => {
  assert.deepEqual(planFromKeywords('Tomorrow morning for 3 hours', TODAY), {
    windows: [{ date: '2026-12-17', from: 9 * 60, to: 12 * 60 }],
    durationHours: 3
  });
  assert.deepEqual(planFromKeywords('tonight', TODAY).windows, [{ date: TODAY, from: 18 * 60, to: 21 * 60 }]);
  assert.deepEqual(planFromKeywords('friday or monday 1h', TODAY), {
    windows: [
      { date: '2026-12-18', from: 9 * 60, to: 21 * 60 },
      { date: '2026-12-21', from: 9 * 60, to: 21 * 60 }
    ],
    durationHours: 1
  });
  assert.deepEqual(planFromKeywords('wednesday afternoon and evening', TODAY).windows, [
    { date: TODAY, from: 13 * 60, to: 18 * 60 },
    { date: TODAY, from: 18 * 60, to: 21 * 60 }
  ]);
  assert.deepEqual(planFromKeywords('whenever', TODAY).windows.map((w) => w.date), [TODAY, '2026-12-17', '2026-12-18']);
  assert.equal(planFromKeywords('whenever for 9 hours', TODAY).durationHours, 2);
});

// ---- AC-35: input checks -----------------------------------------------------------

test('[AC-35] refuses a missing user, empty text and text over 300 characters', async () => {
  const service = makeService();
  for (const input of [
    { userId: undefined, text: 'tomorrow' },
    { userId: 1, text: '' },
    { userId: 1, text: '   ' },
    { userId: 1, text: 42 },
    { userId: 1, text: 'a'.repeat(301) }
  ]) {
    await assert.rejects(service.suggestTimes(input), { code: 'INVALID_INPUT' });
  }
});

// ---- AC-36: what leaves the app ---------------------------------------------------

test('[AC-36] the model receives only the message, the date and the opening hours', async () => {
  const client = fakeClient(WEEKEND_AFTERNOONS);
  await makeService({ client }).suggestTimes({ userId: 7, text: '  free this weekend afternoon  ' });

  assert.deepEqual(client.calls, [{
    text: 'free this weekend afternoon',
    today: TODAY,
    weekday: 'wednesday',
    timeZone: 'Europe/Sofia',
    openFrom: '08:00',
    openUntil: '22:00'
  }]);
});

// ---- time zone ----------------------------------------------------------------------

test('Sofia wall-clock times convert correctly in winter and summer', () => {
  assert.equal(localToUtc('2026-12-19', 13 * 60).toISOString(), '2026-12-19T11:00:00.000Z');
  assert.equal(localToUtc('2027-07-01', 10 * 60).toISOString(), '2027-07-01T07:00:00.000Z');
  // The day summer time starts (03:00 -> 04:00): 10:00 is already UTC+3.
  assert.equal(localToUtc('2027-03-28', 10 * 60).toISOString(), '2027-03-28T07:00:00.000Z');
});

test('[AC-33] keyword fallback reads "next 2 days", "night" and "noon" (a real message from the live site)', () => {
  const plan = planFromKeywords('i want to book a lab in the next 2 days im free at night and in the noon', TODAY);
  assert.deepEqual(plan.windows, [
    { date: TODAY, from: 12 * 60, to: 15 * 60 },
    { date: TODAY, from: 18 * 60, to: 21 * 60 },
    { date: '2026-12-17', from: 12 * 60, to: 15 * 60 },
    { date: '2026-12-17', from: 18 * 60, to: 21 * 60 }
  ]);
});

test('[AC-33] "afternoon" does not also count as "noon"; "this week" and "next N days" are capped at seven days', () => {
  assert.deepEqual(planFromKeywords('tomorrow afternoon', TODAY).windows, [{ date: '2026-12-17', from: 13 * 60, to: 18 * 60 }]);
  assert.equal(planFromKeywords('this week lunch', TODAY).windows.length, 7);
  assert.equal(planFromKeywords('next 10 days', TODAY).windows.at(-1).date, '2026-12-22');
  assert.equal(planFromKeywords('next 1 day', TODAY).windows.length, 1);
});

test('[AC-31] offers are spread across a long window instead of bunched at its start', async () => {
  const client = fakeClient({ windows: [{ date: '2026-12-18', from: '09:00', to: '21:00' }, { date: '2026-12-19', from: '09:00', to: '21:00' }] });
  const result = await makeService({ client }).suggestTimes({ userId: 1, text: 'friday or saturday' });

  assert.deepEqual(result.suggestions.map((s) => s.startTime), [
    '2026-12-18T07:00:00.000Z', '2026-12-18T10:00:00.000Z', '2026-12-18T13:00:00.000Z',
    '2026-12-19T07:00:00.000Z', '2026-12-19T10:00:00.000Z', '2026-12-19T13:00:00.000Z'
  ]);
});
