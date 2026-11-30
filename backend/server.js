const express = require("express");
const cors = require("cors");
const bcrypt = require("bcryptjs");
const { Pool } = require("pg");
require("dotenv").config();

const app = express();

app.use(cors());
app.use(express.json());

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: {
    rejectUnauthorized: false,
  },
});

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const VALID_END_REASONS = new Set(["manual", "timeout", "system"]);

const isValidUuid = (value) => typeof value === "string" && UUID_REGEX.test(value);

function calculateDistanceMeters(lat1, lon1, lat2, lon2) {
  const toRad = (deg) => (deg * Math.PI) / 180;
  const earthRadiusMeters = 6371000;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) *
      Math.cos(toRad(lat2)) *
      Math.sin(dLon / 2) *
      Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Math.round(earthRadiusMeters * c);
}

app.get("/uji", (req, res) => {
  res.send("Server Spot-In berhasil menyala!");
});

app.get("/api/cek-db", async (req, res) => {
  try {
    const hasil = await pool.query("SELECT NOW()");
    res.json({
      pesan: "Berhasil menyusup ke Database Supabase",
      waktu_server_database: hasil.rows[0].now,
    });
  } catch (error) {
    console.error("Error database", error.message);
    res.status(500).json({ error: "Gagal terhubung ke database" });
  }
});

// ================= RUANGAN & DETAIL =================

app.get("/api/rooms", async (req, res) => {
  try {
    const result = await pool.query(`
      SELECT r.*,
             COALESCE(COUNT(rs.id) FILTER (WHERE rs.status = 'active'), 0)::int AS occupied_count,
             COALESCE(COUNT(rs.id) FILTER (WHERE rs.status = 'active'), 0)::int AS active_count
      FROM rooms r
      LEFT JOIN room_sessions rs ON rs.room_id = r.id
      GROUP BY r.id
      ORDER BY r.id ASC
    `);

    res.json(result.rows);
  } catch (error) {
    console.error("Error mengambil data ruangan:", error.message);
    res.status(500).json({ error: "Terjadi kesalahan pada server saat mengambil data" });
  }
});

app.get("/api/rooms/:id", async (req, res) => {
  const roomId = Number.parseInt(req.params.id, 10);
  if (Number.isNaN(roomId) || roomId <= 0) {
    return res.status(400).json({ error: "ID ruangan tidak valid." });
  }

  const viewerId = isValidUuid(req.query.user_id) ? req.query.user_id : null;

  try {
    const roomRes = await pool.query("SELECT * FROM rooms WHERE id = $1", [roomId]);
    if (roomRes.rows.length === 0) {
      return res.status(404).json({ error: "Ruangan tidak ditemukan." });
    }
    const room = roomRes.rows[0];

    const sessionsRes = await pool.query(
      `
        SELECT rs.id AS session_id,
               rs.user_id,
               rs.check_in_time,
               rs.last_confirmed_at,
               p.name,
               p.role,
               p.is_visible
        FROM room_sessions rs
        JOIN profiles p ON p.id = rs.user_id
        WHERE rs.room_id = $1 AND rs.status = 'active'
        ORDER BY rs.check_in_time DESC
      `,
      [roomId]
    );

    const friendIds = new Set();
    if (viewerId) {
      const friendsRes = await pool.query(
        `
          SELECT user_id_1, user_id_2
          FROM friendships
          WHERE status = 'accepted' AND (user_id_1 = $1 OR user_id_2 = $1)
        `,
        [viewerId]
      );
      for (const f of friendsRes.rows) {
        friendIds.add(f.user_id_1 === viewerId ? f.user_id_2 : f.user_id_1);
      }
    }

    const activeCount = sessionsRes.rows.length;
    const currentUserSession = viewerId
      ? sessionsRes.rows.find((s) => s.user_id === viewerId) || null
      : null;

    const activeUsers = sessionsRes.rows
      .filter((s) => s.is_visible !== false || s.user_id === viewerId)
      .map((s) => ({
        session_id: s.session_id,
        user_id: s.user_id,
        name: s.name,
        role: s.role || "Mahasiswa",
        check_in_time: s.check_in_time,
        last_confirmed_at: s.last_confirmed_at,
        is_friend: friendIds.has(s.user_id),
        is_me: Boolean(viewerId && s.user_id === viewerId),
      }))
      .sort((a, b) => Number(b.is_friend) - Number(a.is_friend));

    res.json({
      ...room,
      occupied_count: activeCount,
      active_count: activeCount,
      active_users: activeUsers,
      current_user_session: currentUserSession
        ? {
            session_id: currentUserSession.session_id,
            check_in_time: currentUserSession.check_in_time,
            last_confirmed_at: currentUserSession.last_confirmed_at,
          }
        : null,
    });
  } catch (error) {
    console.error("Error mengambil detail ruangan:", error.message);
    res.status(500).json({ error: "Terjadi kesalahan saat mengambil detail ruangan." });
  }
});

