process.env.NODE_ENV = 'test';

const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');

const db = require('../data/db');
const staffService = require('../services/staffService');
const workstationService = require('../services/workstationService');
const bookingService = require('../services/bookingService');

let staffId;
let studentId;
let mainLabId;
let networkingLabId;

async function idOf(sql, params) {
  const connection = await db.getDb();
  try {
    return (await connection.query(sql, params)).rows[0].id;
  } finally {
    connection.release();
  }
}

async function expectError(operation, code) {
  await assert.rejects(operation, (error) => {
    assert.equal(error.code, code);
    return true;
  });
}

function hoursFromNow(hours) {
  return new Date(Date.now() + hours * 3600000).toISOString();
}

const unique = (label) => `${label} ${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;

before(async () => {
  await db.initDb();
  const connection = await db.getDb();
  try {
    await connection.query('TRUNCATE TABLE bookings, workstations, labs, users RESTART IDENTITY CASCADE');
  } finally {
    connection.release();
  }
  await db.initDb();

  staffId = await idOf('SELECT id FROM users WHERE email = $1', ['staff@example.com']);
  studentId = await idOf('SELECT id FROM users WHERE email = $1', ['student@example.com']);
  mainLabId = await idOf('SELECT id FROM labs WHERE name = $1', ['Main Computer Lab']);
  networkingLabId = await idOf('SELECT id FROM labs WHERE name = $1', ['Networking Lab']);
});

after(async () => {
  await db.pool.end();
});

// ---- AC-7: staff add laboratories and workstations --------------------------------

test('[AC-7] staff can add a laboratory, which is saved and assigned to them', async () => {
  const name = unique('Robotics Lab');
  const lab = await staffService.addLab({ userId: staffId, name: `  ${name}  ` });

  assert.equal(lab.name, name);
  const mine = await staffService.listMyLabs(staffId);
  assert.ok(mine.some((row) => row.id === lab.id));
});

test('[AC-7] staff can add a workstation to a laboratory they look after', async () => {
  const name = unique('Workstation');
  const workstation = await staffService.addWorkstation({ userId: staffId, labId: String(mainLabId), name });

  assert.equal(workstation.name, name);
  assert.equal(workstation.lab_id, mainLabId);

  const labs = await workstationService.listLabsAndWorkstations();
  const main = labs.find((lab) => lab.id === mainLabId);
  assert.ok(main.workstations.some((w) => w.id === workstation.id));
});

test('[AC-37] a student cannot add laboratories or workstations or see lab bookings', async () => {
  await expectError(staffService.addLab({ userId: studentId, name: 'Student Lab' }), 'FORBIDDEN');
  await expectError(staffService.addWorkstation({ userId: studentId, labId: mainLabId, name: 'X' }), 'FORBIDDEN');
  await expectError(staffService.listMyLabs(studentId), 'FORBIDDEN');
  await expectError(staffService.listBookingsForMyLabs(studentId), 'FORBIDDEN');
});

test('[AC-37] an unknown or missing user is refused', async () => {
  await expectError(staffService.addLab({ userId: 999999, name: 'Ghost Lab' }), 'FORBIDDEN');
  await expectError(staffService.addLab({ userId: undefined, name: 'Ghost Lab' }), 'INVALID_INPUT');
});

test('[AC-37] staff cannot add a workstation to a laboratory they do not look after', async () => {
  await expectError(
    staffService.addWorkstation({ userId: staffId, labId: networkingLabId, name: unique('Workstation') }),
    'FORBIDDEN'
  );
});

test('[AC-38] duplicate laboratory and workstation names are refused with CONFLICT', async () => {
  await expectError(staffService.addLab({ userId: staffId, name: 'Main Computer Lab' }), 'CONFLICT');
  await expectError(
    staffService.addWorkstation({ userId: staffId, labId: mainLabId, name: 'Workstation 1' }),
    'CONFLICT'
  );
});

test('[AC-7] names and laboratory IDs are validated', async () => {
  for (const name of [undefined, 42, '', '   ', 'x'.repeat(81)]) {
    await expectError(staffService.addLab({ userId: staffId, name }), 'INVALID_INPUT');
  }
  for (const labId of ['abc', 0, -1, 1.5]) {
    await expectError(staffService.addWorkstation({ userId: staffId, labId, name: 'W' }), 'INVALID_INPUT');
  }
  await expectError(staffService.addWorkstation({ userId: staffId, labId: mainLabId, name: '' }), 'INVALID_INPUT');
  await expectError(staffService.addWorkstation({ userId: staffId, labId: 999999, name: 'W' }), 'NOT_FOUND');
});

// ---- AC-8: staff see bookings for their laboratories -------------------------------

test('[AC-8] staff see bookings in their laboratories and not in others', async () => {
  const labs = await workstationService.listLabsAndWorkstations();
  const mainWorkstation = labs.find((lab) => lab.id === mainLabId).workstations[0];
  const networkingWorkstation = labs.find((lab) => lab.id === networkingLabId).workstations[0];

  const inMain = await bookingService.createBooking({
    userId: studentId, workstationId: mainWorkstation.id, startTime: hoursFromNow(48), endTime: hoursFromNow(49)
  });
  const inNetworking = await bookingService.createBooking({
    userId: studentId, workstationId: networkingWorkstation.id, startTime: hoursFromNow(48), endTime: hoursFromNow(49)
  });

  const bookings = await staffService.listBookingsForMyLabs(staffId);
  const seen = bookings.find((b) => b.id === inMain.id);

  assert.ok(seen, 'booking in a lab the staff member looks after is listed');
  assert.equal(seen.booked_by, 'student@example.com');
  assert.equal(seen.lab_name, 'Main Computer Lab');
  assert.ok(!bookings.some((b) => b.id === inNetworking.id), 'booking in another lab is not listed');
});

// ---- AC-3: availability for a chosen period ----------------------------------------

test('[AC-3] shows which workstations are free for a chosen period', async () => {
  const labs = await workstationService.listLabsAndWorkstations();
  const workstation = labs.find((lab) => lab.id === networkingLabId).workstations[0];
  const bookedFrom = hoursFromNow(72);
  const bookedUntil = hoursFromNow(74);
  await bookingService.createBooking({
    userId: studentId, workstationId: workstation.id, startTime: bookedFrom, endTime: bookedUntil
  });

  const during = await workstationService.listAvailability({ startTime: hoursFromNow(73), endTime: hoursFromNow(75) });
  const row = during.find((w) => w.id === workstation.id);
  assert.equal(row.available, false);
  assert.equal(row.lab_name, 'Networking Lab');
  assert.ok(during.some((w) => w.available === true));

  // [start, end): a period that starts when the booking ends is free.
  const after = await workstationService.listAvailability({ startTime: bookedUntil, endTime: hoursFromNow(80) });
  assert.equal(after.find((w) => w.id === workstation.id).available, true);
});

test('[AC-3] an invalid period is refused', async () => {
  await expectError(workstationService.listAvailability({ startTime: 'tomorrow', endTime: hoursFromNow(2) }), 'INVALID_INPUT');
  await expectError(workstationService.listAvailability({ startTime: hoursFromNow(3), endTime: hoursFromNow(2) }), 'INVALID_INPUT');
  await expectError(workstationService.listAvailability({ startTime: hoursFromNow(2), endTime: hoursFromNow(2) }), 'INVALID_INPUT');
});
