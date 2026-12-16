const express = require("express");
const cors = require("cors");
const bcrypt = require("bcryptjs");
const crypto = require("node:crypto");
const { Pool } = require("pg");
require("dotenv").config();

const app = express();

app.use(cors());
app.use(express.json({ limit: "1mb" }));

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: {
    rejectUnauthorized: false,
  },
});

// ================= KONSTANTA & KONFIGURASI =================

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const SHORT_QR_REGEX = /^(?:SPOT-)?([0-9a-f]{8})$/i;
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const VALID_END_REASONS = new Set(["manual", "timeout", "system"]);
const ADMIN_ROLES = new Set(["Admin", "Asisten Lab", "admin"]);

const SESSION_TIMEOUT_MINUTES = Math.max(15, Number(process.env.SESSION_TIMEOUT_MINUTES) || 120);
const SESSION_WARNING_MINUTES = Math.max(
  5,
  Math.min(
    SESSION_TIMEOUT_MINUTES - 5,
    Number(process.env.SESSION_WARNING_MINUTES) || SESSION_TIMEOUT_MINUTES - 30
  )
);
const TOKEN_TTL_MS = 7 * 24 * 60 * 60 * 1000; // 7 hari
const ADMIN_ACCESS_CODE = process.env.ADMIN_ACCESS_CODE || "SPOTIN-ITS";

const AUTH_SECRET =
  process.env.AUTH_SECRET ||
  process.env.JWT_SECRET ||
  crypto
    .createHash("sha256")
    .update(`spotin-auth:${process.env.DATABASE_URL || "local-dev-secret"}`)
    .digest("hex");

const isValidUuid = (value) => typeof value === "string" && UUID_REGEX.test(value);

function makeShortQrCode(qrUuid) {
  if (!qrUuid) return "";
  const clean = String(qrUuid).replace(/-/g, "").slice(0, 8).toUpperCase();
  return `SPOT-${clean}`;
}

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

// ================= STATELESS AUTH TOKEN (HMAC-SHA256) =================

function signAuthToken(user) {
  const payload = {
    sub: user.id,
    email: user.email,
    role: user.role || "Mahasiswa",
    exp: Date.now() + TOKEN_TTL_MS,
  };
  const encoded = Buffer.from(JSON.stringify(payload)).toString("base64url");
  const sig = crypto.createHmac("sha256", AUTH_SECRET).update(encoded).digest("base64url");
  return `${encoded}.${sig}`;
}

function verifyAuthToken(token) {
  if (typeof token !== "string" || !token.includes(".")) return null;
  const [encoded, sig] = token.split(".");
  if (!encoded || !sig) return null;

  const expectedSig = crypto.createHmac("sha256", AUTH_SECRET).update(encoded).digest("base64url");
  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return null;
  }

  try {
    const payload = JSON.parse(Buffer.from(encoded, "base64url").toString("utf8"));
    if (!payload || !isValidUuid(payload.sub) || typeof payload.exp !== "number") {
      return null;
    }
    if (Date.now() > payload.exp) {
      return null;
    }
    return payload;
  } catch {
    return null;
  }
}

function attachAuthUser(req, _res, next) {
  const header = req.headers.authorization || "";
  if (header.startsWith("Bearer ")) {
    const rawToken = header.slice(7).trim();
    const verified = verifyAuthToken(rawToken);
    if (verified) {
      req.authUser = verified;
    } else {
      req.authTokenInvalid = true;
    }
  }
  next();
}

function requireAuth(req, res, next) {
  if (!req.authUser) {
    return res.status(401).json({
      error: "Sesi login telah berakhir atau tidak valid. Silakan login kembali.",
      code: "AUTH_REQUIRED",
    });
  }
  next();
}

async function requireAdmin(req, res, next) {
  if (!req.authUser) {
    return res.status(401).json({
      error: "Sesi login tidak valid. Silakan login kembali.",
      code: "AUTH_REQUIRED",
    });
  }

  try {
    const result = await pool.query("SELECT role FROM profiles WHERE id = $1", [req.authUser.sub]);
    const currentRole = result.rows[0]?.role;
    if (!ADMIN_ROLES.has(currentRole)) {
      return res.status(403).json({
        error: "Akses ditolak. Fitur ini khusus untuk Admin atau Asisten Lab.",
      });
    }
    req.authUser.role = currentRole;
    next();
  } catch (err) {
    console.error("Error verifikasi role admin:", err.message);
    res.status(500).json({ error: "Gagal memverifikasi hak akses." });
  }
}

app.use(attachAuthUser);

// ================= HELPER METADATA SESI & SWEEPER OTOMATIS =================

function enrichSessionTiming(session) {
  if (!session) return null;
  const baseTime = new Date(session.last_confirmed_at || session.check_in_time).getTime();
  const now = Date.now();
  const timeoutMs = SESSION_TIMEOUT_MINUTES * 60 * 1000;
  const warningMs = SESSION_WARNING_MINUTES * 60 * 1000;
  const expiresAtMs = baseTime + timeoutMs;
  const warningAtMs = baseTime + warningMs;
  const remainingSeconds = Math.max(0, Math.floor((expiresAtMs - now) / 1000));

  return {
    ...session,
    expires_at: new Date(expiresAtMs).toISOString(),
    warning_at: new Date(warningAtMs).toISOString(),
    remaining_seconds: remainingSeconds,
    needs_confirmation: now >= warningAtMs,
    timeout_minutes: SESSION_TIMEOUT_MINUTES,
  };
}

let lastSweepAt = 0;

