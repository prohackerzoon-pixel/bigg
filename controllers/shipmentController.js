const pool = require('../config/db');

const generateTrackingId = () => {
  const d = new Date();
  const ds = `${d.getFullYear()}${String(d.getMonth()+1).padStart(2,'0')}${String(d.getDate()).padStart(2,'0')}`;
  return `NXC-${ds}-${Math.floor(1000 + Math.random() * 9000)}`;
};

// =============================================
// PUBLIC
// =============================================

// GET /api/track/:tracking_id
const trackShipment = async (req, res) => {
  try {
    const result = await pool.query(
      'SELECT * FROM shipments WHERE UPPER(tracking_id) = UPPER($1)', [req.params.tracking_id]
    );
    if (!result.rows.length) return res.status(404).json({ success: false, message: 'Tracking ID not found. Please check and try again.' });
    const shipment = result.rows[0];
    const updates = await pool.query(
      'SELECT * FROM tracking_updates WHERE shipment_id = $1 ORDER BY updated_at ASC', [shipment.id]
    );
    res.json({
      success: true,
      shipment: {
        tracking_id: shipment.tracking_id,
        sender_name: shipment.sender_name,
        receiver_name: shipment.receiver_name,
        receiver_country: shipment.receiver_country,
        package_description: shipment.package_description,
        weight: shipment.weight,
        service_type: shipment.service_type,
        current_status: shipment.current_status,
        current_location: shipment.current_location,
        estimated_delivery: shipment.estimated_delivery,
        created_at: shipment.created_at
      },
      timeline: updates.rows
    });
  } catch (err) {
    console.error('Track error:', err.message);
    res.status(500).json({ success: false, message: 'Server error.' });
  }
};

// POST /api/requests — public guest request
const createPublicRequest = async (req, res) => {
  const { sender_name, sender_phone, sender_email, pickup_address, delivery_address, delivery_country, package_description, weight } = req.body;
  if (!sender_name || !pickup_address || !delivery_address) return res.status(400).json({ success: false, message: 'Name, pickup and delivery address required.' });
  try {
    const result = await pool.query(
      `INSERT INTO shipment_requests (sender_name, sender_phone, sender_email, pickup_address, delivery_address, delivery_country, package_description, weight)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8) RETURNING *`,
      [sender_name, sender_phone, sender_email, pickup_address, delivery_address, delivery_country, package_description, weight]
    );
    res.status(201).json({ success: true, message: 'Request submitted. Our team will contact you shortly.', request: result.rows[0] });
  } catch (err) {
    console.error('Public request error:', err.message);
    res.status(500).json({ success: false, message: 'Server error.' });
  }
};

// =============================================
// USER (logged in)
// =============================================

// POST /api/user/shipments — user places request
const userPlaceShipment = async (req, res) => {
  const userId = req.user.id;
  const { sender_name, sender_phone, sender_email, pickup_address, delivery_address, delivery_country, package_description, weight } = req.body;
  if (!sender_name || !pickup_address || !delivery_address || !delivery_country) {
    return res.status(400).json({ success: false, message: 'Sender name, pickup, delivery address and country required.' });
  }
  try {
    const result = await pool.query(
      `INSERT INTO shipment_requests (user_id, sender_name, sender_phone, sender_email, pickup_address, delivery_address, delivery_country, package_description, weight)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9) RETURNING *`,
      [userId, sender_name, sender_phone, sender_email, pickup_address, delivery_address, delivery_country, package_description, weight]
    );
    res.status(201).json({
      success: true,
      message: 'Shipment request submitted! Our team will contact you via chat to confirm details and pricing.',
      request: result.rows[0]
    });
  } catch (err) {
    console.error('User place shipment error:', err.message);
    res.status(500).json({ success: false, message: 'Server error: ' + err.message });
  }
};

