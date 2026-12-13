const express = require('express');
const router = express.Router();
const workstationService = require('../services/workstationService');

// AC-3: which workstations are free from ?start= to ?end= (ISO 8601 with a time zone).
router.get('/workstations/availability', async (req, res) => {
  if (!req.session || !req.session.user) {
    return res.status(401).json({ error: 'Authentication required' });
  }

  try {
    const workstations = await workstationService.listAvailability({
      startTime: req.query.start,
      endTime: req.query.end
    });
    return res.status(200).json(workstations);
  } catch (error) {
    if (error.code === 'INVALID_INPUT') {
      return res.status(400).json({ error: error.message });
    }
    console.error('Availability error:', error.message);
    return res.status(500).json({ error: 'Internal Server Error' });
  }
});

module.exports = router;
