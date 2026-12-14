const bookingRepository = require('../data/bookingRepository');
const workstationRepository = require('../data/workstationRepository');

/**
 * Validates an ISO 8601 timestamp string.
 * Must include an explicit timezone in the format Z or ±HH:MM.
 * Rejects impossible calendar dates (e.g., Feb 30).
 */
function validateAndNormalizeTimestamp(timestamp) {
  if (typeof timestamp !== 'string') {
    const error = new Error('Timestamp must be a string');
    error.code = 'INVALID_INPUT';
    throw error;
  }

  // Regex to ensure it looks like ISO 8601 and has an EXPLICIT timezone: Z or ±HH:MM
  // This specifically rejects formats like +02 or +0200.
  const isoRegex = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2}):(\d{2})(\.\d+)?(Z|[+-]\d{2}:\d{2})$/;
  const match = timestamp.match(isoRegex);
  
  if (!match) {
    const error = new Error('Timestamp must be a valid ISO 8601 string with timezone Z or ±HH:MM');
    error.code = 'INVALID_INPUT';
    throw error;
  }

  const year = parseInt(match[1], 10);
  const month = parseInt(match[2], 10);
  const day = parseInt(match[3], 10);

  const date = new Date(timestamp);
  
  if (isNaN(date.getTime())) {
    const error = new Error('Invalid or impossible calendar date');
    error.code = 'INVALID_INPUT';
    throw error;
  }

  // Use setUTCFullYear with full arguments to properly test leap years and 4-digit years
  const testDate = new Date(0);
  testDate.setUTCHours(0, 0, 0, 0);
  testDate.setUTCFullYear(year, month - 1, day);

  if (testDate.getUTCFullYear() !== year || 
      testDate.getUTCMonth() + 1 !== month || 
      testDate.getUTCDate() !== day) {
    const error = new Error('Invalid or impossible calendar date');
    error.code = 'INVALID_INPUT';
    throw error;
  }

  return date.toISOString();
}

async function createBooking({ userId, workstationId, startTime, endTime }) {
  if (!userId || !workstationId || !startTime || !endTime) {
    const error = new Error('Missing required booking fields');
    error.code = 'INVALID_INPUT';
    throw error;
  }

  const startUtc = validateAndNormalizeTimestamp(startTime);
  const endUtc = validateAndNormalizeTimestamp(endTime);

  const startDate = new Date(startUtc);
  const endDate = new Date(endUtc);
  const now = new Date();

  if (endDate <= startDate) {
    const error = new Error('End time must be later than start time');
    error.code = 'INVALID_INPUT';
    throw error;
  }

  if (startDate <= now) {
    const error = new Error('Booking start time must be in the future');
    error.code = 'INVALID_INPUT';
    throw error;
  }

  const workstation = await workstationRepository.getWorkstationById(workstationId);
  if (!workstation) {
    const error = new Error('Workstation not found');
    error.code = 'NOT_FOUND';
    throw error;
  }

  return await bookingRepository.createBooking({
    userId,
    workstationId,
    startTime: startUtc,
    endTime: endUtc
  });
}

async function listUserBookings(userId) {
  if (!userId) {
    const error = new Error('User ID is required');
    error.code = 'INVALID_INPUT';
    throw error;
  }
  return await bookingRepository.getBookingsByUser(userId);
}

async function listAllBookings() {
  return await bookingRepository.getAllBookings();
}

// "All bookings" as one student sees it (review finding R1): their own bookings are marked
// "You", everyone else's "Another student". No other user's e-mail or id leaves the server;
// staff see who booked their own labs through staffService instead.
async function listAllBookingsFor(viewerId) {
  const bookings = await bookingRepository.getAllBookings();
  return bookings.map(({ user_id: ownerId, booked_by: email, ...booking }) => ({
    ...booking,
    booked_by: ownerId === viewerId ? 'You' : 'Another student'
  }));
}

async function cancelBooking({ bookingId, userId }) {
  if (!userId || !bookingId) {
    const error = new Error('User ID and Booking ID are required');
    error.code = 'INVALID_INPUT';
    throw error;
  }

  const booking = await bookingRepository.getBookingById(bookingId);
  if (!booking) {
    const error = new Error('Booking not found');
    error.code = 'NOT_FOUND';
    throw error;
  }

  if (booking.user_id !== userId) {
    const error = new Error('Cannot cancel another user\'s booking');
    error.code = 'FORBIDDEN';
    throw error;
  }

  await bookingRepository.deleteBooking(bookingId);
}

module.exports = {
  validateAndNormalizeTimestamp,
  createBooking,
  listUserBookings,
  listAllBookings,
  listAllBookingsFor,
  cancelBooking
};
