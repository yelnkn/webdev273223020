
const express = require('express');
const router = express.Router();
const bookingService = require('../services/bookingService');

// Errors the service raises on purpose carry a code, and their message is meant for the user.
// Anything else is unexpected: log it, and send a fixed sentence (review finding R6).
function sendError(res, error) {
  const status = getStatusCode(error);
  if (status === 500) {
    console.error('Booking route error:', error.message);
    return res.status(500).json({ error: 'Internal Server Error' });
  }
  return res.status(status).json({ error: error.message });
}

function getStatusCode(error) {
  switch (error.code) {
    case 'INVALID_INPUT':
      return 400;
    case 'FORBIDDEN':
      return 403;
    case 'NOT_FOUND':
      return 404;
    case 'CONFLICT':
      return 409;
    default:
      return 500;
  }
}

// Create a booking
router.post('/bookings', async (req, res) => {
  if (!req.session || !req.session.user) {
    return res.status(401).json({ error: 'Authentication required' });
  }

  try {
    const booking = await bookingService.createBooking({
      userId: req.session.user.id,
      workstationId: req.body.workstationId,
      startTime: req.body.startAt,
      endTime: req.body.endAt
    });

    return res.status(201).json(booking);
  } catch (error) {
    return sendError(res, error);
  }
});

// List all bookings for authenticated users.
router.get('/bookings/all', async (req, res) => {
  if (!req.session || !req.session.user) {
    return res.status(401).json({ error: 'Authentication required' });
  }

  try {
    const bookings = await bookingService.listAllBookingsFor(req.session.user.id);
    return res.status(200).json(bookings);
  } catch (error) {
    return res.status(500).json({ error: 'Internal Server Error' });
  }
});

// List the logged-in user's bookings
router.get('/bookings', async (req, res) => {
  if (!req.session || !req.session.user) {
    return res.status(401).json({ error: 'Authentication required' });
  }

  try {
    const bookings = await bookingService.listUserBookings(
      req.session.user.id
    );

    return res.status(200).json(bookings);
  } catch (error) {
    return res.status(500).json({ error: 'Internal Server Error' });
  }
});

// Cancel a booking
router.delete('/bookings/:id', async (req, res) => {
  if (!req.session || !req.session.user) {
    return res.status(401).json({ error: 'Authentication required' });
  }

  try {
    await bookingService.cancelBooking({
      bookingId: req.params.id,
      userId: req.session.user.id
    });

    return res.status(204).send();
  } catch (error) {
    return sendError(res, error);
  }
});

module.exports = router;

