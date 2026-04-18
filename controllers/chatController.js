const pool = require('../config/db');
const { v4: uuidv4 } = require('uuid');

// =============================================
// PUBLIC GUEST CHAT
// =============================================

const startChat = async (req, res) => {
  const { customer_name, message } = req.body;
  if (!customer_name || !message) return res.status(400).json({ success: false, message: 'Name and message required.' });
  try {
    const session_id = uuidv4();
    await pool.query(
      'INSERT INTO chat_messages (session_id, sender, customer_name, message) VALUES ($1,$2,$3,$4)',
      [session_id, 'customer', customer_name, message]
    );
    res.status(201).json({ success: true, message: 'Chat started. Our team will reply shortly.', session_id });
  } catch (err) {
    console.error('Start chat error:', err.message);
    res.status(500).json({ success: false, message: 'Server error.' });
  }
};

const guestSendMessage = async (req, res) => {
  const { message, customer_name } = req.body;
  if (!message) return res.status(400).json({ success: false, message: 'Message cannot be empty.' });
  try {
    const result = await pool.query(
      'INSERT INTO chat_messages (session_id, sender, customer_name, message) VALUES ($1,$2,$3,$4) RETURNING *',
      [req.params.session_id, 'customer', customer_name || 'Customer', message]
    );
    res.status(201).json({ success: true, message_data: result.rows[0] });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Server error.' });
  }
};

const getChatBySession = async (req, res) => {
  try {
    const result = await pool.query(
      'SELECT * FROM chat_messages WHERE session_id=$1 ORDER BY created_at ASC', [req.params.session_id]
    );
    res.json({ success: true, messages: result.rows });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Server error.' });
  }
};

// =============================================
// USER CHAT (logged in) — FIXED: no DISTINCT ON
// =============================================

const userStartChat = async (req, res) => {
  const { message } = req.body;
  const userId = req.user.id;
  const customerName = req.user.name;
  if (!message) return res.status(400).json({ success: false, message: 'Message required.' });
  try {
    // Check if user already has a session — FIXED: use simple ORDER BY instead of DISTINCT ON
    const existing = await pool.query(
      'SELECT session_id FROM chat_messages WHERE user_id=$1 ORDER BY created_at ASC LIMIT 1', [userId]
    );

    let session_id;
    if (existing.rows.length > 0) {
      session_id = existing.rows[0].session_id;
    } else {
      session_id = uuidv4();
    }

    await pool.query(
      'INSERT INTO chat_messages (session_id, user_id, sender, customer_name, message) VALUES ($1,$2,$3,$4,$5)',
      [session_id, userId, 'customer', customerName, message]
    );
    res.status(201).json({ success: true, session_id });
  } catch (err) {
    console.error('User start chat error:', err.message);
    res.status(500).json({ success: false, message: 'Server error: ' + err.message });
  }
};

const userSendMessage = async (req, res) => {
  const { message, session_id } = req.body;
  if (!message || !session_id) return res.status(400).json({ success: false, message: 'Message and session_id required.' });
  try {
    const result = await pool.query(
      'INSERT INTO chat_messages (session_id, user_id, sender, customer_name, message) VALUES ($1,$2,$3,$4,$5) RETURNING *',
      [session_id, req.user.id, 'customer', req.user.name, message]
    );
    res.status(201).json({ success: true, message_data: result.rows[0] });
  } catch (err) {
    console.error('User send message error:', err.message);
    res.status(500).json({ success: false, message: 'Server error: ' + err.message });
  }
};

const getUserChat = async (req, res) => {
  const userId = req.user.id;
  try {
    // FIXED: simple query, no DISTINCT ON
    const sessionResult = await pool.query(
      'SELECT session_id FROM chat_messages WHERE user_id=$1 ORDER BY created_at ASC LIMIT 1', [userId]
    );
    if (!sessionResult.rows.length) return res.json({ success: true, messages: [], session_id: null });

    const session_id = sessionResult.rows[0].session_id;

    // Mark admin replies as read
    await pool.query(
      "UPDATE chat_messages SET is_read=TRUE WHERE session_id=$1 AND sender='admin'", [session_id]
    );

    const messages = await pool.query(
      'SELECT * FROM chat_messages WHERE session_id=$1 ORDER BY created_at ASC', [session_id]
    );
    res.json({ success: true, messages: messages.rows, session_id });
  } catch (err) {
    console.error('Get user chat error:', err.message);
    res.status(500).json({ success: false, message: 'Server error: ' + err.message });
  }
};

