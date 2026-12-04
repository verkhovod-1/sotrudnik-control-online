
import { useState, useEffect, useRef } from 'react';
import type { User } from '../types';
import { supabase } from '../lib/supabase';
import { getMSKDateString } from '../store';
import SearchBar from './SearchBar';
import {
  formatFileSize,
  getFileIcon,
  isAllowedFile,
} from '../utils/files';

interface CalendarAttachment {
  name: string;
  size: number;
  type: string;
  file_path: string;
}

interface CalendarNoteView {
  id: string;
  userId: string;
  title: string;
  date: string;
  time: string;
  recurring: boolean;
  remindDaysBefore: number;
  taskId: string | null;
  attachments: CalendarAttachment[];
}

interface CalendarProps {
  user: User;
}

function mapNote(row: any): CalendarNoteView {
  return {
    id: row.id,
    userId: row.user_id,
    title: row.title || '',
    date: row.date,
    time: row.time || '',
    recurring: Boolean(row.recurring),
    remindDaysBefore: Number(row.remind_days_before ?? 1),
    taskId: row.task_id || null,
    attachments: Array.isArray(row.attachments)
      ? row.attachments
      : [],
  };
}

function getDaysBetween(from: string, to: string): number {
  const [fy, fm, fd] = from.split('-').map(Number);
  const [ty, tm, td] = to.split('-').map(Number);

  const first = Date.UTC(fy, fm - 1, fd);
  const second = Date.UTC(ty, tm - 1, td);

  return Math.round((second - first) / 86400000);
}

