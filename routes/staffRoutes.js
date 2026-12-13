const express = require('express');
const router = express.Router();
const staffService = require('../services/staffService');

const STATUS = { INVALID_INPUT: 400, FORBIDDEN: 403, NOT_FOUND: 404, CONFLICT: 409 };

// Turns a service error into a status code. Unknown errors never show their message.
function sendError(res, error) {
  const status = STATUS[error.code];
  if (status) return res.status(status).json({ error: error.message });

  console.error('Staff route error:', error.message);
  return res.status(500).json({ error: 'Internal Server Error' });
}

function requireSession(req, res) {
  if (req.session && req.session.user) return req.session.user.id;
  res.status(401).json({ error: 'Authentication required' });
  return null;
}

// AC-7: add a laboratory.
router.post('/labs', async (req, res) => {
  const userId = requireSession(req, res);
  if (!userId) return undefined;

  try {
    const lab = await staffService.addLab({ userId, name: req.body ? req.body.name : undefined });
    return res.status(201).json(lab);
  } catch (error) {
    return sendError(res, error);
  }
});

// AC-7: add a workstation to a laboratory.
router.post('/labs/:labId/workstations', async (req, res) => {
  const userId = requireSession(req, res);
  if (!userId) return undefined;

  try {
    const workstation = await staffService.addWorkstation({
      userId,
      labId: req.params.labId,
      name: req.body ? req.body.name : undefined
    });
    return res.status(201).json(workstation);
  } catch (error) {
    return sendError(res, error);
  }
});

// The laboratories this staff member looks after.
router.get('/staff/labs', async (req, res) => {
  const userId = requireSession(req, res);
  if (!userId) return undefined;

  try {
    return res.status(200).json(await staffService.listMyLabs(userId));
  } catch (error) {
    return sendError(res, error);
  }
});

// AC-8: bookings in this staff member's laboratories.
router.get('/staff/bookings', async (req, res) => {
  const userId = requireSession(req, res);
  if (!userId) return undefined;

  try {
    return res.status(200).json(await staffService.listBookingsForMyLabs(userId));
  } catch (error) {
    return sendError(res, error);
  }
});

module.exports = router;