const getUserChatUnread = async (req, res) => {
  try {
    const sessionResult = await pool.query(
      'SELECT session_id FROM chat_messages WHERE user_id=$1 ORDER BY created_at ASC LIMIT 1', [req.user.id]
    );
    if (!sessionResult.rows.length) return res.json({ success: true, unread: 0 });
    const result = await pool.query(
      "SELECT COUNT(*) FROM chat_messages WHERE session_id=$1 AND sender='admin' AND is_read=FALSE",
      [sessionResult.rows[0].session_id]
    );
    res.json({ success: true, unread: parseInt(result.rows[0].count) });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Server error.' });
  }
};

// =============================================
// ADMIN CHAT — FIXED: no DISTINCT ON
// =============================================

const getAllChats = async (req, res) => {
  try {
    // FIXED: use subquery approach instead of DISTINCT ON for better compatibility
    const result = await pool.query(`
      SELECT cm.session_id, cm.user_id, cm.customer_name, cm.message AS last_message, cm.created_at,
        (SELECT COUNT(*) FROM chat_messages c2
         WHERE c2.session_id = cm.session_id AND c2.sender='customer' AND c2.is_read=FALSE) AS unread_count
      FROM chat_messages cm
      WHERE cm.id = (
        SELECT id FROM chat_messages c3
        WHERE c3.session_id = cm.session_id
        ORDER BY created_at DESC LIMIT 1
      )
      GROUP BY cm.session_id, cm.user_id, cm.customer_name, cm.message, cm.created_at, cm.id
      ORDER BY cm.created_at DESC
    `);
    res.json({ success: true, chats: result.rows });
  } catch (err) {
    // Fallback: simpler query if above fails
    console.error('Get all chats error:', err.message);
    try {
      const fallback = await pool.query(`
        SELECT session_id, user_id, customer_name,
               MAX(created_at) as created_at,
               COUNT(CASE WHEN sender='customer' AND is_read=FALSE THEN 1 END) as unread_count
        FROM chat_messages
        GROUP BY session_id, user_id, customer_name
        ORDER BY MAX(created_at) DESC
      `);
      res.json({ success: true, chats: fallback.rows });
    } catch(e2) {
      res.status(500).json({ success: false, message: 'Server error.' });
    }
  }
};

const getAdminChatSession = async (req, res) => {
  try {
    await pool.query(
      "UPDATE chat_messages SET is_read=TRUE WHERE session_id=$1 AND sender='customer'", [req.params.session_id]
    );
    const result = await pool.query(
      'SELECT * FROM chat_messages WHERE session_id=$1 ORDER BY created_at ASC', [req.params.session_id]
    );
    res.json({ success: true, messages: result.rows });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Server error.' });
  }
};

const adminReply = async (req, res) => {
  const { message } = req.body;
  if (!message) return res.status(400).json({ success: false, message: 'Message cannot be empty.' });
  try {
    const result = await pool.query(
      'INSERT INTO chat_messages (session_id, sender, customer_name, message, is_read) VALUES ($1,$2,$3,$4,TRUE) RETURNING *',
      [req.params.session_id, 'admin', 'NexaCargo Support', message]
    );

    // Notify user if logged-in user
    try {
      const sessionUser = await pool.query(
        'SELECT user_id FROM chat_messages WHERE session_id=$1 AND user_id IS NOT NULL LIMIT 1', [req.params.session_id]
      );
      if (sessionUser.rows.length && sessionUser.rows[0].user_id) {
        await pool.query(
          `INSERT INTO notifications (user_id, type, title, message) VALUES ($1,'chat','New message from Support',$2)`,
          [sessionUser.rows[0].user_id, message.length > 80 ? message.slice(0,80) + '...' : message]
        );
      }
    } catch(e) {}

    res.status(201).json({ success: true, message_data: result.rows[0] });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Server error.' });
  }
};

const deleteChatSession = async (req, res) => {
  try {
    await pool.query('DELETE FROM chat_messages WHERE session_id=$1', [req.params.session_id]);
    res.json({ success: true, message: 'Chat session deleted.' });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Server error.' });
  }
};

module.exports = {
  startChat, guestSendMessage, getChatBySession,
  userStartChat, userSendMessage, getUserChat, getUserChatUnread,
  getAllChats, getAdminChatSession, adminReply, deleteChatSession
};
