// race-demo.js: 20 buyers try to take the LAST seat of one event at the same time.
// Run: node race-demo.js (MongoDB must be running; it uses a scratch event and deletes it at the end)

const {events, connectDb, closeDb} = require('./db');

const BUYERS = 20;

// Check for available seats before taking a seat
async function checkThenTake(eventId){
    const event = await events.findOne({'_id': eventId});
    if(event.seatsLeft > 0) {
        await events.updateOne({'_id': eventId},{'$set':{'seatsLeft': event.seatsLeft - 1}});
        return true;
    }
    return false;
}


// The CatTree way: Check and change in one database operation.
async function atomicTake(eventId) {
    const result = await events.updateOne(
        {'_id': eventId, 'seatsLeft':{'$gt': 0}},
        {'$inc':{'seatsLeft': -1}}
    );
    return result.modifiedCount === 1;
}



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