async function expireStaleSessions(force = false) {
  const now = Date.now();
  if (!force && now - lastSweepAt < 15000) {
    return 0;
  }
  lastSweepAt = now;

  try {
    const expiredRes = await pool.query(
      `
        UPDATE room_sessions
        SET status = 'expired',
            ended_at = NOW(),
            end_reason = 'timeout'
        WHERE status = 'active'
          AND COALESCE(last_confirmed_at, check_in_time) < NOW() - ($1::int * INTERVAL '1 minute')
        RETURNING id, user_id, room_id, last_confirmed_at, check_in_time, ended_at
      `,
      [SESSION_TIMEOUT_MINUTES]
    );

    if (expiredRes.rows.length > 0) {
      for (const row of expiredRes.rows) {
        await pool
          .query(
            `
              INSERT INTO session_logs (session_id, prompt_time, expires_at, responded_at, response)
              VALUES (
                $1,
                COALESCE($2, $3),
                $4,
                $4,
                'timeout'
              )
            `,
            [row.id, row.last_confirmed_at, row.check_in_time, row.ended_at]
          )
          .catch(() => {});
      }
      console.log(
        `[Auto-Sweeper] Mengakhiri ${expiredRes.rows.length} sesi gantung (> ${SESSION_TIMEOUT_MINUTES} menit tanpa konfirmasi).`
      );
    }

    return expiredRes.rows.length;
  } catch (error) {
    console.error("[Auto-Sweeper] Gagal membersihkan sesi gantung:", error.message);
    return 0;
  }
}

async function initDatabase() {
  try {
    await pool.query("ALTER TABLE profiles ADD COLUMN IF NOT EXISTS bio TEXT DEFAULT ''");
  } catch (err) {
    console.warn("Info skema bio:", err.message);
  }

  // Isi fasilitas awal untuk ruangan kampus jika array fasilitas masih kosong
  const defaultFacilitiesByKeyword = [
    { match: "A234", items: ["Wi-Fi Eduroam", "AC Dingin", "Stopkontak Meja", "Meja Diskusi"] },
    { match: "B201", items: ["Wi-Fi Eduroam", "AC Dingin", "Stopkontak Meja", "Proyektor"] },
    { match: "HIMATEKKOM", items: ["Wi-Fi Kampus", "Stopkontak", "Dispenser Air", "Area Diskusi"] },
    { match: "A235", items: ["Wi-Fi Eduroam", "AC Dingin", "Stopkontak Meja", "Ruang Tenang"] },
  ];

  try {
    const emptyFacilityRooms = await pool.query(
      "SELECT id, room_name FROM rooms WHERE facilities IS NULL OR cardinality(facilities) = 0"
    );
    for (const room of emptyFacilityRooms.rows) {
      const preset = defaultFacilitiesByKeyword.find((entry) =>
        room.room_name.toUpperCase().includes(entry.match)
      );
      const facilities = preset
        ? preset.items
        : ["Wi-Fi Kampus", "AC Dingin", "Stopkontak"];
      await pool.query("UPDATE rooms SET facilities = $1 WHERE id = $2", [facilities, room.id]);
    }
  } catch (err) {
    console.warn("Info inisialisasi fasilitas ruangan:", err.message);
  }

  await expireStaleSessions(true);
}

// ================= HEALTH CHECK =================

app.get("/uji", (_req, res) => {
  res.send("Server Spot-In berhasil menyala!");
});

app.get("/api/cek-db", async (_req, res) => {
  try {
    const hasil = await pool.query("SELECT NOW()");
    res.json({
      pesan: "Terhubung ke Database Spot-In",
      waktu_server_database: hasil.rows[0].now,
      session_timeout_minutes: SESSION_TIMEOUT_MINUTES,
    });
  } catch (error) {
    console.error("Error database:", error.message);
    res.status(500).json({ error: "Gagal terhubung ke database" });
  }
});

// ================= RUANGAN & DETAIL (TANPA BOCOR QR TOKEN) =================

const PUBLIC_ROOM_COLUMNS = `
  r.id,
  r.room_name,
  r.capacity,
  r.latitude,
  r.longitude,
  r.radius_tolerance,
  r.status,
  r.facilities,
  r.image_url,
  r.created_at
`;

app.get("/api/rooms", async (req, res) => {
  await expireStaleSessions();

  const viewerId =
    req.authUser?.sub || (isValidUuid(req.query.user_id) ? req.query.user_id : null);

  try {
    const result = await pool.query(
      `
        SELECT ${PUBLIC_ROOM_COLUMNS},
               COALESCE(COUNT(rs.id) FILTER (WHERE rs.status = 'active'), 0)::int AS occupied_count,
               COALESCE(COUNT(rs.id) FILTER (WHERE rs.status = 'active'), 0)::int AS active_count,
               COALESCE(BOOL_OR(rs.user_id = $1 AND rs.status = 'active'), false) AS is_my_active_room,
               COALESCE(
                 COUNT(rs.id) FILTER (
                   WHERE rs.status = 'active'
                     AND $1::uuid IS NOT NULL
                     AND rs.user_id IN (
                       SELECT CASE WHEN f.user_id_1 = $1 THEN f.user_id_2 ELSE f.user_id_1 END
                       FROM friendships f
                       JOIN profiles fp
                         ON fp.id = CASE WHEN f.user_id_1 = $1 THEN f.user_id_2 ELSE f.user_id_1 END
                       WHERE f.status = 'accepted'
                         AND (f.user_id_1 = $1 OR f.user_id_2 = $1)
                         AND COALESCE(fp.is_visible, true) = true
                     )
                 ),
                 0
               )::int AS friends_count
        FROM rooms r
        LEFT JOIN room_sessions rs ON rs.room_id = r.id
        GROUP BY r.id
        ORDER BY (r.status = 'available') DESC, r.id ASC
      `,
      [viewerId]
    );

    res.json(result.rows);
  } catch (error) {
    console.error("Error mengambil data ruangan:", error.message);
    res.status(500).json({ error: "Terjadi kesalahan pada server saat mengambil data ruangan." });
  }
});

