"use client"
import { useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'
import { useRouter } from 'next/navigation'
import {
  LogOut, Eye, EyeOff, X, Home, Calendar, User, Trash2, Edit3, Plus,
  ArrowUpRight, ArrowDownLeft, PieChart, CheckCircle2, Circle, Search,
  ChevronRight, History, Filter, CheckSquare, Square, Calculator,
  Delete, CornerDownLeft, Bell, PiggyBank, Target, Repeat,
  AlertTriangle, Sliders, BarChart3, FileSpreadsheet, Download
} from 'lucide-react'

const NAMA_BULAN_SINGKAT = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des']
const NAMA_BULAN_LENGKAP = [
  'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
  'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'
]

const STORAGE_TRX_ORDER_KEY = 'pns_tracker_trx_order'

const bacaUrutanLokal = (): Record<string, number> => {
  if (typeof window === 'undefined') return {}
  try {
    const raw = window.localStorage.getItem(STORAGE_TRX_ORDER_KEY)
    return raw ? JSON.parse(raw) : {}
  } catch {
    return {}
  }
}

const simpanUrutanLokal = (id: string | number) => {
  if (typeof window === 'undefined' || id === undefined || id === null) return
  try {
    const current = bacaUrutanLokal()
    current[String(id)] = Date.now()
    const entries = Object.entries(current)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 200)
    window.localStorage.setItem(STORAGE_TRX_ORDER_KEY, JSON.stringify(Object.fromEntries(entries)))
  } catch {
    // Abaikan jika storage penuh/diblokir
  }
}

// Pengurutan transaksi: tanggal terbaru di atas, lalu transaksi yang paling baru diinput di atas
const urutkanTransaksiTerbaru = (list: any[]) => {
  const localOrder = bacaUrutanLokal()

  return list
    .map((item, idx) => ({ item, idx }))
    .sort((a, b) => {
      const dayA = String(a.item.tanggal || '').slice(0, 10)
      const dayB = String(b.item.tanggal || '').slice(0, 10)
      if (dayB !== dayA) return dayB.localeCompare(dayA)

      const localA = localOrder[String(a.item.id)] || 0
      const localB = localOrder[String(b.item.id)] || 0
      if (localB !== localA) return localB - localA

      if (a.item.created_at && b.item.created_at) {
        const createdA = new Date(a.item.created_at).getTime()
        const createdB = new Date(b.item.created_at).getTime()
        if (!isNaN(createdA) && !isNaN(createdB) && createdB !== createdA) {
          return createdB - createdA
        }
      }

      if (typeof a.item.id === 'number' && typeof b.item.id === 'number') {
        return b.item.id - a.item.id
      }

      return b.idx - a.idx
    })
    .map((entry) => entry.item)
}

