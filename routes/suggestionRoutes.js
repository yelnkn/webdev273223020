const express = require('express');
const router = express.Router();
const { createSuggestionService } = require('../services/suggestionService');
const { createGeminiClient } = require('../lib/geminiClient');
const workstationService = require('../services/workstationService');
const bookingService = require('../services/bookingService');

// Tests never reach the provider: under NODE_ENV=test there is no client, so the
// keyword fallback answers (AGENTS.md).
const client = createGeminiClient({
  apiKey: process.env.NODE_ENV === 'test' ? undefined : process.env.GEMINI_API_KEY,
  model: process.env.GEMINI_MODEL || undefined
});

const suggestionService = createSuggestionService({
  client,
  listWorkstations: workstationService.listLabsAndWorkstations,
  listBookings: bookingService.listAllBookings
});

// Suggest bookable times from a description such as "free this weekend afternoon".
router.post('/suggestions', async (req, res) => {
  if (!req.session || !req.session.user) {
    return res.status(401).json({ error: 'Authentication required' });
  }

  try {
    const result = await suggestionService.suggestTimes({
      userId: req.session.user.id,
      text: req.body ? req.body.text : undefined
    });
    return res.status(200).json(result);
  } catch (error) {
    if (error.code === 'INVALID_INPUT') {
      return res.status(400).json({ error: error.message });
    }
    console.error('Suggestion error:', error.message);
    return res.status(500).json({ error: 'Internal Server Error' });
  }
});

module.exports = router;
