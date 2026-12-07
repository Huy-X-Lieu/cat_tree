/**
 * sales.js: holding, buying and giving back seats. Every route needs a login.
 *
 * A sale is one seat for one user. Its life:
 *
 *   hold ──> 'held' ──confirm──> 'confirmed'   (the ticket; it keeps the seat)
 *              │
 *              ├──release──> 'released'        (seatsLeft + 1)
 *              └──timeout──> 'expired'         (seatsLeft + 1, done by the sweeper)
 *
 * Taking a seat is one atomic update ("seatsLeft > 0, then subtract 1"),
 * so two buyers can never both get the last seat (see race-demo.js).
 *
 * Routes:
 *   POST /api/events/:id/hold    -> 200 {saleId}; 404 no such event on sale;
 *                                   409 sold out, or already holding (with that saleId)
 *   GET  /api/sales/:id          -> 200 {status, secondsLeft, priceCents, event}; 404
 *   POST /api/sales/:id/confirm  -> 200 {paymentRef}; 404; 409 already confirmed;
 *                                   410 expired, released or event cancelled
 *   POST /api/sales/:id/release  -> 200 {ok}; 404; 409 no longer held
 *   GET  /api/my-tickets         -> 200 [{saleId, paymentRef, priceCents, title, date, eventStatus}]
 *
 * A user only ever sees and changes their own sales: every query also
 * matches userId from the session.
 */
const {sales, events} = require('./db');
const {ObjectId} = require('mongodb');
const {requireLogin} = require('./users');

const HOLD_SECONDS = 300;   // how long a hold lasts (5 minutes)
const SWEEP_MS = 10000;     // how often the sweeper looks for expired holds (10 seconds)

/**
 * Ends a hold and puts its seat back on the event.
 * The status changes only if the sale is still 'held', so when two calls race
 * (e.g. the user releases while the sweeper expires it) only one of them
 * adds the seat back.
 * @param {object} sale - the sale document (needs _id and eventId)
 * @param {'released'|'expired'} newStatus - the status to give the sale
 * @returns {Promise<boolean>} true if this call ended the hold, false if it was no longer held
 */
async function giveSeatBack(sale, newStatus) {
    const result = await sales.updateOne(
        {'_id': sale._id, 'status':'held'},
        {'$set': {'status': newStatus, 'endedAt': new Date()}}
    );

    if(result.modifiedCount === 0)
        return false;

    await events.updateOne({'_id':sale.eventId},{'$inc':{'seatsLeft':1}});
    return true;
}

/**
 * Expires every hold whose time is up and gives its seat back.
 * One failed hold is logged and doesn't stop the others.
 * @returns {Promise<number>} how many holds this call expired
 */
async function sweepOnce(){
    const expiredHolds = await sales.find({'status': 'held', 'expiresAt':{'$lte': new Date()}}).toArray();

    if(expiredHolds.length === 0){
        return 0;
    }

    const promises = [];
    for(let hold of expiredHolds){
        promises.push(giveSeatBack(hold, 'expired'));
    }

    const results = await Promise.allSettled(promises);
    
    let expired = 0;
    for(const result of results){
        if(result.status === 'fulfilled' && result.value === true){
            expired++;
        }else if(result.status === 'rejected') {
            console.log('Sweep failed for one hold: ', result.reason);
        }
    }

    return expired;
}


/**
 * Runs sweepOnce every SWEEP_MS milliseconds for as long as the server runs.
 * So a seat comes back at most about 10 seconds after its hold expires.
 */
function startSweeper(){
    setInterval(() =>{
        sweepOnce().catch(err => console.log('Sweep failed: ', err))
    }, SWEEP_MS);
}

/**
 * Adds the sale routes to the Express app, each behind requireLogin.
 * @param {object} app - the Express app
 */
