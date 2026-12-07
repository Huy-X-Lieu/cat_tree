/**
 * ui_sales.js: holding a seat (event.html), checkout with its countdown
 * (checkout.html?id=<saleId>) and the list of the user's tickets (tickets.html).
 */

// checkout.html remembers these between initCheckout() and the button clicks.
let countdownTimer = null;     // the setInterval timer of the countdown
let secondsLeft = 0;           // seconds until the hold runs out
let startSeconds = 0;          // seconds left when the page opened (the full red bar)
let saleEventId = null;        // the event of this sale, for the "Back to the event" link


/**
 * event.html: the "Hold a seat" button. On success it opens the checkout page
 * for the new hold. If the user already holds a seat for this event, it opens
 * that hold's checkout page instead.
 */
async function holdSeat(){
    const holdSeatButton = document.getElementById('hold_seat_btn');
    holdSeatButton.disabled = true;     // stops a second click while we wait

    try{
        const result = await callApi(`/api/events/${getParam('id')}/hold`, {});
        window.location.href = `/checkout.html?id=${result.saleId}`;
    }catch(err){
        // "You are already holding a seat." also sends that hold's saleId: go to it.
        if(err.data && err.data.saleId){
            window.location.href = `/checkout.html?id=${err.data.saleId}`;
            return;
        }
        showMessage(err.message);
        holdSeatButton.disabled = false;
    }
}


/**
 * checkout.html?id=<saleId>: shows the held seat. A 'held' sale gets the
 * "Confirm and pay" and "Release seat" buttons and the countdown; a sale that
 * is confirmed, released or expired shows only its status and a link.
 */
async function initCheckout(){
    await loadNav();
    const id = getParam('id');

    let sale;
    try{
        sale = await callApi(`/api/sales/${id}`);
    }catch(err){
        // Logged out, or no such hold (or someone else's): nothing to show.
        document.getElementById('checkout_header').innerText = 'Checkout';
        document.getElementById('checkout_subtitle').style.display = 'none';
        document.getElementById('checkout_panel').style.display = 'none';
        showMessage(err.message);
        return;
    }

    saleEventId = sale.event._id;

    document.getElementById('sale_title').innerText = sale.event.title;
    document.getElementById('sale_venue').innerText = sale.event.venue;
    document.getElementById('sale_date').innerText = formatDate(sale.event.date);
    document.getElementById('sale_price').innerText = formatMoney(sale.priceCents);

    const saleInfo = document.getElementById('sale_info');

    if(sale.status === 'held'){
        const confirmButton = document.createElement('button');
        confirmButton.id = 'confirm';
        confirmButton.classList.add('primary_btn');
        confirmButton.innerText = 'Confirm and pay';
        confirmButton.setAttribute('onclick', 'confirmSale()');

        const releaseButton = document.createElement('button');
        releaseButton.id = 'release';
        releaseButton.classList.add('secondary_btn');
        releaseButton.innerText = 'Release seat';
        releaseButton.setAttribute('onclick', 'releaseSale()');

        saleInfo.appendChild(confirmButton);
        saleInfo.appendChild(releaseButton);

        startCountdown(sale.secondsLeft);
    }else{
        // Not held any more: no buttons and no timer, only the status.
        document.getElementById('checkout_subtitle').style.display = 'none';
        document.getElementById('timer_box').style.display = 'none';

        const header = document.getElementById('checkout_header');
        const statusTag = document.createElement('span');
        const statusText = document.createElement('p');
        const link = document.createElement('a');


        statusTag.classList.add('tag');
        statusText.id = 'status_text';

        if(sale.status === 'confirmed'){
            header.innerText = 'Your ticket';
            statusTag.classList.add('tag_confirmed');
            statusTag.innerText = 'Confirmed';
            statusText.appendChild(document.createTextNode('This seat is yours. Find it any time in '));
            link.setAttribute('href', '/tickets.html');
            link.innerText = 'My tickets';
        }else if(sale.status === 'released'){
            header.innerText = 'Seat released';
            statusTag.innerText = 'Released';
            statusText.appendChild(document.createTextNode('You gave this seat back. '));
            link.setAttribute('href', `/event.html?id=${saleEventId}`);
            link.innerText = 'Back to the event';
        }else{
            header.innerText = 'Hold expired';
            statusTag.innerText = 'Expired';
            statusText.appendChild(document.createTextNode('Your hold expired. '));
            link.setAttribute('href', `/event.html?id=${saleEventId}`);
            link.innerText = 'Back to the event';
        }

        statusText.appendChild(link);
        saleInfo.appendChild(statusTag);
        saleInfo.appendChild(statusText);
    }
}

// Turns seconds into minutes:seconds, e.g. 274 -> "4:34" and 9 -> "0:09"
function formatSeconds(totalSeconds){
    const minutes = Math.floor(totalSeconds / 60);
    const seconds = totalSeconds % 60;
    if(seconds < 10){
        return minutes + ':0' + seconds;
    }
    return minutes + ':' + seconds;
}

/**
 * Counts down from the server's number (not from the computer's clock), once a second.
 * @param {number} seconds - secondsLeft from GET /api/sales/:id
 */
function startCountdown(seconds){
    secondsLeft = seconds;
    startSeconds = seconds;
    drawCountdown();

    // The hold can be past its time before the server's sweeper notices: then it's 0.
    if(secondsLeft <= 0){
        holdExpired();
        return;
    }

    countdownTimer = setInterval(function (){
        secondsLeft = secondsLeft - 1;
        drawCountdown();
        if(secondsLeft <= 0){
            holdExpired();
        }
    }, 1000);
}

