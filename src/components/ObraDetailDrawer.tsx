import React, { useEffect, useState } from 'react';
import {
  collection,
  limit,
  onSnapshot,
  orderBy,
  query,
} from 'firebase/firestore';
import {
  MessageSquare,
  Plus,
  Send,
  Trash2,
  X,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import {
  addObraComment,
  deleteObra,
  deleteObraComment,
  moveObraWithLog,
  updateObraFields,
} from '../lib/workspaceActions';
import {
  DEPT_COLOR_INFO,
  DEPT_COLORS_ORDER,
  FASES,
  PRIORIDADES,
  ROLE_META,
  type BoardColumn,
  type DeptColor,
  type MemberPublic,
  type ObraCard,
  type ObraComment,
  type ObraPhase,
  type ObraPriority,
} from '../types/workspace';

interface Props {
  obra: ObraCard;
  columns: BoardColumn[];
  members: MemberPublic[];
  onClose: () => void;
}

export function ObraDetailDrawer({ obra, columns, members, onClose }: Props) {
  const { member, permissions } = useAuth();

  const [code, setCode] = useState(obra.code);
  const [title, setTitle] = useState(obra.title);
  const [priority, setPriority] = useState<ObraPriority>(obra.priority);
  const [responsible, setResponsible] = useState(obra.responsible);
  const [location, setLocation] = useState(obra.location);
  const [structure, setStructure] = useState(obra.structure || '');
  const [start, setStart] = useState(obra.start || '');
  const [end, setEnd] = useState(obra.end || '');
  const [notes, setNotes] = useState(obra.notes || '');
  const [newDeptName, setNewDeptName] = useState('');
  const [saving, setSaving] = useState(false);

  const [comments, setComments] = useState<ObraComment[]>([]);
  const [commentText, setCommentText] = useState('');
  const [sendingComment, setSendingComment] = useState(false);

  useEffect(() => {
    setCode(obra.code);
    setTitle(obra.title);
    setPriority(obra.priority);
    setResponsible(obra.responsible);
    setLocation(obra.location);
    setStructure(obra.structure || '');
    setStart(obra.start || '');
    setEnd(obra.end || '');
    setNotes(obra.notes || '');
  }, [obra]);

  useEffect(() => {
    const path = `obras/${obra.id}/comments`;
    const q = query(
      collection(db, path),
      orderBy('createdAt', 'asc'),
      limit(100)
    );
    const unsub = onSnapshot(
      q,
      (snap) => {
        setComments(snap.docs.map((d) => d.data() as ObraComment));
      },
      (err) => {
        handleFirestoreError(err, OperationType.LIST, path);
      }
    );
    return unsub;
  }, [obra.id]);

  const handleSaveDetails = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const updates: Parameters<typeof updateObraFields>[1] = {};
      if (permissions.canEditCoreObra) {
        updates.code = code;
        updates.title = title;
        updates.priority = priority;
      }
      if (permissions.canEditAssignments) {
        updates.responsible = responsible;
        updates.location = location;
        updates.structure = structure;
        updates.start = start;
        updates.end = end;
      }
      if (permissions.canEditFieldProgress) {
        updates.notes = notes;
      }
      await updateObraFields(obra.id, updates);
    } finally {
      setSaving(false);
    }
  };

  const handlePhaseClick = async (phase: Exclude<ObraPhase, ''>) => {
    if (!permissions.canEditFieldProgress) return;
    await updateObraFields(obra.id, { phase: obra.phase === phase ? '' : phase });
  };

  const handleCycleDept = async (idx: number) => {
    if (!permissions.canEditFieldProgress) return;
    const next = obra.departments.map((d, i) => {
      if (i !== idx) return d;
      const currIdx = DEPT_COLORS_ORDER.indexOf(d.color);
      const nextColor = DEPT_COLORS_ORDER[(currIdx + 1) % DEPT_COLORS_ORDER.length] as DeptColor;
      return { ...d, color: nextColor };
    });
    await updateObraFields(obra.id, { departments: next });
  };

  const handleAddDept = async () => {
    if (!permissions.canEditAssignments || !newDeptName.trim()) return;
    if (obra.departments.length >= 15) return;
    const next = [
      ...obra.departments,
      { name: newDeptName.trim().toUpperCase().slice(0, 40), color: '#e5e7eb' as DeptColor },
    ];
    setNewDeptName('');
    await updateObraFields(obra.id, { departments: next });
  };

  const handleRemoveDept = async (idx: number) => {
    if (!permissions.canEditAssignments) return;
    const next = obra.departments.filter((_, i) => i !== idx);
    await updateObraFields(obra.id, { departments: next });
  };

  const handleColumnChange = async (newColId: string) => {
    if (!member || !permissions.canMoveObra || newColId === obra.colId) return;
    const col = columns.find((c) => c.id === newColId);
    if (!col) return;
    await moveObraWithLog(member, obra, col, Date.now());
  };

  const handleSendComment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!member || !permissions.canPostChat || !commentText.trim()) return;
    setSendingComment(true);
    try {
      await addObraComment(member, obra, commentText);
      setCommentText('');
    } finally {
      setSendingComment(false);
    }
  };

  const handleDelete = async () => {
    if (!member || !permissions.canDeleteObra) return;
    await deleteObra(member, obra);
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-slate-950/40 backdrop-blur-[1px]">
      <div className="w-full max-w-2xl bg-white h-full border-l border-slate-200 flex flex-col overflow-hidden">
        {/* Header */}
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-4 bg-slate-50/70">
          <div className="min-w-0">
            <div className="flex items-center gap-2 text-xs text-slate-500 font-mono tabular-nums">
              <span className="font-semibold text-slate-800">{obra.code}</span>
              <span aria-hidden="true">·</span>
              <span>Sitio #{obra.num}</span>
            </div>
            <h2 className="text-lg font-bold text-slate-900 truncate mt-0.5">{obra.title}</h2>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            {permissions.canDeleteObra && (
              <button
                type="button"
                onClick={handleDelete}
                title="Eliminar obra"
                className="p-2 rounded-lg text-slate-500 hover:text-rose-600 hover:bg-rose-50 transition-colors cursor-pointer"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="p-2 rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-200/60 transition-colors cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-6 space-y-6">
          {/* Estado y Fase */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1.5">
                Estado en el tablero
              </label>
              <select
                disabled={!permissions.canMoveObra}
                value={obra.colId}
                onChange={(e) => handleColumnChange(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white disabled:bg-slate-100 disabled:text-slate-500"
              >
                {columns.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.icon} {c.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1.5">
                Fase constructiva
              </label>
              <div className="flex flex-wrap gap-1.5">
                {FASES.map((f) => (
                  <button
                    key={f}
                    type="button"
                    disabled={!permissions.canEditFieldProgress}
                    onClick={() => handlePhaseClick(f)}
                    className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold border transition-colors cursor-pointer disabled:cursor-not-allowed ${
                      obra.phase === f
                        ? 'bg-amber-500 text-slate-950 border-amber-500'
                        : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'
                    }`}
                  >
                    {f}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Formulario de datos */}
          <form onSubmit={handleSaveDetails} className="space-y-4 pt-4 border-t border-slate-200">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Código</label>
                <input
                  type="text"
                  disabled={!permissions.canEditCoreObra}
                  value={code}
                  onChange={(e) => setCode(e.target.value)}
                  className="w-full px-3 py-2 text-sm font-mono border border-slate-200 rounded-lg disabled:bg-slate-100"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-slate-600 mb-1">Nombre de obra</label>
                <input
                  type="text"
                  disabled={!permissions.canEditCoreObra}
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg disabled:bg-slate-100"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Prioridad</label>
                <select
                  disabled={!permissions.canEditCoreObra}
                  value={priority}
                  onChange={(e) => setPriority(e.target.value as ObraPriority)}
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white disabled:bg-slate-100"
                >
                  {PRIORIDADES.map((p) => (
                    <option key={p} value={p}>
                      {p}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Responsable</label>
                <input
                  type="text"
                  list="team-members-list"
                  disabled={!permissions.canEditAssignments}
                  value={responsible}
                  onChange={(e) => setResponsible(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg disabled:bg-slate-100"
                />
                <datalist id="team-members-list">
                  {members
                    .filter((m) => m.status === 'active')
                    .map((m) => (
                      <option key={m.uid} value={m.displayName} />
                    ))}
                </datalist>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Estructura</label>
                <input
                  type="text"
                  disabled={!permissions.canEditAssignments}
                  value={structure}
                  onChange={(e) => setStructure(e.target.value)}
                  placeholder="Ej: Monoposte 30m"
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg disabled:bg-slate-100"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Ubicación</label>
                <input
                  type="text"
                  disabled={!permissions.canEditAssignments}
                  value={location}
                  onChange={(e) => setLocation(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg disabled:bg-slate-100"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Fecha Inicio</label>
                <input
                  type="date"
                  disabled={!permissions.canEditAssignments}
                  value={start}
                  onChange={(e) => setStart(e.target.value)}
                  className="w-full px-3 py-2 text-sm font-mono border border-slate-200 rounded-lg disabled:bg-slate-100"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Fecha Fin</label>
                <input
                  type="date"
                  disabled={!permissions.canEditAssignments}
                  value={end}
                  onChange={(e) => setEnd(e.target.value)}
                  className="w-full px-3 py-2 text-sm font-mono border border-slate-200 rounded-lg disabled:bg-slate-100"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Notas de obra</label>
              <textarea
                rows={3}
                disabled={!permissions.canEditFieldProgress}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Observaciones de campo, pendientes o bloqueos..."
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg disabled:bg-slate-100"
              />
            </div>

            {(permissions.canEditCoreObra ||
              permissions.canEditAssignments ||
              permissions.canEditFieldProgress) && (
              <div className="flex justify-end">
                <button
                  type="submit"
                  disabled={saving}
                  className="px-4 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 disabled:opacity-60 text-white text-xs font-semibold transition-colors cursor-pointer"
                >
                  {saving ? 'Guardando...' : 'Guardar cambios'}
                </button>
              </div>
            )}
          </form>

          {/* Matriz de Áreas */}
          <div className="pt-4 border-t border-slate-200">
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-sm font-bold text-slate-900">Estado por Área Técnica</h3>
              <span className="text-xs text-slate-500">
                {permissions.canEditFieldProgress
                  ? 'Clic en un área para rotar estado'
                  : 'Vista de solo lectura'}
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {obra.departments.map((d, idx) => {
                const info = DEPT_COLOR_INFO[d.color] || DEPT_COLOR_INFO['#e5e7eb'];
                return (
                  <div
                    key={`${d.name}-${idx}`}
                    className="flex items-center justify-between gap-2 px-3 py-2 rounded-lg border border-slate-200 bg-slate-50/50"
                  >
                    <button
                      type="button"
                      disabled={!permissions.canEditFieldProgress}
                      onClick={() => handleCycleDept(idx)}
                      className="flex items-center gap-2.5 flex-1 text-left cursor-pointer disabled:cursor-default min-w-0"
                    >
                      <span className={`w-3 h-3 rounded-full shrink-0 ${info.dotClass}`} />
                      <span className="text-xs font-bold text-slate-800 truncate">{d.name}</span>
                      <span className={`text-[11px] font-medium ml-auto ${info.textClass}`}>
                        {info.label}
                      </span>
                    </button>
                    {permissions.canEditAssignments && (
                      <button
                        type="button"
                        onClick={() => handleRemoveDept(idx)}
                        className="text-slate-400 hover:text-rose-600 p-0.5 cursor-pointer"
                        title="Quitar área"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                );
              })}
            </div>

            {permissions.canEditAssignments && obra.departments.length < 15 && (
              <div className="mt-3 flex gap-2">
                <input
                  type="text"
                  value={newDeptName}
                  onChange={(e) => setNewDeptName(e.target.value)}
                  placeholder="Agregar nueva área (máx. 15)..."
                  className="flex-1 px-3 py-1.5 text-xs border border-slate-200 rounded-lg"
                />
                <button
                  type="button"
                  onClick={handleAddDept}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Agregar
                </button>
              </div>
            )}
          </div>

          {/* Hilo de comentarios en tiempo real de la obra */}
          <div className="pt-4 border-t border-slate-200">
            <div className="flex items-center gap-2 mb-3">
              <MessageSquare className="w-4 h-4 text-amber-600" />
              <h3 className="text-sm font-bold text-slate-900">
                Hilo de Obra en Tiempo Real ({comments.length})
              </h3>
            </div>

            <div className="space-y-2.5 max-h-64 overflow-y-auto mb-3 pr-1">
              {comments.length === 0 ? (
                <div className="p-4 rounded-lg border border-dashed border-slate-200 text-center text-xs text-slate-400">
                  Sin comentarios en esta obra todavía. Inicia la coordinación del sitio abajo.
                </div>
              ) : (
                comments.map((c) => {
                  const canDel = permissions.canModerateChat || c.authorUid === member?.uid;
                  const roleMeta = ROLE_META[c.authorRole];
                  return (
                    <div
                      key={c.id}
                      className="p-3 rounded-lg bg-slate-50 border border-slate-200/80 text-xs"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2 min-w-0">
                          <span className="font-bold text-slate-900 truncate">{c.authorName}</span>
                          <span className="text-[11px] text-slate-500">
                            {roleMeta?.shortLabel || c.authorRole}
                          </span>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          <span className="text-[11px] text-slate-400 font-mono tabular-nums">
                            {c.createdAt?.toDate
                              ? c.createdAt.toDate().toLocaleTimeString('es-AR', {
                                  hour: '2-digit',
                                  minute: '2-digit',
                                })
                              : 'Enviando'}
                          </span>
                          {canDel && (
                            <button
                              type="button"
                              onClick={() => deleteObraComment(obra.id, c.id)}
                              className="text-slate-400 hover:text-rose-600 cursor-pointer"
                              title="Eliminar comentario"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </div>
                      <p className="mt-1.5 text-slate-700 whitespace-pre-wrap leading-relaxed">
                        {c.text}
                      </p>
                    </div>
                  );
                })
              )}
            </div>

            {permissions.canPostChat ? (
              <form onSubmit={handleSendComment} className="flex gap-2">
                <input
                  type="text"
                  value={commentText}
                  onChange={(e) => setCommentText(e.target.value)}
                  placeholder="Escribe una novedad de esta obra..."
                  className="flex-1 px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-amber-500"
                />
                <button
                  type="submit"
                  disabled={sendingComment || !commentText.trim()}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-amber-500 hover:bg-amber-600 disabled:opacity-50 text-slate-950 font-bold text-xs cursor-pointer whitespace-nowrap"
                >
                  <Send className="w-3.5 h-3.5" />
                  Enviar
                </button>
              </form>
            ) : (
              <p className="text-xs text-slate-400">
                Tu rol de observador no permite publicar comentarios.
              </p>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
