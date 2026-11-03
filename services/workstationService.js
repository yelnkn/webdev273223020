const workstationRepository = require('../data/workstationRepository');

async function listLabsAndWorkstations() {
  return await workstationRepository.getLabsWithWorkstations();
}

module.exports = { listLabsAndWorkstations };