// GET /api/user/shipments
const getUserShipments = async (req, res) => {
  try {
    const { status } = req.query;
    let query = 'SELECT * FROM shipments WHERE user_id = $1';
    const params = [req.user.id];
    if (status) { query += ' AND current_status = $2'; params.push(status); }
    query += ' ORDER BY created_at DESC';
    const result = await pool.query(query, params);
    res.json({ success: true, shipments: result.rows, total: result.rows.length });
  } catch (err) {
    console.error('Get user shipments error:', err.message);
    res.status(500).json({ success: false, message: 'Server error.' });
  }
};

// GET /api/user/shipments/:id
const getUserShipment = async (req, res) => {
  try {
    const shipment = await pool.query(
      'SELECT * FROM shipments WHERE id = $1 AND user_id = $2', [req.params.id, req.user.id]
    );
    if (!shipment.rows.length) return res.status(404).json({ success: false, message: 'Shipment not found.' });
    const updates = await pool.query(
      'SELECT * FROM tracking_updates WHERE shipment_id = $1 ORDER BY updated_at ASC', [req.params.id]
    );
    res.json({ success: true, shipment: shipment.rows[0], timeline: updates.rows });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Server error.' });
  }
};

// GET /api/user/requests
const getUserRequests = async (req, res) => {
  try {
    const result = await pool.query(
      'SELECT * FROM shipment_requests WHERE user_id = $1 ORDER BY created_at DESC', [req.user.id]
    );
    res.json({ success: true, requests: result.rows });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Server error.' });
  }
};

// GET /api/user/dashboard
const getUserDashboard = async (req, res) => {
  const userId = req.user.id;
  try {
    const total     = await pool.query('SELECT COUNT(*) FROM shipments WHERE user_id = $1', [userId]);
    const delivered = await pool.query("SELECT COUNT(*) FROM shipments WHERE user_id=$1 AND LOWER(current_status) LIKE '%delivered%'", [userId]);
    const transit   = await pool.query("SELECT COUNT(*) FROM shipments WHERE user_id=$1 AND LOWER(current_status) LIKE '%transit%'", [userId]);
    const pending   = await pool.query("SELECT COUNT(*) FROM shipments WHERE user_id=$1 AND LOWER(current_status) LIKE '%pending%'", [userId]);
    const recent    = await pool.query('SELECT * FROM shipments WHERE user_id=$1 ORDER BY created_at DESC LIMIT 5', [userId]);
    // Safe notification count — table may be empty
    let unreadNotifs = 0;
    try {
      const notifResult = await pool.query("SELECT COUNT(*) FROM notifications WHERE user_id=$1 AND is_read=FALSE", [userId]);
      unreadNotifs = parseInt(notifResult.rows[0].count);
    } catch(e) {}

    res.json({
      success: true,
      stats: {
        total: parseInt(total.rows[0].count),
        delivered: parseInt(delivered.rows[0].count),
        in_transit: parseInt(transit.rows[0].count),
        pending: parseInt(pending.rows[0].count),
        unread_notifications: unreadNotifs
      },
      recent_shipments: recent.rows
    });
  } catch (err) {
    console.error('User dashboard error:', err.message);
    res.status(500).json({ success: false, message: 'Server error: ' + err.message });
  }
};

// =============================================
// ADMIN
// =============================================

// GET /api/admin/requests — FIXED: no JOIN, simple query
const getAllRequests = async (req, res) => {
  try {
    // Simple query — no JOIN to avoid issues with missing user_id column on old rows
    const result = await pool.query('SELECT * FROM shipment_requests ORDER BY created_at DESC');
    res.json({ success: true, requests: result.rows });
  } catch (err) {
    console.error('Get all requests error:', err.message);
    res.status(500).json({ success: false, message: 'Server error: ' + err.message });
  }
};

// PUT /api/admin/requests/:id
const updateRequest = async (req, res) => {
  const { status } = req.body;
  try {
    const result = await pool.query(
      'UPDATE shipment_requests SET status=$1 WHERE id=$2 RETURNING *', [status, req.params.id]
    );
    res.json({ success: true, request: result.rows[0] });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Server error.' });
  }
};