app.get("/api/rooms/:id", async (req, res) => {
  const roomId = Number.parseInt(req.params.id, 10);
  if (Number.isNaN(roomId) || roomId <= 0) {
    return res.status(400).json({ error: "ID ruangan tidak valid." });
  }

  await expireStaleSessions();

  const viewerId =
    req.authUser?.sub || (isValidUuid(req.query.user_id) ? req.query.user_id : null);

  try {
    const roomRes = await pool.query(
      `SELECT ${PUBLIC_ROOM_COLUMNS} FROM rooms r WHERE r.id = $1`,
      [roomId]
    );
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
               p.is_visible,
               COALESCE(p.bio, '') AS bio
        FROM room_sessions rs
        JOIN profiles p ON p.id = rs.user_id
        WHERE rs.room_id = $1 AND rs.status = 'active'
        ORDER BY rs.check_in_time DESC
      `,
      [roomId]
    );

    const friendshipMap = new Map();
    if (viewerId) {
      const friendsRes = await pool.query(
        `
          SELECT id, user_id_1, user_id_2, status
          FROM friendships
          WHERE user_id_1 = $1 OR user_id_2 = $1
        `,
        [viewerId]
      );
      for (const f of friendsRes.rows) {
        const otherId = f.user_id_1 === viewerId ? f.user_id_2 : f.user_id_1;
        let relation = "none";
        if (f.status === "accepted") {
          relation = "accepted";
        } else if (f.status === "pending") {
          relation = f.user_id_1 === viewerId ? "pending_sent" : "pending_received";
        }
        friendshipMap.set(otherId, { friendship_id: f.id, status: relation });
      }
    }

    const activeCount = sessionsRes.rows.length;
    const hiddenCount = sessionsRes.rows.filter(
      (s) => s.is_visible === false && s.user_id !== viewerId
    ).length;

    const currentUserSessionRaw = viewerId
      ? sessionsRes.rows.find((s) => s.user_id === viewerId) || null
      : null;

    const activeUsers = sessionsRes.rows
      .filter((s) => s.is_visible !== false || s.user_id === viewerId)
      .map((s) => {
        const rel = friendshipMap.get(s.user_id);
        const isMe = Boolean(viewerId && s.user_id === viewerId);
        return {
          session_id: s.session_id,
          user_id: s.user_id,
          name: s.name,
          role: s.role || "Mahasiswa",
          bio: s.bio || "",
          is_visible: s.is_visible !== false,
          check_in_time: s.check_in_time,
          last_confirmed_at: s.last_confirmed_at,
          is_friend: rel?.status === "accepted",
          friendship_status: isMe ? "self" : rel?.status || "none",
          friendship_id: rel?.friendship_id || null,
          is_me: isMe,
        };
      })
      .sort((a, b) => {
        if (a.is_me !== b.is_me) return Number(b.is_me) - Number(a.is_me);
        return Number(b.is_friend) - Number(a.is_friend);
      });

    const enrichedMySession = currentUserSessionRaw
      ? enrichSessionTiming({
          id: currentUserSessionRaw.session_id,
          session_id: currentUserSessionRaw.session_id,
          check_in_time: currentUserSessionRaw.check_in_time,
          last_confirmed_at: currentUserSessionRaw.last_confirmed_at,
        })
      : null;

    res.json({
      ...room,
      occupied_count: activeCount,
      active_count: activeCount,
      hidden_users_count: hiddenCount,
      active_users: activeUsers,
      current_user_session: enrichedMySession,
    });
  } catch (error) {
    console.error("Error mengambil detail ruangan:", error.message);
    res.status(500).json({ error: "Terjadi kesalahan saat mengambil detail ruangan." });
  }
});

// ================= AUTENTIKASI =================

app.post("/api/register", async (req, res) => {
  const rawName = String(req.body.nama ?? req.body.name ?? "").trim();
  const normalizedEmail = String(req.body.email ?? "").trim().toLowerCase();
  const rawPassword = String(req.body.password ?? "");

  if (rawName.length < 2 || rawName.length > 80) {
    return res.status(400).json({ error: "Nama lengkap wajib diisi (2–80 karakter)." });
  }
  if (!EMAIL_REGEX.test(normalizedEmail)) {
    return res.status(400).json({ error: "Format email kampus tidak valid." });
  }
  if (rawPassword.length < 6) {
    return res.status(400).json({ error: "Password minimal harus 6 karakter." });
  }

  try {
    const existing = await pool.query(
      "SELECT id FROM profiles WHERE LOWER(email) = LOWER($1) LIMIT 1",
      [normalizedEmail]
    );
    if (existing.rows.length > 0) {
      return res.status(409).json({ error: "Email ini sudah terdaftar. Silakan langsung Login." });
    }

    const hashedPassword = await bcrypt.hash(rawPassword, 10);
    const newUser = await pool.query(
      `INSERT INTO profiles (name, email, password, role, is_visible)
       VALUES ($1, $2, $3, $4, true)
       RETURNING id, name, email, role, is_visible, COALESCE(bio, '') AS bio`,
      [rawName, normalizedEmail, hashedPassword, "Mahasiswa"]
    );

    const user = newUser.rows[0];
    const token = signAuthToken(user);

    res.status(201).json({
      pesan: "Akun berhasil dibuat!",
      token,
      user,
    });
  } catch (error) {
    if (error.code === "23505") {
      return res.status(409).json({ error: "Email ini sudah terdaftar. Silakan langsung Login." });
    }
    console.error("Register error:", error.message);
    res.status(500).json({ error: "Terjadi kesalahan server saat mendaftarkan akun." });
  }
});

app.post("/api/login", async (req, res) => {
  const normalizedEmail = String(req.body.email ?? "").trim().toLowerCase();
  const rawPassword = String(req.body.password ?? "");

  if (!normalizedEmail || !rawPassword) {
    return res.status(400).json({ error: "Email dan password wajib diisi." });
  }

  try {
    const userRes = await pool.query(
      "SELECT id, name, email, password, role, is_visible, COALESCE(bio, '') AS bio FROM profiles WHERE LOWER(email) = LOWER($1) LIMIT 1",
      [normalizedEmail]
    );
    if (userRes.rows.length === 0) {
      return res.status(401).json({ error: "Email tidak ditemukan!" });
    }

    const dbUser = userRes.rows[0];
    const passwordValid = await bcrypt.compare(rawPassword, dbUser.password || "");
    if (!passwordValid) {
      return res.status(401).json({ error: "Password salah!" });
    }

    const safeUser = {
      id: dbUser.id,
      name: dbUser.name,
      email: dbUser.email,
      role: dbUser.role || "Mahasiswa",
      is_visible: dbUser.is_visible !== false,
      bio: dbUser.bio || "",
    };
    const token = signAuthToken(safeUser);

    res.json({
      pesan: "Login sukses!",
      token,
      user: safeUser,
    });
  } catch (error) {
    console.error("Login error:", error.message);
    res.status(500).json({ error: "Terjadi kesalahan server." });
  }
});

// ================= PROFIL, PRIVASI & NOTIFIKASI =================

app.get("/api/profile/:userId", requireAuth, async (req, res) => {
  const { userId } = req.params;
  if (!isValidUuid(userId)) {
    return res.status(400).json({ error: "ID pengguna tidak valid." });
  }
  if (req.authUser.sub !== userId) {
    return res.status(403).json({ error: "Tidak diizinkan mengakses pengaturan profil pengguna lain." });
  }

  await expireStaleSessions();

  try {
    const [profileRes, statsRes, friendsCountRes] = await Promise.all([
      pool.query(
        `SELECT id, name, email, role, is_visible, COALESCE(bio, '') AS bio, created_at
         FROM profiles WHERE id = $1`,
        [userId]
      ),
      pool.query(
        `SELECT
           COUNT(*)::int AS total_sessions,
           COALESCE(
             SUM(
               GREATEST(
                 0,
                 EXTRACT(EPOCH FROM (COALESCE(ended_at, NOW()) - check_in_time)) / 60
               )
             ),
             0
           )::int AS total_study_minutes
         FROM room_sessions
         WHERE user_id = $1`,
        [userId]
      ),
      pool.query(
        `SELECT
           COUNT(*) FILTER (WHERE status = 'accepted')::int AS total_friends,
           COUNT(*) FILTER (WHERE status = 'pending' AND user_id_2 = $1)::int AS incoming_requests
         FROM friendships
         WHERE user_id_1 = $1 OR user_id_2 = $1`,
        [userId]
      ),
    ]);

    if (profileRes.rows.length === 0) {
      return res.status(404).json({ error: "Profil pengguna tidak ditemukan." });
    }

    res.json({
      profile: {
        ...profileRes.rows[0],
        is_visible: profileRes.rows[0].is_visible !== false,
      },
      stats: {
        total_sessions: statsRes.rows[0]?.total_sessions || 0,
        total_study_minutes: statsRes.rows[0]?.total_study_minutes || 0,
        total_friends: friendsCountRes.rows[0]?.total_friends || 0,
        incoming_requests: friendsCountRes.rows[0]?.incoming_requests || 0,
      },
    });
  } catch (error) {
    console.error("Error memuat profil:", error.message);
    res.status(500).json({ error: "Gagal memuat data profil." });
  }
});

app.put("/api/profile", requireAuth, async (req, res) => {
  const userId = req.authUser.sub;
  const rawName = req.body.name !== undefined ? String(req.body.name).trim() : undefined;
  const rawBio = req.body.bio !== undefined ? String(req.body.bio).trim() : undefined;
  const rawVisible = req.body.is_visible;

  if (rawName !== undefined && (rawName.length < 2 || rawName.length > 80)) {
    return res.status(400).json({ error: "Nama wajib 2 hingga 80 karakter." });
  }
  if (rawBio !== undefined && rawBio.length > 250) {
    return res.status(400).json({ error: "Bio maksimal 250 karakter." });
  }
  if (rawVisible !== undefined && typeof rawVisible !== "boolean") {
    return res.status(400).json({ error: "Nilai visibilitas harus berupa boolean." });
  }

  try {
    const currentRes = await pool.query(
      "SELECT name, COALESCE(bio, '') AS bio, is_visible FROM profiles WHERE id = $1",
      [userId]
    );
    if (currentRes.rows.length === 0) {
      return res.status(404).json({ error: "Profil tidak ditemukan." });
    }

    const current = currentRes.rows[0];
    const nextName = rawName !== undefined ? rawName : current.name;
    const nextBio = rawBio !== undefined ? rawBio : current.bio;
    const nextVisible = rawVisible !== undefined ? rawVisible : current.is_visible !== false;

    const updated = await pool.query(
      `UPDATE profiles
       SET name = $1,
           bio = $2,
           is_visible = $3
       WHERE id = $4
       RETURNING id, name, email, role, is_visible, COALESCE(bio, '') AS bio`,
      [nextName, nextBio, nextVisible, userId]
    );

    res.json({
      pesan: "Profil berhasil diperbarui!",
      user: updated.rows[0],
    });
  } catch (error) {
    console.error("Error update profil:", error.message);
    res.status(500).json({ error: "Gagal memperbarui profil." });
  }
});

app.post("/api/profile/role", requireAuth, async (req, res) => {
  const userId = req.authUser.sub;
  const { target_role, access_code } = req.body;

  if (target_role === "Mahasiswa") {
    try {
      const updated = await pool.query(
        `UPDATE profiles SET role = 'Mahasiswa' WHERE id = $1
         RETURNING id, name, email, role, is_visible, COALESCE(bio, '') AS bio`,
        [userId]
      );
      const user = updated.rows[0];
      return res.json({
        pesan: "Peran akun dikembalikan menjadi Mahasiswa.",
        user,
        token: signAuthToken(user),
      });
    } catch (error) {
      console.error("Error ubah role:", error.message);
      return res.status(500).json({ error: "Gagal memperbarui peran akun." });
    }
  }

  if (!["Asisten Lab", "Admin"].includes(target_role)) {
    return res.status(400).json({ error: "Peran tujuan tidak valid." });
  }

  if (String(access_code || "").trim() !== ADMIN_ACCESS_CODE) {
    return res.status(403).json({
      error: "Kode akses pengelola lab salah.",
    });
  }

  try {
    const updated = await pool.query(
      `UPDATE profiles SET role = $1 WHERE id = $2
       RETURNING id, name, email, role, is_visible, COALESCE(bio, '') AS bio`,
      [target_role, userId]
    );
    const user = updated.rows[0];
    res.json({
      pesan: `Mode ${target_role} berhasil diaktifkan!`,
      user,
      token: signAuthToken(user),
    });
  } catch (error) {
    console.error("Error aktivasi pengelola:", error.message);
    res.status(500).json({ error: "Gagal mengaktifkan akses pengelola." });
  }
});

app.get("/api/notifications", requireAuth, async (req, res) => {
  const userId = req.authUser.sub;
  await expireStaleSessions();

  try {
    const [activeRes, incomingRes, recentExpiredRes] = await Promise.all([
      pool.query(
        `SELECT rs.*, r.room_name
         FROM room_sessions rs
         JOIN rooms r ON r.id = rs.room_id
         WHERE rs.user_id = $1 AND rs.status = 'active'
         ORDER BY rs.check_in_time DESC
         LIMIT 1`,
        [userId]
      ),
      pool.query(
        `SELECT f.id AS friendship_id, f.created_at, p.id AS user_id, p.name, p.email
         FROM friendships f
         JOIN profiles p ON p.id = f.user_id_1
         WHERE f.user_id_2 = $1 AND f.status = 'pending'
         ORDER BY f.created_at DESC`,
        [userId]
      ),
      pool.query(
        `SELECT rs.id, rs.room_id, rs.ended_at, r.room_name
         FROM room_sessions rs
         JOIN rooms r ON r.id = rs.room_id
         WHERE rs.user_id = $1
           AND rs.status = 'expired'
           AND rs.ended_at > NOW() - INTERVAL '6 hours'
         ORDER BY rs.ended_at DESC
         LIMIT 1`,
        [userId]
      ),
    ]);

    res.json({
      active_session: enrichSessionTiming(activeRes.rows[0] || null),
      incoming_requests: incomingRes.rows,
      recent_expired_session: recentExpiredRes.rows[0] || null,
    });
  } catch (error) {
    console.error("Error memuat notifikasi:", error.message);
    res.status(500).json({ error: "Gagal memuat notifikasi." });
  }
});

// ================= CHECK-IN, SESI BELAJAR & CHECK-OUT =================

app.post("/api/checkin", requireAuth, async (req, res) => {
  const userId = req.authUser.sub;
  const { qr_token, room_id, latitude, longitude, accuracy } = req.body;

  if (req.body.user_id && req.body.user_id !== userId) {
    return res.status(403).json({ error: "Tidak dapat melakukan check-in atas nama pengguna lain." });
  }

  await expireStaleSessions();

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
  } else if (SHORT_QR_REGEX.test(rawCode)) {
    const shortMatch = rawCode.match(SHORT_QR_REGEX);
    whereClause = "LEFT(REPLACE(r.qr_code_token::text, '-', ''), 8) ILIKE $1";
    lookupValue = shortMatch[1].toLowerCase();
  } else if (/^\d+$/.test(rawCode)) {
    return res.status(400).json({
      error:
        "Nomor ID ruangan tidak dapat dipakai langsung. Pindai QR Code ruangan atau masukkan Kode Ruangan 8 karakter (contoh: SPOT-1594D84A) yang tertera pada poster QR di ruangan.",
    });
  } else {
    return res.status(400).json({
      error: "Format kode QR tidak dikenali. Pindai QR ruangan atau masukkan kode SPOT-XXXXXXXX.",
    });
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

  const gpsAccuracy = Number(accuracy);
  const indoorBuffer =
    Number.isFinite(gpsAccuracy) && gpsAccuracy > 0
      ? Math.min(Math.max(5, Math.round(gpsAccuracy * 0.45)), 25)
      : 10;

  const client = await pool.connect();
  try {
    await client.query("BEGIN");

    const roomLockRes = await client.query(
      `
        SELECT r.id, r.room_name, r.capacity, r.status,
               r.latitude, r.longitude, r.radius_tolerance
        FROM rooms r
        WHERE ${whereClause}
        FOR UPDATE
      `,
      [lookupValue]
    );

    if (roomLockRes.rows.length === 0) {
      await client.query("ROLLBACK");
      return res.status(404).json({ error: "Kode QR ruangan tidak ditemukan atau sudah diganti." });
    }

    const room = roomLockRes.rows[0];
    if (room.status !== "available") {
      await client.query("ROLLBACK");
      return res.status(400).json({
        error: `${room.room_name} sedang ditutup sementara (dipakai kelas/kegiatan) dan tidak menerima check-in.`,
      });
    }

    const distanceMeters = calculateDistanceMeters(
      userLat,
      userLng,
      Number(room.latitude),
      Number(room.longitude)
    );
    const baseRadius = Number(room.radius_tolerance) || 20;
    const effectiveRadius = baseRadius + indoorBuffer;

    if (distanceMeters > effectiveRadius) {
      await client.query("ROLLBACK");
      return res.status(403).json({
        error: `Lokasi kamu terlalu jauh dari ${room.room_name} (jarak ${distanceMeters}m, batas radius ruangan ${baseRadius}m + toleransi sinyal gedung ${indoorBuffer}m).`,
        distance_meters: distanceMeters,
        radius_tolerance: baseRadius,
        effective_radius: effectiveRadius,
      });
    }

    const activeSessionRes = await client.query(
      `SELECT rs.id, rs.room_id, r.room_name
       FROM room_sessions rs
       JOIN rooms r ON r.id = rs.room_id
       WHERE rs.user_id = $1 AND rs.status = 'active'
       FOR UPDATE OF rs`,
      [userId]
    );

    if (activeSessionRes.rows.length > 0) {
      await client.query("ROLLBACK");
      const currentActive = activeSessionRes.rows[0];
      const sameRoom = Number(currentActive.room_id) === Number(room.id);
      return res.status(400).json({
        error: sameRoom
          ? `Kamu sudah tercatat aktif di ${room.room_name}.`
          : `Kamu masih memiliki sesi aktif di ${currentActive.room_name}. Lakukan check-out terlebih dahulu sebelum pindah ruangan.`,
      });
    }

    const occupancyRes = await client.query(
      "SELECT COUNT(*)::int AS occupied_count FROM room_sessions WHERE room_id = $1 AND status = 'active'",
      [room.id]
    );
    const occupiedCount = occupancyRes.rows[0]?.occupied_count || 0;

    if (occupiedCount >= room.capacity) {
      await client.query("ROLLBACK");
      return res.status(409).json({
        error: `Kapasitas ${room.room_name} sudah penuh (${room.capacity}/${room.capacity}). Silakan pilih ruangan lain yang masih lega.`,
      });
    }

    const newSession = await client.query(
      `
        INSERT INTO room_sessions (user_id, room_id, status, check_in_time, last_confirmed_at)
        VALUES ($1, $2, 'active', NOW(), NOW())
        RETURNING *
      `,
      [userId, room.id]
    );

    await client.query("COMMIT");

    res.status(201).json({
      pesan: `Check-in sukses di ${room.room_name}!`,
      session: enrichSessionTiming(newSession.rows[0]),
      room: { id: room.id, room_name: room.room_name },
      distance_meters: distanceMeters,
    });
  } catch (error) {
    await client.query("ROLLBACK").catch(() => {});
    console.error("Check-in Error:", error.message);
    res.status(500).json({ error: "Terjadi kesalahan server saat memproses check-in." });
  } finally {
    client.release();
  }
});

app.get("/api/sessions/active/:userId", requireAuth, async (req, res) => {
  const { userId } = req.params;
  if (!isValidUuid(userId)) {
    return res.status(400).json({ error: "ID pengguna tidak valid." });
  }
  if (req.authUser.sub !== userId) {
    return res.status(403).json({ error: "Tidak diizinkan melihat sesi aktif pengguna lain." });
  }

  await expireStaleSessions();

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

    res.json({ session: enrichSessionTiming(result.rows[0] || null) });
  } catch (error) {
    console.error("Error mengambil sesi aktif:", error.message);
    res.status(500).json({ error: "Gagal mengambil data sesi aktif." });
  }
});

app.get("/api/sessions/history/:userId", requireAuth, async (req, res) => {
  const { userId } = req.params;
  if (!isValidUuid(userId)) {
    return res.status(400).json({ error: "ID pengguna tidak valid." });
  }
  if (req.authUser.sub !== userId) {
    return res.status(403).json({ error: "Tidak diizinkan melihat riwayat sesi pengguna lain." });
  }

  await expireStaleSessions();

  const limit = Math.min(50, Math.max(5, Number.parseInt(req.query.limit, 10) || 15));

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
        LIMIT $2
      `,
      [userId, limit]
    );

    res.json({ history: result.rows });
  } catch (error) {
    console.error("Error mengambil riwayat sesi:", error.message);
    res.status(500).json({ error: "Gagal mengambil riwayat sesi." });
  }
});

