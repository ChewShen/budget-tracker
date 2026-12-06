# User Guide

How to use the Budget Tracker day to day. For setting up your own copy of the app (Supabase, Vercel, migrations), see the [README](../README.md).

## Quick start

1. **Install it on your phone.** iPhone: open the site in Safari → Share → **Add to Home Screen**. Android: Chrome → ⋮ → **Install app**.
2. **Sign in** and change your temporary password: **Settings → Account → Change password**.
3. **Add an expense:** tap **+**, type the amount, tap a category and tag, **Save**.
4. **Set up the money side once**, in Settings under **Money**: Salary & deductions, Savings accounts, Monthly bills and (optional) Budgets.
5. **Optional, saves the most typing:** let your iPhone send TnG payments for you. See [Automation](#11-automation-and-the-inbox) (about 3 minutes).

Then just open the app each day: Overview shows where your month is heading.

**Contents**

1. [Getting started](#1-getting-started)
2. [Adding expenses](#2-adding-expenses)
3. [Categories and tags](#3-categories-and-tags)
4. [Overview: reading your month](#4-overview-reading-your-month)
5. [Monthly bills](#5-monthly-bills)
6. [Budgets](#6-budgets)
7. [Goals](#7-goals)
8. [Instalments](#8-instalments)
9. [Savings](#9-savings)
10. [Reminders](#10-reminders)
11. [Automation and the Inbox](#11-automation-and-the-inbox)
12. [Ask Claude about your budget (optional)](#12-ask-claude-about-your-budget-optional)
13. [Transactions, export and backup](#13-transactions-export-and-backup)
14. [Your data and privacy](#14-your-data-and-privacy)
15. [Troubleshooting](#15-troubleshooting)

---

## 1. Getting started

**Signing in.** Accounts are created by the person who runs the app (there's no public sign-up). You'll get your email and a temporary password. Sign in, then change the password in **Settings → Account → Change password**.

**Just looking?** On the sign-in page, choose **Try the demo**. You get the whole app with made-up sample data. Nothing is saved: refreshing starts over.

**Install it on your phone.** It works best as an app on your home screen:
- **iPhone:** open the site in **Safari** → **Share** → **Add to Home Screen**, then open it from the new icon. (Reminders only work from the home-screen app, not a Safari tab.)
- **Android:** Chrome → **⋮** → **Install app** / **Add to Home screen**.

**Getting around.** On a phone, the bar at the bottom has Overview, Activity (all expenses), Savings, Goals and the green **+** to add an expense. The gear at the top opens Settings; tap it again to close Settings. On a computer, the same pages are along the top.

**Which version am I on?** Settings shows it under the list of sections, with a **What's new** link.

---

## 2. Adding expenses

Tap **+** (phone) or **Add expense** (computer).

1. Type the amount on the number pad.
2. Pick a **category**, then a **tag** (the tag is what you bought, e.g. Food → Lunch). **Recent** shows your last few tags with their amounts: tap one to fill both in.
3. Optional: a **note**, a different **date**, and **One-off** for unusual purchases (a laptop, a flight). One-offs are left out of your daily average and forecast, so they don't skew them.
4. Tap **Save**, at the top of the sheet or the big button at the bottom.

**It picks the meal for you.** Around breakfast, lunch, tea time, dinner and late night, the sheet opens on that meal's tag already selected.

**Which date it starts on.** **Settings → Preferences → Adding expenses**:
- **Today**: always today.
- **Same as last entry**: for catching up on past days in order. It stays on the date you last used until that day has a **Dinner** or **Supper** entry, then moves on to the next day (never past today).

**Edit or delete.** Tap any expense (Overview or Activity) to change it or delete it. After deleting you get a few seconds to **Undo**. If saving fails (no signal), the change is undone and you get **Retry**.

**A new tag on the spot.** In the sheet, tap **+ New tag** under the tags.

---

## 3. Categories and tags

**Settings → Categories & tags.** Tap a category or tag to rename it (and pick an icon for categories). Anything used by expenses can't be deleted, so your history stays intact; rename it instead.

**Your own order:** tap **Reorder** and use **↑ ↓** to move categories, e.g. the ones you use most to the top. Add expense, the Inbox, Activity's filters and Budgets follow it; charts still sort by amount. New categories go at the end. Savings accounts have the same **Reorder** in Settings → Savings accounts (the order they're listed in when you record balances).

**The ★ star** marks the ones the app relies on: your **food** category (for the Food & dining card) and the **meal tags** (breakfast, lunch, tea time, dinner, late night) used for meal suggestions and "Same as last entry". You can rename them freely (e.g. "Makan"); the star follows them. Deleting a starred one asks first, because that feature stops working. **Instalments** (created when you first buy a goal on instalments) is starred too: it holds your plans, so it can be renamed but not deleted.

---

## 4. Overview: reading your month

Use the arrows at the top to move between months.

- **Month total and forecast.** "On pace for RM 2,084 by 31 Oct": your everyday spending so far, stretched to the end of the month, plus bills still to come. Bills and one-offs aren't stretched.
- **Food & dining, daily average, biggest expense, savings rate.**
- **Budgets** (if you've set any): how each budgeted category is doing.
- **Monthly bills**: which are logged, due soon, overdue or automatic. **Log unpaid bills** adds the ones with known amounts in one tap.
- **Insights**: plain-English highlights, e.g. a tag well above usual, or a budget going over.
- **Monthly spending**: 6 months as bars. Tap a bar to open that month; the chart keeps a couple of months after it on screen. The faded part of this month's bar is the forecast.
- **Compared with usual, spending calendar, fixed vs flexible, year to date, top tags.**
- **"N expenses to confirm"** appears at the top when your Shortcuts have sent something to the Inbox (see [Automation](#11-automation-and-the-inbox)).

---

## 5. Monthly bills

Bills are tags you pay every month (Netflix, electricity, rent). **Settings → Monthly bills → Add bill**:
- **Tag**: the bill (create it in Categories & tags first if needed).
- **Expected amount** (optional): used when logging it for you. Leave empty for bills that vary (electricity); then last month's amount is used.
- **Due day** (optional): gives you "Due in 2 days" / "Overdue" and reminders.
- **Add automatically**: needs an amount and a due day. The expense is added on the due day each month, unless you've already logged it.
- **Instalment plan**: a bill that ends after a number of payments (see [Instalments](#8-instalments)).

A bill counts as paid for the month as soon as an expense with its tag is logged that month.

---

## 6. Budgets

**Settings → Budgets**: a monthly limit per category (blank = no budget). Last month's spending is shown next to each, as a guide.

On Overview, each budget shows what you've spent, where you're heading ("on pace for RM 430"), and what's left per day. It turns amber when you're **on pace to go over** and red when you **are over**. The worst one also appears in Insights. With reminders on, you get a notification once at 80% and once when you go over.

---

## 7. Goals

**Goals → New goal**: something you're saving for, with its price and optionally a target date.

- **Trading something in?** Turn on Trading something in and enter the item and its expected value; it comes off what you need to save.
- **Discounts and vouchers**: RM or % off, with an optional expiry (tap × to clear a date). Expired ones stop counting; you're reminded 3 days and 1 day before one expires.
- **Set aside money**: add (or take back) money you've put aside for the goal. The card shows progress and either "Set aside RM X/month to make it by <date>" or when you'll be ready at your current pace. Money set aside for goals isn't counted in your emergency fund.
- **Bought it**: choose **Paid in full** (logs what you paid as a one-off expense) or **Instalments** (next section).

---

## 8. Instalments

For things paid monthly: Atome, SPayLater, Shopee/Grab PayLater, 0% card plans, phone contracts.

**From a goal: Bought it → Instalments**
1. **Price**: starts at the goal's price after trade-in and vouchers.
2. **Down payment**: starts at what you'd set aside for the goal. Clear it to keep that money free instead. It's logged as a one-off expense on the date you choose.
3. **Interest / fees (%)**: total over the plan, as a % of what you borrow. Leave it at **0%** for most pay-later plans.
4. **Number of payments**, **first payment** month and **due day**, and whether to **add each payment automatically**.
5. Check the summary ("RM 181.17 × 12 · Nov 2026 to Oct 2027 … same as paying upfront") and tap **Start plan**.

The monthly payments get their own tag ("iPhone 17 Pro instalment") in the **Instalments** category, so they don't count as new Shopping each month; the down payment is logged under the category and tag you pick.

The goal moves to **Paying off** ("2 of 12 paid · RM 3,749.20 left · last payment Jul 2027") and becomes Completed after the last payment.

**Without a goal:** **Settings → Monthly bills → Add bill → Instalment plan**, with the monthly amount, due day, number of payments and first payment month. You choose its tag, so it stays in whichever category you put it (a tag in Instalments keeps it with the others).

**Paying early, two at once, or the rest at once.** Payments count by **amount**, not by month, so just log what you actually paid with the plan's tag:
- Paid November's in October, or RM 200 for two months at once: the plan shows 2 of 6 paid, and November isn't auto-added or reminded about.
- Paid part of a month: auto-add only adds the difference.
- Settling early: tap **Pay off the rest** (Goals → Paying off, or the plan in Settings → Monthly bills). It logs what's left as one payment today; the plan shows **Paid off** and nothing more is added.
- A month you missed isn't added on top later: auto-add never adds more than one payment a month.

**How it counts.** Each payment is spending in the month it's paid (not the full price at once), so budgets and your savings rate follow real cash flow. The plan only appears in bills, the forecast, budgets and reminders between its first and last payment. **Savings** shows what you still owe and your **net worth after what you owe**.

---

## 9. Savings

**Set up your accounts once: Settings → Savings accounts → New account**, for each bank account, e-wallet, EPF, ASB or investment you want to track.
- **Liquid**: money you can use. Counts for your emergency fund and "free money".
- **Locked**: money you can't touch yet (EPF, fixed deposits). Counts toward net worth only.
- Closed an account? **Archive** it. It disappears from new months but stays in the months it has balances. Accounts with history can't be deleted, so past net worth never changes.

**Each month: Savings → Record <month> balances** (or **Update balances**). It starts from last month's figures, so you only change what moved. Liquid accounts can have an **interest rate** for the monthly interest estimate.

What the page shows:
- **Net worth** and each account's share; money **set aside for goals** and what's **free**; what's **still owed on instalments** and **net worth after what you owe**.
- **Emergency fund**: how many months of your average spending your free money covers, against your goal (3–12 months), and when you'll reach it.
- **Since last month**: where the change came from, account by account.
- **<Month> check**: did your liquid money grow by what you saved from salary? A big **untracked** amount usually means spending you didn't log (or income/interest you didn't record).
- **Net worth over time** and **savings rate by month**.

Your salary for these calculations is in **Settings → Salary & deductions** (EPF, SOCSO and EIS are worked out for you).

---

## 10. Reminders

Phone notifications around **8pm** (Malaysia time) when something needs you:
- a **bill** due tomorrow, or once if it's overdue (automatic bills are skipped)
- a goal's **voucher** expiring in 3 days or 1 day
- a **budget** reaching 80%, and going over (once each per month)
- **payments waiting in your Inbox** ("3 payments waiting in your Inbox"), once a day
- optional: **nothing logged today**

**Settings → Reminders**: **Turn on** for this device (allow notifications when asked), choose which reminders you want, and **Send a test**. **Tonight** previews what your data would trigger right now.

- On **iPhone**, this only works from the **home-screen app** (iOS 16.4+), not a Safari tab.
- Turn it on on each device you want notified. Signing out turns it off on that device.
- Most nights there's nothing to send; that's normal. Each reminder is sent only once.
- With reminders on, the **home-screen icon shows a number** for payments waiting in the Inbox, like unread messages.

---

## 11. Automation and the Inbox

After paying with TnG (or anything that shows a receipt), **double-tap the back of your iPhone**. The payment is read off the screen and sent to your **Inbox**, where you confirm it with one tap. Nothing goes into your spending until you do.

### Set up in 3 steps (about 3 minutes)

**1. Create your token.** In the app: **Settings → Automation → Create token**, then tap the copy button. The token is shown only once. **Send a test to the Inbox** checks it works.

<img src="../public/help/automation.png" alt="Settings → Automation: the 3 setup steps" width="320">

**2. Add the Log Payment Shortcut.** Tap **Add the Shortcut** in step 2 of that page. On your iPhone tap **Get Shortcut**, then **Set Up Shortcut**, and paste your token when it asks.

> **Add Shortcut doesn't respond after pasting?** That's an iPhone bug. Tap **Skip Configuration** instead: the token you pasted is kept. To check, open **Log Payment** in the Shortcuts app; your token should be in the first box.

<img src="../public/help/shortcut-get.png" alt="The Log Payment Shortcut, ready to add" width="240">

*(If there's no Add the Shortcut button yet, open **Build it yourself** on the same page and follow the six steps; it takes about two minutes.)*

**3. Turn on Back Tap.** iPhone **Settings → Accessibility → Touch → Back Tap → Double Tap → Log Payment**. On the same screen, turn **Show Banner off**: otherwise the banner can cover the amount at the top of the receipt when the screen is read. Other ways to start Log Payment: the **Action Button** (iPhone Settings → Action Button → Shortcut → Log Payment) or a **Control Centre / Lock Screen** control (Add a Control → Shortcuts → Log Payment), handy if Back Tap misfires with a case.

<img src="../public/help/back-tap.png" alt="Back Tap: Double Tap set to Log Payment" width="320">

### Try it

Open a TnG receipt (TnG app → **Activity** → any payment) and double-tap the back of your phone. A notification shows what was read:

<img src="../public/help/notification.png" alt="Notification: RM 10.00 · Asian Food and Dessert, Added to Inbox" width="320">

It works on the success screen right after you pay, and on receipts opened later from your history (the receipt's own date and time are used).

It also works on banking apps' success screens (labels like *Payee Name*, *Beneficiary Name* and *Transfer Successful* are understood); if a bank's layout isn't read well, the item still arrives and you fill in what's missing.

**Banking apps that block screenshots** (e.g. Public Bank) give a black screenshot, so the double-tap reads nothing ("Not added: nothing readable on this screen"). Share their receipt instead: make a **Log Receipt** copy of the shortcut once (Settings → Automation → *Apps that block screenshots* has the 4 steps), then in the bank app tap **Share** on the receipt → **Log Receipt**.

### Confirm in the Inbox

Overview shows **"N expenses to confirm"**; tap it. Each item has the amount, shop and date filled in, plus a category and tag:
- a shop it remembers (see below) gets **what you taught it**: a category and tag (e.g. GRAB → Transport · Grab), or just **Food**, with the meal for the time you paid;
- otherwise it's set to **Food** and the **meal for the time you paid** (taken from the receipt, e.g. 9:32 am → Breakfast), like Add expense does, with a note saying it's a guess. Change it if it wasn't food;
- transfers are left for you to choose.

Check them, then **Add**, or **×** if it isn't an expense. **Add all ready** confirms every item whose tag came from a shop it remembers, or that you picked yourself; time-of-day guesses get one tap each, so you see them first.

<img src="../public/help/inbox.png" alt="An Inbox item: amount, date, category and tag filled in" width="320">

- **The name is yours to change.** It's filled with the shop as read (or empty, with *Shop or note (optional)*, when none was found). Type a shop or a note, or leave it blank; it's saved as the expense's note and shows in Activity and search.
- **It remembers your shops when you ask it to.** Tick **Remember "SHOP"** (it starts unticked) and choose:
  - **Always food, meal by time**: the shop is always food, and the meal follows when you paid (a mamak at 8am is Breakfast, at 9pm Dinner). Unlike the time-of-day guess for shops it doesn't know, these count for **Add all ready**. This is the default when the tag is a meal.
  - **Always Food · Coffee** (the category and tag you picked): always that tag, whatever the time. The default when you picked a tag that isn't a meal, e.g. Coffee for a coffee shop, or **Always Transport · Grab**.
  - **Always Shopping, I pick the tag** (another category on its own): filed under Shopping, and you pick the tag.

  Remember only appears when a shop name was read off the receipt, because that's what it matches next time. Next time, that shop's payments arrive already sorted. To see, change or forget what it remembers, or add a shop before you've paid there, go to **Settings → Automation → Shops it remembers**. A shop matches when its name contains those words ("GRAB" matches "GRAB* A-1234 KL").
- **Transfers** (e.g. a DuitNow Transfer to your own bank) are labelled *Transfer*. Moving money between your own accounts isn't spending, so dismiss those.
- **Already have it?** If an item matches an expense you already have that day, it says so, so you can dismiss it.
- **original** shows exactly what was read from the screen, with a **Copy** button.

### What the notification means

| Notification | Meaning |
|---|---|
| **RM 10.00 · Shop** / Added to Inbox | Ready to confirm in the Inbox |
| … / **Added to Inbox: fill in the amount** | A receipt, but the amount couldn't be read (often hidden by the Back Tap banner). Fill it in in the Inbox |
| **Not added: no amount found on this screen** | You double-tapped on something that isn't a receipt; nothing was added |
| **Not added: nothing readable on this screen…** | The screenshot was blank, usually a banking app that blocks screenshots. Share its receipt to **Log Receipt** instead |
| **Not added: already in your Inbox** / **already handled** | The same receipt was sent before |
| **Not added: This token (bt_…) was revoked** | The shortcut still has an old token. Paste your current one into its first box. If you have two copies of Log Payment, check Back Tap points at the right one |
| **Not added: Token not recognised…** | The token is mistyped or cut short (it says how many characters it got; a token has 46). Copy it again from Settings → Automation |

### Apple Pay and Siri (optional)

- **Apple Pay, automatic:** every Apple Pay tap **in a shop** goes to the Inbox by itself, with the exact amount and shop from Wallet (online and in-app Apple Pay don't trigger it). On **iOS 27**: a new shortcut with the trigger **When Any Card is tapped** (Automation on, Notify off) that sends **Shortcut Input → Amount** and **→ Merchant** with `source` = `applepay`. On iOS 17–26 it's **Automation → + → Transaction**. Settings → Automation → *Apple Pay, automatic* has every step. **Never share a shortcut with your token in it**; if you did, revoke that token.
- **Siri:** a shortcut that asks for an amount and what it was, named e.g. "Log expense". Then say "Hey Siri, log expense".

### Keep it safe

A token can only **add** items to *your* Inbox; it can't read anything. If you lose your phone, **Revoke** it in Settings → Automation and create a new one.

---

## 12. Ask Claude about your budget (optional)

Instead of looking through the screens, you can ask Claude (the AI assistant) questions about your money in plain words, and it answers from your budget: "How much did I spend on Grab last month?", "Which bills haven't I paid?", "Am I on track for the Japan trip?".

It works through a small add-on (an **MCP server**) that runs on the computer where the app's project is. Setting it up is a one-off job for whoever runs the app: see [`docs/mcp.md`](mcp.md).

### Where it works

| | |
|---|---|
| **Claude Code** or the **Claude Desktop app**, on that computer | Yes |
| The **claude.ai website** or the **Claude phone app** | Not yet. They can only use add-ons on the internet, and this one stays on the computer on purpose |

It starts on the **demo data** (the same made-up numbers as "Try the demo"). Answering from **your own** account is a switch that whoever runs it turns on; each answer says which it used (`demo` or `account`).

### What you can ask

You don't need to name the tools: ask normally and Claude picks the right one. Months default to this month (savings to the last month you recorded), so say the month when you mean another one.

| Ask about | For example | What comes back |
|---|---|---|
| **Your month** | "How's December going?" · "Give me a summary of November" | Spent so far, where the month is heading (on pace for), take-home left after spending, top categories, budgets over or at risk, and the same highlights as Overview |
| **Specific spending** | "How much did I spend on coffee in November?" · "Show my Grab rides this month" · "Anything over RM 200 since October?" | The matching expenses, newest first, with how many and the total |
| **What's unusual** | "What am I spending more on than usual?" | Each category against its average of the last 3 months (scaled to how far through the month you are), biggest changes first |
| **Monthly bills** | "Which bills haven't I logged?" · "How much is left on my phone plan?" | Each bill: logged, overdue, due soon, upcoming or added automatically, with its due date and amount; each instalment plan's payments made and what's still owed |
| **Budgets** | "Am I going over any budgets?" | Each budgeted category's limit, spent, where it's heading by month end, and ok / at risk / over |
| **Savings** | "What's my net worth?" · "How many months would my emergency fund last?" | Balances per account, net worth (and after what's owed on plans), the emergency fund (months covered, target, when you'd reach it) and the trend |
| **Goals** | "When will I have enough for the iPhone?" | Each goal's price after trade-in and discounts, saved, what's left, what's needed per month for its date, and when it's ready at your pace |
| **Inbox** | "What's waiting in my Inbox?" | Payments waiting to be confirmed, with the suggested category |

It can combine them: "Compare my food spending with usual and tell me if I'll stay within the Food budget."

### Good to know

- **It can only read.** It can't add, change or delete anything, not even confirm an Inbox item. Do those in the app.
- **The numbers are the app's numbers.** It uses the same calculations as the screens, so if an answer looks wrong, the app shows the same; fix the data in the app (a wrong category, a missing bill).
- **Names are matched loosely.** "coffee", "Coffee" and "cof" all find the Coffee tag; shop names are found in expense notes.
- **New expenses show up within a minute** (it re-reads your data at most once a minute).
- **Amounts are in RM**, and "this month" follows Malaysian time.

### Privacy

The app itself sends your data to no one. Asking Claude is different: **what you ask about, and the numbers in the answers, go to Claude** (made by Anthropic) like anything else you type in a chat. That's why it starts on demo data and only reads your account when switched on. It signs in as you, so it can only ever see your own data, the same as the app.

---

## 13. Transactions, export and backup

**Activity** (Transactions) lists every expense grouped by day, newest first, 50 at a time (**Show 50 more**). Search by tag or note, filter by category, or switch between this month and all months. Day totals always include the whole day. Tap an expense to change or delete it; tap **+** on a day to add an expense on that date.

**Export** (Overview, top right):
- **This month** or **All expenses** as a CSV that opens in Excel or Google Sheets.
- **Savings balances**: one column per account.
- **Full backup**: everything in your account as a JSON file. Worth doing now and then.

---

## 14. Your data and privacy

- You only ever see your own data, and nobody else using the app can see yours. This is enforced by the database itself, not just the app.
- The person who runs the app (the database owner) can technically see all data, as with most apps. If you want your account and everything in it removed, ask them: deleting an account deletes all of its data.
- Guest mode uses made-up data and never touches the database.
- Automation tokens are stored only as a fingerprint (hash) and can be revoked.
- Asking Claude about your budget is optional and off your real data unless it's switched on; when it is, what you ask about goes to Claude. See [Ask Claude](#12-ask-claude-about-your-budget-optional).
- The whole database is backed up every week, encrypted so only the person who runs the app can open it (if they've set it up; Settings → Account → Background jobs shows the last backup).

---

## 15. Troubleshooting

**The app still shows the old version after an update.** Close the home-screen app completely (swipe it away) and open it again. Settings shows the version.

**I don't get reminders.**
1. Settings → Reminders: is this device **On**? Does **Send a test** arrive?
2. iPhone: are you using the **home-screen app**, and are notifications allowed for it in iPhone Settings?
3. Check **Tonight**: if it says nothing is due, there was nothing to send.

**"Send a test" works but nothing comes at 8pm.** Only the nightly job needs the server's Supabase secret key; whoever runs the app should check README → Reminders → "Check the nightly job".

**A message says "Run the latest migrations in Supabase first".** The app was updated but its database wasn't yet. Whoever runs the app needs to run the newest file in `scripts/migrations/`.

**The Shortcut says "Missing token" or "Invalid or revoked token".** Create a new token in Settings → Automation. Then open **Log Payment** in the Shortcuts app and paste it into the **first box** (the Text action at the top), replacing what's there. Or delete the shortcut and add it again with **Add the Shortcut**: it asks for the token. (If you built the shortcut yourself, the token goes in the `x-api-token` header of *Get Contents of URL*.)

**"Not added: no amount found" on a real receipt.** Turn **Show Banner** off in Back Tap (iPhone Settings → Accessibility → Touch → Back Tap): the banner can cover the amount at the top. Make sure the amount is on screen when you double-tap.

**The Inbox got the amount or merchant wrong.** Fix it before adding; tap **original** to see what was read. Payment screens differ, and parsing improves over time.

**Overview says a background job failed or "hasn't run when expected".** Open **Settings → Account → Background jobs**: it shows which one (nightly reminders, auto-add bills, database backup), when it last worked, and the error. Tell whoever runs the app; README → Reminders and README → Backups say how to fix each. "Shortcut payments couldn't be saved" means a double-tap reached the app but wasn't saved: double-tap the receipt again.

**Claude says it can't find the budget tools, or answers from the demo.** The add-on runs only in Claude Code or the Claude Desktop app on the computer it's set up on, and Claude needs restarting after a change. `"data_source": "demo"` in an answer means it isn't switched to your account; see [`docs/mcp.md`](mcp.md) → Your own data.

**Something's missing from my totals.** Check the month at the top of Overview, and whether the expense was saved (a failed save shows a **Retry** message). Activity → all months, then search, will find it.
