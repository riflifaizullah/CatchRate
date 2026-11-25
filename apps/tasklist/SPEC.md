# PantryCart Specification (`tasklist`)

PantryCart is a client-side shopping list web application backed by `localStorage` under key `pantrycart_v1`. Pages use English (`<html lang="en">`) and top navigation (`Main`) with links `Shopping List` (`/`) and `Summary` (`/summary`).

## Requirements

1. **R1 — Seeded list and initial counter**: On a fresh session, visiting `/` seeds four items in order: `Whole Milk` (`Dairy`, quantity `2`, not bought), `Sourdough Bread` (`Bakery`, quantity `1`, not bought), `Bananas` (`Produce`, quantity `6`, bought), and `Dish Soap` (`Household`, quantity `1`, not bought). The status bar displays `3 items remaining (4 units)`.

2. **R2 — Add item and persistence**: The add form has inputs labelled `Item name`, `Category` (`Produce`, `Dairy`, `Bakery`, `Household`), `Quantity` (default `1`), and button `Add item`. Submitting a valid item trims surrounding whitespace from the name, adds it as not bought, clears `Item name`, resets `Quantity` to `1`, updates the counter, and persists across page reloads.

3. **R3 — Add item validation**: Invalid submissions do not add an item and display an alert (`role="alert"`) with the exact message:
   - Empty or whitespace-only name: `Item name is required`
   - Name longer than 40 characters: `Item name must be 40 characters or fewer`
   - Quantity not an integer from `1` to `99`: `Quantity must be between 1 and 99`
   - Case-insensitive duplicate of an existing item name: `Item already exists`

4. **R4 — Toggle bought state and plural counter**: Each row has a checkbox labelled `Mark <name> as bought`. Toggling updates the bought state, persists across reloads, and updates the remaining counter with singular/plural grammar: `1 item remaining (1 unit)`, `N items remaining (M units)`, or `All items bought` when zero items remain unbought.

5. **R5 — Quantity controls and bounds**: Each row has buttons `Decrease quantity for <name>` and `Increase quantity for <name>`. Quantity cannot go below `1` (decrease button is disabled at `1`) or above `99` (increase button is disabled at `99`). Changes update the counter immediately and persist across reloads.

6. **R6 — Status, category, and search filters**: Users can filter by status buttons `All`, `To buy`, and `Bought` (`aria-pressed`), `Category filter` (`All categories` or any category), and `Search items` (case-insensitive substring match on item name). Active filters combine with logical AND. When no items match, `No matching items` is shown.

7. **R7 — Sorting**: The `Sort by` selector supports `Added order`, `Name (A-Z)` (case-insensitive), and `Quantity (high-low)` (tie-breaking by name A-Z). Changing sort reorders visible item rows immediately.

8. **R8 — Delete single item with confirmation**: Clicking `Delete` in an item row opens an in-page modal dialog (`Confirm delete`) reading `Remove "<name>" from your shopping list?` with buttons `Confirm` and `Cancel`. Clicking `Cancel` closes the dialog without deleting. Clicking `Confirm` removes the item, updates the counter, and persists across reloads.

9. **R9 — Clear bought items**: The `Clear bought` button is disabled when no items are bought. When enabled, clicking it opens a modal dialog (`Confirm clear bought`) reading `Remove all bought items?` with `Confirm` and `Cancel`. Confirming deletes only bought items and persists across reloads.

10. **R10 — Summary page**: Navigating to `/summary` displays a table with one row per category (`Produce`, `Dairy`, `Bakery`, `Household`) showing `To buy` item count, `Bought` item count, and `Remaining units` computed from current `localStorage` data, plus the remaining counter.

11. **R11 — Reset filters**: The `Reset filters` button restores status to `All`, `Category filter` to `All categories`, `Search items` to empty, and `Sort by` to `Added order`. It is disabled when all filters are already at their defaults.

12. **R12 — Accessibility and safe output**: Every input and select has an associated label, status filter buttons expose `aria-pressed`, confirmation dialogs have `role="dialog"` and `aria-modal="true"`, and HTML special characters in item names render literally as text without executing markup.
