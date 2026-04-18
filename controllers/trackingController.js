const pool = require('../config/db');

const addTrackingUpdate = async (req, res) => {
  const { location, status, note } = req.body;
  const { shipment_id } = req.params;
  if (!location || !status) return res.status(400).json({ success: false, message: 'Location and status required.' });
  try {
    const shipment = await pool.query('SELECT * FROM shipments WHERE id=$1', [shipment_id]);
    if (!shipment.rows.length) return res.status(404).json({ success: false, message: 'Shipment not found.' });

    const update = await pool.query(
      'INSERT INTO tracking_updates (shipment_id, location, status, note) VALUES ($1,$2,$3,$4) RETURNING *',
      [shipment_id, location, status, note || null]
    );

    await pool.query(
      'UPDATE shipments SET current_status=$1, current_location=$2, updated_at=NOW() WHERE id=$3',
      [status, location, shipment_id]
    );

    // Notify user if shipment linked to a user account
    const s = shipment.rows[0];
    if (s.user_id) {
      try {
        await pool.query(
          `INSERT INTO notifications (user_id, type, title, message) VALUES ($1,'tracking',$2,$3)`,
          [s.user_id, `Shipment Update: ${status}`, `Your shipment ${s.tracking_id} is now at ${location}.`]
        );
      } catch(e) {}
    }

    res.status(201).json({ success: true, message: 'Tracking update saved.', update: update.rows[0] });
  } catch (err) {
    console.error('Tracking error:', err.message);
    res.status(500).json({ success: false, message: 'Server error.' });
  }
};

const getTrackingUpdates = async (req, res) => {
  try {
    const result = await pool.query(
      'SELECT * FROM tracking_updates WHERE shipment_id=$1 ORDER BY updated_at ASC', [req.params.shipment_id]
    );
    res.json({ success: true, updates: result.rows });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Server error.' });
  }
};

const deleteTrackingUpdate = async (req, res) => {
  try {
    await pool.query('DELETE FROM tracking_updates WHERE id=$1', [req.params.update_id]);
    res.json({ success: true, message: 'Update deleted.' });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Server error.' });
  }
};

module.exports = { addTrackingUpdate, getTrackingUpdates, deleteTrackingUpdate };
