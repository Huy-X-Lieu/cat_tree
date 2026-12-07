/**
 * check.js: checks that the seat counts in the database add up.
 * Run: node check.js   (MongoDB must be running; the server may be running too)
 *
 * For every event it checks:
 *   - capacity === seatsLeft + held sales + confirmed sales  (no seat lost or sold twice)
 *   - seatsLeft is never negative
 * and every confirmed sale must have a paymentRef.
 *
 * Prints "OK" and exits with code 0, or prints each problem and exits with code 1.
 */
const {events, sales, connectDb, closeDb} = require('./db');

/** Runs every check and prints the result. */
async function main(){
    await connectDb();
    const problems = [];

    const allEvents = await events.find({}).toArray();
    for(const event of allEvents){
        const heldSales = await sales.find({'eventId':event._id, 'status':'held'}).toArray();
        const held = heldSales.length;

        const confirmedForEvent = await sales.find({'eventId': event._id, 'status': 'confirmed'}).toArray();
        const confirmed = confirmedForEvent.length;

        const total = event.seatsLeft + held + confirmed;
        if(event.capacity !== total){
            problems.push(`${event.title}: capacity ${event.capacity} !== seatsLeft ${event.seatsLeft}`
                + ` + held ${held} + confirmed ${confirmed}`);
        }

        if(event.seatsLeft < 0){
            problems.push(`${event.title}: seatsLeft is negative. seatsLeft = ${event.seatsLeft}`);
        }
    }


    const confirmedSales = await sales.find({'status': 'confirmed'}).toArray();
    for (const sale of confirmedSales){
        if(!sale.paymentRef){
            problems.push(`Sale (${sale._id}) does not have a payment reference.`);
        }
    }


    if(problems.length === 0) {
        console.log('OK');
    }else{
        problems.forEach(p => console.log(p));
        process.exitCode = 1;
    }
}

main()
    .catch(err => {
        console.log(err);
        process.exitCode = 1;
    })
    .finally(() => closeDb());
        