// POST /api/admin/shipments
const createShipment = async (req, res) => {
  const {
    request_id, user_id, created_by,
    sender_name, sender_phone, sender_email, sender_address,
    receiver_name, receiver_phone, receiver_email, receiver_address, receiver_country,
    package_description, weight, service_type, estimated_delivery
  } = req.body;

  if (!sender_name || !receiver_name || !receiver_address || !receiver_country) {
    return res.status(400).json({ success: false, message: 'Sender name, receiver name, address and country required.' });
  }

  try {
    let tracking_id = generateTrackingId();
    let exists = await pool.query('SELECT id FROM shipments WHERE tracking_id=$1', [tracking_id]);
    while (exists.rows.length > 0) {
      tracking_id = generateTrackingId();
      exists = await pool.query('SELECT id FROM shipments WHERE tracking_id=$1', [tracking_id]);
    }

    const result = await pool.query(
      `INSERT INTO shipments
        (tracking_id, user_id, request_id, created_by,
         sender_name, sender_phone, sender_email, sender_address,
         receiver_name, receiver_phone, receiver_email, receiver_address, receiver_country,
         package_description, weight, service_type, current_status, estimated_delivery)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,'Pending',$17)
       RETURNING *`,
      [tracking_id, user_id || null, request_id || null, created_by || 'admin',
       sender_name, sender_phone, sender_email, sender_address,
       receiver_name, receiver_phone, receiver_email, receiver_address, receiver_country,
       package_description, weight, service_type || 'delivery', estimated_delivery || null]
    );

    if (request_id) {
      await pool.query("UPDATE shipment_requests SET status='converted' WHERE id=$1", [request_id]);
    }

    // First tracking entry
    await pool.query(
      'INSERT INTO tracking_updates (shipment_id, location, status, note) VALUES ($1,$2,$3,$4)',
      [result.rows[0].id, sender_address || 'Origin Warehouse', 'Shipment Registered', 'Shipment has been registered in the system.']
    );

    // Notify user if linked
    if (user_id) {
      try {
        await pool.query(
          `INSERT INTO notifications (user_id, type, title, message) VALUES ($1,'shipment','Shipment Registered',$2)`,
          [user_id, `Your shipment ${tracking_id} has been registered and is now being processed.`]
        );
      } catch(e) {}
    }

    res.status(201).json({ success: true, message: `Shipment created. Tracking ID: ${tracking_id}`, shipment: result.rows[0] });
  } catch (err) {
    console.error('Create shipment error:', err.message);
    res.status(500).json({ success: false, message: 'Server error: ' + err.message });
  }
};

// GET /api/admin/shipments — FIXED: safe LEFT JOIN
const getAllShipments = async (req, res) => {
  try {
    const { status, search } = req.query;
    let query = `SELECT s.*, u.name as user_name, u.email as user_email
                 FROM shipments s LEFT JOIN users u ON s.user_id = u.id`;
    let params = [];
    if (status && search) {
      query += ' WHERE s.current_status=$1 AND (s.tracking_id ILIKE $2 OR s.sender_name ILIKE $2 OR s.receiver_name ILIKE $2)';
      params = [status, `%${search}%`];
    } else if (status) {
      query += ' WHERE s.current_status=$1'; params = [status];
    } else if (search) {
      query += ' WHERE s.tracking_id ILIKE $1 OR s.sender_name ILIKE $1 OR s.receiver_name ILIKE $1'; params = [`%${search}%`];
    }
    query += ' ORDER BY s.created_at DESC';
    const result = await pool.query(query, params);
    res.json({ success: true, shipments: result.rows, total: result.rows.length });
  } catch (err) {
    console.error('Get all shipments error:', err.message);
    res.status(500).json({ success: false, message: 'Server error.' });
  }
};

