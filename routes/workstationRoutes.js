
const express = require('express');
const router = express.Router();
const workstationService = require('../services/workstationService');
const staffService = require('../services/staffService');

function escapeHtml(value) {
  return String(value)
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

    // The staff panel is shown only when the service confirms the staff role.
    let staffLabs = null;
    if (req.session.user.role === 'staff') {
      try {
        staffLabs = await staffService.listMyLabs(req.session.user.id);
      } catch (error) {
        staffLabs = null;
      }
    }

    const totalWorkstations = labs.reduce(
      (total, lab) => total + lab.workstations.length,
      0
    );

    let workstationCards = '';
    let workstationOptions = '';

    for (const lab of labs) {
      let cards = '';

      for (const workstation of lab.workstations) {
        cards += `
          <article class="workstation-card">
            <div class="workstation-icon" aria-hidden="true">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor"
                   stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">
                <rect x="3" y="4" width="18" height="13" rx="2"/>
                <path d="M8 21h8M12 17v4"/>
              </svg>
            </div>
            <div class="workstation-info">
              <h4>${escapeHtml(workstation.name)}</h4>
              <p>Booking requests checked automatically</p>
            </div>
            <span class="status-tag">Bookable</span>
            <button
              class="select-workstation"
              type="button"
              data-workstation="${escapeHtml(workstation.id)}"
            >
              Select
            </button>
          </article>`;

        workstationOptions += `
          <option value="${escapeHtml(workstation.id)}" data-label="${escapeHtml(lab.name)} — ${escapeHtml(workstation.name)}">
            ${escapeHtml(lab.name)} — ${escapeHtml(workstation.name)}
          </option>`;
      }

      workstationCards += `
        <section class="lab-card">
          <div class="lab-heading">
            <div class="lab-icon" aria-hidden="true">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor"
                   stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">
                <path d="M4 21V5l8-3 8 3v16"/>
                <path d="M9 21v-5h6v5M8 8h.01M16 8h.01M8 12h.01M16 12h.01"/>
              </svg>
            </div>
            <div>
              <h3>${escapeHtml(lab.name)}</h3>
              <p>${lab.workstations.length} workstation${lab.workstations.length === 1 ? '' : 's'}</p>
            </div>
          </div>
          <div class="workstation-list">
            ${cards || '<p class="empty-note">No workstations in this laboratory yet.</p>'}
          </div>
        </section>`;
    }

    if (labs.length === 0) {
      workstationCards = `
        <div class="empty-panel">
          <div class="empty-icon">⌂</div>
          <h3>No laboratories available</h3>
          <p>There are currently no laboratories registered in the system.</p>
        </div>`;
    }

    if (totalWorkstations === 0) {
      workstationOptions = '<option value="">No workstations available</option>';
    }

    const userEmail = escapeHtml(req.session.user.email || 'Student');
    const firstName = escapeHtml(
      (req.session.user.email || 'Student').split('@')[0]
    );

    const html = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="theme-color" content="#14263d">
  <title>Dashboard | CampusLab</title>

  <style>
    :root {
      --text-xs: 0.75rem;
      --text-sm: 0.8125rem;
      --text-base: 0.875rem;
      --text-md: 1rem;
      --text-lg: 1.25rem;
      --text-xl: 1.625rem;
      --text-2xl: 2rem;
      --text-3xl: 2.5rem;
      --text-display: clamp(2rem, 4vw, 2.8rem);
      --space-0: 2px;
      --space-1: 4px;
      --space-2: 8px;
      --space-3: 12px;
      --space-4: 16px;
      --space-5: 20px;
      --space-6: 24px;
      --space-8: 32px;
      --space-10: 40px;
      --space-12: 48px;
      --space-16: 64px;
      --navy: #14263d;
      --navy-light: #203b59;
      --teal: #217770;
      --teal-dark: #1d6c65;
      --background: #f3f5f7;
      --surface: #ffffff;
      --text: #202c3b;
      --muted: #556070;
      --border: #e1e6eb;
      --green: #1b6b4a;
      --green-bg: #e8f5ee;
      --red: #b84242;
      --shadow: 0 5px 20px rgb(20 38 61 / 5%);
    }

    * {
      box-sizing: border-box;
    }

    body {
      margin: 0;
      background: var(--background);
      color: var(--text);
      font-family: Inter, "Segoe UI", Arial, sans-serif;
      line-height: 1.6;
    }

    button, input, select {
      font: inherit;
    }

    .navbar {
      min-height: 72px;
      padding: 0 max(5%, calc((100% - 1200px) / 2));
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: var(--space-5);
      background: var(--navy);
      color: white;
    }

    .brand {
      display: flex;
      align-items: center;
      gap: var(--space-3);
      color: white;
      text-decoration: none;
      font-size: var(--text-lg);
      font-weight: 750;
      letter-spacing: -0.5px;
    }

    .brand-mark {
      width: 37px;
      height: 37px;
      display: grid;
      place-items: center;
      background: var(--teal);
      border-radius: 9px;
    }

    .brand-mark svg {
      width: 22px;
      height: 22px;
    }

    .nav-right {
      display: flex;
      align-items: center;
      gap: var(--space-5);
    }

    .nav-user {
      color: #d3dce6;
      font-size: var(--text-base);
    }

    .logout-button {
      padding: var(--space-2) var(--space-4);
      color: white;
      background: transparent;
      border: 1px solid #63758a;
      border-radius: 7px;
      cursor: pointer;
    }

    .logout-button:hover {
      background: var(--navy-light);
    }

    main {
      width: min(1120px, calc(100% - 40px));
      margin: 0 auto;
      padding: var(--space-10) 0 var(--space-16);
    }

    .welcome {
      display: flex;
      align-items: flex-end;
      justify-content: space-between;
      gap: var(--space-5);
      margin-bottom: var(--space-8);
    }

    .eyebrow {
      margin: 0 0 var(--space-2);
      color: var(--teal-dark);
      font-size: var(--text-xs);
      font-weight: 750;
      letter-spacing: 1.4px;
      text-transform: uppercase;
    }

    h1 {
      margin: 0;
      color: var(--navy);
      font-family: Georgia, "Times New Roman", serif;
      font-size: var(--text-display);
      font-weight: 500;
      letter-spacing: -0.7px;
      line-height: 1.2;
    }

    .welcome-text {
      margin: var(--space-2) 0 0;
      color: var(--muted);
    }

    .date-note {
      color: var(--muted);
      font-size: var(--text-base);
      white-space: nowrap;
    }

    .stats {
      display: grid;
      grid-template-columns: repeat(3, 1fr);
      gap: var(--space-4);
      margin-bottom: var(--space-10);
    }

    .stat-card {
      display: flex;
      align-items: center;
      gap: var(--space-4);
      padding: var(--space-5);
      background: var(--surface);
      border: 1px solid var(--border);
      border-radius: 12px;
      box-shadow: var(--shadow);
    }

    .stat-icon {
      width: 46px;
      height: 46px;
      flex: 0 0 46px;
      display: grid;
      place-items: center;
      color: var(--teal-dark);
      background: #e5f1ef;
      border-radius: 11px;
    }

    .stat-icon svg {
      width: 23px;
      height: 23px;
    }

    .stat-number {
      color: var(--navy);
      font-size: var(--text-xl);
      font-weight: 750;
      line-height: 1.2;
    }

    .stat-label {
      margin-top: var(--space-0);
      color: var(--muted);
      font-size: var(--text-sm);
    }

    .section-heading {
      display: flex;
      align-items: flex-end;
      justify-content: space-between;
      gap: var(--space-4);
      margin-bottom: var(--space-4);
    }

    .section-heading h2 {
      margin: 0;
      color: var(--navy);
      font-family: Georgia, "Times New Roman", serif;
      font-size: var(--text-xl);
      font-weight: 500;
    }

    .section-heading p {
      margin: var(--space-1) 0 0;
      color: var(--muted);
      font-size: var(--text-base);
    }

    .lab-grid {
      display: grid;
      grid-template-columns: repeat(2, minmax(0, 1fr));
      gap: var(--space-4);
    }

    .lab-card {
      overflow: hidden;
      background: var(--surface);
      border: 1px solid var(--border);
      border-radius: 12px;
      box-shadow: var(--shadow);
    }

    .lab-heading {
      display: flex;
      align-items: center;
      gap: var(--space-3);
      padding: var(--space-5) var(--space-5);
      background: #f9fbfc;
      border-bottom: 1px solid var(--border);
    }

    .lab-icon {
      width: 42px;
      height: 42px;
      flex: 0 0 42px;
      display: grid;
      place-items: center;
      color: var(--teal-dark);
      background: #e5f1ef;
      border-radius: 10px;
    }

    .lab-icon svg {
      width: 22px;
      height: 22px;
    }

    .lab-heading h3 {
      margin: 0;
      color: var(--navy);
      font-size: var(--text-md);
    }

    .lab-heading p {
      margin: var(--space-0) 0 0;
      color: var(--muted);
      font-size: var(--text-sm);
    }

    .workstation-list {
      padding: var(--space-2) var(--space-4);
    }

    .workstation-card {
      display: flex;
      align-items: center;
      gap: var(--space-3);
      padding: var(--space-4) var(--space-0);
      border-bottom: 1px solid #edf0f3;
    }

    .workstation-card:last-child {
      border-bottom: none;
    }

    .workstation-icon {
      width: 39px;
      height: 39px;
      flex: 0 0 39px;
      display: grid;
      place-items: center;
      color: var(--navy-light);
      background: #edf1f6;
      border-radius: 9px;
    }

    .workstation-icon svg {
      width: 21px;
      height: 21px;
    }

    .workstation-info {
      min-width: 0;
      flex: 1;
    }

    .workstation-info h4 {
      margin: 0;
      color: var(--text);
      font-size: var(--text-base);
    }

    .workstation-info p {
      margin: var(--space-0) 0 0;
      color: var(--muted);
      font-size: var(--text-xs);
    }

    .status-tag {
      padding: var(--space-1) var(--space-2);
      color: var(--green);
      background: var(--green-bg);
      border-radius: 20px;
      font-size: var(--text-xs);
      font-weight: 700;
      white-space: nowrap;
    }

    .select-workstation {
      padding: var(--space-2) var(--space-3);
      color: var(--teal-dark);
      background: white;
      border: 1px solid #b7d5d0;
      border-radius: 7px;
      font-size: var(--text-sm);
      font-weight: 650;
      cursor: pointer;
    }

    .select-workstation:hover {
      color: white;
      background: var(--teal);
      border-color: var(--teal);
    }

    .booking-layout {
      display: grid;
      grid-template-columns: 1fr 0.9fr;
      gap: var(--space-5);
      margin-top: var(--space-10);
      align-items: start;
    }

    .panel {
      padding: var(--space-6);
      background: var(--surface);
      border: 1px solid var(--border);
      border-radius: 12px;
      box-shadow: var(--shadow);
    }

    .panel-heading {
      margin: 0;
      color: var(--navy);
      font-family: Georgia, "Times New Roman", serif;
      font-size: var(--text-lg);
      font-weight: 500;
    }

    .panel-description {
      margin: var(--space-1) 0 var(--space-5);
      color: var(--muted);
      font-size: var(--text-base);
    }

    label {
      display: block;
      margin: var(--space-4) 0 var(--space-2);
      color: var(--text);
      font-size: var(--text-base);
      font-weight: 650;
    }

    input, select {
      width: 100%;
      min-height: 47px;
      padding: var(--space-2) var(--space-3);
      color: var(--text);
      background: #fbfcfd;
      border: 1px solid #d8e0e7;
      border-radius: 7px;
    }

    input:focus, select:focus {
      /* No "outline: none": the gold :focus-visible outline must show on fields too. */
      border-color: var(--teal);
      box-shadow: 0 0 0 3px rgb(39 135 126 / 12%);
    }

    .primary-button {
      width: 100%;
      min-height: 49px;
      margin-top: var(--space-6);
      color: white;
      background: var(--teal);
      border: none;
      border-radius: 8px;
      font-weight: 700;
      cursor: pointer;
      transition: background 0.2s;
    }

    .primary-button:hover {
      background: var(--teal-dark);
    }

    button:disabled {
      cursor: not-allowed;
      opacity: 0.6;
    }


    .all-bookings-panel {
      margin-top: var(--space-5);
    }

    .booking-filters {
      display: grid;
      grid-template-columns: repeat(2, minmax(0, 1fr));
      gap: var(--space-3);
      margin: var(--space-4) 0;
    }

    .booking-filters label {
      margin: 0 0 var(--space-1);
    }

    .table-wrap {
      overflow-x: auto;
    }

    .all-bookings-table {
      width: 100%;
      border-collapse: collapse;
      min-width: 700px;
      font-size: var(--text-sm);
    }

    .all-bookings-table th,
    .all-bookings-table td {
      padding: var(--space-3) var(--space-2);
      text-align: left;
      border-bottom: 1px solid var(--border);
      white-space: nowrap;
    }

    .all-bookings-table th {
      color: var(--muted);
      font-size: var(--text-xs);
      text-transform: uppercase;
      letter-spacing: 0.04em;
    }

    .all-bookings-table td {
      color: var(--text);
    }

    @media (max-width: 700px) {
      .booking-filters {
        grid-template-columns: 1fr;
      }
    }

    .booking-list {
      display: grid;
      gap: var(--space-3);
    }

    .booking-item {
      padding: var(--space-4);
      background: #fbfcfd;
      border: 1px solid var(--border);
      border-radius: 9px;
    }

    .booking-top {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: var(--space-2);
    }

    .booking-name {
      color: var(--navy);
      font-weight: 700;
    }

    .booking-date {
      margin-top: var(--space-2);
      color: var(--muted);
      font-size: var(--text-sm);
    }

    .booking-time {
      display: flex;
      align-items: center;
      gap: var(--space-2);
    }

    .booking-time svg {
      width: 16px;
      height: 16px;
    }

    .cancel-button {
      margin-top: var(--space-3);
      padding: var(--space-2) var(--space-3);
      color: var(--red);
      background: white;
      border: 1px solid #e8caca;
      border-radius: 7px;
      font-size: var(--text-sm);
      font-weight: 650;
      cursor: pointer;
    }

    .cancel-button:hover {
      background: #fff1f1;
    }

    .message {
      margin: var(--space-3) 0 0;
      font-size: var(--text-base);
    }

    .success {
      color: var(--green);
    }

    .error {
      color: var(--red);
    }

    .muted {
      color: var(--muted);
    }

    .empty-panel {
      padding: var(--space-8) var(--space-5);
      color: var(--muted);
      background: var(--surface);
      border: 1px dashed #cbd5df;
      border-radius: 12px;
      text-align: center;
    }

    .empty-panel h3 {
      margin: var(--space-2) 0 var(--space-1);
      color: var(--navy);
    }

    .empty-panel p {
      margin: 0;
      font-size: var(--text-base);
    }

    .empty-icon {
      font-size: var(--text-2xl);
    }

    .empty-note {
      color: var(--muted);
      font-size: var(--text-base);
    }

    .footer {
      padding: var(--space-5);
      color: var(--muted);
      border-top: 1px solid var(--border);
      font-size: var(--text-sm);
      text-align: center;
    }

    :focus-visible {
      outline: 3px solid #d4a84e;
      outline-offset: 3px;
    }

    @media (max-width: 800px) {
      .lab-grid {
        grid-template-columns: 1fr;
      }

      .booking-layout {
        grid-template-columns: 1fr;
      }

      .stats {
        gap: var(--space-2);
      }

      .stat-card {
        padding: var(--space-4);
      }
    }

    @media (max-width: 560px) {
      .navbar {
        padding: var(--space-3) var(--space-4);
        min-height: 65px;
      }

      .nav-right {
        gap: var(--space-2);
      }

      .nav-user {
        display: none;
      }

      main {
        width: calc(100% - 28px);
        padding-top: var(--space-8);
      }

      .welcome {
        display: block;
      }

      .date-note {
        display: block;
        margin-top: var(--space-2);
      }

      .stats {
        grid-template-columns: 1fr;
      }

      .stat-card {
        padding: var(--space-3) var(--space-4);
      }

      .stat-icon {
        width: 40px;
        height: 40px;
        flex-basis: 40px;
      }

      .section-heading {
        align-items: flex-start;
        flex-direction: column;
      }

      .panel {
        padding: var(--space-5);
      }

      .workstation-card {
        flex-wrap: wrap;
      }
    }

    /* Staff panel (AC-7, AC-8). */
    .staff-panel {
      margin-bottom: var(--space-6);
    }

    .staff-forms {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(16rem, 1fr));
      gap: var(--space-6);
    }

    .staff-subheading {
      margin: var(--space-6) 0 var(--space-2);
      font-size: var(--text-md);
    }

    #availabilityMessage {
      margin: var(--space-2) 0 0;
    }

    /* Booking suggestions (the model feature). */
    .suggest-panel {
      margin-bottom: var(--space-6);
    }

    .suggest-row {
      display: flex;
      gap: var(--space-3);
      align-items: stretch;
    }

    .suggest-row input {
      flex: 1;
      min-width: 0;
    }

    .suggest-button {
      width: auto;
      margin-top: 0;
      padding: 0 var(--space-6);
      white-space: nowrap;
    }

    .suggest-note {
      margin: var(--space-4) 0 var(--space-3);
      color: var(--muted);
      font-size: var(--text-sm);
    }

    .suggest-results {
      display: grid;
      grid-template-columns: repeat(auto-fill, minmax(15rem, 1fr));
      gap: var(--space-3);
    }

    .suggestion-card {
      display: grid;
      gap: var(--space-2);
      padding: var(--space-4);
      background: #fafbfc;
      border: 1px dashed #9fb3c8;
      border-radius: 10px;
    }

    .suggestion-tag {
      justify-self: start;
      padding: var(--space-1) var(--space-2);
      color: var(--navy);
      background: #e6edf5;
      border-radius: 20px;
      font-size: var(--text-xs);
      font-weight: 700;
    }

    .suggestion-place {
      font-weight: 700;
    }

    .suggestion-time {
      color: var(--muted);
      font-size: var(--text-sm);
    }

    .suggestion-book {
      min-height: 44px;
      color: var(--teal-dark);
      background: white;
      border: 1px solid #b7d5d0;
      border-radius: 7px;
      font-weight: 650;
      cursor: pointer;
    }

    @media (max-width: 560px) {
      .suggest-row {
        flex-direction: column;
      }

      .suggest-button {
        width: 100%;
      }
    }

    /* Reserve space for content that arrives after the page loads, so nothing
       below it jumps when the bookings come in (docs/UI.md). */
    #bookingList {
      height: 17rem;
      overflow-y: auto;
      align-content: start;
    }

    .table-wrap {
      height: 14rem;
      overflow-y: auto;
    }

    #loadingMessage,
    #listMessage,
    #allBookingsLoading,
    #allBookingsMessage {
      min-height: 1.5em;
    }

    /* Touch targets: at least 44px tall (docs/UI.md). */
    .select-workstation,
    .cancel-button,
    .logout-button,
    .brand {
      min-height: 44px;
    }

    @media (prefers-reduced-motion: reduce) {
      *,
      *::before,
      *::after {
        scroll-behavior: auto !important;
        transition-duration: 0.01ms !important;
        animation-duration: 0.01ms !important;
      }
    }
  </style>