// ================= AUTENTIKASI =================

app.post("/api/register", async (req, res) => {
  const { nama, email, password } = req.body;
  try {
    const hashedPassword = await bcrypt.hash(password, 10);
    const newUser = await pool.query(
      "INSERT INTO profiles (name, email, password, role) VALUES ($1, $2, $3, $4) RETURNING id, name, email, role",
      [nama, email, hashedPassword, "Mahasiswa"]
    );
    res.json({ pesan: "Akun berhasil dibuat!", user: newUser.rows[0] });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "Email mungkin sudah terdaftar atau terjadi kesalahan." });
  }
});

app.post("/api/login", async (req, res) => {
  const { email, password } = req.body;
  try {
    const user = await pool.query("SELECT * FROM profiles WHERE email = $1", [email]);
    if (user.rows.length === 0) {
      return res.status(401).json({ error: "Email tidak ditemukan!" });
    }

    const passwordValid = await bcrypt.compare(password, user.rows[0].password);
    if (!passwordValid) {
      return res.status(401).json({ error: "Password salah!" });
    }

    res.json({
      pesan: "Login sukses!",
      user: {
        id: user.rows[0].id,
        name: user.rows[0].name,
        email: user.rows[0].email,
        role: user.rows[0].role,
      },
    });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "Terjadi kesalahan server." });
  }
});

// ================= CHECK-IN, SESI BELAJAR & CHECK-OUT =================

