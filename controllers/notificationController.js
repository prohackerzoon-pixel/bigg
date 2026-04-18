const pool = require('../config/db');

const getUserNotifications = async (req, res) => {
  try {
    const result = await pool.query(
      'SELECT * FROM notifications WHERE user_id=$1 ORDER BY created_at DESC LIMIT 20', [req.user.id]
    );
    res.json({ success: true, notifications: result.rows });
  } catch (err) {
    // Return empty array instead of erroring out
    res.json({ success: true, notifications: [] });
  }
};

const markAllRead = async (req, res) => {
  try {
    await pool.query("UPDATE notifications SET is_read=TRUE WHERE user_id=$1", [req.user.id]);
    res.json({ success: true, message: 'All notifications marked as read.' });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Server error.' });
  }
};

const markOneRead = async (req, res) => {
  try {
    await pool.query(
      "UPDATE notifications SET is_read=TRUE WHERE id=$1 AND user_id=$2", [req.params.id, req.user.id]
    );
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Server error.' });
  }
};

module.exports = { getUserNotifications, markAllRead, markOneRead };
