const express = require("express");
const cors = require("cors");
const bcrypt = require("bcryptjs");
const {Pool} = require("pg");
require("dotenv").config();

const app = express();

app.use(cors());
app.use(express.json());

const pool = new Pool({
    connectionString: process.env.DATABASE_URL,
    ssl: {
        rejectUnauthorized: false
  }
});

app.get("/uji", (req, res) => {
    res.send("Server Spot-In berhasil menyala!");
});

app.get("/api/cek-db", async (req,res) => {
    try {
        const hasil = await pool.query("SELECT NOW()");
        res.json({
            pesan: "Berhasil menyusup ke Database Supabase",
            waktu_server_database: hasil.rows[0].now
        });
    } 
    catch(error) {
        console.error("Error database", error.message);
        res.status(500).json({error : "Gagal terhubung ke database"});
    }
});

app.get('/api/rooms', async (req, res) => {
  try {
    const result = await pool.query(`
      SELECT r.*,
             COUNT(rs.id) FILTER (WHERE rs.status = 'active')::int AS active_count
      FROM rooms r
      LEFT JOIN room_sessions rs ON rs.room_id = r.id
      GROUP BY r.id
      ORDER BY r.id ASC
    `);
    
    res.json(result.rows);
  } catch (error) {
    console.error("Error mengambil data ruangan:", error.message);
    res.status(500).json({ error: 'Terjadi kesalahan pada server saat mengambil data' });
  }
});

// Helper: hitung jarak GPS (meter) menggunakan rumus Haversine
function calculateDistanceMeters(lat1, lon1, lat2, lon2) {
  const R = 6371000; // Radius bumi dalam meter
  const toRad = (deg) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) *
      Math.cos(toRad(lat2)) *
      Math.sin(dLon / 2) *
      Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c;
}

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// Detail ruangan + daftar pengguna yang sedang aktif di ruangan
app.get('/api/rooms/:id', async (req, res) => {
  const { id } = req.params;
  const { user_id } = req.query;

  try {
    const roomRes = await pool.query('SELECT * FROM rooms WHERE id = $1', [id]);
    if (roomRes.rows.length === 0) {
      return res.status(404).json({ error: 'Ruangan tidak ditemukan.' });
    }
    const room = roomRes.rows[0];

    const sessionsRes = await pool.query(
      `SELECT rs.id AS session_id, rs.user_id, rs.check_in_time, rs.last_confirmed_at,
              p.name, p.role, p.is_visible
       FROM room_sessions rs
       JOIN profiles p ON p.id = rs.user_id
       WHERE rs.room_id = $1 AND rs.status = 'active'
       ORDER BY rs.check_in_time DESC`,
      [id]
    );

    let friendIds = new Set();
    if (user_id && UUID_REGEX.test(user_id)) {
      const friendsRes = await pool.query(
        `SELECT user_id_1, user_id_2 FROM friendships
         WHERE status = 'accepted' AND (user_id_1 = $1 OR user_id_2 = $1)`,
        [user_id]
      );
      for (const f of friendsRes.rows) {
        friendIds.add(f.user_id_1 === user_id ? f.user_id_2 : f.user_id_1);
      }
    }

    const activeCount = sessionsRes.rows.length;
    const currentUserSession = user_id
      ? sessionsRes.rows.find((s) => s.user_id === user_id) || null
      : null;

    const activeUsers = sessionsRes.rows
      .filter((s) => s.is_visible !== false || s.user_id === user_id)
      .map((s) => ({
        session_id: s.session_id,
        user_id: s.user_id,
        name: s.name,
        role: s.role || 'Mahasiswa',
        check_in_time: s.check_in_time,
        is_friend: friendIds.has(s.user_id),
        is_me: s.user_id === user_id,
      }));

    res.json({
      ...room,
      active_count: activeCount,
      active_users: activeUsers,
      current_user_session: currentUserSession
        ? {
            session_id: currentUserSession.session_id,
            check_in_time: currentUserSession.check_in_time,
          }
        : null,
    });
  } catch (error) {
    console.error("Error mengambil detail ruangan:", error.message);
    res.status(500).json({ error: 'Terjadi kesalahan saat mengambil detail ruangan.' });
  }
});

