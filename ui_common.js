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

function showMessage(text){
    document.getElementById('message').innerText = text;
}

function getParam(name){
    return new URLSearchParams(window.location.search).get(name) ?? null
}


function formatMoney(cents){
    return '$' + (cents/100).toFixed(2);
}

function formatDate(d){
    return new Date(d).toLocaleString();
}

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

function addDiv(parent, className, text){
    const div = document.createElement('div');
    div.setAttribute('class', className);     // may hold several classes: 'tag tag_confirmed'
    if(text !== undefined){
        div.appendChild(document.createTextNode(text));
    }
    parent.appendChild(div);
    return div;
}

async function logout(){
    await callApi('/api/logout',{});
    window.location.href = '/home.html';
}

