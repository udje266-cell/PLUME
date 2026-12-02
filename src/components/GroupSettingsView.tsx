/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Gestion complete d'un groupe (style WhatsApp) : infos, parametres, lien
 * d'invitation, demandes d'adhesion, roles, membres, bannis, exclus.
 * Le composant appelle directement l'API ; l'etat se rafraichit via les events
 * socket (group_updated) gere dans App, qui re-fournit le `group` a jour.
 */

import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  ChevronLeft, Camera, Pencil, Check, X, Link2, RotateCcw, Power, Copy,
  UserPlus, Crown, Shield, ShieldCheck, User as UserIcon, Trash2, Ban, LogOut,
  MoreVertical, MessageCircle, Megaphone, Globe, Lock, EyeOff, Users, Clock, Loader2, Share2,
} from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { formatDate, formatNumber } from '../i18n/format';
import { User, ReadingGroup, GroupMembership, GroupRole } from '../types';
import { authHeaders } from '../utils/auth';
import { uploadImageToCloudinary } from '../utils/uploadImage';
import { groupInviteUrl } from '../utils/share';
import { VerifiedBadge } from './VerifiedBadge';
import { optimizedImage } from '../utils/imageUrl';
import { isAddableMember } from '../utils/clubMembers';

interface GroupSettingsViewProps {
  group: ReadingGroup;
  currentUser: User;
  allUsers: User[];
  onClose: () => void;
  onOpenDiscussion?: (userId: string) => void;
  onLeftOrDeleted?: () => void;
}

const ROLE_RANK: Record<GroupRole, number> = { owner: 3, admin: 2, moderator: 1, member: 0 };

function RoleIcon({ role, className }: { role: GroupRole; className?: string }) {
  if (role === 'owner') return <Crown className={className} />;
  if (role === 'admin') return <ShieldCheck className={className} />;
  if (role === 'moderator') return <Shield className={className} />;
  return <UserIcon className={className} />;
}

