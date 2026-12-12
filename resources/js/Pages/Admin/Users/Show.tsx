import AdminLayout from '@/Layouts/AdminLayout';
import ConfirmModal from '@/Components/ConfirmModal';
import { Head, Link, router } from '@inertiajs/react';
import { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { 
    FaUser, 
    FaEnvelope, 
    FaPhone, 
    FaCalendar, 
    FaDollarSign, 
    FaShoppingCart, 
    FaHistory, 
    FaChevronLeft, 
    FaPlus, 
    FaMinus, 
    FaLock, 
    FaBan, 
    FaTrash, 
    FaUserSecret, 
    FaWhatsapp, 
    FaShieldAlt,
    FaCheckCircle,
    FaExclamationTriangle,
    FaSync,
    FaTimes,
    FaExternalLinkAlt,
    FaGlobe,
    FaCommentAlt,
    FaMobileAlt,
    FaUserEdit
} from 'react-icons/fa';

export default function UserShow({ targetUser, recent_orders, recent_transactions, order_stats, financial_stats, services }: any) {
    const [showBalanceModal, setShowBalanceModal] = useState(false);
    const [balanceForm, setBalanceForm] = useState({ amount: '', reason: '' });
    const [balanceProcessing, setBalanceProcessing] = useState(false);
    const [balanceError, setBalanceError] = useState<string | null>(null);
    const [showRoleModal, setShowRoleModal] = useState(false);
    const [roleForm, setRoleForm] = useState({ role: targetUser.role, admin_role: targetUser.admin_role || 'support', account_type: targetUser.account_type || 'individual' });
    const [confirmModal, setConfirmModal] = useState<{ title: string; message: string; onConfirm: () => void; danger?: boolean } | null>(null);

    if (!targetUser) return <AdminLayout><div className="p-8">Loading...</div></AdminLayout>;

    const adjustBalance = () => {
        if (!balanceForm.amount) return;
        setBalanceError(null);
        setBalanceProcessing(true);
        router.post(route('admin.users.balance', { user: targetUser.id }), balanceForm, {
            preserveScroll: true,
            onSuccess: () => {
                setShowBalanceModal(false);
                setBalanceForm({ amount: '', reason: '' });
            },
            onError: (errors) => {
                // Backend validation/authorization failures were previously
                // silent — the modal would just sit there with no feedback,
                // looking exactly like a dead button.
                const first = Object.values(errors)[0];
                setBalanceError(Array.isArray(first) ? first[0] : (first as string) || 'Could not adjust balance. Please try again.');
            },
            onFinish: () => setBalanceProcessing(false),
        });
    };

    const currentBalance = Number(targetUser.balance || 0);
    const adjAmount = Number.isFinite(parseFloat(balanceForm.amount)) ? parseFloat(balanceForm.amount) : 0;
    const newBalance = currentBalance + adjAmount;

    const updateRole = () => {
        router.post(route('admin.users.role', { user: targetUser.id }), roleForm, {
            onSuccess: () => setShowRoleModal(false)
        });
    };

    const statusColors: Record<string, string> = {
        pending: 'bg-amber-50 text-amber-600 border-amber-100',
        processing: 'bg-blue-50 text-blue-600 border-blue-100',
        completed: 'bg-emerald-50 text-emerald-600 border-emerald-100',
        cancelled: 'bg-red-50 text-red-600 border-red-100',
        refunded: 'bg-zinc-100 text-zinc-600 border-zinc-200',
    };

    const adminRoleLabels: Record<string, string> = {
        full: 'Full Administrator',
        support: 'Support Agent',
        finance: 'Financial Controller',
        compliance: 'Compliance Officer'
    };

    return (
        <AdminLayout>
            <Head title={`User: ${targetUser.name}`} />
            
            <div className="max-w-7xl mx-auto space-y-6">
                {/* Header Navigation */}
                <div className="flex items-center justify-between">
                    <Link href={route('admin.users.index')} className="group flex items-center gap-2 text-sm font-medium text-zinc-500 hover:text-emerald-700">
                        <div className="p-2 rounded-xl bg-zinc-100 group-hover:bg-brand-green group-hover:text-white transition-all">
                            <FaChevronLeft className="w-3 h-3" />
                        </div>
                        All users
                    </Link>
                    
                    <div className="flex gap-4">
                        {targetUser.whatsapp_number && (
                            <a href={`https://wa.me/${targetUser.whatsapp_number}`} target="_blank" rel="noreferrer" className="flex items-center gap-2 rounded-xl bg-[#25D366] px-4 py-2.5 text-sm font-semibold text-white">
                                <FaWhatsapp className="w-5 h-5" /> WhatsApp
                            </a>
                        )}
                        <button onClick={() => router.post(route('admin.users.impersonate', { user: targetUser.id }))} className="flex items-center gap-2 rounded-xl border border-zinc-300 bg-white px-4 py-2.5 text-sm font-semibold text-zinc-800">
                            <FaUserSecret className="w-5 h-5 text-zinc-400" /> Impersonate
                        </button>
                    </div>
                </div>

                {/* Identity + money: the two things an admin opens this page for. */}
                <div className="rounded-2xl border border-zinc-200 bg-white">
                    <div className="flex flex-col gap-6 p-6 md:flex-row md:items-center md:justify-between">
                        <div className="flex min-w-0 items-center gap-4">
                            <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full bg-emerald-50 text-xl font-semibold text-emerald-800">
                                {targetUser.name?.[0]?.toUpperCase()}
                            </div>
                            <div className="min-w-0">
                                <div className="flex flex-wrap items-center gap-2">
                                    <h1 className="truncate text-2xl font-semibold tracking-tight text-zinc-900">{targetUser.name}</h1>
                                    {!targetUser.is_active && <span className="rounded-full bg-red-50 px-2.5 py-0.5 text-xs font-medium text-red-600">Banned</span>}
                                </div>
                                <p className="truncate text-sm text-zinc-500">{targetUser.email}{targetUser.whatsapp_number ? ` · +${targetUser.whatsapp_number}` : ''}</p>
                                <button onClick={() => setShowRoleModal(true)} className="mt-1 inline-flex items-center gap-1.5 text-xs font-medium capitalize text-zinc-600 hover:text-emerald-700">
                                    <FaShieldAlt className="h-3 w-3" /> {targetUser.role}{targetUser.admin_role ? ` (${adminRoleLabels[targetUser.admin_role]})` : ''} · {targetUser.account_type} · change
                                </button>
                            </div>
                        </div>
                        <div className="flex items-center gap-4 rounded-xl border border-zinc-200 px-5 py-3">
                            <div>
                                <p className="text-xs font-medium text-zinc-500">Wallet balance</p>
                                <p className="font-mono text-2xl font-semibold text-zinc-900">${Number(targetUser.balance || 0).toFixed(2)}</p>
                            </div>
                            <button onClick={() => { setBalanceError(null); setShowBalanceModal(true); }} className="rounded-xl bg-emerald-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-emerald-800">
                                Adjust
                            </button>
                        </div>
                    </div>
                    <div className="grid grid-cols-2 divide-x divide-zinc-100 border-t border-zinc-100 lg:grid-cols-4">
                        {[
                            { label: 'Total spent', value: `$${Number(order_stats?.total_spent || 0).toFixed(2)}` },
                            { label: 'Orders', value: order_stats?.total || 0 },
                            { label: 'Open tickets', value: targetUser.tickets_count || 0 },
                            { label: 'Joined', value: targetUser.created_at ? new Date(targetUser.created_at).toLocaleDateString() : '—' },
                        ].map((item) => (
                            <div key={item.label} className="px-6 py-4">
                                <p className="text-xs font-medium text-zinc-500">{item.label}</p>
                                <p className="mt-0.5 text-lg font-semibold text-zinc-900">{item.value}</p>
                            </div>
                        ))}
                    </div>
                </div>

                <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                    <div className="lg:col-span-2 space-y-6">
                        {/* Verification & Security */}
                        <div className="bg-white rounded-2xl border border-zinc-200 p-6 shadow-sm">
                            <h2 className="text-lg font-semibold text-zinc-900 flex items-center gap-2 mb-5">
                                <FaShieldAlt className="text-emerald-600" /> Verification & Trust
                            </h2>
                            
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                                <div className="p-6 rounded-2xl bg-zinc-50 border border-zinc-100 flex flex-col justify-between hover:bg-white transition-all group">
                                    <div className="flex items-center gap-5 mb-6">
                                        <div className={`h-14 w-14 rounded-2xl flex items-center justify-center text-2xl shadow-sm ${targetUser.email_verified_at ? 'bg-emerald-100 text-emerald-600' : 'bg-amber-100 text-amber-600'}`}>
                                            <FaEnvelope />
                                        </div>
                                        <div>
                                            <p className="font-semibold text-zinc-900">Email Status</p>
                                            <p className="text-xs font-semibold mt-1">{targetUser.email_verified_at ? 'Verified' : 'Unverified'}</p>
                                        </div>
                                    </div>
                                    <div className="flex gap-2">
                                        {!targetUser.email_verified_at && (
                                            <button onClick={() => router.post(route('admin.marketers.verify-email', { user: targetUser.id }))} className="flex-1 py-3 rounded-xl bg-white border border-zinc-200 text-xs font-semibold text-zinc-700 hover:bg-emerald-50 transition-all">Verify</button>
                                        )}
                                        <button onClick={() => router.post(route('admin.marketers.resend-email', { user: targetUser.id }))} className="flex-1 py-3 rounded-xl bg-zinc-900 text-white text-xs font-semibold hover:bg-zinc-800 transition-all">Resend</button>
                                    </div>
                                </div>

                                <div className="p-6 rounded-2xl bg-zinc-50 border border-zinc-100 flex flex-col justify-between hover:bg-white transition-all group">
                                    <div className="flex items-center gap-5 mb-6">
                                        <div className={`h-14 w-14 rounded-2xl flex items-center justify-center text-2xl shadow-sm ${targetUser.phone ? 'bg-emerald-100 text-emerald-600' : 'bg-zinc-200 text-zinc-400'}`}>
                                            <FaMobileAlt />
                                        </div>
                                        <div>
                                            <p className="font-semibold text-zinc-900">Mobile Terminal</p>
                                            <p className="text-xs font-bold text-zinc-500 mt-1">{targetUser.phone || 'No phone linked'}</p>
                                        </div>
                                    </div>
                                    {targetUser.phone && (
                                        <button onClick={() => router.post(route('admin.marketers.resend-phone', { user: targetUser.id }))} className="w-full py-3 rounded-xl bg-white border border-zinc-200 text-xs font-semibold text-zinc-700 hover:bg-zinc-50 transition-all">Resend OTP</button>
                                    )}
                                </div>
                            </div>
                        </div>

                        {/* Recent Orders */}
                        <div className="bg-white rounded-2xl border border-zinc-200 shadow-sm overflow-hidden">
                            <div className="p-6 border-b border-zinc-100 flex items-center justify-between">
                                <h2 className="text-2xl font-semibold text-zinc-900 tracking-tight flex items-center gap-3">
                                    <FaShoppingCart className="text-zinc-300" /> Recent Service Orders
                                </h2>
                            </div>
                            <div className="overflow-x-auto">
                                <table className="w-full text-left text-sm">
                                    <thead className="bg-zinc-50 border-b border-zinc-100 text-xs font-semibold text-zinc-400">
                                        <tr>
                                            <th className="px-10 py-6">Service Type</th>
                                            <th className="px-10 py-6 text-right">Charge</th>
                                            <th className="px-10 py-6 text-center">Status</th>
                                            <th className="px-10 py-6 text-right">Date</th>
                                        </tr>
                                    </thead>
                                    <tbody className="divide-y divide-zinc-50">
                                        {(recent_orders || []).map((o: any) => (
                                            <tr key={o.id} className="hover:bg-zinc-50/50 transition-colors">
                                                <td className="px-10 py-8">
                                                    <p className="text-lg font-semibold text-zinc-900 tracking-tight">{o.service?.name || 'Unknown'}</p>
                                                    <p className="text-xs text-zinc-500 font-bold mt-1">{o.service?.category}</p>
                                                </td>
                                                <td className="px-10 py-8 text-right font-semibold text-zinc-900 font-mono">
                                                    ${Number(o.charge).toFixed(2)}
                                                </td>
                                                <td className="px-10 py-8 text-center">
                                                    <span className={`px-4 py-1.5 rounded-full text-xs font-semibold border ${statusColors[o.status]}`}>
                                                        {o.status}
                                                    </span>
                                                </td>
                                                <td className="px-10 py-8 text-right text-zinc-400 font-semibold font-mono text-xs">
                                                    {new Date(o.created_at).toLocaleDateString()}
                                                </td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                            </div>
                        </div>
                    </div>

                    {/* Sidebar */}
                    <div className="space-y-6">
                        {/* Profile Info */}
                        <div className="bg-zinc-900 rounded-2xl p-6 text-white shadow-lg relative overflow-hidden group">
                            <h3 className="text-xs font-semibold text-emerald-500 mb-8 flex items-center gap-2">
                                <FaUser /> Intelligence
                            </h3>
                            <div className="space-y-6 relative z-10">
                                <div>
                                    <p className="text-xs font-semibold text-zinc-500 mb-2">Internal Notes</p>
                                    <p className="text-sm text-zinc-300 leading-relaxed font-medium italic">
                                        {targetUser.admin_notes || "No internal notes have been filed."}
                                    </p>
                                </div>
                                <div className="pt-6 border-t border-zinc-800 space-y-4">
                                    <div className="flex items-center justify-between">
                                        <span className="text-xs font-semibold text-zinc-500 uppercase">Account ID</span>
                                        <span className="text-xs font-semibold text-zinc-300 font-mono">#{targetUser.id.toString().padStart(6, '0')}</span>
                                    </div>
                                    <div className="flex items-center justify-between">
                                        <span className="text-xs font-semibold text-zinc-500 uppercase">Active Status</span>
                                        <span className={`h-2 w-2 rounded-full ${targetUser.is_active ? 'bg-emerald-500 shadow-[0_0_8px_#10b981]' : 'bg-red-500 shadow-[0_0_8px_#ef4444]'}`} />
                                    </div>
                                </div>
                            </div>
                        </div>

                        {/* Security Actions */}
                        <div className="bg-white rounded-2xl border border-zinc-200 p-6 shadow-sm">
                            <h3 className="text-xs font-semibold text-zinc-400 mb-10">Security</h3>
                            <div className="space-y-4">
                                <button onClick={() => setConfirmModal({ title: 'Reset Password', message: 'Send a password reset email to this user?', onConfirm: () => router.post(route('admin.users.reset-password', { user: targetUser.id })) })} className="w-full p-5 rounded-2xl bg-zinc-50 text-zinc-700 text-xs font-semibold hover:bg-zinc-100 transition-all border border-zinc-100 shadow-sm">
                                    <FaLock className="opacity-30 inline mr-2" /> Reset Password
                                </button>
                                <button onClick={() => setConfirmModal({ title: targetUser.is_active ? 'Ban Account' : 'Revoke Ban', message: targetUser.is_active ? 'Ban this user account? They will lose access immediately.' : 'Revoke the ban on this account?', onConfirm: () => router.post(route('admin.users.toggle', { user: targetUser.id })), danger: targetUser.is_active })} className={`w-full p-5 rounded-2xl text-xs font-semibold transition-all border shadow-sm ${targetUser.is_active ? 'bg-amber-50 text-amber-700 border-amber-200' : 'bg-emerald-50 text-emerald-700 border-emerald-200'}`}>
                                    {targetUser.is_active ? 'Ban Account' : 'Revoke Ban'}
                                </button>
                                <button onClick={() => setShowRoleModal(true)} className="w-full p-5 rounded-2xl bg-emerald-50 text-emerald-800 text-xs font-semibold hover:bg-emerald-100 border border-emerald-200 transition-all">
                                    <FaUserEdit className="inline mr-2" /> Change Permissions
                                </button>
                            </div>
                        </div>
                    </div>
                </div>

                {/* Balance Modal */}
                <AnimatePresence>
                    {showBalanceModal && (
                        <div className="fixed inset-0 z-[100] flex items-center justify-center p-6">
                            <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setShowBalanceModal(false)} className="absolute inset-0 bg-zinc-900/80 backdrop-blur-xl" />
                            <motion.div initial={{ opacity: 0, scale: 0.9, y: 20 }} animate={{ opacity: 1, scale: 1, y: 0 }} exit={{ opacity: 0, scale: 0.9, y: 20 }} className="relative bg-white rounded-2xl w-full max-w-lg shadow-lg overflow-hidden">
                                <div className="p-6 border-b border-zinc-100 flex items-center justify-between">
                                    <h3 className="text-lg font-semibold text-zinc-900">Adjust wallet balance</h3>
                                    <button onClick={() => setShowBalanceModal(false)} className="text-2xl font-semibold font-mono">&times;</button>
                                </div>
                                <div className="p-6 space-y-5">
                                    {balanceError && (
                                        <div className="rounded-2xl border border-red-200 bg-red-50 px-6 py-4 text-sm font-bold text-red-700">
                                            {balanceError}
                                        </div>
                                    )}
                                    <div>
                                        <label className="block text-xs font-semibold text-zinc-400 mb-2 ml-2">Amount (use a negative number to deduct)</label>
                                        <input type="number" step="0.01" autoFocus value={balanceForm.amount} onChange={e => setBalanceForm(f => ({...f, amount: e.target.value}))} placeholder="0.00" className="w-full bg-zinc-50 border-2 border-zinc-100 rounded-xl px-4 py-3 text-2xl font-semibold text-zinc-900 font-mono focus:outline-none focus:border-emerald-600" />
                                    </div>
                                    {adjAmount !== 0 && (
                                        <p className={`text-sm ${newBalance < 0 ? 'text-red-600' : 'text-zinc-600'}`}>
                                            ${currentBalance.toFixed(2)} → <strong className="font-mono">${newBalance.toFixed(2)}</strong>
                                            {newBalance < 0 && ' (would go negative)'}
                                        </p>
                                    )}
                                    <div>
                                        <label className="block text-xs font-semibold text-zinc-400 mb-2 ml-2">Reason (required, kept in the audit log)</label>
                                        <textarea value={balanceForm.reason} onChange={e => setBalanceForm(f => ({...f, reason: e.target.value}))} placeholder="Why is this adjustment being made?" rows={3} className="w-full bg-zinc-50 border border-zinc-200 rounded-xl px-4 py-3 text-sm text-zinc-800 focus:outline-none focus:border-emerald-600" />
                                    </div>
                                </div>
                                <div className="p-6 bg-zinc-50 border-t border-zinc-100">
                                    <button onClick={adjustBalance} disabled={!balanceForm.amount || !balanceForm.reason || balanceProcessing} className={`w-full rounded-xl py-3 text-sm font-semibold text-white disabled:opacity-50 ${adjAmount < 0 ? 'bg-red-600' : 'bg-emerald-700'}`}>
                                        {balanceProcessing ? 'Saving…' : adjAmount < 0 ? `Deduct $${Math.abs(adjAmount).toFixed(2)}` : adjAmount > 0 ? `Credit $${adjAmount.toFixed(2)}` : 'Enter an amount'}
                                    </button>
                                </div>
                            </motion.div>
                        </div>
                    )}
                </AnimatePresence>

                {/* Role/RBAC Modal */}
                <AnimatePresence>
                    {showRoleModal && (
                        <div className="fixed inset-0 z-[100] flex items-center justify-center p-6">
                            <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setShowRoleModal(false)} className="absolute inset-0 bg-zinc-900/80 backdrop-blur-xl" />
                            <motion.div initial={{ opacity: 0, scale: 0.9, y: 20 }} animate={{ opacity: 1, scale: 1, y: 0 }} exit={{ opacity: 0, scale: 0.9, y: 20 }} className="relative bg-white rounded-2xl w-full max-w-lg shadow-lg overflow-hidden">
                                <div className="p-6 border-b border-zinc-100 flex items-center justify-between">
                                    <h3 className="text-2xl font-semibold text-zinc-900 tracking-tight">Permissions & RBAC</h3>
                                    <button onClick={() => setShowRoleModal(false)} className="text-2xl font-semibold font-mono">&times;</button>
                                </div>
                                <div className="p-6 space-y-6">
                                    <div>
                                        <label className="text-xs font-semibold text-zinc-400 ml-4 mb-2 block">Account Type</label>
                                        <select 
                                            value={roleForm.account_type}
                                            onChange={e => setRoleForm(f => ({...f, account_type: e.target.value}))}
                                            className="w-full bg-zinc-50 border-2 border-zinc-100 rounded-2xl px-6 py-4 font-bold text-zinc-900 focus:outline-none focus:border-emerald-600 appearance-none mb-6"
                                        >
                                            <option value="individual">Individual Account</option>
                                            <option value="business">Business Account</option>
                                        </select>
                                    </div>
                                    <div>
                                        <label className="text-xs font-semibold text-zinc-400 ml-4 mb-2 block">System Role</label>
                                        <select 
                                            value={roleForm.role}
                                            onChange={e => setRoleForm(f => ({...f, role: e.target.value}))}
                                            className="w-full bg-zinc-50 border-2 border-zinc-100 rounded-2xl px-6 py-4 font-bold text-zinc-900 focus:outline-none focus:border-emerald-600 appearance-none"
                                        >
                                            <option value="user">Regular Customer</option>
                                            <option value="marketer">Social Partner (Marketer)</option>
                                            <option value="reseller">Reseller Agency</option>
                                            <option value="admin">System Administrator</option>
                                        </select>
                                    </div>

                                    {roleForm.role === 'admin' && (
                                        <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }}>
                                            <label className="text-xs font-semibold text-zinc-400 ml-4 mb-2 block">Admin Privilege Level</label>
                                            <select 
                                                value={roleForm.admin_role}
                                                onChange={e => setRoleForm(f => ({...f, admin_role: e.target.value}))}
                                                className="w-full bg-emerald-50 border-2 border-emerald-100 rounded-2xl px-6 py-4 font-bold text-zinc-900 focus:outline-none focus:border-emerald-600 appearance-none"
                                            >
                                                <option value="full">Full Administrator (Super)</option>
                                                <option value="support">Support Agent (Helpdesk)</option>
                                                <option value="finance">Financial Controller (Treasury)</option>
                                                <option value="compliance">Compliance Admin (Trust & Safety)</option>
                                            </select>
                                        </motion.div>
                                    )}
                                </div>
                                <div className="p-6 bg-zinc-50 border-t border-zinc-100">
                                    <button onClick={updateRole} className="w-full bg-zinc-900 text-emerald-500 py-6 rounded-[1.8rem] font-semibold text-sm shadow-lg">Update Permissions</button>
                                </div>
                            </motion.div>
                        </div>
                    )}
                </AnimatePresence>
            </div>
            
            {confirmModal && (
                <ConfirmModal
                    open
                    title={confirmModal.title}
                    message={confirmModal.message}
                    danger={confirmModal.danger}
                    onConfirm={() => { confirmModal.onConfirm(); setConfirmModal(null); }}
                    onCancel={() => setConfirmModal(null)}
                />
            )}
        </AdminLayout>
    );
}
