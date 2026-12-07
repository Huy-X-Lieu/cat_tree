/**
 * reset.js: puts the database back to the demo data.
 * Run: node reset.js   (stop the server first)
 *
 * WARNING: deletes ALL users, events and sales, then adds the demo data again.
 */
const {users, events, sales, connectDb, closeDb} = require('./db');
const {seedIfEmpty} = require('./seed');

/** Empties the three collections, then re-seeds them. */
async function main(){
    await connectDb();
    await users.deleteMany({});
    await events.deleteMany({});
    await sales.deleteMany({});
    
    await seedIfEmpty();

    console.log('Reset to demo data');
}

main()
    .catch(err => {
        console.log(err);
        process.exitCode = 1;})
    .finally(() => closeDb());
