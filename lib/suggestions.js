// Builds the suggestion service with its real dependencies, so that the HTTP layer
// (routes/suggestionRoutes.js) never touches the model provider: it only calls
// suggestionService.suggestTimes.

const { createSuggestionService } = require('../services/suggestionService');
const { createGeminiClient } = require('./geminiClient');
const workstationService = require('../services/workstationService');
const bookingService = require('../services/bookingService');

// Tests never reach the provider: under NODE_ENV=test there is no client, so the
// keyword fallback answers (AGENTS.md).
const client = createGeminiClient({
  apiKey: process.env.NODE_ENV === 'test' ? undefined : process.env.GEMINI_API_KEY,
  model: process.env.GEMINI_MODEL || undefined
});

module.exports = createSuggestionService({
  client,
  listWorkstations: workstationService.listLabsAndWorkstations,
  listBookings: bookingService.listAllBookings
});
