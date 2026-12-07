/**
 * users.js: accounts, login sessions and the access checks.
 *
 * Routes:
 *   POST /api/register  {username, password} -> 201 {ok, username, role}; 400 bad input; 409 name taken
 *   POST /api/login     {username, password} -> 200 {ok, username, role}; 400 missing; 401 wrong
 *   GET  /api/me                             -> 200 {ok, loggedIn, username?, role?}
 *   POST /api/logout                         -> 200 {ok: true}; 500 if the session can't be removed
 *
 * Also exports the middleware requireLogin and requireAdmin, which the
 * admin and sales routes put in front of their handlers.
 */
const crypto = require('crypto');
const {users} = require('./db');


/**
 * Hashes a password with SHA-256. The username and a random salt are mixed in,
 * so two users with the same password get different hashes.
 * @param {string} username
 * @param {string} password - the plain-text password
 * @param {string} salt - 32 hex characters, stored with the user
 * @returns {string} the hash as 64 hex characters
 */
function hashPassword(username, password, salt){
    return crypto.createHash('sha256')
        .update(username)
        .update(password)
        .update(salt)
        .digest('hex');
}


/**
 * Middleware: lets the request through only when someone is logged in.
 * Otherwise it answers 401 {error}.
 */
function requireLogin(req, res, next){
    if (!req.session.userId){
        return res.status(401).json({'error':'Please log in first.'});
    }
    next();
}

/**
 * Middleware: lets the request through only when the logged-in user is an admin.
 * Otherwise it answers 403 {error}. Put requireLogin in front of it.
 */
function requireAdmin (req,res,next){
    if(req.session.role !== 'admin'){
        return res.status(403).json({'error':'Admins only.'});
    }
    next();
}

/**
 * Reads the username and password from the request body.
 * @param {object} req - the Express request
 * @returns {{username?: string, password?: string}} both fields when both are
 *   non-empty strings, otherwise an empty object
 */
function readCredentials(req){
    const username = req.body?.username;
    const password = req.body?.password;
    //Check if username and password are null/undefined
    if(!username || !password)
        return {};

    //Check if the types of username and password are strings
    //to avoid NoSQL injection
    if(typeof username !== 'string' || typeof password !== 'string')
        return {};

    //valid
    return {username, password};
}

/**
 * Replaces the session with a new one that has a new id (a Promise wrapper
 * around express-session's callback). This stops session fixation: an id
 * someone had before logging in is useless afterwards.
 * @param {object} req - the Express request
 * @returns {Promise<void>}
 */
function regenerateSession(req){
    return new Promise((resolve, reject) => {
        req.session.regenerate(err => err ? reject(err) : resolve());
    });
}
    

/**
 * Logs a user in: makes a new session and stores their id, username and role in it.
 * Called by login and register, after the password check passes.
 * @param {object} req - the Express request
 * @param {object} user - the user document from the users collection
 * @returns {Promise<void>}
 */
async function startUserSession(req,user) {
    await regenerateSession(req);

    req.session.userId = user._id.toString();
    req.session.username = user.username;
    req.session.role = user.role;

}

/**
 * Adds the account routes (see the top of this file) to the Express app.
 * @param {object} app - the Express app
 */
function addUserRoutes(app){
    app.post('/api/register', processRegistrationRequest);
    app.post('/api/login', processLogin);
    app.get('/api/me', getAccountInfo);
    app.post('/api/logout', processLogout);
}

/**
 * POST /api/register: creates a regular user and logs them in.
 * Rules: the username starts with a letter, has 3-20 letters, digits or "_";
 * the password has 8-128 characters. New accounts are always role 'user'.
 * The unique index on username turns a duplicate into error 11000 -> 409.
 */
const processRegistrationRequest = async function(req, res){
    const {username, password} = readCredentials(req);
    const usernamePattern = /^[A-Za-z][A-Za-z0-9_]{2,19}$/

    if (!username || !password){
        return res.status(400).json({'error':'Username and password are required.'})
    }

    if(!usernamePattern.test(username)){
        return res.status(400).json({'error':'Username can only contain letters A-Z, a-z, digits 0-9 and underscore "_".' +
                ' The first character must be a letter. Username must be between 3 and 20 characters long.'});
    }

    if(password.length < 8 || password.length > 128){
        return res.status(400).json({'error': 'Invalid password. Password must be between 8 and 128 characters long.'});
    }


    const salt = crypto.randomBytes(16).toString('hex');
    const hashedPassword = hashPassword(username, password, salt);
    const newUser = {username, hashedPassword,salt, role:'user',createdAt: new Date()};
    let result ;
    try{
        result = await users.insertOne(newUser);
    }catch(err){
        if(err.code === 11000){
            return res.status(409).json({'error':'This username already exists. Please choose another username.'});
        }
        throw err;
    }

    newUser._id = result.insertedId;
    await startUserSession(req, newUser);

    return res.status(201).json({'ok': true,
                                'username': newUser.username,
                                'role': newUser.role});
}

/**
 * POST /api/login: checks the password and starts a session.
 * A wrong username and a wrong password give the same 401 message,
 * so the answer doesn't tell which usernames exist.
 */
const processLogin = async function (req,res){
    const {username, password}  = readCredentials(req);

    if(!username || !password){
        return res.status(400).json({'error':'Username and password are required.'});
    }

    let user = await users.findOne({'username': username});

    // check if there is an account with the given username in the database.
    if (user === null){
        return res.status(401).json({'error': 'Incorrect username or password.'});
    }

    const hashedLoginPassword = hashPassword(username, password, user.salt);
    if(hashedLoginPassword !== user.hashedPassword){
        return res.status(401).json({'error': 'Incorrect username or password.'});
    }


    // Logged in: remove the old session id and generate a new one.
    await startUserSession(req, user);
    return res.status(200).json({'ok':true,
                                'username':user.username,
                                'role':user.role});
}

/**
 * POST /api/logout: deletes the session on the server and clears the cookie.
 */
const processLogout = function (req, res){
    req.session.destroy((err) => {
        if (err) {
            console.error('An error happened while removing an account session.', err.message);
            return res.status(500).json({'ok':false,
                                    'error': 'Something went wrong on our end. Please try again.'});
        }
        res.clearCookie('connect.sid');
        return res.status(200).json({'ok': true});
    });
}

/**
 * GET /api/me: tells the page who is logged in. It always answers 200;
 * loggedIn is false when there is no session, so the nav bar can show
 * "Log in" instead of an error.
 */
const getAccountInfo = function (req,res){
    if(req.session.userId === null || req.session.userId === undefined){
        return res.status(200).json({'ok': false,
                                    'loggedIn': false,
                                    'error': 'Could not identify your account'});
    }
    return res.status(200).json({'ok': true,
                                'loggedIn': true,
                                'username': req.session.username,
                                'role': req.session.role});
}
                                




module.exports = {hashPassword, addUserRoutes, requireLogin, requireAdmin}
