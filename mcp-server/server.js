// stdout carries only protocol messages: anything a library prints with console.log
// (dotenv announces itself, for example) goes to stderr instead.
process.env.DOTENV_CONFIG_QUIET = 'true';
console.log = console.error;

const readline = require('node:readline');
const { createBookingTools } = require('./bookingTools');
const fs = require('node:fs');
const path = require('node:path');

// The lectures, read once when the server starts.
const lectures = JSON.parse(
  fs.readFileSync(path.join(__dirname, 'lectures.json'), 'utf8')
);

// A tool result: one text part, and whether the tool failed.
function textResult(id, text, isError) {
  return {
    jsonrpc: '2.0',
    id: id,
    result: {
      content: [
        {
          type: 'text',
          text: text
        }
      ],
      isError: isError
    }
  };
}

// The tools this server offers. The description is what the model reads to choose.
const tools = [
  {
    name: 'find_lecture',
    description:
      'Return the title and topics of one course lecture by its number, 1 to 10. Use it when asked what a lecture covers.',
    inputSchema: {
      type: 'object',
      properties: {
        number: {
          type: 'integer',
          description: 'Lecture number, 1 to 10'
        }
      },
      required: ['number']
    }
  },
  {
    name: 'list_lectures',
    description: 'List some information about the lecture.',
    inputSchema: {
      type: 'object',
      properties: {}
    }
  }
];

// The booking tools act as this student account (see bookingTools.js).
const bookingTools = createBookingTools({
  credentials: {
    email: process.env.MCP_USER_EMAIL,
    password: process.env.MCP_USER_PASSWORD
  }
});

// Print one reply as one line of JSON on stdout.
function send(reply) {
  process.stdout.write(JSON.stringify(reply) + '\n');
}

// Decide what to answer. Return the reply, or null to answer nothing.
async function handle(msg) {
  if (msg.method === 'initialize') {
    return {
      jsonrpc: '2.0',
      id: msg.id,
      result: {
        protocolVersion: msg.params.protocolVersion,
        capabilities: { tools: {} },
        serverInfo: {
          name: 'campuslab',
          version: '0.1.0'
        }
      }
    };
  }

  if (msg.method === 'notifications/initialized') {
    return null;
  }

  if (msg.method === 'tools/list') {
    return {
      jsonrpc: '2.0',
      id: msg.id,
      result: {
        tools: tools.concat(bookingTools.definitions)
      }
    };
  }

  if (msg.method === 'tools/call') {
    const name = msg.params.name;
    const args = msg.params.arguments || {};

    if (name === 'find_lecture') {
      const lecture = lectures.find((l) => l.number === args.number);

      if (!lecture) {
        return textResult(
          msg.id,
          'There is no lecture ' +
            args.number +
            '. The course has lectures 1 to 10.',
          true
        );
      }

      return textResult(
        msg.id,
        'Lecture ' +
          lecture.number +
          ': ' +
          lecture.title +
          '. Topics: ' +
          lecture.topics,
        false
      );
    }

    if (name === 'list_lectures') {
      return textResult(
        msg.id,
        lectures.map((l) => l.number + '. ' + l.title).join('\n'),
        false
      );
    }

    if (bookingTools.has(name)) {
      const outcome = await bookingTools.call(name, args);
      return textResult(msg.id, outcome.text, outcome.isError);
    }

    // A tool we never offered: the message itself is wrong.
    return {
      jsonrpc: '2.0',
      id: msg.id,
      error: {
        code: -32602,
        message: 'Unknown tool: ' + name
      }
    };
  }

  if (msg.id !== undefined) {
    // Any other request we do not know.
    return {
      jsonrpc: '2.0',
      id: msg.id,
      error: {
        code: -32601,
        message: 'Unknown method: ' + msg.method
      }
    };
  }

  return null;
}

const lines = readline.createInterface({
  input: process.stdin
});

lines.on('line', async (line) => {
  console.error('got: ' + line);

  const reply = await handle(JSON.parse(line));

  if (reply) {
    send(reply);
  }
});