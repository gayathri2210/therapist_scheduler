document.addEventListener('DOMContentLoaded', () => {
    // Shared utility functions
    const showNotification = (message, type = 'success', elementId = 'notification') => {
        const notification = document.getElementById(elementId);
        if (!notification) return;
        notification.innerHTML = `<i class="fas ${type === 'success' ? 'fa-check-circle' : 'fa-exclamation-circle'}"></i> ${message}`;
        notification.className = `notification ${type}`;
        notification.style.display = 'block';
        setTimeout(() => notification.style.display = 'none', 5000);
    };

    const getTodayString = () => new Date().toISOString().split('T')[0];

    // --- Tab Switching Logic ---
    const setupTabs = (viewSelector) => {
        const view = document.querySelector(viewSelector);
        if (!view) return;
        const tabButtons = view.querySelectorAll('.tab-button');
        const tabContents = view.querySelectorAll('.tab-content');

        tabButtons.forEach(button => {
            button.addEventListener('click', () => {
                const tab = button.dataset.tab;
                tabButtons.forEach(btn => btn.classList.remove('active'));
                tabContents.forEach(content => content.classList.remove('active'));
                button.classList.add('active');
                document.getElementById(tab)?.classList.add('active');
                // Auto-refresh content when switching tabs
                if (tab === 'calendar') renderCalendar();
                if (tab === 'admin') renderAdminView();
                if (tab === 'notifications') renderNotifications();
            });
        });
    };

    // --- API Communication ---
    const api = {
        get: (endpoint) => fetch(`/api/appointments${endpoint}`).then(res => res.json()),
        post: (endpoint, body) => fetch(`/api/appointments${endpoint}`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(body),
        }).then(res => res.json()),
        delete: (endpoint) => fetch(`/api/appointments${endpoint}`, { method: 'DELETE' }).then(res => res.json()),
    };

    // --- Student Interface Logic ---
    if (document.getElementById('booking-form')) {
        const appointmentDateEl = document.getElementById('appointment-date');
        const viewDateEl = document.getElementById('view-date');
        
        appointmentDateEl.value = getTodayString();
        viewDateEl.value = getTodayString();

        document.getElementById('booking-form').addEventListener('submit', async (e) => {
            e.preventDefault();
            const appointment = {
                name: document.getElementById('student-name').value,
                email: document.getElementById('student-email').value,
                date: appointmentDateEl.value,
                time: document.getElementById('appointment-time').value,
            };

            const result = await api.post('', appointment);

            if (result.success) {
                showNotification('Appointment booked successfully!');
                e.target.reset();
                appointmentDateEl.value = getTodayString();
                renderCalendar(); // Refresh calendar view
            } else {
                showNotification(result.message, 'error');
            }
        });

        viewDateEl.addEventListener('change', renderCalendar);
        setupTabs('.student-view');
        renderCalendar();
    }
    
    // --- Calendar Rendering Logic (for Student) ---
    async function renderCalendar() {
        const calendarGrid = document.getElementById('calendar-grid');
        if (!calendarGrid) return;
        
        const viewDate = document.getElementById('view-date').value;
        const { success, appointments } = await api.get(`?date=${viewDate}&context=week`);

        // Clear previous calendar except header
        while (calendarGrid.children.length > 1) {
            calendarGrid.removeChild(calendarGrid.lastChild);
        }

        if (!success) return;

        // Group appointments by time and date
        const schedule = {};
        appointments.forEach(apt => {
            if (!schedule[apt.time]) schedule[apt.time] = {};
            if (!schedule[apt.time][apt.date]) schedule[apt.time][apt.date] = [];
            schedule[apt.time][apt.date].push(apt);
        });

        const dayHeaders = Array.from(calendarGrid.querySelector('.calendar-header').children).slice(1).map(div => div.textContent.toLowerCase());
        const firstDateOfWeek = new Date(appointments[0]?.date || viewDate);
        const dayOffset = (firstDateOfWeek.getDay() + 6) % 7; // monday is 0
        const monday = new Date(firstDateOfWeek);
        monday.setDate(monday.getDate() - dayOffset);


        for (let hour = 9; hour <= 17; hour++) {
            const time = `${String(hour).padStart(2, '0')}:00`;
            const row = document.createElement('div');
            row.className = 'calendar-row';
            row.innerHTML = `<div>${time.slice(0, 5)}</div>`; // Time slot label
            
            for (let i = 0; i < 6; i++) { // Mon to Sat
                const cellDate = new Date(monday);
                cellDate.setDate(monday.getDate() + i);
                const dateString = cellDate.toISOString().split('T')[0];
                const cell = document.createElement('div');
                const dayAppointments = schedule[time]?.[dateString] || [];
                
                if (dayAppointments.length > 0) {
                    cell.innerHTML = dayAppointments.map(a => `<div class="booking">${a.name}</div>`).join('');
                    if (dayAppointments.length > 1) cell.classList.add('conflict');
                }
                row.appendChild(cell);
            }
            calendarGrid.appendChild(row);
        }
    }


    // --- Therapist Interface Logic ---
    if (document.getElementById('therapist-container')) {
        const adminDateEl = document.getElementById('admin-date');
        adminDateEl.value = getTodayString();
        
        document.getElementById('modal-login-btn').addEventListener('click', async () => {
            const password = document.getElementById('password').value;
            const result = await api.post('/login', { password });

            if (result.success) {
                localStorage.setItem('therapist-token', result.token);
                document.getElementById('login-modal').style.display = 'none';
                document.getElementById('therapist-container').style.display = 'block';
                initializeTherapistDashboard();
            } else {
                showNotification(result.message, 'error', 'login-notification');
            }
        });
        
        // Check for existing token on page load
        if (localStorage.getItem('therapist-token')) {
             document.getElementById('login-modal').style.display = 'none';
             document.getElementById('therapist-container').style.display = 'block';
             initializeTherapistDashboard();
        }

        function initializeTherapistDashboard() {
            adminDateEl.addEventListener('change', renderAdminView);
            document.getElementById('export-data').addEventListener('click', exportData);
            setupTabs('.therapist-view');
            renderAdminView();
            renderNotifications();
            updateStats();
        }
    }

    async function updateStats() {
        const { success, stats } = await api.get('/stats');
        if (success) {
            document.getElementById('total-appointments').textContent = stats.total;
            document.getElementById('today-appointments').textContent = stats.today;
            document.getElementById('conflict-count').textContent = stats.conflicts;
        }
    }

    async function renderAdminView() {
        const adminDate = document.getElementById('admin-date').value;
        const { success, appointments } = await api.get(`?date=${adminDate}`);
        const adminEl = document.getElementById('admin-appointments');
        adminEl.innerHTML = '';

        if (!success || appointments.length === 0) {
            adminEl.innerHTML = '<p>No appointments scheduled for this date.</p>';
            return;
        }

        // Group appointments by time
        const appointmentsByTime = appointments.reduce((acc, apt) => {
            acc[apt.time] = acc[apt.time] || [];
            acc[apt.time].push(apt);
            return acc;
        }, {});

        for (const time in appointmentsByTime) {
            const timeGroup = appointmentsByTime[time];
            const timeHeader = document.createElement('h3');
            timeHeader.innerHTML = `<i class="fas fa-clock"></i> ${time}`;
            adminEl.appendChild(timeHeader);

            if (timeGroup.length > 1) {
                const conflictWarning = document.createElement('div');
                conflictWarning.className = 'notification error';
                conflictWarning.innerHTML = `<i class="fas fa-exclamation-circle"></i> SCHEDULING CONFLICT: ${timeGroup.length} appointments at this time!`;
                adminEl.appendChild(conflictWarning);
            }

            timeGroup.forEach(apt => {
                const aptEl = document.createElement('div');
                aptEl.className = 'appointment-item';
                aptEl.innerHTML = `
                    <div class="appointment-details">
                        <p><strong><i class="fas fa-user"></i> Name:</strong> ${apt.name}</p>
                        <p><strong><i class="fas fa-envelope"></i> Email:</strong> ${apt.email}</p>
                        <p><strong><i class="fas fa-calendar-plus"></i> Booked at:</strong> ${new Date(apt.bookedAt).toLocaleString()}</p>
                    </div>
                    <div class="appointment-actions">
                        <button class="btn-danger" data-id="${apt.id}"><i class="fas fa-times"></i> Cancel</button>
                    </div>
                `;
                adminEl.appendChild(aptEl);
            });
        }
        
        // Add event listeners for cancel buttons
        adminEl.querySelectorAll('.btn-danger').forEach(button => {
            button.addEventListener('click', async (e) => {
                const id = e.currentTarget.dataset.id;
                if (confirm('Are you sure you want to cancel this appointment?')) {
                    await api.delete(`/${id}`);
                    renderAdminView();
                    updateStats();
                }
            });
        });
    }

    async function renderNotifications() {
        const { success, notifications, unreadCount } = await api.get('/notifications');
        const listEl = document.getElementById('notifications-list');
        listEl.innerHTML = '';

        if (success) {
            document.getElementById('notification-count').textContent = unreadCount;
            if (notifications.length === 0) {
                listEl.innerHTML = '<p>No notifications yet.</p>';
                return;
            }

            notifications.forEach(n => {
                const itemEl = document.createElement('div');
                itemEl.className = `appointment-item ${!n.read ? 'unread' : ''}`;
                itemEl.innerHTML = `
                    <div class="appointment-details">
                        <p><strong>${new Date(n.timestamp).toLocaleString()}</strong></p>
                        <p>${n.message}</p>
                    </div>
                    ${!n.read ? `<div class="appointment-actions"><button class="mark-read" data-id="${n.id}"><i class="fas fa-check"></i> Mark as Read</button></div>` : ''}
                `;
                listEl.appendChild(itemEl);
            });

            listEl.querySelectorAll('.mark-read').forEach(button => {
                button.addEventListener('click', async (e) => {
                    const id = e.currentTarget.dataset.id;
                    await api.post(`/notifications/read`, { id });
                    renderNotifications();
                });
            });
        }
    }
    
    async function exportData() {
        const { appointments } = await api.get('/all');
        const dataStr = "data:text/json;charset=utf-8," + encodeURIComponent(JSON.stringify(appointments, null, 2));
        const downloadAnchorNode = document.createElement('a');
        downloadAnchorNode.setAttribute("href", dataStr);
        downloadAnchorNode.setAttribute("download", "appointments.json");
        document.body.appendChild(downloadAnchorNode);
        downloadAnchorNode.click();
        downloadAnchorNode.remove();
    }
});