app.post("/api/sessions/confirm", requireAuth, async (req, res) => {
  const userId = req.authUser.sub;
  const { session_id } = req.body;

  await expireStaleSessions();

  try {
    const params = [userId];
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
      return res.status(404).json({
        error: "Sesi aktif tidak ditemukan (mungkin sudah berakhir otomatis karena melewati batas waktu).",
      });
    }

    const updatedSession = result.rows[0];
    await pool
      .query(
        `
          INSERT INTO session_logs (session_id, prompt_time, expires_at, responded_at, response)
          VALUES ($1, NOW(), NOW() + ($2::int * INTERVAL '1 minute'), NOW(), 'yes')
        `,
        [updatedSession.id, SESSION_TIMEOUT_MINUTES]
      )
      .catch(() => {});

    res.json({
      pesan: `Kehadiran dikonfirmasi! Sesi diperpanjang ${SESSION_TIMEOUT_MINUTES} menit ke depan.`,
      session: enrichSessionTiming(updatedSession),
    });
  } catch (error) {
    console.error("Error konfirmasi sesi:", error.message);
    res.status(500).json({ error: "Gagal memperbarui konfirmasi sesi." });
  }
});

app.post("/api/checkout", requireAuth, async (req, res) => {
  const userId = req.authUser.sub;
  const { session_id, reason } = req.body;
  const endReason = VALID_END_REASONS.has(reason) ? reason : "manual";

  if (req.body.user_id && req.body.user_id !== userId) {
    return res.status(403).json({ error: "Tidak diizinkan melakukan check-out sesi pengguna lain." });
  }

  let parsedSessionId = null;
  if (session_id !== undefined && session_id !== null) {
    parsedSessionId = Number.parseInt(session_id, 10);
    if (Number.isNaN(parsedSessionId)) {
      return res.status(400).json({ error: "ID sesi tidak valid." });
    }
  }

  try {
    const params = [endReason, userId];
    const conditions = ["status = 'active'", "user_id = $2"];

    if (parsedSessionId !== null) {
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
      pesan: "Check-out berhasil! Terima kasih sudah menjaga akurasi kursi kampus.",
      session: result.rows[0],
    });
  } catch (error) {
    console.error("Check-out Error:", error.message);
    res.status(500).json({ error: "Terjadi kesalahan server saat memproses check-out." });
  }
});

