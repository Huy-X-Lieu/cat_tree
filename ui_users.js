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

