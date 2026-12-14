import { useEffect, useMemo, useState } from 'react';
import {
  collection,
  limit,
  onSnapshot,
  orderBy,
  query,
} from 'firebase/firestore';
import {
  Kanban,
  LogOut,
  Menu,
  MessageSquare,
  PanelRightClose,
  PanelRightOpen,
  ShieldCheck,
  Table2,
  X,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import {
  ROLE_META,
  type ActivityLog,
  type BoardColumn,
  type ChatChannel,
  type MemberPublic,
  type ObraCard,
  type TeamInvite,
} from '../types/workspace';
import { KanbanBoard } from './KanbanBoard';
import { ObraDetailDrawer } from './ObraDetailDrawer';
import { ObraTableView } from './ObraTableView';
import { RoleManagementView } from './RoleManagementView';
import { TeamChatPanel } from './TeamChatPanel';

type WorkspaceTab = 'kanban' | 'tabla' | 'chat' | 'roles';

function isRecentlyOnline(member: MemberPublic): boolean {
  if (member.status !== 'active' || !member.lastSeenAt?.toMillis) return false;
  return Date.now() - member.lastSeenAt.toMillis() < 5 * 60 * 1000;
}

export function WorkspaceShell() {
  const { authReady, firebaseUser, member, permissions, signOut } = useAuth();

  const [activeTab, setActiveTab] = useState<WorkspaceTab>('kanban');
  const [chatDrawerOpen, setChatDrawerOpen] = useState(true);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [selectedObraId, setSelectedObraId] = useState<string | null>(null);

  const [columns, setColumns] = useState<BoardColumn[]>([]);
  const [obras, setObras] = useState<ObraCard[]>([]);
  const [members, setMembers] = useState<MemberPublic[]>([]);
  const [channels, setChannels] = useState<ChatChannel[]>([]);
  const [activityLogs, setActivityLogs] = useState<ActivityLog[]>([]);
  const [invites, setInvites] = useState<TeamInvite[]>([]);

  const isActive = authReady && !!firebaseUser && member?.status === 'active';

  useEffect(() => {
    if (!isActive) return;
    const q = query(collection(db, 'boardColumns'), orderBy('order', 'asc'), limit(30));
    return onSnapshot(
      q,
      (snap) => setColumns(snap.docs.map((d) => d.data() as BoardColumn)),
      (err) => handleFirestoreError(err, OperationType.LIST, 'boardColumns')
    );
  }, [isActive]);

  useEffect(() => {
    if (!isActive) return;
    const q = query(collection(db, 'obras'), orderBy('order', 'asc'), limit(300));
    return onSnapshot(
      q,
      (snap) => setObras(snap.docs.map((d) => d.data() as ObraCard)),
      (err) => handleFirestoreError(err, OperationType.LIST, 'obras')
    );
  }, [isActive]);

  useEffect(() => {
    if (!isActive) return;
    const q = query(collection(db, 'members'), limit(100));
    return onSnapshot(
      q,
      (snap) => setMembers(snap.docs.map((d) => d.data() as MemberPublic)),
      (err) => handleFirestoreError(err, OperationType.LIST, 'members')
    );
  }, [isActive]);

  useEffect(() => {
    if (!isActive) return;
    const q = query(collection(db, 'channels'), orderBy('name', 'asc'), limit(30));
    return onSnapshot(
      q,
      (snap) => setChannels(snap.docs.map((d) => d.data() as ChatChannel)),
      (err) => handleFirestoreError(err, OperationType.LIST, 'channels')
    );
  }, [isActive]);

  useEffect(() => {
    if (!isActive) return;
    const q = query(collection(db, 'activityLogs'), orderBy('createdAt', 'desc'), limit(40));
    return onSnapshot(
      q,
      (snap) => setActivityLogs(snap.docs.map((d) => d.data() as ActivityLog)),
      (err) => handleFirestoreError(err, OperationType.LIST, 'activityLogs')
    );
  }, [isActive]);

  useEffect(() => {
    if (!isActive || !permissions.canManageRoles) {
      setInvites([]);
      return;
    }
    const q = query(collection(db, 'invites'), orderBy('createdAt', 'desc'), limit(50));
    return onSnapshot(
      q,
      (snap) => setInvites(snap.docs.map((d) => d.data() as TeamInvite)),
      (err) => handleFirestoreError(err, OperationType.LIST, 'invites')
    );
  }, [isActive, permissions.canManageRoles]);

  const selectedObra = useMemo(
    () => obras.find((o) => o.id === selectedObraId) || null,
    [obras, selectedObraId]
  );

  const onlineMembers = useMemo(
    () => members.filter((m) => isRecentlyOnline(m)),
    [members]
  );

  const pendingCount = useMemo(
    () => members.filter((m) => m.status === 'pending').length,
    [members]
  );

  if (!member) return null;

  const roleMeta = ROLE_META[member.role];

  const navItems: { id: WorkspaceTab; label: string; icon: typeof Kanban; badge?: number }[] = [
    { id: 'kanban', label: 'Tablero Kanban', icon: Kanban },
    { id: 'tabla', label: 'Matriz de Obras', icon: Table2 },
    { id: 'chat', label: 'Chat de Equipo', icon: MessageSquare },
    {
      id: 'roles',
      label: 'Equipo y Roles',
      icon: ShieldCheck,
      badge: permissions.canManageRoles && pendingCount > 0 ? pendingCount : undefined,
    },
  ];

  const tabTitles: Record<WorkspaceTab, string> = {
    kanban: 'Tablero Operativo',
    tabla: 'Matriz de Obras',
    chat: 'Comunicación en Tiempo Real',
    roles: 'Equipo, Roles y Auditoría',
  };

  return (
    <div className="h-screen flex flex-col bg-[#f4f6f8] overflow-hidden">
      {/* 3-Zone Top Header */}
      <header className="h-14 bg-white border-b border-slate-200 px-4 md:px-6 flex items-center justify-between gap-8 shrink-0 z-30">
        <div className="flex items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={() => setMobileMenuOpen((v) => !v)}
            className="lg:hidden p-1.5 rounded-lg text-slate-600 hover:bg-slate-100 cursor-pointer"
            aria-label="Abrir navegación"
          >
            {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
          <img
            src="/assets/aistudio/TOTAL_OBRAS_d6b2a56c.png"
            alt="TOTAL OBRAS"
            referrerPolicy="no-referrer"
            className="h-9 w-auto object-contain shrink-0 select-none"
          />
        </div>

        <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-600">
          {navItems.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setActiveTab(item.id)}
              className={`whitespace-nowrap shrink-0 py-1 border-b-2 transition-colors cursor-pointer ${
                activeTab === item.id
                  ? 'border-amber-500 text-slate-900 font-semibold'
                  : 'border-transparent hover:text-slate-900'
              }`}
            >
              {item.label}
              {item.badge ? ` (${item.badge})` : ''}
            </button>
          ))}
        </nav>

        <div className="flex items-center gap-3 shrink-0">
          {activeTab !== 'chat' && (
            <button
              type="button"
              onClick={() => setChatDrawerOpen((v) => !v)}
              className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              {chatDrawerOpen ? (
                <PanelRightClose className="w-3.5 h-3.5 text-amber-400" />
              ) : (
                <PanelRightOpen className="w-3.5 h-3.5 text-amber-400" />
              )}
              <span>Chat en vivo</span>
            </button>
          )}
        </div>
      </header>

      <div className="flex-1 flex min-h-0 relative">
        {/* Left Navigation Rail (240px) */}
        <aside
          className={`${
            mobileMenuOpen ? 'fixed inset-y-14 left-0 z-40 flex' : 'hidden'
          } lg:static lg:flex w-60 bg-white border-r border-slate-200 flex-col justify-between shrink-0`}
        >
          <div className="p-4 space-y-6 overflow-y-auto">
            <div>
              <div className="text-xs font-semibold text-slate-400 mb-2 px-2">Espacio de trabajo</div>
              <div className="space-y-1">
                {navItems.map((item) => {
                  const Icon = item.icon;
                  const active = activeTab === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => {
                        setActiveTab(item.id);
                        setMobileMenuOpen(false);
                      }}
                      className={`w-full flex items-center justify-between gap-2.5 px-3 py-2 rounded-lg text-sm transition-colors cursor-pointer ${
                        active
                          ? 'bg-amber-50 text-slate-900 font-bold'
                          : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900 font-medium'
                      }`}
                    >
                      <span className="flex items-center gap-2.5 truncate">
                        <Icon className={`w-4 h-4 shrink-0 ${active ? 'text-amber-600' : 'text-slate-400'}`} />
                        <span className="truncate">{item.label}</span>
                      </span>
                      {item.badge !== undefined && (
                        <span className="text-xs font-mono font-bold text-amber-700">{item.badge}</span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Online Team Members */}
            <div>
              <div className="text-xs font-semibold text-slate-400 mb-2 px-2">
                Equipo conectado ({onlineMembers.length})
              </div>
              <div className="space-y-1.5 px-2">
                {onlineMembers.length === 0 ? (
                  <p className="text-xs text-slate-400">Solo tú en línea</p>
                ) : (
                  onlineMembers.slice(0, 8).map((m) => (
                    <div key={m.uid} className="flex items-center justify-between gap-2 text-xs">
                      <span className="font-medium text-slate-700 truncate">{m.displayName}</span>
                      <span className="text-[11px] text-slate-400 shrink-0">
                        {ROLE_META[m.role]?.shortLabel}
                      </span>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>

          {/* Current User Profile Footer */}
          <div className="p-4 border-t border-slate-200 bg-slate-50/60">
            <div className="text-xs font-bold text-slate-900 truncate">{member.displayName}</div>
            <div className="text-[11px] text-slate-500 mt-0.5 truncate">
              {roleMeta.label} · {member.department}
            </div>
            <button
              type="button"
              onClick={signOut}
              className="mt-3 w-full inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 text-xs font-semibold text-slate-700 transition-colors cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
              Cerrar sesión
            </button>
          </div>
        </aside>

        {/* Main Viewport */}
        <main className="flex-1 min-w-0 flex flex-col overflow-hidden">
          <div className="sr-only">{tabTitles[activeTab]}</div>

          <div className="flex-1 min-h-0 overflow-y-auto">
            {activeTab === 'kanban' && (
              <KanbanBoard
                columns={columns}
                obras={obras}
                onSelectObra={(o) => setSelectedObraId(o.id)}
              />
            )}

            {activeTab === 'tabla' && (
              <ObraTableView
                obras={obras}
                columns={columns}
                onSelectObra={(o) => setSelectedObraId(o.id)}
              />
            )}

            {activeTab === 'chat' && (
              <div className="h-full">
                <TeamChatPanel
                  channels={channels}
                  obras={obras}
                  onOpenObraById={(id) => setSelectedObraId(id)}
                />
              </div>
            )}

            {activeTab === 'roles' && (
              <RoleManagementView
                members={members}
                invites={invites}
                activityLogs={activityLogs}
              />
            )}
          </div>
        </main>

        {/* Collapsible Live Team Chat Side Drawer */}
        {activeTab !== 'chat' && chatDrawerOpen && (
          <aside className="hidden xl:flex w-[340px] shrink-0 border-l border-slate-200 bg-white flex-col h-full">
            <TeamChatPanel
              compact
              channels={channels}
              obras={obras}
              onOpenObraById={(id) => setSelectedObraId(id)}
              onCloseDrawer={() => setChatDrawerOpen(false)}
            />
          </aside>
        )}
      </div>

      {/* Detail Drawer for Selected Obra */}
      {selectedObra && (
        <ObraDetailDrawer
          obra={selectedObra}
          columns={columns}
          members={members}
          onClose={() => setSelectedObraId(null)}
        />
      )}
    </div>
  );
}
