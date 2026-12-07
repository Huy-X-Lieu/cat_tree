/**
 * events.js: the public event routes. No login is needed.
 *
 * Routes:
 *   GET /api/events      -> 200 [event, ...]  every event on sale, soonest first
 *   GET /api/events/:id  -> 200 event; 404 when the id is invalid, unknown or cancelled
 *
 * Cancelled events are left out of both. Admins see them through /api/admin/events.
 */
const {ObjectId} = require('mongodb');
const {events} = require('./db');

/**
 * Adds the public event routes to the Express app.
 * @param {object} app - the Express app
 */
function addEventRoutes(app){
    app.get('/api/events', getUpcomingEvents);
    app.get('/api/events/:id', getEventById);

}

/** GET /api/events: every event with status 'on_sale', sorted by date (soonest first). */
const getUpcomingEvents = async function(req,res){
    const upcomingEvents =  await events
        .find({'status':'on_sale'})
        .sort({date: 1})
        .toArray();
    return res.status(200).json(upcomingEvents);
}

/**
 * GET /api/events/:id: one event on sale. A malformed id gets 404, not 400,
 * because to the visitor it is simply an event that doesn't exist.
 */
const getEventById = async function (req, res) {
  const id = req.params.id;

  if (!ObjectId.isValid(id)) {
    return res.status(404).json({ 'error': 'Event not found.' });
  }

  const event = await events.findOne({ '_id': new ObjectId(id), 'status': 'on_sale' });

  if (event === null) {
    return res.status(404).json({ 'error': 'Event not found.' });
  }

  res.json(event);
}


module.exports = {addEventRoutes}