app.post("/api/checkin", async (req, res) => {
  const { user_id, room_id, qr_token, latitude, longitude } = req.body;

  if (!isValidUuid(user_id)) {
    return res.status(400).json({ error: "Data pengguna tidak valid. Silakan login ulang." });
  }

  const rawCode =
    qr_token !== undefined && qr_token !== null
      ? String(qr_token).trim()
      : room_id !== undefined && room_id !== null
        ? String(room_id).trim()
        : "";

  let whereClause = "";
  let lookupValue = null;

  if (isValidUuid(rawCode)) {
    whereClause = "r.qr_code_token = $1";
    lookupValue = rawCode;
  } else if (/^\d+$/.test(rawCode) && Number.parseInt(rawCode, 10) > 0) {
    whereClause = "r.id = $1";
    lookupValue = Number.parseInt(rawCode, 10);
  } else {
    return res.status(400).json({ error: "Kode token QR atau ID ruangan tidak valid." });
  }

  const userLat = Number(latitude);
  const userLng = Number(longitude);
  if (
    latitude === undefined ||
    longitude === undefined ||
    latitude === null ||
    longitude === null ||
    !Number.isFinite(userLat) ||
    !Number.isFinite(userLng)
  ) {
    return res.status(400).json({
      error: "Koordinat GPS wajib dikirim untuk memverifikasi lokasi check-in.",
    });
  }

  try {
    const roomCheck = await pool.query(
      `
        SELECT r.id, r.room_name, r.capacity, r.status,
               r.latitude, r.longitude, r.radius_tolerance,
               COALESCE(COUNT(rs.id), 0)::int AS occupied_count
        FROM rooms r
        LEFT JOIN room_sessions rs
          ON rs.room_id = r.id AND rs.status = 'active'
        WHERE ${whereClause}
        GROUP BY r.id
      `,
      [lookupValue]
    );

    if (roomCheck.rows.length === 0) {
      return res.status(404).json({ error: "Ruangan atau token QR tidak ditemukan." });
    }

    const room = roomCheck.rows[0];
    if (room.status !== "available") {
      return res.status(400).json({ error: "Ruangan sedang tidak tersedia untuk check-in." });
    }

    const distanceMeters = calculateDistanceMeters(
      userLat,
      userLng,
      Number(room.latitude),
      Number(room.longitude)
    );
    const maxRadius = Number(room.radius_tolerance) || 20;

    if (distanceMeters > maxRadius) {
      return res.status(403).json({
        error: `Lokasi kamu berada di luar radius ${room.room_name} (${distanceMeters}m dari lokasi, maksimal ${maxRadius}m).`,
        distance_meters: distanceMeters,
        radius_tolerance: maxRadius,
      });
    }

    const activeSession = await pool.query(
      "SELECT * FROM room_sessions WHERE user_id = $1 AND status = 'active'",
      [user_id]
    );

    if (activeSession.rows.length > 0) {
      const sameRoom = Number(activeSession.rows[0].room_id) === Number(room.id);
      return res.status(400).json({
        error: sameRoom
          ? "Gagal: Kamu sudah check-in di ruangan ini."
          : "Gagal: Kamu masih memiliki sesi aktif di ruang lain. Silakan check-out terlebih dahulu.",
      });
    }

    if (room.occupied_count >= room.capacity) {
      return res.status(409).json({
        error: `Gagal: Kapasitas ${room.room_name} sudah penuh (${room.capacity}/${room.capacity}).`,
      });
    }

    const newSession = await pool.query(
      `
        INSERT INTO room_sessions (user_id, room_id, status, check_in_time, last_confirmed_at)
        VALUES ($1, $2, 'active', NOW(), NOW())
        RETURNING *
      `,
      [user_id, room.id]
    );

    res.status(201).json({
      pesan: `Check-in sukses di ${room.room_name}!`,
      session: newSession.rows[0],
      room: { id: room.id, room_name: room.room_name },
      distance_meters: distanceMeters,
    });
  } catch (error) {
    console.error("Check-in Error", error.message);
    res.status(500).json({ error: "Terjadi kesalahan server saat memproses check-in" });
  }
});

app.get("/api/sessions/active/:userId", async (req, res) => {
  const { userId } = req.params;
  if (!isValidUuid(userId)) {
    return res.status(400).json({ error: "ID pengguna tidak valid." });
  }

  try {
    const result = await pool.query(
      `
        SELECT rs.*,
               r.room_name,
               r.capacity,
               r.image_url,
               r.facilities,
               r.status AS room_status,
               (
                 SELECT COUNT(*)::int
                 FROM room_sessions rs2
                 WHERE rs2.room_id = r.id AND rs2.status = 'active'
               ) AS occupied_count
        FROM room_sessions rs
        JOIN rooms r ON r.id = rs.room_id
        WHERE rs.user_id = $1 AND rs.status = 'active'
        ORDER BY rs.check_in_time DESC
        LIMIT 1
      `,
      [userId]
    );

    res.json({ session: result.rows[0] || null });
  } catch (error) {
    console.error("Error mengambil sesi aktif:", error.message);
    res.status(500).json({ error: "Gagal mengambil data sesi aktif." });
  }
});

app.get("/api/sessions/history/:userId", async (req, res) => {
  const { userId } = req.params;
  if (!isValidUuid(userId)) {
    return res.status(400).json({ error: "ID pengguna tidak valid." });
  }

  try {
    const result = await pool.query(
      `
        SELECT rs.*,
               r.room_name,
               r.image_url,
               r.capacity
        FROM room_sessions rs
        JOIN rooms r ON r.id = rs.room_id
        WHERE rs.user_id = $1 AND rs.status <> 'active'
        ORDER BY COALESCE(rs.ended_at, rs.check_in_time) DESC
        LIMIT 10
      `,
      [userId]
    );

    res.json({ history: result.rows });
  } catch (error) {
    console.error("Error mengambil riwayat sesi:", error.message);
    res.status(500).json({ error: "Gagal mengambil riwayat sesi." });
  }
});

