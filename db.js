/**
 * db.js: the one MongoDB connection that the whole app shares.
 *
 * Every other module imports its collections from here, so the server
 * and the scripts (seed, reset, check, race-demo) all use the same
 * database: "cattree" on the local MongoDB server.
 *
 * Collections:
 *   users  - {username, hashedPassword, salt, role: 'user'|'admin', createdAt}
 *            (username has a unique index, created in seed.js)
 *   events - {title, description, venue, date, capacity, seatsLeft,
 *             priceCents, status: 'on_sale'|'cancelled', createdBy, createdAt}
 *   sales  - {eventId, userId, status: 'held'|'confirmed'|'released'|'expired',
 *             priceCents, expiresAt, createdAt, paymentRef?, confirmedAt?, endedAt?}
 *
 * One sale is one seat. While a sale is 'held' or 'confirmed' it owns a seat,
 * so for every event: capacity === seatsLeft + held + confirmed (check.js tests this).
 */
const {MongoClient} = require('mongodb');

const client = new MongoClient('mongodb://127.0.0.1:27017/')
const db = client.db('cattree')

const users = db.collection('users');
const events = db.collection('events');
const sales = db.collection('sales');

/**
 * Opens the connection to MongoDB. Call it once before using any collection.
 * @returns {Promise<void>}
 */
async function connectDb(){
    await client.connect();
    console.log('Connected to mongodb')
}

/**
 * Closes the connection. The scripts call it at the end so Node can exit.
 * @returns {Promise<void>}
 */
async function closeDb(){
    await client.close()
}

module.exports = {users, events, sales, connectDb, closeDb};
