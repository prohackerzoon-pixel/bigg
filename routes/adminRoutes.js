const express = require('express');
const router = express.Router();
const { verifyAdmin } = require('../middleware/auth');
const { loginAdmin, getAdminProfile, createAdmin, getAllAdmins, deleteAdmin } = require('../controllers/adminAuthController');
const { getAllUsers } = require('../controllers/userAuthController');
const { getAllRequests, updateRequest, createShipment, getAllShipments, getShipment, updateShipment, deleteShipment, getDashboardStats } = require('../controllers/shipmentController');
const { addTrackingUpdate, getTrackingUpdates, deleteTrackingUpdate } = require('../controllers/trackingController');
const { getAllChats, getAdminChatSession, adminReply, deleteChatSession } = require('../controllers/chatController');

// Auth
router.post('/login', loginAdmin);
router.get('/profile', verifyAdmin, getAdminProfile);
router.post('/create-admin', verifyAdmin, createAdmin);
router.get('/all-admins', verifyAdmin, getAllAdmins);
router.delete('/delete-admin/:id', verifyAdmin, deleteAdmin);

// Dashboard
router.get('/dashboard', verifyAdmin, getDashboardStats);

// Users
router.get('/users', verifyAdmin, getAllUsers);

// Requests
router.get('/requests', verifyAdmin, getAllRequests);
router.put('/requests/:id', verifyAdmin, updateRequest);

// Shipments
router.post('/shipments', verifyAdmin, createShipment);
router.get('/shipments', verifyAdmin, getAllShipments);
router.get('/shipments/:id', verifyAdmin, getShipment);
router.put('/shipments/:id', verifyAdmin, updateShipment);
router.delete('/shipments/:id', verifyAdmin, deleteShipment);

// Tracking — order matters: /update/:id before /:shipment_id
router.delete('/tracking/update/:update_id', verifyAdmin, deleteTrackingUpdate);
router.post('/tracking/:shipment_id', verifyAdmin, addTrackingUpdate);
router.get('/tracking/:shipment_id', verifyAdmin, getTrackingUpdates);

// Chats
router.get('/chats', verifyAdmin, getAllChats);
router.get('/chats/:session_id', verifyAdmin, getAdminChatSession);
router.post('/chats/:session_id', verifyAdmin, adminReply);
router.delete('/chats/:session_id', verifyAdmin, deleteChatSession);

module.exports = router;
