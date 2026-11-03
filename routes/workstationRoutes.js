const express = require('express');
const router = express.Router();
const workstationService = require('../services/workstationService');

function escapeHtml(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}

router.get('/workstations', async (req, res) => {
  if (!req.session || !req.session.user) {
    return res.redirect('/login');
  }

  try {
    const labs = await workstationService.listLabsAndWorkstations();

    let html = `<!DOCTYPE html>
<html>
<head><title>Workstations</title></head>
<body>
<h1>Laboratories and Workstations</h1>
<ul>`;

    for (const lab of labs) {
      html += `<li><strong>${escapeHtml(lab.name)}</strong><ul>`;
      for (const ws of lab.workstations) {
        html += `<li>${escapeHtml(ws.name)}</li>`;
      }
      html += `</ul></li>`;
    }

    html += `</ul>
</body>
</html>`;

    res.setHeader('Content-Type', 'text/html');
    res.status(200).send(html);
  } catch (error) {
    res.status(500).send('Internal Server Error');
  }
});

module.exports = router;
