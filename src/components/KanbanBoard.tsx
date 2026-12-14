import React, { useMemo, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  Download,
  FileUp,
  ListPlus,
  MessageSquare,
  Plus,
  Search,
  Trash2,
  UploadCloud,
  X,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { OBRAS_LOTE_PLANILLA } from '../data/seedObras';
import {
  createBoardColumn,
  createObra,
  deleteBoardColumnWithObras,
  importObrasListBatch,
  importV1ObrasBatch,
  initializeWorkspaceStructure,
  moveObraWithLog,
  updateBoardColumn,
  updateObraFields,
} from '../lib/workspaceActions';
import {
  DEPT_COLOR_INFO,
  DEPT_COLORS_ORDER,
  FASES,
  PRIORIDADES,
  type BoardColumn,
  type DeptColor,
  type ObraCard,
  type ObraPhase,
  type ObraPriority,
} from '../types/workspace';

interface Props {
  columns: BoardColumn[];
  obras: ObraCard[];
  onSelectObra: (obra: ObraCard) => void;
}

export function KanbanBoard({ columns, obras, onSelectObra }: Props) {
  const { member, permissions } = useAuth();
  const [search, setSearch] = useState('');
  const [priorityFilter, setPriorityFilter] = useState<'Todas' | ObraPriority>('Todas');
  const [phaseFilter, setPhaseFilter] = useState<'Todas' | Exclude<ObraPhase, ''>>('Todas');
  const [onlyBlocked, setOnlyBlocked] = useState(false);

  const [dragObraId, setDragObraId] = useState<string | null>(null);
  const [dragOverColId, setDragOverColId] = useState<string | null>(null);

  const [showNewColModal, setShowNewColModal] = useState(false);
  const [newColName, setNewColName] = useState('');
  const [newColIcon, setNewColIcon] = useState('📌');
  const [newColColor, setNewColColor] = useState('#334155');

  const [editingCol, setEditingCol] = useState<BoardColumn | null>(null);
  const [colToDelete, setColToDelete] = useState<BoardColumn | null>(null);
  const [deleteConfirmText, setDeleteConfirmText] = useState('');
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [importFeedback, setImportFeedback] = useState<string | null>(null);

  const [showBulkModal, setShowBulkModal] = useState(false);
  const [skipSameTitle, setSkipSameTitle] = useState(true);
  const [bulkText, setBulkText] = useState(() =>
    OBRAS_LOTE_PLANILLA.map((r) => `${r.siteId}\t${r.title}\t${r.code}`).join('\n')
  );

  const jsonInputRef = useRef<HTMLInputElement>(null);

  const filteredObras = useMemo(() => {
    const q = search.trim().toLowerCase();
    return obras.filter((o) => {
      if (priorityFilter !== 'Todas' && o.priority !== priorityFilter) return false;
      if (phaseFilter !== 'Todas' && o.phase !== phaseFilter) return false;
      if (onlyBlocked && !o.departments.some((d) => d.color === '#ef4444')) return false;
      if (!q) return true;
      return [o.code, o.title, o.responsible, o.location, o.structure, o.notes]
        .join(' ')
        .toLowerCase()
        .includes(q);
    });
  }, [obras, search, priorityFilter, phaseFilter, onlyBlocked]);

  const kpis = useMemo(() => {
    const total = obras.length;
    const alta = obras.filter((o) => o.priority === 'Alta').length;
    const bloqueadas = obras.filter((o) => o.departments.some((d) => d.color === '#ef4444')).length;
    const totalDots = obras.reduce((acc, o) => acc + o.departments.length, 0);
    const greenDots = obras.reduce(
      (acc, o) => acc + o.departments.filter((d) => d.color === '#22c55e').length,
      0
    );
    const pct = totalDots > 0 ? Math.round((greenDots / totalDots) * 100) : 0;
    return { total, alta, bloqueadas, pct };
  }, [obras]);

  const handleInitWorkspace = async (includeV1: boolean) => {
    if (!member || !permissions.canManageColumns) return;
    setBusyAction(includeV1 ? 'Inicializando tablero y 79 obras...' : 'Creando estructura base...');
    try {
      await initializeWorkspaceStructure(member, includeV1);
    } finally {
      setBusyAction(null);
    }
  };

  const existingCodesSet = useMemo(
    () => new Set(obras.map((o) => o.code.trim().toUpperCase())),
    [obras]
  );

  const existingTitlesSet = useMemo(
    () => new Set(obras.map((o) => o.title.trim().toUpperCase())),
    [obras]
  );

  const missingPlanillaItems = useMemo(
    () =>
      OBRAS_LOTE_PLANILLA.filter(
        (item) =>
          !existingCodesSet.has(item.code.trim().toUpperCase()) &&
          !existingTitlesSet.has(item.title.trim().toUpperCase())
      ),
    [existingCodesSet, existingTitlesSet]
  );

  const parsedBulkRows = useMemo(() => {
    const lines = bulkText
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);
    const seenCodes = new Set<string>();
    const seenTitles = new Set<string>();
    return lines.map((line) => {
      const parts = line.split(/\t|;/).map((p) => p.trim());
      let code = '';
      let title = '';
      let notes = '';

      if (parts.length >= 3) {
        // Formato planilla: ID Sites | Nombre del sitio | ID Claro
        const siteId = parts[0];
        title = parts[1] || siteId;
        code = parts[2] || siteId;
        notes = `Código de obra: ${code} · ID Sites: ${siteId}`;
      } else {
        // Formato 2 columnas: Código | Nombre
        code = parts[0] || '';
        title = parts[1] || code;
        notes = `Código de obra: ${code}`;
      }

      const upperCode = code.toUpperCase();
      const upperTitle = title.toUpperCase();
      const dupCode = !code || existingCodesSet.has(upperCode) || seenCodes.has(upperCode);
      const dupTitle =
        skipSameTitle && (existingTitlesSet.has(upperTitle) || seenTitles.has(upperTitle));
      const exists = dupCode || dupTitle;

      if (code) seenCodes.add(upperCode);
      if (title) seenTitles.add(upperTitle);

      return { code, title, notes, exists, dupTitle: !dupCode && dupTitle };
    });
  }, [bulkText, existingCodesSet, existingTitlesSet, skipSameTitle]);

  const handleImportV1Only = async () => {
    if (!member || !permissions.canImportExport || columns.length === 0) return;
    const targetCol =
      columns.find((c) => c.name.toLowerCase().includes('pendiente')) || columns[0];
    setBusyAction('Importando obras del catálogo V1...');
    setImportFeedback(null);
    try {
      const res = await importV1ObrasBatch(
        member,
        targetCol.id,
        obras.map((o) => o.code)
      );
      setImportFeedback(
        `Catálogo V1: ${res.created} obra(s) agregada(s) en ${targetCol.name} · ${res.skipped} omitida(s) por existir.`
      );
    } finally {
      setBusyAction(null);
    }
  };

  const handleImportPlanillaBatch = async () => {
    if (!member || !permissions.canCreateObra || columns.length === 0) return;
    const targetCol =
      columns.find((c) => c.name.toLowerCase().includes('pendiente')) || columns[0];
    setBusyAction('Agregando obras nuevas a Pendientes...');
    setImportFeedback(null);
    try {
      const res = await importObrasListBatch(
        member,
        targetCol.id,
        OBRAS_LOTE_PLANILLA.map((r) => ({
          code: r.code,
          title: r.title,
          notes: `Código de obra: ${r.code} · ID Sites: ${r.siteId}`,
        })),
        obras.map((o) => o.code),
        'planilla de sitios',
        obras.map((o) => o.title)
      );
      setImportFeedback(
        `Planilla: ${res.created} obra(s) agregada(s) en ${targetCol.name} · ${res.skipped} omitida(s) por existir.`
      );
    } finally {
      setBusyAction(null);
    }
  };

  const handleBulkSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!member || !permissions.canCreateObra || columns.length === 0) return;
    const targetCol =
      columns.find((c) => c.name.toLowerCase().includes('pendiente')) || columns[0];
    const items = parsedBulkRows
      .filter((r) => r.code)
      .map((r) => ({ code: r.code, title: r.title, notes: r.notes }));
    if (items.length === 0) return;

    setBusyAction('Procesando carga masiva en Pendientes...');
    setImportFeedback(null);
    try {
      const res = await importObrasListBatch(
        member,
        targetCol.id,
        items,
        obras.map((o) => o.code),
        'carga masiva',
        skipSameTitle ? obras.map((o) => o.title) : []
      );
      setImportFeedback(
        `Carga masiva: ${res.created} obra(s) agregada(s) en ${targetCol.name} · ${res.skipped} omitida(s) por existir.`
      );
      setShowBulkModal(false);
    } finally {
      setBusyAction(null);
    }
  };

  const handleExportJson = () => {
    const payload = {
      exportedAt: new Date().toISOString(),
      columns,
      obras,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `total-obras-respaldo-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleJsonUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !member || !permissions.canImportExport || columns.length === 0) return;
    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      const cards: Partial<ObraCard>[] = Array.isArray(parsed.cards)
        ? parsed.cards
        : Array.isArray(parsed.obras)
        ? parsed.obras
        : [];
      if (cards.length === 0) return;

      setBusyAction(`Importando ${cards.length} obras desde JSON...`);
      const existingCodes = new Set(obras.map((o) => o.code.toUpperCase()));
      let nextNum = obras.reduce((m, o) => Math.max(m, o.num || 0), 0);
      const fallbackCol = columns[0].id;
      const validColIds = new Set(columns.map((c) => c.id));

      for (const item of cards.slice(0, 150)) {
        const code = (item.code || `OBR-${nextNum + 1}`).trim();
        if (existingCodes.has(code.toUpperCase())) continue;
        existingCodes.add(code.toUpperCase());
        nextNum++;
        await createObra(
          member,
          item.colId && validColIds.has(item.colId) ? item.colId : fallbackCol,
          nextNum,
          item
        );
      }
    } finally {
      setBusyAction(null);
      if (jsonInputRef.current) jsonInputRef.current.value = '';
    }
  };

  const handleAddObra = async (colId: string) => {
    if (!member || !permissions.canCreateObra) return;
    const nextNum = obras.reduce((m, o) => Math.max(m, o.num || 0), 0) + 1;
    const newId = await createObra(member, colId, nextNum);
    const created: ObraCard = {
      id: newId,
      colId,
      order: Date.now(),
      num: nextNum,
      code: `OBR-${String(nextNum).padStart(4, '0')}`,
      title: 'Nueva obra',
      priority: 'Media',
      responsible: 'Sin responsable',
      location: 'Sin ubicación',
      phase: 'Excavación',
      departments: [],
      notes: '',
      commentCount: 0,
      createdBy: member.uid,
      createdAt: null,
      updatedAt: null,
    };
    onSelectObra(created);
  };

  const handleCyclePriority = async (e: React.MouseEvent, obra: ObraCard) => {
    e.stopPropagation();
    if (!permissions.canEditCoreObra) return;
    const nextPri = PRIORIDADES[(PRIORIDADES.indexOf(obra.priority) + 1) % PRIORIDADES.length];
    await updateObraFields(obra.id, { priority: nextPri });
  };

  const handleCyclePhase = async (e: React.MouseEvent, obra: ObraCard, phase: Exclude<ObraPhase, ''>) => {
    e.stopPropagation();
    if (!permissions.canEditFieldProgress) return;
    await updateObraFields(obra.id, { phase: obra.phase === phase ? '' : phase });
  };

  const handleCycleDeptDot = async (e: React.MouseEvent, obra: ObraCard, idx: number) => {
    e.stopPropagation();
    if (!permissions.canEditFieldProgress) return;
    const nextDepts = obra.departments.map((d, i) => {
      if (i !== idx) return d;
      const nextColor =
        DEPT_COLORS_ORDER[(DEPT_COLORS_ORDER.indexOf(d.color) + 1) % DEPT_COLORS_ORDER.length] as DeptColor;
      return { ...d, color: nextColor };
    });
    await updateObraFields(obra.id, { departments: nextDepts });
  };

  const handleMoveColStep = async (e: React.MouseEvent, obra: ObraCard, dir: -1 | 1) => {
    e.stopPropagation();
    if (!member || !permissions.canMoveObra) return;
    const currIdx = columns.findIndex((c) => c.id === obra.colId);
    const targetCol = columns[currIdx + dir];
    if (!targetCol) return;
    await moveObraWithLog(member, obra, targetCol, Date.now());
  };

  const handleReorderInCol = async (e: React.MouseEvent, obra: ObraCard, colObras: ObraCard[], dir: -1 | 1) => {
    e.stopPropagation();
    if (!permissions.canMoveObra) return;
    const idx = colObras.findIndex((o) => o.id === obra.id);
    const swapIdx = idx + dir;
    if (swapIdx < 0 || swapIdx >= colObras.length) return;
    const target = colObras[swapIdx];
    const orderA = obra.order;
    const orderB = target.order === orderA ? orderA + dir : target.order;
    await Promise.all([
      updateObraFields(obra.id, { order: orderB }),
      updateObraFields(target.id, { order: orderA }),
    ]);
  };

  const handleDropOnColumn = async (targetCol: BoardColumn) => {
    setDragOverColId(null);
    if (!dragObraId || !member || !permissions.canMoveObra) {
      setDragObraId(null);
      return;
    }
    const obra = obras.find((o) => o.id === dragObraId);
    setDragObraId(null);
    if (!obra || obra.colId === targetCol.id) return;
    await moveObraWithLog(member, obra, targetCol, Date.now());
  };

  const handleCreateColumn = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!member || !permissions.canManageColumns || !newColName.trim()) return;
    await createBoardColumn(member, {
      name: newColName,
      icon: newColIcon || '📌',
      color: newColColor,
      order: columns.length,
    });
    setNewColName('');
    setNewColIcon('📌');
    setShowNewColModal(false);
  };

  const handleSaveEditedColumn = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingCol || !permissions.canManageColumns) return;
    await updateBoardColumn(editingCol.id, {
      name: editingCol.name,
      icon: editingCol.icon,
      color: editingCol.color,
    });
    setEditingCol(null);
  };

  const handleConfirmDeleteColumn = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!member || !colToDelete || !permissions.canManageColumns) return;
    if (deleteConfirmText.trim().toUpperCase() !== 'ELIMINAR') return;
    const colObras = obras.filter((o) => o.colId === colToDelete.id);
    await deleteBoardColumnWithObras(member, colToDelete, colObras);
    setColToDelete(null);
    setDeleteConfirmText('');
  };

  if (columns.length === 0) {
    return (
      <div className="p-8 max-w-2xl mx-auto">
        <div className="bg-white border border-slate-200 rounded-xl p-8 text-center">
          <h2 className="text-xl font-bold text-slate-900">Tablero de TOTAL OBRAS sin inicializar</h2>
          <p className="mt-2 text-sm text-slate-600">
            Crea las columnas de flujo (Pendientes, En Planificación, En Ejecución, Finalizado) y los canales de chat del equipo para comenzar.
          </p>
          {busyAction ? (
            <div className="mt-6 text-sm font-semibold text-amber-700">{busyAction}</div>
          ) : permissions.canManageColumns ? (
            <div className="mt-6 flex flex-col sm:flex-row items-center justify-center gap-3">
              <button
                type="button"
                onClick={() => handleInitWorkspace(true)}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-amber-500 hover:bg-amber-600 text-slate-950 font-bold text-sm cursor-pointer whitespace-nowrap"
              >
                <UploadCloud className="w-4 h-4" />
                Crear tablero e importar 79 obras V1
              </button>
              <button
                type="button"
                onClick={() => handleInitWorkspace(false)}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg border border-slate-200 hover:bg-slate-50 text-slate-800 font-semibold text-sm cursor-pointer whitespace-nowrap"
              >
                Crear tablero vacío
              </button>
            </div>
          ) : (
            <p className="mt-5 text-xs text-slate-500">
              Solicita a un Administrador que inicialice las columnas del espacio de trabajo.
            </p>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col h-full">
      {/* Workspace Toolbar & KPI Strip */}
      <div className="px-5 py-3.5 bg-white border-b border-slate-200 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2.5 flex-1 min-w-[260px]">
            <div className="relative flex-1 max-w-sm min-w-[220px]">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Buscar obra, código, responsable o ubicación..."
                className="w-full pl-9 pr-3 py-1.5 text-sm border border-slate-200 rounded-lg bg-slate-50/70 focus:bg-white focus:outline-none focus:border-amber-500"
              />
            </div>

            <select
              value={priorityFilter}
              onChange={(e) => setPriorityFilter(e.target.value as 'Todas' | ObraPriority)}
              className="px-2.5 py-1.5 text-xs font-medium border border-slate-200 rounded-lg bg-white text-slate-700"
            >
              <option value="Todas">Prioridad: Todas</option>
              {PRIORIDADES.map((p) => (
                <option key={p} value={p}>
                  Prioridad: {p}
                </option>
              ))}
            </select>

            <select
              value={phaseFilter}
              onChange={(e) => setPhaseFilter(e.target.value as 'Todas' | Exclude<ObraPhase, ''>)}
              className="px-2.5 py-1.5 text-xs font-medium border border-slate-200 rounded-lg bg-white text-slate-700"
            >
              <option value="Todas">Fase: Todas</option>
              {FASES.map((f) => (
                <option key={f} value={f}>
                  Fase: {f}
                </option>
              ))}
            </select>

            <button
              type="button"
              onClick={() => setOnlyBlocked((v) => !v)}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors cursor-pointer whitespace-nowrap ${
                onlyBlocked
                  ? 'bg-rose-50 text-rose-700 border-rose-300'
                  : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
              }`}
            >
              Con bloqueos
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {permissions.canCreateObra && (
              <button
                type="button"
                disabled={!!busyAction}
                onClick={() => setShowBulkModal(true)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 hover:bg-slate-50 text-xs font-semibold text-slate-700 cursor-pointer whitespace-nowrap"
              >
                <ListPlus className="w-3.5 h-3.5" />
                Carga masiva
              </button>
            )}

            {permissions.canImportExport && (
              <>
                <button
                  type="button"
                  disabled={!!busyAction}
                  onClick={handleImportV1Only}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 hover:bg-slate-50 text-xs font-semibold text-slate-700 cursor-pointer whitespace-nowrap"
                >
                  <UploadCloud className="w-3.5 h-3.5" />
                  Importar V1
                </button>
                <button
                  type="button"
                  disabled={!!busyAction}
                  onClick={() => jsonInputRef.current?.click()}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 hover:bg-slate-50 text-xs font-semibold text-slate-700 cursor-pointer whitespace-nowrap"
                >
                  <FileUp className="w-3.5 h-3.5" />
                  Importar JSON
                </button>
                <input
                  ref={jsonInputRef}
                  type="file"
                  accept="application/json"
                  onChange={handleJsonUpload}
                  className="hidden"
                />
                <button
                  type="button"
                  onClick={handleExportJson}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 hover:bg-slate-50 text-xs font-semibold text-slate-700 cursor-pointer whitespace-nowrap"
                >
                  <Download className="w-3.5 h-3.5" />
                  Exportar
                </button>
              </>
            )}

            {permissions.canManageColumns && (
              <button
                type="button"
                onClick={() => setShowNewColModal(true)}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-600 text-slate-950 font-bold text-xs cursor-pointer whitespace-nowrap"
              >
                <Plus className="w-3.5 h-3.5" />
                Añadir estado
              </button>
            )}
          </div>
        </div>

        {/* Clean Unboxed KPI Bar */}
        <div className="flex flex-wrap items-center justify-between gap-4 pt-2 border-t border-slate-100 text-xs">
          <div className="flex flex-wrap items-center gap-5 tabular-nums">
            <div>
              <span className="text-slate-500">Total obras: </span>
              <span className="font-mono font-bold text-slate-900">{kpis.total}</span>
            </div>
            <div>
              <span className="text-slate-500">Prioridad alta: </span>
              <span className="font-mono font-bold text-rose-700">{kpis.alta}</span>
            </div>
            <div>
              <span className="text-slate-500">Con áreas bloqueadas: </span>
              <span className="font-mono font-bold text-amber-700">{kpis.bloqueadas}</span>
            </div>
            <div>
              <span className="text-slate-500">Avance áreas técnicas: </span>
              <span className="font-mono font-bold text-emerald-700">{kpis.pct}%</span>
            </div>
          </div>
          <div className="flex items-center gap-3">
            {busyAction && <span className="text-amber-700 font-semibold">{busyAction}</span>}
            {!busyAction && importFeedback && (
              <span className="text-emerald-700 font-semibold">{importFeedback}</span>
            )}
          </div>
        </div>

        {permissions.canCreateObra && missingPlanillaItems.length > 0 && (
          <div className="pt-2 border-t border-slate-100 flex flex-wrap items-center justify-between gap-3 text-xs">
            <span className="text-slate-700">
              Planilla de sitios: hay <strong className="font-mono text-slate-900">{missingPlanillaItems.length}</strong> obra(s) nueva(s) para agregar a Pendientes ({OBRAS_LOTE_PLANILLA.length - missingPlanillaItems.length} ya existen).
            </span>
            <button
              type="button"
              disabled={!!busyAction}
              onClick={handleImportPlanillaBatch}
              className="px-3 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-600 disabled:opacity-50 text-slate-950 font-bold text-xs cursor-pointer whitespace-nowrap"
            >
              Agregar {missingPlanillaItems.length} nuevas a Pendientes
            </button>
          </div>
        )}
      </div>

      {/* Kanban Columns */}
      <div className="flex-1 overflow-x-auto p-5 flex items-start gap-4">
        {columns.map((col, colIdx) => {
          const colObras = filteredObras
            .filter((o) => o.colId === col.id)
            .sort((a, b) => (a.order || 0) - (b.order || 0));
          const totalInCol = obras.filter((o) => o.colId === col.id).length;
          const isOver = dragOverColId === col.id;

          return (
            <div
              key={col.id}
              onDragOver={(e) => {
                if (!permissions.canMoveObra || !dragObraId) return;
                e.preventDefault();
                setDragOverColId(col.id);
              }}
              onDragLeave={() => {
                if (dragOverColId === col.id) setDragOverColId(null);
              }}
              onDrop={(e) => {
                e.preventDefault();
                void handleDropOnColumn(col);
              }}
              className={`w-[320px] shrink-0 flex flex-col max-h-[calc(100vh-205px)] rounded-xl border transition-colors ${
                isOver
                  ? 'bg-amber-50/70 border-amber-400'
                  : 'bg-slate-200/70 border-slate-200'
              }`}
            >
              {/* Column Header */}
              <div
                style={{ backgroundColor: col.color }}
                className="px-3.5 py-2.5 rounded-t-[11px] text-white flex items-center gap-2"
              >
                <span className="text-base">{col.icon}</span>
                <button
                  type="button"
                  disabled={!permissions.canManageColumns}
                  onClick={() => permissions.canManageColumns && setEditingCol({ ...col })}
                  title={permissions.canManageColumns ? 'Clic para editar estado' : col.name}
                  className="flex-1 text-left text-sm font-bold truncate cursor-pointer disabled:cursor-default"
                >
                  {col.name}
                </button>
                <span className="font-mono text-xs font-semibold tabular-nums bg-black/20 px-2 py-0.5 rounded">
                  {colObras.length !== totalInCol ? `${colObras.length}/${totalInCol}` : totalInCol}
                </span>
                {permissions.canManageColumns && (
                  <button
                    type="button"
                    onClick={() => setColToDelete(col)}
                    title="Eliminar columna"
                    className="p-1 text-white/80 hover:text-white cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                )}
              </div>

              {/* Cards List */}
              <div className="p-2.5 space-y-2.5 overflow-y-auto flex-1">
                {colObras.length === 0 ? (
                  <div className="py-8 px-3 text-center text-xs text-slate-500">
                    Sin obras en esta columna
                  </div>
                ) : (
                  colObras.map((obra) => {
                    const blockedCount = obra.departments.filter((d) => d.color === '#ef4444').length;
                    const greenCount = obra.departments.filter((d) => d.color === '#22c55e').length;

                    return (
                      <div
                        key={obra.id}
                        draggable={permissions.canMoveObra}
                        onDragStart={() => setDragObraId(obra.id)}
                        onDragEnd={() => {
                          setDragObraId(null);
                          setDragOverColId(null);
                        }}
                        onClick={() => onSelectObra(obra)}
                        className={`bg-white border border-slate-200 rounded-xl p-3.5 hover:border-slate-300 transition-colors cursor-pointer ${
                          dragObraId === obra.id ? 'opacity-50' : ''
                        }`}
                      >
                        {/* Title + Priority */}
                        <div className="flex items-start justify-between gap-2">
                          <h4 className="text-sm font-bold text-slate-900 leading-snug">
                            {obra.title}
                          </h4>
                          <button
                            type="button"
                            disabled={!permissions.canEditCoreObra}
                            onClick={(e) => handleCyclePriority(e, obra)}
                            title={permissions.canEditCoreObra ? 'Cambiar prioridad' : `Prioridad ${obra.priority}`}
                            className={`text-[11px] font-bold px-2 py-0.5 rounded shrink-0 cursor-pointer disabled:cursor-default ${
                              obra.priority === 'Alta'
                                ? 'bg-rose-50 text-rose-700'
                                : obra.priority === 'Media'
                                ? 'bg-amber-50 text-amber-700'
                                : 'bg-emerald-50 text-emerald-700'
                            }`}
                          >
                            {obra.priority}
                          </button>
                        </div>

                        {/* Unboxed Metadata */}
                        <div className="mt-1.5 flex flex-wrap items-center gap-1.5 text-xs text-slate-500">
                          <span className="font-mono font-semibold text-slate-700">{obra.code}</span>
                          <span aria-hidden="true">·</span>
                          <span className="truncate max-w-[140px]">{obra.responsible}</span>
                          <span aria-hidden="true">·</span>
                          <span className="truncate max-w-[140px]">{obra.location}</span>
                        </div>

                        {/* Interactive Phases */}
                        <div className="mt-2.5 flex flex-wrap gap-1">
                          {FASES.map((f) => (
                            <button
                              key={f}
                              type="button"
                              disabled={!permissions.canEditFieldProgress}
                              onClick={(e) => handleCyclePhase(e, obra, f)}
                              className={`px-2 py-0.5 rounded text-[11px] font-semibold border transition-colors cursor-pointer disabled:cursor-default ${
                                obra.phase === f
                                  ? 'bg-amber-500 text-slate-950 border-amber-500'
                                  : 'bg-slate-50 text-slate-500 border-slate-200 hover:bg-slate-100'
                              }`}
                            >
                              {f}
                            </button>
                          ))}
                        </div>

                        {/* 9 Departments Traffic-Light Grid */}
                        {obra.departments.length > 0 && (
                          <div className="mt-2.5 grid grid-cols-2 gap-x-2 gap-y-1">
                            {obra.departments.map((d, idx) => {
                              const info = DEPT_COLOR_INFO[d.color] || DEPT_COLOR_INFO['#e5e7eb'];
                              return (
                                <button
                                  key={`${d.name}-${idx}`}
                                  type="button"
                                  disabled={!permissions.canEditFieldProgress}
                                  onClick={(e) => handleCycleDeptDot(e, obra, idx)}
                                  title={`${d.name}: ${info.label}`}
                                  className="flex items-center gap-1.5 text-left py-0.5 rounded hover:bg-slate-50 cursor-pointer disabled:cursor-default min-w-0"
                                >
                                  <span className={`w-2.5 h-2.5 rounded-full shrink-0 ${info.dotClass}`} />
                                  <span className="text-[10px] font-semibold text-slate-700 truncate">
                                    {d.name}
                                  </span>
                                </button>
                              );
                            })}
                          </div>
                        )}

                        {/* Card Footer */}
                        <div className="mt-3 pt-2 border-t border-slate-100 flex items-center justify-between gap-2 text-xs text-slate-500">
                          <div className="flex items-center gap-2 font-mono tabular-nums text-[11px]">
                            <span className="text-emerald-700">{greenCount}/{obra.departments.length}</span>
                            {blockedCount > 0 && (
                              <span className="text-rose-600 font-bold">{blockedCount} bloq.</span>
                            )}
                            <span className="inline-flex items-center gap-1">
                              <MessageSquare className="w-3 h-3" />
                              {obra.commentCount || 0}
                            </span>
                          </div>

                          {permissions.canMoveObra && (
                            <div className="flex items-center gap-0.5">
                              <button
                                type="button"
                                onClick={(e) => handleReorderInCol(e, obra, colObras, -1)}
                                title="Subir en columna"
                                className="p-1 rounded hover:bg-slate-100 text-slate-500 cursor-pointer"
                              >
                                <ArrowUp className="w-3 h-3" />
                              </button>
                              <button
                                type="button"
                                onClick={(e) => handleReorderInCol(e, obra, colObras, 1)}
                                title="Bajar en columna"
                                className="p-1 rounded hover:bg-slate-100 text-slate-500 cursor-pointer"
                              >
                                <ArrowDown className="w-3 h-3" />
                              </button>
                              {colIdx > 0 && (
                                <button
                                  type="button"
                                  onClick={(e) => handleMoveColStep(e, obra, -1)}
                                  title="Mover a columna anterior"
                                  className="p-1 rounded hover:bg-slate-100 text-slate-500 cursor-pointer"
                                >
                                  <ArrowLeft className="w-3 h-3" />
                                </button>
                              )}
                              {colIdx < columns.length - 1 && (
                                <button
                                  type="button"
                                  onClick={(e) => handleMoveColStep(e, obra, 1)}
                                  title="Mover a columna siguiente"
                                  className="p-1 rounded hover:bg-slate-100 text-slate-500 cursor-pointer"
                                >
                                  <ArrowRight className="w-3 h-3" />
                                </button>
                              )}
                            </div>
                          )}
                        </div>
                      </div>
                    );
                  })
                )}
              </div>

              {/* Add Card Button */}
              {permissions.canCreateObra && (
                <div className="p-2.5 pt-0">
                  <button
                    type="button"
                    onClick={() => handleAddObra(col.id)}
                    className="w-full py-2 px-3 rounded-lg bg-slate-300/70 hover:bg-slate-300 text-slate-800 text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Añadir obra
                  </button>
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* Modal: Nueva Columna */}
      {showNewColModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/50 flex items-center justify-center p-4">
          <form
            onSubmit={handleCreateColumn}
            className="bg-white border border-slate-200 rounded-xl p-6 w-full max-w-sm space-y-4"
          >
            <h3 className="text-base font-bold text-slate-900">Añadir nuevo estado</h3>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Nombre</label>
              <input
                type="text"
                required
                value={newColName}
                onChange={(e) => setNewColName(e.target.value)}
                placeholder="Ej: Inspección Final"
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Icono</label>
                <input
                  type="text"
                  value={newColIcon}
                  onChange={(e) => setNewColIcon(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Color</label>
                <input
                  type="color"
                  value={newColColor}
                  onChange={(e) => setNewColColor(e.target.value)}
                  className="w-full h-9 p-1 border border-slate-200 rounded-lg cursor-pointer"
                />
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowNewColModal(false)}
                className="px-4 py-2 rounded-lg border border-slate-200 text-xs font-semibold text-slate-700 cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="submit"
                className="px-4 py-2 rounded-lg bg-amber-500 text-slate-950 text-xs font-bold cursor-pointer"
              >
                Crear estado
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Modal: Editar Columna */}
      {editingCol && (
        <div className="fixed inset-0 z-50 bg-slate-950/50 flex items-center justify-center p-4">
          <form
            onSubmit={handleSaveEditedColumn}
            className="bg-white border border-slate-200 rounded-xl p-6 w-full max-w-sm space-y-4"
          >
            <h3 className="text-base font-bold text-slate-900">Editar estado</h3>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Nombre</label>
              <input
                type="text"
                required
                value={editingCol.name}
                onChange={(e) => setEditingCol({ ...editingCol, name: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Icono</label>
                <input
                  type="text"
                  value={editingCol.icon}
                  onChange={(e) => setEditingCol({ ...editingCol, icon: e.target.value })}
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Color</label>
                <input
                  type="color"
                  value={editingCol.color}
                  onChange={(e) => setEditingCol({ ...editingCol, color: e.target.value })}
                  className="w-full h-9 p-1 border border-slate-200 rounded-lg cursor-pointer"
                />
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setEditingCol(null)}
                className="px-4 py-2 rounded-lg border border-slate-200 text-xs font-semibold text-slate-700 cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="submit"
                className="px-4 py-2 rounded-lg bg-slate-900 text-white text-xs font-semibold cursor-pointer"
              >
                Guardar
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Modal: Eliminar Columna */}
      {colToDelete && (
        <div className="fixed inset-0 z-50 bg-slate-950/50 flex items-center justify-center p-4">
          <form
            onSubmit={handleConfirmDeleteColumn}
            className="bg-white border border-slate-200 rounded-xl p-6 w-full max-w-sm space-y-4"
          >
            <div className="flex items-center gap-2 text-rose-700">
              <Trash2 className="w-4 h-4" />
              <h3 className="text-base font-bold">Eliminar estado "{colToDelete.name}"</h3>
            </div>
            <p className="text-xs text-slate-600 leading-relaxed">
              Esta acción eliminará el estado y todas sus obras asociadas ({obras.filter((o) => o.colId === colToDelete.id).length}). Escribe <span className="font-mono font-bold text-slate-900">ELIMINAR</span> para confirmar.
            </p>
            <input
              type="text"
              value={deleteConfirmText}
              onChange={(e) => setDeleteConfirmText(e.target.value)}
              placeholder="ELIMINAR"
              className="w-full px-3 py-2 text-sm font-mono border border-slate-200 rounded-lg"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => {
                  setColToDelete(null);
                  setDeleteConfirmText('');
                }}
                className="px-4 py-2 rounded-lg border border-slate-200 text-xs font-semibold text-slate-700 cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={deleteConfirmText.trim().toUpperCase() !== 'ELIMINAR'}
                className="px-4 py-2 rounded-lg bg-rose-600 disabled:opacity-50 text-white text-xs font-bold cursor-pointer"
              >
                Confirmar borrado
              </button>
            </div>
          </form>
        </div>
      )}
      {/* Modal: Carga Masiva en Pendientes */}
      {showBulkModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/50 flex items-center justify-center p-4">
          <form
            onSubmit={handleBulkSubmit}
            className="bg-white border border-slate-200 rounded-xl p-6 w-full max-w-2xl space-y-4 max-h-[90vh] flex flex-col"
          >
            <div className="flex items-center justify-between gap-4">
              <div>
                <h3 className="text-base font-bold text-slate-900">
                  Carga masiva en Pendientes
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Pega 3 columnas desde Excel (ID Sites, Nombre, ID Claro) o 2 columnas (Código, Nombre). Las obras existentes se omiten automáticamente.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowBulkModal(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <label className="inline-flex items-center gap-2 text-xs text-slate-700 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={skipSameTitle}
                onChange={(e) => setSkipSameTitle(e.target.checked)}
                className="rounded border-slate-300 text-amber-500 focus:ring-amber-500"
              />
              Omitir también sitios cuyo nombre ya exista en el tablero (aunque tengan otro código)
            </label>

            <textarea
              rows={7}
              value={bulkText}
              onChange={(e) => setBulkText(e.target.value)}
              placeholder={'AR-02-JU-05015-25\tPerico 4\tJU00136'}
              className="w-full px-3 py-2 text-xs font-mono border border-slate-200 rounded-lg focus:outline-none focus:border-amber-500"
            />

            <div className="flex-1 min-h-0 overflow-y-auto border border-slate-200 rounded-lg divide-y divide-slate-100 max-h-48">
              {parsedBulkRows.length === 0 ? (
                <div className="p-4 text-xs text-slate-400 text-center">
                  Pega al menos una fila para previsualizar.
                </div>
              ) : (
                parsedBulkRows.map((row, i) => (
                  <div
                    key={`${row.code}-${i}`}
                    className="px-3 py-2 flex items-center justify-between gap-3 text-xs"
                  >
                    <div className="min-w-0 flex items-center gap-2">
                      <span className="font-mono font-bold text-slate-800">{row.code}</span>
                      <span className="text-slate-600 truncate">{row.title}</span>
                    </div>
                    <span
                      className={`font-semibold shrink-0 ${
                        row.exists ? 'text-slate-400' : 'text-emerald-700'
                      }`}
                    >
                      {row.exists ? 'Ya existe (omitir)' : 'Nueva (agregar)'}
                    </span>
                  </div>
                ))
              )}
            </div>

            <div className="flex items-center justify-between gap-3 pt-2">
              <span className="text-xs text-slate-500 tabular-nums">
                {parsedBulkRows.filter((r) => !r.exists && r.code).length} nueva(s) ·{' '}
                {parsedBulkRows.filter((r) => r.exists && r.code).length} omitida(s)
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setShowBulkModal(false)}
                  className="px-4 py-2 rounded-lg border border-slate-200 text-xs font-semibold text-slate-700 cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={!!busyAction || parsedBulkRows.filter((r) => !r.exists && r.code).length === 0}
                  className="px-4 py-2 rounded-lg bg-amber-500 hover:bg-amber-600 disabled:opacity-50 text-slate-950 text-xs font-bold cursor-pointer"
                >
                  Agregar nuevas a Pendientes
                </button>
              </div>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
