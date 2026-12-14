import { MessageSquare } from 'lucide-react';
import type { BoardColumn, ObraCard } from '../types/workspace';

interface Props {
  obras: ObraCard[];
  columns: BoardColumn[];
  onSelectObra: (obra: ObraCard) => void;
}

export function ObraTableView({ obras, columns, onSelectObra }: Props) {
  const colMap = new Map(columns.map((c) => [c.id, c]));

  return (
    <div className="p-6 max-w-7xl mx-auto">
      <div className="mb-4 flex items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-slate-900">Matriz Operativa de Obras</h2>
          <p className="text-sm text-slate-600 mt-0.5">
            Vista consolidada de avance por áreas técnicas y estado actual ({obras.length} obras).
          </p>
        </div>
      </div>

      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-semibold text-slate-500">
                <th className="py-2.5 px-4">Código</th>
                <th className="py-2.5 px-3">Obra / Sitio</th>
                <th className="py-2.5 px-3">Estado</th>
                <th className="py-2.5 px-3">Fase</th>
                <th className="py-2.5 px-3">Prioridad</th>
                <th className="py-2.5 px-3">Responsable</th>
                <th className="py-2.5 px-3 text-right">Áreas OK</th>
                <th className="py-2.5 px-3 text-right">Bloqueos</th>
                <th className="py-2.5 px-4 text-right">Hilo</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-sm">
              {obras.length === 0 ? (
                <tr>
                  <td colSpan={9} className="py-10 text-center text-sm text-slate-500">
                    No hay obras que coincidan con los filtros actuales.
                  </td>
                </tr>
              ) : (
                obras.map((obra) => {
                  const col = colMap.get(obra.colId);
                  const totalDepts = obra.departments.length || 1;
                  const doneCount = obra.departments.filter((d) => d.color === '#22c55e').length;
                  const blockedCount = obra.departments.filter((d) => d.color === '#ef4444').length;

                  return (
                    <tr
                      key={obra.id}
                      onClick={() => onSelectObra(obra)}
                      className="hover:bg-amber-50/40 transition-colors cursor-pointer"
                    >
                      <td className="py-2.5 px-4 font-mono text-xs font-semibold text-slate-700 tabular-nums whitespace-nowrap">
                        {obra.code}
                      </td>
                      <td className="py-2.5 px-3 font-semibold text-slate-900 max-w-xs truncate">
                        {obra.title}
                      </td>
                      <td className="py-2.5 px-3 text-xs text-slate-700 whitespace-nowrap">
                        {col ? `${col.icon} ${col.name}` : '—'}
                      </td>
                      <td className="py-2.5 px-3 text-xs text-slate-600 whitespace-nowrap">
                        {obra.phase || '—'}
                      </td>
                      <td className="py-2.5 px-3 text-xs whitespace-nowrap">
                        <span
                          className={`font-semibold ${
                            obra.priority === 'Alta'
                              ? 'text-rose-700'
                              : obra.priority === 'Media'
                              ? 'text-amber-700'
                              : 'text-emerald-700'
                          }`}
                        >
                          {obra.priority}
                        </span>
                      </td>
                      <td className="py-2.5 px-3 text-xs text-slate-600 max-w-[160px] truncate">
                        {obra.responsible}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono text-xs text-emerald-700 tabular-nums">
                        {doneCount}/{totalDepts}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono text-xs tabular-nums">
                        {blockedCount > 0 ? (
                          <span className="font-bold text-rose-600">{blockedCount}</span>
                        ) : (
                          <span className="text-slate-400">0</span>
                        )}
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono text-xs text-slate-500 tabular-nums">
                        <span className="inline-flex items-center gap-1 justify-end">
                          <MessageSquare className="w-3.5 h-3.5" />
                          {obra.commentCount || 0}
                        </span>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
