const express = require('express');
const router = express.Router();
const { verifyUser } = require('../middleware/auth');
const { registerUser, loginUser, getProfile, updateProfile, changePassword } = require('../controllers/userAuthController');

router.post('/register', registerUser);
router.post('/login', loginUser);
router.get('/profile', verifyUser, getProfile);
router.put('/profile', verifyUser, updateProfile);
router.put('/change-password', verifyUser, changePassword);

module.exports = router;
