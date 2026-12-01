"use client"
import { useEffect, useState } from 'react'
import { supabase } from '../../lib/supabase'
import { useRouter } from 'next/navigation'
import {
    LogOut, Eye, EyeOff, X, Home, Calendar, User, Trash2, Edit3, Plus,
    PiggyBank, Target, ArrowUpDown, Wallet, CheckCircle2, Search,
    ArrowUpRight, ArrowDownLeft
} from 'lucide-react'

export default function TabunganPage() {
    const [user, setUser] = useState<any>(null)
    const [userName, setUserName] = useState<string>('Pengguna')
    const [transactions, setTransactions] = useState<any[]>([])
    const [savingsGoals, setSavingsGoals] = useState<any[]>([])
    const [showBalance, setShowBalance] = useState(true)

    // Filter & Pencarian Pos Tabungan
    const [searchGoal, setSearchGoal] = useState('')
    const [filterStatus, setFilterStatus] = useState<'semua' | 'berjalan' | 'tercapai'>('semua')

    // State Modal Tambah & Edit Pos Tabungan
    const [showGoalModal, setShowGoalModal] = useState(false)
    const [editingGoal, setEditingGoal] = useState<any>(null)
    const [goalName, setGoalName] = useState('')
    const [goalTarget, setGoalTarget] = useState('')
    const [goalTerkumpulInput, setGoalTerkumpulInput] = useState('')

    // State Modal Setor & Tarik Dana
    const [activeGoal, setActiveGoal] = useState<any>(null)
    const [goalActionType, setGoalActionType] = useState<'setor' | 'tarik'>('setor')
    const [goalAmountInput, setGoalAmountInput] = useState('')

    const router = useRouter()

    useEffect(() => {
        checkUserAndFetchData()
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

        const { data: trxData } = await supabase
            .from('transactions')
            .select('jenis, jumlah')
            .eq('user_id', user.id)

        if (trxData) setTransactions(trxData)

        const { data: goalsData } = await supabase
            .from('savings_goals')
            .select('*')
            .eq('user_id', user.id)
            .order('created_at', { ascending: true })

        if (goalsData) setSavingsGoals(goalsData)
    }

    // Helper Format Ribuan Rupiah
    const formatRibuan = (val: string) => {
        const raw = val.replace(/\D/g, '')
        if (!raw) return ''
        return Number(raw).toLocaleString('id-ID')
    }

    // Perhitungan Saldo & Total Tabungan
    const arusKasBersih = transactions.reduce((acc, t) => {
        const nom = Number(t.jumlah) || 0
        return t.jenis === 'pemasukan' ? acc + nom : acc - nom
    }, 0)

    const totalTabungan = savingsGoals.reduce((acc, g) => acc + (Number(g.terkumpul) || 0), 0)
    const totalTarget = savingsGoals.reduce((acc, g) => acc + (Number(g.target_nominal) || 0), 0)
    const saldoAktif = arusKasBersih - totalTabungan
    const persenKeseluruhan =
        totalTarget > 0 ? Math.min(Math.round((totalTabungan / totalTarget) * 100), 100) : 0
    const jumlahTercapai = savingsGoals.filter(
        (g) => (Number(g.terkumpul) || 0) >= (Number(g.target_nominal) || 1)
    ).length

    // CRUD Pos Tabungan
    const bukaTambahGoalModal = () => {
        setEditingGoal(null)
        setGoalName('')
        setGoalTarget('')
        setGoalTerkumpulInput('')
        setShowGoalModal(true)
    }

    const bukaEditGoalModal = (goal: any) => {
        setEditingGoal(goal)
        setGoalName(goal.nama_target)
        setGoalTarget(Number(goal.target_nominal).toLocaleString('id-ID'))
        setGoalTerkumpulInput(Number(goal.terkumpul || 0).toLocaleString('id-ID'))
        setShowGoalModal(true)
    }

    const simpanTargetTabungan = async () => {
        const cleanTarget = parseFloat(goalTarget.replace(/\./g, ''))
        const cleanTerkumpul = parseFloat(goalTerkumpulInput.replace(/\./g, '')) || 0

        if (!goalName.trim() || !cleanTarget || cleanTarget <= 0) {
            alert('Nama target dan nominal tujuan wajib diisi!')
            return
        }

        if (editingGoal) {
            const terkumpulLama = Number(editingGoal.terkumpul) || 0
            const selisih = cleanTerkumpul - terkumpulLama

            if (selisih > saldoAktif) {
                alert('Saldo aktif tidak mencukupi untuk menaikkan dana terkumpul sebesar selisih tersebut.')
                return
            }

            const { error } = await supabase
                .from('savings_goals')
                .update({
                    nama_target: goalName.trim(),
                    target_nominal: cleanTarget,
                    terkumpul: cleanTerkumpul
                })
                .eq('id', editingGoal.id)

            if (!error) {
                setEditingGoal(null)
                setGoalName('')
                setGoalTarget('')
                setGoalTerkumpulInput('')
                setShowGoalModal(false)
                checkUserAndFetchData()
            } else {
                alert('Gagal memperbarui pos tabungan.')
            }
        } else {
            if (cleanTerkumpul > saldoAktif) {
                alert('Saldo aktif tidak mencukupi untuk dana awal tabungan.')
                return
            }

            const { error } = await supabase.from('savings_goals').insert([
                {
                    user_id: user.id,
                    nama_target: goalName.trim(),
                    target_nominal: cleanTarget,
                    terkumpul: cleanTerkumpul
                }
            ])

            if (!error) {
                setGoalName('')
                setGoalTarget('')
                setGoalTerkumpulInput('')
                setShowGoalModal(false)
                checkUserAndFetchData()
            } else {
                alert('Gagal membuat pos tabungan.')
            }
        }
    }

    const prosesDanaTabungan = async () => {
        if (!activeGoal) return
        const nominal = parseFloat(goalAmountInput.replace(/\./g, ''))
        if (!nominal || nominal <= 0) {
            alert('Masukkan nominal yang valid!')
            return
        }

        const terkumpulSekarang = Number(activeGoal.terkumpul) || 0
        let terkumpulBaru = terkumpulSekarang

        if (goalActionType === 'setor') {
            if (nominal > saldoAktif) {
                alert('Saldo aktif tidak mencukupi untuk disisihkan ke pos tabungan ini.')
                return
            }
            terkumpulBaru = terkumpulSekarang + nominal
        } else {
            if (nominal > terkumpulSekarang) {
                alert('Nominal penarikan melebihi dana yang terkumpul di pos ini.')
                return
            }
            terkumpulBaru = terkumpulSekarang - nominal
        }

        const { error } = await supabase
            .from('savings_goals')
            .update({ terkumpul: terkumpulBaru })
            .eq('id', activeGoal.id)

        if (!error) {
            setActiveGoal(null)
            setGoalAmountInput('')
            checkUserAndFetchData()
        } else {
            alert('Gagal memproses dana tabungan.')
        }
    }

    const hapusTargetTabungan = async (goal: any) => {
        const konfirmasi = window.confirm(
            `Hapus pos tabungan "${goal.nama_target}"? Dana terkumpul Rp ${Number(goal.terkumpul).toLocaleString('id-ID')} akan otomatis kembali ke Saldo Aktif.`
        )
        if (!konfirmasi) return

        await supabase.from('savings_goals').delete().eq('id', goal.id)
        checkUserAndFetchData()
    }

    const tambahPresetSetorTarik = (nominalTambah: number) => {
        const current = parseInt(goalAmountInput.replace(/\./g, '') || '0', 10)
        setGoalAmountInput((current + nominalTambah).toLocaleString('id-ID'))
    }

    const handleLogout = async () => {
        await supabase.auth.signOut()
        router.push('/login')
    }

    const filteredGoals = savingsGoals.filter((goal) => {
        const terkumpul = Number(goal.terkumpul) || 0
        const target = Number(goal.target_nominal) || 1
        const lunas = terkumpul >= target

        const matchSearch = goal.nama_target.toLowerCase().includes(searchGoal.toLowerCase())
        const matchStatus =
            filterStatus === 'semua' || (filterStatus === 'tercapai' ? lunas : !lunas)

        return matchSearch && matchStatus
    })

    if (!user) return null

    const presetTabungan = [50000, 100000, 250000, 500000]

    return (
        <div className="w-full min-h-screen bg-[#F3F4F6] text-[#111111] font-sans antialiased pb-28 md:pb-12">
            {/* Top Header Desktop */}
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
                            className="px-5 py-2 text-xs font-bold rounded-xl bg-white text-[#111111] shadow-xs flex items-center gap-2"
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

            {/* Main Container */}
            <main className="max-w-6xl mx-auto px-4 sm:px-6 md:px-8 pt-4 md:pt-8">
                {/* Header Halaman */}
                <div className="flex justify-between items-center mb-6 px-1">
                    <div className="flex items-center gap-3">
                        <div className="w-10 h-10 rounded-2xl bg-emerald-600 text-white flex items-center justify-center shadow-xs">
                            <PiggyBank size={20} />
                        </div>
                        <div>
                            <h1 className="font-extrabold text-lg text-[#111111] tracking-tight">Pos Tabungan & Target</h1>
                            <p className="text-[11px] font-medium text-gray-500">
                                Kelola dana sisihan <span className="capitalize font-semibold text-gray-700">{userName}</span>
                            </p>
                        </div>
                    </div>

                    <button
                        onClick={bukaTambahGoalModal}
                        className="bg-[#111111] hover:bg-gray-800 text-white px-4 py-2.5 rounded-2xl text-xs font-bold transition flex items-center gap-1.5 shadow-xs active:scale-95"
                    >
                        <Plus size={15} />
                        <span>Target Baru</span>
                    </button>
                </div>

                {/* Ringkasan Total Tabungan & Saldo Aktif */}
                <div className="grid grid-cols-1 md:grid-cols-12 gap-4 md:gap-6 mb-6">
                    {/* Kartu Total Dana Tabungan */}
                    <div className="md:col-span-7 bg-[#0D0D0D] text-white p-6 rounded-3xl shadow-sm flex flex-col justify-between">
                        <div>
                            <div className="flex items-center justify-between mb-1.5">
                                <span className="text-[10px] tracking-wider text-gray-400 font-bold uppercase">
                                    TOTAL DANA TERSIMPAN
                                </span>
                                <span className="text-[10px] font-bold bg-emerald-500/20 text-emerald-300 px-2.5 py-0.5 rounded-full">
                                    {jumlahTercapai} / {savingsGoals.length} Target Tercapai
                                </span>
                            </div>

                            <div className="flex items-center gap-3">
                                <h2 className="text-3xl font-extrabold tracking-tight text-white">
                                    {showBalance ? `Rp ${totalTabungan.toLocaleString('id-ID')}` : 'Rp ••••••••'}
                                </h2>
                                <button
                                    onClick={() => setShowBalance(!showBalance)}
                                    className="w-8 h-8 rounded-full bg-[#1A1A1A] hover:bg-gray-800 flex items-center justify-center text-gray-400 hover:text-white transition"
                                >
                                    {showBalance ? <EyeOff size={15} /> : <Eye size={15} />}
                                </button>
                            </div>
                        </div>

                        <div className="mt-6 pt-4 border-t border-gray-800/70">
                            <div className="flex justify-between items-center text-xs mb-1.5">
                                <span className="text-gray-400 font-medium">
                                    Total Tujuan: {showBalance ? `Rp ${totalTarget.toLocaleString('id-ID')}` : '••••••'}
                                </span>
                                <span className="font-bold text-emerald-400">{persenKeseluruhan}%</span>
                            </div>
                            <div className="w-full bg-gray-800 rounded-full h-2 overflow-hidden">
                                <div
                                    className="h-full bg-emerald-500 rounded-full transition-all duration-300"
                                    style={{ width: `${persenKeseluruhan}%` }}
                                ></div>
                            </div>
                        </div>
                    </div>

                    {/* Kartu Saldo Aktif Siap Disisihkan */}
                    <div className="md:col-span-5 bg-white p-6 rounded-3xl border border-gray-200/80 shadow-xs flex flex-col justify-between">
                        <div>
                            <div className="flex items-center gap-2 text-gray-500 mb-2">
                                <Wallet size={16} className="text-[#111111]" />
                                <span className="text-xs font-bold text-[#111111]">Saldo Aktif Siap Pakai</span>
                            </div>
                            <p className="text-2xl font-extrabold text-[#111111] tracking-tight">
                                {showBalance ? `Rp ${saldoAktif.toLocaleString('id-ID')}` : 'Rp ••••••••'}
                            </p>
                            <p className="text-[11px] text-gray-400 font-medium mt-1">
                                Dana bersih di luar pos tabungan yang bisa langsung kamu setor ke target mana pun.
                            </p>
                        </div>

                        <div className="mt-4 pt-3 border-t border-gray-100 flex items-center justify-between text-xs">
                            <span className="text-gray-500 font-medium">Jumlah Pos Aktif</span>
                            <span className="font-bold text-[#111111]">{savingsGoals.length} Pos Tabungan</span>
                        </div>
                    </div>
                </div>

                {/* Bar Pencarian & Filter Status */}
                <div className="flex flex-col sm:flex-row gap-2.5 mb-5">
                    <div className="relative flex-1">
                        <Search size={15} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-400" />
                        <input
                            type="text"
                            placeholder="Cari nama pos tabungan..."
                            value={searchGoal}
                            onChange={(e) => setSearchGoal(e.target.value)}
                            className="w-full pl-9 pr-3.5 py-2.5 bg-white border border-gray-200 rounded-2xl text-xs font-medium text-[#111111] outline-none focus:border-gray-400 transition"
                        />
                    </div>

                    <div className="flex gap-1 bg-white p-1 rounded-2xl border border-gray-200 shrink-0 self-start sm:self-auto">
                        {(['semua', 'berjalan', 'tercapai'] as const).map((status) => (
                            <button
                                key={status}
                                onClick={() => setFilterStatus(status)}
                                className={`px-3.5 py-1.5 text-xs font-bold rounded-xl capitalize transition ${filterStatus === status
                                        ? 'bg-[#111111] text-white'
                                        : 'text-gray-500 hover:text-[#111111]'
                                    }`}
                            >
                                {status}
                            </button>
                        ))}
                    </div>
                </div>

                {/* Daftar Kartu Pos Tabungan */}
                {filteredGoals.length > 0 ? (
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                        {filteredGoals.map((goal) => {
                            const terkumpul = Number(goal.terkumpul) || 0
                            const target = Number(goal.target_nominal) || 1
                            const sisa = Math.max(target - terkumpul, 0)
                            const persen = Math.min(Math.round((terkumpul / target) * 100), 100)
                            const lunas = terkumpul >= target

                            return (
                                <div
                                    key={goal.id}
                                    className={`p-5 rounded-3xl bg-white border transition flex flex-col justify-between gap-4 shadow-2xs ${lunas ? 'border-emerald-300/90' : 'border-gray-200/80 hover:border-gray-300'
                                        }`}
                                >
                                    <div>
                                        <div className="flex justify-between items-start gap-2 mb-2">
                                            <div className="flex items-center gap-2 min-w-0">
                                                <div
                                                    className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 ${lunas ? 'bg-emerald-100 text-emerald-700' : 'bg-[#F3F4F6] text-[#111111]'
                                                        }`}
                                                >
                                                    {lunas ? <CheckCircle2 size={16} /> : <Target size={16} />}
                                                </div>
                                                <h3 className="font-bold text-sm text-[#111111] truncate">{goal.nama_target}</h3>
                                            </div>

                                            <div className="flex items-center gap-1 shrink-0">
                                                <button
                                                    onClick={() => bukaEditGoalModal(goal)}
                                                    className="text-gray-400 hover:text-[#111111] hover:bg-gray-100 p-1.5 rounded-lg transition"
                                                    title="Edit Pos & Dana Tabungan"
                                                >
                                                    <Edit3 size={14} />
                                                </button>
                                                <button
                                                    onClick={() => hapusTargetTabungan(goal)}
                                                    className="text-gray-400 hover:text-rose-600 hover:bg-rose-50 p-1.5 rounded-lg transition"
                                                    title="Hapus Pos Tabungan"
                                                >
                                                    <Trash2 size={14} />
                                                </button>
                                            </div>
                                        </div>

                                        <div className="mt-3">
                                            <p className="text-lg font-extrabold text-emerald-700">
                                                {showBalance ? `Rp ${terkumpul.toLocaleString('id-ID')}` : 'Rp ••••••'}
                                            </p>
                                            <p className="text-[11px] font-medium text-gray-400">
                                                Target: {showBalance ? `Rp ${target.toLocaleString('id-ID')}` : '••••••'}
                                                {!lunas && showBalance && (
                                                    <span className="text-gray-500"> • Kurang Rp {sisa.toLocaleString('id-ID')}</span>
                                                )}
                                            </p>
                                        </div>

                                        <div className="mt-3.5">
                                            <div className="flex justify-between text-[11px] font-bold mb-1.5">
                                                <span className={lunas ? 'text-emerald-600' : 'text-gray-500'}>
                                                    {lunas ? 'Target Tercapai!' : 'Progres Tabungan'}
                                                </span>
                                                <span className="text-[#111111]">{persen}%</span>
                                            </div>
                                            <div className="w-full bg-gray-100 rounded-full h-2.5 overflow-hidden">
                                                <div
                                                    className="h-full bg-emerald-600 rounded-full transition-all duration-300"
                                                    style={{ width: `${persen}%` }}
                                                ></div>
                                            </div>
                                        </div>
                                    </div>

                                    <div className="grid grid-cols-2 gap-2.5 pt-3 border-t border-gray-100">
                                        <button
                                            onClick={() => {
                                                setActiveGoal(goal)
                                                setGoalActionType('setor')
                                                setGoalAmountInput('')
                                            }}
                                            className="py-2 px-3 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold transition flex items-center justify-center gap-1.5 active:scale-95"
                                        >
                                            <ArrowDownLeft size={14} /> Setor
                                        </button>
                                        <button
                                            onClick={() => {
                                                setActiveGoal(goal)
                                                setGoalActionType('tarik')
                                                setGoalAmountInput('')
                                            }}
                                            className="py-2 px-3 bg-[#F3F4F6] hover:bg-gray-200 text-[#111111] rounded-xl text-xs font-bold transition flex items-center justify-center gap-1.5 active:scale-95"
                                        >
                                            <ArrowUpRight size={14} /> Tarik
                                        </button>
                                    </div>
                                </div>
                            )
                        })}
                    </div>
                ) : (
                    <div className="text-center py-14 bg-white rounded-3xl border border-dashed border-gray-200">
                        <PiggyBank size={32} className="mx-auto text-gray-300 mb-2" />
                        <p className="text-xs text-gray-500 font-medium">
                            {savingsGoals.length === 0
                                ? 'Belum ada pos tabungan. Klik "Target Baru" untuk mulai menyisihkan dana.'
                                : 'Tidak ada pos tabungan yang sesuai dengan pencarian/filter.'}
                        </p>
                    </div>
                )}
            </main>

            {/* MODAL BUAT & EDIT POS TABUNGAN */}
            {showGoalModal && (
                <div className="fixed inset-0 bg-black/50 backdrop-blur-xs flex items-center justify-center z-50 p-4">
                    <div className="bg-white w-full max-w-sm rounded-3xl p-6 border border-gray-200 shadow-xl">
                        <div className="flex justify-between items-center mb-4">
                            <h2 className="font-bold text-base text-[#111111]">
                                {editingGoal ? 'Edit Pos & Dana Tabungan' : 'Buat Pos Tabungan'}
                            </h2>
                            <button
                                onClick={() => {
                                    setShowGoalModal(false)
                                    setEditingGoal(null)
                                }}
                                className="p-1.5 bg-gray-100 hover:bg-gray-200 rounded-full transition"
                            >
                                <X size={16} />
                            </button>
                        </div>

                        <label className="text-[11px] font-bold text-gray-500 mb-1 block">Nama Pos / Tujuan</label>
                        <input
                            type="text"
                            placeholder="Contoh: Dana Darurat, Pajak Motor"
                            value={goalName}
                            onChange={(e) => setGoalName(e.target.value)}
                            className="w-full p-3.5 border border-gray-200 rounded-2xl mb-3 text-xs font-semibold bg-[#F3F4F6] text-[#111111] outline-none focus:bg-white"
                        />

                        <label className="text-[11px] font-bold text-gray-500 mb-1 block">Target Nominal (Rp)</label>
                        <div className="relative mb-3">
                            <span className="absolute left-3.5 top-1/2 -translate-y-1/2 font-bold text-xs text-gray-400">Rp</span>
                            <input
                                type="text"
                                inputMode="numeric"
                                placeholder="5.000.000"
                                value={goalTarget}
                                onChange={(e) => setGoalTarget(formatRibuan(e.target.value))}
                                className="w-full pl-9 pr-3.5 py-3.5 border border-gray-200 rounded-2xl text-sm font-bold bg-[#F8F9FA] text-[#111111] outline-none focus:bg-white"
                            />
                        </div>

                        <div className="flex justify-between items-center mb-1">
                            <label className="text-[11px] font-bold text-gray-500">Dana Terkumpul (Rp)</label>
                            <span className="text-[10px] font-semibold text-gray-400">
                                Saldo Aktif: Rp {saldoAktif.toLocaleString('id-ID')}
                            </span>
                        </div>
                        <div className="relative mb-5">
                            <span className="absolute left-3.5 top-1/2 -translate-y-1/2 font-bold text-xs text-gray-400">Rp</span>
                            <input
                                type="text"
                                inputMode="numeric"
                                placeholder="0"
                                value={goalTerkumpulInput}
                                onChange={(e) => setGoalTerkumpulInput(formatRibuan(e.target.value))}
                                className="w-full pl-9 pr-3.5 py-3.5 border border-gray-200 rounded-2xl text-sm font-bold bg-[#F8F9FA] text-[#111111] outline-none focus:bg-white"
                            />
                        </div>

                        <button
                            onClick={simpanTargetTabungan}
                            className="w-full bg-emerald-700 hover:bg-emerald-800 text-white p-3.5 rounded-2xl font-bold text-xs transition"
                        >
                            {editingGoal ? 'Simpan Perubahan' : 'Buat Pos Tabungan'}
                        </button>
                    </div>
                </div>
            )}

            {/* MODAL SETOR / TARIK DANA TABUNGAN */}
            {activeGoal && (
                <div className="fixed inset-0 bg-black/50 backdrop-blur-xs flex items-center justify-center z-50 p-4">
                    <div className="bg-white w-full max-w-sm rounded-3xl p-6 border border-gray-200 shadow-xl">
                        <div className="flex justify-between items-center mb-3">
                            <h2 className="font-bold text-base text-[#111111]">
                                {goalActionType === 'setor' ? 'Setor ke Tabungan' : 'Tarik dari Tabungan'}
                            </h2>
                            <button
                                onClick={() => setActiveGoal(null)}
                                className="p-1.5 bg-gray-100 hover:bg-gray-200 rounded-full transition"
                            >
                                <X size={16} />
                            </button>
                        </div>

                        <div className="p-3 bg-[#F3F4F6] rounded-2xl mb-4 text-xs space-y-0.5">
                            <p className="font-bold text-[#111111]">{activeGoal.nama_target}</p>
                            <p className="text-gray-500">
                                Terkumpul: <strong>Rp {Number(activeGoal.terkumpul).toLocaleString('id-ID')}</strong>
                            </p>
                            <p className="text-gray-500">
                                Saldo Aktif Tersedia: <strong>Rp {saldoAktif.toLocaleString('id-ID')}</strong>
                            </p>
                        </div>

                        <div className="flex justify-between items-center mb-1">
                            <label className="text-[11px] font-bold text-gray-500">Nominal (Rp)</label>
                            {goalActionType === 'tarik' && Number(activeGoal.terkumpul) > 0 && (
                                <button
                                    type="button"
                                    onClick={() => setGoalAmountInput(Number(activeGoal.terkumpul).toLocaleString('id-ID'))}
                                    className="text-[10px] font-bold text-[#111111] hover:underline"
                                >
                                    Tarik Semua
                                </button>
                            )}
                        </div>
                        <div className="relative mb-2">
                            <span className="absolute left-3.5 top-1/2 -translate-y-1/2 font-bold text-xs text-gray-400">Rp</span>
                            <input
                                type="text"
                                inputMode="numeric"
                                placeholder="0"
                                value={goalAmountInput}
                                onChange={(e) => setGoalAmountInput(formatRibuan(e.target.value))}
                                className="w-full pl-9 pr-3.5 py-3.5 border border-gray-200 rounded-2xl text-sm font-bold bg-[#F8F9FA] text-[#111111] outline-none focus:bg-white"
                            />
                        </div>

                        {/* Preset Nominal */}
                        <div className="grid grid-cols-4 gap-1.5 mb-5">
                            {presetTabungan.map((nom) => (
                                <button
                                    key={nom}
                                    type="button"
                                    onClick={() => tambahPresetSetorTarik(nom)}
                                    className="py-1.5 bg-[#F3F4F6] hover:bg-gray-200 text-[#111111] rounded-xl text-[11px] font-bold transition active:scale-95"
                                >
                                    +{nom / 1000}rb
                                </button>
                            ))}
                        </div>

                        <button
                            onClick={prosesDanaTabungan}
                            className={`w-full text-white p-3.5 rounded-2xl font-bold text-xs transition ${goalActionType === 'setor'
                                    ? 'bg-emerald-700 hover:bg-emerald-800'
                                    : 'bg-[#111111] hover:bg-gray-800'
                                }`}
                        >
                            {goalActionType === 'setor' ? 'Konfirmasi Setoran' : 'Tarik ke Saldo Aktif'}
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
                    className="flex flex-col items-center gap-1 text-[#111111]"
                >
                    <PiggyBank size={18} />
                    <span className="text-[10px] font-bold">Tabungan</span>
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
                    className="flex flex-col items-center gap-1 text-gray-400 hover:text-[#111111]"
                >
                    <User size={18} />
                    <span className="text-[10px] font-semibold">Profil</span>
                </button>
            </div>
        </div>
    )
}