// ================= RADAR TEMAN & FRIENDSHIPS =================

app.get("/api/friends/radar/:userId", requireAuth, async (req, res) => {
  const { userId } = req.params;
  if (!isValidUuid(userId)) {
    return res.status(400).json({ error: "Format user_id tidak valid." });
  }
  if (req.authUser.sub !== userId) {
    return res.status(403).json({ error: "Tidak diizinkan mengakses radar pertemanan pengguna lain." });
  }

  await expireStaleSessions();

  try {
    const friendsRes = await pool.query(
      `SELECT
         f.id AS friendship_id,
         p.id AS user_id,
         p.name,
         p.email,
         p.role,
         p.is_visible,
         COALESCE(p.bio, '') AS bio,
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
        bio: row.bio || "",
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

app.get("/api/users/search", requireAuth, async (req, res) => {
  const userId = req.authUser.sub;
  const keyword = String(req.query.q || "").trim();

  try {
    const searchPattern = `%${keyword}%`;
    const result = await pool.query(
      `SELECT
         p.id AS user_id,
         p.name,
         p.email,
         p.role,
         COALESCE(p.bio, '') AS bio,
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
       LIMIT 25`,
      [userId, keyword, searchPattern]
    );

    const users = result.rows.map((row) => {
      let friendship_status = "none";
      if (row.raw_status === "accepted") {
        friendship_status = "accepted";
      } else if (row.raw_status === "pending") {
        friendship_status = row.user_id_1 === userId ? "pending_sent" : "pending_received";
      }
      return {
        user_id: row.user_id,
        name: row.name,
        email: row.email,
        role: row.role || "Mahasiswa",
        bio: row.bio || "",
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

app.post("/api/friends/request", requireAuth, async (req, res) => {
  const userId = req.authUser.sub;
  const { target_user_id } = req.body;

  if (!isValidUuid(target_user_id)) {
    return res.status(400).json({ error: "ID pengguna tujuan tidak valid." });
  }
  if (userId === target_user_id) {
    return res.status(400).json({ error: "Tidak bisa menambahkan diri sendiri sebagai teman." });
  }

  try {
    const existingRes = await pool.query(
      `SELECT * FROM friendships
       WHERE (user_id_1 = $1 AND user_id_2 = $2)
          OR (user_id_1 = $2 AND user_id_2 = $1)
       LIMIT 1`,
      [userId, target_user_id]
    );

    if (existingRes.rows.length > 0) {
      const existing = existingRes.rows[0];
      if (existing.status === "accepted") {
        return res.status(409).json({ error: "Kamu sudah berteman dengan pengguna ini." });
      }
      if (existing.user_id_1 === target_user_id) {
        const updated = await pool.query(
          "UPDATE friendships SET status = 'accepted' WHERE id = $1 RETURNING *",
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
      [userId, target_user_id]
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

app.post("/api/friends/respond", requireAuth, async (req, res) => {
  const userId = req.authUser.sub;
  const { friendship_id, action } = req.body;

  if (!friendship_id || !["accept", "reject"].includes(action)) {
    return res.status(400).json({ error: "Parameter permintaan tidak valid." });
  }

  try {
    const check = await pool.query(
      "SELECT * FROM friendships WHERE id = $1 AND user_id_2 = $2 AND status = 'pending'",
      [friendship_id, userId]
    );

    if (check.rows.length === 0) {
      return res.status(404).json({ error: "Permintaan pertemanan tidak ditemukan." });
    }

    if (action === "accept") {
      const updated = await pool.query(
        "UPDATE friendships SET status = 'accepted' WHERE id = $1 RETURNING *",
        [friendship_id]
      );
      return res.json({ pesan: "Permintaan pertemanan diterima!", friendship: updated.rows[0] });
    }

    await pool.query("DELETE FROM friendships WHERE id = $1", [friendship_id]);
    res.json({ pesan: "Permintaan pertemanan ditolak." });
  } catch (error) {
    console.error("Error respon permintaan teman:", error.message);
    res.status(500).json({ error: "Gagal memproses permintaan pertemanan." });
  }
});

app.delete("/api/friends/:friendshipId", requireAuth, async (req, res) => {
  const { friendshipId } = req.params;
  const userId = req.authUser.sub;

  try {
    const deleted = await pool.query(
      `DELETE FROM friendships
       WHERE id = $1 AND (user_id_1 = $2 OR user_id_2 = $2)
       RETURNING *`,
      [friendshipId, userId]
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

// ================= PANEL ADMIN / PENGELOLA LAB =================

app.get("/api/admin/rooms", requireAdmin, async (_req, res) => {
  await expireStaleSessions();

  try {
    const roomsRes = await pool.query(`
      SELECT r.*,
             COALESCE(COUNT(rs.id) FILTER (WHERE rs.status = 'active'), 0)::int AS occupied_count
      FROM rooms r
      LEFT JOIN room_sessions rs ON rs.room_id = r.id
      GROUP BY r.id
      ORDER BY r.id ASC
    `);

    const activeSessionsRes = await pool.query(`
      SELECT rs.id AS session_id,
             rs.room_id,
             rs.user_id,
             rs.check_in_time,
             rs.last_confirmed_at,
             p.name,
             p.email
      FROM room_sessions rs
      JOIN profiles p ON p.id = rs.user_id
      WHERE rs.status = 'active'
      ORDER BY rs.check_in_time DESC
    `);

    const sessionsByRoom = new Map();
    for (const row of activeSessionsRes.rows) {
      const list = sessionsByRoom.get(row.room_id) || [];
      list.push(enrichSessionTiming(row));
      sessionsByRoom.set(row.room_id, list);
    }

    const rooms = roomsRes.rows.map((r) => ({
      ...r,
      short_qr_code: makeShortQrCode(r.qr_code_token),
      active_sessions: sessionsByRoom.get(r.id) || [],
    }));

    res.json({ rooms });
  } catch (error) {
    console.error("Error memuat ruangan admin:", error.message);
    res.status(500).json({ error: "Gagal memuat daftar ruangan pengelola." });
  }
});

app.post("/api/admin/rooms", requireAdmin, async (req, res) => {
  const {
    room_name,
    capacity,
    latitude,
    longitude,
    radius_tolerance = 20,
    status = "available",
    facilities = [],
    image_url = "",
  } = req.body;

  const cleanName = String(room_name || "").trim();
  const cap = Number.parseInt(capacity, 10);
  const lat = Number(latitude);
  const lng = Number(longitude);
  const rad = Number.parseInt(radius_tolerance, 10) || 20;

  if (!cleanName) {
    return res.status(400).json({ error: "Nama ruangan wajib diisi." });
  }
  if (!Number.isInteger(cap) || cap <= 0) {
    return res.status(400).json({ error: "Kapasitas harus berupa angka bulat lebih dari 0." });
  }
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
    return res.status(400).json({ error: "Koordinat latitude & longitude wajib valid." });
  }
  if (!["available", "unavailable"].includes(status)) {
    return res.status(400).json({ error: "Status ruangan tidak valid." });
  }

  const cleanFacilities = Array.isArray(facilities)
    ? facilities.map((f) => String(f).trim()).filter(Boolean)
    : [];

  try {
    const inserted = await pool.query(
      `INSERT INTO rooms (room_name, capacity, latitude, longitude, radius_tolerance, status, facilities, image_url)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
       RETURNING *`,
      [cleanName, cap, lat, lng, Math.max(5, rad), status, cleanFacilities, image_url || null]
    );

    const room = inserted.rows[0];
    res.status(201).json({
      pesan: `Ruangan ${room.room_name} berhasil ditambahkan!`,
      room: {
        ...room,
        short_qr_code: makeShortQrCode(room.qr_code_token),
      },
    });
  } catch (error) {
    console.error("Error tambah ruangan:", error.message);
    res.status(500).json({ error: "Gagal menambahkan ruangan baru." });
  }
});

app.put("/api/admin/rooms/:id", requireAdmin, async (req, res) => {
  const roomId = Number.parseInt(req.params.id, 10);
  if (Number.isNaN(roomId) || roomId <= 0) {
    return res.status(400).json({ error: "ID ruangan tidak valid." });
  }

  const {
    room_name,
    capacity,
    latitude,
    longitude,
    radius_tolerance,
    status,
    facilities,
    image_url,
    end_active_sessions,
  } = req.body;

  try {
    const existingRes = await pool.query("SELECT * FROM rooms WHERE id = $1", [roomId]);
    if (existingRes.rows.length === 0) {
      return res.status(404).json({ error: "Ruangan tidak ditemukan." });
    }
    const cur = existingRes.rows[0];

    const nextName = room_name !== undefined ? String(room_name).trim() : cur.room_name;
    const nextCap = capacity !== undefined ? Number.parseInt(capacity, 10) : cur.capacity;
    const nextLat = latitude !== undefined ? Number(latitude) : Number(cur.latitude);
    const nextLng = longitude !== undefined ? Number(longitude) : Number(cur.longitude);
    const nextRad =
      radius_tolerance !== undefined
        ? Math.max(5, Number.parseInt(radius_tolerance, 10) || 20)
        : cur.radius_tolerance;
    const nextStatus = status !== undefined ? status : cur.status;
    const nextFacilities = Array.isArray(facilities)
      ? facilities.map((f) => String(f).trim()).filter(Boolean)
      : cur.facilities;
    const nextImage = image_url !== undefined ? image_url || null : cur.image_url;

    if (!nextName || !Number.isInteger(nextCap) || nextCap <= 0) {
      return res.status(400).json({ error: "Nama ruangan dan kapasitas (> 0) wajib valid." });
    }
    if (!Number.isFinite(nextLat) || !Number.isFinite(nextLng)) {
      return res.status(400).json({ error: "Koordinat GPS tidak valid." });
    }
    if (!["available", "unavailable"].includes(nextStatus)) {
      return res.status(400).json({ error: "Status ruangan tidak valid." });
    }

    const updated = await pool.query(
      `UPDATE rooms
       SET room_name = $1,
           capacity = $2,
           latitude = $3,
           longitude = $4,
           radius_tolerance = $5,
           status = $6,
           facilities = $7,
           image_url = $8
       WHERE id = $9
       RETURNING *`,
      [nextName, nextCap, nextLat, nextLng, nextRad, nextStatus, nextFacilities, nextImage, roomId]
    );

    let endedCount = 0;
    if (nextStatus === "unavailable" && end_active_sessions) {
      const ended = await pool.query(
        `UPDATE room_sessions
         SET status = 'ended', ended_at = NOW(), end_reason = 'system'
         WHERE room_id = $1 AND status = 'active'
         RETURNING id`,
        [roomId]
      );
      endedCount = ended.rows.length;
    }

    const room = updated.rows[0];
    res.json({
      pesan:
        endedCount > 0
          ? `${room.room_name} diperbarui & ${endedCount} sesi aktif diakhiri otomatis.`
          : `${room.room_name} berhasil diperbarui!`,
      room: {
        ...room,
        short_qr_code: makeShortQrCode(room.qr_code_token),
      },
    });
  } catch (error) {
    console.error("Error update ruangan:", error.message);
    res.status(500).json({ error: "Gagal memperbarui data ruangan." });
  }
});

app.post("/api/admin/rooms/:id/regenerate-qr", requireAdmin, async (req, res) => {
  const roomId = Number.parseInt(req.params.id, 10);
  if (Number.isNaN(roomId) || roomId <= 0) {
    return res.status(400).json({ error: "ID ruangan tidak valid." });
  }

  try {
    const newQrToken = crypto.randomUUID();
    const updated = await pool.query(
      "UPDATE rooms SET qr_code_token = $1 WHERE id = $2 RETURNING *",
      [newQrToken, roomId]
    );
    if (updated.rows.length === 0) {
      return res.status(404).json({ error: "Ruangan tidak ditemukan." });
    }
    const room = updated.rows[0];
    res.json({
      pesan: `Token QR untuk ${room.room_name} berhasil diperbarui! Cetak ulang poster QR baru.`,
      room: {
        ...room,
        short_qr_code: makeShortQrCode(room.qr_code_token),
      },
    });
  } catch (error) {
    console.error("Error regenerasi QR:", error.message);
    res.status(500).json({ error: "Gagal memperbarui token QR ruangan." });
  }
});

app.post("/api/admin/sessions/:sessionId/end", requireAdmin, async (req, res) => {
  const sessionId = Number.parseInt(req.params.sessionId, 10);
  if (Number.isNaN(sessionId) || sessionId <= 0) {
    return res.status(400).json({ error: "ID sesi tidak valid." });
  }

  try {
    const ended = await pool.query(
      `UPDATE room_sessions
       SET status = 'ended', ended_at = NOW(), end_reason = 'system'
       WHERE id = $1 AND status = 'active'
       RETURNING *`,
      [sessionId]
    );
    if (ended.rows.length === 0) {
      return res.status(404).json({ error: "Sesi aktif tidak ditemukan." });
    }
    res.json({
      pesan: "Sesi pengguna berhasil diakhiri oleh pengelola ruangan.",
      session: ended.rows[0],
    });
  } catch (error) {
    console.error("Error akhiri sesi oleh admin:", error.message);
    res.status(500).json({ error: "Gagal mengakhiri sesi." });
  }
});

// ================= STARTUP =================

const PORT = process.env.PORT || 5000;

initDatabase().finally(() => {
  const sweepTimer = setInterval(() => {
    expireStaleSessions(true);
  }, 60 * 1000);
  sweepTimer.unref();

  app.listen(PORT, () => {
    console.log(
      `Server Backend Spot-In berjalan di http://localhost:${PORT} (Auto-timeout sesi: ${SESSION_TIMEOUT_MINUTES} menit)`
    );
  });
});