function addSaleRoutes(app){
    app.post('/api/events/:id/hold', requireLogin, holdSeat);
    app.get('/api/sales/:id', requireLogin, getSale);
    app.post('/api/sales/:id/confirm', requireLogin, confirmSale);
    app.post('/api/sales/:id/release', requireLogin, releaseHeldSeat);
    app.get('/api/my-tickets', requireLogin, getUserTickets)
}

/**
 * POST /api/events/:id/hold: takes one seat and holds it for HOLD_SECONDS.
 * Two writes: first subtract the seat from the event, then insert the 'held'
 * sale with the event's current price. If the insert fails, the seat is added back.
 * A user can hold only one seat per event at a time; a second try gets 409
 * with the saleId of the hold they already have.
 */
const holdSeat = async function(req,res){
    if(!ObjectId.isValid(req.params?.id)){
        return res.status(404).json({'error':'Event not found'});
    }

    const eventId = new ObjectId(req.params.id);
    const userId = new ObjectId(req.session.userId);

    const theEvent = await events.findOne({'_id':eventId});
    if (theEvent === null || theEvent.status !== 'on_sale'){
        return res.status(404).json({'error':'Event not found.'})
    }

    // Check if the user is holding a seat for the event
    const heldSeat = await sales.findOne({'eventId': eventId, 'userId': userId, 'status':'held'});

    if(heldSeat !== null)
        return res.status(409).json({'error': 'You are already holding a seat.',
                                    'saleId': heldSeat._id});

    // hold a seat
    const result = await events.updateOne(
        {'_id': eventId, 'status': 'on_sale', 'seatsLeft':{'$gt': 0}},
        {'$inc': {'seatsLeft': -1}}
    );

    // response with a 409 error if there are no available seats
    if(result.modifiedCount === 0){
        return res.status(409).json({'error':'Sorry, this event is sold out.'});
    }

    const now = new Date();
    let sale; 
    try{
        sale = await sales.insertOne(
            {eventId,
                userId,
                'status': 'held',
                'priceCents': theEvent.priceCents,
                expiresAt: new Date(now.getTime() + HOLD_SECONDS * 1000),
                createdAt: now
            });
    }catch(err){
        await events.updateOne(
            {'_id': eventId},
            {'$inc':{'seatsLeft': 1}}
        );
        throw err;
    }

    
    return res.status(200).json({'saleId': sale.insertedId});
}

/**
 * GET /api/sales/:id: one of the user's own sales, for the checkout page.
 * secondsLeft is counted by the server (0 once the time is up), so the page's
 * countdown doesn't depend on the visitor's clock.
 */
const getSale = async function(req, res){
    if(!ObjectId.isValid(req.params?.id)){
        return res.status(404).json({'error':'Hold not found'});
    }

    const saleId = new ObjectId(req.params?.id);
    const userId = new ObjectId(req.session.userId);
    const sale = await sales.findOne({'_id': saleId, 'userId': userId});

    if(!sale){
        return res.status(404).json({'error':'Hold not found.'});
    }

    
    const theEvent = await events.findOne({'_id':sale.eventId});
    if(!theEvent) {
        return res.status(404).json({'error': 'Hold not found'});
    }
    
    const timeLeft = Math.max(0, Math.round((sale.expiresAt - new Date()) / 1000));
    

    return res.status(200).json(
        {'status': sale.status,
            'secondsLeft': timeLeft,
            'priceCents': sale.priceCents,
            'event':
            { _id: theEvent._id,
                title: theEvent.title,
                venue: theEvent.venue,
                date: theEvent.date
            }
        });

}

/**
 * POST /api/sales/:id/confirm: buys a held seat (the payment is pretend).
 * 1. If the hold's event was cancelled, the seat is given back and the answer is 410.
 * 2. One atomic update turns the sale 'confirmed', but only while it is still
 *    'held' and not past expiresAt, and stores a made-up payment reference.
 * 3. If that update changed nothing, the sale is read again to pick the error:
 *    404 not found, 409 already confirmed, otherwise 410 expired or released.
 */
