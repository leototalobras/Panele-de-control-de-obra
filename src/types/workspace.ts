import type { Timestamp } from 'firebase/firestore';

export type UserRole = 'admin' | 'jefe_obra' | 'coordinador' | 'tecnico' | 'lector';
export type MemberStatus = 'active' | 'pending' | 'suspended';
export type ObraPriority = 'Baja' | 'Media' | 'Alta';
export type ObraPhase = '' | 'Excavación' | 'Fundación' | 'Cota 0' | 'Montaje';
export type DeptColor = '#22c55e' | '#f59e0b' | '#ef4444' | '#e5e7eb';

export interface DepartmentItem {
  name: string;
  color: DeptColor;
}

export interface MemberPublic {
  uid: string;
  displayName: string;
  photoURL?: string;
  role: UserRole;
  department: string;
  status: MemberStatus;
  inviteId?: string;
  lastSeenAt: Timestamp | null;
  createdAt: Timestamp | null;
  updatedAt: Timestamp | null;
}

export interface MemberPrivate {
  uid: string;
  email: string;
  updatedAt: Timestamp | null;
}

export interface TeamInvite {
  id: string;
  email: string;
  role: UserRole;
  department: string;
  status: 'pending' | 'accepted' | 'revoked';
  invitedBy: string;
  acceptedBy?: string;
  createdAt: Timestamp | null;
  acceptedAt?: Timestamp | null;
}

export interface BoardColumn {
  id: string;
  icon: string;
  name: string;
  color: string;
  order: number;
  wipLimit?: number;
  createdAt: Timestamp | null;
  updatedAt: Timestamp | null;
}

export interface ObraCard {
  id: string;
  colId: string;
  order: number;
  num: number;
  code: string;
  title: string;
  priority: ObraPriority;
  responsible: string;
  responsibleUid?: string;
  location: string;
  structure?: string;
  start?: string;
  end?: string;
  phase: ObraPhase;
  departments: DepartmentItem[];
  notes: string;
  commentCount: number;
  createdBy: string;
  createdAt: Timestamp | null;
  updatedAt: Timestamp | null;
}

export interface ObraComment {
  id: string;
  obraId: string;
  authorUid: string;
  authorName: string;
  authorRole: UserRole;
  text: string;
  createdAt: Timestamp | null;
}

export interface ChatChannel {
  id: string;
  name: string;
  description: string;
  createdBy: string;
  createdAt: Timestamp | null;
}

export interface ChatMessage {
  id: string;
  channelId: string;
  authorUid: string;
  authorName: string;
  authorRole: UserRole;
  text: string;
  obraRefId?: string;
  obraRefCode?: string;
  obraRefTitle?: string;
  createdAt: Timestamp | null;
  editedAt?: Timestamp | null;
}

export interface ActivityLog {
  id: string;
  actorUid: string;
  actorName: string;
  action: string;
  summary: string;
  obraId?: string;
  createdAt: Timestamp | null;
}

export interface RolePermissions {
  canManageColumns: boolean;
  canManageRoles: boolean;
  canCreateObra: boolean;
  canDeleteObra: boolean;
  canMoveObra: boolean;
  canEditCoreObra: boolean; // code, title, priority
  canEditAssignments: boolean; // responsible, location, structure, dates
  canEditFieldProgress: boolean; // phase, departments, notes
  canPostChat: boolean;
  canManageChannels: boolean;
  canModerateChat: boolean;
  canImportExport: boolean;
}

export const ROLE_META: Record<UserRole, { label: string; shortLabel: string; description: string; badgeClass: string }> = {
  admin: {
    label: 'Administrador General',
    shortLabel: 'Admin',
    description: 'Control total del tablero, estados, obras, canales de chat, invitaciones y roles del equipo.',
    badgeClass: 'bg-slate-900 text-amber-300 border-slate-800',
  },
  jefe_obra: {
    label: 'Jefe de Obra',
    shortLabel: 'Jefe Obra',
    description: 'Crea y edita obras completas, mueve estados, crea canales y coordina al equipo en tiempo real.',
    badgeClass: 'bg-amber-50 text-amber-800 border-amber-200',
  },
  coordinador: {
    label: 'Coordinador de Área',
    shortLabel: 'Coordinador',
    description: 'Crea obras, asigna responsables y fechas, mueve tarjetas entre estados y actualiza áreas.',
    badgeClass: 'bg-sky-50 text-sky-800 border-sky-200',
  },
  tecnico: {
    label: 'Técnico / Campo',
    shortLabel: 'Técnico',
    description: 'Actualiza fases constructivas, semáforos de áreas, notas de campo y participa en el chat.',
    badgeClass: 'bg-emerald-50 text-emerald-800 border-emerald-200',
  },
  lector: {
    label: 'Observador (Solo Lectura)',
    shortLabel: 'Lector',
    description: 'Visualiza el tablero, avances por área y mensajes de equipo sin permisos de modificación.',
    badgeClass: 'bg-slate-100 text-slate-600 border-slate-200',
  },
};

