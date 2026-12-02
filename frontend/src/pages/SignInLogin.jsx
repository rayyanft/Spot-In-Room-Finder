import { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { useNavigate } from 'react-router-dom';
import { Mail, Lock, User, ArrowRight, Server, RotateCcw, Check } from 'lucide-react';
import {
  buildApiUrl,
  getApiBaseUrl,
  getCustomApiBaseUrl,
  getDefaultApiBaseUrl,
  setCustomApiBaseUrl,
} from '../lib/spotInHelpers';

export default function Auth() {
  const [isLogin, setIsLogin] = useState(true);
  const navigate = useNavigate();

  const [formData, setFormData] = useState({ nama: '', email: '', password: '' });
  const [pesanError, setPesanError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const [showServerConfig, setShowServerConfig] = useState(false);
  const [serverInput, setServerInput] = useState(() => getCustomApiBaseUrl() || getApiBaseUrl());
  const [serverSavedMsg, setServerSavedMsg] = useState('');

  const handleChange = (e) => {
    setFormData({ ...formData, [e.target.name]: e.target.value });
  };

  const handleSaveServer = () => {
    const activeUrl = setCustomApiBaseUrl(serverInput);
    setServerInput(activeUrl);
    setServerSavedMsg(`Server aktif: ${activeUrl}`);
    setTimeout(() => setServerSavedMsg(''), 3000);
  };

  const handleResetServer = () => {
    const defaultUrl = setCustomApiBaseUrl('');
    setServerInput(defaultUrl);
    setServerSavedMsg(`Dikembalikan ke default: ${defaultUrl}`);
    setTimeout(() => setServerSavedMsg(''), 3000);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (submitting) return;
    setPesanError('');
    setSubmitting(true);

    const url = isLogin ? buildApiUrl('/api/login') : buildApiUrl('/api/register');

    try {
      const response = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(formData),
      });

      const data = await response.json();

      if (!response.ok) {
        setPesanError(data.error || 'Autentikasi gagal.');
      } else {
        localStorage.setItem('user', JSON.stringify(data.user));
        navigate('/');
      }
    } catch {
      setPesanError(`Gagal terhubung ke server (${getApiBaseUrl()}).`);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <main
      className={`flex-1 min-h-dvh flex flex-col md:flex-row overflow-x-clip bg-white ${
        !isLogin ? 'md:flex-row-reverse' : ''
      }`}
    >
      {/* Panel Biru: tampil ringkas di bagian atas pada layar mobile, dan 50% penuh di desktop */}
      <motion.div
        layout
        className="order-first md:order-none w-full md:w-1/2 bg-blue-700 px-6 pt-[calc(1.75rem+var(--spotin-safe-top))] pb-7 sm:px-8 sm:pt-[calc(2.5rem+var(--spotin-safe-top))] sm:pb-10 md:p-16 flex flex-col justify-center text-white z-20 md:shadow-2xl relative"
      >
        <div className="absolute inset-0 bg-[url('https://images.unsplash.com/photo-1497366216548-37526070297c?auto=format&fit=crop&q=80')] opacity-10 bg-cover bg-center" />
        <div className="relative z-10 max-w-md mx-auto w-full">
          <div className="flex items-center gap-3 mb-4 md:mb-12">
            <div className="w-9 h-9 md:w-10 md:h-10 bg-white rounded-xl flex items-center justify-center text-blue-700 font-black text-xl md:text-2xl shrink-0">
              S
            </div>
            <span className="text-xl md:text-2xl font-bold tracking-tight">Spot-In</span>
          </div>

          <AnimatePresence mode="wait">
            <motion.div
              key={isLogin ? 'biru-login' : 'biru-register'}
              initial={{ opacity: 0, x: isLogin ? 20 : -20 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: isLogin ? -20 : 20 }}
              transition={{ duration: 0.3 }}
            >
              <h2 className="text-3xl sm:text-4xl md:text-5xl font-bold mb-1.5 md:mb-4 leading-tight">
                {isLogin ? 'Login.' : 'Sign-Up.'}
              </h2>
              <p className="text-blue-100 text-sm sm:text-base md:text-lg">
                Menggunakan akun yang sudah kamu daftarkan.
              </p>
            </motion.div>
          </AnimatePresence>
        </div>
      </motion.div>

      {/* Panel Form Putih */}
      <motion.div
        layout
        className="w-full md:w-1/2 flex-1 flex items-start md:items-center justify-center px-5 pt-6 pb-[calc(2rem+var(--spotin-safe-bottom))] sm:px-8 sm:pt-8 sm:pb-10 md:p-16 z-10"
      >
        <div className="w-full max-w-md">
          <p className="text-blue-600 font-bold text-xs sm:text-sm mb-3 md:mb-8 uppercase tracking-widest">
            Portal Mahasiswa
          </p>

          <AnimatePresence mode="wait">
            <motion.div
              key={isLogin ? 'login' : 'register'}
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -20 }}
              transition={{ duration: 0.3 }}
            >
              <h1 className="text-2xl sm:text-3xl md:text-4xl font-bold text-gray-900 mb-2">
                {isLogin ? 'Selamat datang kembali.' : 'Mulai dari akunmu.'}
              </h1>
              <p className="text-sm sm:text-base text-gray-500 mb-5 md:mb-8">
                {isLogin
                  ? 'Masuk ke Spot-In dan lanjutkan produktivitasmu.'
                  : 'Daftarkan identitas mahasiswa untuk bergabung.'}
              </p>

              {pesanError && (
                <div
                  role="alert"
                  className="bg-red-50 text-red-600 p-3 rounded-xl mb-4 text-sm font-medium border border-red-100"
                >
                  {pesanError}
                </div>
              )}

              <form onSubmit={handleSubmit} className="space-y-4">
                {!isLogin && (
                  <div>
                    <label htmlFor="auth-nama" className="block text-sm font-bold text-gray-700 mb-1">
                      Nama Lengkap
                    </label>
                    <div className="relative">
                      <User
                        className="absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-400 w-5 h-5 pointer-events-none"
                        aria-hidden="true"
                      />
                      <input
                        id="auth-nama"
                        type="text"
                        name="nama"
                        value={formData.nama}
                        onChange={handleChange}
                        required
                        autoComplete="name"
                        className="w-full min-h-12 pl-11 pr-4 py-3 rounded-xl border border-gray-200 focus:border-blue-600 focus:ring-1 focus:ring-blue-600 outline-none text-base sm:text-sm"
                        placeholder="Nama sesuai kartu mahasiswa"
                      />
                    </div>
                  </div>
                )}
                <div>
                  <label htmlFor="auth-email" className="block text-sm font-bold text-gray-700 mb-1">
                    Email Kampus
                  </label>
                  <div className="relative">
                    <Mail
                      className="absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-400 w-5 h-5 pointer-events-none"
                      aria-hidden="true"
                    />
                    <input
                      id="auth-email"
                      type="email"
                      name="email"
                      value={formData.email}
                      onChange={handleChange}
                      required
                      autoComplete="email"
                      className="w-full min-h-12 pl-11 pr-4 py-3 rounded-xl border border-gray-200 focus:border-blue-600 outline-none text-base sm:text-sm"
                      placeholder="nrp@student.its.ac.id"
                    />
                  </div>
                </div>
                <div>
                  <label
                    htmlFor="auth-password"
                    className="block text-sm font-bold text-gray-700 mb-1"
                  >
                    Password
                  </label>
                  <div className="relative">
                    <Lock
                      className="absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-400 w-5 h-5 pointer-events-none"
                      aria-hidden="true"
                    />
                    <input
                      id="auth-password"
                      type="password"
                      name="password"
                      value={formData.password}
                      onChange={handleChange}
                      required
                      autoComplete={isLogin ? 'current-password' : 'new-password'}
                      className="w-full min-h-12 pl-11 pr-4 py-3 rounded-xl border border-gray-200 focus:border-blue-600 outline-none text-base sm:text-sm"
                      placeholder="Masukkan password"
                    />
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full min-h-12 bg-blue-700 text-white font-bold py-3.5 rounded-xl hover:bg-blue-800 active:scale-[0.99] disabled:opacity-60 transition flex items-center justify-center gap-2 mt-4"
                >
                  <span>{submitting ? 'Memproses...' : isLogin ? 'Login' : 'Sign Up'}</span>
                  {!submitting && <ArrowRight className="w-5 h-5" aria-hidden="true" />}
                </button>
              </form>

              <div className="mt-6 md:mt-8 text-center text-sm text-gray-500">
                {isLogin ? 'Belum punya akun?' : 'Sudah punya akun?'}{' '}
                <button
                  type="button"
                  onClick={() => setIsLogin(!isLogin)}
                  className="min-h-11 px-2 font-bold text-blue-700 hover:underline inline-flex items-center"
                >
                  {isLogin ? 'Sign Up di sini' : 'Login di sini'}
                </button>
              </div>

              <div className="mt-4 pt-4 border-t border-gray-100">
                <button
                  type="button"
                  onClick={() => setShowServerConfig((prev) => !prev)}
                  aria-expanded={showServerConfig}
                  className="w-full min-h-11 px-3 py-2 rounded-xl text-xs font-semibold text-gray-500 hover:text-blue-600 hover:bg-gray-50 transition flex items-center justify-center gap-1.5"
                >
                  <Server className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Pengaturan Server API ({getApiBaseUrl()})</span>
                </button>

                {showServerConfig && (
                  <div className="mt-2 p-3.5 rounded-2xl bg-gray-50 border border-gray-200 space-y-2.5">
                    <label
                      htmlFor="auth-server-url"
                      className="block text-xs font-semibold text-gray-700"
                    >
                      Alamat Backend Spot-In
                    </label>
                    <input
                      id="auth-server-url"
                      type="url"
                      value={serverInput}
                      onChange={(e) => setServerInput(e.target.value)}
                      placeholder={getDefaultApiBaseUrl()}
                      className="w-full min-h-11 px-3 py-2 rounded-xl bg-white border border-gray-200 text-xs text-gray-800 outline-none focus:border-blue-600"
                    />
                    <p className="text-[11px] text-gray-500 leading-relaxed">
                      Default Android Emulator: <code>http://10.0.2.2:5000</code>. Untuk HP fisik di
                      Wi-Fi lokal, isi IP laptop seperti <code>http://192.168.1.10:5000</code>.
                    </p>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={handleSaveServer}
                        className="flex-1 min-h-10 px-3 py-2 rounded-xl bg-blue-600 text-white text-xs font-semibold hover:bg-blue-700 active:scale-95 transition inline-flex items-center justify-center gap-1.5"
                      >
                        <Check className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Simpan URL</span>
                      </button>
                      <button
                        type="button"
                        onClick={handleResetServer}
                        className="min-h-10 px-3 py-2 rounded-xl bg-white border border-gray-200 text-gray-600 text-xs font-semibold hover:bg-gray-100 active:scale-95 transition inline-flex items-center justify-center gap-1.5"
                      >
                        <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Reset</span>
                      </button>
                    </div>
                    {serverSavedMsg && (
                      <p className="text-[11px] font-semibold text-green-700">{serverSavedMsg}</p>
                    )}
                  </div>
                )}
              </div>
            </motion.div>
          </AnimatePresence>
        </div>
      </motion.div>
    </main>
  );
}