// Shows the time left and makes the red bar shorter.
function drawCountdown(){
    document.getElementById('countdown').innerText = formatSeconds(secondsLeft);

    let percent = 0;
    if(startSeconds > 0){
        percent = secondsLeft / startSeconds * 100;
    }
    document.getElementById('timer_fill').style.width = percent + '%';
}

/**
 * Stops the countdown and turns the checkout off: greys out "Confirm and pay",
 * hides "Release seat" and shows message with a link back to the event.
 * The countdown is only to help the user: the server checks the time again on confirm.
 * @param {string} [message] - the text to show
 */
function holdExpired(message = 'Your hold expired.'){
    clearInterval(countdownTimer);
    secondsLeft = 0;
    drawCountdown();

    document.getElementById('checkout_header').innerText = 'Hold unavailable';
    document.getElementById('checkout_subtitle').style.display = 'none';
    document.getElementById('timer_box').classList.add('expired');
    document.getElementById('release').style.display = 'none';

    const confirmButton = document.getElementById('confirm');
    confirmButton.disabled = true;
    confirmButton.classList.add('disabled_btn');     // grey, so it looks off

    showMessage(message + ' ');
    const link = document.createElement('a');
    link.setAttribute('href', `/event.html?id=${saleEventId}`);
    link.innerText = 'Back to the event';
    document.getElementById('message').appendChild(link);
}

// Turns both checkout buttons on or off.
function setCheckoutButtons(enabled){
    document.getElementById('confirm').disabled = !enabled;
    document.getElementById('release').disabled = !enabled;
}

/**
 * checkout.html: the "Confirm and pay" button. Success or "already confirmed"
 * (409) goes to My tickets; an expired, released or cancelled hold (410) shows
 * the expired state; any other error turns the buttons back on.
 */
async function confirmSale(){
    setCheckoutButtons(false);      // stops a double click; the server is safe anyway

    try{
        await callApi(`/api/sales/${getParam('id')}/confirm`, {});
        window.location.href = '/tickets.html';
    }catch(err){
        if(err.status === 409){
            // Already confirmed (a double click, or a second tab): the ticket exists.
            window.location.href = '/tickets.html';
        }else if(err.status === 410){
            // The hold expired or was released.
            holdExpired(err.message);
        }else{
            showMessage(err.message);
            setCheckoutButtons(true);
        }
    }
}

/** checkout.html: the "Release seat" button. Gives the seat back and returns to the event. */
async function releaseSale(){
    setCheckoutButtons(false);

    try{
        await callApi(`/api/sales/${getParam('id')}/release`, {});
        window.location.href = `/event.html?id=${saleEventId}`;
    }catch(err){
        showMessage(err.message);
        setCheckoutButtons(true);
    }
}


/**
 * tickets.html: one card per confirmed ticket, with the price paid and the
 * payment reference. Tickets for cancelled events are marked "Event cancelled".
 */
async function initTickets(){
    const user = await loadNav();
    const ticketContainer = document.getElementById('tickets');

    if(!user.loggedIn){
        const loginMsg = document.createElement('p');
        loginMsg.classList.add('empty_msg');
        loginMsg.appendChild(document.createTextNode('Log in to see your tickets. '));

        const loginLink = document.createElement('a');
        loginLink.setAttribute('href', '/login.html');
        loginLink.innerText = 'Log in';
        loginMsg.appendChild(loginLink);

        ticketContainer.appendChild(loginMsg);
        return;
    }

    let data;
    try{
        data = await callApi('/api/my-tickets');
    }catch(err){
        showMessage(err.message);
        return;
    }

    if(data.length === 0){
        const noTicket = document.createElement('p');
        noTicket.classList.add('empty_msg');
        noTicket.appendChild(document.createTextNode('No tickets yet. '));

        const homeLink = document.createElement('a');
        homeLink.setAttribute('href', '/home.html');
        homeLink.innerText = 'Find an event';
        noTicket.appendChild(homeLink);

        ticketContainer.appendChild(noTicket);
        return;
    }

    for(let ticket of data){
        const card = document.createElement('div');
        card.classList.add('ticket_card');
        if(ticket.eventStatus === 'cancelled'){
            card.classList.add('ticket_cancelled');
        }

        // Left part: the event's title, its date and a tag
        const info = document.createElement('div');
        const title = document.createElement('span');
        const date = document.createElement('span');
        const tag = document.createElement('span');

        if(ticket.title === null){
            title.appendChild(document.createTextNode('Event not found'));
        }else{
            title.appendChild(document.createTextNode(ticket.title));
            date.appendChild(document.createTextNode(formatDate(ticket.date)));
        }
        title.classList.add('ticket_title');
        date.classList.add('ticket_date');

        tag.classList.add('tag');
        if(ticket.eventStatus === 'cancelled'){
            tag.classList.add('tag_cancelled');
            tag.appendChild(document.createTextNode('Event cancelled'));
        }else{
            tag.classList.add('tag_confirmed');
            tag.appendChild(document.createTextNode('Confirmed'));
        }

        info.classList.add('ticket_info');
        info.appendChild(title);
        info.appendChild(date);
        info.appendChild(tag);


        // Right part: what was paid and the payment reference
        const payment = document.createElement('div');
        const price = document.createElement('span');
        const paymentRef = document.createElement('span');

        price.appendChild(document.createTextNode('Paid ' + formatMoney(ticket.priceCents)));
        price.classList.add('ticket_price');

        paymentRef.appendChild(document.createTextNode(ticket.paymentRef));
        paymentRef.classList.add('ticket_ref');

        payment.classList.add('ticket_payment');
        payment.appendChild(price);
        payment.appendChild(paymentRef);


        card.appendChild(info);
        card.appendChild(payment);

        ticketContainer.appendChild(card);
    }
}