export function getPermissions(role?: UserRole | null): RolePermissions {
  switch (role) {
    case 'admin':
      return {
        canManageColumns: true,
        canManageRoles: true,
        canCreateObra: true,
        canDeleteObra: true,
        canMoveObra: true,
        canEditCoreObra: true,
        canEditAssignments: true,
        canEditFieldProgress: true,
        canPostChat: true,
        canManageChannels: true,
        canModerateChat: true,
        canImportExport: true,
      };
    case 'jefe_obra':
      return {
        canManageColumns: false,
        canManageRoles: false,
        canCreateObra: true,
        canDeleteObra: false,
        canMoveObra: true,
        canEditCoreObra: true,
        canEditAssignments: true,
        canEditFieldProgress: true,
        canPostChat: true,
        canManageChannels: true,
        canModerateChat: false,
        canImportExport: true,
      };
    case 'coordinador':
      return {
        canManageColumns: false,
        canManageRoles: false,
        canCreateObra: true,
        canDeleteObra: false,
        canMoveObra: true,
        canEditCoreObra: false,
        canEditAssignments: true,
        canEditFieldProgress: true,
        canPostChat: true,
        canManageChannels: false,
        canModerateChat: false,
        canImportExport: false,
      };
    case 'tecnico':
      return {
        canManageColumns: false,
        canManageRoles: false,
        canCreateObra: false,
        canDeleteObra: false,
        canMoveObra: false,
        canEditCoreObra: false,
        canEditAssignments: false,
        canEditFieldProgress: true,
        canPostChat: true,
        canManageChannels: false,
        canModerateChat: false,
        canImportExport: false,
      };
    case 'lector':
    default:
      return {
        canManageColumns: false,
        canManageRoles: false,
        canCreateObra: false,
        canDeleteObra: false,
        canMoveObra: false,
        canEditCoreObra: false,
        canEditAssignments: false,
        canEditFieldProgress: false,
        canPostChat: false,
        canManageChannels: false,
        canModerateChat: false,
        canImportExport: false,
      };
  }
}

export const DEPT_COLOR_INFO: Record<DeptColor, { label: string; dotClass: string; textClass: string }> = {
  '#22c55e': { label: 'Completado', dotClass: 'bg-emerald-500', textClass: 'text-emerald-700' },
  '#f59e0b': { label: 'En proceso', dotClass: 'bg-amber-500', textClass: 'text-amber-700' },
  '#ef4444': { label: 'Bloqueado', dotClass: 'bg-rose-500', textClass: 'text-rose-700' },
  '#e5e7eb': { label: 'Pendiente', dotClass: 'bg-slate-300', textClass: 'text-slate-600' },
};

export const DEPT_COLORS_ORDER: DeptColor[] = ['#22c55e', '#f59e0b', '#ef4444', '#e5e7eb'];
export const PRIORIDADES: ObraPriority[] = ['Baja', 'Media', 'Alta'];
export const FASES: Exclude<ObraPhase, ''>[] = ['Excavación', 'Fundación', 'Cota 0', 'Montaje'];

export const VALID_ID_REGEX = /^[a-zA-Z0-9_-]+$/;

export function sanitizeId(raw?: string): string {
  const cleaned = (raw ?? '').replace(/[^a-zA-Z0-9_-]/g, '');
  if (cleaned.length >= 1 && cleaned.length <= 128) return cleaned;
  return `${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
}

export function clampStr(val: string | undefined | null, maxLen: number): string {
  return String(val ?? '').trim().slice(0, maxLen);
}
