const { validateAndNormalizeTimestamp } = require('./bookingService');
const workstationRepository = require('../data/workstationRepository');

async function listLabsAndWorkstations() {
  return await workstationRepository.getLabsWithWorkstations();
}

// AC-3: which workstations are free for the whole of a chosen period.
async function listAvailability({ startTime, endTime }) {
  const start = validateAndNormalizeTimestamp(startTime);
  const end = validateAndNormalizeTimestamp(endTime);

  if (new Date(end) <= new Date(start)) {
    const error = new Error('End time must be later than start time');
    error.code = 'INVALID_INPUT';
    throw error;
  }

  return workstationRepository.getAvailability(start, end);
}

module.exports = { listLabsAndWorkstations, listAvailability };
