# Kedai Kita Specification (`kedai`)

Kedai Kita is a server-rendered shop checkout web application in English (`<html lang="en">`) with in-memory session state, fixed date `2026-11-25`, currency Malaysian Ringgit (`RM`, 2 decimal places), and sequential order numbers starting at `ORD-1002`.

## Seeded Catalog and Historical Order

Eight products exist in catalog order:

- `P01`: `Kopi O Tin` | `Drinks` | `RM 12.50`
- `P02`: `Teh Tarik Pack` | `Drinks` | `RM 14.25`
- `P03`: `Matcha Whisk Set` | `Drinks` | `RM 45.00`
- `P04`: `Pandan Kaya Jar` | `Pantry` | `RM 9.75`
- `P05`: `Artisan Honey` | `Pantry` | `RM 35.75`
- `P06`: `Sambal Chili Paste` | `Pantry` | `RM 11.50`
- `P07`: `Ceramic Mug` | `Home` | `RM 24.00`
- `P08`: `Bamboo Cutting Board` | `Home` | `RM 55.00`

One historical order is seeded in every fresh session:

- `ORD-1001`: Date `2026-11-20` | Customer `Nadia Rahman` | Address `14 Jalan Ampang, 50450 Kuala Lumpur` | Items: `2 x Kopi O Tin` (`RM 25.00`), `1 x Ceramic Mug` (`RM 24.00`) | Coupon: `None` | Subtotal `RM 49.00` | Discount `RM 0.00` | Shipping `Standard` (`RM 8.00`) | Total `RM 57.00`.

## Requirements

1. **R1 — Product catalog and navigation**: `/` displays all 8 seeded products in catalog order (`P01` to `P08`) with name, category, and RM price, a cart count indicator (`Cart items: 0` initially), and main navigation (`Main`) with links `Shop` (`/`), `Cart` (`/cart`), and `Orders` (`/orders`).

2. **R2 — Search and category filter**: On `/`, `Search` (case-insensitive substring match on product name) and `Category` (`All`, `Drinks`, `Pantry`, `Home`) combine with logical AND upon clicking `Apply filters`. `Clear filters` restores defaults. When no products match, `No products found` is displayed (`role="status"`).

3. **R3 — Add to cart**: Clicking `Add to cart` in a product row adds 1 unit to the cart (or increments its quantity by 1 up to a maximum of `20`), redirects to `/cart` showing `Added <name> to cart` (`role="status"`), updates `Cart items: <N>`, and persists across reloads. If the item is already at quantity `20`, it redirects to `/cart` with `Maximum quantity is 20 per item` (`role="alert"`) without changing the quantity.

4. **R4 — Update cart quantity and validation**: On `/cart`, each item row displays unit price, an input labelled `Quantity for <name>`, an `Update` button, and line total (`unit price * quantity`). Submitting an integer from `1` to `20` updates the quantity, line total, `Cart items: <N>`, and summary totals with status `Cart updated`. Submitting an empty value, non-integer, or number outside `1` to `20` shows `Quantity must be an integer between 1 and 20` (`role="alert"`) without modifying the cart.

5. **R5 — Remove cart item with confirmation**: Clicking `Remove` in a cart item row opens an in-page modal dialog (`Confirm remove`) reading `Remove <name> from your cart?` with buttons `Cancel` and `Confirm`. Clicking `Cancel` closes the dialog without removing the item. Clicking `Confirm` removes the item, recalculates totals, and redirects to `/cart` with `Removed <name> from cart`. When the last item is removed, any applied coupon is cleared, shipping resets to `Standard`, and `Your cart is empty` (`role="status"`) is shown.

6. **R6 — Coupon validation and removal**: On `/cart`, submitting `Coupon code` with `Apply coupon` trims whitespace and matches codes case-insensitively:
   - `SAVE10`: 10% off subtotal; shows `Coupon SAVE10 applied` (`role="status"`).
   - `FLAT15`: `RM 15.00` off when subtotal is at least `RM 60.00`; shows `Coupon FLAT15 applied`. If subtotal is below `RM 60.00`, shows `Coupon FLAT15 requires a minimum subtotal of RM 60.00` (`role="alert"`).
   - `OLD2025`: expired; shows `Coupon OLD2025 has expired` (`role="alert"`).
   - Empty input: shows `Coupon code is required` (`role="alert"`).
   - Any other code: shows `Invalid coupon code` (`role="alert"`).
   Applying a valid coupon replaces any previously applied coupon. Clicking `Remove coupon` clears the coupon with status `Coupon removed`. If a quantity update or item removal lowers the subtotal below `RM 60.00`, an applied `FLAT15` coupon is automatically removed.

7. **R7 — Shipping choices and free standard shipping**: On `/cart`, `Shipping method` with `Update shipping` supports `Standard (RM 8.00)` (default), `Express (RM 18.00)`, and `Store pickup (RM 0.00)`, showing `Shipping updated` (`role="status"`). Standard shipping costs `RM 0.00` when the subtotal before discount is `RM 100.00` or more, and `RM 8.00` otherwise. Express is always `RM 18.00` and Store pickup is always `RM 0.00`.

8. **R8 — Totals and rounding arithmetic**: All monetary values display in RM with 2 decimal places (`RM X.XX`). Line totals are exact `unit price * quantity`. Subtotal is the sum of line totals. `SAVE10` discount is 10% of subtotal rounded half up to the nearest sen (`RM 0.01`, e.g., 10% of `RM 14.25` is `RM 1.43`; 10% of `RM 48.25` is `RM 4.83`). Positive discounts display as `-RM X.XX`; zero discount displays as `RM 0.00`. Total equals `Subtotal - Discount + Shipping`.

9. **R9 — Checkout form validation**: On `/cart`, submitting `Place order` validates trimmed `Full name` and `Delivery address`, displaying exact errors in `role="alert"` and preserving entered inputs:
   - Empty name: `Full name is required`
   - Name shorter than 2 characters: `Full name must be at least 2 characters`
   - Name longer than 80 characters: `Full name must be 80 characters or fewer`
   - Empty address: `Delivery address is required`
   - Address shorter than 10 characters: `Delivery address must be at least 10 characters`
   - Address longer than 200 characters: `Delivery address must be 200 characters or fewer`

10. **R10 — Place order and confirmation page**: Submitting a valid checkout creates order `ORD-1002` (incrementing sequentially for later orders) dated `2026-11-25`, empties the cart, clears any coupon, resets shipping to `Standard`, and redirects to `/orders/ORD-1002` displaying `Order placed: ORD-1002` (`role="status"`), heading `Order ORD-1002`, customer details, itemized lines, and totals.

11. **R11 — Order history and 404**: `/orders` lists all session orders newest first (descending order number, starting with seeded `ORD-1001`), each linking to `/orders/:id`. Visiting an unknown order such as `/orders/ORD-9999` returns HTTP 404 with heading `Order not found` and link `Back to shop`.

12. **R12 — Accessibility and HTML escaping**: All pages declare `<html lang="en">`, every input and select has an associated `<label>`, the remove confirmation modal has `role="dialog"` and `aria-modal="true"`, and HTML special characters in search queries, coupon inputs, customer names, and delivery addresses render literally as text.
