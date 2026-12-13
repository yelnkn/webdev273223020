process.env.NODE_ENV = 'test';

// The MCP tools must call the very same service functions as the HTTP routes.

const { test, after } = require('node:test');
const assert = require('node:assert/strict');

const { realServices } = require('../mcp-server/bookingTools');
const authService = require('../services/authService');
const bookingService = require('../services/bookingService');
const workstationService = require('../services/workstationService');
const db = require('../data/db');

after(async () => {
  await db.pool.end();
});

test('[AC-39] MCP tools use the same service functions as the routes', () => {
  const services = realServices();

  assert.equal(services.authenticate, authService.authenticate);
  assert.equal(services.listLabsAndWorkstations, workstationService.listLabsAndWorkstations);
  assert.equal(services.listAvailability, workstationService.listAvailability);
  assert.equal(services.listUserBookings, bookingService.listUserBookings);
  assert.equal(services.createBooking, bookingService.createBooking);
  assert.equal(services.cancelBooking, bookingService.cancelBooking);
});