app.post("/api/sessions/confirm", async (req, res) => {
  const { user_id, session_id } = req.body;
  if (!isValidUuid(user_id)) {
    return res.status(400).json({ error: "ID pengguna tidak valid." });
  }

  try {
    const params = [user_id];
    let sessionFilter = "";
    if (session_id !== undefined && session_id !== null) {
      const parsedSessionId = Number.parseInt(session_id, 10);
      if (Number.isNaN(parsedSessionId)) {
        return res.status(400).json({ error: "ID sesi tidak valid." });
      }
      params.push(parsedSessionId);
      sessionFilter = ` AND id = $${params.length}`;
    }

    const result = await pool.query(
      `
        UPDATE room_sessions
        SET last_confirmed_at = NOW()
        WHERE user_id = $1 AND status = 'active'${sessionFilter}
        RETURNING *
      `,
      params
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ error: "Tidak ada sesi aktif untuk dikonfirmasi." });
    }

    res.json({ pesan: "Kehadiran kamu berhasil diperbarui!", session: result.rows[0] });
  } catch (error) {
    console.error("Error konfirmasi sesi:", error.message);
    res.status(500).json({ error: "Gagal memperbarui konfirmasi sesi." });
  }
});

app.post("/api/checkout", async (req, res) => {
  const { user_id, session_id, reason } = req.body;
  const endReason = VALID_END_REASONS.has(reason) ? reason : "manual";

  const hasUserId = user_id !== undefined && user_id !== null;
  const hasSessionId = session_id !== undefined && session_id !== null;

  if (!hasUserId && !hasSessionId) {
    return res.status(400).json({ error: "user_id atau session_id diperlukan untuk check-out." });
  }

  if (hasUserId && !isValidUuid(user_id)) {
    return res.status(400).json({ error: "ID pengguna tidak valid." });
  }

  let parsedSessionId = null;
  if (hasSessionId) {
    parsedSessionId = Number.parseInt(session_id, 10);
    if (Number.isNaN(parsedSessionId)) {
      return res.status(400).json({ error: "ID sesi tidak valid." });
    }
  }

  try {
    const params = [endReason];
    const conditions = ["status = 'active'"];

    if (hasUserId) {
      params.push(user_id);
      conditions.push(`user_id = $${params.length}`);
    }
    if (hasSessionId) {
      params.push(parsedSessionId);
      conditions.push(`id = $${params.length}`);
    }

    const result = await pool.query(
      `
        UPDATE room_sessions
        SET status = 'ended',
            ended_at = NOW(),
            end_reason = $1
        WHERE ${conditions.join(" AND ")}
        RETURNING *
      `,
      params
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ error: "Tidak ada sesi aktif yang ditemukan." });
    }

    res.json({
      pesan: "Check-out berhasil! Sampai jumpa di sesi berikutnya.",
      session: result.rows[0],
    });
  } catch (error) {
    console.error("Check-out Error:", error.message);
    res.status(500).json({ error: "Terjadi kesalahan server saat memproses check-out." });
  }
});

// ================= RADAR TEMAN & FRIENDSHIPS =================

