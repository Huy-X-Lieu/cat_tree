/**
 * ui_events.js: the pages that show events to visitors (home.html and event.html).
 */

/**
 * home.html: draws one card per event on sale in #events. Each card shows the
 * date, title, venue and time, price and seats left, and links to its event page.
 */
async function initHome(){
    await loadNav();
    const eventContainer = document.getElementById('events');
    let data;
    try {
        data = await callApi('/api/events');
    }catch (err) {
        showMessage(err.message);
        return;
    }

    if(data.length === 0) {
        const noEvent = document.createElement('h2');
        noEvent.classList.add('no_event_msg')
        noEvent.appendChild(document.createTextNode('No events yet.'));
        eventContainer.appendChild(noEvent)
        return;
    }



    for(let eInfo of data){
        const eDate = new Date(eInfo.date)
        const card = document.createElement('a');
        card.setAttribute('href', `/event.html?id=${eInfo._id}`);
        card.classList.add('event_card');

        const info = document.createElement('div');
        const name = document.createElement('span');
        const locationAndTime = document.createElement('span');

        name.appendChild(document.createTextNode(eInfo.title))
        name.classList.add('event_name');

        locationAndTime.appendChild(document.createTextNode(
            eInfo.venue + " "
            + eDate.toLocaleString("en-US", {hour: 'numeric', minute: '2-digit', hour12: true})
        ));
        locationAndTime.classList.add('event_loc_time');

        info.classList.add('event_info');
        info.appendChild(name);
        info.appendChild(locationAndTime);


        const date = document.createElement('div');
        const dayInMonth = document.createElement('span');
        const dayInWeek = document.createElement('span');
        const month = document.createElement('span');


        dayInMonth.appendChild(document.createTextNode(eDate.toLocaleString("en-US", {day: "numeric"})));
        dayInWeek.appendChild(document.createTextNode(eDate.toLocaleString("en-US", {weekday: "short"})));
        month.appendChild(document.createTextNode(eDate.toLocaleString("en-US", {month: "short"})));

        dayInMonth.classList.add('day_in_month');

        date.classList.add('event_date');
        date.appendChild(dayInWeek);
        date.appendChild(dayInMonth);
        date.appendChild(month);


        const price = document.createElement('div');
        price.classList.add('event_price');
        price.appendChild(document.createTextNode(formatMoney(eInfo.priceCents)));


        const seatsLeft = document.createElement('div');
        seatsLeft.classList.add('event_seat');
        if(eInfo.seatsLeft === 0){
            seatsLeft.classList.add('no_seat');
        }

        let seats
        if(eInfo.seatsLeft === 0){
            seats = 'Sold out';
        }else if(eInfo.seatsLeft === 1){
            seats = 'Last seat';
        }else{
            seats = eInfo.seatsLeft + ' seats left';
        }

        if(eInfo.seatsLeft === 1){
            // The design marks the last seat with a red tag.
            const tag = document.createElement('span');
            tag.setAttribute('class', 'tag last_seat_tag');
            tag.appendChild(document.createTextNode(seats));
            seatsLeft.appendChild(tag);
        }else{
            seatsLeft.appendChild(document.createTextNode(seats));
        }

        card.appendChild(date);
        card.appendChild(info);
        card.appendChild(price);
        card.appendChild(seatsLeft);

        eventContainer.appendChild(card);
    }
}

/**
 * event.html?id=...: fills in the event's details and the seats-left bar.
 * Logged-in users get a "Hold a seat" button while seats are left (holdSeat
 * is in ui_sales.js); logged-out visitors get a "Log in to hold a seat" link.
 */
async function initEvent(){
    const user = await loadNav();
    const id = getParam('id')

    let theEvent;
    try{
        theEvent = await callApi(`/api/events/${id}`);
    }
    catch (err){
        document.getElementById('event_info_detail').style.display = 'none';
        showMessage(err.message);
        return;
    }
    const date = new Date(theEvent.date);
    let seats
    if(theEvent.seatsLeft === 0){
        seats = 'Sold out';
    }else if(theEvent.seatsLeft === 1){
        seats = 'Last seat';
    }else{
        seats = theEvent.seatsLeft + " of " + theEvent.capacity + ' seats left';
    }


    document.getElementById('event_name').innerText = theEvent.title;
    document.getElementById('event_time').innerText =
        date.toLocaleString("en-US", {
            weekday: 'long',
            month: "long",
            day: "numeric",
            year: "numeric",
            hour: "numeric",
            minute: "2-digit"
        });
    document.getElementById('event_location').innerText = theEvent.venue;
    document.getElementById('event_description').innerText = theEvent.description;
    document.getElementById('event_price').innerText = formatMoney(theEvent.priceCents);
    document.getElementById('seats_left').innerText = seats

    // The bar shows how many seats are still free.
    const fill = document.getElementById('seat_bar_fill');
    fill.style.width = Math.round(theEvent.seatsLeft / theEvent.capacity * 100) + '%';

    if(user.loggedIn && theEvent.seatsLeft > 0){
        const event_seat = document.getElementById('event_seat');

        const holdSeatButton =  document.createElement('button');
        holdSeatButton.id = 'hold_seat_btn';
        holdSeatButton.classList.add('primary_btn');
        holdSeatButton.innerText = 'Hold a seat';
        holdSeatButton.setAttribute('onclick', 'holdSeat()');

        const note = document.createElement('p');
        note.id = 'note';
        note.innerText = 'We keep the seat for 5 minutes while you confirm. Nobody else can take it.';

        event_seat.appendChild(holdSeatButton);
        event_seat.appendChild(note);
    }else if(!user.loggedIn){
        const event_seat = document.getElementById('event_seat');

        const loginLink = document.createElement('a');
        loginLink.id = 'login_link';
        loginLink.setAttribute('href', '/login.html');
        loginLink.innerText = 'Log in to hold a seat';

        event_seat.appendChild(loginLink);
    }


}