</head>

<body>
  <header class="navbar">
    <a class="brand" href="/workstations">
      <span class="brand-mark" aria-hidden="true">
        <svg viewBox="0 0 24 24" fill="none" stroke="white"
             stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
          <path d="M3 5.5c3.5-1.2 6.5-.5 9 1.5v13c-2.5-2-5.5-2.7-9-1.5z"/>
          <path d="M21 5.5c-3.5-1.2-6.5-.5-9 1.5v13c2.5-2 5.5-2.7 9-1.5z"/>
        </svg>
      </span>
      CampusLab
    </a>

      <div class="nav-right">
      <span class="nav-user">${userEmail}</span>

      ${!req.session.user.google_sub ? `
        <a
          href="/auth/google/link"
          style="color: white; text-decoration: none; font-size: var(--text-base); display: inline-flex; align-items: center; min-height: 44px; padding: 0 var(--space-2);"
        >
          Link Google
        </a>
      ` : ''}

      <button class="logout-button" id="logoutButton" type="button">
        Sign out
      </button>
    </div>
  </header>

  <main>
    <section class="welcome">
      <div>
        <p class="eyebrow">Student workspace</p>
        <h1>Welcome back, ${firstName}.</h1>
        <p class="welcome-text">
          Find your workspace and make the most of your study time.
        </p>
      </div>
      <span class="date-note" id="currentDate"></span>
    </section>

    <section class="stats" aria-label="Laboratory overview">
      <article class="stat-card">
        <div class="stat-icon" aria-hidden="true">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor"
               stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
            <path d="M4 21V5l8-3 8 3v16"/>
            <path d="M9 21v-5h6v5"/>
          </svg>
        </div>
        <div>
          <div class="stat-number">${labs.length}</div>
          <div class="stat-label">Laboratories</div>
        </div>
      </article>

      <article class="stat-card">
        <div class="stat-icon" aria-hidden="true">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor"
               stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
            <rect x="3" y="4" width="18" height="13" rx="2"/>
            <path d="M8 21h8M12 17v4"/>
          </svg>
        </div>
        <div>
          <div class="stat-number">${totalWorkstations}</div>
          <div class="stat-label">Workstations</div>
        </div>
      </article>

      <article class="stat-card">
        <div class="stat-icon" aria-hidden="true">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor"
               stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
            <rect x="3" y="5" width="18" height="16" rx="2"/>
            <path d="M16 3v4M8 3v4M3 10h18"/>
            <path d="m9 15 2 2 4-4"/>
          </svg>
        </div>
        <div>
          <div class="stat-number" id="bookingCount">—</div>
          <div class="stat-label">My bookings</div>
        </div>
      </article>
    </section>

    <section>
      <div class="section-heading">
        <div>
          <h2>Explore laboratories</h2>
          <p>Choose a workstation for your next study session.</p>
        </div>
      </div>

      <div class="lab-grid">
        ${workstationCards}
      </div>
    </section>

    <section class="panel suggest-panel" aria-labelledby="suggestHeading">
      <h2 class="panel-heading" id="suggestHeading">Find a time with the assistant</h2>
      <p class="panel-description">
        Say when you are free, for example "this weekend afternoon" or "tomorrow morning for 3 hours".
        The assistant reads your message; the app then checks which workstations are really free.
      </p>

      <form id="suggestForm">
        <label for="suggestText">When are you free?</label>
        <div class="suggest-row">
          <input type="text" id="suggestText" maxlength="300" required
            placeholder="e.g. I'm free this weekend afternoon">
          <button type="submit" class="primary-button suggest-button" id="suggestButton">
            Suggest times
          </button>
        </div>
      </form>

      <p id="suggestStatus" class="message" role="status" aria-live="polite"></p>
      <p id="suggestNote" class="suggest-note" hidden></p>
      <div id="suggestResults" class="suggest-results"></div>
    </section>

    <section class="booking-layout">
      <div class="panel" id="bookingPanel">
        <h2 class="panel-heading">Reserve a workstation</h2>
        <p class="panel-description">
          Select your laboratory workstation and preferred time.
        </p>

        <form id="bookingForm">
          <label for="workstation">Workstation</label>
          <select id="workstation" required>
            <option value="">Choose a workstation</option>
            ${workstationOptions}
          </select>

          <label for="startAt">Start date and time</label>
          <input type="datetime-local" id="startAt" required>

          <label for="endAt">End date and time</label>
          <input type="datetime-local" id="endAt" required>

          <p id="availabilityMessage" class="message" role="status" aria-live="polite"></p>

          <button type="submit" class="primary-button" id="submitButton"
            ${totalWorkstations === 0 ? 'disabled' : ''}>
            Confirm booking
          </button>
        </form>

        <p id="bookingMessage" class="message" role="status" aria-live="polite"></p>
      </div>

      <div class="panel">
        <h2 class="panel-heading">My bookings</h2>
        <p class="panel-description">
          Review and manage your reserved study sessions.
        </p>

        <p id="loadingMessage" class="muted" role="status">
          Loading your bookings...
        </p>

        <div class="booking-list" id="bookingList"></div>
        <p id="listMessage" class="message" role="status" aria-live="polite"></p>
      </div>
    </section>

    ${staffLabs ? `
    <section class="panel staff-panel" aria-labelledby="staffHeading">
      <h2 class="panel-heading" id="staffHeading">Staff: your laboratories</h2>
      <p class="panel-description">
        You look after ${staffLabs.length === 0 ? 'no laboratories yet' : staffLabs.map(lab => escapeHtml(lab.name)).join(', ')}.
        Add a laboratory or a workstation, and see who has booked your workstations.
      </p>

      <div class="staff-forms">
        <form id="addLabForm">
          <label for="newLabName">New laboratory name</label>
          <input type="text" id="newLabName" maxlength="80" required>
          <button type="submit" class="primary-button">Add laboratory</button>
        </form>

        <form id="addWorkstationForm">
          <label for="staffLab">Laboratory</label>
          <select id="staffLab" required>
            ${staffLabs.map(lab => `<option value="${escapeHtml(lab.id)}">${escapeHtml(lab.name)}</option>`).join('')}
          </select>
          <label for="newWorkstationName">New workstation name</label>
          <input type="text" id="newWorkstationName" maxlength="80" required>
          <button type="submit" class="primary-button">Add workstation</button>
        </form>
      </div>

      <p id="staffMessage" class="message" role="status" aria-live="polite"></p>

      <h3 class="staff-subheading">Bookings in your laboratories</h3>
      <p id="staffBookingsLoading" class="muted" role="status">Loading bookings in your laboratories...</p>
      <div class="table-wrap">
        <table class="all-bookings-table">
          <thead>
            <tr>
              <th>Laboratory</th>
              <th>Workstation</th>
              <th>From</th>
              <th>Until</th>
              <th>Booked by</th>
            </tr>
          </thead>
          <tbody id="staffBookingsRows"></tbody>
        </table>
      </div>
      <p id="staffBookingsMessage" class="message" role="status" aria-live="polite"></p>
    </section>
    ` : ''}

    <section class="panel all-bookings-panel" aria-labelledby="allBookingsHeading">
      <h2 class="panel-heading" id="allBookingsHeading">All bookings</h2>
      <p class="panel-description">See reservations across every laboratory, including who made each booking.
      </p>

      <div class="booking-filters">
        <div>
          <label for="allBookingsLab">Filter by laboratory</label>
          <select id="allBookingsLab">
            <option value="">All laboratories</option>
            ${labs.map(lab => `<option value="${escapeHtml(lab.id)}">${escapeHtml(lab.name)}</option>`).join('')}
          </select>
        </div>
        <div>
          <label for="allBookingsDate">Filter by date</label>
          <input type="date" id="allBookingsDate">
        </div>
      </div>

      <p id="allBookingsLoading" class="muted" role="status">Loading all bookings...</p>
      <div class="table-wrap">
        <table class="all-bookings-table">
          <thead>
            <tr>
              <th>Laboratory</th>
              <th>Workstation</th>
              <th>Date</th>
              <th>From</th>
              <th>Until</th>
              <th>Booked by</th>
            </tr>
          </thead>
          <tbody id="allBookingsRows"></tbody>
        </table>
      </div>
      <p id="allBookingsMessage" class="message" role="status" aria-live="polite"></p>
    </section>
  </main>

  <footer class="footer">
    CampusLab · University Laboratory Booking System
  </footer>

  <script>
    const bookingForm = document.getElementById('bookingForm');
    const bookingList = document.getElementById('bookingList');
    const loadingMessage = document.getElementById('loadingMessage');
    const listMessage = document.getElementById('listMessage');
    const bookingMessage = document.getElementById('bookingMessage');
    const submitButton = document.getElementById('submitButton');
    const bookingCount = document.getElementById('bookingCount');
    const workstationSelect = document.getElementById('workstation');
    const allBookingsRows = document.getElementById('allBookingsRows');
    const allBookingsLoading = document.getElementById('allBookingsLoading');
    const allBookingsMessage = document.getElementById('allBookingsMessage');
    const allBookingsLab = document.getElementById('allBookingsLab');
    const allBookingsDate = document.getElementById('allBookingsDate');
    let allBookings = [];

    document.getElementById('currentDate').textContent =
      new Date().toLocaleDateString(undefined, {
        weekday: 'long',
        day: 'numeric',
        month: 'long',
        year: 'numeric'
      });

    function formatDate(value) {
      return new Date(value).toLocaleString(undefined, {
        dateStyle: 'medium',
        timeStyle: 'short'
      });
    }

    function showMessage(element, message, type) {
      element.textContent = message;
      element.className = 'message ' + (type || '');
    }

    function createBookingCard(booking) {
      const item = document.createElement('article');
      item.className = 'booking-item';

      const top = document.createElement('div');
      top.className = 'booking-top';

      const name = document.createElement('span');
      name.className = 'booking-name';
      name.textContent = 'Workstation ' + booking.workstation_id;

      const status = document.createElement('span');
      status.className = 'status-tag';
      status.textContent = 'Reserved';

      top.append(name, status);

      const date = document.createElement('div');
      date.className = 'booking-date';

      const time = document.createElement('div');
      time.className = 'booking-time';
      time.textContent =
        formatDate(booking.start_time) + ' – ' +
        formatDate(booking.end_time);

      date.appendChild(time);

      const cancel = document.createElement('button');
      cancel.type = 'button';
      cancel.className = 'cancel-button';
      cancel.textContent = 'Cancel booking';

      cancel.addEventListener('click', async () => {
        cancel.disabled = true;
        cancel.textContent = 'Cancelling...';

        try {
          const response = await fetch('/bookings/' + booking.id, {
            method: 'DELETE'
          });

          if (!response.ok) {
            throw new Error('Unable to cancel this booking. Please try again.');
          }

          showMessage(listMessage, 'Booking cancelled successfully.', 'success');
          await loadBookings();
          await loadAllBookings();
        } catch (error) {
          showMessage(listMessage, error.message, 'error');
          cancel.disabled = false;
          cancel.textContent = 'Cancel booking';
        }
      });

      item.append(top, date, cancel);
      return item;
    }

    async function loadBookings() {
      loadingMessage.textContent = 'Loading your bookings...';
      bookingList.innerHTML = '';
      listMessage.textContent = '';
      listMessage.className = 'message';

      try {
        const response = await fetch('/bookings');

        if (!response.ok) {
          throw new Error('Unable to load your bookings. Please try again.');
        }

        const bookings = await response.json();

        loadingMessage.textContent = '';
        bookingCount.textContent = bookings.length;

        if (bookings.length === 0) {
          showMessage(
            listMessage,
            'You have no bookings yet. Choose a workstation to get started.',
            'muted'
          );
          return;
        }

        bookings.forEach(booking => {
          bookingList.appendChild(createBookingCard(booking));
        });
      } catch (error) {
        loadingMessage.textContent = '';
        bookingCount.textContent = '—';
        showMessage(listMessage, error.message, 'error');
      }
    }


    function renderAllBookings() {
      const selectedLab = allBookingsLab.value;
      const selectedDate = allBookingsDate.value;
      const filtered = allBookings.filter(booking => {
        const matchesLab = !selectedLab || String(booking.lab_id) === selectedLab;
        const matchesDate = !selectedDate ||
          new Date(booking.start_time).toLocaleDateString('en-CA') === selectedDate;
        return matchesLab && matchesDate;
      });

      allBookingsRows.innerHTML = '';

      if (filtered.length === 0) {
        showMessage(
          allBookingsMessage,
          allBookings.length === 0
            ? 'There are no bookings yet.'
            : 'No bookings match these filters.',
          'muted'
        );
        return;
      }

      showMessage(allBookingsMessage, '', '');

      filtered.forEach(booking => {
        const row = document.createElement('tr');
        const values = [
          booking.lab_name,
          booking.workstation_name,
          new Date(booking.start_time).toLocaleDateString(),
          new Date(booking.start_time).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
          new Date(booking.end_time).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
          booking.booked_by
        ];

        values.forEach(value => {
          const cell = document.createElement('td');
          cell.textContent = value;
          row.appendChild(cell);
        });

        allBookingsRows.appendChild(row);
      });
    }

    async function loadAllBookings() {
      allBookingsLoading.textContent = 'Loading all bookings...';
      allBookingsRows.innerHTML = '';

      try {
        const response = await fetch('/bookings/all');
        if (!response.ok) {
          throw new Error('Unable to load all bookings. Please try again.');
        }

        allBookings = await response.json();
        allBookingsLoading.textContent = '';
        renderAllBookings();
      } catch (error) {
        allBookingsLoading.textContent = '';
        showMessage(allBookingsMessage, error.message, 'error');
      }
    }

    document.querySelectorAll('.select-workstation').forEach(button => {
      button.addEventListener('click', () => {
        workstationSelect.value = button.dataset.workstation;
        document.getElementById('bookingPanel').scrollIntoView({
          behavior: 'smooth',
          block: 'center'
        });
        workstationSelect.focus();
      });
    });

    allBookingsLab.addEventListener('change', renderAllBookings);
    allBookingsDate.addEventListener('change', renderAllBookings);

    bookingForm.addEventListener('submit', async event => {
      event.preventDefault();

      showMessage(bookingMessage, '', '');
      submitButton.disabled = true;
      submitButton.textContent = 'Creating booking...';

      try {
        const workstationId = workstationSelect.value;
        const startValue = document.getElementById('startAt').value;
        const endValue = document.getElementById('endAt').value;

        const startAt = new Date(startValue).toISOString();
        const endAt = new Date(endValue).toISOString();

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
          throw new Error(
            result.error || result.message || 'Booking failed. Please try again.'
          );
        }

        bookingForm.reset();
        showMessage(
          bookingMessage,
          'Your workstation has been successfully booked.',
          'success'
        );

        await loadBookings();
        await loadAllBookings();
      } catch (error) {
        showMessage(bookingMessage, error.message, 'error');
      } finally {
        submitButton.disabled = false;
        submitButton.textContent = 'Confirm booking';
      }
    });

    document.getElementById('logoutButton').addEventListener('click', async () => {
      try {
        const response = await fetch('/logout', { method: 'POST' });

        if (response.ok) {
          window.location.href = '/login';
        }
      } catch (error) {
        alert('Unable to sign out. Please try again.');
      }
    });

    // ---- AC-3: mark which workstations are free for the chosen period ----
    const startInput = document.getElementById('startAt');
    const endInput = document.getElementById('endAt');
    const availabilityMessage = document.getElementById('availabilityMessage');

    function resetWorkstationOptions() {
      for (const option of workstationSelect.options) {
        if (!option.value) continue;
        option.disabled = false;
        option.textContent = option.dataset.label;
      }
    }

    async function checkAvailability() {
      if (!startInput.value || !endInput.value) return;

      const start = new Date(startInput.value);
      const end = new Date(endInput.value);
      resetWorkstationOptions();

      if (!(end > start)) {
        showMessage(availabilityMessage, 'The end time must be after the start time.', 'error');
        return;
      }

      showMessage(availabilityMessage, 'Checking which workstations are free...', 'muted');

      try {
        const query = '?start=' + encodeURIComponent(start.toISOString()) +
          '&end=' + encodeURIComponent(end.toISOString());
        const response = await fetch('/workstations/availability' + query);
        if (!response.ok) throw new Error('request failed');

        const rows = await response.json();
        const free = new Set(rows.filter(row => row.available).map(row => String(row.id)));

        for (const option of workstationSelect.options) {
          if (!option.value) continue;
          option.disabled = !free.has(option.value);
          option.textContent = option.dataset.label + (free.has(option.value) ? ' (free)' : ' (booked)');
        }
        if (workstationSelect.value && !free.has(workstationSelect.value)) {
          workstationSelect.value = '';
        }

        showMessage(
          availabilityMessage,
          free.size === 0
            ? 'No workstation is free for that whole period. Try another time.'
            : free.size + ' of ' + rows.length + ' workstations are free then.',
          free.size === 0 ? 'error' : 'success'
        );
      } catch (error) {
        resetWorkstationOptions();
        showMessage(availabilityMessage, 'Could not check availability right now. You can still try to book.', 'error');
      }
    }

    startInput.addEventListener('change', checkAvailability);
    endInput.addEventListener('change', checkAvailability);

    // ---- AC-7, AC-8: staff panel (only on the page for staff) ----
    const staffPanel = document.querySelector('.staff-panel');

    if (staffPanel) {
      const staffMessage = document.getElementById('staffMessage');
      const staffLab = document.getElementById('staffLab');
      const staffBookingsRows = document.getElementById('staffBookingsRows');
      const staffBookingsLoading = document.getElementById('staffBookingsLoading');
      const staffBookingsMessage = document.getElementById('staffBookingsMessage');

      async function postJson(url, body) {
        const response = await fetch(url, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(body)
        });
        const result = await response.json();
        if (!response.ok) throw new Error(result.error || 'Something went wrong. Please try again.');
        return result;
      }

      async function loadStaffBookings() {
        staffBookingsLoading.textContent = 'Loading bookings in your laboratories...';
        showMessage(staffBookingsMessage, '', '');
        staffBookingsRows.innerHTML = '';

        try {
          const response = await fetch('/staff/bookings');
          if (!response.ok) throw new Error('request failed');
          const bookings = await response.json();
          staffBookingsLoading.textContent = '';

          if (bookings.length === 0) {
            showMessage(staffBookingsMessage, 'No bookings in your laboratories yet.', 'muted');
            return;
          }

          for (const booking of bookings) {
            const row = document.createElement('tr');
            for (const value of [
              booking.lab_name,
              booking.workstation_name,
              formatDate(booking.start_time),
              formatDate(booking.end_time),
              booking.booked_by
            ]) {
              const cell = document.createElement('td');
              cell.textContent = value;
              row.appendChild(cell);
            }
            staffBookingsRows.appendChild(row);
          }
        } catch (error) {
          staffBookingsLoading.textContent = '';
          showMessage(staffBookingsMessage, 'Unable to load bookings for your laboratories. Please try again.', 'error');
        }
      }

      document.getElementById('addLabForm').addEventListener('submit', async event => {
        event.preventDefault();
        const input = document.getElementById('newLabName');
        try {
          const lab = await postJson('/labs', { name: input.value });
          const option = document.createElement('option');
          option.value = lab.id;
          option.textContent = lab.name;
          staffLab.appendChild(option);
          input.value = '';
          showMessage(staffMessage, 'Laboratory "' + lab.name + '" added. Reload the page to see it in the list above.', 'success');
        } catch (error) {
          showMessage(staffMessage, error.message, 'error');
        }
      });

      document.getElementById('addWorkstationForm').addEventListener('submit', async event => {
        event.preventDefault();
        const input = document.getElementById('newWorkstationName');
        try {
          const workstation = await postJson('/labs/' + encodeURIComponent(staffLab.value) + '/workstations', { name: input.value });
          input.value = '';
          showMessage(
            staffMessage,
            'Workstation "' + workstation.name + '" added to ' + staffLab.options[staffLab.selectedIndex].textContent + '. Reload the page to book it.',
            'success'
          );
        } catch (error) {
          showMessage(staffMessage, error.message, 'error');
        }
      });

      loadStaffBookings();
    }

    // ---- booking suggestions (the model feature) ----
    const suggestForm = document.getElementById('suggestForm');
    const suggestText = document.getElementById('suggestText');
    const suggestButton = document.getElementById('suggestButton');
    const suggestStatus = document.getElementById('suggestStatus');
    const suggestNote = document.getElementById('suggestNote');
    const suggestResults = document.getElementById('suggestResults');

    function createSuggestionCard(suggestion) {
      const card = document.createElement('article');
      card.className = 'suggestion-card';

      const tag = document.createElement('span');
      tag.className = 'suggestion-tag';
      tag.textContent = 'Suggestion';

      const place = document.createElement('div');
      place.className = 'suggestion-place';
      place.textContent = suggestion.labName + ' · ' + suggestion.workstationName;

      const time = document.createElement('div');
      time.className = 'suggestion-time';
      time.textContent = formatDate(suggestion.startTime) + ' – ' +
        new Date(suggestion.endTime).toLocaleTimeString(undefined, { timeStyle: 'short' });

      const book = document.createElement('button');
      book.type = 'button';
      book.className = 'suggestion-book';
      book.textContent = 'Book this';
      book.setAttribute('aria-label', 'Book ' + place.textContent + ', ' + time.textContent);

      book.addEventListener('click', async () => {
        book.disabled = true;
        book.textContent = 'Booking...';

        try {
          const response = await fetch('/bookings', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              workstationId: suggestion.workstationId,
              startAt: suggestion.startTime,
              endAt: suggestion.endTime
            })
          });
          const result = await response.json();

          if (!response.ok) {
            throw new Error(result.error || 'Booking failed. Please try again.');
          }

          card.remove();
          showMessage(suggestStatus, 'Booked: ' + place.textContent + ', ' + time.textContent + '.', 'success');
          await loadBookings();
          await loadAllBookings();
        } catch (error) {
          book.disabled = false;
          book.textContent = 'Book this';
          showMessage(suggestStatus, error.message, 'error');
        }
      });

      card.append(tag, place, time, book);
      return card;
    }

    suggestForm.addEventListener('submit', async event => {
      event.preventDefault();

      suggestButton.disabled = true;
      suggestButton.textContent = 'Thinking...';
      showMessage(suggestStatus, 'Asking the assistant. This can take a few seconds.', 'muted');
      suggestNote.hidden = true;
      suggestResults.innerHTML = '';

      try {
        const response = await fetch('/suggestions', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ text: suggestText.value })
        });
        const result = await response.json();

        if (response.status === 400) {
          showMessage(suggestStatus, result.error, 'error');
          return;
        }

        if (!response.ok) {
          throw new Error('request failed');
        }

        suggestNote.textContent = result.source === 'model'
          ? 'Suggested by the AI assistant from your message. Free workstations were checked against current bookings.'
          : 'The AI assistant is not available right now, so these times come from a simple keyword match. Free workstations were checked against current bookings.';
        suggestNote.hidden = false;

        if (result.suggestions.length === 0) {
          showMessage(suggestStatus, 'No workstation is free in those times. Try another day or time.', 'muted');
          return;
        }

        showMessage(suggestStatus, result.suggestions.length + ' times found. Choose one to book it.', '');
        result.suggestions.forEach(suggestion => {
          suggestResults.appendChild(createSuggestionCard(suggestion));
        });
      } catch (error) {
        showMessage(
          suggestStatus,
          'The assistant could not suggest times right now. You can still book a workstation below.',
          'error'
        );
      } finally {
        suggestButton.disabled = false;
        suggestButton.textContent = 'Suggest times';
      }
    });

    loadBookings();
    loadAllBookings();
  </script>
</body>
</html>`;

    res.setHeader('Content-Type', 'text/html');
    res.status(200).send(html);
  } catch (error) {
    console.error('Workstation page error:', error.message);
    res.status(500).send(
      'Unable to load the workstation page. Please try again.'
    );
  }
});

module.exports = router;
