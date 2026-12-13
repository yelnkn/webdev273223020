// Booking tools for the MCP server. Each tool calls the same service function as its
// HTTP route, so the same rules apply (AGENTS.md: "MCP tool → the same service → data
// access → database"). The server acts as one ordinary student account, signed in with
// the same authenticate() as the login page; it refuses to act as staff.

const TOOLS = [
  {
    name: 'list_workstations',
    description:
      'List every laboratory and its workstations with their IDs. Use it to find a workstation ID before checking availability or booking.',
    inputSchema: { type: 'object', properties: {} }
  },
  {
    name: 'check_availability',
    description:
      'Show which workstations are free for the whole of a period. Times are ISO 8601 with a time zone, for example 2026-12-20T14:00:00+02:00.',
    inputSchema: {
      type: 'object',
      properties: {
        start: { type: 'string', description: 'Start of the period, ISO 8601 with time zone' },
        end: { type: 'string', description: 'End of the period, ISO 8601 with time zone' }
      },
      required: ['start', 'end']
    }
  },
  {
    name: 'list_my_bookings',
    description:
      'List the bookings of the student account this server acts as, with booking IDs, workstation IDs and times.',
    inputSchema: { type: 'object', properties: {} }
  },
  {
    name: 'book_workstation',
    description:
      'Book a workstation for the student account this server acts as. Needs a workstation ID and start and end times (ISO 8601 with time zone). Past and overlapping bookings are refused.',
    inputSchema: {
      type: 'object',
      properties: {
        workstationId: { type: 'integer', description: 'Workstation ID from list_workstations' },
        start: { type: 'string', description: 'Start time, ISO 8601 with time zone' },
        end: { type: 'string', description: 'End time, ISO 8601 with time zone' }
      },
      required: ['workstationId', 'start', 'end']
    }
  },
  {
    name: 'cancel_my_booking',
    description:
      "Cancel one of this student account's own bookings by its booking ID. Other users' bookings cannot be cancelled.",
    inputSchema: {
      type: 'object',
      properties: {
        bookingId: { type: 'integer', description: 'Booking ID from list_my_bookings' }
      },
      required: ['bookingId']
    }
  }
];

// Errors the services raise on purpose: their message is safe to show.
const KNOWN_CODES = new Set(['INVALID_INPUT', 'NOT_FOUND', 'FORBIDDEN', 'CONFLICT', 'TOOL']);

function toolError(message) {
  const error = new Error(message);
  error.code = 'TOOL';
  return error;
}

function realServices() {
  const authService = require('../services/authService');
  const bookingService = require('../services/bookingService');
  const workstationService = require('../services/workstationService');

  return {
    authenticate: authService.authenticate,
    listLabsAndWorkstations: workstationService.listLabsAndWorkstations,
    listAvailability: workstationService.listAvailability,
    listUserBookings: bookingService.listUserBookings,
    createBooking: bookingService.createBooking,
    cancelBooking: bookingService.cancelBooking
  };
}

function createBookingTools({ loadServices = realServices, credentials, log = console.error } = {}) {
  let services = null;
  let user = null;

  async function signIn() {
    if (user) return user;

    if (!credentials || !credentials.email || !credentials.password) {
      throw toolError('Booking tools need MCP_USER_EMAIL and MCP_USER_PASSWORD for an ordinary student account.');
    }

    services = services || loadServices();
    const account = await services.authenticate(credentials.email, credentials.password);
    if (!account) throw toolError('MCP_USER_EMAIL and MCP_USER_PASSWORD were not accepted.');
    if (account.role !== 'student') {
      throw toolError('The MCP server only acts as an ordinary student account, never as staff.');
    }

    user = account;
    return user;
  }

  const handlers = {
    async list_workstations() {
      const labs = await services.listLabsAndWorkstations();
      return labs
        .map((lab) => `${lab.name}: ` + lab.workstations.map((w) => `${w.name} (ID ${w.id})`).join(', '))
        .join('\n');
    },

    async check_availability(args) {
      const rows = await services.listAvailability({ startTime: args.start, endTime: args.end });
      const free = rows.filter((row) => row.available);
      if (free.length === 0) return 'No workstation is free for that whole period.';
      return 'Free for the whole period:\n' +
        free.map((row) => `${row.lab_name} · ${row.name} (ID ${row.id})`).join('\n');
    },

    async list_my_bookings(args, me) {
      const bookings = await services.listUserBookings(me.id);
      if (bookings.length === 0) return 'You have no bookings.';
      return bookings
        .map((b) => `Booking ${b.id}: workstation ${b.workstation_id}, ${b.start_time} to ${b.end_time}`)
        .join('\n');
    },

    async book_workstation(args, me) {
      const booking = await services.createBooking({
        userId: me.id,
        workstationId: args.workstationId,
        startTime: args.start,
        endTime: args.end
      });
      return `Booked: booking ${booking.id}, workstation ${booking.workstation_id}, ${booking.start_time} to ${booking.end_time}.`;
    },

    async cancel_my_booking(args, me) {
      await services.cancelBooking({ bookingId: args.bookingId, userId: me.id });
      return `Cancelled booking ${args.bookingId}.`;
    }
  };

  return {
    definitions: TOOLS,

    has(name) {
      return Object.prototype.hasOwnProperty.call(handlers, name);
    },

    // Returns { text, isError } for the MCP result.
    async call(name, args = {}) {
      try {
        const me = await signIn();
        return { text: await handlers[name](args, me), isError: false };
      } catch (error) {
        if (KNOWN_CODES.has(error.code)) return { text: error.message, isError: true };

        log(`Booking tool ${name} failed: ${error.message}`);
        return { text: 'The booking service failed. Try again later.', isError: true };
      }
    }
  };
}

module.exports = { createBookingTools, realServices, TOOLS };
