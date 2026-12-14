import {
  collection,
  deleteDoc,
  doc,
  serverTimestamp,
  setDoc,
  updateDoc,
  writeBatch,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from './firebase';
import {
  DEFAULT_CHANNELS,
  DEFAULT_COLUMNS,
  DEPTS_INICIALES,
  OBRAS_PENDIENTES_V1,
} from '../data/seedObras';
import {
  clampStr,
  sanitizeId,
  type BoardColumn,
  type DepartmentItem,
  type MemberPublic,
  type MemberStatus,
  type ObraCard,
  type ObraPhase,
  type ObraPriority,
  type UserRole,
} from '../types/workspace';

function makeId(prefix = 'id'): string {
  return sanitizeId(`${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`);
}

async function logActivity(
  actor: MemberPublic,
  action: string,
  summary: string,
  obraId?: string
) {
  const id = makeId('log');
  try {
    await setDoc(doc(db, 'activityLogs', id), {
      id,
      actorUid: actor.uid,
      actorName: clampStr(actor.displayName, 80),
      action: clampStr(action, 60),
      summary: clampStr(summary, 240),
      ...(obraId ? { obraId: clampStr(obraId, 128) } : {}),
      createdAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `activityLogs/${id}`);
  }
}

export async function initializeWorkspaceStructure(
  actor: MemberPublic,
  includeV1Obras: boolean
) {
  // 1. Create columns & channels first
  const batch1 = writeBatch(db);
  for (const col of DEFAULT_COLUMNS) {
    batch1.set(doc(db, 'boardColumns', col.id), {
      id: col.id,
      icon: col.icon,
      name: col.name,
      color: col.color,
      order: col.order,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  }
  for (const ch of DEFAULT_CHANNELS) {
    batch1.set(doc(db, 'channels', ch.id), {
      id: ch.id,
      name: ch.name,
      description: ch.description,
      createdBy: actor.uid,
      createdAt: serverTimestamp(),
    });
  }
  try {
    await batch1.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, 'boardColumns+channels');
  }

  if (includeV1Obras) {
    await importV1ObrasBatch(actor, 'col_pendientes', []);
  }

  await logActivity(
    actor,
    'workspace_init',
    includeV1Obras
      ? 'Inicializó el tablero con columnas base, canales de chat y las 79 obras de V1.'
      : 'Inicializó las columnas base y los canales de chat del equipo.'
  );
}

export type ImportObraInput = [string, string] | { code: string; title: string; notes?: string };

export async function importObrasListBatch(
  actor: MemberPublic,
  targetColId: string,
  items: ImportObraInput[],
  existingCodes: string[],
  sourceLabel = 'lote de obras',
  existingTitles: string[] = []
): Promise<{ created: number; skipped: number }> {
  const existingCodeSet = new Set(existingCodes.map((c) => c.trim().toUpperCase()));
  const existingTitleSet = new Set(existingTitles.map((t) => t.trim().toUpperCase()).filter(Boolean));
  const seenInBatch = new Set<string>();
  const toCreate: { code: string; title: string; notes: string }[] = [];
  let skipped = 0;

  for (const item of items) {
    const rawCode = Array.isArray(item) ? item[0] : item.code;
    const rawTitle = Array.isArray(item) ? item[1] : item.title;
    const rawNotes = Array.isArray(item) ? '' : item.notes || '';
    const code = clampStr(rawCode, 32);
    const title = clampStr(rawTitle, 140) || code;
    if (!code) continue;
    const key = code.toUpperCase();
    const titleKey = title.toUpperCase();
    if (existingCodeSet.has(key) || seenInBatch.has(key) || existingTitleSet.has(titleKey)) {
      skipped++;
      continue;
    }
    seenInBatch.add(key);
    toCreate.push({
      code,
      title,
      notes: clampStr(rawNotes || `Código de obra: ${code}`, 4000),
    });
  }

  if (toCreate.length === 0) return { created: 0, skipped };

  const baseNum = existingCodes.length;
  const chunkSize = 400;
  let created = 0;

  for (let i = 0; i < toCreate.length; i += chunkSize) {
    const chunk = toCreate.slice(i, i + chunkSize);
    const batch = writeBatch(db);
    chunk.forEach((entry, idx) => {
      const n = baseNum + i + idx + 1;
      const id = makeId(`obr_${sanitizeId(entry.code).toLowerCase()}`);
      batch.set(doc(db, 'obras', id), {
        id,
        colId: targetColId,
        order: Date.now() + i + idx,
        num: n,
        code: entry.code,
        title: entry.title,
        priority: 'Media' as ObraPriority,
        responsible: 'Sin responsable',
        responsibleUid: '',
        location: 'Sin ubicación',
        structure: '',
        start: '',
        end: '',
        phase: 'Excavación' as ObraPhase,
        departments: DEPTS_INICIALES.map((d) => ({ ...d })),
        notes: entry.notes,
        commentCount: 0,
        createdBy: actor.uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      created++;
    });

    try {
      await batch.commit();
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'obras/importBatch');
    }
  }

  await logActivity(
    actor,
    'obras_imported',
    `Importó ${created} obras nuevas a Pendientes (${skipped} omitidas por existir) desde ${sourceLabel}.`
  );
  return { created, skipped };
}

export async function importV1ObrasBatch(
  actor: MemberPublic,
  targetColId: string,
  existingCodes: string[]
): Promise<{ created: number; skipped: number }> {
  return importObrasListBatch(
    actor,
    targetColId,
    OBRAS_PENDIENTES_V1,
    existingCodes,
    'catálogo V1'
  );
}


export async function createBoardColumn(
  actor: MemberPublic,
  data: { name: string; icon: string; color: string; order: number }
) {
  const id = makeId('col');
  try {
    await setDoc(doc(db, 'boardColumns', id), {
      id,
      name: clampStr(data.name, 60) || 'Nuevo estado',
      icon: clampStr(data.icon, 16) || '📌',
      color: /^#[0-9a-fA-F]{3,8}$/.test(data.color) ? data.color : '#64748b',
      order: data.order,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `boardColumns/${id}`);
  }
  await logActivity(actor, 'column_created', `Creó la columna "${clampStr(data.name, 60)}".`);
}

export async function updateBoardColumn(
  colId: string,
  updates: Partial<Pick<BoardColumn, 'name' | 'icon' | 'color' | 'order' | 'wipLimit'>>
) {
  const payload: Record<string, unknown> = { updatedAt: serverTimestamp() };
  if (updates.name !== undefined) payload.name = clampStr(updates.name, 60) || 'Sin nombre';
  if (updates.icon !== undefined) payload.icon = clampStr(updates.icon, 16) || '📌';
  if (updates.color !== undefined && /^#[0-9a-fA-F]{3,8}$/.test(updates.color)) {
    payload.color = updates.color;
  }
  if (updates.order !== undefined) payload.order = updates.order;
  if (updates.wipLimit !== undefined) payload.wipLimit = Math.max(0, Math.min(500, updates.wipLimit));

  try {
    await updateDoc(doc(db, 'boardColumns', colId), payload);
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `boardColumns/${colId}`);
  }
}

export async function deleteBoardColumnWithObras(
  actor: MemberPublic,
  col: BoardColumn,
  colObras: ObraCard[]
) {
  const batch = writeBatch(db);
  colObras.forEach((o) => {
    batch.delete(doc(db, 'obras', o.id));
  });
  batch.delete(doc(db, 'boardColumns', col.id));
  try {
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `boardColumns/${col.id}`);
  }
  await logActivity(
    actor,
    'column_deleted',
    `Eliminó el estado "${col.name}" y ${colObras.length} obra(s) asociada(s).`
  );
}

export async function createObra(
  actor: MemberPublic,
  colId: string,
  nextNum: number,
  initial?: Partial<ObraCard>
): Promise<string> {
  const id = makeId('obr');
  const code = clampStr(initial?.code || `OBR-${String(nextNum).padStart(4, '0')}`, 32);
  const title = clampStr(initial?.title || 'Nueva obra', 140);

  try {
    await setDoc(doc(db, 'obras', id), {
      id,
      colId,
      order: Date.now(),
      num: nextNum,
      code,
      title,
      priority: (initial?.priority || 'Media') as ObraPriority,
      responsible: clampStr(initial?.responsible || 'Sin responsable', 80),
      responsibleUid: clampStr(initial?.responsibleUid || '', 128),
      location: clampStr(initial?.location || 'Sin ubicación', 140),
      structure: clampStr(initial?.structure || '', 100),
      start: clampStr(initial?.start || '', 20),
      end: clampStr(initial?.end || '', 20),
      phase: (initial?.phase || 'Excavación') as ObraPhase,
      departments: (initial?.departments || DEPTS_INICIALES).slice(0, 15).map((d) => ({
        name: clampStr(d.name, 40).toUpperCase(),
        color: d.color,
      })),
      notes: clampStr(initial?.notes || '', 4000),
      commentCount: 0,
      createdBy: actor.uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `obras/${id}`);
  }

  await logActivity(actor, 'obra_created', `Creó la obra ${code} — ${title}.`, id);
  return id;
}

export async function updateObraFields(
  obraId: string,
  fields: Partial<{
    colId: string;
    order: number;
    code: string;
    title: string;
    priority: ObraPriority;
    responsible: string;
    responsibleUid: string;
    location: string;
    structure: string;
    start: string;
    end: string;
    phase: ObraPhase;
    departments: DepartmentItem[];
    notes: string;
  }>
) {
  const payload: Record<string, unknown> = { updatedAt: serverTimestamp() };
  if (fields.colId !== undefined) payload.colId = fields.colId;
  if (fields.order !== undefined) payload.order = fields.order;
  if (fields.code !== undefined) payload.code = clampStr(fields.code, 32) || 'SIN-COD';
  if (fields.title !== undefined) payload.title = clampStr(fields.title, 140) || 'Sin título';
  if (fields.priority !== undefined) payload.priority = fields.priority;
  if (fields.responsible !== undefined) payload.responsible = clampStr(fields.responsible, 80);
  if (fields.responsibleUid !== undefined) payload.responsibleUid = clampStr(fields.responsibleUid, 128);
  if (fields.location !== undefined) payload.location = clampStr(fields.location, 140);
  if (fields.structure !== undefined) payload.structure = clampStr(fields.structure, 100);
  if (fields.start !== undefined) payload.start = clampStr(fields.start, 20);
  if (fields.end !== undefined) payload.end = clampStr(fields.end, 20);
  if (fields.phase !== undefined) payload.phase = fields.phase;
  if (fields.departments !== undefined) {
    payload.departments = fields.departments.slice(0, 15).map((d) => ({
      name: clampStr(d.name, 40).toUpperCase() || 'ÁREA',
      color: d.color,
    }));
  }
  if (fields.notes !== undefined) payload.notes = clampStr(fields.notes, 4000);

  try {
    await updateDoc(doc(db, 'obras', obraId), payload);
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `obras/${obraId}`);
  }
}

export async function moveObraWithLog(
  actor: MemberPublic,
  obra: ObraCard,
  targetCol: BoardColumn,
  newOrder: number
) {
  await updateObraFields(obra.id, { colId: targetCol.id, order: newOrder });
  if (obra.colId !== targetCol.id) {
    await logActivity(
      actor,
      'obra_moved',
      `Movió ${obra.code} (${obra.title}) a "${targetCol.name}".`,
      obra.id
    );
  }
}

export async function deleteObra(actor: MemberPublic, obra: ObraCard) {
  try {
    await deleteDoc(doc(db, 'obras', obra.id));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `obras/${obra.id}`);
  }
  await logActivity(actor, 'obra_deleted', `Eliminó la obra ${obra.code} — ${obra.title}.`);
}

export async function addObraComment(
  actor: MemberPublic,
  obra: ObraCard,
  text: string
) {
  const clean = clampStr(text, 1500);
  if (!clean) return;
  const commentId = makeId('cmt');
  const batch = writeBatch(db);
  batch.set(doc(db, 'obras', obra.id, 'comments', commentId), {
    id: commentId,
    obraId: obra.id,
    authorUid: actor.uid,
    authorName: clampStr(actor.displayName, 80),
    authorRole: actor.role,
    text: clean,
    createdAt: serverTimestamp(),
  });
  batch.update(doc(db, 'obras', obra.id), {
    commentCount: (obra.commentCount || 0) + 1,
    updatedAt: serverTimestamp(),
  });

  try {
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `obras/${obra.id}/comments/${commentId}`);
  }
}

export async function deleteObraComment(obraId: string, commentId: string) {
  try {
    await deleteDoc(doc(db, 'obras', obraId, 'comments', commentId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `obras/${obraId}/comments/${commentId}`);
  }
}

export async function createChatChannel(
  actor: MemberPublic,
  name: string,
  description: string
): Promise<string> {
  const slug = sanitizeId(
    name
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/\s+/g, '-')
  ).slice(0, 40);
  const id = slug || makeId('ch');
  try {
    await setDoc(doc(db, 'channels', id), {
      id,
      name: clampStr(name, 50) || 'nuevo-canal',
      description: clampStr(description, 200),
      createdBy: actor.uid,
      createdAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `channels/${id}`);
  }
  return id;
}

export async function sendChatMessage(
  actor: MemberPublic,
  channelId: string,
  text: string,
  obraRef?: Pick<ObraCard, 'id' | 'code' | 'title'> | null
) {
  const clean = clampStr(text, 2000);
  if (!clean) return;
  const msgId = makeId('msg');
  try {
    await setDoc(doc(db, 'channels', channelId, 'messages', msgId), {
      id: msgId,
      channelId,
      authorUid: actor.uid,
      authorName: clampStr(actor.displayName, 80),
      authorRole: actor.role,
      text: clean,
      ...(obraRef
        ? {
            obraRefId: clampStr(obraRef.id, 128),
            obraRefCode: clampStr(obraRef.code, 32),
            obraRefTitle: clampStr(obraRef.title, 140),
          }
        : {}),
      createdAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `channels/${channelId}/messages/${msgId}`);
  }
}

export async function deleteChatMessage(channelId: string, messageId: string) {
  try {
    await deleteDoc(doc(db, 'channels', channelId, 'messages', messageId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `channels/${channelId}/messages/${messageId}`);
  }
}

export async function createTeamInvite(
  actor: MemberPublic,
  email: string,
  role: UserRole,
  department: string
) {
  const cleanEmail = clampStr(email.toLowerCase(), 160);
  const id = makeId('inv');
  try {
    await setDoc(doc(db, 'invites', id), {
      id,
      email: cleanEmail,
      role,
      department: clampStr(department, 40) || 'RELEVAMIENTO',
      status: 'pending',
      invitedBy: actor.uid,
      createdAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `invites/${id}`);
  }
  await logActivity(
    actor,
    'invite_created',
    `Invitó a ${cleanEmail} con rol ${role} (${department}).`
  );
}

export async function revokeTeamInvite(inviteId: string) {
  try {
    await deleteDoc(doc(db, 'invites', inviteId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `invites/${inviteId}`);
  }
}

export async function updateMemberRBAC(
  actor: MemberPublic,
  targetMember: MemberPublic,
  updates: { role: UserRole; department: string; status: MemberStatus }
) {
  try {
    await updateDoc(doc(db, 'members', targetMember.uid), {
      role: updates.role,
      department: clampStr(updates.department, 40) || targetMember.department,
      status: updates.status,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `members/${targetMember.uid}`);
  }
  await logActivity(
    actor,
    'member_role_updated',
    `Actualizó a ${targetMember.displayName}: rol ${updates.role}, área ${updates.department}, estado ${updates.status}.`
  );
}
