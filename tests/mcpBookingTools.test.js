// MCP booking tools with fake services: checks that each tool calls the service the
// HTTP route calls, as the signed-in student, and turns service errors into tool errors.

const { test } = require('node:test');
const assert = require('node:assert/strict');

const { createBookingTools, TOOLS } = require('../mcp-server/bookingTools');

const STUDENT = { id: 7, email: 'student@example.com', role: 'student' };
const CREDENTIALS = { email: 'student@example.com', password: 'password123' };

function failing(code, message) {
  return async () => {
    const error = new Error(message);
    error.code = code;
    throw error;
  };
}

function fakeServices(overrides = {}) {
  const calls = [];
  const record = (name, result) => async (...args) => {
    calls.push([name, ...args]);
    return result;
  };
  return {
    calls,
    authenticate: record('authenticate', STUDENT),
    listLabsAndWorkstations: record('listLabsAndWorkstations', [
      { name: 'Main Computer Lab', workstations: [{ id: 1, name: 'Workstation 1' }, { id: 2, name: 'Workstation 2' }] }
    ]),
    listAvailability: record('listAvailability', [
      { id: 1, name: 'Workstation 1', lab_name: 'Main Computer Lab', available: false },
      { id: 2, name: 'Workstation 2', lab_name: 'Main Computer Lab', available: true }
    ]),
    listUserBookings: record('listUserBookings', [
      { id: 5, workstation_id: 2, start_time: '2026-12-20T12:00:00.000Z', end_time: '2026-12-20T14:00:00.000Z' }
    ]),
    createBooking: record('createBooking', {
      id: 9, workstation_id: 2, start_time: '2026-12-20T12:00:00.000Z', end_time: '2026-12-20T14:00:00.000Z'
    }),
    cancelBooking: record('cancelBooking', undefined),
    ...overrides
  };
}

function tools(services, credentials = CREDENTIALS, logs = []) {
  return createBookingTools({ loadServices: () => services, credentials, log: (line) => logs.push(line) });
}

test('[AC-39] offers five booking tools, each with a description a model can choose by', () => {
  assert.deepEqual(TOOLS.map((t) => t.name), [
    'list_workstations', 'check_availability', 'list_my_bookings', 'book_workstation', 'cancel_my_booking'
  ]);
  for (const tool of TOOLS) assert.ok(tool.description.length >= 20, tool.name);

  const t = tools(fakeServices());
  assert.equal(t.definitions, TOOLS);
  assert.equal(t.has('book_workstation'), true);
  assert.equal(t.has('find_lecture'), false);
  assert.equal(t.has('toString'), false);
});

test('[AC-39] book_workstation calls createBooking as the signed-in student', async () => {
  const services = fakeServices();
  const result = await tools(services).call('book_workstation', {
    workstationId: 2, start: '2026-12-20T14:00:00+02:00', end: '2026-12-20T16:00:00+02:00'
  });

  assert.equal(result.isError, false);
  assert.match(result.text, /Booked: booking 9, workstation 2/);
  assert.deepEqual(services.calls, [
    ['authenticate', 'student@example.com', 'password123'],
    ['createBooking', { userId: 7, workstationId: 2, startTime: '2026-12-20T14:00:00+02:00', endTime: '2026-12-20T16:00:00+02:00' }]
  ]);
});

test('[AC-39] list, availability and cancel tools call their services with the student\'s ID', async () => {
  const services = fakeServices();
  const t = tools(services);

  assert.match((await t.call('list_workstations')).text, /Main Computer Lab: Workstation 1 \(ID 1\), Workstation 2 \(ID 2\)/);
  assert.equal((await t.call('check_availability', { start: 'a', end: 'b' })).text,
    'Free for the whole period:\nMain Computer Lab · Workstation 2 (ID 2)');
  assert.match((await t.call('list_my_bookings')).text, /Booking 5: workstation 2/);
  assert.equal((await t.call('cancel_my_booking', { bookingId: 5 })).text, 'Cancelled booking 5.');

  assert.deepEqual(services.calls.slice(1), [
    ['listLabsAndWorkstations'],
    ['listAvailability', { startTime: 'a', endTime: 'b' }],
    ['listUserBookings', 7],
    ['cancelBooking', { bookingId: 5, userId: 7 }]
  ]);
  // Signed in once, then remembered.
  assert.equal(services.calls.filter(([name]) => name === 'authenticate').length, 1);
});

test('[AC-39] empty results are said in words', async () => {
  const services = fakeServices({
    listAvailability: async () => [{ id: 1, name: 'W', lab_name: 'L', available: false }],
    listUserBookings: async () => []
  });
  const t = tools(services);
  assert.equal((await t.call('check_availability', { start: 'a', end: 'b' })).text, 'No workstation is free for that whole period.');
  assert.equal((await t.call('list_my_bookings')).text, 'You have no bookings.');
});

test('[AC-39] the service rules apply: another user\'s booking cannot be cancelled', async () => {
  const services = fakeServices({ cancelBooking: failing('FORBIDDEN', "Cannot cancel another user's booking") });
  const result = await tools(services).call('cancel_my_booking', { bookingId: 1 });
  assert.deepEqual(result, { text: "Cannot cancel another user's booking", isError: true });
});

test('[AC-39] overlapping, invalid and missing bookings come back as tool errors', async () => {
  for (const [code, message] of [['CONFLICT', 'overlaps'], ['INVALID_INPUT', 'bad time'], ['NOT_FOUND', 'no such workstation']]) {
    const result = await tools(fakeServices({ createBooking: failing(code, message) })).call('book_workstation', {});
    assert.deepEqual(result, { text: message, isError: true });
  }
});

test('[AC-39] an unexpected failure is logged but its details are not shown', async () => {
  const logs = [];
  const services = fakeServices({ listLabsAndWorkstations: failing(undefined, 'connection refused 10.0.0.5') });
  const result = await tools(services, CREDENTIALS, logs).call('list_workstations');

  assert.deepEqual(result, { text: 'The booking service failed. Try again later.', isError: true });
  assert.deepEqual(logs, ['Booking tool list_workstations failed: connection refused 10.0.0.5']);
});

test('[AC-39] acts only as an ordinary student: no credentials, wrong ones or a staff account are refused', async () => {
  const noCredentials = await tools(fakeServices(), null).call('list_workstations');
  assert.equal(noCredentials.isError, true);
  assert.match(noCredentials.text, /MCP_USER_EMAIL and MCP_USER_PASSWORD/);
  assert.equal((await tools(fakeServices(), { email: 'a@b.c' }).call('list_workstations')).isError, true);

  const wrong = await tools(fakeServices({ authenticate: async () => null })).call('list_workstations');
  assert.deepEqual(wrong, { text: 'MCP_USER_EMAIL and MCP_USER_PASSWORD were not accepted.', isError: true });

  const staff = await tools(fakeServices({ authenticate: async () => ({ id: 2, role: 'staff' }) })).call('list_workstations');
  assert.equal(staff.isError, true);
  assert.match(staff.text, /never as staff/);
});
