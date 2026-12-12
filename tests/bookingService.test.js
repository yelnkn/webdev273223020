
process.env.NODE_ENV = 'test';

const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');

const db = require('../data/db');
const bookingService = require('../services/bookingService');

before(async () => {
  await db.initDb();

  // Start this test suite with a clean Neon test database.
  const connection = await db.getDb();

  try {
    await connection.query(
      'TRUNCATE TABLE bookings, workstations, labs, users RESTART IDENTITY CASCADE'
    );
  } finally {
    connection.release();
  }

  // Recreate the demo user, lab and workstation.
  await db.initDb();
});

after(async () => {
  await db.pool.end();
});

function futureTime(hoursAhead) {
  return new Date(Date.now() + hoursAhead * 60 * 60 * 1000).toISOString();
}

function futureRange(hoursAhead, duration = 1) {
  return {
    startTime: futureTime(hoursAhead),
    endTime: futureTime(hoursAhead + duration)
  };
}

function formatWithOffset(date, offsetMinutes = 120) {
  const shifted = new Date(date.getTime() + offsetMinutes * 60000);

  const pad = (value) => String(value).padStart(2, '0');

  return (
    `${shifted.getUTCFullYear()}-${pad(shifted.getUTCMonth() + 1)}-${pad(shifted.getUTCDate())}` +
    `T${pad(shifted.getUTCHours())}:${pad(shifted.getUTCMinutes())}:${pad(shifted.getUTCSeconds())}` +
    `+02:00`
  );
}

async function expectError(operation, expectedCode) {
  await assert.rejects(operation, (error) => {
    assert.equal(error.code, expectedCode);
    return true;
  });
}

let userCounter = 0;

async function createSecondUser() {
  userCounter++;

  const connection = await db.getDb();

  try {
    const email = `second-student-${Date.now()}-${userCounter}-${Math.random().toString(36).slice(2)}@example.com`;

    const result = await db.run(
      connection,
      'INSERT INTO users (email, password_hash, role) VALUES (?, ?, ?) RETURNING id',
      [email, 'test-hash', 'student']
    );

    return result.lastID;
  } finally {
    connection.release();
  }
}

// AC-13, AC-14, AC-16: Successful booking and UTC normalization.
test('[AC-13, AC-14, AC-16] Creates a booking and normalizes timestamps to UTC', async () => {
  const start = new Date(Date.now() + 2 * 60 * 60 * 1000);
  const end = new Date(start.getTime() + 60 * 60 * 1000);

  const startTime = formatWithOffset(start);
  const endTime = formatWithOffset(end);

  const booking = await bookingService.createBooking({
    userId: 1,
    workstationId: 1,
    startTime,
    endTime
  });

  assert.ok(booking.id);
  assert.equal(booking.user_id, 1);
  assert.equal(booking.workstation_id, 1);
  assert.equal(booking.start_time, new Date(startTime).toISOString());
  assert.equal(booking.end_time, new Date(endTime).toISOString());
});

// AC-19: Missing timezone.
test('[AC-19] Rejects timestamps without a timezone', async () => {
  await expectError(
    () => bookingService.createBooking({
      userId: 1,
      workstationId: 1,
      startTime: '2027-01-10T10:00:00',
      endTime: '2027-01-10T11:00:00Z'
    }),
    'INVALID_INPUT'
  );
});

// AC-19: Reject shortened timezone.
test('[AC-19] Rejects timezone format +02', async () => {
  await expectError(
    () => bookingService.createBooking({
      userId: 1,
      workstationId: 1,
      startTime: '2027-01-10T10:00:00+02',
      endTime: '2027-01-10T11:00:00Z'
    }),
    'INVALID_INPUT'
  );
});

// AC-19: Reject timezone without colon.
test('[AC-19] Rejects timezone format +0200', async () => {
  await expectError(
    () => bookingService.createBooking({
      userId: 1,
      workstationId: 1,
      startTime: '2027-01-10T10:00:00+0200',
      endTime: '2027-01-10T11:00:00Z'
    }),
    'INVALID_INPUT'
  );
});

// AC-19: Impossible calendar date.
test('[AC-19] Rejects February 30', async () => {
  await expectError(
    () => bookingService.createBooking({
      userId: 1,
      workstationId: 1,
      startTime: '2030-02-30T10:00:00Z',
      endTime: '2030-02-30T11:00:00Z'
    }),
    'INVALID_INPUT'
  );
});

// Leap-year validation.
test('[AC-14] Accepts valid leap date February 29, 2028', async () => {
  const booking = await bookingService.createBooking({
    userId: 1,
    workstationId: 1,
    startTime: '2028-02-29T10:00:00Z',
    endTime: '2028-02-29T11:00:00Z'
  });

  assert.ok(booking.id);
});

// AC-15: End before start.
test('[AC-15] Rejects end time before start time', async () => {
  const startTime = futureTime(300);
  const endTime = futureTime(299);

  await expectError(
    () => bookingService.createBooking({
      userId: 1,
      workstationId: 1,
      startTime,
      endTime
    }),
    'INVALID_INPUT'
  );
});