app.get("/api/friends/radar/:userId", async (req, res) => {
  const { userId } = req.params;
  if (!isValidUuid(userId)) {
    return res.status(400).json({ error: "Format user_id tidak valid." });
  }

  try {
    const friendsRes = await pool.query(
      `SELECT
         f.id AS friendship_id,
         p.id AS user_id,
         p.name,
         p.email,
         p.role,
         p.is_visible,
         rs.id AS session_id,
         rs.room_id,
         rs.check_in_time,
         r.room_name,
         r.image_url AS room_image_url
       FROM friendships f
       JOIN profiles p
         ON p.id = CASE WHEN f.user_id_1 = $1 THEN f.user_id_2 ELSE f.user_id_1 END
       LEFT JOIN LATERAL (
         SELECT id, room_id, check_in_time
         FROM room_sessions
         WHERE user_id = p.id AND status = 'active'
         ORDER BY check_in_time DESC
         LIMIT 1
       ) rs ON true
       LEFT JOIN rooms r ON r.id = rs.room_id
       WHERE f.status = 'accepted' AND (f.user_id_1 = $1 OR f.user_id_2 = $1)
       ORDER BY (rs.id IS NOT NULL AND COALESCE(p.is_visible, true)) DESC, p.name ASC`,
      [userId]
    );

    const friends = friendsRes.rows.map((row) => {
      const visible = row.is_visible !== false;
      const hasRoom = Boolean(row.session_id && row.room_id && visible);
      return {
        friendship_id: row.friendship_id,
        user_id: row.user_id,
        name: row.name,
        email: row.email,
        role: row.role || "Mahasiswa",
        is_online_in_room: hasRoom,
        current_room: hasRoom
          ? {
              room_id: row.room_id,
              room_name: row.room_name,
              image_url: row.room_image_url,
              check_in_time: row.check_in_time,
            }
          : null,
      };
    });

    const incomingRes = await pool.query(
      `SELECT f.id AS friendship_id, f.created_at, p.id AS user_id, p.name, p.email, p.role
       FROM friendships f
       JOIN profiles p ON p.id = f.user_id_1
       WHERE f.user_id_2 = $1 AND f.status = 'pending'
       ORDER BY f.created_at DESC`,
      [userId]
    );

    const outgoingRes = await pool.query(
      `SELECT f.id AS friendship_id, f.created_at, p.id AS user_id, p.name, p.email, p.role
       FROM friendships f
       JOIN profiles p ON p.id = f.user_id_2
       WHERE f.user_id_1 = $1 AND f.status = 'pending'
       ORDER BY f.created_at DESC`,
      [userId]
    );

    res.json({
      friends,
      incoming_requests: incomingRes.rows,
      outgoing_requests: outgoingRes.rows,
    });
  } catch (error) {
    console.error("Error mengambil data radar teman:", error.message);
    res.status(500).json({ error: "Gagal memuat data radar teman." });
  }
});

app.get("/api/users/search", async (req, res) => {
  const { q = "", user_id } = req.query;
  const keyword = String(q).trim();

  if (!isValidUuid(user_id)) {
    return res.status(400).json({ error: "user_id tidak valid." });
  }

  try {
    const searchPattern = `%${keyword}%`;
    const result = await pool.query(
      `SELECT
         p.id AS user_id,
         p.name,
         p.email,
         p.role,
         f.id AS friendship_id,
         f.status AS raw_status,
         f.user_id_1
       FROM profiles p
       LEFT JOIN friendships f
         ON (f.user_id_1 = $1 AND f.user_id_2 = p.id)
         OR (f.user_id_2 = $1 AND f.user_id_1 = p.id)
       WHERE p.id <> $1
         AND ($2 = '' OR p.name ILIKE $3 OR p.email ILIKE $3)
       ORDER BY p.name ASC
       LIMIT 20`,
      [user_id, keyword, searchPattern]
    );

    const users = result.rows.map((row) => {
      let friendship_status = "none";
      if (row.raw_status === "accepted") {
        friendship_status = "accepted";
      } else if (row.raw_status === "pending") {
        friendship_status = row.user_id_1 === user_id ? "pending_sent" : "pending_received";
      }
      return {
        user_id: row.user_id,
        name: row.name,
        email: row.email,
        role: row.role || "Mahasiswa",
        friendship_id: row.friendship_id,
        friendship_status,
      };
    });

    res.json({ users });
  } catch (error) {
    console.error("Error mencari pengguna:", error.message);
    res.status(500).json({ error: "Gagal mencari pengguna." });
  }
});

