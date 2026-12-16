import { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Mail, Lock, User, ArrowRight, Eye, EyeOff, Info } from 'lucide-react';
import { API_BASE_URL, saveAuthSession } from '../lib/spotInHelpers';

export default function Auth() {
  const [isLogin, setIsLogin] = useState(true);
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const isExpiredRedirect = searchParams.get('expired') === '1';

  const [formData, setFormData] = useState({ nama: '', email: '', password: '' });
  const [pesanError, setPesanError] = useState('');

  const handleChange = (e) => {
    setFormData((prev) => ({ ...prev, [e.target.name]: e.target.value }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setPesanError('');

    if (!isLogin && formData.password.length < 6) {
      setPesanError('Password minimal harus 6 karakter.');
      return;
    }

    const endpoint = isLogin ? '/api/login' : '/api/register';
    setSubmitting(true);

    try {
      const response = await fetch(`${API_BASE_URL}${endpoint}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(formData),
      });

      const data = await response.json();

      if (!response.ok) {
        setPesanError(data.error || 'Autentikasi gagal.');
      } else {
        saveAuthSession(data.user, data.token);
        navigate('/', { replace: true });
      }
    } catch {
      setPesanError('Gagal terhubung ke server Spot-In. Pastikan backend menyala.');
    } finally {
      setSubmitting(false);
    }
  };

  const toggleMode = () => {
    setPesanError('');
    setIsLogin((prev) => !prev);
  };

  return (
    <div
      className={`min-h-screen flex flex-col md:flex-row overflow-hidden bg-white ${
        !isLogin ? 'md:flex-row-reverse' : ''
      }`}
    >
      {/* PANEL FORM PUTIH */}
      <motion.div layout className="w-full md:w-1/2 flex items-center justify-center p-8 md:p-16 z-10">
        <div className="w-full max-w-md">
          <p className="text-blue-600 font-bold text-sm mb-6 uppercase tracking-widest">
            Portal Mahasiswa Kampus
          </p>

          {isExpiredRedirect && !pesanError && (
            <div className="bg-amber-50 text-amber-800 p-3 rounded-xl mb-4 text-xs font-medium border border-amber-200 flex items-center gap-2">
              <Info className="w-4 h-4 shrink-0 text-amber-600" />
              <span>Sesi login kamu perlu diperbarui. Silakan masuk kembali.</span>
            </div>
          )}

          <AnimatePresence mode="wait">
            <motion.div
              key={isLogin ? 'login' : 'register'}
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -20 }}
              transition={{ duration: 0.25 }}
            >
              <h1 className="text-3xl md:text-4xl font-bold text-gray-900 mb-2">
                {isLogin ? 'Selamat datang kembali.' : 'Mulai dari akunmu.'}
              </h1>
              <p className="text-gray-500 mb-7 text-sm md:text-base">
                {isLogin
                  ? 'Masuk ke Spot-In untuk cek kursi kosong & radar temanmu.'
                  : 'Daftarkan email kampus untuk mulai check-in ruang belajar.'}
              </p>

              {pesanError && (
                <div className="bg-red-50 text-red-600 p-3 rounded-xl mb-4 text-sm font-medium border border-red-100">
                  {pesanError}
                </div>
              )}

              <form onSubmit={handleSubmit} className="space-y-4">
                {!isLogin && (
                  <div>
                    <label className="block text-sm font-bold text-gray-700 mb-1">Nama Lengkap</label>
                    <div className="relative">
                      <User className="absolute left-3 top-3.5 text-gray-400 w-5 h-5" />
                      <input
                        type="text"
                        name="nama"
                        value={formData.nama}
                        onChange={handleChange}
                        required
                        minLength={2}
                        className="w-full pl-10 pr-4 py-3 rounded-xl border border-gray-200 focus:border-blue-600 focus:ring-1 focus:ring-blue-600 outline-none text-sm"
                        placeholder="Nama sesuai KTM"
                      />
                    </div>
                  </div>
                )}

                <div>
                  <label className="block text-sm font-bold text-gray-700 mb-1">Email Kampus</label>
                  <div className="relative">
                    <Mail className="absolute left-3 top-3.5 text-gray-400 w-5 h-5" />
                    <input
                      type="email"
                      name="email"
                      value={formData.email}
                      onChange={handleChange}
                      required
                      className="w-full pl-10 pr-4 py-3 rounded-xl border border-gray-200 focus:border-blue-600 focus:ring-1 focus:ring-blue-600 outline-none text-sm"
                      placeholder="nrp@student.its.ac.id"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-sm font-bold text-gray-700 mb-1">Password</label>
                  <div className="relative">
                    <Lock className="absolute left-3 top-3.5 text-gray-400 w-5 h-5" />
                    <input
                      type={showPassword ? 'text' : 'password'}
                      name="password"
                      value={formData.password}
                      onChange={handleChange}
                      required
                      minLength={isLogin ? 1 : 6}
                      className="w-full pl-10 pr-11 py-3 rounded-xl border border-gray-200 focus:border-blue-600 focus:ring-1 focus:ring-blue-600 outline-none text-sm"
                      placeholder={isLogin ? 'Masukkan password' : 'Minimal 6 karakter'}
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((prev) => !prev)}
                      aria-label="Tampilkan password"
                      className="absolute right-3 top-3 text-gray-400 hover:text-gray-600 p-0.5 cursor-pointer"
                    >
                      {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full bg-blue-700 text-white font-bold py-3.5 rounded-xl hover:bg-blue-800 disabled:opacity-60 transition flex items-center justify-center gap-2 mt-4 cursor-pointer"
                >
                  {submitting ? 'Memproses...' : isLogin ? 'Login' : 'Daftar Akun'}
                  {!submitting && <ArrowRight className="w-5 h-5" />}
                </button>
              </form>

              <div className="mt-7 text-center text-sm text-gray-500">
                {isLogin ? 'Belum punya akun?' : 'Sudah punya akun?'}{' '}
                <button
                  type="button"
                  onClick={toggleMode}
                  className="font-bold text-blue-700 hover:underline cursor-pointer"
                >
                  {isLogin ? 'Sign Up di sini' : 'Login di sini'}
                </button>
              </div>
            </motion.div>
          </AnimatePresence>
        </div>
      </motion.div>

      {/* PANEL BIRU */}
      <motion.div
        layout
        className="w-full md:w-1/2 bg-blue-700 p-8 md:p-16 flex flex-col justify-center text-white z-20 shadow-2xl relative"
      >
        <div className="absolute inset-0 bg-[url('https://images.unsplash.com/photo-1497366216548-37526070297c?auto=format&fit=crop&q=80')] opacity-10 bg-cover bg-center" />
        <div className="relative z-10 max-w-md mx-auto">
          <div className="flex items-center gap-3 mb-10">
            <div className="w-10 h-10 bg-white rounded-xl flex items-center justify-center text-blue-700 font-black text-2xl">
              S
            </div>
            <span className="text-2xl font-bold tracking-tight">Spot-In</span>
          </div>

          <AnimatePresence mode="wait">
            <motion.div
              key={isLogin ? 'biru-login' : 'biru-register'}
              initial={{ opacity: 0, x: isLogin ? 20 : -20 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: isLogin ? -20 : 20 }}
              transition={{ duration: 0.25 }}
            >
              <h2 className="text-4xl md:text-5xl font-bold mb-4 leading-tight">
                {isLogin ? 'Cari Ruang Tanpa Keliling.' : 'Belajar Bareng Lebih Mudah.'}
              </h2>
              <p className="text-blue-100 text-base md:text-lg leading-relaxed">
                Pantau sisa kursi lab & ruang diskusi secara real-time, check-in via QR + GPS, dan temukan temanmu di kampus.
              </p>
            </motion.div>
          </AnimatePresence>
        </div>
      </motion.div>
    </div>
  );
}