// Cek sesi aktif milik user
app.get('/api/sessions/active/:userId', async (req, res) => {
  const { userId } = req.params;
  if (!UUID_REGEX.test(userId)) {
    return res.status(400).json({ error: 'Format user_id tidak valid.' });
  }
  try {
    const result = await pool.query(
      `SELECT rs.*, r.room_name, r.capacity, r.image_url
       FROM room_sessions rs
       JOIN rooms r ON r.id = rs.room_id
       WHERE rs.user_id = $1 AND rs.status = 'active'
       ORDER BY rs.check_in_time DESC
       LIMIT 1`,
      [userId]
    );
    res.json({ session: result.rows[0] || null });
  } catch (error) {
    console.error("Error cek sesi aktif:", error.message);
    res.status(500).json({ error: 'Gagal memeriksa sesi aktif.' });
  }
});

// Check-in ke ruangan dengan verifikasi QR Code + GPS ketat
app.post('/api/checkin', async (req, res) => {
  const { user_id, qr_token, room_id, latitude, longitude } = req.body;

  if (!user_id || !UUID_REGEX.test(String(user_id))) {
    return res.status(400).json({ error: 'User tidak valid. Silakan login ulang.' });
  }

  const userLat = Number(latitude);
  const userLon = Number(longitude);
  if (
    latitude === undefined ||
    longitude === undefined ||
    Number.isNaN(userLat) ||
    Number.isNaN(userLon)
  ) {
    return res.status(400).json({
      error: 'Lokasi GPS wajib aktif untuk verifikasi check-in. Izinkan akses lokasi di browser kamu.',
    });
  }

  try {
    let roomRes;
    const rawCode = qr_token !== undefined && qr_token !== null ? String(qr_token).trim() : '';

    if (rawCode) {
      if (UUID_REGEX.test(rawCode)) {
        roomRes = await pool.query('SELECT * FROM rooms WHERE qr_code_token = $1', [rawCode]);
      } else if (/^\d+$/.test(rawCode)) {
        roomRes = await pool.query('SELECT * FROM rooms WHERE id = $1', [parseInt(rawCode, 10)]);
      } else {
        return res.status(404).json({ error: 'Format kode QR tidak dikenali.' });
      }
    } else if (room_id !== undefined && room_id !== null && /^\d+$/.test(String(room_id))) {
      roomRes = await pool.query('SELECT * FROM rooms WHERE id = $1', [parseInt(room_id, 10)]);
    } else {
      return res.status(400).json({ error: 'Kode QR atau ID ruangan harus diisi.' });
    }

    if (roomRes.rows.length === 0) {
      return res.status(404).json({ error: 'Ruangan tidak ditemukan untuk kode QR tersebut.' });
    }

    const room = roomRes.rows[0];
    if (room.status && room.status !== 'available') {
      return res.status(400).json({ error: `Ruangan ${room.room_name} sedang tidak tersedia.` });
    }

    // Validasi GPS ketat sesuai radius_tolerance ruangan
    const roomLat = Number(room.latitude);
    const roomLon = Number(room.longitude);
    const radiusTolerance = Number(room.radius_tolerance) || 20;
    const distance = calculateDistanceMeters(userLat, userLon, roomLat, roomLon);

    if (distance > radiusTolerance) {
      const roundedDistance = Math.round(distance);
      return res.status(403).json({
        error: `Lokasi kamu berada ${roundedDistance}m dari ${room.room_name}. Kamu harus berada dalam radius ${radiusTolerance}m untuk check-in.`,
        distance_meters: roundedDistance,
        radius_tolerance: radiusTolerance,
      });
    }

    // Cek apakah user sudah punya sesi aktif di ruangan yang sama
    const existingSameRoom = await pool.query(
      `SELECT * FROM room_sessions WHERE user_id = $1 AND room_id = $2 AND status = 'active' LIMIT 1`,
      [user_id, room.id]
    );
    if (existingSameRoom.rows.length > 0) {
      return res.json({
        pesan: `Kamu sudah check-in di ${room.room_name}.`,
        session: existingSameRoom.rows[0],
        room,
        distance_meters: Math.round(distance),
      });
    }

    // Cek kapasitas ruangan
    const countRes = await pool.query(
      `SELECT COUNT(*)::int AS total FROM room_sessions WHERE room_id = $1 AND status = 'active'`,
      [room.id]
    );
    if (countRes.rows[0].total >= room.capacity) {
      return res.status(409).json({
        error: `Maaf, kapasitas ${room.room_name} sudah penuh (${room.capacity}/${room.capacity}).`,
      });
    }

    // Akhiri sesi aktif sebelumnya jika user berpindah ruangan
    await pool.query(
      `UPDATE room_sessions
       SET status = 'ended', ended_at = NOW(), end_reason = 'switch_room'
       WHERE user_id = $1 AND status = 'active'`,
      [user_id]
    );

    const newSession = await pool.query(
      `INSERT INTO room_sessions (user_id, room_id, status, check_in_time, last_confirmed_at)
       VALUES ($1, $2, 'active', NOW(), NOW())
       RETURNING *`,
      [user_id, room.id]
    );

    res.status(201).json({
      pesan: `Berhasil check-in di ${room.room_name}!`,
      session: newSession.rows[0],
      room,
      distance_meters: Math.round(distance),
    });
  } catch (error) {
    console.error("Error check-in:", error.message);
    res.status(500).json({ error: 'Terjadi kesalahan server saat proses check-in.' });
  }
});

