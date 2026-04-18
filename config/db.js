const { Pool } = require('pg');
require('dotenv').config();

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: { rejectUnauthorized: false }
});

const setupDatabase = async () => {
  const client = await pool.connect();
  try {
    console.log('🔧 Setting up database...');

    await client.query(`CREATE EXTENSION IF NOT EXISTS "uuid-ossp";`);

    // =============================================
    // 1. ADMINS — create if not exists
    // =============================================
    await client.query(`
      CREATE TABLE IF NOT EXISTS admins (
        id UUID DEFAULT uuid_generate_v4() PRIMARY KEY,
        name VARCHAR(255) NOT NULL,
        email VARCHAR(255) UNIQUE NOT NULL,
        password VARCHAR(255) NOT NULL,
        role VARCHAR(50) DEFAULT 'agent' CHECK (role IN ('super_admin', 'agent')),
        created_at TIMESTAMP DEFAULT NOW()
      );
    `);
    console.log('✅ admins table ready');

    // =============================================
    // 2. USERS — create if not exists
    // =============================================
    await client.query(`
      CREATE TABLE IF NOT EXISTS users (
        id UUID DEFAULT uuid_generate_v4() PRIMARY KEY,
        name VARCHAR(255) NOT NULL,
        email VARCHAR(255) UNIQUE NOT NULL,
        phone VARCHAR(100),
        password VARCHAR(255) NOT NULL,
        country VARCHAR(100),
        address TEXT,
        created_at TIMESTAMP DEFAULT NOW(),
        updated_at TIMESTAMP DEFAULT NOW()
      );
    `);
    console.log('✅ users table ready');

    // =============================================
    // 3. SHIPMENT_REQUESTS — create or patch
    // =============================================
    await client.query(`
      CREATE TABLE IF NOT EXISTS shipment_requests (
        id UUID DEFAULT uuid_generate_v4() PRIMARY KEY,
        sender_name VARCHAR(255) NOT NULL,
        sender_phone VARCHAR(100),
        sender_email VARCHAR(255),
        pickup_address TEXT NOT NULL,
        delivery_address TEXT NOT NULL,
        delivery_country VARCHAR(100),
        package_description TEXT,
        weight VARCHAR(100),
        status VARCHAR(50) DEFAULT 'new',
        created_at TIMESTAMP DEFAULT NOW()
      );
    `);
    // PATCH: add user_id if missing (for existing tables)
    await client.query(`
      ALTER TABLE shipment_requests
      ADD COLUMN IF NOT EXISTS user_id UUID REFERENCES users(id) ON DELETE SET NULL;
    `);
    // PATCH: fix status constraint safely
    await client.query(`
      ALTER TABLE shipment_requests
      DROP CONSTRAINT IF EXISTS shipment_requests_status_check;
    `);
    await client.query(`
      ALTER TABLE shipment_requests
      ADD CONSTRAINT shipment_requests_status_check
      CHECK (status IN ('new','processing','converted','rejected'));
    `).catch(() => {}); // ignore if already fine
    console.log('✅ shipment_requests table ready');

    // =============================================
    // 4. SHIPMENTS — create or patch
    // =============================================
    await client.query(`
      CREATE TABLE IF NOT EXISTS shipments (
        id UUID DEFAULT uuid_generate_v4() PRIMARY KEY,
        tracking_id VARCHAR(100) UNIQUE NOT NULL,
        created_by VARCHAR(50) DEFAULT 'admin',
        sender_name VARCHAR(255) NOT NULL,
        sender_phone VARCHAR(100),
        sender_email VARCHAR(255),
        sender_address TEXT,
        receiver_name VARCHAR(255) NOT NULL,
        receiver_phone VARCHAR(100),
        receiver_email VARCHAR(255),
        receiver_address TEXT NOT NULL,
        receiver_country VARCHAR(100) NOT NULL,
        package_description TEXT,
        weight VARCHAR(100),
        service_type VARCHAR(50) DEFAULT 'delivery',
        current_status VARCHAR(100) DEFAULT 'Pending',
        current_location VARCHAR(255),
        estimated_delivery DATE,
        created_at TIMESTAMP DEFAULT NOW(),
        updated_at TIMESTAMP DEFAULT NOW()
      );
    `);
    // PATCH: add new columns to existing shipments table
    await client.query(`ALTER TABLE shipments ADD COLUMN IF NOT EXISTS user_id UUID REFERENCES users(id) ON DELETE SET NULL;`);
    await client.query(`ALTER TABLE shipments ADD COLUMN IF NOT EXISTS request_id UUID REFERENCES shipment_requests(id) ON DELETE SET NULL;`);
    console.log('✅ shipments table ready');

    // =============================================
    // 5. TRACKING UPDATES — create if not exists
    // =============================================
    await client.query(`
      CREATE TABLE IF NOT EXISTS tracking_updates (
        id UUID DEFAULT uuid_generate_v4() PRIMARY KEY,
        shipment_id UUID REFERENCES shipments(id) ON DELETE CASCADE,
        location VARCHAR(255) NOT NULL,
        status VARCHAR(100) NOT NULL,
        note TEXT,
        updated_at TIMESTAMP DEFAULT NOW()
      );
    `);
    console.log('✅ tracking_updates table ready');

    // =============================================
    // 6. CHAT MESSAGES — create or patch
    // =============================================
    await client.query(`
      CREATE TABLE IF NOT EXISTS chat_messages (
        id UUID DEFAULT uuid_generate_v4() PRIMARY KEY,
        session_id VARCHAR(255) NOT NULL,
        sender VARCHAR(50) NOT NULL CHECK (sender IN ('customer','admin')),
        customer_name VARCHAR(255),
        message TEXT NOT NULL,
        is_read BOOLEAN DEFAULT FALSE,
        created_at TIMESTAMP DEFAULT NOW()
      );
    `);
    // PATCH: add user_id to existing chat_messages
    await client.query(`ALTER TABLE chat_messages ADD COLUMN IF NOT EXISTS user_id UUID REFERENCES users(id) ON DELETE SET NULL;`);
    console.log('✅ chat_messages table ready');

    // =============================================
    // 7. NOTIFICATIONS — create if not exists
    // =============================================
    await client.query(`
      CREATE TABLE IF NOT EXISTS notifications (
        id UUID DEFAULT uuid_generate_v4() PRIMARY KEY,
        user_id UUID REFERENCES users(id) ON DELETE CASCADE,
        type VARCHAR(100) NOT NULL,
        title VARCHAR(255) NOT NULL,
        message TEXT NOT NULL,
        is_read BOOLEAN DEFAULT FALSE,
        created_at TIMESTAMP DEFAULT NOW()
      );
    `);
    console.log('✅ notifications table ready');

    // =============================================
    // SEED DEFAULT SUPER ADMIN
    // =============================================
    const bcrypt = require('bcryptjs');
    const existing = await client.query("SELECT id FROM admins WHERE email = 'admin@nexacargo.com'");
    if (existing.rows.length === 0) {
      const hashed = await bcrypt.hash('admin123', 10);
      await client.query(
        `INSERT INTO admins (name, email, password, role) VALUES ($1,$2,$3,$4)`,
        ['Super Admin', 'admin@nexacargo.com', hashed, 'super_admin']
      );
      console.log('✅ Default admin created → admin@nexacargo.com / admin123');
    } else {
      console.log('✅ Admin already exists');
    }

    console.log('🚀 All database tables are ready!');

  } catch (err) {
    console.error('❌ Database setup error:', err.message);
  } finally {
    client.release();
  }
};

pool.connect((err, client, release) => {
  if (err) {
    console.error('❌ Database connection failed:', err.message);
    return;
  }
  release();
  console.log('✅ Connected to Supabase PostgreSQL');
  setupDatabase();
});

module.exports = pool;
