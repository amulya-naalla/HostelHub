# HostelHub design system

Scope: the sign-in page and every student page. The landing page is already built and is the visual reference. Internal pages should look like they belong to it: a hostel block at night, lit windows, warm light on near-black.

## 1. Rules that override everything

- Restyle only. Keep routes, data fetching, API calls, auth, validation and business logic as they are.
- Every feature stays its own page and route. Never merge features into one page or into tabs.
- Do not invent data, fields or features. Use what each page already has.
- Dark and light themes both work. Layout works from 360px wide.

## 2. Colour tokens

Put these in the global CSS variables and map them to the Tailwind / shadcn theme. Convert to the colour format the project already uses. No hard-coded hex in page files.

| Token | Dark | Light | Use |
|---|---|---|---|
| background | #0A0C12 | #F3EFEA | Page |
| panel | #161920 | #FFFFFF | Cards, side blocks |
| raised | #20242E | #E9E2DA | Active tab, taken window |
| border | #2A2E38 | #DDD5CC | Dividers |
| border-strong | #3A3F4C | #BFB5AA | Inputs, secondary buttons |
| text | #F4F1EC | #1B1412 | Body |
| muted | #A6A9B3 | #5F5A57 | Secondary text |
| amber | #F2B872 | #F2B872 | Primary button, free window, current step |
| on-amber | #1A1208 | #1A1208 | Text on amber |
| amber-text | #F2B872 | #8A5310 | Links and highlighted text |
| rust | #A8482C | #A8482C | Completed steps, your booking |
| rust-text | #E8916C | #9A3F24 | Category names |
| sos | #C0303A | #C0303A | SOS and destructive emergency actions only |

Remove the current blue completely (logo tile, buttons, active states, links).
In light theme, give amber windows a 2px #8A5310 border so they stand out.

## 3. Type

- Headings: Bricolage Grotesque, 800. Page title 36 to 60px, line-height 1.05, letter-spacing -0.02em. Section title 20 to 28px.
- Body and controls: Instrument Sans, 400 / 600 / 700, 16px, line-height 1.5.
- Load both with next/font. If the landing page uses different fonts, use the landing page's and tell the team.
- Sentence case everywhere. No all-caps labels.

## 4. Shape and spacing

- Page padding: 48px desktop, 16px phone. Content fills the width inside that padding.
- Radius: 8px for buttons and inputs, 12px for panels, 2px for windows and louvre fins.
- Touch targets at least 44px. Primary button 48px tall, SOS button 64px.
- Flat surfaces. No drop shadows, no blue glows, no gradient buttons.
- Prefer rows separated by 1px dividers over stacks of identical rounded cards.
- Visible focus ring: 3px amber outline, 2px offset.
- Motion only in response to a user action. Respect reduced motion.

## 5. Signature components

