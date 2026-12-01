"use client"
import { useEffect, useState } from 'react'
import { supabase } from '../../lib/supabase'
import { useRouter } from 'next/navigation'
import {
  LogOut, Home, PiggyBank, Calendar, User, Plus, Edit3, Trash2,
  CheckCircle2, Circle, Clock, Search, X, Bell
} from 'lucide-react'

export default function JadwalPage() {
  const [user, setUser] = useState<any>(null)
  const [userName, setUserName] = useState<string>('Pengguna')
  const [schedules, setSchedules] = useState<any[]>([])

  // Filter & Pencarian
  const [searchQuery, setSearchQuery] = useState('')
  const [filterStatus, setFilterStatus] = useState<'semua' | 'belum' | 'selesai'>('semua')

  // State Modal Tambah & Edit Jadwal
  const [showModal, setShowModal] = useState(false)
  const [editId, setEditId] = useState<string | null>(null)
  const [judul, setJudul] = useState('')
  const [tanggal, setTanggal] = useState('')
  const [waktu, setWaktu] = useState('')

  // State Notifikasi
  const [notifGranted, setNotifGranted] = useState(false)

  const router = useRouter()

  useEffect(() => {
    checkUserAndFetchData()
    cekIzinNotifikasi()
  }, [])

  const checkUserAndFetchData = async () => {
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) return router.push('/login')
    setUser(user)

    const { data: profile } = await supabase
      .from('profiles')
      .select('nama')
      .eq('id', user.id)
      .single()

    if (profile?.nama) setUserName(profile.nama)

    const { data: schData } = await supabase
      .from('schedules')
      .select('*')
      .eq('user_id', user.id)
      .order('tanggal', { ascending: true })
      .order('waktu', { ascending: true })

    if (schData) setSchedules(schData)
  }

  const cekIzinNotifikasi = () => {
    if (typeof window !== 'undefined' && 'Notification' in window) {
      if (Notification.permission === 'granted') {
        setNotifGranted(true)
      }
    }
  }

  const memintaIzinNotifikasi = async () => {
    if (!('Notification' in window)) {
      alert('Browser/HP kamu belum mendukung fitur notifikasi.')
      return
    }

    const permission = await Notification.requestPermission()
    if (permission === 'granted') {
      setNotifGranted(true)
      new Notification('Notifikasi Aktif!', {
        body: 'PNS Tracker akan mengingatkan agenda jadwal kamu.',
        icon: '/icon-192x192.png'
      })
    } else {
      alert('Izin notifikasi ditolak. Aktifkan melalui pengaturan browser HP kamu.')
    }
  }

  const bukaModalTambah = () => {
    setEditId(null)
    setJudul('')
    setTanggal(new Date().toLocaleDateString('en-CA'))
    setWaktu('08:00')
    setShowModal(true)
  }

  const bukaEditModal = (s: any) => {
    setEditId(s.id)
    setJudul(s.judul)
    setTanggal(s.tanggal)
    setWaktu(s.waktu || '')
    setShowModal(true)
  }

  const simpanJadwal = async () => {
    if (!judul.trim() || !tanggal) {
      alert('Judul agenda dan tanggal wajib diisi!')
      return
    }

    if (editId) {
      const { error } = await supabase
        .from('schedules')
        .update({
          judul: judul.trim(),
          tanggal,
          waktu: waktu || null
        })
        .eq('id', editId)

      if (error) {
        alert('Gagal memperbarui jadwal.')
        return
      }
    } else {
      const { error } = await supabase.from('schedules').insert([
        {
          user_id: user.id,
          judul: judul.trim(),
          tanggal,
          waktu: waktu || null,
          is_completed: false
        }
      ])

      if (error) {
        alert('Gagal menyimpan jadwal baru.')
        return
      }
    }

    setEditId(null)
    setJudul('')
    setTanggal('')
    setWaktu('')
    setShowModal(false)
    checkUserAndFetchData()
  }

  const toggleSelesai = async (s: any) => {
    const { error } = await supabase
      .from('schedules')
      .update({ is_completed: !s.is_completed })
      .eq('id', s.id)

    if (!error) {
      setSchedules((prev) =>
        prev.map((item) => (item.id === s.id ? { ...item, is_completed: !s.is_completed } : item))
      )
    }
  }

  const hapusJadwal = async (id: string) => {
    if (!window.confirm('Hapus agenda jadwal ini?')) return
    await supabase.from('schedules').delete().eq('id', id)
    checkUserAndFetchData()
  }

  const handleLogout = async () => {
    await supabase.auth.signOut()
    router.push('/login')
  }

  const totalAgenda = schedules.length
  const agendaSelesai = schedules.filter((s) => s.is_completed).length
  const agendaBelum = totalAgenda - agendaSelesai

  const filteredSchedules = schedules.filter((s) => {
    const matchSearch = s.judul.toLowerCase().includes(searchQuery.toLowerCase())
    const matchStatus =
      filterStatus === 'semua' ||
      (filterStatus === 'selesai' ? s.is_completed : !s.is_completed)
    return matchSearch && matchStatus
  })

  if (!user) return null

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
              className="px-5 py-2 text-xs font-bold rounded-xl bg-white text-[#111111] shadow-xs flex items-center gap-2"
            >
              <Calendar size={15} /> Jadwal
            </button>
            <button
              onClick={() => router.push('/profil')}
              className="px-5 py-2 text-xs font-medium rounded-xl text-gray-500 hover:text-[#111111] transition flex items-center gap-2"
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
      <main className="max-w-6xl mx-auto px-4 sm:px-6 md:px-8 pt-4 md:pt-8">
        {/* Header Halaman */}
        <div className="flex justify-between items-center mb-6 px-1 gap-2">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-[#111111] text-white flex items-center justify-center shadow-xs">
              <Calendar size={19} />
            </div>
            <div>
              <h1 className="font-extrabold text-lg text-[#111111] tracking-tight">Agenda & Jadwal</h1>
              <p className="text-[11px] font-medium text-gray-500">
                Daftar kegiatan <span className="capitalize font-semibold text-gray-700">{userName}</span>
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={memintaIzinNotifikasi}
              className={`px-3 py-2.5 rounded-2xl text-xs font-bold transition flex items-center gap-1.5 border ${notifGranted
                  ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                  : 'bg-white text-gray-700 border-gray-200 hover:bg-gray-100'
                }`}
              title="Pengingat Notifikasi"
            >
              <Bell size={15} className={notifGranted ? 'fill-emerald-600 text-emerald-600' : ''} />
              <span className="hidden sm:inline">{notifGranted ? 'Pengingat Aktif' : 'Aktifkan Pengingat'}</span>
            </button>

            <button
              onClick={bukaModalTambah}
              className="bg-[#111111] hover:bg-gray-800 text-white px-4 py-2.5 rounded-2xl text-xs font-bold transition flex items-center gap-1.5 shadow-xs active:scale-95"
            >
              <Plus size={15} />
              <span>Agenda Baru</span>
            </button>
          </div>
        </div>

        {/* Kartu Ringkasan Agenda */}
        <div className="grid grid-cols-3 gap-3 md:gap-4 mb-6">
          <div className="bg-white p-4 rounded-2xl border border-gray-200/80 shadow-2xs">
            <p className="text-[10px] font-bold text-gray-400 uppercase tracking-wider">Total Agenda</p>
            <p className="text-xl sm:text-2xl font-extrabold text-[#111111] mt-1">{totalAgenda}</p>
          </div>
          <div className="bg-white p-4 rounded-2xl border border-gray-200/80 shadow-2xs">
            <p className="text-[10px] font-bold text-amber-600 uppercase tracking-wider">Belum Selesai</p>
            <p className="text-xl sm:text-2xl font-extrabold text-[#111111] mt-1">{agendaBelum}</p>
          </div>
          <div className="bg-white p-4 rounded-2xl border border-gray-200/80 shadow-2xs">
            <p className="text-[10px] font-bold text-emerald-600 uppercase tracking-wider">Selesai</p>
            <p className="text-xl sm:text-2xl font-extrabold text-emerald-700 mt-1">{agendaSelesai}</p>
          </div>
        </div>

        {/* Pencarian & Filter */}
        <div className="flex flex-col sm:flex-row gap-2.5 mb-5">
          <div className="relative flex-1">
            <Search size={15} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-400" />
            <input
              type="text"
              placeholder="Cari judul agenda..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pl-9 pr-3.5 py-2.5 bg-white border border-gray-200 rounded-2xl text-xs font-medium text-[#111111] outline-none focus:border-gray-400 transition"
            />
          </div>

          <div className="flex gap-1 bg-white p-1 rounded-2xl border border-gray-200 shrink-0 self-start sm:self-auto">
            {(['semua', 'belum', 'selesai'] as const).map((status) => (
              <button
                key={status}
                onClick={() => setFilterStatus(status)}
                className={`px-3.5 py-1.5 text-xs font-bold rounded-xl capitalize transition ${filterStatus === status
                    ? 'bg-[#111111] text-white'
                    : 'text-gray-500 hover:text-[#111111]'
                  }`}
              >
                {status === 'belum' ? 'Belum Selesai' : status}
              </button>
            ))}
          </div>
        </div>

        {/* Daftar Agenda */}
        {filteredSchedules.length > 0 ? (
          <div className="space-y-2.5">
            {filteredSchedules.map((s) => (
              <div
                key={s.id}
                className={`bg-white p-4 rounded-2xl border transition flex items-center justify-between gap-3 shadow-2xs ${s.is_completed ? 'border-gray-200/60 opacity-80' : 'border-gray-200/80 hover:border-gray-300'
                  }`}
              >
                <div className="flex items-center gap-3.5 min-w-0 flex-1">
                  <button
                    onClick={() => toggleSelesai(s)}
                    className="shrink-0 text-gray-400 hover:text-emerald-600 transition"
                    title={s.is_completed ? 'Tandai belum selesai' : 'Tandai selesai'}
                  >
                    {s.is_completed ? (
                      <CheckCircle2 size={21} className="text-emerald-600" />
                    ) : (
                      <Circle size={21} />
                    )}
                  </button>

                  <div className="min-w-0 flex-1">
                    <p
                      className={`font-bold text-xs sm:text-sm truncate ${s.is_completed ? 'line-through text-gray-400' : 'text-[#111111]'
                        }`}
                    >
                      {s.judul}
                    </p>
                    <div className="flex flex-wrap items-center gap-2 mt-1">
                      <span className="inline-flex items-center gap-1 text-[11px] font-medium text-gray-500 bg-[#F3F4F6] px-2 py-0.5 rounded-lg">
                        <Calendar size={11} />
                        {s.tanggal}
                      </span>
                      {s.waktu && (
                        <span className="inline-flex items-center gap-1 text-[11px] font-medium text-gray-500 bg-[#F3F4F6] px-2 py-0.5 rounded-lg">
                          <Clock size={11} />
                          {s.waktu} WIB
                        </span>
                      )}
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-1 shrink-0">
                  <button
                    onClick={() => bukaEditModal(s)}
                    className="p-2 text-gray-400 hover:text-[#111111] hover:bg-gray-100 rounded-xl transition"
                    title="Edit Agenda"
                  >
                    <Edit3 size={15} />
                  </button>
                  <button
                    onClick={() => hapusJadwal(s.id)}
                    className="p-2 text-gray-400 hover:text-rose-600 hover:bg-rose-50 rounded-xl transition"
                    title="Hapus Agenda"
                  >
                    <Trash2 size={15} />
                  </button>
                </div>
              </div>
            ))}
          </div>
        ) : (
          <div className="text-center py-14 bg-white rounded-3xl border border-dashed border-gray-200">
            <Calendar size={32} className="mx-auto text-gray-300 mb-2" />
            <p className="text-xs text-gray-500 font-medium">
              {schedules.length === 0
                ? 'Belum ada jadwal tercatat. Klik "Agenda Baru" untuk menambahkan.'
                : 'Tidak ada agenda yang sesuai dengan filter.'}
            </p>
          </div>
        )}
      </main>

      {/* MODAL TAMBAH & EDIT JADWAL */}
      {showModal && (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-xs flex items-center justify-center z-50 p-4">
          <div className="bg-white w-full max-w-sm rounded-3xl p-6 border border-gray-200 shadow-xl">
            <div className="flex justify-between items-center mb-4">
              <h2 className="font-bold text-base text-[#111111]">
                {editId ? 'Edit Agenda' : 'Tambah Agenda Baru'}
              </h2>
              <button
                onClick={() => setShowModal(false)}
                className="p-1.5 bg-gray-100 hover:bg-gray-200 rounded-full transition"
              >
                <X size={16} />
              </button>
            </div>

            <label className="text-[11px] font-bold text-gray-500 mb-1 block">Judul Kegiatan / Agenda</label>
            <input
              type="text"
              placeholder="Contoh: Rapat Koordinasi, Bayar Pajak"
              value={judul}
              onChange={(e) => setJudul(e.target.value)}
              className="w-full p-3.5 border border-gray-200 rounded-2xl mb-3 text-xs font-semibold bg-[#F3F4F6] text-[#111111] outline-none focus:bg-white"
            />

            <div className="grid grid-cols-2 gap-2.5 mb-5">
              <div>
                <label className="text-[11px] font-bold text-gray-500 mb-1 block">Tanggal</label>
                <input
                  type="date"
                  value={tanggal}
                  onChange={(e) => setTanggal(e.target.value)}
                  className="w-full p-3 border border-gray-200 rounded-2xl text-xs font-semibold bg-[#F8F9FA] text-[#111111] outline-none focus:bg-white"
                />
              </div>
              <div>
                <label className="text-[11px] font-bold text-gray-500 mb-1 block">Jam (Opsional)</label>
                <input
                  type="time"
                  value={waktu}
                  onChange={(e) => setWaktu(e.target.value)}
                  className="w-full p-3 border border-gray-200 rounded-2xl text-xs font-semibold bg-[#F8F9FA] text-[#111111] outline-none focus:bg-white"
                />
              </div>
            </div>

            <button
              onClick={simpanJadwal}
              className="w-full bg-[#111111] hover:bg-gray-800 text-white p-3.5 rounded-2xl font-bold text-xs transition"
            >
              {editId ? 'Simpan Perubahan' : 'Simpan Agenda'}
            </button>
          </div>
        </div>
      )}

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
          className="flex flex-col items-center gap-1 text-[#111111]"
        >
          <Calendar size={18} />
          <span className="text-[10px] font-bold">Jadwal</span>
        </button>
        <button
          onClick={() => router.push('/profil')}
          className="flex flex-col items-center gap-1 text-gray-400 hover:text-[#111111]"
        >
          <User size={18} />
          <span className="text-[10px] font-semibold">Profil</span>
        </button>
      </div>
    </div>
  )
}