// GET /api/admin/shipments/:id
const getShipment = async (req, res) => {
  try {
    const shipment = await pool.query('SELECT * FROM shipments WHERE id=$1', [req.params.id]);
    if (!shipment.rows.length) return res.status(404).json({ success: false, message: 'Shipment not found.' });
    const updates = await pool.query('SELECT * FROM tracking_updates WHERE shipment_id=$1 ORDER BY updated_at ASC', [req.params.id]);
    res.json({ success: true, shipment: shipment.rows[0], timeline: updates.rows });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Server error.' });
  }
};

// PUT /api/admin/shipments/:id
const updateShipment = async (req, res) => {
  const { sender_name, sender_phone, sender_email, sender_address, receiver_name, receiver_phone, receiver_email, receiver_address, receiver_country, package_description, weight, service_type, current_status, current_location, estimated_delivery } = req.body;
  try {
    const result = await pool.query(
      `UPDATE shipments SET sender_name=$1, sender_phone=$2, sender_email=$3, sender_address=$4,
       receiver_name=$5, receiver_phone=$6, receiver_email=$7, receiver_address=$8, receiver_country=$9,
       package_description=$10, weight=$11, service_type=$12, current_status=$13, current_location=$14,
       estimated_delivery=$15, updated_at=NOW() WHERE id=$16 RETURNING *`,
      [sender_name, sender_phone, sender_email, sender_address, receiver_name, receiver_phone, receiver_email,
       receiver_address, receiver_country, package_description, weight, service_type, current_status,
       current_location, estimated_delivery, req.params.id]
    );
    res.json({ success: true, message: 'Shipment updated.', shipment: result.rows[0] });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Server error.' });
  }
};

// DELETE /api/admin/shipments/:id
const deleteShipment = async (req, res) => {
  try {
    await pool.query('DELETE FROM shipments WHERE id=$1', [req.params.id]);
    res.json({ success: true, message: 'Shipment deleted.' });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Server error.' });
  }
};

// GET /api/admin/dashboard
const getDashboardStats = async (req, res) => {
  try {
    const total      = await pool.query('SELECT COUNT(*) FROM shipments');
    const delivered  = await pool.query("SELECT COUNT(*) FROM shipments WHERE LOWER(current_status) LIKE '%delivered%'");
    const transit    = await pool.query("SELECT COUNT(*) FROM shipments WHERE LOWER(current_status) LIKE '%transit%'");
    const pending    = await pool.query("SELECT COUNT(*) FROM shipments WHERE LOWER(current_status) LIKE '%pending%'");
    const newReqs    = await pool.query("SELECT COUNT(*) FROM shipment_requests WHERE status='new'");
    const unreadChat = await pool.query("SELECT COUNT(*) FROM chat_messages WHERE sender='customer' AND is_read=FALSE");
    const totalUsers = await pool.query('SELECT COUNT(*) FROM users');
    const recent     = await pool.query('SELECT * FROM shipments ORDER BY created_at DESC LIMIT 5');
    res.json({
      success: true,
      stats: {
        total_shipments: parseInt(total.rows[0].count),
        delivered: parseInt(delivered.rows[0].count),
        in_transit: parseInt(transit.rows[0].count),
        pending: parseInt(pending.rows[0].count),
        new_requests: parseInt(newReqs.rows[0].count),
        unread_chats: parseInt(unreadChat.rows[0].count),
        total_users: parseInt(totalUsers.rows[0].count)
      },
      recent_shipments: recent.rows
    });
  } catch (err) {
    console.error('Dashboard error:', err.message);
    res.status(500).json({ success: false, message: 'Server error.' });
  }
};

module.exports = {
  trackShipment, createPublicRequest,
  userPlaceShipment, getUserShipments, getUserShipment, getUserRequests, getUserDashboard,
  getAllRequests, updateRequest,
  createShipment, getAllShipments, getShipment, updateShipment, deleteShipment,
  getDashboardStats
};
