
import { useState, useEffect } from 'react';
import type { FormEvent } from 'react';
import type { User, Task } from '../types';
import { supabase } from '../lib/supabase';
import { formatMSKDateTime } from '../store';
import SearchBar from './SearchBar';
import TaskDetailsModal from './TaskDetailsModal';

interface TasksProps {
  user: User;
  createTaskRequest: number;
  onCancelCreate?: () => void;
}

interface ProfileInfo {
  id: string;
  full_name: string | null;
}

export default function Tasks({
  user,
  createTaskRequest,
  onCancelCreate,
}: TasksProps) {
  const [tasks, setTasks] = useState<Task[]>([]);
  const [profiles, setProfiles] = useState<Record<string, string>>({});
  const [assignees, setAssignees] = useState<ProfileInfo[]>([]);
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [selectedTask, setSelectedTask] = useState<Task | null>(null);
  const [filter, setFilter] = useState<
    'all' | 'active' | 'completed' | 'notCompleted'
  >('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [darkTheme, setDarkTheme] = useState(
    () => document.documentElement.dataset.theme === 'dark'
  );

  const isManager = user.role === 'director' || user.role === 'admin';

  useEffect(() => {
    const root = document.documentElement;

    const syncTheme = () => {
      setDarkTheme(root.dataset.theme === 'dark');
    };

    syncTheme();

    const observer = new MutationObserver(syncTheme);
    observer.observe(root, {
      attributes: true,
      attributeFilter: ['data-theme'],
    });

    return () => observer.disconnect();
  }, []);

  const loadTasks = async () => {
    setLoading(true);
    setError('');

    const { data, error: tasksError } = await supabase
      .from('tasks')
      .select('*')
      .eq('assignee_id', user.id)
      .order('created_at', { ascending: false });

    if (tasksError) {
      setError('Не удалось загрузить задачи: ' + tasksError.message);
      setLoading(false);
      return;
    }

    const mappedTasks: Task[] = (data || []).map((item) => ({
      id: item.id,
      title: item.title,
      description: item.description || '',
      assigneeId: item.assignee_id || '',
      creatorId: item.creator_id || '',
      createdAt: item.created_at,
      deadline: item.deadline,
      completed: item.completed,
      notCompleted: item.not_completed ?? false,
      completedAt: item.completed_at || undefined,
      attachments: item.attachments || [],
    }));

    setTasks(mappedTasks);

    setSelectedTask((current) => {
      if (!current) return null;
      return mappedTasks.find((task) => task.id === current.id) || null;
    });

    const { data: profileData, error: profileError } = await supabase
      .rpc('get_task_assignees');

    if (profileError) {
      setError('Не удалось загрузить список сотрудников: ' + profileError.message);
      setLoading(false);
      return;
    }

    const availableProfiles = (profileData || []) as ProfileInfo[];
    setAssignees(availableProfiles);

    const profileMap: Record<string, string> = {};

    availableProfiles.forEach((profile) => {
      profileMap[profile.id] =
        profile.full_name?.trim() || 'Сотрудник';
    });

    profileMap[user.id] = user.name || 'Вы';

    setProfiles(profileMap);
    setLoading(false);
  };

  useEffect(() => {
    let active = true;

    const load = async () => {
      setLoading(true);
      setError('');

      const { data, error: tasksError } = await supabase
        .from('tasks')
        .select('*')
        .eq('assignee_id', user.id)
        .order('created_at', { ascending: false });

      if (!active) return;

      if (tasksError) {
        setError('Не удалось загрузить задачи: ' + tasksError.message);
        setLoading(false);
        return;
      }

      const mappedTasks: Task[] = (data || []).map((item) => ({
        id: item.id,
        title: item.title,
        description: item.description || '',
        assigneeId: item.assignee_id || '',
        creatorId: item.creator_id || '',
        createdAt: item.created_at,
        deadline: item.deadline,
        completed: item.completed,
        notCompleted: item.not_completed ?? false,
        completedAt: item.completed_at || undefined,
        attachments: item.attachments || [],
      }));

      setTasks(mappedTasks);

      const { data: profileData, error: profileError } = await supabase
        .rpc('get_task_assignees');

      if (!active) return;

      if (profileError) {
        setError('Не удалось загрузить список сотрудников: ' + profileError.message);
        setLoading(false);
        return;
      }

      const availableProfiles = (profileData || []) as ProfileInfo[];
      setAssignees(availableProfiles);

      const profileMap: Record<string, string> = {};

      availableProfiles.forEach((profile) => {
        profileMap[profile.id] =
          profile.full_name?.trim() || 'Сотрудник';
      });

      profileMap[user.id] = user.name || 'Вы';

      setProfiles(profileMap);
      setLoading(false);
    };

    load();

    return () => {
      active = false;
    };
  }, [user.id, user.name]);

  useEffect(() => {
    if (createTaskRequest > 0) {
      setError('');
      setShowCreateModal(true);
    }
  }, [createTaskRequest]);

  const handleCloseCreateModal = () => {
    setShowCreateModal(false);
    onCancelCreate?.();
  };

  const handleComplete = async (taskId: string) => {
    setError('');

    const { data, error: updateError } = await supabase
      .from('tasks')
      .update({
        completed: true,
        completed_at: new Date().toISOString(),
        not_completed: false,
      })
      .eq('id', taskId)
      .select()
      .single();

    if (updateError) {
      setError('Не удалось выполнить задачу: ' + updateError.message);
      return;
    }

    setTasks((previous) =>
      previous.map((task) =>
        task.id === taskId
          ? {
              ...task,
              completed: data.completed,
              completedAt: data.completed_at,
              notCompleted: false,
            }
          : task
      )
    );
  };

  const handleUncomplete = async (taskId: string) => {
    setError('');

    const { data, error: updateError } = await supabase
      .from('tasks')
      .update({
        completed: false,
        completed_at: null,
        not_completed: false,
      })
      .eq('id', taskId)
      .select()
      .single();

    if (updateError) {
      setError('Не удалось вернуть задачу в работу: ' + updateError.message);
      return;
    }

    setTasks((previous) =>
      previous.map((task) =>
        task.id === taskId
          ? {
              ...task,
              completed: data.completed,
              completedAt: undefined,
              notCompleted: false,
            }
          : task
      )
    );
  };

  const handleDelete = async (taskId: string) => {
    if (!isManager) return;

    setError('');

    const { error: deleteError } = await supabase
      .from('tasks')
      .delete()
      .eq('id', taskId);

    if (deleteError) {
      setError('Не удалось удалить задачу: ' + deleteError.message);
      return;
    }

    setTasks((previous) => previous.filter((task) => task.id !== taskId));

    setSelectedTask((current) =>
      current?.id === taskId ? null : current
    );
  };

  const handleCreate = async (
    title: string,
    description: string,
    deadline: string,
    assigneeId: string
  ) => {
    setError('');

    const { error: insertError } = await supabase
      .from('tasks')
      .insert({
        title: title.trim(),
        description: description.trim() || null,
        assignee_id: assigneeId,
        creator_id: user.id,
        deadline: new Date(deadline).toISOString(),
        completed: false,
        not_completed: false,
        attachments: [],
      });

    if (insertError) {
      setError('Не удалось создать задачу: ' + insertError.message);
      return;
    }

    setShowCreateModal(false);
    await loadTasks();
  };

  const filteredTasks = tasks.filter((task) => {
    if (filter === 'active' && (task.completed || task.notCompleted)) {
      return false;
    }

    if (filter === 'completed' && !task.completed) {
      return false;
    }

    if (filter === 'notCompleted' && !task.notCompleted) {
      return false;
    }

    if (searchQuery.trim()) {
      const query = searchQuery.toLowerCase();

      const creator =
        task.creatorId === user.id
          ? user.name || user.email || 'Вы'
          : profiles[task.creatorId] || 'Сотрудник';

      const assignee =
        profiles[task.assigneeId] ||
        (task.assigneeId === user.id ? 'Вы' : 'Сотрудник');

      const matchesTitle = task.title.toLowerCase().includes(query);
      const matchesDescription = task.description?.toLowerCase().includes(query);
      const matchesCreator = creator.toLowerCase().includes(query);
      const matchesAssignee = assignee.toLowerCase().includes(query);

      return (
        matchesTitle ||
        matchesDescription ||
        matchesCreator ||
        matchesAssignee
      );
    }

    return true;
  });

  const isOverdue = (task: Task) => {
    if (task.completed || task.notCompleted) return false;
    return new Date(task.deadline) < new Date();
  };

  const activeCount = tasks.filter(
    (task) => !task.completed && !task.notCompleted
  ).length;

  const completedCount = tasks.filter((task) => task.completed).length;
  const notCompletedCount = tasks.filter((task) => task.notCompleted).length;

  const filterOptions = [
    { value: 'all', label: 'Все', count: tasks.length },
    { value: 'active', label: 'Активные', count: activeCount },
    { value: 'completed', label: 'Выполненные', count: completedCount },
    { value: 'notCompleted', label: 'Не выполненные', count: notCompletedCount },
  ] as const;

  const mobileText = darkTheme ? 'text-slate-100' : 'text-gray-800';
  const mobileMuted = darkTheme ? 'text-slate-400' : 'text-gray-500';

  const mobileCard = darkTheme
    ? 'bg-[#111a2d] border-[#263653] text-slate-100'
    : 'bg-white border-slate-200 text-gray-800';

  return (
    <div
      className={`w-full max-w-full min-w-0 box-border overflow-x-hidden mx-auto min-h-full rounded-2xl md:max-w-6xl md:overflow-visible md:rounded-none ${
        darkTheme
          ? 'bg-[#090d1b] text-slate-100 md:bg-transparent md:text-gray-800'
          : 'bg-slate-50 text-gray-800 md:bg-transparent'
      }`}
    >
      <div className="w-full min-w-0 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 mb-5 md:mb-6">
        <div className="min-w-0 w-full">
          <h3 className={`text-xl font-bold ${mobileText} md:text-gray-800`}>
            Мои задачи
          </h3>

          <p className={`text-xs sm:text-sm mt-1 break-words ${mobileMuted} md:text-gray-600`}>
            Всего: {tasks.length} | Активных: {activeCount} | Выполнено: {completedCount} | Не выполнено: {notCompletedCount}
          </p>
        </div>
      </div>

      <div className="grid grid-cols-[repeat(2,minmax(0,1fr))] sm:grid-cols-4 gap-2 mb-5 md:hidden min-w-0 w-full">
        <div className={`min-w-0 w-full box-border rounded-xl border p-3 ${mobileCard}`}>
          <p className={`text-xs ${mobileMuted}`}>Всего задач</p>
          <p className="text-2xl font-bold mt-1">{tasks.length}</p>
        </div>

        <div className={`min-w-0 w-full box-border rounded-xl border p-3 ${mobileCard}`}>
          <p className="text-xs text-cyan-400">Активные</p>
          <p className="text-2xl font-bold mt-1 text-cyan-400">{activeCount}</p>
        </div>

        <div className={`min-w-0 w-full box-border rounded-xl border p-3 ${mobileCard}`}>
          <p className="text-xs text-emerald-400">Выполнено</p>
          <p className="text-2xl font-bold mt-1 text-emerald-400">{completedCount}</p>
        </div>

        <div className={`min-w-0 w-full box-border rounded-xl border p-3 ${mobileCard}`}>
          <p className="text-xs text-rose-400">Не выполнено</p>
          <p className="text-2xl font-bold mt-1 text-rose-400">{notCompletedCount}</p>
        </div>
      </div>

      {error && (
        <div className="w-full min-w-0 mb-4 p-3 rounded-xl bg-red-50 border border-red-200 text-red-700 text-sm break-words md:rounded-lg">
          {error}
        </div>
      )}

      <div className="w-full min-w-0 mb-4 max-w-md">
        <SearchBar
          value={searchQuery}
          onChange={setSearchQuery}
          placeholder="Поиск задач..."
        />
      </div>

      <div className="w-full min-w-0 flex gap-2 mb-4 overflow-x-auto overscroll-x-contain pb-2 md:flex-wrap md:overflow-visible">
        {filterOptions.map((option) => (
          <button
            key={option.value}
            onClick={() => setFilter(option.value)}
            className={`flex-shrink-0 px-3 py-2 rounded-xl text-xs sm:text-sm transition border md:border-transparent ${
              filter === option.value
                ? 'bg-gradient-to-r from-indigo-500/15 to-purple-500/15 text-indigo-400 border-indigo-400/40 md:bg-gradient-to-r md:from-indigo-50 md:to-purple-50 md:text-indigo-700 md:border-indigo-200'
                : darkTheme
                ? 'bg-[#111a2d] border-[#263653] text-slate-400 hover:text-white md:bg-transparent md:border-transparent md:text-gray-600'
                : 'bg-white border-slate-200 text-gray-600 hover:bg-slate-100 md:bg-transparent md:border-transparent'
            }`}
          >
            {option.label}
            <span className="ml-1.5 opacity-70">{option.count}</span>
          </button>
        ))}
      </div>

      <div className="w-full max-w-full min-w-0 max-h-[65vh] min-h-[220px] overflow-y-auto overscroll-contain pr-1 md:pr-2 space-y-3">
        {loading ? (
          <div className={`w-full min-w-0 box-border text-center py-12 rounded-xl border ${mobileCard} md:card-light md:border-0 md:text-gray-500`}>
            Загружаем задачи...
          </div>
        ) : filteredTasks.length === 0 ? (
          <div className={`w-full min-w-0 box-border text-center py-12 rounded-xl border ${mobileCard} md:card-light md:border-0`}>
            <div className="text-3xl mb-3">📋</div>
            <p className={mobileMuted}>
              {searchQuery || filter !== 'all'
                ? 'Задачи не найдены'
                : 'Задач пока нет'}
            </p>
          </div>
        ) : (
          filteredTasks.map((task) => {
            const creator =
              task.creatorId === user.id
                ? user.name || user.email || 'Вы'
                : profiles[task.creatorId] || 'Сотрудник';

            const assignee =
              profiles[task.assigneeId] ||
              (task.assigneeId === user.id ? 'Вы' : 'Сотрудник');

            const canChangeStatus =
              isManager || task.assigneeId === user.id;

            const canDelete = isManager;

            const statusColor = task.completed
              ? 'border-green-500'
              : task.notCompleted
              ? 'border-red-500'
              : isOverdue(task)
              ? 'border-orange-400'
              : darkTheme
              ? 'border-[#263653]'
              : 'border-gray-200';

            return (
              <div
                key={task.id}
                role="button"
                tabIndex={0}
                onClick={() => setSelectedTask(task)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    setSelectedTask(task);
                  }
                }}
                className={`w-full max-w-full min-w-0 box-border rounded-xl border p-3 sm:p-4 transition hover-lift cursor-pointer ${statusColor} ${mobileCard} ${
                  darkTheme
                    ? 'hover:bg-[#17243c] md:hover:bg-white'
                    : 'hover:bg-slate-50'
                } md:card-light md:rounded-xl md:p-4 md:text-gray-800`}
              >
                <div className="w-full min-w-0 flex items-start gap-3">
                  {canChangeStatus ? (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();

                        if (task.completed || task.notCompleted) {
                          void handleUncomplete(task.id);
                        } else {
                          void handleComplete(task.id);
                        }
                      }}
                      className={`mt-1 w-6 h-6 md:w-5 md:h-5 rounded-full border-2 flex items-center justify-center flex-shrink-0 transition ${
                        task.completed
                          ? 'bg-green-500 border-green-500'
                          : task.notCompleted
                          ? 'bg-red-500 border-red-500'
                          : darkTheme
                          ? 'border-slate-500 hover:border-indigo-400'
                          : 'border-gray-400 hover:border-indigo-500'
                      }`}
                      title={
                        task.completed || task.notCompleted
                          ? 'Вернуть в работу'
                          : 'Выполнить'
                      }
                    >
                      {task.completed && (
                        <svg
                          className="w-3 h-3 text-white"
                          fill="none"
                          viewBox="0 0 24 24"
                          stroke="currentColor"
                        >
                          <path
                            strokeLinecap="round"
                            strokeLinejoin="round"
                            strokeWidth={3}
                            d="M5 13l4 4L19 7"
                          />
                        </svg>
                      )}
                    </button>
                  ) : (
                    <div
                      className={`mt-1 w-6 h-6 md:w-5 md:h-5 rounded-full border-2 flex items-center justify-center flex-shrink-0 ${
                        task.completed
                          ? 'bg-green-500 border-green-500'
                          : task.notCompleted
                          ? 'bg-red-500 border-red-500'
                          : darkTheme
                          ? 'border-slate-600'
                          : 'border-gray-300'
                      }`}
                    >
                      {task.completed && (
                        <svg
                          className="w-3 h-3 text-white"
                          fill="none"
                          viewBox="0 0 24 24"
                          stroke="currentColor"
                        >
                          <path
                            strokeLinecap="round"
                            strokeLinejoin="round"
                            strokeWidth={3}
                            d="M5 13l4 4L19 7"
                          />
                        </svg>
                      )}
                    </div>
                  )}

                  <div className="flex-1 min-w-0">
                    <h4
                      className={`font-semibold break-words ${
                        task.completed
                          ? 'text-gray-400 line-through'
                          : task.notCompleted
                          ? 'text-red-400 md:text-red-700'
                          : darkTheme
                          ? 'text-slate-100 md:text-gray-800'
                          : 'text-gray-800'
                      }`}
                    >
                      {task.title}
                    </h4>

                    {task.description && (
                      <p
                        className={`text-sm mt-1 whitespace-pre-wrap break-words ${
                          darkTheme
                            ? 'text-slate-400 md:text-gray-600'
                            : 'text-gray-600'
                        }`}
                      >
                        {task.description}
                      </p>
                    )}

                    <div className="flex flex-col gap-1.5 mt-3 text-xs">
                      <span className="text-purple-400 md:text-purple-600 break-words">
                        <span className="opacity-70">Исполнитель:</span> {assignee}
                      </span>

                      <span className={darkTheme ? 'text-slate-400 md:text-gray-500' : 'text-gray-500'}>
                        <span className="opacity-70">Создана:</span> {formatMSKDateTime(task.createdAt)}
                      </span>

                      <span
                        className={`${
                          isOverdue(task)
                            ? 'text-red-400 font-semibold md:text-red-600'
                            : darkTheme
                            ? 'text-slate-400 md:text-gray-500'
                            : 'text-gray-500'
                        }`}
                      >
                        <span className="opacity-70">Срок:</span> {formatMSKDateTime(task.deadline)}

                        {isOverdue(task) && (
                          <span className="inline-flex items-center ml-1">
                            <span className="text-red-500 text-base animate-pulse">❗</span>
                            <span className="text-red-400 text-xs ml-1 md:text-red-600">
                              Просрочено
                            </span>
                          </span>
                        )}
                      </span>

                      <span className={darkTheme ? 'text-slate-400 md:text-gray-500' : 'text-gray-500'}>
                        <span className="opacity-70">От:</span> {creator}
                      </span>

                      {task.completed && task.completedAt && (
                        <span className="text-green-400 md:text-green-600">
                          ✓ Выполнено: {formatMSKDateTime(task.completedAt)}
                        </span>
                      )}

                      {task.notCompleted && (
                        <span className="text-red-400 font-medium md:text-red-600">
                          Не выполнена
                        </span>
                      )}
                    </div>

                    <p className="text-xs text-indigo-400 md:text-indigo-500 mt-3">
                      Нажмите, чтобы открыть карточку задачи
                    </p>
                  </div>

                  {canDelete && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        void handleDelete(task.id);
                      }}
                      className="text-slate-500 hover:text-red-400 transition p-2 md:p-1 md:text-gray-400 md:hover:text-red-500 flex-shrink-0"
                      title="Удалить"
                    >
                      <svg
                        className="w-5 h-5 md:w-4 md:h-4"
                        fill="none"
                        viewBox="0 0 24 24"
                        stroke="currentColor"
                      >
                        <path
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          strokeWidth={2}
                          d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16"
                        />
                      </svg>
                    </button>
                  )}
                </div>
              </div>
            );
          })
        )}
      </div>

      {showCreateModal && (
        <CreateTaskModal
          onClose={handleCloseCreateModal}
          onCreate={handleCreate}
          assignees={assignees}
          currentUserId={user.id}
          darkTheme={darkTheme}
        />
      )}

      {selectedTask && (
        <TaskDetailsModal
          task={selectedTask}
          user={user}
          profiles={profiles}
          assignees={assignees}
          onClose={() => setSelectedTask(null)}
          onRefresh={loadTasks}
        />
      )}
    </div>
  );
}

