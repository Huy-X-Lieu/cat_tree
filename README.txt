CatTree: event seat holds and ticket booking

A Node.js web application built with Express, MongoDB (native driver)
and express-session. Follow the steps below to run it.

Requirements:
  - Node.js 20.19 or newer (check with: node -v)
  - MongoDB Community Server running on this computer at
    mongodb://127.0.0.1:27017 (the default)

1. Install required packages (in this folder):
   npm install
   (installs express, express-session and mongodb from package.json)

2. Start the server:
   node server.js
   The first start fills the empty "cattree" database with demo data.

The application will run at http://localhost:8080

Demo accounts (every password is the username + 12345):
  admin / admin12345   (admin: Admin page to create, edit and cancel events)
  alice / alice12345   (user)
  bob   / bob12345     (user)
  carol and will are also admins; 15 additional regular users exist.

Try it:
  1. Log in as alice, open an event, click "Hold a seat",
     then "Confirm and pay" on the checkout page. See "My tickets".
  2. Log in as admin, open "Admin", create an event, edit it, cancel it.
  3. To test the last-seat race: in a normal window log in as alice and
     in a private window log in as bob; both hold the 1-seat event
     (Front-Row Seat: Wildcats Basketball).

A hold lasts 5 minutes. To test expiry faster, change "HOLD_SECONDS" in "sales.js"
  const HOLD_SECONDS = 300; <- 5 minutes
  const HOLD_SECONDS = 20; <- 20 seconds

Reset to the demo data (stop the server first): node reset.js
WARNING: This deletes all existing users, events and sales data.
Check the seat counts:               node check.js
Watch the last-seat race:            node race-demo.js

Known limitations:
  - Two "Hold a seat" clicks from two tabs within milliseconds can create
    two holds for one user. Each hold still owns its own seat, so this
    never oversells.
  - If the server crashes between the two writes of a hold, release or
    expiry, one seat can be lost or counted twice. check.js detects it.
  - Passwords use salted SHA-256, which is fast to compute, so a stolen
    database could still be brute-forced quickly.
  - Sessions live in server memory: restarting the server logs everyone
    out. Holds and tickets are in MongoDB, so nothing else is lost.
  - Two admins editing one event at the same time: the last save wins.
  - An event's number of seats can't be changed after it is created to prevent
    the new number of seats is fewer than the number of confirmed and held tickets.
  - Cancelling an event does not automatically refund confirmed tickets or
    immediately release all existing holds. However, users can no longer
    confirm an existing hold after the event has been cancelled.
  - A race condition may still occur if event cancellation and ticket
    confirmation happen concurrently.
  - Admin accounts have to be added through `mongosh`. This prevents
    users from registering themselves as administrators.
  - Multiple events at the same venue and time can exist simultaneously.
