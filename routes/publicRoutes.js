const express = require('express');
const router = express.Router();
const { trackShipment, createPublicRequest } = require('../controllers/shipmentController');
const { startChat, guestSendMessage, getChatBySession } = require('../controllers/chatController');

router.get('/track/:tracking_id', trackShipment);
router.post('/requests', createPublicRequest);
router.post('/chat/start', startChat);
router.post('/chat/:session_id', guestSendMessage);
router.get('/chat/:session_id', getChatBySession);

module.exports = router;
