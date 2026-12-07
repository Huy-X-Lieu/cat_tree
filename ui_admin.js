/**
 * ui_admin.js: the admin pages, admin.html (the events table) and
 * event_form.html (create or edit an event). The server checks the
 * admin role on every call; these pages only hide what a non-admin can't use.
 */

/**
 * admin.html: a table with one row per event, cancelled ones too.
 * Events on sale get "Edit" and "Cancel". Calling it again redraws the
 * table (cancelEvent does that). Non-admins see only an "Admins only" message.
 */
async function initAdmin(){
    await loadNav();
    const eventRows = document.getElementById('event_rows');
    eventRows.innerText = '';      // remove the old rows, so a redraw never shows a row twice

    let data;
    try{
        data = await callApi('/api/admin/events');
    }catch(err){
        // 401 (logged out) or 403 (not an admin): show no data at all
        document.getElementById('admin_table_box').style.display = 'none';
        document.getElementById('new_event').style.display = 'none';
        if(err.status === 401 || err.status === 403){
            showMessage('Admins only: log in with an admin account.');
        }else{
            showMessage(err.message);
        }
        return;
    }

    if(data.length === 0){
        const row = document.createElement('tr');
        const noEvent = document.createElement('td');
        noEvent.setAttribute('colspan', '5');
        noEvent.appendChild(document.createTextNode('No events yet.'));
        row.appendChild(noEvent);
        eventRows.appendChild(row);
        return;
    }


    for(let eInfo of data){
        const row = document.createElement('tr');
        if(eInfo.status === 'cancelled'){
            row.classList.add('cancelled_row');
        }

        const title = document.createElement('td');
        const date = document.createElement('td');
        const status = document.createElement('td');
        const seats = document.createElement('td');
        const actions = document.createElement('td');


        title.appendChild(document.createTextNode(eInfo.title));
        title.classList.add('title_col');

        date.appendChild(document.createTextNode(formatDate(eInfo.date)));


        const statusTag = document.createElement('span');
        statusTag.classList.add('tag');
        if(eInfo.status === 'cancelled'){
            statusTag.classList.add('tag_cancelled');
            statusTag.appendChild(document.createTextNode('Cancelled'));
        }else{
            statusTag.appendChild(document.createTextNode('On sale'));
        }
        status.appendChild(statusTag);


        // seats left / all seats. Red when an event on sale is sold out.
        seats.appendChild(document.createTextNode(eInfo.seatsLeft + ' / ' + eInfo.capacity));
        seats.classList.add('seats_col');
        if(eInfo.status === 'on_sale' && eInfo.seatsLeft === 0){
            seats.classList.add('sold_out');
        }


        // Edit and Cancel, only for events on sale
        actions.classList.add('actions_col');
        if(eInfo.status === 'on_sale'){
            const editLink = document.createElement('a');
            editLink.setAttribute('href', `/event_form.html?id=${eInfo._id}`);
            editLink.innerText = 'Edit';

            // Pass only the id: a title with a quote in it would break the onclick text.
            const cancelButton = document.createElement('input');
            cancelButton.setAttribute('type', 'button');
            cancelButton.setAttribute('value', 'Cancel');
            cancelButton.classList.add('danger_btn');
            cancelButton.setAttribute('onclick', `cancelEvent('${eInfo._id}')`);

            actions.appendChild(editLink);
            actions.appendChild(cancelButton);
        }


        row.appendChild(title);
        row.appendChild(date);
        row.appendChild(status);
        row.appendChild(seats);
        row.appendChild(actions);

        eventRows.appendChild(row);
    }
}

/**
 * admin.html: the "Cancel" button of one row. Asks the admin to confirm,
 * cancels the event, then redraws the table.
 * @param {string} id - the event's _id
 */
async function cancelEvent(id){
    if(!window.confirm('Cancel this event? Existing tickets will not be refunded.')){
        return;
    }
    try{
        await callApi(`/api/admin/events/${id}/cancel`, {});
        showMessage('');
        await initAdmin();      // redraw the events table
    }catch(err){
        showMessage(err.message);
    }
}


/**
 * event_form.html: no ?id= means a new event; ?id= means edit that event.
 * When editing, the form is filled from /api/admin/events and the seats box
 * is hidden, because capacity can't change after an event is created.
 */
async function initEventForm(){
    const user = await loadNav();
    const id = getParam('id');

    if(user.role !== 'admin'){
        document.getElementById('event_form').style.display = 'none';
        showMessage('Admins only: log in with an admin account.');
        return;
    }

    if(id === null){
        return;         // a new event: the form stays empty
    }

    document.getElementById('form_header').innerText = 'Edit event';
    document.getElementById('capacity_field').style.display = 'none';   // seats can't change in v1

    // fetch all events
    let data;
    try{
        data = await callApi('/api/admin/events');
    }catch(err){
        document.getElementById('event_form').style.display = 'none';
        showMessage(err.message);
        return;
    }

    // Look for the event with this id from the received events.
    let theEvent = null;
    for(let eInfo of data){
        if(eInfo._id === id){
            theEvent = eInfo;
        }
    }

    // Admin can edit the event if and only if the event exists and is "on_sale"
    if(theEvent === null || theEvent.status !== 'on_sale'){
        document.getElementById('event_form').style.display = 'none';
        showMessage('Event not found. Only events on sale can be edited.');
        return;
    }

    document.getElementById('title').value = theEvent.title;
    document.getElementById('description').value = theEvent.description;
    document.getElementById('venue').value = theEvent.venue;
    document.getElementById('price').value = (theEvent.priceCents / 100).toFixed(2);

    // The date box needs local time written as YYYY-MM-DDTHH:mm.
    // toISOString() always writes UTC, so first shift the time by the
    // timezone offset; then the UTC digits it writes are the local time.
    const d = new Date(theEvent.date);
    const offsetMs = d.getTimezoneOffset() * 60 * 1000;
    document.getElementById('date').value =
        new Date(d.getTime() - offsetMs).toISOString().slice(0, 16);
}

/**
 * event_form.html: the "Save event" button. Checks the easy mistakes first,
 * then sends POST (new event, with capacity) or PUT (edit) and goes back to
 * admin.html. The server checks every field again.
 */
async function saveEvent(){
    const id = getParam('id');
    const dateValue = document.getElementById('date').value;
    const priceValue = document.getElementById('price').value;
    const capacityValue = document.getElementById('capacity').value;

    // Check the easy mistakes here, so the admin gets a clear message.
    if(dateValue === ''){
        showMessage('Pick a date.');
        return;
    }
    if(new Date(dateValue) < new Date()){
        showMessage('Pick a date in the future.');
        return;
    }
    // A number box gives '' when it's empty or holds something that isn't a number.
    if(priceValue === ''){
        showMessage('Enter a price.');
        return;
    }
    if(id === null && capacityValue === ''){
        showMessage('Enter the number of seats.');
        return;
    }

    const body = {
        'title': document.getElementById('title').value,
        'description': document.getElementById('description').value,
        'venue': document.getElementById('venue').value,
        'date': new Date(dateValue).toISOString(),
        'price': priceValue
    };

    const saveButton = document.getElementById('save');
    saveButton.disabled = true;     // a double click must not create the event twice

    try{
        if(id === null){
            body.capacity = capacityValue;
            await callApi('/api/admin/events', body);                 // new event: POST
        }else{
            await callApi(`/api/admin/events/${id}`, body, 'PUT');    // edit: PUT
        }
        window.location.href = '/admin.html';
    }catch(err){
        showMessage(err.message);
        saveButton.disabled = false;
    }
}
