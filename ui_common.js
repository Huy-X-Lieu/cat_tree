/**
 * ui_common.js: helpers that every page loads before its own script.
 * The pages expect an element with id "nav" (for loadNav) and one with
 * id "message" (for showMessage).
 */

/**
 * Calls the JSON API and returns the answer.
 * @param {string} url - e.g. '/api/events'
 * @param {object} [body] - sent as JSON; with a body the default method is POST
 * @param {string} [method] - 'GET', 'POST', 'PUT', ...; default GET without a body, POST with one
 * @returns {Promise<object>} the parsed JSON answer
 * @throws {Error} when the status isn't 2xx. err.message is the server's error text,
 *   err.status the HTTP status, and err.data the whole JSON answer
 */
async function callApi(url,body,method){
    if(method === undefined){
        method = (body === undefined) ? 'GET': 'POST';
    }
    let options = {'method' : method};

    if(body !== undefined) {
        options = {
            'method': method,
            'body' : JSON.stringify(body),
            'headers' : {'Content-Type' : 'application/json'},
        };
    }

    let response = await fetch(url, options);
    let data = null;
    try{
        data = await response.json();
    }catch(err){
        data = {'error': `The server did not answer with JSON (status ${response.status}).`}
    }
    if(!response.ok){
        const error = new Error(data.error);
        error.status = response.status;
        error.data = data;
        throw error;
    }
    
    return data;
}

/** Shows text in the page's #message element; '' clears it. */
function showMessage(text){
    document.getElementById('message').innerText = text;
}

/**
 * Reads one value from the page address, e.g. getParam('id') on /event.html?id=abc gives 'abc'.
 * @returns {string|null} the value, or null if it isn't there
 */
function getParam(name){
    return new URLSearchParams(window.location.search).get(name) ?? null
}


/** Turns cents into dollars for display, e.g. 1500 -> "$15.00". */
function formatMoney(cents){
    return '$' + (cents/100).toFixed(2);
}

/** Shows a date from the API (an ISO string) in the visitor's local date and time. */
function formatDate(d){
    return new Date(d).toLocaleString();
}

/**
 * Draws the top navigation bar in #nav. Logged-out visitors get "Log in" and
 * "Register"; logged-in users get "My tickets" and "Log out"; admins also get "Admin".
 * @returns {Promise<object>} the /api/me answer ({ok, loggedIn, username?, role?}),
 *   so the page can use it without asking the server again
 */
async function loadNav(){
    let userInfo = await callApi('/api/me');

    let nav = document.getElementById('nav');
    nav.innerText = '';     // start empty, so calling loadNav() twice never shows the links twice

    addLink(nav, 'CatTree', '/home.html').classList.add('logo');
    addLink(nav, 'Events', '/home.html');
    if((!userInfo.ok || userInfo.loggedIn === false)){

        addLink(nav, 'Log in', '/login.html');
        addLink(nav, 'Register', '/register.html');
    }else{
        addLink(nav, 'My tickets', '/tickets.html');
    
        if(userInfo.role === 'admin'){
            addLink(nav, 'Admin', '/admin.html');
        }
    
        const logout = addLink(nav, 'Log out', '#');
        logout.setAttribute('onclick', 'logout()');

    }

    return userInfo;
}

/**
 * Adds one link to the nav bar. The link to the current page gets the "active" class.
 * @param {HTMLElement} nav - the nav element
 * @param {string} text - the link text
 * @param {string} href - where it goes
 * @returns {HTMLAnchorElement} the new link
 */
function addLink(nav, text, href){
    const a = document.createElement('a');
    a.setAttribute('href', href);
    a.appendChild(document.createTextNode(text));

    // Make the link of the page we are on bold. The address '/' is the home page too.
    let page = window.location.pathname;
    if(page === '/'){
        page = '/home.html';
    }
    if(href === page && text !== 'CatTree'){
        a.classList.add('active');
    }
    nav.appendChild(a);
    nav.appendChild(document.createTextNode(' '));
    return a;
}

/**
 * Adds a <div> to parent.
 * @param {HTMLElement} parent
 * @param {string} className - one or more classes, separated by spaces
 * @param {string} [text] - text to put inside
 * @returns {HTMLDivElement} the new div
 */
function addDiv(parent, className, text){
    const div = document.createElement('div');
    div.setAttribute('class', className);     // may hold several classes: 'tag tag_confirmed'
    if(text !== undefined){
        div.appendChild(document.createTextNode(text));
    }
    parent.appendChild(div);
    return div;
}

/** The nav bar's "Log out" link: ends the session and goes to the home page. */
async function logout(){
    await callApi('/api/logout',{});
    window.location.href = '/home.html';
}

