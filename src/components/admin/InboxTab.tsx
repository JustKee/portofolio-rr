import { Mail, MailOpen, Reply, Trash2 } from 'lucide-react';
import { useEffect, useState } from 'react';
import { adminApi } from '../../lib/api';
import type { ContactMessage } from '../../types/portfolio';

interface InboxTabProps {
  onUnreadChange: (count: number) => void;
  onToast: (type: 'success' | 'error', message: string) => void;
}

function formatTimestamp(raw: string): string {
  try {
    const normalized = raw.includes('T') ? raw : `${raw.replace(' ', 'T')}Z`;
    const date = new Date(normalized);
    if (Number.isNaN(date.getTime())) return raw;
    return date.toLocaleDateString(undefined, {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return raw;
  }
}

export function InboxTab({ onUnreadChange, onToast }: InboxTabProps) {
  const [messages, setMessages] = useState<ContactMessage[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<number | null>(null);

  const loadMessages = async () => {
    setLoading(true);
    try {
      const res = await adminApi.getMessages();
      setMessages(res.messages);
      onUnreadChange(res.messages.filter((m) => !m.is_read).length);
      if (res.messages.length > 0 && selectedId === null) {
        setSelectedId(res.messages[0].id);
      }
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Failed to load messages.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadMessages();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const toggleRead = async (msg: ContactMessage, nextRead?: boolean) => {
    const target = nextRead ?? !msg.is_read;
    try {
      const res = await adminApi.markMessageRead(msg.id, target);
      const updated = messages.map((m) => (m.id === msg.id ? res.message : m));
      setMessages(updated);
      onUnreadChange(updated.filter((m) => !m.is_read).length);
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Could not update message.');
    }
  };

  const selectMessage = (msg: ContactMessage) => {
    setSelectedId(msg.id);
    setConfirmDeleteId(null);
    if (!msg.is_read) {
      void toggleRead(msg, true);
    }
  };

  const handleDelete = async (id: number) => {
    try {
      await adminApi.deleteMessage(id);
      const updated = messages.filter((m) => m.id !== id);
      setMessages(updated);
      onUnreadChange(updated.filter((m) => !m.is_read).length);
      if (selectedId === id) {
        setSelectedId(updated[0]?.id ?? null);
      }
      setConfirmDeleteId(null);
      onToast('success', 'Message deleted.');
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Could not delete message.');
    }
  };

  const selected = messages.find((m) => m.id === selectedId) || null;
  const unreadCount = messages.filter((m) => !m.is_read).length;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[var(--border)] pb-4">
        <div>
          <p className="section-kicker">CMS / 09</p>
          <h2 className="mt-1 font-display text-2xl font-bold tracking-tight text-[var(--text)]">
            Inbox
          </h2>
          <p className="mt-1 font-mono-index text-[11px] uppercase text-[var(--text-muted)]">
            {messages.length} total · {unreadCount} unread
          </p>
        </div>
        <button
          type="button"
          onClick={() => void loadMessages()}
          className="h-9 rounded-[2px] border border-[var(--border-strong)] bg-[var(--surface)] px-3.5 text-xs font-medium text-[var(--text)] hover:border-[#FFD400]"
        >
          Refresh
        </button>
      </div>

      {loading ? (
        <div className="space-y-3 rounded-[2px] border border-[var(--border)] bg-[var(--surface)] p-5">
          <div className="skeleton-bar h-12 w-full" />
          <div className="skeleton-bar h-12 w-full" />
        </div>
      ) : messages.length === 0 ? (
        <div className="rounded-[2px] border border-[var(--border)] bg-[var(--surface)] px-6 py-16 text-center">
          <p className="text-sm font-medium text-[var(--text)]">No messages yet</p>
          <p className="mt-1 text-xs text-[var(--text-muted)]">
            Submissions from your public contact form appear here.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
          <div className="overflow-hidden rounded-[2px] border border-[var(--border)] bg-[var(--surface)] lg:col-span-5">
            <ul className="divide-y divide-[var(--border)]">
              {messages.map((msg) => {
                const isSelected = msg.id === selectedId;
                return (
                  <li key={msg.id}>
                    <button
                      type="button"
                      onClick={() => selectMessage(msg)}
                      className={`w-full px-4 py-3.5 text-left transition-colors ${
                        isSelected
                          ? 'bg-[var(--bg)] underline-offset-4'
                          : 'hover:bg-[var(--bg)]'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span
                          className={`truncate text-sm ${
                            msg.is_read
                              ? 'font-normal text-[var(--text-muted)]'
                              : 'font-semibold text-[var(--text)]'
                          }`}
                        >
                          {msg.name}
                        </span>
                        {!msg.is_read ? (
                          <span className="shrink-0 bg-[#FFD400] px-1.5 py-0.5 font-mono-index text-[10px] font-medium uppercase text-[#0A0A0A]">
                            New
                          </span>
                        ) : (
                          <span className="font-mono-index shrink-0 text-[10px] uppercase text-[var(--text-muted)]">
                            Read
                          </span>
                        )}
                      </div>
                      <p className="mt-0.5 truncate text-xs text-[var(--text)]">
                        {msg.subject || 'No subject'}
                      </p>
                      <p className="mt-1 line-clamp-1 text-xs text-[var(--text-muted)]">
                        {msg.body}
                      </p>
                    </button>
                  </li>
                );
              })}
            </ul>
          </div>

          <div className="rounded-[2px] border border-[var(--border)] bg-[var(--surface)] p-5 sm:p-6 lg:col-span-7">
            {selected ? (
              <div className="flex h-full flex-col">
                <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[var(--border)] pb-4">
                  <div className="min-w-0">
                    <h3 className="font-display text-xl font-bold text-[var(--text)]">
                      {selected.subject || 'No subject'}
                    </h3>
                    <p className="mt-1 text-xs text-[var(--text-muted)]">
                      From <span className="font-medium text-[var(--text)]">{selected.name}</span> ·{' '}
                      {selected.email}
                    </p>
                    <p className="mt-1 font-mono-index text-[11px] text-[var(--text-muted)]">
                      {formatTimestamp(selected.created_at)}
                    </p>
                  </div>

                  <div className="flex shrink-0 items-center gap-2">
                    <button
                      type="button"
                      onClick={() => void toggleRead(selected)}
                      className="inline-flex h-8 items-center gap-1.5 rounded-[2px] border border-[var(--border)] bg-[var(--bg)] px-2.5 text-xs text-[var(--text)] hover:border-[#FFD400]"
                    >
                      {selected.is_read ? (
                        <>
                          <Mail className="h-3.5 w-3.5" strokeWidth={1.75} />
                          <span>Unread</span>
                        </>
                      ) : (
                        <>
                          <MailOpen className="h-3.5 w-3.5" strokeWidth={1.75} />
                          <span>Read</span>
                        </>
                      )}
                    </button>

                    {confirmDeleteId === selected.id ? (
                      <button
                        type="button"
                        onClick={() => void handleDelete(selected.id)}
                        className="inline-flex h-8 items-center rounded-[2px] bg-[#E5484D] px-3 text-xs font-semibold text-[#0A0A0A] hover:opacity-90"
                      >
                        Confirm delete
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(selected.id)}
                        aria-label="Delete message"
                        className="inline-flex h-8 w-8 items-center justify-center rounded-[2px] border border-[#E5484D] text-[#E5484D] hover:bg-[#E5484D] hover:text-[#0A0A0A]"
                      >
                        <Trash2 className="h-3.5 w-3.5" strokeWidth={1.75} />
                      </button>
                    )}
                  </div>
                </div>

                <div className="flex-1 py-6">
                  <p className="whitespace-pre-wrap text-sm leading-[1.75] text-[var(--text)]">
                    {selected.body}
                  </p>
                </div>

                <div className="border-t border-[var(--border)] pt-4">
                  <a
                    href={`mailto:${encodeURIComponent(selected.email)}?subject=${encodeURIComponent(
                      `Re: ${selected.subject || 'Your message'}`
                    )}`}
                    className="inline-flex h-9 items-center gap-2 rounded-[2px] bg-[#FFD400] px-4 text-xs font-semibold tracking-wider uppercase text-[#0A0A0A] hover:opacity-90"
                  >
                    <Reply className="h-3.5 w-3.5" strokeWidth={2} />
                    <span>Reply via email</span>
                  </a>
                </div>
              </div>
            ) : (
              <p className="py-12 text-center text-sm text-[var(--text-muted)]">
                Select a message to read.
              </p>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
