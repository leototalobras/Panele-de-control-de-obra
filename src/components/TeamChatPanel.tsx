import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  collection,
  limit,
  onSnapshot,
  orderBy,
  query,
} from 'firebase/firestore';
import {
  Hash,
  Link2,
  Plus,
  Send,
  Trash2,
  X,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import {
  createChatChannel,
  deleteChatMessage,
  sendChatMessage,
} from '../lib/workspaceActions';
import {
  ROLE_META,
  type ChatChannel,
  type ChatMessage,
  type ObraCard,
} from '../types/workspace';

interface Props {
  channels: ChatChannel[];
  obras: ObraCard[];
  onOpenObraById: (obraId: string) => void;
  compact?: boolean;
  onCloseDrawer?: () => void;
}

export function TeamChatPanel({
  channels,
  obras,
  onOpenObraById,
  compact = false,
  onCloseDrawer,
}: Props) {
  const { member, permissions } = useAuth();
  const [activeChannelId, setActiveChannelId] = useState<string>('general');
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [text, setText] = useState('');
  const [selectedObraId, setSelectedObraId] = useState<string>('');
  const [showObraPicker, setShowObraPicker] = useState(false);
  const [sending, setSending] = useState(false);

  const [showNewChannel, setShowNewChannel] = useState(false);
  const [newChName, setNewChName] = useState('');
  const [newChDesc, setNewChDesc] = useState('');

  const bottomRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (channels.length > 0 && !channels.some((c) => c.id === activeChannelId)) {
      setActiveChannelId(channels[0].id);
    }
  }, [channels, activeChannelId]);

  useEffect(() => {
    if (!activeChannelId || channels.length === 0) {
      setMessages([]);
      return;
    }
    const path = `channels/${activeChannelId}/messages`;
    const q = query(
      collection(db, path),
      orderBy('createdAt', 'desc'),
      limit(60)
    );
    const unsub = onSnapshot(
      q,
      (snap) => {
        const list = snap.docs.map((d) => d.data() as ChatMessage).reverse();
        setMessages(list);
      },
      (err) => {
        handleFirestoreError(err, OperationType.LIST, path);
      }
    );
    return unsub;
  }, [activeChannelId, channels.length]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length, activeChannelId]);

  const activeChannel = channels.find((c) => c.id === activeChannelId);
  const selectedObra = useMemo(
    () => obras.find((o) => o.id === selectedObraId) || null,
    [obras, selectedObraId]
  );

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!member || !permissions.canPostChat || !activeChannelId || !text.trim()) return;
    setSending(true);
    try {
      await sendChatMessage(member, activeChannelId, text, selectedObra);
      setText('');
      setSelectedObraId('');
      setShowObraPicker(false);
    } finally {
      setSending(false);
    }
  };

  const handleCreateChannel = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!member || !permissions.canManageChannels || !newChName.trim()) return;
    const createdId = await createChatChannel(member, newChName, newChDesc);
    setNewChName('');
    setNewChDesc('');
    setShowNewChannel(false);
    setActiveChannelId(createdId);
  };

  if (channels.length === 0) {
    return (
      <div className="h-full flex flex-col items-center justify-center p-6 text-center bg-white">
        <Hash className="w-8 h-8 text-slate-300 mb-2" />
        <p className="text-sm font-semibold text-slate-800">Sin canales configurados</p>
        <p className="text-xs text-slate-500 mt-1">
          Inicializa el tablero para crear los canales de comunicación del equipo.
        </p>
      </div>
    );
  }

  return (
    <div className={`flex h-full bg-white ${compact ? 'flex-col' : 'flex-col md:flex-row'}`}>
      {/* Channel List */}
      <div
        className={
          compact
            ? 'px-3 py-2.5 border-b border-slate-200 bg-slate-50/70 flex items-center justify-between gap-2'
            : 'w-full md:w-64 shrink-0 border-b md:border-b-0 md:border-r border-slate-200 bg-slate-50/60 flex flex-col'
        }
      >
        {compact ? (
          <>
            <div className="flex items-center gap-2 min-w-0 flex-1">
              <Hash className="w-4 h-4 text-amber-600 shrink-0" />
              <select
                value={activeChannelId}
                onChange={(e) => setActiveChannelId(e.target.value)}
                className="text-xs font-bold text-slate-900 bg-white border border-slate-200 rounded-lg px-2 py-1.5 flex-1 min-w-0"
              >
                {channels.map((c) => (
                  <option key={c.id} value={c.id}>
                    #{c.name}
                  </option>
                ))}
              </select>
            </div>
            {onCloseDrawer && (
              <button
                type="button"
                onClick={onCloseDrawer}
                className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-200/70 cursor-pointer"
                title="Cerrar chat"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </>
        ) : (
          <>
            <div className="px-4 py-3.5 border-b border-slate-200 flex items-center justify-between">
              <span className="text-xs font-bold text-slate-600 uppercase tracking-wider">
                Canales de Equipo
              </span>
              {permissions.canManageChannels && (
                <button
                  type="button"
                  onClick={() => setShowNewChannel((v) => !v)}
                  className="p-1 rounded-md text-slate-600 hover:bg-slate-200/70 cursor-pointer"
                  title="Crear canal"
                >
                  <Plus className="w-4 h-4" />
                </button>
              )}
            </div>

            {showNewChannel && (
              <form onSubmit={handleCreateChannel} className="p-3 border-b border-slate-200 bg-white space-y-2">
                <input
                  type="text"
                  required
                  value={newChName}
                  onChange={(e) => setNewChName(e.target.value)}
                  placeholder="nombre-del-canal"
                  className="w-full px-2.5 py-1.5 text-xs border border-slate-200 rounded-lg"
                />
                <input
                  type="text"
                  value={newChDesc}
                  onChange={(e) => setNewChDesc(e.target.value)}
                  placeholder="Descripción breve..."
                  className="w-full px-2.5 py-1.5 text-xs border border-slate-200 rounded-lg"
                />
                <div className="flex justify-end gap-1.5">
                  <button
                    type="button"
                    onClick={() => setShowNewChannel(false)}
                    className="px-2.5 py-1 text-xs text-slate-600 cursor-pointer"
                  >
                    Cancelar
                  </button>
                  <button
                    type="submit"
                    className="px-3 py-1 rounded-md bg-amber-500 text-slate-950 font-bold text-xs cursor-pointer"
                  >
                    Crear
                  </button>
                </div>
              </form>
            )}

            <div className="p-2 space-y-0.5 flex-1 overflow-y-auto">
              {channels.map((ch) => (
                <button
                  key={ch.id}
                  type="button"
                  onClick={() => setActiveChannelId(ch.id)}
                  className={`w-full flex items-center gap-2 px-3 py-2 rounded-lg text-left text-sm transition-colors cursor-pointer ${
                    ch.id === activeChannelId
                      ? 'bg-slate-900 text-white font-semibold'
                      : 'text-slate-700 hover:bg-slate-200/60'
                  }`}
                >
                  <Hash className="w-3.5 h-3.5 shrink-0 opacity-75" />
                  <span className="truncate">{ch.name}</span>
                </button>
              ))}
            </div>
          </>
        )}
      </div>

      {/* Messages Area */}
      <div className="flex-1 flex flex-col min-w-0 min-h-0">
        {!compact && activeChannel && (
          <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between gap-4">
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 font-bold text-slate-900 text-sm">
                <Hash className="w-4 h-4 text-amber-600" />
                <span>{activeChannel.name}</span>
              </div>
              {activeChannel.description && (
                <p className="text-xs text-slate-500 truncate mt-0.5">{activeChannel.description}</p>
              )}
            </div>
          </div>
        )}

        <div className="flex-1 overflow-y-auto p-4 space-y-3">
          {messages.length === 0 ? (
            <div className="h-full flex items-center justify-center text-center text-xs text-slate-400">
              No hay mensajes en #{activeChannel?.name || 'canal'}. Escribe el primer aviso para el equipo.
            </div>
          ) : (
            messages.map((msg) => {
              const isOwn = msg.authorUid === member?.uid;
              const canDel = permissions.canModerateChat || isOwn;
              const roleMeta = ROLE_META[msg.authorRole];

              return (
                <div
                  key={msg.id}
                  className={`flex flex-col ${isOwn ? 'items-end' : 'items-start'}`}
                >
                  <div
                    className={`max-w-[88%] rounded-xl px-3.5 py-2.5 border text-sm ${
                      isOwn
                        ? 'bg-slate-900 text-white border-slate-800'
                        : 'bg-slate-50 text-slate-900 border-slate-200'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-3 text-[11px] mb-1">
                      <div className="flex items-center gap-1.5 min-w-0">
                        <span className={`font-bold truncate ${isOwn ? 'text-amber-300' : 'text-slate-900'}`}>
                          {msg.authorName}
                        </span>
                        <span className={isOwn ? 'text-slate-400' : 'text-slate-500'}>
                          · {roleMeta?.shortLabel || msg.authorRole}
                        </span>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <span className={`font-mono tabular-nums ${isOwn ? 'text-slate-400' : 'text-slate-400'}`}>
                          {msg.createdAt?.toDate
                            ? msg.createdAt.toDate().toLocaleTimeString('es-AR', {
                                hour: '2-digit',
                                minute: '2-digit',
                              })
                            : '...'}
                        </span>
                        {canDel && (
                          <button
                            type="button"
                            onClick={() => deleteChatMessage(activeChannelId, msg.id)}
                            className="opacity-60 hover:opacity-100 hover:text-rose-400 cursor-pointer"
                            title="Eliminar mensaje"
                          >
                            <Trash2 className="w-3 h-3" />
                          </button>
                        )}
                      </div>
                    </div>

                    <p className="text-xs sm:text-sm whitespace-pre-wrap leading-relaxed break-words">
                      {msg.text}
                    </p>

                    {msg.obraRefId && (
                      <button
                        type="button"
                        onClick={() => onOpenObraById(msg.obraRefId!)}
                        className={`mt-2 w-full text-left px-2.5 py-1.5 rounded-lg border text-xs font-medium flex items-center gap-2 cursor-pointer transition-colors ${
                          isOwn
                            ? 'bg-slate-800 border-slate-700 text-amber-300 hover:bg-slate-700'
                            : 'bg-white border-slate-200 text-slate-800 hover:bg-amber-50'
                        }`}
                      >
                        <Link2 className="w-3.5 h-3.5 shrink-0" />
                        <span className="font-mono font-bold">{msg.obraRefCode}</span>
                        <span className="truncate">{msg.obraRefTitle}</span>
                      </button>
                    )}
                  </div>
                </div>
              );
            })
          )}
          <div ref={bottomRef} />
        </div>

        {/* Composer */}
        <div className="p-3 border-t border-slate-200 bg-slate-50/70">
          {selectedObra && (
            <div className="mb-2 px-2.5 py-1.5 rounded-lg bg-amber-50 border border-amber-200 flex items-center justify-between gap-2 text-xs">
              <div className="truncate text-amber-900">
                <span className="font-mono font-bold">{selectedObra.code}</span> · {selectedObra.title}
              </div>
              <button
                type="button"
                onClick={() => setSelectedObraId('')}
                className="text-amber-700 hover:text-amber-950 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {showObraPicker && (
            <div className="mb-2">
              <select
                value={selectedObraId}
                onChange={(e) => {
                  setSelectedObraId(e.target.value);
                  setShowObraPicker(false);
                }}
                className="w-full px-2.5 py-1.5 text-xs border border-slate-200 rounded-lg bg-white"
              >
                <option value="">Seleccionar obra para adjuntar...</option>
                {obras.map((o) => (
                  <option key={o.id} value={o.id}>
                    {o.code} — {o.title}
                  </option>
                ))}
              </select>
            </div>
          )}

          {permissions.canPostChat ? (
            <form onSubmit={handleSend} className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setShowObraPicker((v) => !v)}
                title="Adjuntar referencia de obra"
                className={`p-2 rounded-lg border text-slate-600 cursor-pointer shrink-0 ${
                  showObraPicker || selectedObra
                    ? 'bg-amber-50 border-amber-300 text-amber-700'
                    : 'bg-white border-slate-200 hover:bg-slate-100'
                }`}
              >
                <Link2 className="w-4 h-4" />
              </button>
              <input
                type="text"
                value={text}
                onChange={(e) => setText(e.target.value)}
                placeholder={`Mensaje en #${activeChannel?.name || 'canal'}...`}
                className="flex-1 min-w-0 px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-amber-500"
              />
              <button
                type="submit"
                disabled={sending || !text.trim()}
                className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-lg bg-amber-500 hover:bg-amber-600 disabled:opacity-50 text-slate-950 font-bold text-xs cursor-pointer shrink-0"
              >
                <Send className="w-3.5 h-3.5" />
                {!compact && <span>Enviar</span>}
              </button>
            </form>
          ) : (
            <p className="text-xs text-slate-500 text-center py-1">
              Modo solo lectura: tu rol de observador no permite enviar mensajes.
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
