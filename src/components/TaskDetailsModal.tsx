
import { useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import type { Task, User } from '../types';
import { supabase } from '../lib/supabase';
import { formatMSKDateTime } from '../store';

interface ProfileInfo {
  id: string;
  full_name: string | null;
}

interface TaskComment {
  id: string;
  author_id: string | null;
  author_name: string;
  content: string;
  created_at: string;
}

interface TaskDetailsModalProps {
  task: Task;
  user: User;
  profiles: Record<string, string>;
  assignees: ProfileInfo[];
  onClose: () => void;
  onRefresh: () => Promise<void>;
}

export default function TaskDetailsModal({
  task,
  user,
  profiles,
  assignees,
  onClose,
  onRefresh,
}: TaskDetailsModalProps) {
  const [comments, setComments] = useState<TaskComment[]>([]);
  const [commentText, setCommentText] = useState('');
  const [loadingComments, setLoadingComments] = useState(true);
  const [savingComment, setSavingComment] = useState(false);
  const [selectedAssignee, setSelectedAssignee] = useState('');
  const [delegating, setDelegating] = useState(false);
  const [updatingStatus, setUpdatingStatus] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [darkTheme, setDarkTheme] = useState(
    document.documentElement.dataset.theme === 'dark'
  );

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

  const isManager = user.role === 'admin' || user.role === 'director';
  const isAssignee = task.assigneeId === user.id;
  const canDelegate = isManager || isAssignee;
  const canChangeStatus = isManager || isAssignee;

  const assigneeName = profiles[task.assigneeId] || 'Сотрудник';
  const creatorName =
    profiles[task.creatorId] ||
    (task.creatorId === user.id ? user.name : 'Сотрудник');

  const panel = darkTheme
    ? 'bg-[#111a2d] border-[#263653] text-slate-100'
    : 'bg-white border-slate-200 text-gray-800';

  const muted = darkTheme ? 'text-slate-400' : 'text-gray-500';

  const field = darkTheme
    ? 'bg-[#0b1324] border-[#33445f] text-slate-100'
    : 'bg-slate-50 border-slate-200 text-gray-800';

  const buttonBase =
    'w-full min-h-[46px] px-4 py-3 rounded-xl text-sm font-semibold flex items-center justify-center gap-2 transition-colors disabled:opacity-50 disabled:cursor-not-allowed';

  const greenButton = darkTheme
    ? 'bg-green-600 hover:bg-green-500 active:bg-green-700 text-white'
    : 'bg-green-600 hover:bg-green-700 active:bg-green-800 text-white';

  const redButton = darkTheme
    ? 'bg-red-600 hover:bg-red-500 active:bg-red-700 text-white'
    : 'bg-red-600 hover:bg-red-700 active:bg-red-800 text-white';

  const neutralButton = darkTheme
    ? 'bg-slate-700 hover:bg-slate-600 text-slate-100 border border-slate-600'
    : 'bg-slate-100 hover:bg-slate-200 text-gray-700 border border-slate-200';

  const indigoButton = darkTheme
    ? 'bg-indigo-600 hover:bg-indigo-500 text-white'
    : 'bg-indigo-600 hover:bg-indigo-700 text-white';

  const loadComments = async () => {
    setLoadingComments(true);

    const { data, error: commentsError } = await supabase
      .from('task_comments')
      .select('*')
      .eq('task_id', task.id)
      .order('created_at', { ascending: true });

    if (commentsError) {
      setError('Не удалось загрузить комментарии: ' + commentsError.message);
    } else {
      setComments((data || []) as TaskComment[]);
    }

    setLoadingComments(false);
  };

  useEffect(() => {
    void loadComments();
  }, [task.id]);

  const handleComplete = async () => {
    if (!canChangeStatus || task.completed || updatingStatus) return;

    setUpdatingStatus(true);
    setError('');
    setMessage('');

    const { error: updateError } = await supabase
      .from('tasks')
      .update({
        completed: true,
        completed_at: new Date().toISOString(),
        not_completed: false,
      })
      .eq('id', task.id);

    if (updateError) {
      setError('Не удалось завершить задачу: ' + updateError.message);
      setUpdatingStatus(false);
      return;
    }

    setMessage('Задача успешно выполнена!');
    await onRefresh();
    setUpdatingStatus(false);
  };

  const handleNotCompleted = async () => {
    if (!canChangeStatus || updatingStatus) return;

    setUpdatingStatus(true);
    setError('');
    setMessage('');

    const { error: updateError } = await supabase
      .from('tasks')
      .update({
        completed: false,
        completed_at: null,
        not_completed: true,
      })
      .eq('id', task.id);

    if (updateError) {
      setError('Не удалось изменить статус: ' + updateError.message);
      setUpdatingStatus(false);
      return;
    }

    setMessage('Задача отмечена как невыполненная.');
    await onRefresh();
    setUpdatingStatus(false);
  };

  const handleReturnToWork = async () => {
    if (!canChangeStatus || updatingStatus) return;

    setUpdatingStatus(true);
    setError('');
    setMessage('');

    const { error: updateError } = await supabase
      .from('tasks')
      .update({
        completed: false,
        completed_at: null,
        not_completed: false,
      })
      .eq('id', task.id);

    if (updateError) {
      setError('Не удалось вернуть задачу в работу: ' + updateError.message);
      setUpdatingStatus(false);
      return;
    }

    setMessage('Задача возвращена в работу.');
    await onRefresh();
    setUpdatingStatus(false);
  };

  const handleAddComment = async (e: FormEvent) => {
    e.preventDefault();

    if (!commentText.trim() || savingComment) return;

    setSavingComment(true);
    setError('');
    setMessage('');

    const { error: insertError } = await supabase
      .from('task_comments')
      .insert({
        task_id: task.id,
        author_id: user.id,
        author_name: user.name || 'Сотрудник',
        content: commentText.trim(),
      });

    if (insertError) {
      setError('Не удалось добавить комментарий: ' + insertError.message);
    } else {
      setCommentText('');
      await loadComments();
    }

    setSavingComment(false);
  };

  // Передача задачи и уведомление нового исполнителя
  const handleDelegate = async () => {
    if (!canDelegate || !selectedAssignee || delegating) return;

    if (selectedAssignee === task.assigneeId) {
      setError('Выберите другого исполнителя.');
      return;
    }

    setDelegating(true);
    setError('');
    setMessage('');

    // 1. Передаём задачу новому исполнителю
    const { error: updateError } = await supabase.rpc('delegate_task', {
      p_task_id: task.id,
      p_new_assignee_id: selectedAssignee,
    });

    if (updateError) {
      setError('Не удалось передать задачу: ' + updateError.message);
      setDelegating(false);
      return;
    }

    // 2. Отправляем уведомление новому исполнителю
    let notificationError = '';

    try {
      const { error } = await supabase.functions.invoke(
        'send-task-notification',
        {
          body: {
            taskId: task.id,
          },
        }
      );

      if (error) {
        notificationError = error.message;
      }
    } catch (error) {
      notificationError =
        error instanceof Error ? error.message : 'Неизвестная ошибка';
    }

    // 3. Обновляем список задач
    try {
      await onRefresh();

      if (notificationError) {
        setError(
          'Задача передана, но письмо не отправлено. ' + notificationError
        );
        setDelegating(false);
        return;
      }

      setMessage(
        'Задача передана. Уведомление отправлено новому исполнителю.'
      );

      onClose();
    } catch (refreshError) {
      console.error('Ошибка обновления списка задач:', refreshError);
      setMessage(
        notificationError
          ? 'Задача передана, но письмо не отправлено: ' + notificationError
          : 'Задача передана, но список задач не удалось обновить. Обновите страницу.'
      );
      setDelegating(false);
    }
  };

  const handleDelegationSubmit = (e: FormEvent) => {
    e.preventDefault();
    void handleDelegate();
  };

  const statusColor = task.completed
    ? 'bg-green-500'
    : task.notCompleted
    ? 'bg-red-500'
    : 'bg-blue-500';

  const statusText = task.completed
    ? 'Выполнена'
    : task.notCompleted
    ? 'Не выполнена'
    : 'В работе';

  return (
    <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-0 sm:p-4">
      <div
        className={`w-full sm:max-w-2xl h-full sm:h-auto sm:max-h-[92vh] flex flex-col overflow-hidden sm:rounded-2xl shadow-2xl ${
          darkTheme ? 'bg-[#090d1b]' : 'bg-slate-50'
        }`}
      >
        {/* Заголовок */}
        <div
          className={`shrink-0 sticky top-0 z-10 border-b px-4 sm:px-6 py-4 flex items-start justify-between gap-3 ${
            darkTheme
              ? 'bg-[#111a2d] border-[#263653]'
              : 'bg-white border-slate-200'
          }`}
        >
          <div className="min-w-0">
            <p className={`text-xs font-medium mb-1 ${muted}`}>
              КАРТОЧКА ЗАДАЧИ
            </p>
            <h2
              className={`text-lg sm:text-xl font-bold break-words ${
                darkTheme ? 'text-white' : 'text-gray-900'
              }`}
            >
              {task.title}
            </h2>
          </div>

          <button
            onClick={onClose}
            className={`shrink-0 w-10 h-10 rounded-xl flex items-center justify-center text-2xl transition-colors ${
              darkTheme
                ? 'text-slate-400 hover:bg-slate-700 hover:text-white'
                : 'text-gray-500 hover:bg-slate-100 hover:text-red-500'
            }`}
            title="Закрыть"
          >
            ×
          </button>
        </div>

        {/* Содержимое карточки */}
        <div className="flex-1 min-h-0 overflow-y-auto p-4 sm:p-6 space-y-5">
          {/* Статус */}
          <div className={`rounded-xl border p-4 ${panel}`}>
            <div className="flex items-center justify-between gap-3">
              <div>
                <p className={`text-xs mb-1 ${muted}`}>ТЕКУЩИЙ СТАТУС</p>
                <div className="flex items-center gap-2">
                  <span className={`w-2.5 h-2.5 rounded-full ${statusColor}`} />
                  <span className="font-semibold text-sm">{statusText}</span>
                </div>
              </div>

              <span
                className={`text-xs font-semibold px-3 py-1.5 rounded-full ${
                  task.completed
                    ? 'bg-green-500/15 text-green-500'
                    : task.notCompleted
                    ? 'bg-red-500/15 text-red-500'
                    : 'bg-blue-500/15 text-blue-500'
                }`}
              >
                {task.completed
                  ? 'Завершена'
                  : task.notCompleted
                  ? 'Требует внимания'
                  : 'Активная'}
              </span>
            </div>
          </div>

          {/* Описание */}
          <section>
            <h3 className={`text-sm font-bold mb-2 ${muted}`}>
              Описание задачи
            </h3>
            <div
              className={`rounded-xl border p-4 text-sm leading-relaxed whitespace-pre-wrap break-words ${panel}`}
            >
              {task.description || 'Описание не добавлено.'}
            </div>
          </section>

          {/* Информация */}
          <section>
            <h3 className={`text-sm font-bold mb-2 ${muted}`}>
              Информация о задаче
            </h3>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {[
                { label: 'Исполнитель', value: assigneeName, icon: '👤' },
                { label: 'Создатель', value: creatorName, icon: '✍️' },
                {
                  label: 'Дата создания',
                  value: formatMSKDateTime(task.createdAt),
                  icon: '📅',
                },
                {
                  label: 'Срок исполнения',
                  value: formatMSKDateTime(task.deadline),
                  icon: '⏰',
                },
              ].map((item) => (
                <div
                  key={item.label}
                  className={`rounded-xl border p-3 flex items-start gap-3 ${panel}`}
                >
                  <span className="text-lg">{item.icon}</span>
                  <div className="min-w-0">
                    <p className={`text-xs mb-1 ${muted}`}>{item.label}</p>
                    <p className="text-sm font-semibold break-words">
                      {item.value}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          </section>

          {/* Управление статусом */}
          {canChangeStatus && !task.completed && (
            <section>
              <h3 className={`text-sm font-bold mb-3 ${muted}`}>
                Управление выполнением
              </h3>

              <div className="space-y-2">
                <button
                  onClick={handleComplete}
                  disabled={updatingStatus}
                  className={`${buttonBase} ${greenButton}`}
                >
                  {updatingStatus
                    ? 'Обновляем статус...'
                    : '✓ Задача выполнена'}
                </button>

                {!task.notCompleted ? (
                  <button
                    onClick={handleNotCompleted}
                    disabled={updatingStatus}
                    className={`${buttonBase} ${redButton}`}
                  >
                    ✕ Отметить как невыполненную
                  </button>
                ) : (
                  <button
                    onClick={handleReturnToWork}
                    disabled={updatingStatus}
                    className={`${buttonBase} ${neutralButton}`}
                  >
                    ↻ Вернуть в работу
                  </button>
                )}
              </div>
            </section>
          )}

          {/* Делегирование */}
          {canDelegate && (
            <section
              className={`rounded-xl border p-4 ${
                darkTheme
                  ? 'bg-indigo-950/30 border-indigo-900'
                  : 'bg-indigo-50 border-indigo-100'
              }`}
            >
              <h3
                className={`font-bold text-sm mb-2 ${
                  darkTheme ? 'text-indigo-200' : 'text-indigo-900'
                }`}
              >
                Делегирование задачи
              </h3>

              <p
                className={`text-xs leading-relaxed mb-3 ${
                  darkTheme ? 'text-slate-400' : 'text-gray-600'
                }`}
              >
                Задача будет передана новому исполнителю. Она исчезнет из ваших
                активных задач и появится в его списке. Комментарии и история сохранятся.
              </p>

              <form onSubmit={handleDelegationSubmit} className="space-y-2">
                <select
                  value={selectedAssignee}
                  onChange={(e) => setSelectedAssignee(e.target.value)}
                  className={`w-full min-h-[46px] px-3 rounded-xl border text-sm outline-none focus:ring-2 focus:ring-indigo-400 ${field}`}
                  required
                >
                  <option value="">Выберите нового исполнителя</option>
                  {assignees
                    .filter((person) => person.id !== task.assigneeId)
                    .map((person) => (
                      <option key={person.id} value={person.id}>
                        {person.full_name?.trim() || 'Сотрудник'}
                      </option>
                    ))}
                </select>

                <button
                  type="submit"
                  disabled={!selectedAssignee || delegating}
                  className={`${buttonBase} ${indigoButton}`}
                >
                  {delegating ? 'Передаём задачу...' : 'Передать задачу'}
                </button>
              </form>
            </section>
          )}

          {/* Комментарии */}
          <section>
            <div className="flex items-center justify-between gap-2 mb-3">
              <h3
                className={`text-sm font-bold ${
                  darkTheme ? 'text-slate-100' : 'text-gray-800'
                }`}
              >
                Комментарии
              </h3>

              <span
                className={`text-xs font-semibold px-2.5 py-1 rounded-full ${
                  darkTheme
                    ? 'bg-slate-800 text-slate-300'
                    : 'bg-slate-100 text-gray-600'
                }`}
              >
                {comments.length}
              </span>
            </div>

            {loadingComments ? (
              <p className={`text-sm py-3 ${muted}`}>
                Загружаем комментарии...
              </p>
            ) : comments.length === 0 ? (
              <div
                className={`rounded-xl border border-dashed p-4 text-center text-sm ${panel}`}
              >
                <p className="text-2xl mb-2">💬</p>
                <p className={muted}>Комментариев пока нет.</p>
              </div>
            ) : (
              <div className="space-y-2 max-h-64 overflow-y-auto pr-1">
                {comments.map((comment) => (
                  <div
                    key={comment.id}
                    className={`rounded-xl border p-3 ${panel}`}
                  >
                    <div className="flex justify-between gap-2 flex-wrap mb-2">
                      <span className="text-sm font-bold text-indigo-500">
                        {comment.author_name}
                      </span>
                      <span className={`text-xs ${muted}`}>
                        {formatMSKDateTime(comment.created_at)}
                      </span>
                    </div>

                    <p className="text-sm leading-relaxed whitespace-pre-wrap break-words">
                      {comment.content}
                    </p>
                  </div>
                ))}
              </div>
            )}

            <form onSubmit={handleAddComment} className="mt-3 space-y-2">
              <textarea
                value={commentText}
                onChange={(e) => setCommentText(e.target.value)}
                rows={3}
                placeholder="Напишите комментарий к задаче..."
                className={`w-full min-h-[90px] p-3 rounded-xl border text-sm resize-y outline-none focus:ring-2 focus:ring-indigo-400 ${field}`}
              />

              <button
                type="submit"
                disabled={!commentText.trim() || savingComment}
                className={`${buttonBase} ${indigoButton}`}
              >
                {savingComment ? 'Отправляем...' : 'Добавить комментарий'}
              </button>
            </form>
          </section>

          {/* Сообщения */}
          {error && (
            <div className="p-3 rounded-xl bg-red-500/10 border border-red-500/30 text-red-500 text-sm break-words">
              {error}
            </div>
          )}

          {message && (
            <div className="p-3 rounded-xl bg-green-500/10 border border-green-500/30 text-green-500 text-sm">
              {message}
            </div>
          )}

          {/* Закрытие */}
          <div className="pt-3 border-t border-slate-300/20">
            <button
              onClick={onClose}
              className={`${buttonBase} ${neutralButton}`}
            >
              Закрыть карточку
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
