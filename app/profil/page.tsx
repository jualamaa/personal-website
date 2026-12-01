"use client"
import { useEffect, useState } from 'react'
import { supabase } from '../../lib/supabase'
import { useRouter } from 'next/navigation'
import {
  LogOut, Home, PiggyBank, Calendar, User, Building2, Mail,
  Save, CheckCircle2, Lock, Sliders
} from 'lucide-react'

export default function ProfilPage() {
  const [user, setUser] = useState<any>(null)
  const [nama, setNama] = useState('')
  const [instansi, setInstansi] = useState('')
  const [monthlyBudget, setMonthlyBudget] = useState('')
  const [saving, setSaving] = useState(false)
  const [saveSuccess, setSaveSuccess] = useState(false)

  // State Ubah Password
  const [newPassword, setNewPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [updatingPass, setUpdatingPass] = useState(false)
  const [passMessage, setPassMessage] = useState<{ type: 'ok' | 'err'; text: string } | null>(null)

  // Ringkasan Statistik Akun
  const [stats, setStats] = useState({
    totalTransaksi: 0,
    totalTabungan: 0,
    totalJadwal: 0
  })

  const router = useRouter()

  useEffect(() => {
    checkUserAndFetchData()
  }, [])

  const formatRibuan = (val: string) => {
    const raw = val.replace(/\D/g, '')
    if (!raw) return ''
    return Number(raw).toLocaleString('id-ID')
  }

  const checkUserAndFetchData = async () => {
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) return router.push('/login')
    setUser(user)

    const { data: profile } = await supabase
      .from('profiles')
      .select('nama, instansi, monthly_budget')
      .eq('id', user.id)
      .single()

    if (profile) {
      setNama(profile.nama || '')
      setInstansi(profile.instansi || '')
      setMonthlyBudget(
        profile.monthly_budget ? Number(profile.monthly_budget).toLocaleString('id-ID') : ''
      )
    }

    const [{ count: trxCount }, { data: goalsData }, { count: schCount }] = await Promise.all([
      supabase.from('transactions').select('*', { count: 'exact', head: true }).eq('user_id', user.id),
      supabase.from('savings_goals').select('terkumpul').eq('user_id', user.id),
      supabase.from('schedules').select('*', { count: 'exact', head: true }).eq('user_id', user.id)
    ])

    const sumTabungan = (goalsData || []).reduce(
      (acc, item) => acc + (Number(item.terkumpul) || 0),
      0
    )

    setStats({
      totalTransaksi: trxCount || 0,
      totalTabungan: sumTabungan,
      totalJadwal: schCount || 0
    })
  }

  const simpanProfil = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!nama.trim()) {
      alert('Nama tampilan wajib diisi!')
      return
    }

    setSaving(true)
    setSaveSuccess(false)

    const cleanBudget = parseFloat(monthlyBudget.replace(/\./g, '')) || 0

    const { error } = await supabase.from('profiles').upsert({
      id: user.id,
      nama: nama.trim(),
      instansi: instansi.trim(),
      monthly_budget: cleanBudget
    })

    setSaving(false)

    if (!error) {
      setSaveSuccess(true)
      setTimeout(() => setSaveSuccess(false), 3500)
    } else {
      alert('Gagal menyimpan perubahan profil.')
    }
  }

  const ubahPassword = async (e: React.FormEvent) => {
    e.preventDefault()
    setPassMessage(null)

    if (newPassword.length < 6) {
      setPassMessage({ type: 'err', text: 'Password baru minimal 6 karakter.' })
      return
    }
    if (newPassword !== confirmPassword) {
      setPassMessage({ type: 'err', text: 'Konfirmasi password tidak cocok.' })
      return
    }

    setUpdatingPass(true)
    const { error } = await supabase.auth.updateUser({ password: newPassword })
    setUpdatingPass(false)

    if (!error) {
      setNewPassword('')
      setConfirmPassword('')
      setPassMessage({ type: 'ok', text: 'Password berhasil diperbarui.' })
    } else {
      setPassMessage({ type: 'err', text: error.message || 'Gagal memperbarui password.' })
    }
  }

  const handleLogout = async () => {
    await supabase.auth.signOut()
    router.push('/login')
  }

  if (!user) return null

  const displayName = nama.trim() || 'Pengguna'

  return (
    <div className="w-full min-h-screen bg-[#F3F4F6] text-[#111111] font-sans antialiased pb-28 md:pb-12">
      {/* Top Header Desktop (4 Menu) */}
      <header className="hidden md:block bg-white border-b border-gray-200/80 sticky top-0 z-40">
        <div className="max-w-6xl mx-auto px-8 h-16 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 bg-[#111111] text-white rounded-xl flex items-center justify-center font-bold text-sm">
              P
            </div>
            <span className="font-bold text-[#111111] text-base tracking-tight">PNS Tracker</span>
          </div>

          <nav className="flex items-center gap-1 bg-[#F3F4F6] p-1 rounded-2xl">
            <button
              onClick={() => router.push('/')}
              className="px-5 py-2 text-xs font-medium rounded-xl text-gray-500 hover:text-[#111111] transition flex items-center gap-2"
            >
              <Home size={15} /> Beranda
            </button>
            <button
              onClick={() => router.push('/tabungan')}
              className="px-5 py-2 text-xs font-medium rounded-xl text-gray-500 hover:text-[#111111] transition flex items-center gap-2"
            >
              <PiggyBank size={15} /> Tabungan
            </button>
            <button
              onClick={() => router.push('/jadwal')}
              className="px-5 py-2 text-xs font-medium rounded-xl text-gray-500 hover:text-[#111111] transition flex items-center gap-2"
            >
              <Calendar size={15} /> Jadwal
            </button>
            <button
              onClick={() => router.push('/profil')}
              className="px-5 py-2 text-xs font-bold rounded-xl bg-white text-[#111111] shadow-xs flex items-center gap-2"
            >
              <User size={15} /> Profil
            </button>
          </nav>

          <button
            onClick={handleLogout}
            className="text-xs font-semibold text-gray-500 hover:text-red-600 hover:bg-red-50 px-3.5 py-2 rounded-xl transition flex items-center gap-2"
          >
            <LogOut size={15} /> Keluar
          </button>
        </div>
      </header>

      {/* Main Container */}
      <main className="max-w-4xl mx-auto px-4 sm:px-6 md:px-8 pt-4 md:pt-8">
        {/* Kartu Identitas Utama */}
        <div className="bg-[#0D0D0D] text-white p-6 rounded-3xl shadow-sm mb-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-center gap-4">
              <div className="w-14 h-14 rounded-2xl bg-white/10 border border-white/15 flex items-center justify-center font-extrabold text-lg text-white shrink-0">
                {displayName.substring(0, 2).toUpperCase()}
              </div>
              <div className="min-w-0">
                <h1 className="font-extrabold text-lg sm:text-xl capitalize truncate">{displayName}</h1>
                <p className="text-xs text-gray-400 truncate mt-0.5">
                  {instansi.trim() || 'Instansi belum diatur'}
                </p>
                <div className="inline-flex items-center gap-1.5 text-[11px] text-gray-300 bg-white/10 px-2.5 py-0.5 rounded-full mt-2">
                  <Mail size={11} />
                  <span className="truncate">{user.email}</span>
                </div>
              </div>
            </div>

            <button
              onClick={handleLogout}
              className="self-start sm:self-center px-4 py-2.5 rounded-2xl bg-rose-600/90 hover:bg-rose-600 text-white text-xs font-bold transition flex items-center gap-1.5 shrink-0"
            >
              <LogOut size={14} />
              <span>Keluar Akun</span>
            </button>
          </div>

          <div className="grid grid-cols-3 gap-3 mt-6 pt-5 border-t border-gray-800/80">
            <div>
              <p className="text-[10px] font-bold text-gray-400 uppercase tracking-wider">Tabungan</p>
              <p className="text-xs sm:text-sm font-extrabold text-emerald-400 mt-0.5 truncate">
                Rp {stats.totalTabungan.toLocaleString('id-ID')}
              </p>
            </div>
            <div>
              <p className="text-[10px] font-bold text-gray-400 uppercase tracking-wider">Transaksi</p>
              <p className="text-xs sm:text-sm font-extrabold text-white mt-0.5">
                {stats.totalTransaksi} Catatan
              </p>
            </div>
            <div>
              <p className="text-[10px] font-bold text-gray-400 uppercase tracking-wider">Agenda</p>
              <p className="text-xs sm:text-sm font-extrabold text-white mt-0.5">
                {stats.totalJadwal} Jadwal
              </p>
            </div>
          </div>
        </div>

        {/* Grid Form Profil & Keamanan */}
        <div className="grid grid-cols-1 md:grid-cols-12 gap-6">
          {/* Form Data Diri & Anggaran */}
          <form
            onSubmit={simpanProfil}
            className="md:col-span-7 bg-white p-6 rounded-3xl border border-gray-200/80 shadow-xs space-y-4"
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <User size={17} className="text-[#111111]" />
                <h2 className="font-bold text-sm text-[#111111]">Informasi Profil & Anggaran</h2>
              </div>
              {saveSuccess && (
                <span className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-700 bg-emerald-50 px-2.5 py-1 rounded-full">
                  <CheckCircle2 size={12} /> Tersimpan
                </span>
              )}
            </div>

            <div>
              <label className="text-[11px] font-bold text-gray-500 mb-1 block">Nama Lengkap / Panggilan</label>
              <div className="relative">
                <User size={14} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-400" />
                <input
                  type="text"
                  placeholder="Masukkan nama kamu"
                  value={nama}
                  onChange={(e) => setNama(e.target.value)}
                  className="w-full pl-9 pr-3.5 py-3 border border-gray-200 rounded-2xl text-xs font-semibold bg-[#F8F9FA] text-[#111111] outline-none focus:bg-white transition"
                />
              </div>
            </div>

            <div>
              <label className="text-[11px] font-bold text-gray-500 mb-1 block">Instansi / Unit Kerja</label>
              <div className="relative">
                <Building2 size={14} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-400" />
                <input
                  type="text"
                  placeholder="Contoh: Dinas Pendidikan, Pemkab, dll."
                  value={instansi}
                  onChange={(e) => setInstansi(e.target.value)}
                  className="w-full pl-9 pr-3.5 py-3 border border-gray-200 rounded-2xl text-xs font-semibold bg-[#F8F9FA] text-[#111111] outline-none focus:bg-white transition"
                />
              </div>
            </div>

            <div>
              <label className="text-[11px] font-bold text-gray-500 mb-1 flex items-center gap-1">
                <Sliders size={11} />
                <span>Batas Anggaran Belanja Bulanan (Rp)</span>
              </label>
              <div className="relative">
                <span className="absolute left-3.5 top-1/2 -translate-y-1/2 font-bold text-xs text-gray-400">Rp</span>
                <input
                  type="text"
                  inputMode="numeric"
                  placeholder="2.500.000"
                  value={monthlyBudget}
                  onChange={(e) => setMonthlyBudget(formatRibuan(e.target.value))}
                  className="w-full pl-9 pr-3.5 py-3 border border-gray-200 rounded-2xl text-xs font-bold bg-[#F8F9FA] text-[#111111] outline-none focus:bg-white transition"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={saving}
              className="w-full bg-[#111111] hover:bg-gray-800 disabled:opacity-60 text-white p-3.5 rounded-2xl font-bold text-xs transition flex items-center justify-center gap-2"
            >
              <Save size={15} />
              <span>{saving ? 'Menyimpan...' : 'Simpan Perubahan Profil'}</span>
            </button>
          </form>

          {/* Form Keamanan / Ubah Password */}
          <form
            onSubmit={ubahPassword}
            className="md:col-span-5 bg-white p-6 rounded-3xl border border-gray-200/80 shadow-xs flex flex-col justify-between space-y-4"
          >
            <div className="space-y-4">
              <div className="flex items-center gap-2">
                <Lock size={17} className="text-[#111111]" />
                <h2 className="font-bold text-sm text-[#111111]">Keamanan Akun</h2>
              </div>

              <div>
                <label className="text-[11px] font-bold text-gray-500 mb-1 block">Password Baru</label>
                <input
                  type="password"
                  placeholder="Minimal 6 karakter"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  className="w-full p-3 border border-gray-200 rounded-2xl text-xs font-semibold bg-[#F8F9FA] text-[#111111] outline-none focus:bg-white transition"
                />
              </div>

              <div>
                <label className="text-[11px] font-bold text-gray-500 mb-1 block">Konfirmasi Password Baru</label>
                <input
                  type="password"
                  placeholder="Ulangi password baru"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  className="w-full p-3 border border-gray-200 rounded-2xl text-xs font-semibold bg-[#F8F9FA] text-[#111111] outline-none focus:bg-white transition"
                />
              </div>

              {passMessage && (
                <p
                  className={`text-[11px] font-bold px-3 py-2 rounded-xl ${passMessage.type === 'ok'
                      ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                      : 'bg-rose-50 text-rose-700 border border-rose-200'
                    }`}
                >
                  {passMessage.text}
                </p>
              )}
            </div>

            <button
              type="submit"
              disabled={updatingPass}
              className="w-full bg-[#F3F4F6] hover:bg-gray-200 disabled:opacity-60 text-[#111111] p-3.5 rounded-2xl font-bold text-xs transition"
            >
              {updatingPass ? 'Memperbarui...' : 'Perbarui Password'}
            </button>
          </form>
        </div>
      </main>

      {/* Bottom Nav Mobile (4 Menu) */}
      <div className="fixed bottom-0 left-0 right-0 md:hidden bg-white/95 backdrop-blur-md border-t border-gray-200 flex justify-around items-center p-3 z-40">
        <button
          onClick={() => router.push('/')}
          className="flex flex-col items-center gap-1 text-gray-400 hover:text-[#111111]"
        >
          <Home size={18} />
          <span className="text-[10px] font-semibold">Beranda</span>
        </button>
        <button
          onClick={() => router.push('/tabungan')}
          className="flex flex-col items-center gap-1 text-gray-400 hover:text-[#111111]"
        >
          <PiggyBank size={18} />
          <span className="text-[10px] font-semibold">Tabungan</span>
        </button>
        <button
          onClick={() => router.push('/jadwal')}
          className="flex flex-col items-center gap-1 text-gray-400 hover:text-[#111111]"
        >
          <Calendar size={18} />
          <span className="text-[10px] font-semibold">Jadwal</span>
        </button>
        <button
          onClick={() => router.push('/profil')}
          className="flex flex-col items-center gap-1 text-[#111111]"
        >
          <User size={18} />
          <span className="text-[10px] font-bold">Profil</span>
        </button>
      </div>
    </div>
  )
}