const express = require('express');
const cors = require('cors');
const app = express();

app.use(cors());
app.use(express.json());

// In-memory database simulation
let db = {
    appointments: [],
    notifications: [],
    therapistPassword: "password123" // Replace with a secure method in production
};

// --- API Endpoints ---

// Login
app.post('/api/appointments/login', (req, res) => {
    if (req.body.password === db.therapistPassword) {
        res.json({ success: true, token: "fake-jwt-token" }); // Use JWT in a real app
    } else {
        res.status(401).json({ success: false, message: 'Invalid password' });
    }
});

// GET appointments
app.get('/api/appointments', (req, res) => {
    const { date, context } = req.query;
    if (date) {
        if (context === 'week') {
            const startOfWeek = new Date(date);
            const day = startOfWeek.getDay();
            const diff = startOfWeek.getDate() - day + (day === 0 ? -6 : 1); // Adjust to Monday
            startOfWeek.setDate(diff);
            
            const weekDates = Array.from({length: 6}, (_, i) => {
                const d = new Date(startOfWeek);
                d.setDate(startOfWeek.getDate() + i);
                return d.toISOString().split('T')[0];
            });

            const appointments = db.appointments.filter(a => weekDates.includes(a.date));
            return res.json({ success: true, appointments });
        } else {
            const appointments = db.appointments.filter(a => a.date === date);
            return res.json({ success: true, appointments });
        }
    }
    res.json({ success: true, appointments: db.appointments });
});

app.get('/api/appointments/all', (req, res) => {
    res.json({ success: true, appointments: db.appointments });
});

// POST new appointment
app.post('/api/appointments', (req, res) => {
    const { name, email, date, time } = req.body;

    const conflicts = db.appointments.filter(a => a.date === date && a.time === time);
    if (conflicts.length > 0) {
        return res.status(409).json({ success: false, message: 'This time slot is already booked.' });
    }

    const newAppointment = {
        id: Date.now().toString(),
        name,
        email,
        date,
        time,
        bookedAt: new Date().toISOString()
    };
    db.appointments.push(newAppointment);

    db.notifications.unshift({
        id: Date.now().toString(),
        message: `New appointment from ${name} for ${date} at ${time}.`,
        timestamp: new Date().toISOString(),
        read: false
    });

    res.status(201).json({ success: true, appointment: newAppointment });
});

// DELETE appointment
app.delete('/api/appointments/:id', (req, res) => {
    const { id } = req.params;
    const appointment = db.appointments.find(a => a.id === id);
    db.appointments = db.appointments.filter(a => a.id !== id);
    
    if (appointment) {
        db.notifications.unshift({
            id: Date.now().toString(),
            message: `Appointment for ${appointment.name} on ${appointment.date} at ${appointment.time} was cancelled.`,
            timestamp: new Date().toISOString(),
            read: false
        });
    }

    res.json({ success: true, message: 'Appointment cancelled' });
});

// GET notifications
app.get('/api/appointments/notifications', (req, res) => {
    res.json({
        success: true,
        notifications: db.notifications,
        unreadCount: db.notifications.filter(n => !n.read).length
    });
});

// POST mark notification as read
app.post('/api/appointments/notifications/read', (req, res) => {
    const { id } = req.body;
    const notification = db.notifications.find(n => n.id === id);
    if (notification) {
        notification.read = true;
    }
    res.json({ success: true });
});

// GET stats
app.get('/api/appointments/stats', (req, res) => {
    const today = new Date().toISOString().split('T')[0];
    const conflicts = db.appointments.reduce((acc, apt) => {
        const key = `${apt.date}-${apt.time}`;
        acc[key] = (acc[key] || 0) + 1;
        return acc;
    }, {});

    res.json({
        success: true,
        stats: {
            total: db.appointments.length,
            today: db.appointments.filter(a => a.date === today).length,
            conflicts: Object.values(conflicts).filter(c => c > 1).length
        }
    });
});

module.exports = app;
