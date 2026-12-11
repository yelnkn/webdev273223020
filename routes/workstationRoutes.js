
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

    let workstationOptions = '';
    let workstationList = '';

    for (const lab of labs) {
      workstationList += `<li><strong>${escapeHtml(lab.name)}</strong><ul>`;

      for (const ws of lab.workstations) {
        workstationOptions += `
          <option value="${ws.id}">
            ${escapeHtml(lab.name)} - ${escapeHtml(ws.name)}
          </option>`;

        workstationList += `<li>${escapeHtml(ws.name)}</li>`;
      }

      workstationList += '</ul></li>';
    }

    const html = `<!DOCTYPE html>
<html>
<head>
  <meta charset="UTF-8">
  <title>Workstation Booking</title>
  <style>
    body {
      font-family: Arial, sans-serif;
      max-width: 800px;
      margin: 40px auto;
      padding: 0 20px;
      background: #f5f5f5;
    }

    section {
      background: white;
      padding: 20px;
      margin-bottom: 20px;
      border-radius: 8px;
    }

    input, select, button {
      display: block;
      width: 100%;
      box-sizing: border-box;
      padding: 10px;
      margin: 10px 0;
    }

    button {
      background: #2563eb;
      color: white;
      border: none;
      border-radius: 5px;
      cursor: pointer;
    }

    button:hover {
      background: #1d4ed8;
    }

    .cancel {
      background: #dc2626;
      width: auto;
    }

    .message {
      margin-top: 10px;
      font-weight: bold;
    }

    li {
      margin: 8px 0;
    }
  </style>
</head>
<body>

  <h1>Laboratories and Workstations</h1>

  <section>
    <h2>Available Workstations</h2>
    <ul>${workstationList}</ul>
  </section>

  <section>
    <h2>Create a Booking</h2>

    <form id="bookingForm">
      <label for="workstation">Select workstation</label>
      <select id="workstation" required>
        <option value="">Choose a workstation</option>
        ${workstationOptions}
      </select>

      <label for="startAt">Start time</label>
      <input type="datetime-local" id="startAt" required>

      <label for="endAt">End time</label>
      <input type="datetime-local" id="endAt" required>

      <button type="submit" id="submitButton">Create Booking</button>
    </form>

    <p id="bookingMessage" class="message"></p>
  </section>

  <section>
    <h2>My Bookings</h2>
    <p id="loadingMessage">Loading bookings...</p>
    <ul id="bookingList"></ul>
    <p id="listMessage"></p>
  </section>

  <script>
    const bookingForm = document.getElementById('bookingForm');
    const bookingMessage = document.getElementById('bookingMessage');
    const bookingList = document.getElementById('bookingList');
    const loadingMessage = document.getElementById('loadingMessage');
    const listMessage = document.getElementById('listMessage');
    const submitButton = document.getElementById('submitButton');

    async function loadBookings() {
      loadingMessage.textContent = 'Loading bookings...';
      bookingList.innerHTML = '';
      listMessage.textContent = '';

      try {
        const response = await fetch('/bookings');

        if (!response.ok) {
          throw new Error('Could not load bookings');
        }

        const bookings = await response.json();
        loadingMessage.textContent = '';

        if (bookings.length === 0) {
          listMessage.textContent = 'You have no bookings yet.';
          return;
        }

        bookings.forEach(booking => {
          const item = document.createElement('li');

          item.textContent =
            'Workstation ' + booking.workstation_id +
            ' | ' + new Date(booking.start_time).toLocaleString() +
            ' - ' + new Date(booking.end_time).toLocaleString() + ' ';

          const cancelButton = document.createElement('button');
          cancelButton.textContent = 'Cancel';
          cancelButton.className = 'cancel';

          cancelButton.addEventListener('click', async () => {
            cancelButton.disabled = true;

            try {
              const response = await fetch('/bookings/' + booking.id, {
                method: 'DELETE'
              });

              if (!response.ok) {
                throw new Error('Could not cancel booking');
              }

              await loadBookings();
            } catch (error) {
              listMessage.textContent = error.message;
              cancelButton.disabled = false;
            }
          });

          item.appendChild(cancelButton);
          bookingList.appendChild(item);
        });
      } catch (error) {
        loadingMessage.textContent = '';
        listMessage.textContent = error.message;
      }
    }

    bookingForm.addEventListener('submit', async (event) => {
      event.preventDefault();

      bookingMessage.textContent = '';
      submitButton.disabled = true;
      submitButton.textContent = 'Creating...';

      try {
        const workstationId =
          document.getElementById('workstation').value;

        const startAt =
          new Date(document.getElementById('startAt').value).toISOString();

        const endAt =
          new Date(document.getElementById('endAt').value).toISOString();

        const response = await fetch('/bookings', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json'
          },
          body: JSON.stringify({
            workstationId: Number(workstationId),
            startAt,
            endAt
          })
        });

        const result = await response.json();

        if (!response.ok) {
          throw new Error(result.error || 'Booking failed');
        }

        bookingMessage.textContent = 'Booking created successfully!';
        bookingForm.reset();
        await loadBookings();

      } catch (error) {
        bookingMessage.textContent = error.message;
      } finally {
        submitButton.disabled = false;
        submitButton.textContent = 'Create Booking';
      }
    });

    loadBookings();
  </script>

</body>
</html>`;

    res.setHeader('Content-Type', 'text/html');
    res.status(200).send(html);

  } catch (error) {
    res.status(500).send('Internal Server Error');
  }
});

module.exports = router;
