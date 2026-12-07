// race-demo.js: 20 buyers try to take the LAST seat of one event at the same time.
// Run: node race-demo.js (MongoDB must be running; it uses a scratch event and deletes it at the end)

const {events, connectDb, closeDb} = require('./db');

const BUYERS = 20;

// It runs the race twice: once with the unsafe checkThenTake and once with
// atomicTake, the way sales.js holds a seat. checkThenTake usually lets several
// buyers "win" the single seat; atomicTake always lets exactly one win.

/**
 * The WRONG way: read seatsLeft, then write seatsLeft - 1 in a second step.
 * Between the read and the write, other buyers read the same old number,
 * so several of them all see 1 seat left and all take it.
 * @param {ObjectId} eventId
 * @returns {Promise<boolean>} true if this buyer thinks they got the seat
 */
async function checkThenTake(eventId){
    const event = await events.findOne({'_id': eventId});
    if(event.seatsLeft > 0) {
        await events.updateOne({'_id': eventId},{'$set':{'seatsLeft': event.seatsLeft - 1}});
        return true;
    }
    return false;
}


/**
 * The CatTree way: check and change in one database operation.
 * MongoDB updates one document atomically, so only one buyer's update can
 * match "seatsLeft > 0" while the last seat is free.
 * @param {ObjectId} eventId
 * @returns {Promise<boolean>} true if this buyer got the seat
 */
async function atomicTake(eventId) {
    const result = await events.updateOne(
        {'_id': eventId, 'seatsLeft':{'$gt': 0}},
        {'$inc':{'seatsLeft': -1}}
    );
    return result.modifiedCount === 1;
}



/**
 * Makes a 1-seat scratch event, starts BUYERS calls of takeFunc at the same
 * time, prints how many "won" and the final seatsLeft, then deletes the event.
 * @param {string} name - the label to print
 * @param {function(ObjectId): Promise<boolean>} takeFunc - checkThenTake or atomicTake
 */
async function test(name, takeFunc){
    // Create an event that has ONLY ONE SEAT.
    const inserted = await events.insertOne({'title': 'race-demo scratch event', 'capacity': 1, 'seatsLeft': 1});
    const eventId = inserted.insertedId;
    let attempts = []

    for (let i = 0; i < BUYERS; i++) {
        attempts.push(takeFunc(eventId));      // start all 20 calls at once
    }

    const results = await Promise.all(attempts) // wait for all of them
    const winners = results.filter(function (succeeded) {return succeeded}).length // count how many user took that seat.
    const after = await events.findOne({'_id':eventId});
    console.log(name + ': ' + winners + ' buyer(s) for the 1 seat. seatsLeft is now ' + after.seatsLeft);
    await events.deleteOne({'_id': eventId});
}

async function main(){
    await connectDb();
    await test('checkThenTake', checkThenTake);
    await test('atomicTake', atomicTake);
}

main()
    .catch(err =>{
        console.log(err);
        process.exitCode = 1;
    }).finally(() => closeDb());