export default function Dashboard() {
  const [user, setUser] = useState<any>(null)
  const [userName, setUserName] = useState<string>('Pengguna')
  const [userInstansi, setUserInstansi] = useState<string>('')
  const [transactions, setTransactions] = useState<any[]>([])
  const [schedules, setSchedules] = useState<any[]>([])
  const [savingsGoals, setSavingsGoals] = useState<any[]>([])

  // State Limit Anggaran Bulanan
  const [monthlyBudget, setMonthlyBudget] = useState<number>(0)
  const [showBudgetModal, setShowBudgetModal] = useState(false)
  const [budgetInput, setBudgetInput] = useState('')

  // State Modal Grafik (Menu Kecil di Dekat Pembukuan)
  const [showChartModal, setShowChartModal] = useState(false)
  const [chartVisualType, setChartVisualType] = useState<'donat' | 'batang'>('donat')
  const [donutPeriod, setDonutPeriod] = useState<'bulan' | '30' | 'semua'>('bulan')
  const [activeSliceIdx, setActiveSliceIdx] = useState<number | null>(null)

  // State Grafik Batang (Opsi Alternatif)
  const [chartMode, setChartMode] = useState<'6m' | '12m'>('6m')
  const [chartYear, setChartYear] = useState<number>(new Date().getFullYear())
  const [selectedMonthKey, setSelectedMonthKey] = useState<string | null>(null)

  // State Ekspor Excel
  const [exportingExcel, setExportingExcel] = useState(false)

  const [showModal, setShowModal] = useState(false)
  const [showAllModal, setShowAllModal] = useState(false)
  const [showBalance, setShowBalance] = useState(true)

  // State Pop-up Kalkulator
  const [showCalcModal, setShowCalcModal] = useState(false)
  const [calcDisplay, setCalcDisplay] = useState('0')
  const [calcExpression, setCalcExpression] = useState('')

  const [filterRingkasan, setFilterRingkasan] = useState<string>('bulan')
  const [customDays, setCustomDays] = useState<number | ''>(14)

  const [searchQuery, setSearchQuery] = useState('')
  const [filterTypeModal, setFilterTypeModal] = useState<'semua' | 'pemasukan' | 'pengeluaran'>('semua')
  const [filterRangeModal, setFilterRangeModal] = useState<string>('semua')
  const [customRangeModalDays, setCustomRangeModalDays] = useState<number | ''>(7)

  const [selectedIds, setSelectedIds] = useState<string[]>([])
  const [isSelectMode, setIsSelectMode] = useState(false)

  // State Form Transaksi & Transaksi Rutin
  const [editId, setEditId] = useState<string | null>(null)
  const [jumlah, setJumlah] = useState('')
  const [kategori, setKategori] = useState('')
  const [jenis, setJenis] = useState('pemasukan')
  const [isRecurring, setIsRecurring] = useState(false)
  const [recurringDay, setRecurringDay] = useState<number>(1)
  const [autoBanner, setAutoBanner] = useState<string>('')

  // State Notifikasi
  const [notifGranted, setNotifGranted] = useState(false)

  const router = useRouter()

  useEffect(() => {
    checkUserAndFetchData()
    cekIzinNotifikasi()
  }, [])

  // Pengecek Jadwal & Penembak Notifikasi Otomatis
  useEffect(() => {
    if (!notifGranted || schedules.length === 0) return

    const interval = setInterval(() => {
      const sekarang = new Date()
      const jamSekarang = sekarang.toTimeString().substring(0, 5)
      const tanggalSekarang = sekarang.toLocaleDateString('en-CA')

      schedules.forEach((s) => {
        if (!s.is_completed && s.tanggal === tanggalSekarang && s.waktu === jamSekarang) {
          tampilkanNotifikasiHP(
            `Pengingat Jadwal: ${s.judul}`,
            `Agenda kamu dijadwalkan sekarang (${s.waktu}). Jangan lupa dikerjakan ya!`
          )
        }
      })
    }, 30000)

    return () => clearInterval(interval)
  }, [schedules, notifGranted])

  const checkUserAndFetchData = async () => {
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) return router.push('/login')
    setUser(user)

    // Ambil Profil & Batas Anggaran
    const { data: profile } = await supabase
      .from('profiles')
      .select('nama, instansi, monthly_budget')
      .eq('id', user.id)
      .single()

    if (profile) {
      if (profile.nama) setUserName(profile.nama)
      if (profile.instansi) setUserInstansi(profile.instansi)
      setMonthlyBudget(Number(profile.monthly_budget) || 0)
    }

    // Ambil Transaksi & Proses Transaksi Rutin Otomatis
    const { data: trxData } = await supabase
      .from('transactions')
      .select('*')
      .eq('user_id', user.id)
      .order('tanggal', { ascending: false })

    if (trxData) {
      const generatedCount = await prosesTransaksiRutin(user.id, trxData)
      if (generatedCount > 0) {
        const { data: refreshedTrx } = await supabase
          .from('transactions')
          .select('*')
          .eq('user_id', user.id)
          .order('tanggal', { ascending: false })
        if (refreshedTrx) setTransactions(urutkanTransaksiTerbaru(refreshedTrx))
        setAutoBanner(`${generatedCount} transaksi rutin bulan ini otomatis dicatat.`)
        setTimeout(() => setAutoBanner(''), 6000)
      } else {
        setTransactions(urutkanTransaksiTerbaru(trxData))
      }
    }

    // Ambil Pos Tabungan (untuk kalkulasi Saldo Aktif & ringkasan)
    const { data: goalsData } = await supabase
      .from('savings_goals')
      .select('*')
      .eq('user_id', user.id)
      .order('created_at', { ascending: true })
    if (goalsData) setSavingsGoals(goalsData)

    // Ambil Jadwal Terdekat
    const { data: schData } = await supabase
      .from('schedules')
      .select('*')
      .eq('user_id', user.id)
      .order('tanggal', { ascending: true })
      .limit(5)
    if (schData) setSchedules(schData)
  }

  // Mesin Otomatisasi Transaksi Rutin Bulanan
  const prosesTransaksiRutin = async (userId: string, listTrx: any[]) => {
    const today = new Date()
    const currentMonthKey = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}`
    const todayDate = today.getDate()

    const templates = listTrx.filter(
      (t) => t.is_recurring === true && t.recurring_day && t.last_generated_month !== currentMonthKey
    )

    let count = 0
    for (const tpl of templates) {
      if (todayDate >= Number(tpl.recurring_day)) {
        const dayStr = String(Math.min(Number(tpl.recurring_day), 28)).padStart(2, '0')
        const tanggalOtomatis = `${currentMonthKey}-${dayStr}`

        const { data: insertedAuto, error: insertErr } = await supabase
          .from('transactions')
          .insert([
            {
              user_id: userId,
              jenis: tpl.jenis,
              kategori: `${tpl.kategori} (Rutin)`,
              jumlah: Number(tpl.jumlah),
              tanggal: tanggalOtomatis,
              is_recurring: false
            }
          ])
          .select()

        if (!insertErr) {
          if (insertedAuto && insertedAuto[0]) {
            simpanUrutanLokal(insertedAuto[0].id)
          }
          await supabase
            .from('transactions')
            .update({ last_generated_month: currentMonthKey })
            .eq('id', tpl.id)
          count++
        }
      }
    }
    return count
  }

  // Fungsi Notifikasi HP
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
      tampilkanNotifikasiHP('Notifikasi Aktif!', 'PNS Tracker akan mengingatkan agenda jadwal kamu.')
    } else {
      alert('Izin notifikasi ditolak. Kamu bisa mengaktifkannya di pengaturan browser HP.')
    }
  }

  const tampilkanNotifikasiHP = (judul: string, pesan: string) => {
    if ('serviceWorker' in navigator && navigator.serviceWorker.controller) {
      navigator.serviceWorker.ready.then((reg) => {
        reg.showNotification(judul, {
          body: pesan,
          icon: '/icon-192x192.png',
          badge: '/icon-192x192.png',
          vibrate: [200, 100, 200]
        } as NotificationOptions)
      })
    } else if ('Notification' in window && Notification.permission === 'granted') {
      new Notification(judul, {
        body: pesan,
        icon: '/icon-192x192.png'
      })
    }
  }

  // Helper Format Rupiah Input
  const formatRibuan = (val: string) => {
    const raw = val.replace(/\D/g, '')
    if (!raw) return ''
    return Number(raw).toLocaleString('id-ID')
  }

  const handleJumlahChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setJumlah(formatRibuan(e.target.value))
  }

  // Quick Preset Nominal
  const tambahPresetNominal = (nominalTambah: number) => {
    const current = parseInt(jumlah.replace(/\./g, '') || '0', 10)
    const totalBaru = current + nominalTambah
    setJumlah(totalBaru.toLocaleString('id-ID'))
  }

  // Simpan Batas Anggaran Bulanan
  const simpanAnggaranBulanan = async () => {
    const cleanBudget = parseFloat(budgetInput.replace(/\./g, '')) || 0
    const { error } = await supabase
      .from('profiles')
      .upsert({ id: user.id, monthly_budget: cleanBudget })

    if (!error) {
      setMonthlyBudget(cleanBudget)
      setShowBudgetModal(false)
    } else {
      alert('Gagal menyimpan batas anggaran.')
    }
  }

  // Logika Kalkulator Fleksibel
  const handleCalcInput = (val: string) => {
    if (val === 'AC') {
      setCalcDisplay('0')
      setCalcExpression('')
      return
    }

    if (val === 'DEL') {
      if (calcDisplay.length <= 1 || calcDisplay === '0') {
        setCalcDisplay('0')
      } else {
        setCalcDisplay(calcDisplay.slice(0, -1))
      }
      return
    }

    if (['+', '-', '×', '÷', '%'].includes(val)) {
      if (calcExpression && calcDisplay !== '0') {
        try {
          const fullExpr = calcExpression + calcDisplay
          const sanitized = fullExpr.replace(/×/g, '*').replace(/÷/g, '/').replace(/%/g, '/100')
          // eslint-disable-next-line no-eval
          const currentResult = eval(sanitized)
          const rounded = Math.round(currentResult * 100) / 100
          setCalcExpression(rounded.toString() + ' ' + val + ' ')
          setCalcDisplay('0')
          return
        } catch {
          setCalcDisplay('Error')
          setCalcExpression('')
          return
        }
      }

      setCalcExpression((calcExpression ? calcExpression : calcDisplay) + ' ' + val + ' ')
      setCalcDisplay('0')
      return
    }

    if (val === '=') {
      if (!calcExpression) return
      try {
        const fullExpr = calcExpression + calcDisplay
        const sanitized = fullExpr.replace(/×/g, '*').replace(/÷/g, '/').replace(/%/g, '/100')
        // eslint-disable-next-line no-eval
        const result = eval(sanitized)
        const roundedResult = Math.round(result * 100) / 100
        setCalcDisplay(roundedResult.toString())
        setCalcExpression('')
      } catch {
        setCalcDisplay('Error')
        setCalcExpression('')
      }
      return
    }

    if (calcDisplay === '0') {
      setCalcDisplay(val)
    } else {
      setCalcDisplay(calcDisplay + val)
    }
  }

  const gunakanHasilKalkulator = () => {
    let finalValue = calcDisplay
    if (calcExpression && calcDisplay !== '0') {
      try {
        const fullExpr = calcExpression + calcDisplay
        const sanitized = fullExpr.replace(/×/g, '*').replace(/÷/g, '/').replace(/%/g, '/100')
        // eslint-disable-next-line no-eval
        const result = eval(sanitized)
        finalValue = (Math.round(result * 100) / 100).toString()
      } catch {
        finalValue = calcDisplay
      }
    }

    const numericValue = parseFloat(finalValue.replace(/[^0-9.]/g, ''))
    if (!isNaN(numericValue) && numericValue > 0) {
      setJumlah(Math.round(numericValue).toLocaleString('id-ID'))
      setShowCalcModal(false)
      setShowModal(true)
    }
  }

  const simpanTransaksi = async () => {
    const cleanJumlah = parseFloat(jumlah.replace(/\./g, ''))
    if (!cleanJumlah || !kategori.trim()) {
      alert('Nominal dan Keterangan wajib diisi!')
      return
    }

    const today = new Date()
    const tanggalHariIni = today.toLocaleDateString('en-CA')
    const currentMonthKey = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}`
    const safeDay = Math.min(Math.max(Number(recurringDay) || 1, 1), 28)

    if (editId) {
      await supabase
        .from('transactions')
        .update({
          jenis,
          kategori: kategori.trim(),
          jumlah: cleanJumlah,
          is_recurring: isRecurring,
          recurring_day: isRecurring ? safeDay : null
        })
        .eq('id', editId)
    } else {
      const { data: insertedRows } = await supabase
        .from('transactions')
        .insert([
          {
            user_id: user.id,
            jenis,
            kategori: kategori.trim(),
            jumlah: cleanJumlah,
            tanggal: tanggalHariIni,
            is_recurring: isRecurring,
            recurring_day: isRecurring ? safeDay : null,
            last_generated_month: isRecurring ? currentMonthKey : null
          }
        ])
        .select()

      if (insertedRows && insertedRows.length > 0) {
        const newTrx = insertedRows[0]
        simpanUrutanLokal(newTrx.id)
        setTransactions((prev) => urutkanTransaksiTerbaru([newTrx, ...prev]))
      }
    }

    setJumlah('')
    setKategori('')
    setEditId(null)
    setIsRecurring(false)
    setRecurringDay(1)
    setShowModal(false)
    checkUserAndFetchData()
  }

  const bukaModalTambah = (tipe: 'pemasukan' | 'pengeluaran') => {
    setEditId(null)
    setJenis(tipe)
    setKategori('')
    setJumlah('')
    setIsRecurring(false)
    setRecurringDay(new Date().getDate() > 28 ? 28 : new Date().getDate())
    setShowModal(true)
  }

  const bukaEditModal = (t: any) => {
    setEditId(t.id)
    setJenis(t.jenis)
    setKategori(t.kategori)
    setJumlah(Number(t.jumlah).toLocaleString('id-ID'))
    setIsRecurring(Boolean(t.is_recurring))
    setRecurringDay(Number(t.recurring_day) || 1)
    setShowModal(true)
  }

  const hapusTransaksi = async (id: string) => {
    if (window.confirm('Hapus catatan transaksi ini?')) {
      await supabase.from('transactions').delete().eq('id', id)
      checkUserAndFetchData()
    }
  }

  const hapusItemTerpilih = async () => {
    if (selectedIds.length === 0) return
    if (window.confirm(`Apakah Anda yakin ingin menghapus ${selectedIds.length} transaksi terpilih?`)) {
      await supabase.from('transactions').delete().in('id', selectedIds)
      setSelectedIds([])
      setIsSelectMode(false)
      checkUserAndFetchData()
    }
  }

  const toggleSelectId = (id: string) => {
    if (selectedIds.includes(id)) {
      setSelectedIds(selectedIds.filter((item) => item !== id))
    } else {
      setSelectedIds([...selectedIds, id])
    }
  }

  const toggleSelectAllModal = () => {
    if (selectedIds.length === filteredModalTransactions.length) {
      setSelectedIds([])
    } else {
      setSelectedIds(filteredModalTransactions.map((t) => t.id))
    }
  }

  const handleLogout = async () => {
    await supabase.auth.signOut()
    router.push('/login')
  }

  // Perhitungan Keuangan & Anggaran Bulanan
  let ringkasanPemasukan = 0
  let ringkasanPengeluaran = 0
  let arusKasBersih = 0
  let pengeluaranBulanIni = 0

  const now = new Date()
  const currentMonth = now.getMonth()
  const currentYear = now.getFullYear()

  transactions.forEach((t) => {
    const tAmount = Number(t.jumlah)
    const tDate = new Date(t.tanggal)

    if (t.jenis === 'pemasukan') arusKasBersih += tAmount
    else arusKasBersih -= tAmount

    if (tDate.getFullYear() === currentYear && tDate.getMonth() === currentMonth && t.jenis === 'pengeluaran') {
      pengeluaranBulanIni += tAmount
    }

    if (filterRingkasan === 'semua') {
      if (t.jenis === 'pemasukan') ringkasanPemasukan += tAmount
      else ringkasanPengeluaran += tAmount
    } else if (filterRingkasan === 'bulan') {
      if (tDate.getFullYear() === currentYear && tDate.getMonth() === currentMonth) {
        if (t.jenis === 'pemasukan') ringkasanPemasukan += tAmount
        else ringkasanPengeluaran += tAmount
      }
    } else {
      const diffTime = now.getTime() - tDate.getTime()
      const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24))
      const limitDays = filterRingkasan === '7' ? 7 : filterRingkasan === '30' ? 30 : Number(customDays) || 0

      if (diffDays <= limitDays && diffDays >= -1) {
        if (t.jenis === 'pemasukan') ringkasanPemasukan += tAmount
        else ringkasanPengeluaran += tAmount
      }
    }
  })

  const totalTabungan = savingsGoals.reduce((acc, g) => acc + (Number(g.terkumpul) || 0), 0)
  const saldoAktif = arusKasBersih - totalTabungan

  const rasioPengeluaran =
    ringkasanPemasukan > 0 ? Math.min(Math.round((ringkasanPengeluaran / ringkasanPemasukan) * 100), 100) : 0

  const persenAnggaran =
    monthlyBudget > 0 ? Math.round((pengeluaranBulanIni / monthlyBudget) * 100) : 0

  // --- PERHITUNGAN DATA GRAFIK DONAT (PEMASUKAN VS PENGELUARAN) ---
  const transaksiPeriodeDonat = transactions.filter((t) => {
    const tDate = new Date(t.tanggal)
    if (donutPeriod === 'bulan') {
      return tDate.getFullYear() === currentYear && tDate.getMonth() === currentMonth
    }
    if (donutPeriod === '30') {
      const diffDays = Math.ceil((now.getTime() - tDate.getTime()) / (1000 * 60 * 60 * 24))
      return diffDays <= 30 && diffDays >= -1
    }
    return true
  })

  const masukTrxDonat = transaksiPeriodeDonat.filter((t) => t.jenis === 'pemasukan')
  const keluarTrxDonat = transaksiPeriodeDonat.filter((t) => t.jenis === 'pengeluaran')
  const totalMasukDonat = masukTrxDonat.reduce((acc, t) => acc + (Number(t.jumlah) || 0), 0)
  const totalKeluarDonat = keluarTrxDonat.reduce((acc, t) => acc + (Number(t.jumlah) || 0), 0)
  const totalDonutValue = totalMasukDonat + totalKeluarDonat
  const selisihDonat = totalMasukDonat - totalKeluarDonat

  const donutItems = [
    {
      label: 'Pemasukan',
      value: totalMasukDonat,
      count: masukTrxDonat.length,
      color: '#10B981',
      percent: totalDonutValue > 0 ? Math.round((totalMasukDonat / totalDonutValue) * 100) : 0
    },
    {
      label: 'Pengeluaran',
      value: totalKeluarDonat,
      count: keluarTrxDonat.length,
      color: '#F43F5E',
      percent: totalDonutValue > 0 ? Math.round((totalKeluarDonat / totalDonutValue) * 100) : 0
    }
  ]

  const activeDonutSegmentsSource = donutItems.filter((item) => item.value > 0)
  const focusedDonutItem =
    activeSliceIdx !== null && activeDonutSegmentsSource[activeSliceIdx]
      ? activeDonutSegmentsSource[activeSliceIdx]
      : null

  const donutRadius = 74
  const donutCircumference = 2 * Math.PI * donutRadius
  let accumulatedArc = 0
  const donutSegments = activeDonutSegmentsSource.map((item, idx) => {
    const fraction = totalDonutValue > 0 ? item.value / totalDonutValue : 0
    const arcLength = fraction * donutCircumference
    const gap = activeDonutSegmentsSource.length > 1 ? 3 : 0
    const dashArray = `${Math.max(arcLength - gap, 2)} ${donutCircumference}`
    const dashOffset = -accumulatedArc
    accumulatedArc += arcLength
    return { ...item, idx, dashArray, dashOffset }
  })

  // --- PERHITUNGAN DATA GRAFIK BATANG (OPSI ALTERNATIF) ---
  const availableYears = Array.from(
    new Set([
      currentYear,
      ...transactions
        .map((t) => Number(String(t.tanggal || '').slice(0, 4)))
        .filter((yr) => !isNaN(yr) && yr > 2000)
    ])
  ).sort((a, b) => b - a)

  const monthBuckets: {
    key: string
    label: string
    fullLabel: string
    pemasukan: number
    pengeluaran: number
  }[] = []

  if (chartMode === '6m') {
    for (let i = 5; i >= 0; i--) {
      const d = new Date(currentYear, currentMonth - i, 1)
      const y = d.getFullYear()
      const m = d.getMonth()
      const key = `${y}-${String(m + 1).padStart(2, '0')}`
      monthBuckets.push({
        key,
        label: NAMA_BULAN_SINGKAT[m],
        fullLabel: `${NAMA_BULAN_LENGKAP[m]} ${y}`,
        pemasukan: 0,
        pengeluaran: 0
      })
    }
  } else {
    for (let m = 0; m < 12; m++) {
      const key = `${chartYear}-${String(m + 1).padStart(2, '0')}`
      monthBuckets.push({
        key,
        label: NAMA_BULAN_SINGKAT[m],
        fullLabel: `${NAMA_BULAN_LENGKAP[m]} ${chartYear}`,
        pemasukan: 0,
        pengeluaran: 0
      })
    }
  }

  transactions.forEach((t) => {
    const key = String(t.tanggal || '').slice(0, 7)
    const bucket = monthBuckets.find((b) => b.key === key)
    if (bucket) {
      const amt = Number(t.jumlah) || 0
      if (t.jenis === 'pemasukan') bucket.pemasukan += amt
      else bucket.pengeluaran += amt
    }
  })

  const maxChartVal = Math.max(
    1,
    ...monthBuckets.map((b) => Math.max(b.pemasukan, b.pengeluaran))
  )

  const defaultFocusedKey =
    monthBuckets.find((b) => b.key === `${currentYear}-${String(currentMonth + 1).padStart(2, '0')}`)?.key ||
    monthBuckets[monthBuckets.length - 1]?.key

  const focusedBucket =
    monthBuckets.find((b) => b.key === selectedMonthKey) ||
    monthBuckets.find((b) => b.key === defaultFocusedKey) ||
    monthBuckets[0]

  const filteredModalTransactions = transactions.filter((t) => {
    const matchSearch = (t.kategori || '').toLowerCase().includes(searchQuery.toLowerCase())
    const matchType = filterTypeModal === 'semua' || t.jenis === filterTypeModal

    let matchRange = true
    const tDate = new Date(t.tanggal)

    if (filterRangeModal === 'bulan') {
      matchRange = tDate.getFullYear() === currentYear && tDate.getMonth() === currentMonth
    } else if (filterRangeModal !== 'semua') {
      const diffTime = now.getTime() - tDate.getTime()
      const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24))
      const limitDays =
        filterRangeModal === '7' ? 7 : filterRangeModal === '30' ? 30 : Number(customRangeModalDays) || 0
      matchRange = diffDays <= limitDays && diffDays >= -1
    }

    return matchSearch && matchType && matchRange
  })

  // Fitur Ekspor Laporan Keuangan ke Excel (.xlsx dengan Styling)
  const eksporLaporanExcel = async (sumber: 'semua' | 'terfilter' = 'semua') => {
    try {
      setExportingExcel(true)
      const mod: any = await import('xlsx-js-style')
      const XLSX = mod.default || mod

      const dataSumber = sumber === 'terfilter' ? filteredModalTransactions : transactions
      const tanggalCetak = new Date().toLocaleDateString('id-ID', {
        day: '2-digit',
        month: 'long',
        year: 'numeric'
      })

      const borderTipis = {
        top: { style: 'thin', color: { rgb: 'D1D5DB' } },
        bottom: { style: 'thin', color: { rgb: 'D1D5DB' } },
        left: { style: 'thin', color: { rgb: 'D1D5DB' } },
        right: { style: 'thin', color: { rgb: 'D1D5DB' } }
      }

      const styleJudul = {
        font: { bold: true, sz: 14, color: { rgb: '111111' } },
        alignment: { vertical: 'center' }
      }

      const styleHeaderTabel = {
        font: { bold: true, sz: 10, color: { rgb: 'FFFFFF' } },
        fill: { fgColor: { rgb: '111111' } },
        alignment: { horizontal: 'center', vertical: 'center' },
        border: borderTipis
      }

      const styleTotalRow = {
        font: { bold: true, sz: 10, color: { rgb: '111111' } },
        fill: { fgColor: { rgb: 'E5E7EB' } },
        border: borderTipis
      }

      const wb = XLSX.utils.book_new()

      // --- SHEET 1: RINGKASAN & REKAP BULANAN ---
      const totalMasukAll = dataSumber
        .filter((t) => t.jenis === 'pemasukan')
        .reduce((acc, t) => acc + (Number(t.jumlah) || 0), 0)
      const totalKeluarAll = dataSumber
        .filter((t) => t.jenis === 'pengeluaran')
        .reduce((acc, t) => acc + (Number(t.jumlah) || 0), 0)

      const aoaRingkasan: any[][] = [
        ['LAPORAN KEUANGAN - PNS TRACKER'],
        [`Nama Pengguna: ${userName}`, '', '', `Instansi: ${userInstansi || '-'}`],
        [`Tanggal Ekspor: ${tanggalCetak}`, '', '', `Cakupan Data: ${sumber === 'terfilter' ? 'Hasil Filter Riwayat' : 'Seluruh Transaksi'}`],
        [],
        ['RINGKASAN POSISI KEUANGAN', 'NOMINAL'],
        ['Total Pemasukan', totalMasukAll],
        ['Total Pengeluaran', totalKeluarAll],
        ['Arus Kas Bersih', totalMasukAll - totalKeluarAll],
        ['Total Dana Pos Tabungan', totalTabungan],
        ['Saldo Aktif Siap Pakai', saldoAktif],
        ['Batas Anggaran Bulanan', monthlyBudget],
        [],
        [`REKAP ARUS KAS BULANAN (${chartYear})`, '', '', '', ''],
        ['Bulan', 'Pemasukan', 'Pengeluaran', 'Selisih Bersih', 'Rasio Keluar']
      ]

      let rekapMasukTahun = 0
      let rekapKeluarTahun = 0

      for (let m = 0; m < 12; m++) {
        const key = `${chartYear}-${String(m + 1).padStart(2, '0')}`
        let masukBln = 0
        let keluarBln = 0
        transactions.forEach((t) => {
          if (String(t.tanggal || '').slice(0, 7) === key) {
            if (t.jenis === 'pemasukan') masukBln += Number(t.jumlah) || 0
            else keluarBln += Number(t.jumlah) || 0
          }
        })
        rekapMasukTahun += masukBln
        rekapKeluarTahun += keluarBln
        const rasioBln = masukBln > 0 ? keluarBln / masukBln : 0
        aoaRingkasan.push([
          `${NAMA_BULAN_LENGKAP[m]} ${chartYear}`,
          masukBln,
          keluarBln,
          masukBln - keluarBln,
          rasioBln
        ])
      }

      aoaRingkasan.push([
        `TOTAL TAHUN ${chartYear}`,
        rekapMasukTahun,
        rekapKeluarTahun,
        rekapMasukTahun - rekapKeluarTahun,
        rekapMasukTahun > 0 ? rekapKeluarTahun / rekapMasukTahun : 0
      ])

      const wsRingkasan = XLSX.utils.aoa_to_sheet(aoaRingkasan)
      wsRingkasan['!merges'] = [
        { s: { r: 0, c: 0 }, e: { r: 0, c: 4 } },
        { s: { r: 12, c: 0 }, e: { r: 12, c: 4 } }
      ]
      wsRingkasan['!cols'] = [
        { wch: 28 },
        { wch: 20 },
        { wch: 20 },
        { wch: 20 },
        { wch: 15 }
      ]

      if (wsRingkasan['A1']) wsRingkasan['A1'].s = styleJudul
      if (wsRingkasan['A13']) wsRingkasan['A13'].s = { font: { bold: true, sz: 11, color: { rgb: '111111' } } }

        ;['A5', 'B5'].forEach((ref) => {
          if (wsRingkasan[ref]) wsRingkasan[ref].s = styleHeaderTabel
        })
      for (let r = 6; r <= 11; r++) {
        if (wsRingkasan[`A${r}`]) {
          wsRingkasan[`A${r}`].s = { font: { sz: 10, bold: r === 10 }, border: borderTipis }
        }
        if (wsRingkasan[`B${r}`]) {
          wsRingkasan[`B${r}`].t = 'n'
          wsRingkasan[`B${r}`].z = '"Rp "#,##0'
          wsRingkasan[`B${r}`].s = {
            font: { sz: 10, bold: r === 10 },
            border: borderTipis,
            alignment: { horizontal: 'right' }
          }
        }
      }

      ;['A14', 'B14', 'C14', 'D14', 'E14'].forEach((ref) => {
        if (wsRingkasan[ref]) wsRingkasan[ref].s = styleHeaderTabel
      })
      for (let r = 15; r <= 27; r++) {
        const isTotal = r === 27
        const baseStyle = isTotal ? styleTotalRow : { font: { sz: 10 }, border: borderTipis }
        if (wsRingkasan[`A${r}`]) wsRingkasan[`A${r}`].s = baseStyle
          ;['B', 'C', 'D'].forEach((col) => {
            const cell = wsRingkasan[`${col}${r}`]
            if (cell) {
              cell.t = 'n'
              cell.z = '"Rp "#,##0'
              cell.s = { ...baseStyle, alignment: { horizontal: 'right' } }
            }
          })
        if (wsRingkasan[`E${r}`]) {
          wsRingkasan[`E${r}`].t = 'n'
          wsRingkasan[`E${r}`].z = '0%'
          wsRingkasan[`E${r}`].s = { ...baseStyle, alignment: { horizontal: 'center' } }
        }
      }

      XLSX.utils.book_append_sheet(wb, wsRingkasan, 'Rekap Keuangan')

      // --- SHEET 2: RINCIAN TRANSAKSI ---
      const aoaTransaksi: any[][] = [
        ['No', 'Tanggal', 'Jenis', 'Keterangan', 'Nominal', 'Status Rutin']
      ]

      dataSumber.forEach((t, idx) => {
        aoaTransaksi.push([
          idx + 1,
          t.tanggal || '-',
          t.jenis === 'pemasukan' ? 'Pemasukan' : 'Pengeluaran',
          t.kategori || '-',
          Number(t.jumlah) || 0,
          t.is_recurring ? `Rutin tiap tgl ${t.recurring_day}` : 'Reguler'
        ])
      })

      aoaTransaksi.push(['', '', '', 'TOTAL PEMASUKAN', totalMasukAll, ''])
      aoaTransaksi.push(['', '', '', 'TOTAL PENGELUARAN', totalKeluarAll, ''])
      aoaTransaksi.push(['', '', '', 'SELISIH BERSIH', totalMasukAll - totalKeluarAll, ''])

      const wsTransaksi = XLSX.utils.aoa_to_sheet(aoaTransaksi)
      wsTransaksi['!cols'] = [
        { wch: 6 },
        { wch: 14 },
        { wch: 15 },
        { wch: 28 },
        { wch: 20 },
        { wch: 20 }
      ]

        ;['A1', 'B1', 'C1', 'D1', 'E1', 'F1'].forEach((ref) => {
          if (wsTransaksi[ref]) wsTransaksi[ref].s = styleHeaderTabel
        })

      const totalRowsCount = dataSumber.length
      for (let i = 0; i < totalRowsCount; i++) {
        const r = i + 2
        const isMasuk = dataSumber[i].jenis === 'pemasukan'
        const zebraFill = i % 2 === 1 ? { fgColor: { rgb: 'F9FAFB' } } : undefined

          ;['A', 'B', 'C', 'D', 'E', 'F'].forEach((col) => {
            const cell = wsTransaksi[`${col}${r}`]
            if (!cell) return
            cell.s = {
              font: {
                sz: 10,
                bold: col === 'C' || col === 'E',
                color:
                  col === 'C'
                    ? { rgb: isMasuk ? '047857' : 'BE123C' }
                    : { rgb: '111111' }
              },
              fill: zebraFill,
              border: borderTipis,
              alignment: {
                horizontal: col === 'A' || col === 'B' || col === 'C' ? 'center' : col === 'E' ? 'right' : 'left'
              }
            }
            if (col === 'E') {
              cell.t = 'n'
              cell.z = '"Rp "#,##0'
            }
          })
      }

      for (let offset = 1; offset <= 3; offset++) {
        const r = totalRowsCount + 1 + offset
          ;['A', 'B', 'C', 'D', 'E', 'F'].forEach((col) => {
            const cell = wsTransaksi[`${col}${r}`]
            if (!cell) return
            cell.s = {
              ...styleTotalRow,
              alignment: { horizontal: col === 'E' ? 'right' : 'left' }
            }
            if (col === 'E') {
              cell.t = 'n'
              cell.z = '"Rp "#,##0'
            }
          })
      }

      XLSX.utils.book_append_sheet(wb, wsTransaksi, 'Rincian Transaksi')

      // --- SHEET 3: POS TABUNGAN ---
      const aoaTabungan: any[][] = [
        ['No', 'Nama Pos / Target', 'Target Nominal', 'Dana Terkumpul', 'Sisa Target', 'Progres', 'Status']
      ]

      savingsGoals.forEach((g, idx) => {
        const target = Number(g.target_nominal) || 0
        const terkumpul = Number(g.terkumpul) || 0
        const sisa = Math.max(target - terkumpul, 0)
        const progres = target > 0 ? Math.min(terkumpul / target, 1) : 0
        aoaTabungan.push([
          idx + 1,
          g.nama_target,
          target,
          terkumpul,
          sisa,
          progres,
          terkumpul >= target ? 'Tercapai' : 'Berjalan'
        ])
      })

      const totalTargetAll = savingsGoals.reduce((acc, g) => acc + (Number(g.target_nominal) || 0), 0)
      aoaTabungan.push([
        '',
        'TOTAL POS TABUNGAN',
        totalTargetAll,
        totalTabungan,
        Math.max(totalTargetAll - totalTabungan, 0),
        totalTargetAll > 0 ? Math.min(totalTabungan / totalTargetAll, 1) : 0,
        ''
      ])

      const wsTabungan = XLSX.utils.aoa_to_sheet(aoaTabungan)
      wsTabungan['!cols'] = [
        { wch: 6 },
        { wch: 28 },
        { wch: 20 },
        { wch: 20 },
        { wch: 20 },
        { wch: 12 },
        { wch: 14 }
      ]

        ;['A1', 'B1', 'C1', 'D1', 'E1', 'F1', 'G1'].forEach((ref) => {
          if (wsTabungan[ref]) wsTabungan[ref].s = styleHeaderTabel
        })

      for (let r = 2; r <= savingsGoals.length + 2; r++) {
        const isTotal = r === savingsGoals.length + 2
        const baseStyle = isTotal ? styleTotalRow : { font: { sz: 10 }, border: borderTipis }
          ;['A', 'B', 'C', 'D', 'E', 'F', 'G'].forEach((col) => {
            const cell = wsTabungan[`${col}${r}`]
            if (!cell) return
            cell.s = {
              ...baseStyle,
              alignment: {
                horizontal:
                  col === 'A' || col === 'F' || col === 'G'
                    ? 'center'
                    : col === 'C' || col === 'D' || col === 'E'
                      ? 'right'
                      : 'left'
              }
            }
            if (col === 'C' || col === 'D' || col === 'E') {
              cell.t = 'n'
              cell.z = '"Rp "#,##0'
            }
            if (col === 'F') {
              cell.t = 'n'
              cell.z = '0%'
            }
          })
      }

      XLSX.utils.book_append_sheet(wb, wsTabungan, 'Pos Tabungan')

      const fileDate = new Date().toLocaleDateString('en-CA')
      XLSX.writeFile(wb, `Laporan_Keuangan_PNS_Tracker_${fileDate}.xlsx`)
    } catch (err) {
      console.error(err)
      alert('Gagal mengekspor Excel. Pastikan package xlsx-js-style sudah terpasang.')
    } finally {
      setExportingExcel(false)
    }
  }

  if (!user) return null

  const saranPemasukan = ['Gaji Pokok', 'Sertifikasi', 'Tunjangan', 'Honor Extra', 'Bisnis']
  const saranPengeluaran = ['Makan & Minum', 'Transportasi', 'Cicilan / Koperasi', 'Belanja', 'Tagihan']
  const presetNominal = [15000, 25000, 50000, 100000]

  return (
    <div className="w-full min-h-[100dvh] overflow-x-hidden bg-[#F3F4F6] text-[#111111] font-sans antialiased pb-32 md:pb-12 select-none sm:select-auto">
      <style>{`
        @keyframes sheetSlideUp {
          from { opacity: 0; transform: translateY(24px); }
          to { opacity: 1; transform: translateY(0); }
        }
        @keyframes fadeBackdrop {
          from { opacity: 0; }
          to { opacity: 1; }
        }
        .animate-sheet-up {
          animation: sheetSlideUp 0.24s cubic-bezier(0.22, 1, 0.36, 1) forwards;
        }
        .animate-backdrop {
          animation: fadeBackdrop 0.2s ease-out forwards;
        }
        .no-scrollbar::-webkit-scrollbar {
          display: none;
        }
        .no-scrollbar {
          -ms-overflow-style: none;
          scrollbar-width: none;
        }
        button, a, select {
          -webkit-tap-highlight-color: transparent;
        }
      `}</style>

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
              className="px-5 py-2 text-xs font-bold rounded-xl bg-white text-[#111111] shadow-xs flex items-center gap-2"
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

      {/* Top App Bar Sticky Khusus Smartphone */}
      <header className="md:hidden sticky top-0 z-30 bg-[#F3F4F6]/90 backdrop-blur-md border-b border-gray-200/70 px-4 py-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-full bg-[#111111] text-white flex items-center justify-center font-bold text-xs shrink-0 shadow-2xs">
              {userName.substring(0, 2).toUpperCase()}
            </div>
            <div className="min-w-0">
              <p className="text-[10px] font-semibold text-gray-400 leading-tight">Halo,</p>
              <h1 className="font-bold text-sm text-[#111111] capitalize truncate leading-tight">{userName}</h1>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              onClick={() => eksporLaporanExcel('semua')}
              disabled={exportingExcel}
              className="h-9 px-3 rounded-xl text-[11px] font-bold bg-emerald-700 hover:bg-emerald-800 disabled:opacity-60 text-white transition flex items-center gap-1.5 shadow-2xs active:scale-95 touch-manipulation"
              title="Ekspor Laporan Keuangan ke Excel"
            >
              <FileSpreadsheet size={14} />
              <span>{exportingExcel ? 'Proses...' : 'Excel'}</span>
            </button>

            <button
              onClick={memintaIzinNotifikasi}
              className={`w-9 h-9 rounded-xl transition flex items-center justify-center border active:scale-95 touch-manipulation ${notifGranted
                  ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                  : 'bg-white text-gray-700 border-gray-200'
                }`}
              title="Aktifkan Notifikasi HP"
            >
              <Bell size={16} className={notifGranted ? 'fill-emerald-600 text-emerald-600' : ''} />
            </button>

            <button
              onClick={handleLogout}
              className="w-9 h-9 text-gray-500 bg-white rounded-xl border border-gray-200 flex items-center justify-center active:scale-95 transition touch-manipulation"
              title="Keluar"
            >
              <LogOut size={16} />
            </button>
          </div>
        </div>
      </header>

      {/* Main Container */}
      <main className="max-w-6xl mx-auto px-4 sm:px-6 md:px-8 pt-3.5 md:pt-8">
        {/* Banner Info Transaksi Rutin Otomatis */}
        {autoBanner && (
          <div className="mb-4 bg-emerald-600 text-white px-4 py-3 rounded-2xl text-xs font-bold flex items-center justify-between shadow-sm">
            <div className="flex items-center gap-2">
              <Repeat size={15} className="shrink-0" />
              <span>{autoBanner}</span>
            </div>
            <button onClick={() => setAutoBanner('')} className="p-1 hover:bg-emerald-700 rounded-lg shrink-0">
              <X size={14} />
            </button>
          </div>
        )}

        {/* Header Profil & Aksi Desktop */}
        <div className="hidden md:flex justify-between items-center mb-6 px-1 gap-2">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-full bg-gray-200 border border-gray-300 flex items-center justify-center font-bold text-sm text-[#111111] shrink-0">
              {userName.substring(0, 2).toUpperCase()}
            </div>
            <div className="min-w-0">
              <p className="text-[11px] font-semibold text-gray-400">Selamat Datang,</p>
              <h1 className="font-bold text-base text-[#111111] capitalize truncate">{userName}</h1>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              onClick={() => eksporLaporanExcel('semua')}
              disabled={exportingExcel}
              className="px-3.5 py-2 rounded-2xl text-xs font-bold bg-emerald-700 hover:bg-emerald-800 disabled:opacity-60 text-white transition flex items-center gap-1.5 shadow-2xs active:scale-95"
              title="Ekspor Laporan Keuangan ke Excel"
            >
              <FileSpreadsheet size={15} />
              <span>{exportingExcel ? 'Menyiapkan...' : 'Ekspor Excel'}</span>
            </button>

            <button
              onClick={memintaIzinNotifikasi}
              className={`px-3.5 py-2 rounded-2xl text-xs font-bold transition flex items-center gap-1.5 border ${notifGranted
                  ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                  : 'bg-white text-gray-700 border-gray-200 hover:bg-gray-100'
                }`}
              title="Aktifkan Notifikasi HP"
            >
              <Bell size={15} className={notifGranted ? 'fill-emerald-600 text-emerald-600' : ''} />
              <span>{notifGranted ? 'Notifikasi Aktif' : 'Notifikasi'}</span>
            </button>
          </div>
        </div>

        {/* Highlight Grid: Kartu Saldo & Pembukuan */}
        <div className="grid grid-cols-1 md:grid-cols-12 gap-3.5 sm:gap-4 md:gap-6 mb-4 sm:mb-6">
          {/* KARTU SALDO HITAM */}
          <div className="md:col-span-6 bg-[#0D0D0D] text-white p-5 sm:p-6 rounded-3xl shadow-sm flex flex-col justify-between">
            <div className="mb-5 sm:mb-6">
              <div className="flex items-center justify-between gap-2 mb-1.5">
                <span className="text-[10px] tracking-wider text-gray-400 font-bold uppercase">
                  SALDO AKTIF SIAP PAKAI
                </span>
                {totalTabungan > 0 && (
                  <button
                    onClick={() => router.push('/tabungan')}
                    className="text-[10px] font-semibold bg-white/10 hover:bg-white/15 active:scale-95 text-emerald-300 px-2.5 py-1 rounded-full transition tabular-nums touch-manipulation"
                  >
                    Tabungan: {showBalance ? `Rp ${totalTabungan.toLocaleString('id-ID')}` : '••••••'}
                  </button>
                )}
              </div>

              <div className="flex items-center justify-between sm:justify-start gap-3">
                <h2 className="text-2xl sm:text-3xl font-extrabold tracking-tight tabular-nums select-text truncate">
                  {showBalance ? `Rp ${saldoAktif.toLocaleString('id-ID')}` : 'Rp ••••••••'}
                </h2>
                <button
                  onClick={() => setShowBalance(!showBalance)}
                  className="w-9 h-9 sm:w-8 sm:h-8 rounded-full bg-[#1A1A1A] hover:bg-gray-800 active:scale-90 flex items-center justify-center text-gray-400 hover:text-white transition shrink-0 touch-manipulation"
                  aria-label="Sembunyikan atau tampilkan saldo"
                >
                  {showBalance ? <EyeOff size={15} /> : <Eye size={15} />}
                </button>
              </div>
            </div>

            {/* TOMBOL PEMASUKAN & PENGELUARAN */}
            <div className="grid grid-cols-2 gap-2.5 sm:gap-3.5 pt-4 sm:pt-5 border-t border-gray-800/60">
              <button
                onClick={() => bukaModalTambah('pemasukan')}
                className="bg-white hover:bg-gray-100 text-[#0D0D0D] py-3.5 px-3 sm:px-4 rounded-2xl text-xs font-bold transition active:scale-[0.97] flex items-center justify-center gap-2 sm:gap-2.5 shadow-xs touch-manipulation"
              >
                <div className="w-6 h-6 rounded-full bg-[#D1FADF] text-[#039855] flex items-center justify-center shrink-0">
                  <ArrowDownLeft size={14} className="stroke-[3]" />
                </div>
                <span>Pemasukan</span>
              </button>

              <button
                onClick={() => bukaModalTambah('pengeluaran')}
                className="bg-white hover:bg-gray-100 text-[#0D0D0D] py-3.5 px-3 sm:px-4 rounded-2xl text-xs font-bold transition active:scale-[0.97] flex items-center justify-center gap-2 sm:gap-2.5 shadow-xs touch-manipulation"
              >
                <div className="w-6 h-6 rounded-full bg-[#FEE4E2] text-[#D92D20] flex items-center justify-center shrink-0">
                  <ArrowUpRight size={14} className="stroke-[3]" />
                </div>
                <span className="text-[#590000]">Pengeluaran</span>
              </button>
            </div>
          </div>

          {/* Kartu Ringkasan Pembukuan + Menu Kecil Grafik + Limit Anggaran Bulanan */}
          <div className="md:col-span-6 bg-white p-5 sm:p-6 rounded-3xl border border-gray-200/80 shadow-xs flex flex-col justify-between">
            <div>
              <div className="flex flex-wrap justify-between items-center mb-3.5 sm:mb-4 gap-2">
                <div className="flex items-center gap-2">
                  <PieChart size={18} className="text-[#111111]" />
                  <h3 className="font-bold text-[#111111] text-sm">Pembukuan</h3>
                </div>

                <div className="flex items-center gap-1.5">
                  {/* Menu Kecil Tombol Grafik Visual */}
                  <button
                    type="button"
                    onClick={() => {
                      setActiveSliceIdx(null)
                      setShowChartModal(true)
                    }}
                    className="h-8 text-xs font-bold text-[#111111] bg-[#F3F4F6] hover:bg-gray-200 px-2.5 rounded-xl border border-gray-200 transition flex items-center gap-1.5 cursor-pointer active:scale-95 touch-manipulation"
                    title="Buka Visual Grafik Keuangan"
                  >
                    <PieChart size={13} className="text-emerald-600" />
                    <span>Grafik</span>
                  </button>

                  {filterRingkasan === 'custom' && (
                    <div className="h-8 flex items-center bg-[#F3F4F6] border border-gray-200 rounded-xl px-2">
                      <input
                        type="number"
                        inputMode="numeric"
                        value={customDays}
                        onChange={(e) => {
                          if (e.target.value === '') {
                            setCustomDays('')
                            return
                          }
                          let val = parseInt(e.target.value)
                          if (val > 365) val = 365
                          if (val < 1) val = 1
                          setCustomDays(val)
                        }}
                        className="w-8 text-xs font-bold text-[#111111] bg-transparent outline-none text-center [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
                        placeholder="14"
                      />
                      <span className="text-[10px] font-semibold text-gray-500">Hr</span>
                    </div>
                  )}

                  <select
                    value={filterRingkasan}
                    onChange={(e) => setFilterRingkasan(e.target.value)}
                    className="h-8 text-xs font-semibold text-gray-700 bg-[#F3F4F6] px-2.5 sm:px-3 rounded-xl outline-none border border-gray-200 cursor-pointer hover:border-gray-300 transition"
                  >
                    <option value="semua">Semua</option>
                    <option value="7">7 Hari</option>
                    <option value="30">30 Hari</option>
                    <option value="bulan">Bulan Ini</option>
                    <option value="custom">Kustom</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2.5 sm:gap-3 p-3.5 bg-[#F3F4F6] rounded-2xl mb-4">
                <div className="min-w-0">
                  <p className="text-[10px] font-semibold text-gray-400 uppercase tracking-wider">Pemasukan</p>
                  <p className="font-extrabold text-[13px] sm:text-sm text-emerald-600 mt-0.5 tabular-nums truncate">
                    {showBalance ? `+Rp ${ringkasanPemasukan.toLocaleString('id-ID')}` : '••••••'}
                  </p>
                </div>
                <div className="min-w-0">
                  <p className="text-[10px] font-semibold text-gray-400 uppercase tracking-wider">Pengeluaran</p>
                  <p className="font-extrabold text-[13px] sm:text-sm text-rose-600 mt-0.5 tabular-nums truncate">
                    {showBalance ? `-Rp ${ringkasanPengeluaran.toLocaleString('id-ID')}` : '••••••'}
                  </p>
                </div>
              </div>
            </div>

            {/* Indikator Rasio & Limit Anggaran Bulanan */}
            <div className="space-y-3">
              <div>
                <div className="flex justify-between items-center text-xs text-gray-500 font-medium mb-1">
                  <span>Rasio Pengeluaran</span>
                  <span className="font-bold text-[#111111] tabular-nums">{rasioPengeluaran}%</span>
                </div>
                <div className="w-full bg-gray-100 rounded-full h-2 overflow-hidden">
                  <div
                    className={`h-full rounded-full transition-all duration-300 ${rasioPengeluaran > 80 ? 'bg-rose-600' : 'bg-[#111111]'
                      }`}
                    style={{ width: `${rasioPengeluaran}%` }}
                  ></div>
                </div>
              </div>

              {/* Kotak Limit Anggaran Bulanan */}
              <div
                className={`p-3 rounded-2xl border transition ${monthlyBudget === 0
                    ? 'bg-gray-50 border-gray-200/80'
                    : persenAnggaran >= 100
                      ? 'bg-rose-50 border-rose-200'
                      : persenAnggaran >= 80
                        ? 'bg-amber-50 border-amber-200'
                        : 'bg-emerald-50/70 border-emerald-200/80'
                  }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 min-w-0">
                    {monthlyBudget > 0 && persenAnggaran >= 80 && (
                      <AlertTriangle
                        size={14}
                        className={persenAnggaran >= 100 ? 'text-rose-600 shrink-0' : 'text-amber-600 shrink-0'}
                      />
                    )}
                    <span className="text-[11px] font-bold text-gray-700 truncate">
                      {monthlyBudget === 0
                        ? 'Batas Anggaran Belum Diatur'
                        : persenAnggaran >= 100
                          ? `Melewati Limit (${persenAnggaran}%)`
                          : persenAnggaran >= 80
                            ? `Mendekati Limit (${persenAnggaran}%)`
                            : `Limit Aman (${persenAnggaran}% terpakai)`}
                    </span>
                  </div>

                  <button
                    onClick={() => {
                      setBudgetInput(monthlyBudget > 0 ? monthlyBudget.toLocaleString('id-ID') : '')
                      setShowBudgetModal(true)
                    }}
                    className="text-[11px] font-bold text-[#111111] bg-white px-2.5 py-1.5 rounded-lg border border-gray-200 hover:bg-gray-100 active:scale-95 transition flex items-center gap-1 shrink-0 touch-manipulation"
                  >
                    <Sliders size={11} />
                    <span>{monthlyBudget > 0 ? 'Ubah' : 'Atur Limit'}</span>
                  </button>
                </div>

                {monthlyBudget > 0 && (
                  <p className="text-[10px] text-gray-500 font-medium mt-1 tabular-nums">
                    Terpakai{' '}
                    <strong className="text-[#111111]">
                      {showBalance ? `Rp ${pengeluaranBulanIni.toLocaleString('id-ID')}` : '••••••'}
                    </strong>{' '}
                    dari{' '}
                    <strong className="text-[#111111]">
                      {showBalance ? `Rp ${monthlyBudget.toLocaleString('id-ID')}` : '••••••'}
                    </strong>
                  </p>
                )}
              </div>
            </div>
          </div>
        </div>

        {/* RINGKASAN POS TABUNGAN (SWIPEABLE DI SMARTPHONE) */}
        <div className="bg-white p-4 sm:p-5 rounded-3xl border border-gray-200/80 shadow-xs mb-5 sm:mb-6">
          <div className="flex items-center justify-between gap-2.5">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-10 h-10 rounded-2xl bg-emerald-50 text-emerald-700 flex items-center justify-center shrink-0">
                <PiggyBank size={19} />
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-1.5">
                  <h3 className="font-bold text-[#111111] text-sm">Pos Tabungan</h3>
                  <span className="text-[10px] font-bold bg-gray-100 text-gray-600 px-2 py-0.5 rounded-full">
                    {savingsGoals.length} Pos
                  </span>
                </div>
                <p className="text-xs font-extrabold text-emerald-700 mt-0.5 truncate tabular-nums">
                  {showBalance ? `Rp ${totalTabungan.toLocaleString('id-ID')}` : 'Rp ••••••'}
                  <span className="text-[11px] font-medium text-gray-400"> tersimpan</span>
                </p>
              </div>
            </div>

            <button
              onClick={() => router.push('/tabungan')}
              className="bg-[#111111] hover:bg-gray-800 text-white px-3.5 py-2.5 rounded-xl text-xs font-bold transition flex items-center gap-1 shrink-0 active:scale-95 touch-manipulation"
            >
              <span>Kelola</span>
              <ChevronRight size={14} />
            </button>
          </div>

          {savingsGoals.length > 0 && (
            <div className="flex sm:grid sm:grid-cols-3 gap-2.5 mt-3.5 pt-3.5 border-t border-gray-100 overflow-x-auto snap-x snap-mandatory no-scrollbar">
              {savingsGoals.slice(0, 3).map((goal) => {
                const terkumpul = Number(goal.terkumpul) || 0
                const target = Number(goal.target_nominal) || 1
                const persen = Math.min(Math.round((terkumpul / target) * 100), 100)

                return (
                  <div
                    key={goal.id}
                    onClick={() => router.push('/tabungan')}
                    className="min-w-[165px] sm:min-w-0 snap-start p-3 rounded-2xl bg-[#F8F9FA] hover:bg-gray-100/80 active:scale-[0.98] border border-gray-200/70 cursor-pointer transition touch-manipulation"
                  >
                    <div className="flex justify-between items-center gap-2 mb-1.5">
                      <div className="flex items-center gap-1.5 min-w-0">
                        <Target size={12} className="text-emerald-600 shrink-0" />
                        <span className="text-xs font-bold text-[#111111] truncate">{goal.nama_target}</span>
                      </div>
                      <span className="text-[10px] font-bold text-emerald-700 shrink-0 tabular-nums">{persen}%</span>
                    </div>
                    <div className="w-full bg-gray-200/80 rounded-full h-1.5 overflow-hidden">
                      <div
                        className="h-full bg-emerald-600 rounded-full"
                        style={{ width: `${persen}%` }}
                      ></div>
                    </div>
                  </div>
                )
              })}
            </div>
          )}
        </div>

        {/* Layout Riwayat Transaksi & Agenda Singkat */}
        <div className="grid grid-cols-1 md:grid-cols-12 gap-5 sm:gap-6">
          {/* Riwayat Transaksi (Terbaru di Paling Atas) */}
          <div className="md:col-span-8 space-y-3">
            <div className="flex justify-between items-center px-1">
              <h3 className="font-bold text-[#111111] text-sm">Riwayat Transaksi</h3>
              <div className="flex items-center gap-2">
                <span className="text-xs text-gray-400 font-medium">{transactions.length} catatan</span>
                {transactions.length > 10 && (
                  <button
                    onClick={() => setShowAllModal(true)}
                    className="text-xs font-bold text-[#111111] hover:underline flex items-center gap-0.5 py-1 touch-manipulation"
                  >
                    Semua <ChevronRight size={14} />
                  </button>
                )}
              </div>
            </div>

            <div className="space-y-2.5">
              {transactions.slice(0, 10).map((t) => (
                <div
                  key={t.id}
                  className="bg-white p-3.5 sm:p-4 rounded-2xl border border-gray-200/80 shadow-2xs flex justify-between items-center gap-2.5 hover:border-gray-300 transition"
                >
                  <div className="flex items-center gap-2.5 sm:gap-3.5 min-w-0">
                    <div
                      className={`w-9 h-9 sm:w-10 sm:h-10 rounded-xl flex items-center justify-center shrink-0 ${t.jenis === 'pemasukan' ? 'bg-emerald-50 text-emerald-600' : 'bg-rose-50 text-rose-600'
                        }`}
                    >
                      {t.jenis === 'pemasukan' ? <ArrowDownLeft size={17} /> : <ArrowUpRight size={17} />}
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <p className="font-bold text-[#111111] text-xs sm:text-sm capitalize truncate">{t.kategori}</p>
                        {t.is_recurring && (
                          <span
                            title={`Otomatis tiap tanggal ${t.recurring_day}`}
                            className="inline-flex items-center gap-0.5 text-[9px] font-bold bg-indigo-50 text-indigo-700 border border-indigo-200 px-1.5 py-0.5 rounded-md shrink-0"
                          >
                            <Repeat size={9} /> {t.recurring_day}
                          </span>
                        )}
                      </div>
                      <p className="text-[10px] text-gray-400 font-medium mt-0.5">{t.tanggal}</p>
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5 sm:gap-3 shrink-0">
                    <p
                      className={`font-extrabold text-xs sm:text-sm tabular-nums ${t.jenis === 'pemasukan' ? 'text-emerald-600' : 'text-[#111111]'
                        }`}
                    >
                      {t.jenis === 'pemasukan' ? '+' : '-'}Rp {Number(t.jumlah).toLocaleString('id-ID')}
                    </p>
                    <div className="flex items-center gap-0.5 sm:gap-1">
                      <button
                        onClick={() => bukaEditModal(t)}
                        className="p-2 sm:p-1.5 text-gray-400 hover:text-[#111111] active:bg-gray-100 rounded-xl transition touch-manipulation"
                        aria-label="Edit transaksi"
                      >
                        <Edit3 size={14} />
                      </button>
                      <button
                        onClick={() => hapusTransaksi(t.id)}
                        className="p-2 sm:p-1.5 text-gray-400 hover:text-rose-600 active:bg-rose-50 rounded-xl transition touch-manipulation"
                        aria-label="Hapus transaksi"
                      >
                        <Trash2 size={14} />
                      </button>
                    </div>
                  </div>
                </div>
              ))}

              {transactions.length > 10 && (
                <button
                  onClick={() => setShowAllModal(true)}
                  className="w-full py-3.5 bg-white hover:bg-gray-100 active:scale-[0.99] text-[#111111] border border-gray-200 rounded-2xl text-xs font-bold transition flex items-center justify-center gap-1.5 shadow-2xs touch-manipulation"
                >
                  <History size={14} />
                  <span>Lihat Semua ({transactions.length}) Transaksi</span>
                </button>
              )}

              {transactions.length === 0 && (
                <div className="text-center py-12 bg-white rounded-2xl border border-dashed border-gray-200">
                  <p className="text-xs text-gray-500 font-medium">Belum ada catatan transaksi.</p>
                </div>
              )}
            </div>
          </div>

          {/* Agenda Mendatang Singkat */}
          <div className="md:col-span-4 space-y-3">
            <div className="flex justify-between items-center px-1">
              <h3 className="font-bold text-[#111111] text-sm">Agenda Terdekat</h3>
              <button
                onClick={() => router.push('/jadwal')}
                className="text-xs text-gray-500 hover:text-[#111111] font-semibold py-1 touch-manipulation"
              >
                Lihat Semua
              </button>
            </div>

            <div className="space-y-2.5">
              {schedules.map((s) => (
                <div
                  key={s.id}
                  className="bg-white p-3.5 rounded-2xl border border-gray-200/80 flex items-center gap-3"
                >
                  <div className="text-gray-400 shrink-0">
                    {s.is_completed ? <CheckCircle2 size={18} className="text-emerald-500" /> : <Circle size={18} />}
                  </div>
                  <div className="min-w-0 flex-1">
                    <p
                      className={`font-semibold text-xs truncate ${s.is_completed ? 'line-through text-gray-400' : 'text-[#111111]'
                        }`}
                    >
                      {s.judul}
                    </p>
                    <p className="text-[10px] text-gray-400 font-medium mt-0.5">
                      {s.tanggal} {s.waktu ? `• ${s.waktu}` : ''}
                    </p>
                  </div>
                </div>
              ))}

              {schedules.length === 0 && (
                <div className="text-center py-8 bg-white rounded-2xl border border-dashed border-gray-200">
                  <p className="text-xs text-gray-400">Tidak ada agenda tersisa.</p>
                </div>
              )}
            </div>
          </div>
        </div>
      </main>

      {/* FLOATING ACTION BUTTONS (AMAN DARI BOTTOM BAR & NOTCH HP) */}
      <div className="fixed bottom-[calc(4.85rem+env(safe-area-inset-bottom))] md:bottom-8 right-4 sm:right-6 z-30 flex flex-col items-center gap-2.5">
        <button
          onClick={() => setShowCalcModal(true)}
          title="Buka Kalkulator Hitung"
          className="w-12 h-12 bg-white/95 backdrop-blur-md text-[#111111] hover:bg-gray-100 rounded-full shadow-lg border border-gray-200/90 flex items-center justify-center active:scale-90 transition-all duration-200 touch-manipulation"
        >
          <Calculator size={19} className="text-[#111111]" />
        </button>

        <button
          onClick={() => bukaModalTambah('pemasukan')}
          title="Tambah Transaksi"
          className="w-14 h-14 bg-[#111111] text-white hover:bg-gray-800 rounded-full shadow-xl flex items-center justify-center active:scale-90 transition-all duration-200 touch-manipulation"
        >
          <Plus size={23} />
        </button>
      </div>

      {/* MODAL VISUAL GRAFIK KEUANGAN (BOTTOM SHEET DI SMARTPHONE) */}
      {showChartModal && (
        <div
          onClick={() => setShowChartModal(false)}
          className="fixed inset-0 bg-black/50 backdrop-blur-xs flex items-end sm:items-center justify-center z-50 p-0 sm:p-4 animate-backdrop"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white w-full max-w-2xl rounded-t-3xl sm:rounded-3xl px-5 pt-2.5 sm:p-6 pb-[max(1.25rem,env(safe-area-inset-bottom))] sm:pb-6 border-t sm:border border-gray-200 shadow-2xl max-h-[90dvh] overflow-y-auto animate-sheet-up"
          >
            <div className="w-10 h-1 bg-gray-300 rounded-full mx-auto mb-3 sm:hidden" />

            {/* Header Modal Grafik */}
            <div className="flex items-center justify-between gap-2 pb-3.5 mb-4 border-b border-gray-100">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-9 h-9 rounded-xl bg-[#F3F4F6] text-[#111111] flex items-center justify-center shrink-0">
                  {chartVisualType === 'donat' ? <PieChart size={18} /> : <BarChart3 size={18} />}
                </div>
                <div className="min-w-0">
                  <h2 className="font-extrabold text-sm sm:text-base text-[#111111] truncate">
                    {chartVisualType === 'donat' ? 'Proporsi Pemasukan & Pengeluaran' : 'Tren Arus Kas Bulanan'}
                  </h2>
                  <p className="text-[11px] text-gray-400 font-medium truncate">
                    {chartVisualType === 'donat'
                      ? 'Perbandingan langsung total arus masuk & keluar'
                      : 'Perbandingan pemasukan & pengeluaran per bulan'}
                  </p>
                </div>
              </div>

              <button
                onClick={() => setShowChartModal(false)}
                className="p-2 bg-gray-100 hover:bg-gray-200 active:scale-90 rounded-full transition shrink-0 touch-manipulation"
              >
                <X size={16} />
              </button>
            </div>

            {/* Kontrol Bentuk Grafik & Filter Periode */}
            <div className="flex flex-wrap items-center justify-between gap-2 mb-5">
              <div className="flex bg-[#F3F4F6] p-1 rounded-xl border border-gray-200/70">
                <button
                  onClick={() => {
                    setChartVisualType('donat')
                    setActiveSliceIdx(null)
                  }}
                  className={`px-3 py-1.5 text-[11px] font-bold rounded-lg transition flex items-center gap-1.5 touch-manipulation ${chartVisualType === 'donat'
                      ? 'bg-[#111111] text-white'
                      : 'text-gray-500 hover:text-[#111111]'
                    }`}
                >
                  <PieChart size={12} />
                  <span>Bundar</span>
                </button>
                <button
                  onClick={() => setChartVisualType('batang')}
                  className={`px-3 py-1.5 text-[11px] font-bold rounded-lg transition flex items-center gap-1.5 touch-manipulation ${chartVisualType === 'batang'
                      ? 'bg-[#111111] text-white'
                      : 'text-gray-500 hover:text-[#111111]'
                    }`}
                >
                  <BarChart3 size={12} />
                  <span>Batang</span>
                </button>
              </div>

              {chartVisualType === 'donat' ? (
                <select
                  value={donutPeriod}
                  onChange={(e) => {
                    setDonutPeriod(e.target.value as 'bulan' | '30' | 'semua')
                    setActiveSliceIdx(null)
                  }}
                  className="text-xs font-bold text-[#111111] bg-[#F3F4F6] px-3 py-2 rounded-xl border border-gray-200 outline-none cursor-pointer"
                >
                  <option value="bulan">Bulan Ini</option>
                  <option value="30">30 Hari Terakhir</option>
                  <option value="semua">Semua Waktu</option>
                </select>
              ) : (
                <div className="flex items-center gap-1.5">
                  <div className="flex bg-[#F3F4F6] p-1 rounded-xl border border-gray-200/70">
                    <button
                      onClick={() => setChartMode('6m')}
                      className={`px-3 py-1.5 text-[11px] font-bold rounded-lg transition touch-manipulation ${chartMode === '6m' ? 'bg-white text-[#111111] shadow-2xs' : 'text-gray-500 hover:text-[#111111]'
                        }`}
                    >
                      6 Bulan
                    </button>
                    <button
                      onClick={() => setChartMode('12m')}
                      className={`px-3 py-1.5 text-[11px] font-bold rounded-lg transition touch-manipulation ${chartMode === '12m' ? 'bg-white text-[#111111] shadow-2xs' : 'text-gray-500 hover:text-[#111111]'
                        }`}
                    >
                      1 Tahun
                    </button>
                  </div>

                  {chartMode === '12m' && (
                    <select
                      value={chartYear}
                      onChange={(e) => setChartYear(Number(e.target.value))}
                      className="text-xs font-bold text-[#111111] bg-[#F3F4F6] px-2.5 py-2 rounded-xl border border-gray-200 outline-none cursor-pointer"
                    >
                      {availableYears.map((yr) => (
                        <option key={yr} value={yr}>
                          {yr}
                        </option>
                      ))}
                    </select>
                  )}
                </div>
              )}
            </div>

            {chartVisualType === 'donat' ? (
              <div className="grid grid-cols-1 md:grid-cols-12 gap-5 items-center pt-1">
                {/* Lingkaran SVG Donat */}
                <div className="md:col-span-5 flex flex-col items-center justify-center">
                  <div className="relative w-44 h-44 sm:w-52 sm:h-52 flex items-center justify-center">
                    <svg viewBox="0 0 200 200" className="w-full h-full overflow-visible">
                      <circle
                        cx="100"
                        cy="100"
                        r={donutRadius}
                        fill="transparent"
                        stroke="#F3F4F6"
                        strokeWidth="26"
                      />

                      {donutSegments.map((seg) => {
                        const isSelected = activeSliceIdx === seg.idx
                        return (
                          <circle
                            key={seg.label}
                            cx="100"
                            cy="100"
                            r={donutRadius}
                            fill="transparent"
                            stroke={seg.color}
                            strokeWidth={isSelected ? '31' : '26'}
                            strokeDasharray={seg.dashArray}
                            strokeDashoffset={seg.dashOffset}
                            strokeLinecap="butt"
                            transform="rotate(-90 100 100)"
                            onMouseEnter={() => setActiveSliceIdx(seg.idx)}
                            onClick={() => setActiveSliceIdx(isSelected ? null : seg.idx)}
                            className="cursor-pointer transition-all duration-300"
                            style={{
                              opacity: activeSliceIdx === null || isSelected ? 1 : 0.45
                            }}
                          />
                        )
                      })}
                    </svg>

                    {/* Label Informasi di Tengah Lubang Donat */}
                    <div className="absolute inset-0 flex flex-col items-center justify-center text-center px-6 pointer-events-none">
                      <span className="text-[10px] font-bold uppercase tracking-wider text-gray-400 truncate max-w-full">
                        {focusedDonutItem ? focusedDonutItem.label : 'Selisih Bersih'}
                      </span>

                      <p
                        className={`text-xs sm:text-sm font-extrabold mt-0.5 truncate max-w-full tabular-nums ${focusedDonutItem
                            ? 'text-[#111111]'
                            : selisihDonat >= 0
                              ? 'text-emerald-600'
                              : 'text-rose-600'
                          }`}
                      >
                        {showBalance
                          ? focusedDonutItem
                            ? `Rp ${focusedDonutItem.value.toLocaleString('id-ID')}`
                            : `${selisihDonat >= 0 ? '+' : '-'}Rp ${Math.abs(selisihDonat).toLocaleString('id-ID')}`
                          : 'Rp ••••••'}
                      </p>

                      {totalDonutValue > 0 && (
                        <span
                          className="mt-1 text-[10px] font-bold px-2 py-0.5 rounded-full tabular-nums"
                          style={{
                            backgroundColor: focusedDonutItem
                              ? `${focusedDonutItem.color}18`
                              : selisihDonat >= 0
                                ? '#D1FADF'
                                : '#FEE4E2',
                            color: focusedDonutItem
                              ? focusedDonutItem.color
                              : selisihDonat >= 0
                                ? '#047857'
                                : '#BE123C'
                          }}
                        >
                          {focusedDonutItem
                            ? `${focusedDonutItem.percent}% • ${focusedDonutItem.count}x`
                            : selisihDonat >= 0
                              ? 'Surplus'
                              : 'Defisit'}
                        </span>
                      )}
                    </div>
                  </div>
                </div>

                {/* Rincian Pemasukan & Pengeluaran */}
                <div className="md:col-span-7 space-y-2.5">
                  {donutItems.map((item) => {
                    const segIndex = activeDonutSegmentsSource.findIndex((s) => s.label === item.label)
                    const isSelected = segIndex !== -1 && activeSliceIdx === segIndex

                    return (
                      <button
                        key={item.label}
                        type="button"
                        disabled={segIndex === -1}
                        onMouseEnter={() => segIndex !== -1 && setActiveSliceIdx(segIndex)}
                        onClick={() =>
                          segIndex !== -1 && setActiveSliceIdx(isSelected ? null : segIndex)
                        }
                        className={`w-full text-left p-3.5 sm:p-4 rounded-2xl border transition active:scale-[0.99] touch-manipulation ${isSelected
                            ? 'bg-gray-100/90 border-gray-300'
                            : 'bg-[#F8F9FA] hover:bg-gray-100/70 border-gray-200/70'
                          }`}
                      >
                        <div className="flex items-center justify-between gap-2 mb-2">
                          <div className="flex items-center gap-2 min-w-0">
                            <span
                              className="w-3 h-3 rounded-full shrink-0"
                              style={{ backgroundColor: item.color }}
                            ></span>
                            <span className="text-xs sm:text-sm font-bold text-[#111111]">{item.label}</span>
                            <span className="text-[11px] font-semibold text-gray-400">
                              ({item.count}x)
                            </span>
                          </div>

                          <div className="flex items-center gap-1.5 shrink-0">
                            <span
                              className={`text-xs sm:text-sm font-extrabold tabular-nums ${item.label === 'Pemasukan' ? 'text-emerald-600' : 'text-rose-600'
                                }`}
                            >
                              {showBalance
                                ? `${item.label === 'Pemasukan' ? '+' : '-'}Rp ${item.value.toLocaleString('id-ID')}`
                                : '••••••'}
                            </span>
                            <span className="text-[11px] font-bold bg-white border border-gray-200 text-gray-700 px-2 py-0.5 rounded-md min-w-[40px] text-center tabular-nums">
                              {item.percent}%
                            </span>
                          </div>
                        </div>

                        <div className="w-full bg-gray-200/80 rounded-full h-2 overflow-hidden">
                          <div
                            className="h-full rounded-full transition-all duration-300"
                            style={{
                              width: `${item.percent}%`,
                              backgroundColor: item.color
                            }}
                          ></div>
                        </div>
                      </button>
                    )
                  })}

                  <div className="p-3.5 rounded-2xl bg-[#F3F4F6] flex items-center justify-between text-xs">
                    <span className="font-semibold text-gray-500">Total Perputaran Dana</span>
                    <span className="font-extrabold text-[#111111] tabular-nums">
                      {showBalance ? `Rp ${totalDonutValue.toLocaleString('id-ID')}` : 'Rp ••••••'}
                    </span>
                  </div>
                </div>
              </div>
            ) : (
              /* TAMPILAN GRAFIK BATANG (ALTERNATIF) */
              <>
                <div className="flex items-center gap-3 text-[11px] font-semibold text-gray-500 mb-3">
                  <span className="inline-flex items-center gap-1.5">
                    <span className="w-2.5 h-2.5 rounded-full bg-emerald-500"></span> Pemasukan
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="w-2.5 h-2.5 rounded-full bg-rose-500"></span> Pengeluaran
                  </span>
                </div>

                <div className="relative pt-2 pb-1">
                  <div className="grid grid-cols-6 sm:grid-cols-12 gap-1.5 sm:gap-2.5 items-end h-40 px-1 border-b border-gray-200/80">
                    {monthBuckets.map((b) => {
                      const isFocused = focusedBucket?.key === b.key
                      const masukPct = b.pemasukan > 0 ? Math.max(Math.round((b.pemasukan / maxChartVal) * 100), 5) : 0
                      const keluarPct = b.pengeluaran > 0 ? Math.max(Math.round((b.pengeluaran / maxChartVal) * 100), 5) : 0

                      return (
                        <button
                          key={b.key}
                          type="button"
                          onClick={() => setSelectedMonthKey(b.key)}
                          onMouseEnter={() => setSelectedMonthKey(b.key)}
                          className={`h-full flex flex-col justify-end items-center rounded-t-xl px-1 pt-2 transition group touch-manipulation ${chartMode === '6m' ? 'col-span-1 sm:col-span-2' : 'col-span-1'
                            } ${isFocused ? 'bg-gray-100/90' : 'hover:bg-gray-50'}`}
                        >
                          <div className="w-full h-full flex items-end justify-center gap-1 pb-1">
                            <div
                              className="w-2.5 sm:w-3 bg-emerald-500 group-hover:bg-emerald-600 rounded-t-md transition-all duration-300"
                              style={{ height: `${masukPct}%` }}
                            ></div>
                            <div
                              className="w-2.5 sm:w-3 bg-rose-500 group-hover:bg-rose-600 rounded-t-md transition-all duration-300"
                              style={{ height: `${keluarPct}%` }}
                            ></div>
                          </div>
                        </button>
                      )
                    })}
                  </div>

                  <div className="grid grid-cols-6 sm:grid-cols-12 gap-1.5 sm:gap-2.5 px-1 pt-2">
                    {monthBuckets.map((b) => {
                      const isFocused = focusedBucket?.key === b.key
                      return (
                        <button
                          key={b.key}
                          type="button"
                          onClick={() => setSelectedMonthKey(b.key)}
                          className={`text-[10px] sm:text-[11px] text-center truncate transition py-1 touch-manipulation ${chartMode === '6m' ? 'col-span-1 sm:col-span-2' : 'col-span-1'
                            } ${isFocused ? 'font-extrabold text-[#111111]' : 'font-medium text-gray-400'}`}
                        >
                          {b.label}
                        </button>
                      )
                    })}
                  </div>
                </div>

                {focusedBucket && (
                  <div className="mt-4 p-3.5 bg-[#F8F9FA] rounded-2xl border border-gray-200/70 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 text-xs">
                    <div>
                      <span className="text-[10px] font-bold uppercase tracking-wider text-gray-400">
                        Detail Periode
                      </span>
                      <p className="font-extrabold text-[#111111]">{focusedBucket.fullLabel}</p>
                    </div>

                    <div className="grid grid-cols-3 gap-2.5 sm:gap-6 tabular-nums">
                      <div className="min-w-0">
                        <p className="text-[10px] text-gray-400 font-semibold">Masuk</p>
                        <p className="font-bold text-emerald-600 truncate">
                          {showBalance ? `+Rp ${focusedBucket.pemasukan.toLocaleString('id-ID')}` : '••••••'}
                        </p>
                      </div>
                      <div className="min-w-0">
                        <p className="text-[10px] text-gray-400 font-semibold">Keluar</p>
                        <p className="font-bold text-rose-600 truncate">
                          {showBalance ? `-Rp ${focusedBucket.pengeluaran.toLocaleString('id-ID')}` : '••••••'}
                        </p>
                      </div>
                      <div className="min-w-0">
                        <p className="text-[10px] text-gray-400 font-semibold">Selisih</p>
                        <p
                          className={`font-extrabold truncate ${focusedBucket.pemasukan - focusedBucket.pengeluaran >= 0
                              ? 'text-emerald-700'
                              : 'text-rose-700'
                            }`}
                        >
                          {showBalance
                            ? `${focusedBucket.pemasukan - focusedBucket.pengeluaran >= 0 ? '+' : '-'}Rp ${Math.abs(
                              focusedBucket.pemasukan - focusedBucket.pengeluaran
                            ).toLocaleString('id-ID')}`
                            : '••••••'}
                        </p>
                      </div>
                    </div>
                  </div>
                )}
              </>
            )}
          </div>
        </div>
      )}

      {/* MODAL ATUR LIMIT ANGGARAN BULANAN (BOTTOM SHEET DI SMARTPHONE) */}
      {showBudgetModal && (
        <div
          onClick={() => setShowBudgetModal(false)}
          className="fixed inset-0 bg-black/50 backdrop-blur-xs flex items-end sm:items-center justify-center z-50 p-0 sm:p-4 animate-backdrop"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white w-full max-w-sm rounded-t-3xl sm:rounded-3xl px-5 pt-2.5 sm:p-6 pb-[max(1.25rem,env(safe-area-inset-bottom))] sm:pb-6 border-t sm:border border-gray-200 shadow-xl animate-sheet-up"
          >
            <div className="w-10 h-1 bg-gray-300 rounded-full mx-auto mb-3 sm:hidden" />

            <div className="flex justify-between items-center mb-3">
              <h2 className="font-bold text-base text-[#111111]">Batas Anggaran Bulanan</h2>
              <button
                onClick={() => setShowBudgetModal(false)}
                className="p-2 bg-gray-100 hover:bg-gray-200 active:scale-90 rounded-full transition touch-manipulation"
              >
                <X size={16} />
              </button>
            </div>

            <p className="text-xs text-gray-500 mb-3 leading-relaxed">
              Sistem akan memberi peringatan saat pengeluaran bulan ini menyentuh <strong>80%</strong> dan{' '}
              <strong>100%</strong> dari batas maksimal. Isi <strong>0</strong> untuk menonaktifkan.
            </p>

            <label className="text-[11px] font-bold text-gray-500 mb-1 block">Maksimal Belanja per Bulan (Rp)</label>
            <div className="relative mb-5">
              <span className="absolute left-3.5 top-1/2 -translate-y-1/2 font-bold text-sm sm:text-xs text-gray-400">Rp</span>
              <input
                type="text"
                inputMode="numeric"
                placeholder="2.500.000"
                value={budgetInput}
                onChange={(e) => setBudgetInput(formatRibuan(e.target.value))}
                className="w-full pl-10 pr-3.5 py-3.5 border border-gray-200 rounded-2xl text-base sm:text-sm font-bold bg-[#F8F9FA] text-[#111111] outline-none focus:bg-white tabular-nums"
              />
            </div>

            <button
              onClick={simpanAnggaranBulanan}
              className="w-full bg-[#111111] hover:bg-gray-800 active:scale-[0.99] text-white p-4 rounded-2xl font-bold text-xs transition touch-manipulation"
            >
              Simpan Batas Anggaran
            </button>
          </div>
        </div>
      )}

      {/* MODAL POP-UP KALKULATOR (BOTTOM SHEET DI SMARTPHONE) */}
      {showCalcModal && (
        <div
          onClick={() => setShowCalcModal(false)}
          className="fixed inset-0 bg-black/60 backdrop-blur-xs flex items-end sm:items-center justify-center z-50 p-0 sm:p-4 animate-backdrop"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white w-full sm:max-w-sm rounded-t-3xl sm:rounded-3xl px-5 pt-2.5 sm:p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] sm:pb-5 border-t sm:border border-gray-200 shadow-2xl animate-sheet-up"
          >
            <div className="w-10 h-1 bg-gray-300 rounded-full mx-auto mb-2.5 sm:hidden" />

            <div className="flex justify-between items-center mb-3">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 bg-gray-100 rounded-xl flex items-center justify-center text-[#111111]">
                  <Calculator size={16} />
                </div>
                <h2 className="font-bold text-sm text-[#111111]">Kalkulator Cihuy</h2>
              </div>
              <button
                onClick={() => setShowCalcModal(false)}
                className="p-2 bg-gray-100 hover:bg-gray-200 active:scale-90 rounded-full transition touch-manipulation"
              >
                <X size={16} />
              </button>
            </div>

            <div className="bg-[#111111] text-white p-4 rounded-2xl mb-3.5 text-right shadow-inner">
              <p className="text-xs font-medium text-gray-400 min-h-[18px] overflow-hidden truncate tabular-nums">
                {calcExpression || ' '}
              </p>
              <p className="text-3xl font-black tracking-tight truncate mt-1 text-white tabular-nums">{calcDisplay}</p>
            </div>

            <div className="grid grid-cols-4 gap-2 mb-3.5">
              {['AC', '÷', '×', 'DEL'].map((btn) => (
                <button
                  key={btn}
                  onClick={() => handleCalcInput(btn)}
                  className={`py-3.5 rounded-2xl font-extrabold text-sm transition active:scale-95 touch-manipulation ${btn === 'AC'
                      ? 'bg-rose-100 text-rose-700 hover:bg-rose-200'
                      : btn === 'DEL'
                        ? 'bg-gray-200 text-gray-700 hover:bg-gray-300'
                        : 'bg-gray-100 text-[#111111] hover:bg-gray-200'
                    }`}
                >
                  {btn === 'DEL' ? <Delete size={18} className="mx-auto" /> : btn}
                </button>
              ))}

              {['7', '8', '9', '-'].map((btn) => (
                <button
                  key={btn}
                  onClick={() => handleCalcInput(btn)}
                  className={`py-3.5 rounded-2xl font-bold text-base sm:text-sm transition active:scale-95 touch-manipulation ${btn === '-'
                      ? 'bg-gray-100 text-[#111111] hover:bg-gray-200 font-extrabold'
                      : 'bg-[#F8F9FA] border border-gray-100 text-[#111111] hover:bg-gray-200'
                    }`}
                >
                  {btn}
                </button>
              ))}

              {['4', '5', '6', '+'].map((btn) => (
                <button
                  key={btn}
                  onClick={() => handleCalcInput(btn)}
                  className={`py-3.5 rounded-2xl font-bold text-base sm:text-sm transition active:scale-95 touch-manipulation ${btn === '+'
                      ? 'bg-gray-100 text-[#111111] hover:bg-gray-200 font-extrabold'
                      : 'bg-[#F8F9FA] border border-gray-100 text-[#111111] hover:bg-gray-200'
                    }`}
                >
                  {btn}
                </button>
              ))}

              {['1', '2', '3', '='].map((btn) => (
                <button
                  key={btn}
                  onClick={() => handleCalcInput(btn)}
                  className={`py-3.5 rounded-2xl font-bold text-base sm:text-sm transition active:scale-95 touch-manipulation ${btn === '='
                      ? 'bg-[#111111] text-white hover:bg-gray-800 row-span-2 flex items-center justify-center font-extrabold text-lg'
                      : 'bg-[#F8F9FA] border border-gray-100 text-[#111111] hover:bg-gray-200'
                    }`}
                >
                  {btn}
                </button>
              ))}

              {['0', '00', '.'].map((btn) => (
                <button
                  key={btn}
                  onClick={() => handleCalcInput(btn)}
                  className="py-3.5 bg-[#F8F9FA] border border-gray-100 text-[#111111] hover:bg-gray-200 rounded-2xl font-bold text-base sm:text-sm transition active:scale-95 touch-manipulation"
                >
                  {btn}
                </button>
              ))}
            </div>

            <button
              onClick={gunakanHasilKalkulator}
              className="w-full bg-emerald-600 hover:bg-emerald-700 text-white p-3.5 rounded-2xl font-bold text-xs transition flex items-center justify-center gap-2 shadow-sm active:scale-[0.98] touch-manipulation"
            >
              <CornerDownLeft size={15} />
              <span>Salin ke Input Transaksi</span>
            </button>
          </div>
        </div>
      )}

      {/* MODAL SEMUA RIWAYAT TRANSAKSI (FULL BOTTOM SHEET DI SMARTPHONE) */}
      {showAllModal && (
        <div
          onClick={() => {
            setShowAllModal(false)
            setIsSelectMode(false)
            setSelectedIds([])
          }}
          className="fixed inset-0 bg-black/50 backdrop-blur-xs flex items-end sm:items-center justify-center z-50 p-0 sm:p-4 animate-backdrop"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white w-full max-w-2xl rounded-t-3xl sm:rounded-3xl px-4 sm:px-6 pt-2.5 sm:pt-6 pb-[max(1rem,env(safe-area-inset-bottom))] sm:pb-6 border-t sm:border border-gray-200 shadow-2xl h-[92dvh] sm:h-auto sm:max-h-[90dvh] flex flex-col animate-sheet-up"
          >
            <div className="w-10 h-1 bg-gray-300 rounded-full mx-auto mb-2.5 sm:hidden shrink-0" />

            <div className="flex justify-between items-center mb-3 pb-3 border-b border-gray-100 gap-2 shrink-0">
              <div className="min-w-0">
                <h2 className="font-extrabold text-sm sm:text-base text-[#111111] truncate">Semua Riwayat Transaksi</h2>
                <p className="text-[11px] text-gray-400 font-medium truncate">
                  {filteredModalTransactions.length} dari {transactions.length} transaksi (terbaru di atas)
                </p>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  onClick={() => eksporLaporanExcel('terfilter')}
                  disabled={exportingExcel || filteredModalTransactions.length === 0}
                  className="px-3 py-2 bg-emerald-700 hover:bg-emerald-800 disabled:opacity-50 text-white rounded-xl text-xs font-bold transition flex items-center gap-1.5 active:scale-95 touch-manipulation"
                >
                  <Download size={13} />
                  <span>Ekspor</span>
                </button>
                <button
                  onClick={() => {
                    setShowAllModal(false)
                    setIsSelectMode(false)
                    setSelectedIds([])
                  }}
                  className="p-2 bg-gray-100 hover:bg-gray-200 active:scale-90 rounded-full transition touch-manipulation"
                >
                  <X size={16} />
                </button>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 mb-3 bg-slate-50 p-2 rounded-2xl border border-gray-200/80 shrink-0">
              <div className="flex items-center gap-1.5">
                <button
                  onClick={() => {
                    setIsSelectMode(!isSelectMode)
                    setSelectedIds([])
                  }}
                  className={`px-3 py-1.5 text-xs font-bold rounded-xl transition flex items-center gap-1.5 active:scale-95 touch-manipulation ${isSelectMode
                      ? 'bg-[#111111] text-white'
                      : 'bg-white text-gray-700 border border-gray-200 hover:bg-gray-100'
                    }`}
                >
                  {isSelectMode ? <CheckSquare size={14} /> : <Square size={14} />}
                  <span>{isSelectMode ? 'Batal' : 'Pilih Bebas'}</span>
                </button>

                {isSelectMode && (
                  <button
                    onClick={toggleSelectAllModal}
                    className="px-3 py-1.5 text-xs font-semibold text-gray-600 bg-white border border-gray-200 hover:bg-gray-100 rounded-xl transition active:scale-95 touch-manipulation"
                  >
                    {selectedIds.length === filteredModalTransactions.length ? 'Batal Semua' : 'Pilih Semua'}
                  </button>
                )}
              </div>

              {isSelectMode && selectedIds.length > 0 && (
                <button
                  onClick={hapusItemTerpilih}
                  className="px-3 py-1.5 text-xs font-bold text-white bg-rose-600 hover:bg-rose-700 rounded-xl transition flex items-center gap-1 shadow-xs active:scale-95 touch-manipulation"
                >
                  <Trash2 size={13} />
                  <span>Hapus ({selectedIds.length})</span>
                </button>
              )}
            </div>

            <div className="space-y-2 mb-3 shrink-0">
              <div className="flex flex-col sm:flex-row gap-2">
                <div className="relative flex-1">
                  <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
                  <input
                    type="text"
                    placeholder="Cari keterangan transaksi..."
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    className="w-full pl-9 pr-3 py-2.5 border border-gray-200 rounded-xl text-base sm:text-xs font-medium bg-[#F3F4F6] text-[#111111] outline-none focus:bg-white transition"
                  />
                </div>

                <div className="grid grid-cols-3 sm:flex gap-1 bg-[#F3F4F6] p-1 rounded-xl shrink-0">
                  <button
                    onClick={() => setFilterTypeModal('semua')}
                    className={`px-3 py-1.5 text-[11px] font-bold rounded-lg transition touch-manipulation ${filterTypeModal === 'semua' ? 'bg-[#111111] text-white' : 'text-gray-500'
                      }`}
                  >
                    Semua
                  </button>
                  <button
                    onClick={() => setFilterTypeModal('pemasukan')}
                    className={`px-3 py-1.5 text-[11px] font-bold rounded-lg transition touch-manipulation ${filterTypeModal === 'pemasukan' ? 'bg-[#111111] text-white' : 'text-gray-500'
                      }`}
                  >
                    Pemasukan
                  </button>
                  <button
                    onClick={() => setFilterTypeModal('pengeluaran')}
                    className={`px-3 py-1.5 text-[11px] font-bold rounded-lg transition touch-manipulation ${filterTypeModal === 'pengeluaran' ? 'bg-[#111111] text-white' : 'text-gray-500'
                      }`}
                  >
                    Pengeluaran
                  </button>
                </div>
              </div>

              <div className="flex items-center justify-between bg-[#F3F4F6] p-2 rounded-xl border border-gray-200/70">
                <div className="flex items-center gap-1.5 text-xs font-bold text-gray-600 px-1">
                  <Filter size={13} className="text-[#111111]" />
                  <span>Rentang:</span>
                </div>

                <div className="flex items-center gap-1.5">
                  {filterRangeModal === 'custom' && (
                    <div className="flex items-center bg-white border border-gray-200 rounded-lg px-2 py-1">
                      <input
                        type="number"
                        inputMode="numeric"
                        value={customRangeModalDays}
                        onChange={(e) => {
                          if (e.target.value === '') {
                            setCustomRangeModalDays('')
                            return
                          }
                          let val = parseInt(e.target.value)
                          if (val > 365) val = 365
                          if (val < 1) val = 1
                          setCustomRangeModalDays(val)
                        }}
                        className="w-8 text-xs font-bold text-[#111111] bg-transparent outline-none text-center [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
                        placeholder="7"
                      />
                      <span className="text-[10px] font-semibold text-gray-400">Hr</span>
                    </div>
                  )}

                  <select
                    value={filterRangeModal}
                    onChange={(e) => setFilterRangeModal(e.target.value)}
                    className="text-xs font-bold text-[#111111] bg-white px-2.5 py-1.5 rounded-lg outline-none border border-gray-200 cursor-pointer"
                  >
                    <option value="semua">Semua Waktu</option>
                    <option value="7">7 Hari Terakhir</option>
                    <option value="30">30 Hari Terakhir</option>
                    <option value="bulan">Bulan Ini</option>
                    <option value="custom">Kustom Hari</option>
                  </select>
                </div>
              </div>
            </div>

            <div className="overflow-y-auto flex-1 space-y-2 pr-0.5 overscroll-contain">
              {filteredModalTransactions.map((t) => {
                const isSelected = selectedIds.includes(t.id)
                return (
                  <div
                    key={t.id}
                    onClick={() => isSelectMode && toggleSelectId(t.id)}
                    className={`p-3.5 rounded-2xl border transition flex justify-between items-center gap-2 ${isSelectMode ? 'cursor-pointer active:scale-[0.99] touch-manipulation' : ''
                      } ${isSelected
                        ? 'bg-slate-100 border-[#111111]'
                        : 'bg-[#F3F4F6]/60 border-gray-200/60 hover:bg-[#F3F4F6]'
                      }`}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      {isSelectMode && (
                        <div className="shrink-0 text-[#111111]">
                          {isSelected ? (
                            <CheckSquare size={18} className="text-[#111111]" />
                          ) : (
                            <Square size={18} className="text-gray-400" />
                          )}
                        </div>
                      )}

                      <div
                        className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${t.jenis === 'pemasukan'
                            ? 'bg-emerald-100 text-emerald-700'
                            : 'bg-rose-100 text-rose-700'
                          }`}
                      >
                        {t.jenis === 'pemasukan' ? <ArrowDownLeft size={16} /> : <ArrowUpRight size={16} />}
                      </div>
                      <div className="min-w-0">
                        <p className="font-bold text-[#111111] text-xs sm:text-sm capitalize truncate">{t.kategori}</p>
                        <p className="text-[10px] text-gray-400 font-medium">{t.tanggal}</p>
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 sm:gap-3 shrink-0">
                      <p
                        className={`font-extrabold text-xs sm:text-sm tabular-nums ${t.jenis === 'pemasukan' ? 'text-emerald-600' : 'text-[#111111]'
                          }`}
                      >
                        {t.jenis === 'pemasukan' ? '+' : '-'}Rp {Number(t.jumlah).toLocaleString('id-ID')}
                      </p>

                      {!isSelectMode && (
                        <div className="flex items-center gap-0.5 sm:gap-1">
                          <button
                            onClick={() => {
                              setShowAllModal(false)
                              bukaEditModal(t)
                            }}
                            className="p-2 sm:p-1.5 text-gray-400 hover:text-[#111111] active:bg-gray-200 rounded-xl transition touch-manipulation"
                          >
                            <Edit3 size={14} />
                          </button>
                          <button
                            onClick={() => hapusTransaksi(t.id)}
                            className="p-2 sm:p-1.5 text-gray-400 hover:text-rose-600 active:bg-rose-50 rounded-xl transition touch-manipulation"
                          >
                            <Trash2 size={14} />
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                )
              })}

              {filteredModalTransactions.length === 0 && (
                <div className="text-center py-10">
                  <p className="text-xs text-gray-400 font-medium">Transaksi tidak ditemukan sesuai filter.</p>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* MODAL INPUT & EDIT TRANSAKSI (BOTTOM SHEET DI SMARTPHONE, ANTI AUTO-ZOOM) */}
      {showModal && (
        <div
          onClick={() => setShowModal(false)}
          className="fixed inset-0 bg-black/50 backdrop-blur-xs flex items-end sm:items-center justify-center z-50 p-0 sm:p-4 animate-backdrop"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white w-full max-w-md rounded-t-3xl sm:rounded-3xl px-5 pt-2.5 sm:p-6 pb-[max(1.25rem,env(safe-area-inset-bottom))] sm:pb-6 border-t sm:border border-gray-200 shadow-xl max-h-[92dvh] overflow-y-auto animate-sheet-up"
          >
            <div className="w-10 h-1 bg-gray-300 rounded-full mx-auto mb-3 sm:hidden" />

            <div className="flex justify-between items-center mb-4">
              <h2 className="font-bold text-base text-[#111111]">
                {editId ? 'Edit Catatan' : `Tambah ${jenis === 'pemasukan' ? 'Pemasukan' : 'Pengeluaran'}`}
              </h2>
              <button
                onClick={() => setShowModal(false)}
                className="p-2 bg-gray-100 hover:bg-gray-200 active:scale-90 rounded-full transition touch-manipulation"
              >
                <X size={16} />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2 bg-[#F3F4F6] p-1.5 rounded-2xl mb-4">
              <button
                type="button"
                onClick={() => setJenis('pemasukan')}
                className={`py-2.5 text-xs font-bold rounded-xl transition flex items-center justify-center gap-1.5 touch-manipulation ${jenis === 'pemasukan'
                    ? 'bg-emerald-500 text-white shadow-xs'
                    : 'text-gray-500 hover:text-[#111111]'
                  }`}
              >
                <ArrowDownLeft size={14} />
                <span>Pemasukan</span>
              </button>

              <button
                type="button"
                onClick={() => setJenis('pengeluaran')}
                className={`py-2.5 text-xs font-bold rounded-xl transition flex items-center justify-center gap-1.5 touch-manipulation ${jenis === 'pengeluaran'
                    ? 'bg-rose-500 text-white shadow-xs'
                    : 'text-gray-500 hover:text-[#111111]'
                  }`}
              >
                <ArrowUpRight size={14} />
                <span>Pengeluaran</span>
              </button>
            </div>

            {/* Nominal & Quick Preset */}
            <div className="flex justify-between items-center mb-1">
              <label className="text-[11px] font-bold text-gray-500">Nominal (Rp)</label>
              {jumlah && (
                <button
                  type="button"
                  onClick={() => setJumlah('')}
                  className="text-[11px] font-bold text-rose-600 hover:underline py-0.5 touch-manipulation"
                >
                  Reset Nominal
                </button>
              )}
            </div>
            <div className="relative mb-2">
              <span className="absolute left-3.5 top-1/2 -translate-y-1/2 font-bold text-sm sm:text-xs text-gray-400">Rp</span>
              <input
                type="text"
                inputMode="numeric"
                pattern="[0-9]*"
                placeholder="0"
                value={jumlah}
                onChange={handleJumlahChange}
                className="w-full pl-10 pr-3.5 py-3.5 border border-gray-200/80 rounded-2xl text-base sm:text-sm font-bold bg-[#F8F9FA] text-[#111111] focus:outline-none focus:bg-white transition tabular-nums"
              />
            </div>

            {/* Tombol Quick Preset Nominal */}
            <div className="grid grid-cols-4 gap-1.5 mb-4">
              {presetNominal.map((nom) => (
                <button
                  key={nom}
                  type="button"
                  onClick={() => tambahPresetNominal(nom)}
                  className="py-2 bg-[#F3F4F6] hover:bg-gray-200 text-[#111111] rounded-xl text-xs sm:text-[11px] font-bold transition active:scale-95 tabular-nums touch-manipulation"
                >
                  +{nom / 1000}rb
                </button>
              ))}
            </div>

            <label className="text-[11px] font-bold text-gray-500 mb-1 block">Keterangan / Keperluan</label>
            <input
              type="text"
              placeholder="Ketik keterangan transaksi..."
              value={kategori}
              onChange={(e) => setKategori(e.target.value)}
              className="w-full p-3.5 border border-gray-200 rounded-2xl mb-3 text-base sm:text-xs font-semibold bg-[#F3F4F6] text-[#111111] focus:outline-none focus:bg-white transition"
            />

            <div className="flex flex-wrap gap-1.5 mb-4">
              {(jenis === 'pemasukan' ? saranPemasukan : saranPengeluaran).map((saran) => (
                <button
                  key={saran}
                  type="button"
                  onClick={() => setKategori(saran)}
                  className={`px-3 py-2 text-xs sm:text-[11px] font-semibold rounded-xl transition active:scale-95 touch-manipulation ${kategori === saran ? 'bg-[#111111] text-white' : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
                    }`}
                >
                  {saran}
                </button>
              ))}
            </div>

            {/* Opsi Transaksi Rutin Bulanan */}
            <div className="p-3.5 bg-[#F8F9FA] border border-gray-200/80 rounded-2xl mb-5">
              <label className="flex items-center justify-between gap-2 cursor-pointer touch-manipulation">
                <div className="flex items-center gap-2.5 min-w-0">
                  <Repeat size={15} className="text-indigo-600 shrink-0" />
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-[#111111]">Transaksi Rutin Bulanan</p>
                    <p className="text-[10px] text-gray-400">Otomatis tercatat tiap bulan (gaji, cicilan, tagihan)</p>
                  </div>
                </div>
                <input
                  type="checkbox"
                  checked={isRecurring}
                  onChange={(e) => setIsRecurring(e.target.checked)}
                  className="w-5 h-5 accent-[#111111] rounded cursor-pointer shrink-0"
                />
              </label>

              {isRecurring && (
                <div className="mt-3 pt-3 border-t border-gray-200/80 flex items-center justify-between gap-2">
                  <span className="text-[11px] font-semibold text-gray-600">Catat setiap tanggal:</span>
                  <select
                    value={recurringDay}
                    onChange={(e) => setRecurringDay(Number(e.target.value))}
                    className="bg-white border border-gray-200 rounded-xl px-3 py-1.5 text-xs font-bold text-[#111111] outline-none"
                  >
                    {Array.from({ length: 28 }, (_, i) => i + 1).map((tgl) => (
                      <option key={tgl} value={tgl}>
                        Tanggal {tgl}
                      </option>
                    ))}
                  </select>
                </div>
              )}
            </div>

            <button
              onClick={simpanTransaksi}
              className="w-full bg-[#111111] hover:bg-gray-800 text-white p-4 rounded-2xl font-bold text-xs transition active:scale-[0.98] touch-manipulation"
            >
              {editId ? 'Perbarui Data' : 'Simpan Transaksi'}
            </button>
          </div>
        </div>
      )}

      {/* Bottom Nav Mobile (4 Menu dengan Safe-Area & Active Pill) */}
      <nav className="fixed bottom-0 left-0 right-0 md:hidden bg-white/95 backdrop-blur-lg border-t border-gray-200/80 px-2 pt-2 pb-[max(0.65rem,env(safe-area-inset-bottom))] flex justify-around items-center z-40 shadow-[0_-4px_20px_rgba(0,0,0,0.03)]">
        <button
          onClick={() => router.push('/')}
          className="flex flex-col items-center gap-1 text-[#111111] bg-gray-100/90 px-4 py-1.5 rounded-2xl active:scale-95 transition touch-manipulation"
        >
          <Home size={18} strokeWidth={2.4} />
          <span className="text-[10px] font-bold">Beranda</span>
        </button>
        <button
          onClick={() => router.push('/tabungan')}
          className="flex flex-col items-center gap-1 text-gray-400 hover:text-[#111111] px-4 py-1.5 rounded-2xl active:scale-95 transition touch-manipulation"
        >
          <PiggyBank size={18} />
          <span className="text-[10px] font-semibold">Tabungan</span>
        </button>
        <button
          onClick={() => router.push('/jadwal')}
          className="flex flex-col items-center gap-1 text-gray-400 hover:text-[#111111] px-4 py-1.5 rounded-2xl active:scale-95 transition touch-manipulation"
        >
          <Calendar size={18} />
          <span className="text-[10px] font-semibold">Jadwal</span>
        </button>
        <button
          onClick={() => router.push('/profil')}
          className="flex flex-col items-center gap-1 text-gray-400 hover:text-[#111111] px-4 py-1.5 rounded-2xl active:scale-95 transition touch-manipulation"
        >
          <User size={18} />
          <span className="text-[10px] font-semibold">Profil</span>
        </button>
      </nav>
    </div>
  )
}