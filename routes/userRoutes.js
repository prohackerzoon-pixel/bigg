const express = require('express');
const router = express.Router();
const { verifyUser } = require('../middleware/auth');
const { userPlaceShipment, getUserShipments, getUserShipment, getUserRequests, getUserDashboard } = require('../controllers/shipmentController');
const { userStartChat, userSendMessage, getUserChat, getUserChatUnread } = require('../controllers/chatController');
const { getUserNotifications, markAllRead, markOneRead } = require('../controllers/notificationController');

// Dashboard
router.get('/dashboard', verifyUser, getUserDashboard);

// Shipments
router.post('/shipments', verifyUser, userPlaceShipment);
router.get('/shipments', verifyUser, getUserShipments);
router.get('/shipments/:id', verifyUser, getUserShipment);
router.get('/requests', verifyUser, getUserRequests);

// Chat — order matters: /unread before /:session
router.get('/chat/unread', verifyUser, getUserChatUnread);
router.get('/chat', verifyUser, getUserChat);
router.post('/chat/start', verifyUser, userStartChat);
router.post('/chat/send', verifyUser, userSendMessage);

// Notifications
router.get('/notifications', verifyUser, getUserNotifications);
router.put('/notifications/read-all', verifyUser, markAllRead);
router.put('/notifications/:id/read', verifyUser, markOneRead);

module.exports = router;