### WindowGrid
For anything with bookable capacity: sports slots, meal batches, laundry pickup and delivery slots.
Each slot is a window: a tall rectangle with a thin vertical mullion, inside a wall frame (dark #1B1412 with #3A2A26 sill top and bottom; light #E4DBD1 with #C9BCB0 sill).

- Free: lit amber.
- Taken or full: dark (raised) with a thin border.
- Yours: rust with a 4px border in the text colour.
- Selected: amber with a 4px border in the text colour.
- Ended or locked: dim, disabled.

Show a legend. Every window is a button with a full label, for example "Squash court 1, 5 pm, free". Colour must never be the only signal. Show capacity numbers where capacity is more than 1.

### LouvreProgress
For anything with stages: complaints, outpass, laundry. One group of 4 thin vertical fins per stage. Completed stages rust, current stage amber, future stages #2F3440 (light #DDD5CC). Always print the stage name in text below it.

## 6. App shell

**Header (desktop):** one row with a 1px bottom divider, padding 14px 48px.

- Left: "HostelHub" wordmark, Bricolage Grotesque 800, 22px. No letter tile.
- Middle: navigation with Home, Mess, Book, Complaints, More. The active item sits on a raised pill, 8px radius, in text colour at weight 600.
- Right: text buttons "Alerts", "Light mode" (or "Dark mode") and "Log out". 44px, border-strong outline, 8px radius.
- DEMO_MODE only: a "Parent's phone" button in the same style, before "Alerts". It opens the parent OTP (SMS) simulator in a new tab.

**Phone:** the header keeps the wordmark and buttons (buttons may wrap). The five navigation items move to a bottom bar, with icon and label.

**More:** keep the existing More page and route, including the profile card and its links. Restyle it as plain rows with dividers. Outpass, Laundry, Announcements, Forum and Safety stay reachable from it.

## 7. Pages

**Sign in (split).** Left, about 57% width: the dusk hostel image from the landing page, fading to the background at the bottom, with the headline "Your room's up there somewhere." Right: "HostelHub", "Sign in", "Accounts come from the hostel roster. There's no sign-up.", email, password, amber Sign in button, then "Try a demo account" as divider rows (label left, "Enter" right) with the parent simulator link beside the heading. Keep the existing demo accounts and their behaviour. Phone: image becomes a short banner above the form.

**Home.** A 190px image strip fading into the background. On it: "Good morning, Asha." (greeting follows the time in IST; name from the session), then "Student, Kalam, Room 101, Mess A".

Two columns below, about 1.6 : 1, with a 48px gap.

Left column, today's menu:

- "Today at Mess A" with the date under it, and a "Change slots or skip" secondary button on the right.
- Breakfast, Lunch, Snacks and Dinner as rows separated by 1px dividers: meal name on the left, menu in muted text.
- Below them, in amber-text: "Changes to a day's meals close at 9 pm IST the day before."

Right column, top to bottom:

- SOS block: the SOS button and "Call 112" side by side, the 112 line under them.
- Outpass panel with an amber border. Empty state: "No active outpass", "Request one before you leave.", "Request outpass" (primary) and "Manage". With an active outpass, the same panel shows its existing status and actions.
- Three link rows, 64px, panel background: Complaints (open count in rust-text), Book sports ("Courts and gym"), Laundry ("Pickup and tracking").

Phone: one column, with the SOS block directly under the greeting.

**SOS block (Home and Safety).** Press and hold 2 seconds with a visible fill while held, "Call 112" button, and the line "HostelHub does not replace calling emergency services (112)."

**Mess.** Day picker row, "Copy to week". Lock notice as one quiet line with a lock icon. Each meal is a section: name and time, status, menu as plain text, batches as windows, Skip as a secondary button (not red), rating stars in amber only after the meal has started.

**Book.** Title "Pick a lit window." with the existing booking rules under it. Day picker and facility filter. One WindowGrid: rows are courts, tables and grounds, columns are hours. Selecting a window shows a side panel (bottom sheet on phone) with the slot and "Book this slot". The grid scrolls sideways on phone with row names fixed.

**Complaints.** Filters and "New issue". One row per complaint: category in rust-text, title, description, meta line, LouvreProgress, upvote button with count. Own complaints cannot be upvoted. Reopened and Rejected show in text with the reason.

**Outpass.** One flow with LouvreProgress: request, parent OTP, warden approval, approved. OTP step has 6 digit boxes and points to the "Parent's phone" button. Approved state: large QR on a white block (in both themes), manual code under it, "I have reached" when the existing logic allows.

**Laundry.** Order form in clear sections (garments with steppers, services, treatments, pickup and delivery slots as windows, instructions). Orders list with LouvreProgress showing only the stages that order needs. No prices or amounts anywhere.

**Announcements.** Pinned first. Plain rows with dividers; unread marked with a small amber window shape and bold title.

**Forum.** Topic tabs (General, Help, Lost & Found) are fine here because they are filters inside one feature. Messages as rows, composer fixed to the bottom (above the bottom bar on phones) with a 500-character counter, report action on each message.

**Safety.** SOS block on top, then trusted contacts, night request, visitor, incident as separate sections with their existing forms.

## 8. States

Every list has an empty state that says what to do next. Loading uses dim window or row shapes, not spinners. Errors say what happened and how to fix it.