// AC-15: End equal to start.
test('[AC-15] Rejects identical start and end times', async () => {
  const time = futureTime(310);

  await expectError(
    () => bookingService.createBooking({
      userId: 1,
      workstationId: 1,
      startTime: time,
      endTime: time
    }),
    'INVALID_INPUT'
  );
});

// AC-16: Booking in the past.
test('[AC-16] Rejects bookings starting in the past', async () => {
  await expectError(
    () => bookingService.createBooking({
      userId: 1,
      workstationId: 1,
      startTime: '2020-01-01T10:00:00Z',
      endTime: '2020-01-01T11:00:00Z'
    }),
    'INVALID_INPUT'
  );
});

// Missing workstation.
test('[AC-19] Rejects a nonexistent workstation', async () => {
  const times = futureRange(320);

  await expectError(
    () => bookingService.createBooking({
      userId: 1,
      workstationId: 999999,
      ...times
    }),
    'NOT_FOUND'
  );
});

// AC-20: Overlapping booking.
test('[AC-20] Rejects overlapping bookings with CONFLICT', async () => {
  const times = futureRange(330, 2);

  await bookingService.createBooking({
    userId: 1,
    workstationId: 1,
    ...times
  });

  await expectError(
    () => bookingService.createBooking({
      userId: 1,
      workstationId: 1,
      startTime: futureTime(331),
      endTime: futureTime(333)
    }),
    'CONFLICT'
  );
});

// AC-17: Adjacent bookings are allowed.
test('[AC-17] Allows adjacent bookings without overlap', async () => {
  const firstStart = futureTime(340);
  const firstEnd = futureTime(341);

  const first = await bookingService.createBooking({
    userId: 1,
    workstationId: 1,
    startTime: firstStart,
    endTime: firstEnd
  });

  const second = await bookingService.createBooking({
    userId: 1,
    workstationId: 1,
    startTime: firstEnd,
    endTime: futureTime(342)
  });

  assert.ok(first.id);
  assert.ok(second.id);
});

// AC-22: List only the requesting user's bookings.
test('[AC-22] Lists only the authenticated user bookings', async () => {
  const secondUserId = await createSecondUser();
  const times = futureRange(350);

  const booking = await bookingService.createBooking({
    userId: secondUserId,
    workstationId: 1,
    ...times
  });

  const bookings = await bookingService.listUserBookings(secondUserId);

  assert.ok(bookings.some(item => item.id === booking.id));
  assert.ok(bookings.every(item => item.user_id === secondUserId));
});

// AC-23, AC-27: Owner can cancel.
test('[AC-23, AC-27] Allows a user to cancel their own booking', async () => {
  const times = futureRange(360);

  const booking = await bookingService.createBooking({
    userId: 1,
    workstationId: 1,
    ...times
  });

  await bookingService.cancelBooking({
    bookingId: booking.id,
    userId: 1
  });

  const bookings = await bookingService.listUserBookings(1);

  assert.equal(
    bookings.some(item => item.id === booking.id),
    false
  );
});

// AC-24: Another user cannot cancel.
test.skip('[AC-24] Prevents another user from cancelling a booking', async () => {
  const secondUserId = await createSecondUser();
  const times = futureRange(370);

  const booking = await bookingService.createBooking({
    userId: 1,
    workstationId: 1,
    ...times
  });

  await expectError(
    () => bookingService.cancelBooking({
      bookingId: booking.id,
      userId: secondUserId
    }),
    'FORBIDDEN'
  );
});

// AC-25: Missing booking.
test('[AC-25] Returns NOT_FOUND when cancelling a nonexistent booking', async () => {
  await expectError(
    () => bookingService.cancelBooking({
      bookingId: 999999,
      userId: 1
    }),
    'NOT_FOUND'
  );
});
// Additional validation tests for full service coverage.

test('Rejects a non-string timestamp', async () => {
  await expectError(
    () => bookingService.createBooking({
      userId: 1,
      workstationId: 1,
      startTime: 12345,
      endTime: futureTime(400)
    }),
    'INVALID_INPUT'
  );
});

test('Rejects an invalid timestamp that cannot be parsed', async () => {
  await expectError(
    () => bookingService.createBooking({
      userId: 1,
      workstationId: 1,
      startTime: '2027-01-10T25:00:00Z',
      endTime: '2027-01-10T26:00:00Z'
    }),
    'INVALID_INPUT'
  );
});

test('Rejects listing bookings without a user ID', async () => {
  await expectError(
    () => bookingService.listUserBookings(null),
    'INVALID_INPUT'
  );
});

test('Rejects cancellation without a user ID or booking ID', async () => {
  await expectError(
    () => bookingService.cancelBooking({
      bookingId: 1,
      userId: null
    }),
    'INVALID_INPUT'
  );
});

test('[AC-29] Lists all bookings with laboratory, workstation and account details', async () => {
  const times = futureRange(500);
  await bookingService.createBooking({
    userId: 1,
    workstationId: 1,
    ...times
  });

  const bookings = await bookingService.listAllBookings();
  const booking = bookings.find(item => item.user_id === 1);

  assert.ok(booking);
  assert.equal(booking.lab_name, 'Main Computer Lab');
  assert.equal(booking.workstation_name, 'Workstation 1');
  assert.equal(booking.booked_by, 'student@example.com');
  assert.ok(booking.start_time);
  assert.ok(booking.end_time);
});
