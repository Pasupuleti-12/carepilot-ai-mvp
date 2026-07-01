# CarePilot AI

CarePilot AI is a Netlify-ready MVP for **Ava**, an AI Virtual Administrator for outpatient clinic operations.

Ava is designed to act like an operations employee, not a chatbot. A clinic manager uploads one patient CSV, and Ava turns that operational data into a morning work plan: critical patients, overdue follow-ups, pending labs, likely drop-offs, task ownership, outreach drafts, and an executive report.

## Product Positioning

Healthcare teams often lose patients because operational work is scattered across spreadsheets, phone calls, appointment systems, lab queues, and manual follow-up notes.

CarePilot AI focuses on one painful workflow:

> What should the clinic operations team do today so no patient falls through the cracks?

This MVP does not provide diagnosis, prescriptions, treatment advice, patient login, doctor login, payments, or hospital ERP functionality. It focuses only on operational work for clinic managers and care coordinators.

## Core Workflow

1. Upload a patient CSV or click **Use demo data**.
2. Ava parses the patient list in the browser.
3. A deterministic priority engine scores every patient.
4. Ava creates a morning executive brief.
5. Ava generates the clinic work queue.
6. The user can inspect Critical, High, Medium, Low, or All patients.
7. The user can click task-level **View patients** actions.
8. Ava generates call, SMS, email, and WhatsApp outreach drafts.
9. Task status can be tracked locally.
10. The user can download an executive PDF report.

## Key Features

- SaaS-style landing page
- CSV upload
- Built-in 100-row synthetic sample CSV generator
- Realistic dummy CSV included: `realistic_dummy_patients.csv`
- Rule-based priority engine
- Patient priority labels: Critical, High, Medium, Low
- Patient-level score breakdown
- Morning executive brief
- Operational health score
- Ava work queue with task status
- Persistent task progress using browser `localStorage`
- Task-driven patient views
- Priority filters for patient review
- AI Action Center with recommended actions
- Business impact and patient impact explanation
- Communication generator:
  - Call script
  - SMS
  - Email
  - WhatsApp message
- Downloadable executive PDF report
- Optional Gemini-powered executive brief through Netlify Functions
- Full fallback when Gemini is not configured

## What Ava Analyzes

Ava detects common operational risks:

- Missed appointments
- Overdue follow-ups
- Pending lab reports
- Inactive patients
- High-risk patient category
- Treatment delays
- Likely patient drop-offs

The MVP uses deterministic business rules for speed and reliability. Gemini is optional and only used for a one-call executive brief.

## Priority Engine

Each patient receives a score from `0` to `100`.

Current scoring logic:

| Signal | Points |
| --- | ---: |
| Missed or overdue appointment | +40 |
| Overdue follow-up | +15 to +30 |
| Pending lab report | +20 |
| High-risk patient | +25 |
| Inactive patient risk | +15 |
| Treatment delay | +10 |

Priority labels:

| Score | Priority |
| ---: | --- |
| 80-100 | Critical |
| 60-79 | High |
| 35-59 | Medium |
| 0-34 | Low |

The Action Center shows the score breakdown for each patient so clinic managers can understand why Ava prioritized them.

## CSV Schema

The uploaded CSV should include these columns:

```text
Patient Name
Age
Gender
Diagnosis
Doctor
Phone
Last Visit
Next Appointment
Treatment Stage
Lab Status
Follow-up Date
Appointment Status
Risk Category
Notes
```

Recommended date format:

```text
YYYY-MM-DD
```

Example:

```csv
Patient Name,Age,Gender,Diagnosis,Doctor,Phone,Last Visit,Next Appointment,Treatment Stage,Lab Status,Follow-up Date,Appointment Status,Risk Category,Notes
Rahul Sharma,58,Male,Diabetes,Dr. Meera Iyer,+91 9812345601,2026-06-04,2026-06-29,Active,Pending,2026-06-28,Missed,High,Missed diabetic follow-up and HbA1c report pending
```

## Local Testing

### Option 1: One-click start

Double-click:

```text
START_LOCAL.bat
```

Keep the terminal window open, then visit:

```text
http://127.0.0.1:5177/
```

### Option 2: Start manually

From the project folder:

```powershell
cd "C:\VS code projects\AI scripts\Ava_mvp"
python -m http.server 5177 --bind 127.0.0.1
```

Then open:

```text
http://127.0.0.1:5177/
```

If the browser shows `127.0.0.1 refused to connect`, the local server is not running or the terminal window was closed.

## Demo Flow

For a fast demo:

1. Open the app.
2. Click **Use demo data**.
3. Read Ava's morning executive brief.
4. Review the metric cards.
5. Click task-level **View patients** buttons.
6. Switch between Critical, High, Medium, Low, and All filters.
7. Open the communication generator.
8. Mark some tasks as In progress or Done.
9. Download the executive report.

## Gemini Setup

Gemini is optional. The app works without it because all core analysis happens locally.

For deployed AI brief generation, add this environment variable in Netlify:

```env
GEMINI_API_KEY=your_gemini_api_key
```

The app calls Gemini through:

```text
netlify/functions/ai-brief.js
```

The key should not be exposed in client-side JavaScript.

## Environment Files

`.env.example`:

```env
GEMINI_API_KEY=
APP_NAME=CarePilot AI
APP_ENV=production
```

Do not commit real API keys.

## Netlify Deployment

1. Push this folder to GitHub.
2. Open Netlify.
3. Create a new site from Git.
4. Select the GitHub repository.
5. Build command: leave empty.
6. Publish directory: `.`
7. Deploy.
8. Add `GEMINI_API_KEY` in Netlify environment variables if you want the AI-generated brief.
9. Redeploy after adding the environment variable.

`netlify.toml` is already included:

```toml
[build]
  publish = "."
  functions = "netlify/functions"
```

## Project Structure

```text
Ava_mvp/
  index.html
  styles.css
  app.js
  netlify.toml
  netlify/
    functions/
      ai-brief.js
  realistic_dummy_patients.csv
  START_LOCAL.bat
  requirements.txt
  .env.example
  .gitignore
  README.md
```

## Technical Notes

- Frontend: HTML, CSS, JavaScript
- Hosting: Netlify static site
- Serverless AI: Netlify Functions
- Optional AI provider: Google Gemini
- Data processing: browser JavaScript
- Persistence: browser `localStorage`
- PDF generation: browser-generated PDF payload
- Backend database: not included in this MVP

The app is intentionally lightweight so it can be deployed at zero cost and demoed quickly.

## Current Limitations

- Task state is stored only in the user's browser.
- No authentication.
- No team assignment.
- No real EHR or clinic software integration.
- No patient messaging is actually sent.
- PDF formatting is functional but basic.
- Rule weights are hardcoded.
- Gemini only improves the executive brief, not the full workflow.

## Suggested Next Improvements

- Add CSV validation with missing-column guidance.
- Add doctor-wise workload view.
- Add configurable scoring rules.
- Add patient search.
- Add issue-type filters.
- Add richer PDF formatting.
- Add task owner assignment.
- Add audit trail of completed actions.
- Add escalation workflow for doctor review.
- Add real messaging integrations after compliance review.

## Safety Note

This MVP is not a medical device and does not provide diagnosis, prescriptions, clinical recommendations, or treatment decisions. It is an operational workflow tool for non-clinical follow-up coordination.
