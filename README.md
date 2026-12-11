# MEC Dynamic Admission Manager

Prototype institutional admission portal for MEC, Kerala. It uses Node.js, Express, a local SQLite database through Node.js `node:sqlite`, a responsive vanilla JavaScript SPA, Chart.js, and Lucide icons.

## Setup

1. Install Node.js 22 or newer.
2. Run `npm install`.
3. Run `npm start`.
4. Open `http://localhost:3000`.

The application creates `admission.db` automatically and seeds clearly marked dummy records on first run.

## Demo accounts

- Administrator: `admin` / `admin123`
- Admission Committee: `committee` / `committee123`
- Data Entry Operator: `operator` / `operator123`

## Main workflows

- Register and filter candidates.
- Configure and validate the seat matrix.
- Record a withdrawal to release a seat and generate up to three reallocation proposals.
- Approve or reject proposals as Administrator or Admission Committee.
- Create spot admission rounds and register candidates.
- Download CSV reports or print the reports page to PDF.
- Review the immutable audit trail.

## Production notes

This initial prototype uses SQLite for local setup simplicity. Before production use, migrate to PostgreSQL/Supabase and use environment variables for secrets and database credentials. Replace the demo credential authentication with a secure password hash and session/token system, enforce server-side role authorization on every mutation, and configure official admission rules with legal/compliance review.
