const pool = require('../config/db');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
require('dotenv').config();

const loginAdmin = async (req, res) => {
  const { email, password } = req.body;
  if (!email || !password) return res.status(400).json({ success: false, message: 'Email and password required.' });
  try {
    const result = await pool.query('SELECT * FROM admins WHERE email = $1', [email]);
    const admin = result.rows[0];
    if (!admin) return res.status(401).json({ success: false, message: 'Invalid email or password.' });
    const isMatch = await bcrypt.compare(password, admin.password);
    if (!isMatch) return res.status(401).json({ success: false, message: 'Invalid email or password.' });
    const token = jwt.sign(
      { id: admin.id, email: admin.email, role: admin.role, name: admin.name, type: 'admin' },
      process.env.JWT_SECRET,
      { expiresIn: '7d' }
    );
    res.json({ success: true, token, admin: { id: admin.id, name: admin.name, email: admin.email, role: admin.role } });
  } catch (err) {
    console.error('Admin login error:', err.message);
    res.status(500).json({ success: false, message: 'Server error.' });
  }
};

const getAdminProfile = async (req, res) => {
  try {
    const result = await pool.query('SELECT id, name, email, role, created_at FROM admins WHERE id = $1', [req.admin.id]);
    res.json({ success: true, admin: result.rows[0] });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Server error.' });
  }
};

const createAdmin = async (req, res) => {
  if (req.admin.role !== 'super_admin') return res.status(403).json({ success: false, message: 'Super admin only.' });
  const { name, email, password, role } = req.body;
  if (!name || !email || !password) return res.status(400).json({ success: false, message: 'Name, email and password required.' });
  try {
    const hashed = await bcrypt.hash(password, 10);
    const result = await pool.query(
      'INSERT INTO admins (name, email, password, role) VALUES ($1,$2,$3,$4) RETURNING id, name, email, role',
      [name, email, hashed, role || 'agent']
    );
    res.status(201).json({ success: true, admin: result.rows[0] });
  } catch (err) {
    if (err.code === '23505') return res.status(400).json({ success: false, message: 'Email already exists.' });
    res.status(500).json({ success: false, message: 'Server error.' });
  }
};

const getAllAdmins = async (req, res) => {
  if (req.admin.role !== 'super_admin') return res.status(403).json({ success: false, message: 'Access denied.' });
  try {
    const result = await pool.query('SELECT id, name, email, role, created_at FROM admins ORDER BY created_at DESC');
    res.json({ success: true, admins: result.rows });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Server error.' });
  }
};

const deleteAdmin = async (req, res) => {
  if (req.admin.role !== 'super_admin') return res.status(403).json({ success: false, message: 'Access denied.' });
  try {
    await pool.query('DELETE FROM admins WHERE id = $1', [req.params.id]);
    res.json({ success: true, message: 'Admin deleted.' });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Server error.' });
  }
};

module.exports = { loginAdmin, getAdminProfile, createAdmin, getAllAdmins, deleteAdmin };
