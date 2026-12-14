import React, { useState } from 'react';
import {
  CheckCircle2,
  Clock,
  MailPlus,
  Shield,
  Trash2,
  UserCheck,
  UserX,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { DEPARTAMENTOS_EQUIPO } from '../data/seedObras';
import {
  createTeamInvite,
  revokeTeamInvite,
  updateMemberRBAC,
} from '../lib/workspaceActions';
import {
  ROLE_META,
  type ActivityLog,
  type MemberPublic,
  type MemberStatus,
  type TeamInvite,
  type UserRole,
} from '../types/workspace';

interface Props {
  members: MemberPublic[];
  invites: TeamInvite[];
  activityLogs: ActivityLog[];
}

const ALL_ROLES: UserRole[] = ['admin', 'jefe_obra', 'coordinador', 'tecnico', 'lector'];

const MATRIX_ROWS: { label: string; perms: Record<UserRole, boolean> }[] = [
  {
    label: 'Gestionar columnas y estados del tablero',
    perms: { admin: true, jefe_obra: false, coordinador: false, tecnico: false, lector: false },
  },
  {
    label: 'Administrar roles, equipo e invitaciones',
    perms: { admin: true, jefe_obra: false, coordinador: false, tecnico: false, lector: false },
  },
  {
    label: 'Eliminar obras y moderar mensajes',
    perms: { admin: true, jefe_obra: false, coordinador: false, tecnico: false, lector: false },
  },
  {
    label: 'Crear obras y editar título, código y prioridad',
    perms: { admin: true, jefe_obra: true, coordinador: false, tecnico: false, lector: false },
  },
  {
    label: 'Crear obras y mover tarjetas entre columnas',
    perms: { admin: true, jefe_obra: true, coordinador: true, tecnico: false, lector: false },
  },
  {
    label: 'Asignar responsables, ubicación y fechas',
    perms: { admin: true, jefe_obra: true, coordinador: true, tecnico: false, lector: false },
  },
  {
    label: 'Actualizar fases constructivas, semáforos y notas',
    perms: { admin: true, jefe_obra: true, coordinador: true, tecnico: true, lector: false },
  },
  {
    label: 'Enviar mensajes en chat y comentar obras',
    perms: { admin: true, jefe_obra: true, coordinador: true, tecnico: true, lector: false },
  },
  {
    label: 'Visualizar tablero, matriz y conversaciones',
    perms: { admin: true, jefe_obra: true, coordinador: true, tecnico: true, lector: true },
  },
];

function formatDate(ts: { toDate?: () => Date } | null | undefined): string {
  if (!ts || typeof ts.toDate !== 'function') return '—';
  return ts.toDate().toLocaleString('es-AR', {
    day: '2-digit',
    month: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function RoleManagementView({ members, invites, activityLogs }: Props) {
  const { member: currentMember, permissions } = useAuth();
  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteRole, setInviteRole] = useState<UserRole>('coordinador');
  const [inviteDept, setInviteDept] = useState<string>('INGENIERÍA');
  const [submittingInvite, setSubmittingInvite] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);

  const pendingMembers = members.filter((m) => m.status === 'pending');
  const activeOrSuspended = members.filter((m) => m.status !== 'pending');

  const handleCreateInvite = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentMember || !permissions.canManageRoles) return;
    const clean = inviteEmail.trim().toLowerCase();
    if (!clean || !clean.includes('@')) {
      setFeedback('Ingresa un correo electrónico válido.');
      return;
    }
    setSubmittingInvite(true);
    setFeedback(null);
    try {
      await createTeamInvite(currentMember, clean, inviteRole, inviteDept);
      setInviteEmail('');
      setFeedback(`Invitación enviada y pre-autorizada para ${clean}.`);
    } finally {
      setSubmittingInvite(false);
    }
  };

  const handleMemberChange = async (
    target: MemberPublic,
    role: UserRole,
    department: string,
    status: MemberStatus
  ) => {
    if (!currentMember || !permissions.canManageRoles) return;
    await updateMemberRBAC(currentMember, target, { role, department, status });
  };

  return (
    <div className="p-6 max-w-7xl mx-auto space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-slate-900">Equipo, Roles y Auditoría</h2>
          <p className="text-sm text-slate-600 mt-0.5">
            Control de acceso basado en roles (RBAC) validado en servidor y registro de actividad del equipo.
          </p>
        </div>
        <div className="flex items-center gap-3 text-xs text-slate-500 tabular-nums">
          <span>{members.filter((m) => m.status === 'active').length} activos</span>
          <span aria-hidden="true">·</span>
          <span>{pendingMembers.length} pendientes</span>
          <span aria-hidden="true">·</span>
          <span>{invites.filter((i) => i.status === 'pending').length} invitaciones abiertas</span>
        </div>
      </div>

      {/* Solicitudes pendientes de aprobación */}
      {permissions.canManageRoles && pendingMembers.length > 0 && (
        <section className="bg-amber-50/70 border border-amber-200 rounded-xl p-5">
          <div className="flex items-center gap-2 text-amber-900 font-bold text-sm mb-3">
            <Clock className="w-4 h-4" />
            <span>Solicitudes de ingreso pendientes ({pendingMembers.length})</span>
          </div>
          <div className="divide-y divide-amber-200/70 bg-white border border-amber-200 rounded-lg">
            {pendingMembers.map((m) => (
              <div
                key={m.uid}
                className="p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
              >
                <div>
                  <div className="text-sm font-bold text-slate-900">{m.displayName}</div>
                  <div className="text-xs text-slate-500 font-mono">UID: {m.uid}</div>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => handleMemberChange(m, 'tecnico', m.department, 'active')}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold cursor-pointer whitespace-nowrap"
                  >
                    <UserCheck className="w-3.5 h-3.5" />
                    Aprobar como Técnico
                  </button>
                  <button
                    type="button"
                    onClick={() => handleMemberChange(m, 'coordinador', m.department, 'active')}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold cursor-pointer whitespace-nowrap"
                  >
                    <UserCheck className="w-3.5 h-3.5" />
                    Aprobar como Coordinador
                  </button>
                  <button
                    type="button"
                    onClick={() => handleMemberChange(m, 'lector', m.department, 'suspended')}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-rose-200 text-rose-700 hover:bg-rose-50 text-xs font-semibold cursor-pointer whitespace-nowrap"
                  >
                    <UserX className="w-3.5 h-3.5" />
                    Rechazar
                  </button>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Directorio de Miembros */}
        <section className="lg:col-span-8 bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Shield className="w-4 h-4 text-slate-600" />
              <h3 className="text-sm font-bold text-slate-900">Directorio del Equipo</h3>
            </div>
            {!permissions.canManageRoles && (
              <span className="text-xs text-slate-500">Solo lectura (requiere rol Admin)</span>
            )}
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-semibold text-slate-500">
                  <th className="py-2.5 px-4">Miembro</th>
                  <th className="py-2.5 px-3">Rol</th>
                  <th className="py-2.5 px-3">Área</th>
                  <th className="py-2.5 px-3">Estado</th>
                  <th className="py-2.5 px-4 text-right">Última actividad</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {activeOrSuspended.map((m) => {
                  const isSelf = m.uid === currentMember?.uid;
                  const meta = ROLE_META[m.role];
                  return (
                    <tr key={m.uid} className="hover:bg-slate-50/70">
                      <td className="py-3 px-4">
                        <div className="flex items-center gap-2.5">
                          <div className="w-8 h-8 rounded-lg bg-slate-100 border border-slate-200 flex items-center justify-center text-xs font-bold text-slate-700 shrink-0">
                            {m.displayName.slice(0, 2).toUpperCase()}
                          </div>
                          <div className="min-w-0">
                            <div className="font-semibold text-slate-900 truncate">
                              {m.displayName} {isSelf && <span className="text-xs text-amber-700 font-normal">(Tú)</span>}
                            </div>
                            <div className="text-xs text-slate-500 font-mono truncate">{m.uid.slice(0, 10)}</div>
                          </div>
                        </div>
                      </td>

                      <td className="py-3 px-3">
                        {permissions.canManageRoles && !isSelf ? (
                          <select
                            value={m.role}
                            onChange={(e) =>
                              handleMemberChange(
                                m,
                                e.target.value as UserRole,
                                m.department,
                                m.status
                              )
                            }
                            className="text-xs font-medium border border-slate-200 rounded-lg px-2 py-1.5 bg-white text-slate-800 focus:outline-none focus:border-amber-500"
                          >
                            {ALL_ROLES.map((r) => (
                              <option key={r} value={r}>
                                {ROLE_META[r].label}
                              </option>
                            ))}
                          </select>
                        ) : (
                          <span className={`inline-block text-xs font-semibold px-2 py-0.5 rounded border ${meta.badgeClass}`}>
                            {meta.shortLabel}
                          </span>
                        )}
                      </td>

                      <td className="py-3 px-3">
                        {permissions.canManageRoles ? (
                          <select
                            value={m.department}
                            onChange={(e) =>
                              handleMemberChange(m, m.role, e.target.value, m.status)
                            }
                            className="text-xs border border-slate-200 rounded-lg px-2 py-1.5 bg-white text-slate-700 focus:outline-none focus:border-amber-500"
                          >
                            {DEPARTAMENTOS_EQUIPO.map((d) => (
                              <option key={d} value={d}>
                                {d}
                              </option>
                            ))}
                          </select>
                        ) : (
                          <span className="text-xs text-slate-700">{m.department}</span>
                        )}
                      </td>

                      <td className="py-3 px-3">
                        {permissions.canManageRoles && !isSelf ? (
                          <select
                            value={m.status}
                            onChange={(e) =>
                              handleMemberChange(
                                m,
                                m.role,
                                m.department,
                                e.target.value as MemberStatus
                              )
                            }
                            className="text-xs border border-slate-200 rounded-lg px-2 py-1.5 bg-white text-slate-700 focus:outline-none focus:border-amber-500"
                          >
                            <option value="active">Activo</option>
                            <option value="pending">Pendiente</option>
                            <option value="suspended">Suspendido</option>
                          </select>
                        ) : (
                          <span
                            className={`text-xs font-semibold ${
                              m.status === 'active' ? 'text-emerald-700' : 'text-rose-700'
                            }`}
                          >
                            {m.status === 'active' ? 'Activo' : 'Suspendido'}
                          </span>
                        )}
                      </td>

                      <td className="py-3 px-4 text-right text-xs text-slate-500 font-mono tabular-nums">
                        {formatDate(m.lastSeenAt)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>

        {/* Invitaciones pre-autorizadas */}
        <section className="lg:col-span-4 bg-white border border-slate-200 rounded-xl p-5 flex flex-col gap-4">
          <div className="flex items-center gap-2">
            <MailPlus className="w-4 h-4 text-amber-600" />
            <h3 className="text-sm font-bold text-slate-900">Invitar por correo</h3>
          </div>

          {permissions.canManageRoles ? (
            <form onSubmit={handleCreateInvite} className="space-y-3">
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  Correo Google del integrante
                </label>
                <input
                  type="email"
                  required
                  value={inviteEmail}
                  onChange={(e) => setInviteEmail(e.target.value)}
                  placeholder="nombre@empresa.com"
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-amber-500"
                />
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">Rol</label>
                  <select
                    value={inviteRole}
                    onChange={(e) => setInviteRole(e.target.value as UserRole)}
                    className="w-full px-2.5 py-2 text-xs border border-slate-200 rounded-lg bg-white"
                  >
                    {ALL_ROLES.map((r) => (
                      <option key={r} value={r}>
                        {ROLE_META[r].shortLabel}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">Área</label>
                  <select
                    value={inviteDept}
                    onChange={(e) => setInviteDept(e.target.value)}
                    className="w-full px-2.5 py-2 text-xs border border-slate-200 rounded-lg bg-white"
                  >
                    {DEPARTAMENTOS_EQUIPO.map((d) => (
                      <option key={d} value={d}>
                        {d}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {feedback && (
                <div className="text-xs text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-lg px-3 py-2">
                  {feedback}
                </div>
              )}

              <button
                type="submit"
                disabled={submittingInvite}
                className="w-full px-4 py-2 rounded-lg bg-amber-500 hover:bg-amber-600 disabled:opacity-60 text-slate-950 font-bold text-xs transition-colors cursor-pointer"
              >
                {submittingInvite ? 'Creando invitación...' : 'Pre-autorizar acceso'}
              </button>
            </form>
          ) : (
            <p className="text-xs text-slate-500">
              Solo los administradores pueden emitir invitaciones pre-autorizadas.
            </p>
          )}

          <div className="pt-3 border-t border-slate-100 space-y-2 max-h-60 overflow-y-auto">
            <div className="text-xs font-semibold text-slate-500">Invitaciones recientes</div>
            {invites.length === 0 ? (
              <p className="text-xs text-slate-400">No hay invitaciones registradas.</p>
            ) : (
              invites.map((inv) => (
                <div
                  key={inv.id}
                  className="flex items-center justify-between gap-2 p-2.5 rounded-lg bg-slate-50 border border-slate-200/70"
                >
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-slate-800 truncate">{inv.email}</div>
                    <div className="text-[11px] text-slate-500">
                      {ROLE_META[inv.role]?.shortLabel} · {inv.department} ·{' '}
                      <span className={inv.status === 'accepted' ? 'text-emerald-700 font-semibold' : 'text-amber-700 font-semibold'}>
                        {inv.status === 'accepted' ? 'Aceptada' : inv.status === 'pending' ? 'Pendiente' : 'Revocada'}
                      </span>
                    </div>
                  </div>
                  {permissions.canManageRoles && (
                    <button
                      type="button"
                      onClick={() => revokeTeamInvite(inv.id)}
                      title="Eliminar invitación"
                      className="p-1.5 text-slate-400 hover:text-rose-600 cursor-pointer shrink-0"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              ))
            )}
          </div>
        </section>
      </div>

      {/* Matriz de Permisos + Auditoría */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <section className="lg:col-span-7 bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200">
            <h3 className="text-sm font-bold text-slate-900">Matriz de Capacidades por Rol</h3>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-slate-600 font-semibold">
                  <th className="py-2.5 px-4">Capacidad operativa</th>
                  {ALL_ROLES.map((r) => (
                    <th key={r} className="py-2.5 px-2 text-center whitespace-nowrap">
                      {ROLE_META[r].shortLabel}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {MATRIX_ROWS.map((row) => (
                  <tr key={row.label} className="hover:bg-slate-50/60">
                    <td className="py-2.5 px-4 text-slate-700 font-medium">{row.label}</td>
                    {ALL_ROLES.map((r) => (
                      <td key={r} className="py-2.5 px-2 text-center">
                        {row.perms[r] ? (
                          <CheckCircle2 className="w-4 h-4 text-emerald-600 mx-auto" />
                        ) : (
                          <span className="text-slate-300">—</span>
                        )}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        <section className="lg:col-span-5 bg-white border border-slate-200 rounded-xl overflow-hidden flex flex-col">
          <div className="px-5 py-4 border-b border-slate-200">
            <h3 className="text-sm font-bold text-slate-900">Registro de Actividad</h3>
          </div>
          <div className="divide-y divide-slate-100 max-h-80 overflow-y-auto">
            {activityLogs.length === 0 ? (
              <div className="p-6 text-xs text-slate-400 text-center">
                Aún no hay eventos registrados.
              </div>
            ) : (
              activityLogs.map((log) => (
                <div key={log.id} className="px-4 py-3 text-xs">
                  <div className="flex items-center justify-between gap-2 text-slate-500">
                    <span className="font-semibold text-slate-800">{log.actorName}</span>
                    <span className="font-mono tabular-nums">{formatDate(log.createdAt)}</span>
                  </div>
                  <p className="mt-0.5 text-slate-600">{log.summary}</p>
                </div>
              ))
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