const confirmSale = async function (req, res) {
    if (!ObjectId.isValid(req.params?.id)) {
        return res.status(404).json({'error': 'Hold not found.'});
    }

    const saleId = new ObjectId(req.params.id);
    const userId = new ObjectId(req.session.userId);
    const heldSale = await sales.findOne({
    '_id': saleId,
    'userId': userId,
    'status': 'held'
    });

if (heldSale) {
    const theEvent = await events.findOne({
        '_id': heldSale.eventId
    });
    if (!theEvent || theEvent.status !== 'on_sale') {
        await giveSeatBack(heldSale, 'released');
        return res.status(410).json({
            'error': 'This event has been cancelled.'
        });
    }
}
    const paymentRef = 'CATSH-' + Math.round(Math.random() * 1000000);
    const result = await sales.updateOne(
        {'_id': saleId, 'userId': userId, 'status': 'held', expiresAt: {'$gt': new Date()}},
        {'$set': {'status': 'confirmed', 'paymentRef': paymentRef, confirmedAt: new Date()}});

    if(result.modifiedCount === 1){
        return res.status(200).json({'paymentRef': paymentRef});
    }

    const sale = await sales.findOne({'_id': saleId, 'userId': userId});

    if (!sale) {
        return res.status(404).json({'error': 'Hold not found'});
    }

    if (sale.status === 'confirmed') {
        return res.status(409).json({'error': 'Already confirmed.'});
    }

    return res.status(410).json({'error': 'This hold has expired or was released.'})

}

/**
 * POST /api/sales/:id/release: the user gives a held seat back.
 * Releasing twice is fine (200 both times). A sale that is confirmed or
 * expired can't be released (409).
 */
const releaseHeldSeat = async function(req, res){
    if(!ObjectId.isValid(req.params.id)){
        return res.status(404).json({'error': 'Hold not found.'});
    }

    const saleId = new ObjectId(req.params.id);
    const userId = new ObjectId(req.session.userId);

    const sale = await sales.findOne({'_id':saleId, 'userId': userId});

    if(!sale){
        return res.status(404).json({'error': 'Hold not found.'});
    }

    const ok = await giveSeatBack(sale, 'released');

    if(ok){
        return res.status(200).json({'ok': true});
    }

    const freshSale = await sales.findOne({'_id':saleId, 'userId':userId});

    if(freshSale.status === 'released'){
        return res.status(200).json({'ok':true});
    }

    return res.status(409).json({'error': "This hold can no longer be released."})
}


/**
 * GET /api/my-tickets: the user's confirmed sales with each event's title,
 * date and status. All the events are fetched in one query and matched by id.
 * Tickets for cancelled events stay in the list (eventStatus 'cancelled');
 * title, date and eventStatus are null if the event was deleted.
 */
const getUserTickets = async function(req,res){
    const userId = new ObjectId(req.session.userId);
    const tickets = await sales.find({'userId':userId, 'status':'confirmed'}).toArray();

    const eventIds = tickets.map( ticket => new ObjectId(ticket.eventId));
    
    const ticketEvents = await events.find({_id: {'$in': eventIds}}).toArray();

    const eventsMap = new Map();
    ticketEvents.forEach( e => eventsMap.set(e._id.toString(), e));

    tickets.forEach(ticket => ticket.event = eventsMap.get(ticket.eventId.toString()) ?? null);

    const data = tickets.map(function (ticket) {
        const { paymentRef, priceCents} = ticket
        const saleId = ticket._id;
        const title = ticket.event?.title ?? null;
        const date = ticket.event?.date ?? null;
        const eventStatus = ticket?.event?.status ?? null;

        return {saleId, paymentRef, priceCents, title, date, eventStatus};
    });

    return res.status(200).json(data);
}




module.exports = {addSaleRoutes, startSweeper, sweepOnce}


