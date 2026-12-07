/**
 * ui_users.js: the buttons on login.html and register.html.
 * Both pages read the #username and #password boxes.
 */

/**
 * login.html: the "Log in" button. Admins go to the Admin page,
 * everyone else to the home page. A failed login shows the server's message.
 */
async function login(){
    const username = document.getElementById('username').value;
    const password = document.getElementById('password').value;

    try{
        const result = await callApi('/api/login',{username, password});
        document.getElementById('message').style.display = 'none';
        if(result.role === 'admin'){
            window.location.href = '/admin.html';
        }else{
            window.location.href='/home.html';
        }
    }catch(err){
        document.getElementById('message').style.display = 'block';
        showMessage(err.message);
    }
}


/**
 * register.html: the "Create account" button. The server logs the new user
 * in right away, so on success it goes straight to the home page.
 */
async function register(){
    const username = document.getElementById('username').value;
    const password = document.getElementById('password').value;

    try{
        const result = await callApi('/api/register',{username, password});
        window.location.href = '/home.html';
    }catch(err){
        showMessage(err.message);
    }
}