export default function Calendar({ user }: CalendarProps) {
  const [notes, setNotes] = useState<CalendarNoteView[]>([]);
  const [currentMonth, setCurrentMonth] = useState(new Date());
  const [selectedDate, setSelectedDate] = useState<string | null>(null);
  const [showAddNote, setShowAddNote] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [darkTheme, setDarkTheme] = useState(
    document.documentElement.dataset.theme === 'dark'
  );

  const processedReminders = useRef(new Set<string>());

  useEffect(() => {
    const updateTheme = () => {
      setDarkTheme(document.documentElement.dataset.theme === 'dark');
    };

    updateTheme();

    const observer = new MutationObserver(updateTheme);
    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['data-theme'],
    });

    return () => observer.disconnect();
  }, []);

  const mobileText = darkTheme ? 'max-md:text-slate-100' : 'max-md:text-gray-800';
  const mobileMuted = darkTheme ? 'max-md:text-slate-400' : 'max-md:text-gray-500';
  const mobileCard = darkTheme
    ? 'max-md:bg-[#111a2d] max-md:border-[#263653] max-md:text-slate-100'
    : 'max-md:bg-white max-md:border-slate-200 max-md:text-gray-800';

  const loadNotes = async () => {
    const { data, error: loadError } = await supabase
      .from('calendar_notes')
      .select('*')
      .eq('user_id', user.id)
      .order('date', { ascending: true });

    if (loadError) {
      console.error('Ошибка загрузки календаря:', loadError);
      setError('Не удалось загрузить заметки');
      return;
    }

    setError('');
    setNotes((data || []).map(mapNote));
  };

  useEffect(() => {
    let cancelled = false;

    const load = async () => {
      setLoading(true);

      const { data, error: loadError } = await supabase
        .from('calendar_notes')
        .select('*')
        .eq('user_id', user.id)
        .order('date', { ascending: true });

      if (cancelled) return;

      if (loadError) {
        console.error('Ошибка загрузки календаря:', loadError);
        setError('Не удалось загрузить заметки');
      } else {
        setError('');
        setNotes((data || []).map(mapNote));
      }

      setLoading(false);
    };

    processedReminders.current.clear();
    load();

    return () => {
      cancelled = true;
    };
  }, [user.id]);

  // Автоматическое создание задач-напоминаний.
  useEffect(() => {
    let cancelled = false;

    const processReminders = async () => {
      const today = getMSKDateString();

      for (const note of notes) {
        if (cancelled) return;
        if (note.taskId) continue;
        if (processedReminders.current.has(note.id)) continue;

        const daysUntil = getDaysBetween(today, note.date);

        if (daysUntil !== note.remindDaysBefore) continue;

        processedReminders.current.add(note.id);

        const deadlineDate = new Date(
          `${note.date}T${note.time || '09:00'}:00`
        );

        const { data: task, error: taskError } = await supabase
          .from('tasks')
          .insert({
            title: `📅 Напоминание: ${note.title}`,
            description:
              `Автоматически созданная задача из календаря. Заметка на ${note.date}`,
            assignee_id: user.id,
            creator_id: user.id,
            deadline: deadlineDate.toISOString(),
            completed: false,
            attachments: [],
          })
          .select('id')
          .single();

        if (cancelled) return;

        if (taskError || !task) {
          console.error('Ошибка создания задачи-напоминания:', taskError);
          processedReminders.current.delete(note.id);
          continue;
        }

        const { error: updateError } = await supabase
          .from('calendar_notes')
          .update({ task_id: task.id })
          .eq('id', note.id)
          .eq('user_id', user.id);

        if (updateError) {
          console.error('Ошибка сохранения напоминания:', updateError);

          await supabase
            .from('tasks')
            .delete()
            .eq('id', task.id)
            .eq('creator_id', user.id);

          processedReminders.current.delete(note.id);
        } else {
          await loadNotes();
        }
      }
    };

    if (notes.length > 0) {
      processReminders();
    }

    return () => {
      cancelled = true;
    };
  }, [notes, user.id]);

  const filteredNotes = searchQuery.trim()
    ? notes.filter((n) =>
        n.title.toLowerCase().includes(searchQuery.toLowerCase())
      )
    : notes;

  const year = currentMonth.getFullYear();
  const month = currentMonth.getMonth();
  const todayStr = getMSKDateString();

  const firstDay = new Date(year, month, 1);
  const lastDay = new Date(year, month + 1, 0);
  const startDayOfWeek =
    firstDay.getDay() === 0 ? 6 : firstDay.getDay() - 1;

  const daysInMonth = lastDay.getDate();
  const calendarDays: (number | null)[] = [];

  for (let i = 0; i < startDayOfWeek; i++) {
    calendarDays.push(null);
  }

  for (let i = 1; i <= daysInMonth; i++) {
    calendarDays.push(i);
  }

  const getDateString = (day: number) =>
    `${year}-${String(month + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;

  const getNotesForDay = (day: number) => {
    const dateStr = getDateString(day);
    return filteredNotes.filter((n) => n.date === dateStr);
  };

  const prevMonth = () =>
    setCurrentMonth(new Date(year, month - 1, 1));

  const nextMonth = () =>
    setCurrentMonth(new Date(year, month + 1, 1));

  const monthNames = [
    'Январь', 'Февраль', 'Март', 'Апрель', 'Май', 'Июнь',
    'Июль', 'Август', 'Сентябрь', 'Октябрь', 'Ноябрь', 'Декабрь',
  ];

  const dayNames = ['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Вс'];

  const selectedNotes = selectedDate
    ? filteredNotes.filter((n) => n.date === selectedDate)
    : [];

  const deleteNote = async (note: CalendarNoteView) => {
    if (!confirm('Удалить эту заметку?')) return;

    const { error: deleteError } = await supabase
      .from('calendar_notes')
      .delete()
      .eq('id', note.id)
      .eq('user_id', user.id);

    if (deleteError) {
      console.error('Ошибка удаления заметки:', deleteError);
      alert('Не удалось удалить заметку');
      return;
    }

    if (note.attachments.length > 0) {
      const paths = note.attachments
        .map((a) => a.file_path)
        .filter(Boolean);

      if (paths.length > 0) {
        const { error: storageError } = await supabase.storage
          .from('synchron-calendar')
          .remove(paths);

        if (storageError) {
          console.error('Ошибка удаления файлов:', storageError);
        }
      }
    }

    processedReminders.current.delete(note.id);
    await loadNotes();
  };

  const removeAttachment = async (
    note: CalendarNoteView,
    index: number
  ) => {
    const attachment = note.attachments[index];
    if (!attachment) return;

    const updatedAttachments = note.attachments.filter(
      (_, i) => i !== index
    );

    const { error: updateError } = await supabase
      .from('calendar_notes')
      .update({ attachments: updatedAttachments })
      .eq('id', note.id)
      .eq('user_id', user.id);

    if (updateError) {
      console.error('Ошибка обновления вложений:', updateError);
      alert('Не удалось удалить вложение');
      return;
    }

    if (attachment.file_path) {
      const { error: storageError } = await supabase.storage
        .from('synchron-calendar')
        .remove([attachment.file_path]);

      if (storageError) {
        console.error('Ошибка удаления файла:', storageError);
      }
    }

    await loadNotes();
  };

  const downloadAttachment = async (attachment: CalendarAttachment) => {
    const { data, error: urlError } = await supabase.storage
      .from('synchron-calendar')
      .createSignedUrl(attachment.file_path, 60);

    if (urlError || !data?.signedUrl) {
      console.error('Ошибка получения ссылки:', urlError);
      alert('Не удалось открыть файл');
      return;
    }

    const link = document.createElement('a');
    link.href = data.signedUrl;
    link.download = attachment.name;
    link.target = '_blank';
    document.body.appendChild(link);
    link.click();
    link.remove();
  };

  return (
    <div
      className={`w-full max-w-full min-w-0 box-border overflow-x-hidden mx-auto min-h-full rounded-2xl md:max-w-6xl md:overflow-visible md:rounded-none ${
        darkTheme
          ? 'bg-[#090d1b] text-slate-100 md:bg-transparent md:text-gray-800'
          : 'bg-slate-50 text-gray-800 md:bg-transparent'
      }`}
    >
      <div className="px-3 pt-3 pb-5 sm:px-4 md:px-0 md:pt-0">
        <div className="mb-4 max-w-md">
          <SearchBar
            value={searchQuery}
            onChange={setSearchQuery}
            placeholder="Поиск заметок..."
          />
        </div>

        {error && (
          <div className="mb-4 p-3 rounded-xl border border-red-200 bg-red-50 text-red-700 text-sm">
            {error}
          </div>
        )}

        {loading ? (
          <div className={`rounded-xl border p-8 text-center text-sm ${mobileCard} md:card-light md:border-0 md:text-gray-500`}>
            Загрузка календаря...
          </div>
        ) : (
          <div className="flex flex-col lg:flex-row gap-4 md:gap-6">
            <div className="flex-1 min-w-0">
              <div className={`rounded-2xl border p-3 sm:p-4 shadow-sm ${mobileCard} md:card-light md:border-0`}>
                <div className="flex items-center justify-between mb-4">
                  <button
                    type="button"
                    onClick={prevMonth}
                    aria-label="Предыдущий месяц"
                    className={`w-10 h-10 flex items-center justify-center rounded-xl border transition active:scale-95 ${
                      darkTheme
                        ? 'max-md:bg-[#1b2942] max-md:border-[#344767] max-md:text-slate-200'
                        : 'max-md:bg-slate-50 max-md:border-slate-200 max-md:text-gray-600'
                    } hover:bg-gray-100 hover:text-gray-800`}
                  >
                    <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
                    </svg>
                  </button>

                  <h3 className={`font-bold text-base sm:text-lg ${mobileText} md:text-gray-800`}>
                    {monthNames[month]} {year}
                  </h3>

                  <button
                    type="button"
                    onClick={nextMonth}
                    aria-label="Следующий месяц"
                    className={`w-10 h-10 flex items-center justify-center rounded-xl border transition active:scale-95 ${
                      darkTheme
                        ? 'max-md:bg-[#1b2942] max-md:border-[#344767] max-md:text-slate-200'
                        : 'max-md:bg-slate-50 max-md:border-slate-200 max-md:text-gray-600'
                    } hover:bg-gray-100 hover:text-gray-800`}
                  >
                    <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
                    </svg>
                  </button>
                </div>

                <div className="grid grid-cols-7 gap-1 mb-2">
                  {dayNames.map((d) => (
                    <div
                      key={d}
                      className={`text-center text-xs font-semibold py-2 ${mobileMuted} md:text-gray-500`}
                    >
                      {d}
                    </div>
                  ))}
                </div>

                <div className="grid grid-cols-7 gap-1">
                  {calendarDays.map((day, idx) => {
                    if (day === null) {
                      return <div key={idx} className="aspect-square" />;
                    }

                    const dateStr = getDateString(day);
                    const dayNotes = getNotesForDay(day);
                    const isToday = dateStr === todayStr;
                    const isSelected = dateStr === selectedDate;

                    return (
                      <button
                        type="button"
                        key={idx}
                        onClick={() => setSelectedDate(dateStr)}
                        aria-label={`${day} ${monthNames[month]}`}
                        className={`aspect-square min-w-0 rounded-xl flex flex-col items-center justify-center text-sm font-medium transition relative active:scale-95 ${
                          isToday
                            ? 'bg-indigo-600 border border-indigo-500 text-white shadow-sm'
                            : isSelected
                            ? darkTheme
                              ? 'max-md:bg-purple-500/20 max-md:border-purple-400 max-md:text-purple-200 bg-purple-100 border border-purple-300 text-purple-700'
                              : 'bg-purple-100 border border-purple-300 text-purple-700'
                            : darkTheme
                            ? 'max-md:text-slate-300 max-md:hover:bg-[#1b2942] hover:bg-gray-50 text-gray-700'
                            : 'text-gray-700 hover:bg-gray-50'
                        }`}
                      >
                        <span>{day}</span>

                        {dayNotes.length > 0 && (
                          <div className="absolute bottom-1 flex gap-0.5">
                            {dayNotes.slice(0, 3).map((n, i) => (
                              <div
                                key={`${n.id}-${i}`}
                                className={`w-1.5 h-1.5 rounded-full ${
                                  n.recurring ? 'bg-amber-500' : 'bg-indigo-500'
                                }`}
                              />
                            ))}
                          </div>
                        )}
                      </button>
                    );
                  })}
                </div>

                <div className={`flex flex-wrap gap-x-5 gap-y-2 mt-4 pt-3 border-t text-xs ${
                  darkTheme
                    ? 'max-md:border-[#263653] max-md:text-slate-400'
                    : 'max-md:border-slate-200 max-md:text-gray-600'
                } text-gray-600`}>
                  <span className="flex items-center gap-2">
                    <span className="w-2.5 h-2.5 rounded-full bg-indigo-500" />
                    Разовое
                  </span>
                  <span className="flex items-center gap-2">
                    <span className="w-2.5 h-2.5 rounded-full bg-amber-500" />
                    Ежемесячное
                  </span>
                  <span className="flex items-center gap-2">
                    <span className="w-2.5 h-2.5 rounded-full bg-purple-500" />
                    Выбранная дата
                  </span>
                </div>
              </div>
            </div>

            <div className="lg:w-80 min-w-0">
              <div className={`rounded-2xl border p-3 sm:p-4 shadow-sm ${mobileCard} md:card-light md:border-0`}>
                <div className="flex items-center justify-between gap-2 mb-4">
                  <h3 className={`font-semibold text-sm sm:text-base min-w-0 ${mobileText} md:text-gray-800`}>
                    {selectedDate
                      ? `Заметки на ${new Date(selectedDate + 'T00:00:00').toLocaleDateString('ru-RU', {
                          day: 'numeric',
                          month: 'long',
                        })}`
                      : 'Выберите дату'}
                  </h3>

                  {selectedDate && (
                    <button
                      type="button"
                      onClick={() => setShowAddNote(true)}
                      className="w-10 h-10 flex-shrink-0 flex items-center justify-center bg-gradient-to-r from-indigo-500 to-purple-600 text-white rounded-xl hover:from-indigo-600 hover:to-purple-700 transition shadow-md active:scale-95"
                      title="Добавить заметку"
                      aria-label="Добавить заметку"
                    >
                      <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" />
                      </svg>
                    </button>
                  )}
                </div>

                {!selectedDate ? (
                  <p className={`text-sm text-center py-8 ${mobileMuted} md:text-gray-500`}>
                    Нажмите на дату в календаре
                  </p>
                ) : selectedNotes.length === 0 ? (
                  <div className={`text-sm text-center py-8 rounded-xl border border-dashed ${
                    darkTheme
                      ? 'max-md:border-[#344767] max-md:text-slate-400'
                      : 'max-md:border-slate-300 max-md:text-gray-500'
                  } text-gray-500`}>
                    <div className="text-2xl mb-2">📅</div>
                    Нет заметок на эту дату
                  </div>
                ) : (
                  <div className="space-y-3 max-h-[55vh] overflow-y-auto overscroll-contain pr-1">
                    {selectedNotes.map((note) => (
                      <div
                        key={note.id}
                        className={`p-3 rounded-xl border shadow-sm ${
                          note.recurring
                            ? darkTheme
                              ? 'max-md:bg-amber-500/10 max-md:border-amber-500/30 bg-amber-50 border-amber-200'
                              : 'bg-amber-50 border-amber-200'
                            : darkTheme
                              ? 'max-md:bg-indigo-500/10 max-md:border-indigo-500/30 bg-indigo-50 border-indigo-200'
                              : 'bg-indigo-50 border-indigo-200'
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="flex-1 min-w-0">
                            <p className={`text-sm font-semibold break-words ${
                              darkTheme ? 'max-md:text-slate-100' : 'max-md:text-gray-800'
                            } text-gray-800`}>
                              {note.title}
                            </p>

                            <p className={`text-xs mt-2 leading-relaxed ${
                              darkTheme ? 'max-md:text-slate-400' : 'max-md:text-gray-600'
                            } text-gray-600`}>
                              {note.time && `🕐 ${note.time}`}
                              {note.recurring && ' • 🔄 Ежемесячно'}
                              {note.remindDaysBefore > 0 &&
                                ` • ⏰ За ${note.remindDaysBefore} дн.`}
                            </p>

                            {note.attachments.length > 0 && (
                              <div className="mt-3 space-y-2">
                                {note.attachments.map((att, idx) => (
                                  <div
                                    key={`${att.file_path}-${idx}`}
                                    className={`flex items-center gap-2 p-2 rounded-lg border ${
                                      darkTheme
                                        ? 'max-md:bg-[#0b1324] max-md:border-[#344767]'
                                        : 'max-md:bg-white max-md:border-slate-200'
                                    } bg-white`}
                                  >
                                    <span className="text-base flex-shrink-0">
                                      {getFileIcon(att.name)}
                                    </span>

                                    <button
                                      type="button"
                                      onClick={() => downloadAttachment(att)}
                                      className="flex-1 min-w-0 text-left"
                                    >
                                      <span className={`text-xs font-medium truncate block ${
                                        darkTheme ? 'max-md:text-indigo-300' : 'max-md:text-indigo-600'
                                      } text-indigo-600`}>
                                        {att.name}
                                      </span>
                                      <span className={`text-xs ${
                                        darkTheme ? 'max-md:text-slate-500' : 'max-md:text-gray-500'
                                      } text-gray-500`}>
                                        {formatFileSize(att.size)}
                                      </span>
                                    </button>

                                    <button
                                      type="button"
                                      onClick={() => removeAttachment(note, idx)}
                                      className="w-9 h-9 flex-shrink-0 flex items-center justify-center rounded-lg text-gray-400 hover:text-red-500 hover:bg-red-50 transition"
                                      title="Удалить вложение"
                                      aria-label="Удалить вложение"
                                    >
                                      <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                                      </svg>
                                    </button>
                                  </div>
                                ))}
                              </div>
                            )}
                          </div>

                          <div className="flex gap-1 flex-shrink-0">
                            <NoteAttachButton
                              userId={user.id}
                              note={note}
                              onAttached={loadNotes}
                              darkTheme={darkTheme}
                            />

                            <button
                              type="button"
                              onClick={() => deleteNote(note)}
                              className="w-9 h-9 flex items-center justify-center rounded-lg text-gray-400 hover:text-red-500 hover:bg-red-50 transition"
                              title="Удалить заметку"
                              aria-label="Удалить заметку"
                            >
                              <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                              </svg>
                            </button>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        )}
      </div>

      {showAddNote && selectedDate && (
        <AddNoteModal
          user={user}
          date={selectedDate}
          darkTheme={darkTheme}
          onClose={() => setShowAddNote(false)}
          onAdded={async () => {
            setShowAddNote(false);
            await loadNotes();
          }}
        />
      )}
    </div>
  );
}

