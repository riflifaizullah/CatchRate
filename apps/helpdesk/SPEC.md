# DeskLite Specification (`helpdesk`)

DeskLite is a server-rendered support ticket web application in English (`<html lang="en">`) with in-memory session state, fixed date `2026-11-25`, and sequential ticket IDs starting at `TK-109`.

## Credentials and Seeded Data

- Login credentials: Email `agent@desklite.local`, Password `desk-pass-2026`.
- Eight seeded tickets exist in every fresh session:
  - `TK-101`: `Printer jam on floor 2` | `Open` | `High` | `Amina` | `2026-11-25`
  - `TK-102`: `VPN drops every hour` | `Open` | `Urgent` | `Budi` | `2026-11-24`
  - `TK-103`: `New monitor request` | `In Progress` | `Low` | `Amina` | `2026-11-23`
  - `TK-104`: `Email signature broken` | `Resolved` | `Low` | `Chong` | `2026-11-22`
  - `TK-105`: `Payroll login locked` | `Open` | `Urgent` | `Budi` | `2026-11-21`
  - `TK-106`: `Wifi slow in meeting room B` | `In Progress` | `Medium` | `Amina` | `2026-11-20`
  - `TK-107`: `Keyboard replacement` | `Resolved` | `Low` | `Chong` | `2026-11-19`
  - `TK-108`: `Invoice PDF export timeout` | `Open` | `High` | `Budi` | `2026-11-18`

## Requirements

1. **R1 — Authentication gate and login**: Unauthenticated requests to `/`, `/tickets`, `/tickets/new`, `/tickets/:id`, or `/tickets/:id/edit` redirect to `/login`. Submitting `/login` with wrong credentials displays `Invalid email or password` (`role="alert"`). Submitting valid credentials signs in and redirects to `/tickets`.

2. **R2 — Sign out**: Clicking `Sign out` ends the session and redirects to `/login`. Visiting `/tickets` afterward redirects to `/login`.

3. **R3 — Ticket list and global status counters**: `/tickets` displays global status counts across all tickets (`Open: 4`, `In Progress: 2`, `Resolved: 2` initially), a range summary (`Showing 1-5 of 8 tickets`), page indicator (`Page 1 of 2`), and 5 tickets per page.

4. **R4 — Pagination**: Buttons `Previous` and `Next` navigate pages while preserving active filter and sort parameters. `Previous` is disabled on page 1 and `Next` is disabled on the last page. Out-of-range page numbers clamp to valid bounds.

5. **R5 — Filtering**: Filters for `Status` (`All`, `Open`, `In Progress`, `Resolved`), `Priority` (`All`, `Urgent`, `High`, `Medium`, `Low`), and `Search` (case-insensitive substring on ID or title) combine with logical AND upon clicking `Apply filters` and reset to page 1. `Clear filters` restores defaults. When no tickets match, `No tickets found` is displayed.

6. **R6 — Sorting**: `Sort` supports `Newest first` (default: updated date descending, then ID descending), `Priority (highest first)` (`Urgent` > `High` > `Medium` > `Low`, tie-break ID ascending), and `Title (A-Z)` (case-insensitive, tie-break ID ascending).

7. **R7 — Create ticket**: Clicking `New ticket` opens `/tickets/new`. Submitting valid `Title`, `Description`, `Priority`, and `Assignee` creates `TK-109` with status `Open` and updated date `2026-11-25`, redirects to `/tickets/TK-109` showing `Ticket created`, and persists in the list.

8. **R8 — Form validation**: On `/tickets/new` and `/tickets/:id/edit`, invalid submissions show exact errors in `role="alert"` and preserve entered inputs:
   - Empty title: `Title is required`
   - Title shorter than 5 characters: `Title must be at least 5 characters`
   - Title longer than 80 characters: `Title must be 80 characters or fewer`
   - Empty description: `Description is required`
   - Description longer than 500 characters: `Description must be 500 characters or fewer`
   - Empty assignee: `Assignee is required`

9. **R9 — Edit ticket and resolution note rule**: `/tickets/:id/edit` updates title, description, status, priority, assignee, and `Resolution note`. Changing `Status` to `Resolved` without a non-empty `Resolution note` fails with `Resolution note is required when resolving a ticket`. Valid edits save, redirect to `/tickets/:id` with `Ticket updated`, and persist.

10. **R10 — Delete ticket with confirmation**: Clicking `Delete` in a ticket row or `Delete ticket` on `/tickets/:id` opens an in-page modal dialog (`Confirm delete`) with `Confirm` and `Cancel`. `Cancel` keeps the ticket; `Confirm` deletes it, updates status counters, and redirects to `/tickets` with `Ticket deleted`.

11. **R11 — Ticket detail and 404**: Clicking a ticket title navigates to `/tickets/:id` showing all fields and `Back to tickets`. Visiting an unknown ID like `/tickets/TK-999` returns HTTP 404 with heading `Ticket not found` and link `Back to tickets`.

12. **R12 — Accessibility and HTML escaping**: All inputs have associated `<label>` elements, confirmation dialogs have `role="dialog"` and `aria-modal="true"`, and HTML special characters in ticket fields render literally as text.
