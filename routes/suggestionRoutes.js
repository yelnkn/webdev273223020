const express = require('express');
const router = express.Router();
const suggestionService = require('../lib/suggestions');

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
