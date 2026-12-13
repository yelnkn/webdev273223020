// Staff features (AC-7, AC-8). Who may do what is decided here, in the service layer,
// from the role stored in the database: never from what the browser or session says.

const userRepository = require('../data/userRepository');
const staffRepository = require('../data/staffRepository');

const MAX_NAME_LENGTH = 80;

function failure(code, message) {
  const error = new Error(message);
  error.code = code;
  return error;
}

async function requireStaff(userId) {
  if (!userId) throw failure('INVALID_INPUT', 'User ID is required');

  const user = await userRepository.getUserById(userId);
  if (!user || user.role !== 'staff') {
    throw failure('FORBIDDEN', 'Only laboratory staff can do this');
  }
  return user;
}

function cleanName(name, what) {
  if (typeof name !== 'string' || name.trim() === '') {
    throw failure('INVALID_INPUT', `${what} name is required`);
  }
  if (name.trim().length > MAX_NAME_LENGTH) {
    throw failure('INVALID_INPUT', `${what} name must be at most ${MAX_NAME_LENGTH} characters`);
  }
  return name.trim();
}

function cleanId(value) {
  const id = Number(value);
  if (!Number.isInteger(id) || id <= 0) {
    throw failure('INVALID_INPUT', 'Laboratory ID must be a positive whole number');
  }
  return id;
}

// AC-7: a staff member adds a laboratory and becomes one of its staff.
async function addLab({ userId, name }) {
  await requireStaff(userId);
  const labName = cleanName(name, 'Laboratory');

  const lab = await staffRepository.createLabForStaff(labName, userId);
  if (!lab) throw failure('CONFLICT', 'A laboratory with that name already exists');
  return lab;
}

// AC-7: a staff member adds a workstation to a laboratory they look after.
async function addWorkstation({ userId, labId, name }) {
  await requireStaff(userId);
  const id = cleanId(labId);
  const workstationName = cleanName(name, 'Workstation');

  const lab = await staffRepository.getLabById(id);
  if (!lab) throw failure('NOT_FOUND', 'Laboratory not found');

  if (!(await staffRepository.isStaffOfLab(userId, id))) {
    throw failure('FORBIDDEN', 'You do not look after this laboratory');
  }

  const workstation = await staffRepository.createWorkstation(id, workstationName);
  if (!workstation) throw failure('CONFLICT', 'This laboratory already has a workstation with that name');
  return workstation;
}

async function listMyLabs(userId) {
  await requireStaff(userId);
  return staffRepository.getLabsForStaff(userId);
}

// AC-8: a staff member sees the bookings in their own laboratories only.
async function listBookingsForMyLabs(userId) {
  await requireStaff(userId);
  return staffRepository.getBookingsForStaff(userId);
}

module.exports = {
  addLab,
  addWorkstation,
  listMyLabs,
  listBookingsForMyLabs
};
