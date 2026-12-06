# Department pages and personnel budgeting

Both features ship **Off**. Turn them on in Admin → Features: **Department pages** and **Personnel budgeting**. Personnel budgeting also needs **Budget development**.

## Department pages
- Each department has a working copy (mission, services, contact, goals and accomplishments by year, performance measures by year). Department staff with the **Preparer** budget role can edit it; **Viewers** can read it; administrators can do everything.
- **Nothing is public until an administrator clicks Publish.** The public page shows a saved snapshot, so later edits stay private until the next Publish. The list shows "newer changes waiting" when the working copy differs from what is public.
- Staff use **Ask for review**, which emails the administrators.
- The public page also shows a budget summary (budget and actual by fiscal year, from uploaded data) and, when Personnel budgeting is On, staffing.

## Personnel budgeting
- Positions, not people: title, pay group, grade, step, FTE, annual full-time rate and other pay. No employee names are stored.
- Cost = FTE x rate + other pay. Departments change FTE, other pay and explanations and may request new positions. Rates, titles and recommended figures belong to the administrator.
- Admin → Budget → "Import positions" loads the adopted year from a CSV (Department, Position title, annual salary; optional Group, Grade, Step, FTE, Other pay) and can apply a cost-of-living and step percentage to every rate.
- A change or a new position needs a short explanation before the department can submit.
- Position pay is shown on public department pages **only when Personnel budgeting is fully On** (not in Admins-only). Confirmed with the Town Manager that position-level pay is public information. Town Counsel review is still advisable before first publication.

## Deploying
No new variables. A new additive migration (`20261204000001_add_departments_personnel`) runs automatically. Back up the database volume first.
