const express = require('express');
const cors = require('cors');
require('dotenv').config();

// Connect DB + auto-patch all tables
require('./config/db');

const app = express();

app.use(cors({
  origin: '*',
  methods: ['GET','POST','PUT','DELETE','OPTIONS'],
  allowedHeaders: ['Content-Type','Authorization']
}));
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// =============================================
// ROUTES
// =============================================
app.use('/api',        require('./routes/publicRoutes'));
app.use('/api/auth',   require('./routes/authRoutes'));
app.use('/api/user',   require('./routes/userRoutes'));
app.use('/api/admin',  require('./routes/adminRoutes'));

// Health check
app.get('/', (req, res) => {
  res.json({
    success: true,
    message: 'NexaCargo Worldwide API v4.0 — Running',
    endpoints: {
      public:  '/api/track/:id | /api/requests | /api/chat/start',
      auth:    '/api/auth/register | /api/auth/login | /api/auth/profile',
      user:    '/api/user/dashboard | /api/user/shipments | /api/user/chat | /api/user/notifications',
      admin:   '/api/admin/login | /api/admin/dashboard | /api/admin/shipments | /api/admin/requests | /api/admin/chats'
    }
  });
});

// 404
app.use((req, res) => res.status(404).json({ success: false, message: 'Route not found.' }));

// Error handler
app.use((err, req, res, next) => {
  console.error(err.stack);
  res.status(500).json({ success: false, message: 'Something went wrong.' });
});

const PORT = process.env.PORT || 5000;
app.listen(PORT, () => {
  console.log('');
  console.log('🚀 ======================================');
  console.log(`🚀  NexaCargo API v4  —  Port ${PORT}`);
  console.log('🚀 ======================================');
  console.log(`🌐  http://localhost:${PORT}`);
  console.log('');
});