app.post("/api/friends/request", async (req, res) => {
  const { user_id, target_user_id } = req.body;

  if (!isValidUuid(user_id) || !isValidUuid(target_user_id)) {
    return res.status(400).json({ error: "ID pengguna tidak valid." });
  }
  if (user_id === target_user_id) {
    return res.status(400).json({ error: "Tidak bisa menambahkan diri sendiri sebagai teman." });
  }

  try {
    const existingRes = await pool.query(
      `SELECT * FROM friendships
       WHERE (user_id_1 = $1 AND user_id_2 = $2)
          OR (user_id_1 = $2 AND user_id_2 = $1)
       LIMIT 1`,
      [user_id, target_user_id]
    );

    if (existingRes.rows.length > 0) {
      const existing = existingRes.rows[0];
      if (existing.status === "accepted") {
        return res.status(409).json({ error: "Kamu sudah berteman dengan pengguna ini." });
      }
      if (existing.user_id_1 === target_user_id) {
        const updated = await pool.query(
          `UPDATE friendships SET status = 'accepted' WHERE id = $1 RETURNING *`,
          [existing.id]
        );
        return res.json({ pesan: "Permintaan pertemanan diterima!", friendship: updated.rows[0] });
      }
      return res.status(409).json({ error: "Permintaan pertemanan sudah dikirim sebelumnya." });
    }

    const inserted = await pool.query(
      `INSERT INTO friendships (user_id_1, user_id_2, status)
       VALUES ($1, $2, 'pending')
       RETURNING *`,
      [user_id, target_user_id]
    );

    res.status(201).json({
      pesan: "Permintaan pertemanan berhasil dikirim!",
      friendship: inserted.rows[0],
    });
  } catch (error) {
    console.error("Error kirim permintaan teman:", error.message);
    res.status(500).json({ error: "Gagal mengirim permintaan pertemanan." });
  }
});

app.post("/api/friends/respond", async (req, res) => {
  const { friendship_id, user_id, action } = req.body;

  if (!friendship_id || !user_id || !["accept", "reject"].includes(action)) {
    return res.status(400).json({ error: "Parameter permintaan tidak valid." });
  }

  try {
    const check = await pool.query(
      `SELECT * FROM friendships WHERE id = $1 AND user_id_2 = $2 AND status = 'pending'`,
      [friendship_id, user_id]
    );

    if (check.rows.length === 0) {
      return res.status(404).json({ error: "Permintaan pertemanan tidak ditemukan." });
    }

    if (action === "accept") {
      const updated = await pool.query(
        `UPDATE friendships SET status = 'accepted' WHERE id = $1 RETURNING *`,
        [friendship_id]
      );
      return res.json({ pesan: "Permintaan pertemanan diterima!", friendship: updated.rows[0] });
    }

    await pool.query(`DELETE FROM friendships WHERE id = $1`, [friendship_id]);
    res.json({ pesan: "Permintaan pertemanan ditolak." });
  } catch (error) {
    console.error("Error respon permintaan teman:", error.message);
    res.status(500).json({ error: "Gagal memproses permintaan pertemanan." });
  }
});

app.delete("/api/friends/:friendshipId", async (req, res) => {
  const { friendshipId } = req.params;
  const { user_id } = req.query;

  if (!isValidUuid(user_id)) {
    return res.status(400).json({ error: "user_id tidak valid." });
  }

  try {
    const deleted = await pool.query(
      `DELETE FROM friendships
       WHERE id = $1 AND (user_id_1 = $2 OR user_id_2 = $2)
       RETURNING *`,
      [friendshipId, user_id]
    );

    if (deleted.rows.length === 0) {
      return res.status(404).json({ error: "Data pertemanan tidak ditemukan." });
    }

    res.json({ pesan: "Pertemanan berhasil dihapus." });
  } catch (error) {
    console.error("Error hapus teman:", error.message);
    res.status(500).json({ error: "Gagal menghapus pertemanan." });
  }
});

const PORT = process.env.PORT || 5000;
app.listen(PORT, () => {
  console.log(`Server Backend berjalan di http://localhost:${PORT}`);
});