// Check-out manual dari sesi aktif
app.post('/api/checkout', async (req, res) => {
  const { user_id, session_id } = req.body;

  if (!user_id && !session_id) {
    return res.status(400).json({ error: 'user_id atau session_id diperlukan untuk check-out.' });
  }

  try {
    let result;
    if (session_id) {
      result = await pool.query(
        `UPDATE room_sessions
         SET status = 'ended', ended_at = NOW(), end_reason = 'manual_checkout'
         WHERE id = $1 AND status = 'active'
         RETURNING *`,
        [session_id]
      );
    } else {
      result = await pool.query(
        `UPDATE room_sessions
         SET status = 'ended', ended_at = NOW(), end_reason = 'manual_checkout'
         WHERE user_id = $1 AND status = 'active'
         RETURNING *`,
        [user_id]
      );
    }

    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Tidak ada sesi aktif yang ditemukan.' });
    }

    res.json({
      pesan: 'Berhasil check-out dari ruangan.',
      session: result.rows[0],
    });
  } catch (error) {
    console.error("Error check-out:", error.message);
    res.status(500).json({ error: 'Terjadi kesalahan server saat check-out.' });
  }
});

app.post('/api/register', async (req, res) => {
  const { nama, email, password } = req.body;
  try {
    const hashedPassword = await bcrypt.hash(password, 10);
    const newUser = await pool.query(
      'INSERT INTO profiles (name, email, password, role) VALUES ($1, $2, $3, $4) RETURNING id, name, email',
      [nama, email, hashedPassword, 'Mahasiswa']
    );
    res.json({ pesan: "Akun berhasil dibuat!", user: newUser.rows[0] });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "Email mungkin sudah terdaftar atau terjadi kesalahan." });
  }
});

app.post('/api/login', async (req, res) => {
  const { email, password } = req.body;
  try {
    const user = await pool.query('SELECT * FROM profiles WHERE email = $1', [email]);
    if (user.rows.length === 0) {
      return res.status(401).json({ error: "Email tidak ditemukan!" });
    }

    const passwordValid = await bcrypt.compare(password, user.rows[0].password);
    if (!passwordValid) {
      return res.status(401).json({ error: "Password salah!" });
    }

    res.json({ pesan: "Login sukses!", user: { id: user.rows[0].id, name: user.rows[0].name } });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "Terjadi kesalahan server." });
  }
});

const PORT = process.env.PORT || 5000;
app.listen(PORT, () => {
    console.log(`Server Backend berjalan di https://localhost:${PORT}`);
});