export default function GroupSettingsView({ group, currentUser, allUsers, onClose, onOpenDiscussion, onLeftOrDeleted }: GroupSettingsViewProps) {
  const { t } = useTranslation('clubs');
  const roster: GroupMembership[] = group.roster || [];
  const myMembership = roster.find((m) => m.userId === currentUser.id);
  const myRole: GroupRole = group.creatorId === currentUser.id ? 'owner' : (myMembership?.role || 'member');
  const myRank = ROLE_RANK[myRole];
  const isAdminPlus = myRank >= ROLE_RANK.admin;
  const isModPlus = myRank >= ROLE_RANK.moderator;
  const isOwner = myRole === 'owner';
  const canEditInfo = group.whoCanEditInfo === 'all' || isAdminPlus;

  const [busy, setBusy] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const showToast = (m: string) => {
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    setToast(m);
    toastTimerRef.current = setTimeout(() => setToast(null), 2600);
  };
  useEffect(() => () => { if (toastTimerRef.current) clearTimeout(toastTimerRef.current); }, []);

  // Edition des infos.
  const [editingInfo, setEditingInfo] = useState(false);
  const [name, setName] = useState(group.name);
  const [description, setDescription] = useState(group.description || '');
  useEffect(() => { setName(group.name); setDescription(group.description || ''); }, [group.id]);
  const avatarInputRef = useRef<HTMLInputElement>(null);

  // Invitation.
  const [invite, setInvite] = useState<{ code: string; enabled: boolean } | null>(null);

  // Action sur un membre (feuille du bas) + confirmation.
  const [memberSheet, setMemberSheet] = useState<GroupMembership | null>(null);
  const [confirm, setConfirm] = useState<{ title: string; message: string; danger?: boolean; onYes: () => void } | null>(null);
  const [showAddMembers, setShowAddMembers] = useState(false);

  const api = async (path: string, method: string, body?: any): Promise<any> => {
    setBusy(true);
    try {
      const res = await fetch(path, {
        method,
        headers: authHeaders(body ? { 'Content-Type': 'application/json' } : undefined),
        body: body ? JSON.stringify(body) : undefined,
      });
      if (res.status === 204) return {};
      const data = await res.json().catch(() => ({}));
      if (!res.ok) { showToast(data?.code === 'CLUB_ADD_NOT_FRIEND' ? t('toast.addNotFriend') : t('toast.actionFailed')); return null; }
      return data;
    } catch {
      showToast(t('toast.networkError'));
      return null;
    } finally {
      setBusy(false);
    }
  };

  // ---- Infos -------------------------------------------------------------
  const saveInfo = async () => {
    if (!name.trim()) { showToast(t('toast.nameEmpty')); return; }
    const r = await api(`/api/groups/${group.id}`, 'PUT', { name: name.trim(), description });
    if (r) { setEditingInfo(false); showToast(t('toast.infoUpdated')); }
  };
  const onAvatarPick = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!file.type.startsWith('image/')) { showToast(t('toast.chooseImage')); return; }
    if (file.size > 5 * 1024 * 1024) { showToast(t('toast.imageTooLarge')); return; }
    setBusy(true);
    try {
      const url = await uploadImageToCloudinary(file);
      const r = await api(`/api/groups/${group.id}`, 'PUT', { avatar: url });
      if (r) showToast(t('toast.photoUpdated'));
    } catch (err: any) {
      showToast(err?.message || t('toast.imageUploadFailed'));
    } finally { setBusy(false); }
  };

  // ---- Parametres --------------------------------------------------------
  const patchSettings = async (patch: Partial<ReadingGroup>) => { await api(`/api/groups/${group.id}`, 'PUT', patch); };

  // ---- Invitation --------------------------------------------------------
  useEffect(() => {
    if (!isAdminPlus) return;
    (async () => {
      const r = await api(`/api/groups/${group.id}/invite`, 'GET');
      if (r?.code) setInvite({ code: r.code, enabled: r.enabled });
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [group.id]);
  const inviteLink = invite ? groupInviteUrl(invite.code) : '';
  const copyInvite = async () => {
    if (!inviteLink) return;
    try {
      if (!navigator.clipboard) throw new Error('clipboard unavailable');
      await navigator.clipboard.writeText(inviteLink);
      showToast(t('toast.linkCopied'));
    } catch { showToast(t('toast.copyFailed')); }
  };
  // Partage NATIF du lien d'invitation (facon WhatsApp) : feuille de partage du
  // telephone -> WhatsApp, SMS, etc. Repli sur navigator.share (web) puis copie.
  const shareInvite = async () => {
    if (!inviteLink || !invite?.enabled) return;
    const text = t('invite.shareText', { name: group.name });
    try {
      const { Capacitor } = await import('@capacitor/core');
      if (Capacitor.isNativePlatform()) {
        const { Share } = await import('@capacitor/share');
        await Share.share({ title: t('invite.shareTitle'), text, url: inviteLink, dialogTitle: t('invite.shareDialog') });
        return;
      }
    } catch { /* natif indisponible -> web ci-dessous */ }
    const nav = navigator as any;
    if (typeof nav.share === 'function') {
      try { await nav.share({ title: t('invite.shareTitle'), text, url: inviteLink }); return; }
      catch (e: any) { if (e?.name === 'AbortError') return; }
    }
    copyInvite(); // dernier repli : copie dans le presse-papiers
  };
  const resetInvite = async () => { const r = await api(`/api/groups/${group.id}/invite/reset`, 'POST'); if (r?.code) { setInvite({ code: r.code, enabled: invite?.enabled ?? true }); showToast(t('toast.newLink')); } };
  const toggleInvite = async () => { const next = !(invite?.enabled ?? true); const r = await api(`/api/groups/${group.id}/invite/toggle`, 'POST', { enabled: next }); if (r) setInvite((p) => p ? { ...p, enabled: next } : p); };

  // ---- Membres -----------------------------------------------------------
  const setRole = async (userId: string, role: GroupRole) => { const r = await api(`/api/groups/${group.id}/members/${userId}/role`, 'POST', { role }); if (r) { showToast(t('toast.roleUpdated')); setMemberSheet(null); } };
  const removeMember = async (userId: string) => { const r = await api(`/api/groups/${group.id}/members/${userId}`, 'DELETE'); if (r) { showToast(t('toast.memberRemoved')); setMemberSheet(null); } };
  const banMember = async (userId: string) => { const r = await api(`/api/groups/${group.id}/members/${userId}/ban`, 'POST'); if (r) { showToast(t('toast.memberBanned')); setMemberSheet(null); } };
  const unbanMember = async (userId: string) => { const r = await api(`/api/groups/${group.id}/members/${userId}/unban`, 'POST'); if (r) showToast(t('toast.banLifted')); };
  const approve = async (userId: string) => { const r = await api(`/api/groups/${group.id}/requests/${userId}/approve`, 'POST'); if (r) showToast(t('toast.requestApproved')); };
  const reject = async (userId: string) => { const r = await api(`/api/groups/${group.id}/requests/${userId}/reject`, 'POST'); if (r) showToast(t('toast.requestRejected')); };
  const addMembers = async (ids: string[]) => { if (!ids.length) return; const r = await api(`/api/groups/${group.id}/members`, 'POST', { memberIds: ids }); if (r) { showToast(t('toast.membersAdded')); setShowAddMembers(false); } };

  const leaveGroup = async () => { const r = await api(`/api/groups/${group.id}/members/${currentUser.id}`, 'DELETE'); if (r) { onLeftOrDeleted?.(); onClose(); } };
  const deleteGroup = async () => { const r = await api(`/api/groups/${group.id}`, 'DELETE'); if (r) { onLeftOrDeleted?.(); onClose(); } };

  // ---- Roster trie -------------------------------------------------------
  const active = roster.filter((m) => m.status === 'active');
  const admins = active.filter((m) => ROLE_RANK[m.role] >= ROLE_RANK.moderator).sort((a, b) => ROLE_RANK[b.role] - ROLE_RANK[a.role]);
  const plainMembers = active.filter((m) => m.role === 'member').sort((a, b) => a.username.localeCompare(b.username));
  const pending = roster.filter((m) => m.status === 'pending');
  const banned = roster.filter((m) => m.status === 'banned');
  const removed = roster.filter((m) => m.status === 'removed');

  // Membres non encore dans le groupe (pour l'ajout direct).
  const activeIds = new Set(active.map((m) => m.userId));
  // Seuls les AMIS (amitié acceptée), ni bannis ni bloqués (dans un sens ou
  // l'autre) — même règle que le serveur (src/utils/clubMembers).
  const [friendIds, setFriendIds] = useState<Set<string>>(new Set());
  useEffect(() => {
    let cancelled = false;
    fetch('/api/friends', { headers: authHeaders() })
      .then((r) => (r.ok ? r.json() : []))
      .then((list: User[]) => { if (!cancelled && Array.isArray(list)) setFriendIds(new Set(list.map((u) => u.id))); })
      .catch(() => { /* liste vide : aucun ajout proposé */ });
    return () => { cancelled = true; };
  }, [currentUser.id]);
  const addCtx = {
    selfId: currentUser.id,
    friendIds,
    blockedIds: new Set<string>([
      ...(currentUser.blockedUsers || []).map(String),
      ...allUsers.filter((u) => (u.blockedUsers || []).map(String).includes(currentUser.id)).map((u) => u.id),
    ]),
    bannedIds: new Set(allUsers.filter((u) => (u as User & { isBanned?: boolean }).isBanned).map((u) => u.id)),
  };
  const addableUsers = allUsers.filter((u) => !activeIds.has(u.id) && isAddableMember(u.id, addCtx));

  const fmtDate = (iso?: string) => iso ? formatDate(iso, { day: '2-digit', month: 'short', year: 'numeric' }) : '';

  const canActOn = (m: GroupMembership): boolean => {
    if (m.userId === currentUser.id) return false;
    if (m.userId === group.creatorId) return false;
    if (!isModPlus) return false;
    if (isOwner) return true;
    return myRank > ROLE_RANK[m.role];
  };

  const MemberRow = ({ m }: { m: GroupMembership }) => (
    <button
      onClick={() => { if (canActOn(m) || m.userId === currentUser.id) setMemberSheet(m); }}
      className="w-full flex items-center gap-3 px-4 py-2.5 hover:bg-[#F5F2FD] dark:hover:bg-white/5 transition text-start"
    >
      <img src={m.avatar ? optimizedImage(m.avatar, 80) : undefined} alt={m.username} className="w-10 h-10 rounded-full object-cover bg-[#EBE4FB] dark:bg-[#3A2F27] shrink-0" referrerPolicy="no-referrer" />
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-1">
          <span className="text-sm font-bold text-[#241A14] dark:text-[#F1E8DA] truncate">{m.userId === currentUser.id ? t('member.you', { name: m.username }) : m.username}</span>
          {m.isVerified && <VerifiedBadge className="w-3.5 h-3.5 shrink-0" />}
        </div>
        <span className="text-[11px] text-[#8A7A68]">{t('member.joined', { date: fmtDate(m.joinedAt) })}</span>
      </div>
      {m.role !== 'member' && (
        <span className={`flex items-center gap-1 text-[11px] font-bold px-2 py-0.5 rounded-full shrink-0 ${
          m.role === 'owner' ? 'bg-amber-500/15 text-amber-600 dark:text-amber-400'
          : m.role === 'admin' ? 'bg-[#EBE4FB] text-[#7C3AED] dark:text-[#B9A2F1]'
          : 'bg-blue-500/15 text-blue-600 dark:text-blue-400'
        }`}>
          <RoleIcon role={m.role} className="w-3 h-3" />
          {t(`roles.${m.role}`)}
        </span>
      )}
      {(canActOn(m) || m.userId === currentUser.id) && <MoreVertical className="w-4 h-4 text-[#8A7A68] shrink-0" />}
    </button>
  );

  const SectionTitle = ({ icon, children, count }: { icon: React.ReactNode; children: React.ReactNode; count?: number }) => (
    <div className="flex items-center gap-2 px-4 pt-4 pb-1.5">
      <span className="text-[#7C3AED] dark:text-[#B9A2F1]">{icon}</span>
      <span className="text-[11px] font-bold text-[#6B5A48] dark:text-[#8A7A68]">{children}</span>
      {count !== undefined && <span className="text-[11px] font-bold text-[#8A7A68]">· {count}</span>}
    </div>
  );

  const Toggle = ({ on, onChange, disabled }: { on: boolean; onChange: (v: boolean) => void; disabled?: boolean }) => (
    <button
      disabled={disabled}
      onClick={() => onChange(!on)}
      className={`w-10 h-6 rounded-full transition relative shrink-0 ${on ? 'bg-[#7C3AED]' : 'bg-[#D7C9F7] dark:bg-[#3A2F27]'} ${disabled ? 'opacity-50' : ''}`}
    >
      <span className={`absolute top-0.5 w-5 h-5 rounded-full bg-white transition-all ${on ? 'start-[18px]' : 'start-0.5'}`} />
    </button>
  );

  const visibilityMeta: Record<string, { icon: React.ReactNode; label: string }> = {
    public: { icon: <Globe className="w-3.5 h-3.5" />, label: t('visibility.public') },
    private: { icon: <Lock className="w-3.5 h-3.5" />, label: t('visibility.private') },
    invite: { icon: <Link2 className="w-3.5 h-3.5" />, label: t('visibility.invite') },
  };
  const vis = visibilityMeta[group.visibility || 'private'];

  return createPortal(
    <div className="fixed inset-0 z-[2147483000] bg-[#FAF8FD] dark:bg-[#14100D] flex flex-col" style={{ paddingTop: 'env(safe-area-inset-top)' }}>
      {/* En-tete */}
      <div className="shrink-0 h-14 flex items-center gap-2 px-3 border-b border-[#ECE7F3] dark:border-[#3A2F27]">
        <button onClick={onClose} className="p-1.5 -ms-1 text-[#6B5A48] dark:text-[#B8A992]" aria-label={t('back')}><ChevronLeft className="w-6 h-6 rtl:rotate-180" /></button>
        <h1 className="text-base font-serif font-bold text-[#7C3AED] dark:text-[#B9A2F1] flex-1 truncate">{t('title')}</h1>
        {busy && <Loader2 className="w-4 h-4 animate-spin text-[#7C3AED]" />}
      </div>

      <div className="flex-1 overflow-y-auto pb-24">
        {/* Bandeau identite */}
        <div className="flex flex-col items-center text-center px-4 pt-6 pb-4">
          <div className="relative">
            <img src={group.avatar ? optimizedImage(group.avatar, 200) : undefined} alt={group.name} className="w-24 h-24 rounded-full object-cover bg-[#D7C9F7] shrink-0" referrerPolicy="no-referrer" />
            {canEditInfo && (
              <button onClick={() => avatarInputRef.current?.click()} className="absolute bottom-0 end-0 w-8 h-8 rounded-full bg-[#7C3AED] text-white flex items-center justify-center shadow-[0_4px_16px_rgba(124,58,237,0.12)] border-2 border-[#FAF8FD] dark:border-black" aria-label={t('changePhoto')}>
                <Camera className="w-4 h-4" />
              </button>
            )}
            <input ref={avatarInputRef} type="file" accept="image/*" className="hidden" onChange={onAvatarPick} />
          </div>

          {editingInfo ? (
            <div className="w-full max-w-sm mt-3 space-y-2">
              <input value={name} onChange={(e) => setName(e.target.value)} maxLength={120} className="w-full text-center text-lg font-serif font-bold bg-[#F5F2FD] dark:bg-[#1E1814] border border-[#ECE7F3] dark:border-[#3A2F27] rounded-xl px-3 py-2" placeholder={t('namePlaceholder')} />
              <textarea value={description} onChange={(e) => setDescription(e.target.value)} maxLength={1000} rows={3} className="w-full text-sm bg-[#F5F2FD] dark:bg-[#1E1814] border border-[#ECE7F3] dark:border-[#3A2F27] rounded-xl px-3 py-2 resize-none" placeholder={t('descriptionPlaceholder')} />
              <div className="flex gap-2">
                <button onClick={() => { setEditingInfo(false); setName(group.name); setDescription(group.description || ''); }} className="flex-1 py-2 rounded-xl bg-[#EBE4FB] dark:bg-[#14100D] text-[#6B5A48] dark:text-[#B8A992] text-xs font-bold">{t('cancel')}</button>
                <button onClick={saveInfo} className="flex-1 py-2 rounded-xl bg-[#7C3AED] text-white text-xs font-bold flex items-center justify-center gap-1"><Check className="w-4 h-4" /> {t('save')}</button>
              </div>
            </div>
          ) : (
            <>
              <div className="flex items-center gap-2 mt-3">
                <h2 className="text-xl font-serif font-bold text-[#7C3AED] dark:text-[#B9A2F1]">{group.name}</h2>
                {canEditInfo && <button onClick={() => setEditingInfo(true)} aria-label={t('editInfo')} className="text-[#8A7A68] hover:text-[#7C3AED]"><Pencil className="w-4 h-4" /></button>}
              </div>
              <p className="text-xs text-[#6B5A48] dark:text-[#8A7A68] mt-1">{t('member.count', { count: formatNumber(active.length) })}</p>
              {group.description && <p className="text-sm text-[#6B5A48] dark:text-[#B8A992] mt-2 max-w-sm whitespace-pre-wrap">{group.description}</p>}
              <span className="mt-2 inline-flex items-center gap-1 text-[11px] font-bold text-[#6B5A48] bg-[#EBE4FB] dark:bg-[#1E1814] px-2.5 py-1 rounded-full">{vis.icon}{vis.label}</span>
            </>
          )}
        </div>

        {/* Parametres (admin+) */}
        {isAdminPlus && (
          <>
            <SectionTitle icon={<Shield className="w-4 h-4" />}>{t('settings.title')}</SectionTitle>
            <div className="px-4 space-y-3">
              <label className="block">
                <span className="text-[11px] font-bold text-[#6B5A48]">{t('settings.visibility')}</span>
                <select value={group.visibility || 'private'} onChange={(e) => patchSettings({ visibility: e.target.value as any })} className="mt-1 w-full bg-[#F5F2FD] dark:bg-[#1E1814] border border-[#ECE7F3] dark:border-[#3A2F27] rounded-xl px-3 py-2 text-sm">
                  <option value="public">{t('settings.visibilityPublic')}</option>
                  <option value="private">{t('settings.visibilityPrivate')}</option>
                  <option value="invite">{t('settings.visibilityInvite')}</option>
                </select>
              </label>
              <label className="block">
                <span className="text-[11px] font-bold text-[#6B5A48]">{t('settings.whoCanEdit')}</span>
                <select value={group.whoCanEditInfo || 'admins'} onChange={(e) => patchSettings({ whoCanEditInfo: e.target.value as any })} className="mt-1 w-full bg-[#F5F2FD] dark:bg-[#1E1814] border border-[#ECE7F3] dark:border-[#3A2F27] rounded-xl px-3 py-2 text-sm">
                  <option value="admins">{t('settings.adminsOnly')}</option>
                  <option value="all">{t('settings.everyone')}</option>
                </select>
              </label>
              <div className="flex items-center justify-between gap-3 py-1.5">
                <div className="min-w-0"><div className="flex items-center gap-1.5 text-sm font-bold text-[#241A14] dark:text-[#F1E8DA]"><Megaphone className="w-4 h-4 text-[#7C3AED]" />{t('settings.announce')}</div><p className="text-[11px] text-[#8A7A68]">{t('settings.announceDesc')}</p></div>
                <Toggle on={group.messagePermission === 'admins'} onChange={(v) => patchSettings({ messagePermission: v ? 'admins' : 'all' })} />
              </div>
              <div className="flex items-center justify-between gap-3 py-1.5">
                <div className="min-w-0"><div className="text-sm font-bold text-[#241A14] dark:text-[#F1E8DA]">{t('settings.reactions')}</div></div>
                <Toggle on={group.allowReactions !== false} onChange={(v) => patchSettings({ allowReactions: v })} />
              </div>
              <div className="flex items-center justify-between gap-3 py-1.5">
                <div className="min-w-0"><div className="text-sm font-bold text-[#241A14] dark:text-[#F1E8DA]">{t('settings.media')}</div></div>
                <Toggle on={group.allowMedia !== false} onChange={(v) => patchSettings({ allowMedia: v })} />
              </div>
              <div className="flex items-center justify-between gap-3 py-1.5">
                <div className="min-w-0"><div className="text-sm font-bold text-[#241A14] dark:text-[#F1E8DA]">{t('settings.approval')}</div><p className="text-[11px] text-[#8A7A68]">{t('settings.approvalDesc')}</p></div>
                <Toggle on={!!group.requireApproval} onChange={(v) => patchSettings({ requireApproval: v })} />
              </div>
            </div>

            {/* Invitation */}
            <SectionTitle icon={<Link2 className="w-4 h-4" />}>{t('invite.title')}</SectionTitle>
            <div className="px-4 space-y-2">
              <div className="flex items-center gap-2 bg-[#F5F2FD] dark:bg-[#1E1814] border border-[#ECE7F3] dark:border-[#3A2F27] rounded-xl px-3 py-2">
                <Link2 className="w-4 h-4 text-[#8A7A68] shrink-0" />
                <span className="text-xs text-[#6B5A48] dark:text-[#B8A992] font-mono truncate flex-1">{invite?.enabled ? (inviteLink || '...') : t('invite.disabled')}</span>
                <button onClick={copyInvite} disabled={!invite?.enabled} className="text-[#7C3AED] disabled:opacity-40" aria-label={t('invite.copy')}><Copy className="w-4 h-4" /></button>
              </div>
              {/* Partager le lien directement (facon WhatsApp). */}
              <button onClick={shareInvite} disabled={!invite?.enabled} className="w-full py-2.5 rounded-xl bg-[#7C3AED] hover:bg-[#6A2FCF] disabled:opacity-40 text-white text-[11px] font-bold flex items-center justify-center gap-1.5 transition"><Share2 className="w-3.5 h-3.5" /> {t('invite.share')}</button>
              <div className="flex gap-2">
                <button onClick={resetInvite} className="flex-1 py-2 rounded-xl bg-[#EBE4FB] dark:bg-[#14100D] text-[#241A14] dark:text-[#F1E8DA] text-[11px] font-bold flex items-center justify-center gap-1.5"><RotateCcw className="w-3.5 h-3.5" /> {t('invite.reset')}</button>
                <button onClick={toggleInvite} className={`flex-1 py-2 rounded-xl text-[11px] font-bold flex items-center justify-center gap-1.5 ${invite?.enabled ? 'bg-red-500/10 text-red-600 dark:text-red-400' : 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400'}`}><Power className="w-3.5 h-3.5" /> {invite?.enabled ? t('invite.disable') : t('invite.enable')}</button>
              </div>
            </div>
          </>
        )}

        {/* Demandes en attente (admin+) */}
        {isAdminPlus && pending.length > 0 && (
          <>
            <SectionTitle icon={<Clock className="w-4 h-4" />} count={pending.length}>{t('sections.pending')}</SectionTitle>
            {pending.map((m) => (
              <div key={m.userId} className="flex items-center gap-3 px-4 py-2.5">
                <img src={m.avatar ? optimizedImage(m.avatar, 80) : undefined} alt={m.username} className="w-10 h-10 rounded-full object-cover bg-[#EBE4FB] dark:bg-[#3A2F27] shrink-0" referrerPolicy="no-referrer" />
                <span className="flex-1 min-w-0 text-sm font-bold text-[#241A14] dark:text-[#F1E8DA] truncate">{m.username}</span>
                <button onClick={() => reject(m.userId)} className="px-3 py-1.5 rounded-xl bg-[#EBE4FB] dark:bg-[#14100D] text-[#6B5A48] text-[11px] font-bold">{t('reject')}</button>
                <button onClick={() => approve(m.userId)} className="px-3 py-1.5 rounded-xl bg-[#7C3AED] text-white text-[11px] font-bold">{t('approve')}</button>
              </div>
            ))}
          </>
        )}

        {/* Administrateurs */}
        <SectionTitle icon={<ShieldCheck className="w-4 h-4" />} count={admins.length}>{t('sections.admins')}</SectionTitle>
        {admins.map((m) => <MemberRow key={m.userId} m={m} />)}

        {/* Membres */}
        <div className="flex items-center justify-between pe-3">
          <SectionTitle icon={<Users className="w-4 h-4" />} count={plainMembers.length}>{t('sections.members')}</SectionTitle>
          {isAdminPlus && addableUsers.length > 0 && (
            <button onClick={() => setShowAddMembers(true)} className="flex items-center gap-1 text-[#7C3AED] dark:text-[#B9A2F1] text-[11px] font-bold"><UserPlus className="w-4 h-4" /> {t('add')}</button>
          )}
        </div>
        {plainMembers.map((m) => <MemberRow key={m.userId} m={m} />)}
        {plainMembers.length === 0 && <p className="px-4 py-2 text-xs text-[#8A7A68]">{t('noPlainMembers')}</p>}

        {/* Bannis / Exclus (admin+) */}
        {isAdminPlus && banned.length > 0 && (
          <>
            <SectionTitle icon={<Ban className="w-4 h-4" />} count={banned.length}>{t('sections.banned')}</SectionTitle>
            {banned.map((m) => (
              <div key={m.userId} className="flex items-center gap-3 px-4 py-2.5">
                <img src={m.avatar ? optimizedImage(m.avatar, 80) : undefined} alt={m.username} className="w-10 h-10 rounded-full object-cover bg-[#EBE4FB] dark:bg-[#3A2F27] shrink-0 grayscale" referrerPolicy="no-referrer" />
                <span className="flex-1 min-w-0 text-sm font-bold text-[#6B5A48] truncate">{m.username}</span>
                <button onClick={() => unbanMember(m.userId)} className="px-3 py-1.5 rounded-xl bg-[#EBE4FB] dark:bg-[#14100D] text-[#7C3AED] text-[11px] font-bold">{t('unban')}</button>
              </div>
            ))}
          </>
        )}
        {isAdminPlus && removed.length > 0 && (
          <>
            <SectionTitle icon={<LogOut className="w-4 h-4" />} count={removed.length}>{t('sections.removed')}</SectionTitle>
            {removed.map((m) => (
              <div key={m.userId} className="flex items-center gap-3 px-4 py-2.5 opacity-70">
                <img src={m.avatar ? optimizedImage(m.avatar, 80) : undefined} alt={m.username} className="w-10 h-10 rounded-full object-cover bg-[#EBE4FB] dark:bg-[#3A2F27] shrink-0" referrerPolicy="no-referrer" />
                <span className="flex-1 min-w-0 text-sm font-bold text-[#6B5A48] truncate">{m.username}</span>
                {isAdminPlus && <button onClick={() => addMembers([m.userId])} className="px-3 py-1.5 rounded-xl bg-[#EBE4FB] dark:bg-[#14100D] text-[#7C3AED] text-[11px] font-bold">{t('reAdd')}</button>}
              </div>
            ))}
          </>
        )}

        {/* Zone dangereuse */}
        <div className="px-4 pt-6 pb-4">
          {isOwner ? (
            <button onClick={() => setConfirm({ title: t('danger.delete'), message: t('danger.deleteMessage'), danger: true, onYes: deleteGroup })} className="w-full flex items-center justify-center gap-2 py-3 rounded-xl bg-red-500/10 text-red-600 dark:text-red-400 text-sm font-bold"><Trash2 className="w-4 h-4" /> {t('danger.delete')}</button>
          ) : (
            <button onClick={() => setConfirm({ title: t('danger.leave'), message: t('danger.leaveMessage'), danger: true, onYes: leaveGroup })} className="w-full flex items-center justify-center gap-2 py-3 rounded-xl bg-red-500/10 text-red-600 dark:text-red-400 text-sm font-bold"><LogOut className="w-4 h-4" /> {t('danger.leave')}</button>
          )}
        </div>
      </div>

      {/* Feuille d'action sur un membre */}
      {memberSheet && (
        <div className="fixed inset-0 z-[10] bg-black/50 flex items-end" onClick={() => setMemberSheet(null)}>
          <div className="w-full bg-[#FAF8FD] dark:bg-[#1E1814] rounded-t-3xl p-4 animate-slide-up" onClick={(e) => e.stopPropagation()} style={{ paddingBottom: 'calc(1rem + env(safe-area-inset-bottom))' }}>
            <div className="flex items-center gap-3 pb-3 mb-2 border-b border-[#ECE7F3] dark:border-[#3A2F27]">
              <img src={memberSheet.avatar ? optimizedImage(memberSheet.avatar, 80) : undefined} alt="" className="w-11 h-11 rounded-full object-cover bg-[#EBE4FB] dark:bg-[#3A2F27]" referrerPolicy="no-referrer" />
              <div className="min-w-0">
                <div className="text-sm font-bold text-[#241A14] dark:text-[#F1E8DA] truncate">{memberSheet.username}</div>
                <div className="text-[11px] text-[#8A7A68]">{t(`roles.${memberSheet.role}`)}</div>
              </div>
            </div>
            {(() => {
              const m = memberSheet;
              const items: React.ReactNode[] = [];
              if (onOpenDiscussion && m.userId !== currentUser.id) {
                items.push(<SheetItem key="msg" icon={<MessageCircle className="w-4 h-4" />} label={t('sheet.message')} onClick={() => { setMemberSheet(null); onOpenDiscussion(m.userId); }} />);
              }
              if (m.userId === currentUser.id) {
                // Pas d'action sur soi-meme ici (Quitter est en bas).
              } else if (canActOn(m)) {
                // Promotions / retrogradations.
                if (isOwner && m.role !== 'admin') items.push(<SheetItem key="mkadmin" icon={<ShieldCheck className="w-4 h-4" />} label={t('sheet.makeAdmin')} onClick={() => setRole(m.userId, 'admin')} />);
                if (isOwner && m.role === 'admin') items.push(<SheetItem key="rmadmin" icon={<Shield className="w-4 h-4" />} label={t('sheet.removeAdmin')} onClick={() => setConfirm({ title: t('sheet.removeAdmin'), message: t('sheet.removeAdminMessage', { name: m.username }), onYes: () => setRole(m.userId, 'member') })} />);
                // Changer un role est reserve aux ADMINS (le serveur refuse a un
                // simple moderateur) : on ne propose donc ces actions qu'aux admins.
                if (isAdminPlus && m.role !== 'moderator' && m.role !== 'admin') items.push(<SheetItem key="mkmod" icon={<Shield className="w-4 h-4" />} label={t('sheet.makeMod')} onClick={() => setRole(m.userId, 'moderator')} />);
                if (isAdminPlus && m.role === 'moderator') items.push(<SheetItem key="rmmod" icon={<UserIcon className="w-4 h-4" />} label={t('sheet.removeMod')} onClick={() => setRole(m.userId, 'member')} />);
                if (isOwner) items.push(<SheetItem key="transfer" icon={<Crown className="w-4 h-4" />} label={t('sheet.transfer')} onClick={() => setConfirm({ title: t('sheet.transfer'), message: t('sheet.transferMessage', { name: m.username }), danger: true, onYes: () => setRole(m.userId, 'owner') })} />);
                items.push(<SheetItem key="remove" icon={<Trash2 className="w-4 h-4" />} label={t('sheet.remove')} danger onClick={() => setConfirm({ title: t('sheet.removeTitle'), message: t('sheet.removeMessage', { name: m.username }), danger: true, onYes: () => removeMember(m.userId) })} />);
                items.push(<SheetItem key="ban" icon={<Ban className="w-4 h-4" />} label={t('sheet.ban')} danger onClick={() => setConfirm({ title: t('sheet.banTitle'), message: t('sheet.banMessage', { name: m.username }), danger: true, onYes: () => banMember(m.userId) })} />);
              }
              return <div className="space-y-0.5">{items.length ? items : <p className="text-xs text-[#8A7A68] py-2 text-center">{t('sheet.none')}</p>}</div>;
            })()}
          </div>
        </div>
      )}

      {/* Ajout de membres */}
      {showAddMembers && (
        <AddMembersSheet users={addableUsers} onCancel={() => setShowAddMembers(false)} onConfirm={addMembers} />
      )}

      {/* Confirmation */}
      {confirm && (
        <div className="fixed inset-0 z-[20] bg-black/60 flex items-center justify-center p-5" onClick={() => setConfirm(null)}>
          <div className="w-full max-w-sm bg-[#FAF8FD] dark:bg-[#1E1814] rounded-2xl p-5 shadow-[0_4px_16px_rgba(124,58,237,0.12)]" onClick={(e) => e.stopPropagation()}>
            <h3 className="text-base font-serif font-bold text-[#7C3AED] dark:text-[#B9A2F1]">{confirm.title}</h3>
            <p className="text-sm text-[#6B5A48] dark:text-[#8A7A68] mt-2 leading-relaxed">{confirm.message}</p>
            <div className="flex gap-2 mt-4">
              <button onClick={() => setConfirm(null)} className="flex-1 py-2.5 rounded-xl bg-[#EBE4FB] dark:bg-[#14100D] text-[#6B5A48] dark:text-[#B8A992] text-xs font-bold">{t('cancel')}</button>
              <button onClick={() => { const fn = confirm.onYes; setConfirm(null); fn(); }} className={`flex-1 py-2.5 rounded-xl text-white text-xs font-bold ${confirm.danger ? 'bg-red-600 hover:bg-red-700' : 'bg-[#7C3AED] hover:bg-[#6A2FCF]'}`}>{t('confirm')}</button>
            </div>
          </div>
        </div>
      )}

      {toast && (
        <div className="fixed left-1/2 -translate-x-1/2 bottom-8 z-[30] bg-[#241A14] dark:bg-[#F1E8DA] text-[#FAF8FD] dark:text-[#14100D] text-xs font-bold px-4 py-2.5 rounded-full shadow-[0_4px_16px_rgba(124,58,237,0.12)]" style={{ marginBottom: 'env(safe-area-inset-bottom)' }}>{toast}</div>
      )}
    </div>,
    document.body,
  );
}

function SheetItem({ icon, label, onClick, danger }: { icon: React.ReactNode; label: string; onClick: () => void; danger?: boolean }) {
  return (
    <button onClick={onClick} className={`w-full flex items-center gap-3 px-3 py-3 rounded-xl hover:bg-[#F5F2FD] dark:hover:bg-white/5 transition text-start ${danger ? 'text-red-600 dark:text-red-400' : 'text-[#241A14] dark:text-gray-100'}`}>
      <span className="shrink-0">{icon}</span>
      <span className="text-sm font-bold">{label}</span>
    </button>
  );
}

function AddMembersSheet({ users, onCancel, onConfirm }: { users: User[]; onCancel: () => void; onConfirm: (ids: string[]) => void }) {
  const { t } = useTranslation('clubs');
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [q, setQ] = useState('');
  const filtered = users.filter((u) => u.username.toLowerCase().includes(q.toLowerCase()));
  const toggle = (id: string) => setSelected((p) => { const n = new Set(p); n.has(id) ? n.delete(id) : n.add(id); return n; });
  return (
    <div className="fixed inset-0 z-[15] bg-black/50 flex items-end" onClick={onCancel}>
      <div className="w-full bg-[#FAF8FD] dark:bg-[#1E1814] rounded-t-3xl flex flex-col max-h-[80vh]" onClick={(e) => e.stopPropagation()} style={{ paddingBottom: 'calc(0.5rem + env(safe-area-inset-bottom))' }}>
        <div className="p-4 pb-2 shrink-0">
          <h3 className="text-base font-serif font-bold text-[#7C3AED] dark:text-[#B9A2F1] mb-2">{t('addMembers.title')}</h3>
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder={t('addMembers.search')} className="w-full bg-[#F5F2FD] dark:bg-[#1E1814] border border-[#ECE7F3] dark:border-[#3A2F27] rounded-xl px-3 py-2 text-sm" />
        </div>
        <div className="flex-1 overflow-y-auto px-2">
          {filtered.map((u) => (
            <button key={u.id} onClick={() => toggle(u.id)} className="w-full flex items-center gap-3 px-2 py-2.5 rounded-xl hover:bg-[#F5F2FD] dark:hover:bg-white/5 text-start">
              <img src={u.avatar ? optimizedImage(u.avatar, 80) : undefined} alt={u.username} className="w-9 h-9 rounded-full object-cover bg-[#EBE4FB] dark:bg-[#3A2F27] shrink-0" referrerPolicy="no-referrer" />
              <span className="flex-1 text-sm font-bold text-[#241A14] dark:text-[#F1E8DA] truncate">{u.username}</span>
              <span className={`w-5 h-5 rounded-full border-2 flex items-center justify-center shrink-0 ${selected.has(u.id) ? 'bg-[#7C3AED] border-[#7C3AED]' : 'border-[#D7C9F7] dark:border-[#3A2F27]'}`}>{selected.has(u.id) && <Check className="w-3 h-3 text-white" />}</span>
            </button>
          ))}
          {filtered.length === 0 && <p className="text-xs text-[#8A7A68] text-center py-6">{t('addMembers.empty')}</p>}
        </div>
        <div className="p-3 flex gap-2 shrink-0 border-t border-[#ECE7F3] dark:border-[#3A2F27]">
          <button onClick={onCancel} className="flex-1 py-2.5 rounded-xl bg-[#EBE4FB] dark:bg-[#14100D] text-[#6B5A48] dark:text-[#B8A992] text-xs font-bold">{t('cancel')}</button>
          <button onClick={() => onConfirm(Array.from(selected))} disabled={!selected.size} className="flex-1 py-2.5 rounded-xl bg-[#7C3AED] text-white text-xs font-bold disabled:opacity-40">{t('addMembers.submit', { count: selected.size })}</button>
        </div>
      </div>
    </div>
  );
}
