/**
 * admin.js: the routes admins use to manage events.
 * Every route needs a logged-in admin (401 when logged out, 403 for regular users).
 *
 * Routes:
 *   GET  /api/admin/events             -> 200 [event, ...]  all events, cancelled ones too
 *   POST /api/admin/events             {title, description, venue, date, price, capacity}
 *                                      -> 200 {eventId}; 400 invalid input
 *   PUT  /api/admin/events/:id         {title, description, venue, date, price}
 *                                      -> 200 {ok}; 400 invalid; 404 unknown or cancelled
 *   POST /api/admin/events/:id/cancel  -> 200 {ok}; 404 unknown
 *
 * price is in dollars (e.g. "12.50") and is stored as whole cents in priceCents.
 * capacity is set only when the event is created; editing can't change it.
 */
const {ObjectId} = require('mongodb');
const {requireLogin, requireAdmin} = require('./users');
const {events} = require('./db');

/**
 * Turns a form value into a number, strictly.
 * @param {*} value - a value from the request body
 * @returns {number} the number, or NaN when the value isn't a number or a non-empty string
 *
 * Number('') and Number(null) are 0, and Number(true) is 1, so only a real number
 * or a non-empty string counts. Anything else becomes NaN and fails the checks below.
 */
const readNumber = function(value){
    if(typeof value === 'number')
        return value;
    if(typeof value === 'string' && value.trim() !== '')
        return Number(value);
    return NaN;
}

// The 400 message for any invalid field from readEventInfo.
const EVENT_RULES = 'Please fill in the title, description and venue, pick a date in the future, '
    + 'and enter a price of 0 or more.';

/**
 * Reads and checks the event fields that both create and edit use.
 * Title, description and venue must not be blank, the date must be in the
 * future and the price must be 0 or more. Capacity is checked separately
 * by addNewEvent, because only a new event has one.
 * @param {object} req - the Express request
 * @returns {{title, description, venue, date: Date, priceCents: number}|null}
 *   the clean fields, or null if any field is invalid
 */
const readEventInfo = function(req){
    const title = String(req.body?.title || '').trim();
    const description = String(req.body?.description || '').trim();
    const venue = String(req.body?.venue || '').trim();
    const date = new Date(req.body?.date);

    const price = readNumber(req.body?.price);
    let priceCents;

    if(title.length === 0){
        return null;
    }

    if(description.length === 0){
        return null;
    }

    if(venue.length === 0){
        return null;
    }

    if(isNaN(date.getTime()) || date < new Date())
        return null;

    if(!Number.isFinite(price) || price < 0)
        return null;

    priceCents = Math.round(price * 100);
    
    return {title, description, venue, date, priceCents};
}



/**
 * Adds the admin routes to the Express app, each behind requireLogin and requireAdmin.
 * @param {object} app - the Express app
 */
function addAdminRoutes(app){
    app.get('/api/admin/events', requireLogin, requireAdmin, getAllEvents)
    app.post('/api/admin/events', requireLogin, requireAdmin, addNewEvent);
    app.put('/api/admin/events/:id', requireLogin, requireAdmin, updateEvent);
    app.post('/api/admin/events/:id/cancel', requireLogin, requireAdmin, cancelEvent);
}

/** GET /api/admin/events: every event, whatever its status, sorted by date. */
const getAllEvents = async function(req,res){
    const upcomingEvents = await events.find({})
                                    .sort({date: 1})
                                    .toArray();
    return res.status(200).json(upcomingEvents);
}

/**
 * POST /api/admin/events: creates an event on sale. capacity must be a whole
 * number from 1 to 1000; seatsLeft starts equal to it. The event remembers
 * which admin created it.
 */
const addNewEvent = async function(req,res){
    const info = readEventInfo(req);
    const capacity = readNumber(req.body?.capacity);
    if(!info)
        return res.status(400).json({'error': EVENT_RULES});
    if(!Number.isInteger(capacity) || capacity < 1 || capacity > 1000)
        return res.status(400).json({'error': 'Seats must be a whole number from 1 to 1000.'});

    const {title, description, venue, date, priceCents } = info;

   
    const adminId = new ObjectId(req.session.userId);
    const createdAt = new Date();

    const result = await events.insertOne({title, description, venue,
                                         date, capacity, 'seatsLeft': capacity,
                                         priceCents, 'status': 'on_sale', 'createdBy': adminId,
                                         createdAt});

    return res.status(200).json({'eventId': result.insertedId});
}

/**
 * PUT /api/admin/events/:id: replaces the title, description, venue, date and
 * price of an event on sale. Cancelled events can't be edited (404).
 * capacity and seatsLeft are never changed here.
 */
const updateEvent = async function(req,res) {
    if (!ObjectId.isValid(req.params?.id)) {
        return res.status(400).json({'error': 'Invalid eventId'});
    }

    const info = readEventInfo(req);
    if(!info)
        return res.status(400).json({'error': EVENT_RULES});

    const result = await events.updateOne({'_id': new ObjectId(req.params.id), 'status':'on_sale'}, {'$set': info});

    if(result.matchedCount !== 1)
        return res.status(404).json({'error':'Event not found'})

    return res.status(200).json({'ok': true});

}

/**
 * POST /api/admin/events/:id/cancel: marks the event 'cancelled'. It disappears
 * from the public list and nobody can hold a seat or confirm a hold for it.
 * Confirmed tickets are not refunded, and existing holds are given back only
 * when their owner tries to confirm or when they expire.
 */
const cancelEvent = async function(req,res) {
    if(!ObjectId.isValid(req.params?.id)){
        return res.status(404).json({'error':'Invalid EventId'});
    }

    const result = await events.updateOne({'_id': new ObjectId(req.params.id)}, {'$set':{'status':'cancelled'}});

    if(result.matchedCount === 0)
        return res.status(404).json({'error': 'Event not found'});

    return res.status(200).json({'ok': true});
}



module.exports = {addAdminRoutes}