function AddNoteModal({
  user,
  date,
  darkTheme,
  onClose,
  onAdded,
}: {
  user: User;
  date: string;
  darkTheme: boolean;
  onClose: () => void;
  onAdded: () => void;
}) {
  const [title, setTitle] = useState('');
  const [time, setTime] = useState('');
  const [recurring, setRecurring] = useState(false);
  const [remindDaysBefore, setRemindDaysBefore] = useState(1);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!title.trim()) return;

    setSaving(true);
    setError('');

    const { error: insertError } = await supabase
      .from('calendar_notes')
      .insert({
        user_id: user.id,
        title: title.trim(),
        date,
        time: time || null,
        recurring,
        remind_days_before: remindDaysBefore,
        task_id: null,
        attachments: [],
      });

    setSaving(false);

    if (insertError) {
      console.error('Ошибка создания заметки:', insertError);
      setError('Не удалось сохранить заметку');
      return;
    }

    onAdded();
  };

  return (
    <div className="fixed inset-0 bg-black/60 backdrop-blur-sm z-50 flex items-end sm:items-center justify-center p-0 sm:p-4">
      <div className={`w-full max-w-md max-h-[92dvh] overflow-y-auto rounded-t-3xl sm:rounded-2xl p-5 sm:p-6 shadow-2xl ${
        darkTheme
          ? 'bg-[#111a2d] text-slate-100 border border-[#263653]'
          : 'bg-white text-gray-800'
      }`}>
        <div className="w-10 h-1 rounded-full bg-gray-400/40 mx-auto mb-4 sm:hidden" />

        <div className="flex items-start justify-between gap-3 mb-5">
          <div className="min-w-0">
            <h3 className={`text-lg sm:text-xl font-bold ${
              darkTheme ? 'text-slate-100' : 'text-gray-800'
            }`}>
              Новая заметка
            </h3>
            <p className={`text-sm mt-1 ${
              darkTheme ? 'text-slate-400' : 'text-gray-500'
            }`}>
              {new Date(date + 'T00:00:00').toLocaleDateString('ru-RU', {
                day: 'numeric',
                month: 'long',
                year: 'numeric',
              })}
            </p>
          </div>

          <button
            type="button"
            onClick={onClose}
            disabled={saving}
            className={`w-9 h-9 flex-shrink-0 flex items-center justify-center rounded-xl transition ${
              darkTheme
                ? 'bg-[#1b2942] text-slate-300 hover:bg-[#263653]'
                : 'bg-slate-100 text-gray-500 hover:bg-slate-200'
            }`}
            aria-label="Закрыть"
          >
            <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className={`block text-sm font-medium mb-2 ${
              darkTheme ? 'text-slate-300' : 'text-gray-700'
            }`}>
              Название заметки
            </label>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Например: Совещание"
              className={`w-full min-w-0 px-4 py-3 border rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-indigo-400 ${
                darkTheme
                  ? 'bg-[#0b1324] border-[#344767] text-slate-100 placeholder:text-slate-500'
                  : 'bg-white border-gray-300 text-gray-800 placeholder:text-gray-400'
              }`}
              required
            />
          </div>

          <div>
            <label className={`block text-sm font-medium mb-2 ${
              darkTheme ? 'text-slate-300' : 'text-gray-700'
            }`}>
              Время (необязательно)
            </label>

            <TimeWheelPicker
              value={time}
              onChange={setTime}
              darkTheme={darkTheme}
            />
          </div>

          <label className={`flex items-center gap-3 p-3 rounded-xl border cursor-pointer ${
            darkTheme
              ? 'bg-[#0b1324] border-[#344767] text-slate-200'
              : 'bg-slate-50 border-slate-200 text-gray-700'
          }`}>
            <input
              type="checkbox"
              checked={recurring}
              onChange={(e) => setRecurring(e.target.checked)}
              className="w-5 h-5 rounded border-gray-300 text-indigo-500 focus:ring-indigo-400"
            />
            <span className="text-sm font-medium">
              Повторять ежемесячно
            </span>
          </label>

          <div>
            <label className={`block text-sm font-medium mb-2 ${
              darkTheme ? 'text-slate-300' : 'text-gray-700'
            }`}>
              Напомнить за сколько дней до события?
            </label>
            <input
              type="number"
              value={remindDaysBefore}
              onChange={(e) =>
                setRemindDaysBefore(
                  Math.max(0, Math.min(30, parseInt(e.target.value) || 0))
                )
              }
              min={0}
              max={30}
              className={`w-full min-w-0 px-4 py-3 border rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-indigo-400 ${
                darkTheme
                  ? 'bg-[#0b1324] border-[#344767] text-slate-100'
                  : 'bg-white border-gray-300 text-gray-800'
              }`}
            />
            <p className={`text-xs mt-1 ${
              darkTheme ? 'text-slate-500' : 'text-gray-500'
            }`}>
              0 — напомнить в день события
            </p>
          </div>

          {error && (
            <p className="text-sm text-red-500 bg-red-500/10 rounded-lg p-3">
              {error}
            </p>
          )}

          <div className="flex flex-col-reverse sm:flex-row gap-3 pt-2 pb-2">
            <button
              type="button"
              onClick={onClose}
              disabled={saving}
              className={`flex-1 min-h-12 py-3 border rounded-xl transition font-medium ${
                darkTheme
                  ? 'border-[#344767] text-slate-300 hover:bg-[#1b2942]'
                  : 'border-gray-300 text-gray-700 hover:bg-gray-50'
              }`}
            >
              Отмена
            </button>

            <button
              type="submit"
              disabled={saving || !title.trim()}
              className="flex-1 min-h-12 py-3 bg-gradient-to-r from-indigo-500 to-purple-600 text-white rounded-xl hover:from-indigo-600 hover:to-purple-700 transition font-semibold shadow-md disabled:opacity-50"
            >
              {saving ? 'Сохранение...' : 'Сохранить'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

function NoteAttachButton({
  userId,
  note,
  onAttached,
  darkTheme,
}: {
  userId: string;
  note: CalendarNoteView;
  onAttached: () => void | Promise<void>;
  darkTheme: boolean;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);

  const handleFileChange = async (
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!isAllowedFile(file.name)) {
      alert('Формат файла не поддерживается');
      e.target.value = '';
      return;
    }

    setUploading(true);

    const safeName = file.name.replace(/[^\w.\-а-яА-ЯёЁ]/g, '_');
    const filePath =
      `${userId}/${note.id}-${crypto.randomUUID()}-${safeName}`;

    try {
      const { error: uploadError } = await supabase.storage
        .from('synchron-calendar')
        .upload(filePath, file, {
          contentType: file.type || 'application/octet-stream',
          upsert: false,
        });

      if (uploadError) throw uploadError;

      const newAttachment: CalendarAttachment = {
        name: file.name,
        size: file.size,
        type: file.type,
        file_path: filePath,
      };

      const updatedAttachments = [
        ...note.attachments,
        newAttachment,
      ];

      const { error: updateError } = await supabase
        .from('calendar_notes')
        .update({ attachments: updatedAttachments })
        .eq('id', note.id)
        .eq('user_id', userId);

      if (updateError) {
        await supabase.storage
          .from('synchron-calendar')
          .remove([filePath]);

        throw updateError;
      }

      await onAttached();
    } catch (error) {
      console.error('Ошибка загрузки файла:', error);
      alert('Не удалось прикрепить файл');
    } finally {
      setUploading(false);
      e.target.value = '';
    }
  };

  return (
    <>
      <input
        ref={inputRef}
        type="file"
        onChange={handleFileChange}
        className="hidden"
      />

      <button
        type="button"
        disabled={uploading}
        onClick={() => inputRef.current?.click()}
        className={`w-9 h-9 flex items-center justify-center rounded-lg transition disabled:opacity-50 ${
          darkTheme
            ? 'text-slate-400 hover:text-indigo-300 hover:bg-indigo-500/10'
            : 'text-gray-400 hover:text-indigo-600 hover:bg-indigo-50'
        }`}
        title={uploading ? 'Загрузка...' : 'Прикрепить файл'}
        aria-label="Прикрепить файл"
      >
        {uploading ? (
          <span className="text-xs">...</span>
        ) : (
          <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15.172 7l-6.586 6.586a2 2 0 102.828 2.828l6.414-6.586a4 4 0 00-5.656-5.656l-6.415 6.585a6 6 0 108.486 8.486L20.5 13" />
          </svg>
        )}
      </button>
    </>
  );
}

function TimeWheelPicker({
  value,
  onChange,
  darkTheme,
}: {
  value: string;
  onChange: (value: string) => void;
  darkTheme: boolean;
}) {
  const initialHour = value ? Number(value.split(':')[0]) : 9;
  const initialMinute = value ? Number(value.split(':')[1]) : 0;

  const [hour, setHour] = useState(initialHour);
  const [minute, setMinute] = useState(initialMinute);

  useEffect(() => {
    if (!value) return;

    const [h, m] = value.split(':').map(Number);

    if (Number.isInteger(h) && h >= 0 && h <= 23) {
      setHour(h);
    }

    if (Number.isInteger(m) && m >= 0 && m <= 59) {
      setMinute(m);
    }
  }, [value]);

  const updateHour = (nextHour: number) => {
    setHour(nextHour);
    onChange(
      `${String(nextHour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`
    );
  };

  const updateMinute = (nextMinute: number) => {
    setMinute(nextMinute);
    onChange(
      `${String(hour).padStart(2, '0')}:${String(nextMinute).padStart(2, '0')}`
    );
  };

  const panelClass = darkTheme
    ? 'bg-[#0b1324] border-[#344767]'
    : 'bg-slate-50 border-slate-200';

  return (
    <div>
      <div className={`rounded-2xl border p-3 ${panelClass}`}>
        <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-3">
          <div className="min-w-0">
            <p className={`text-xs text-center mb-2 font-medium ${
              darkTheme ? 'text-slate-400' : 'text-gray-500'
            }`}>
              Часы
            </p>

            <TimeWheelColumn
              values={Array.from({ length: 24 }, (_, i) => i)}
              selected={hour}
              onChange={updateHour}
              darkTheme={darkTheme}
            />
          </div>

          <div className={`text-2xl font-bold mt-5 ${
            darkTheme ? 'text-indigo-300' : 'text-indigo-600'
          }`}>
            :
          </div>

          <div className="min-w-0">
            <p className={`text-xs text-center mb-2 font-medium ${
              darkTheme ? 'text-slate-400' : 'text-gray-500'
            }`}>
              Минуты
            </p>

            <TimeWheelColumn
              values={Array.from({ length: 60 }, (_, i) => i)}
              selected={minute}
              onChange={updateMinute}
              darkTheme={darkTheme}
            />
          </div>
        </div>

        <div className={`text-center text-xs mt-2 ${
          darkTheme ? 'text-slate-500' : 'text-gray-400'
        }`}>
          Прокрутите барабаны, чтобы выбрать время
        </div>
      </div>

      <div className="flex items-center justify-between mt-2">
        <span className={`text-xs ${
          darkTheme ? 'text-slate-400' : 'text-gray-500'
        }`}>
          {value ? 'Выбрано время:' : 'Время не задано'}
        </span>

        {value && (
          <button
            type="button"
            onClick={() => {
              setHour(9);
              setMinute(0);
              onChange('');
            }}
            className={`text-xs font-medium ${
              darkTheme
                ? 'text-indigo-300 hover:text-indigo-200'
                : 'text-indigo-600 hover:text-indigo-700'
            }`}
          >
            Сбросить
          </button>
        )}
      </div>
    </div>
  );
}

function TimeWheelColumn({
  values,
  selected,
  onChange,
  darkTheme,
}: {
  values: number[];
  selected: number;
  onChange: (value: number) => void;
  darkTheme: boolean;
}) {
  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = selected * 44;
    }
  }, []);

  const handleScroll = () => {
    const element = scrollRef.current;
    if (!element) return;

    const index = Math.max(
      0,
      Math.min(
        values.length - 1,
        Math.round(element.scrollTop / 44)
      )
    );

    const nextValue = values[index];

    if (nextValue !== selected) {
      onChange(nextValue);
    }
  };

  return (
    <div className="relative h-[176px]">
      <div
        className={`absolute inset-x-0 top-1/2 -translate-y-1/2 h-11 rounded-xl border pointer-events-none z-10 ${
          darkTheme
            ? 'bg-indigo-500/15 border-indigo-400/40'
            : 'bg-indigo-50 border-indigo-200'
        }`}
      />

      <div
        ref={scrollRef}
        onScroll={handleScroll}
        className="h-full overflow-y-auto snap-y snap-mandatory overscroll-contain text-center [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
        style={{
          paddingTop: '66px',
          paddingBottom: '66px',
        }}
      >
        {values.map((number) => (
          <div
            key={number}
            onClick={() => {
              const element = scrollRef.current;
              if (element) {
                element.scrollTo({
                  top: number * 44,
                  behavior: 'smooth',
                });
              }
              onChange(number);
            }}
            className={`h-11 snap-center flex items-center justify-center text-lg font-semibold tabular-nums cursor-pointer select-none transition-colors ${
              number === selected
                ? darkTheme
                  ? 'text-indigo-200'
                  : 'text-indigo-700'
                : darkTheme
                  ? 'text-slate-500'
                  : 'text-gray-400'
            }`}
          >
            {String(number).padStart(2, '0')}
          </div>
        ))}
      </div>
    </div>
  );
}
