/**
 * seed.js: fills an empty database with demo accounts and events.
 * server.js and reset.js call seedIfEmpty(); this file is not run on its own.
 */
const {users, events} = require ('./db');
const crypto = require('crypto');
const {hashPassword} = require('./users');

// The demo accounts: 3 admins (admin, carol, will) and 17 regular users.
// Every password is the username + "12345".
const demoUsers = [
    { username: "admin",  password: "admin12345",  role: "admin" },
    { username: "alice",  password: "alice12345",  role: "user" },
    { username: "bob",    password: "bob12345",    role: "user" },
    { username: "carol",  password: "carol12345",  role: "admin" },
    { username: "dave",   password: "dave12345",   role: "user" },
    { username: "eve",    password: "eve12345",    role: "user" },
    { username: "frank",  password: "frank12345",  role: "user" },
    { username: "grace",  password: "grace12345",  role: "user" },
    { username: "heidi",  password: "heidi12345",  role: "user" },
    { username: "ivan",   password: "ivan12345",   role: "user" },
    { username: "judy",   password: "judy12345",   role: "user" },
    { username: "will",   password: "will12345",   role: "admin" },
    { username: "niaj",   password: "niaj12345",   role: "user" },
    { username: "olivia", password: "olivia12345", role: "user" },
    { username: "peggy",  password: "peggy12345",  role: "user" },
    { username: "rupert", password: "rupert12345", role: "user" },
    { username: "sybil",  password: "sybil12345",  role: "user" },
    { username: "trent",  password: "trent12345",  role: "user" },
    { username: "victor", password: "victor12345", role: "user" },
    { username: "walter", password: "walter12345", role: "user" },
];


/**
 * Inserts the demo accounts, each with its own random salt and hashed password.
 * @returns {Promise<void>}
 */
async function seedDemoUsers(){
    // Hash user passwords before inserting accounts into the database
    const userList = demoUsers.map(({username, password,role}) => {
        const salt = crypto.randomBytes(16).toString('hex');
        const hashedPassword = hashPassword(username, password, salt);
        
        return {username, hashedPassword, salt, role,createdAt: new Date()};
    });

    await users.insertMany(userList);
}

/**
 * Inserts three demo events, 7, 8 and 9 days from now, created by "admin".
 * The third has only 1 seat, for testing the last-seat race.
 * Run it after seedDemoUsers, because it looks up the admin account.
 * @returns {Promise<void>}
 */
async function seedDemoEvents(){
    const admin = await users.findOne({'username': 'admin'});
    const adminId = admin._id;
    const DAY_MS = 24 * 60 * 60 * 1000;
    const aWeekFromNow = Date.now() + 7 * DAY_MS;

    const demoEvents = [
        {
            'title': 'Wildcats vs. Sun Devils Watch Party',
            'description': 'Big screen, free popcorn, and the loudest crowd in Tucson.',
            'venue': 'Student Union Grand Ballroom',
            'date': new Date(aWeekFromNow),
            'capacity': 50,
            'seatsLeft': 50,
            'priceCents': 1500,
            'status': 'on_sale',
            'createdBy': adminId,
            'createdAt': new Date()
        },
        {
            'title': 'Wilbur\'s Winter Concert',
            'description': 'The UA Pride of Arizona band plays holiday favorites.',
            'venue': 'Centennial Hall',
            'date': new Date(aWeekFromNow + 1 * DAY_MS),
            'capacity': 20,
            'seatsLeft': 20,
            'priceCents': 2500,
            'status': 'on_sale',
            'createdBy': adminId,
            'createdAt': new Date()
        },
        {
            // The race-test event: only 1 seat, so alice and bob can fight over it.
            'title': 'Front-Row Seat: Wildcats Basketball',
            'description': 'One courtside seat. First to hold it wins.',
            'venue': 'McKale Center',
            'date': new Date(aWeekFromNow + 2 * DAY_MS),
            'capacity': 1,
            'seatsLeft': 1,
            'priceCents': 9900,
            'status': 'on_sale',
            'createdBy': adminId,
            'createdAt': new Date()
        }
    ]

    await events.insertMany(demoEvents);
}


/**
 * Makes sure the unique index on username exists, then adds the demo data,
 * but only when there are no users and no events yet. An existing database
 * is never changed.
 * @returns {Promise<void>}
 */
async function seedIfEmpty(){
    //Configure the user collection to allow only unique documents
    //No multiple accounts can have the same username
    await users.createIndex({username:1}, {unique:true});

    const anyUser = await users.findOne({});
    const anyEvent = await events.findOne({});

    if (anyUser === null && anyEvent === null){
        await seedDemoUsers();
        await seedDemoEvents();
        console.log('Seed demo data');
    }
}

module.exports = {seedIfEmpty}