function CreateTaskModal({
  onClose,
  onCreate,
  assignees,
  currentUserId,
  darkTheme,
}: {
  onClose: () => void;
  onCreate: (
    title: string,
    description: string,
    deadline: string,
    assigneeId: string
  ) => Promise<void>;
  assignees: ProfileInfo[];
  currentUserId: string;
  darkTheme: boolean;
}) {
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [deadline, setDeadline] = useState('');
  const [assigneeId, setAssigneeId] = useState(currentUserId);
  const [saving, setSaving] = useState(false);

  const fieldStyle = darkTheme
    ? 'bg-[#0d1528] border-[#344563] text-white placeholder:text-slate-500 focus:border-indigo-400'
    : 'bg-slate-50 border-slate-200 text-gray-800 placeholder:text-gray-400 focus:border-indigo-400';

  const labelStyle = darkTheme ? 'text-slate-300' : 'text-slate-700';

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();

    if (!title.trim() || !deadline || !assigneeId || saving) return;

    setSaving(true);

    try {
      await onCreate(title, description, deadline, assigneeId);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/65 backdrop-blur-sm p-0 sm:p-4"
      onClick={saving ? undefined : onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className={`relative w-full sm:max-w-lg max-h-[94dvh] overflow-y-auto rounded-t-3xl sm:rounded-3xl border shadow-2xl ${
          darkTheme
            ? 'bg-[#151e32] border-white/10 text-white'
            : 'bg-white border-slate-200 text-gray-800'
        }`}
      >
        <div className="sticky top-0 z-10 px-5 pt-5 pb-4 sm:px-7 sm:pt-6 border-b border-white/10 bg-inherit">
          <div className="flex items-start justify-between gap-4">
            <div>
              <div className="flex items-center gap-3">
                <div className="w-11 h-11 rounded-2xl bg-gradient-to-br from-indigo-500 to-purple-600 flex items-center justify-center shadow-lg shadow-indigo-500/20">
                  <svg
                    className="w-6 h-6 text-white"
                    fill="none"
                    viewBox="0 0 24 24"
                    stroke="currentColor"
                  >
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth={2}
                      d="M12 5v14m-7-7h14"
                    />
                  </svg>
                </div>

                <div>
                  <h3 className="text-xl font-bold">
                    Новая задача
                  </h3>
                  <p className={`text-xs mt-1 ${
                    darkTheme ? 'text-slate-400' : 'text-slate-500'
                  }`}>
                    Заполните информацию о задаче
                  </p>
                </div>
              </div>
            </div>

            <button
              type="button"
              onClick={onClose}
              disabled={saving}
              className={`w-9 h-9 flex-shrink-0 rounded-xl flex items-center justify-center transition disabled:opacity-40 ${
                darkTheme
                  ? 'text-slate-400 hover:bg-white/10 hover:text-white'
                  : 'text-slate-400 hover:bg-slate-100 hover:text-gray-800'
              }`}
              aria-label="Закрыть"
            >
              <svg
                className="w-5 h-5"
                fill="none"
                viewBox="0 0 24 24"
                stroke="currentColor"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={2}
                  d="M6 18L18 6M6 6l12 12"
                />
              </svg>
            </button>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="px-5 py-5 sm:px-7 sm:py-6 space-y-5">
          <div>
            <label className={`block text-sm font-semibold mb-2 ${labelStyle}`}>
              Название задачи
            </label>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Например, подготовить отчёт"
              className={`w-full px-4 py-3.5 rounded-xl border outline-none transition focus:ring-2 focus:ring-indigo-500/20 ${fieldStyle}`}
              required
              autoFocus
            />
          </div>

          <div>
            <label className={`block text-sm font-semibold mb-2 ${labelStyle}`}>
              Описание
              <span className="font-normal opacity-60 ml-1">(необязательно)</span>
            </label>
            <textarea
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Дополнительные детали и требования..."
              rows={4}
              className={`w-full px-4 py-3.5 rounded-xl border outline-none resize-y transition focus:ring-2 focus:ring-indigo-500/20 ${fieldStyle}`}
            />
          </div>

          <div>
            <label className={`block text-sm font-semibold mb-2 ${labelStyle}`}>
              Исполнитель
            </label>
            <div className="relative">
              <select
                value={assigneeId}
                onChange={(e) => setAssigneeId(e.target.value)}
                className={`w-full appearance-none px-4 py-3.5 pr-11 rounded-xl border outline-none transition focus:ring-2 focus:ring-indigo-500/20 ${fieldStyle}`}
                required
              >
                {assignees.map((person) => (
                  <option key={person.id} value={person.id}>
                    {person.full_name?.trim() || 'Сотрудник'}
                    {person.id === currentUserId ? ' (Вы)' : ''}
                  </option>
                ))}
              </select>
              <svg
                className={`absolute right-4 top-1/2 -translate-y-1/2 w-4 h-4 pointer-events-none ${
                  darkTheme ? 'text-slate-400' : 'text-slate-500'
                }`}
                fill="none"
                viewBox="0 0 24 24"
                stroke="currentColor"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={2}
                  d="M19 9l-7 7-7-7"
                />
              </svg>
            </div>
            {assignees.length === 0 && (
              <p className="text-xs text-rose-400 mt-2">
                Список сотрудников пока не загружен
              </p>
            )}
          </div>

          <div>
            <label className={`block text-sm font-semibold mb-2 ${labelStyle}`}>
              Срок исполнения
            </label>
            <input
              type="datetime-local"
              value={deadline}
              onChange={(e) => setDeadline(e.target.value)}
              className={`w-full min-w-0 px-4 py-3.5 rounded-xl border outline-none transition focus:ring-2 focus:ring-indigo-500/20 ${fieldStyle}`}
              required
            />
            <p className={`text-xs mt-2 ${
              darkTheme ? 'text-slate-500' : 'text-slate-400'
            }`}>
              Укажите дату и время, к которым задача должна быть выполнена
            </p>
          </div>

          <div className={`flex flex-col-reverse sm:flex-row gap-3 pt-2 border-t ${
            darkTheme ? 'border-white/10' : 'border-slate-100'
          }`}>
            <button
              type="button"
              onClick={onClose}
              disabled={saving}
              className={`w-full sm:flex-1 py-3.5 rounded-xl font-semibold border transition disabled:opacity-50 ${
                darkTheme
                  ? 'border-[#3a4964] text-slate-300 hover:bg-white/5'
                  : 'border-slate-200 text-slate-600 hover:bg-slate-50'
              }`}
            >
              Отмена
            </button>

            <button
              type="submit"
              disabled={saving || assignees.length === 0}
              className="w-full sm:flex-1 py-3.5 rounded-xl font-semibold text-white bg-gradient-to-r from-indigo-500 to-purple-600 hover:from-indigo-600 hover:to-purple-700 shadow-lg shadow-indigo-500/20 transition disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {saving ? 'Сохраняем...' : 'Создать задачу'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
