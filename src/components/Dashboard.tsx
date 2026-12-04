
import { useState, useEffect } from 'react';
import { User } from '../types';
import { formatMSKTime, formatMSKDate } from '../store';
import { supabase } from '../lib/supabase';
import Sidebar from './Sidebar';
import Tasks from './Tasks';
import AllTasks from './AllTasks';
import Documents from './Documents';
import Chat from './Chat';
import Calendar from './Calendar';
import AdminPanel from './AdminPanel';

type Section =
  | 'tasks'
  | 'all-tasks'
  | 'documents'
  | 'chat'
  | 'calendar'
  | 'admin';

interface DashboardProps {
  user: User;
  onLogout: () => void;
}

export default function Dashboard({ user, onLogout }: DashboardProps) {
  const [activeSection, setActiveSection] = useState<Section>('tasks');
  const [createTaskRequest, setCreateTaskRequest] = useState(0);
  const [mobileHome, setMobileHome] = useState(true);

  const [currentTime, setCurrentTime] = useState(formatMSKTime());
  const [currentDate, setCurrentDate] = useState(formatMSKDate());
  const [unreadMessages, setUnreadMessages] = useState(0);
  const [activeTaskCount, setActiveTaskCount] = useState(0);

  const [darkTheme, setDarkTheme] = useState(() => {
    return localStorage.getItem('synchron-theme') === 'dark';
  });

  const canManage = user.role === 'director' || user.role === 'admin';

  const handleCreateTask = () => {
    setActiveSection('tasks');
    setCreateTaskRequest((previous) => previous + 1);
    setMobileHome(false);
  };

  const handleSectionChange = (section: Section) => {
    if (section === 'admin' && !canManage) return;

    setActiveSection(section);
    setMobileHome(false);

    if (section !== 'tasks') {
      setCreateTaskRequest(0);
    }
  };

  const handleMobileHome = () => {
    setMobileHome(true);
  };

  const getSectionTitle = (section: Section) => {
    switch (section) {
      case 'tasks': return 'Мои задачи';
      case 'all-tasks': return 'Все задачи';
      case 'documents': return 'Документы и файлы';
      case 'chat': return 'Чат';
      case 'calendar': return 'Календарь';
      case 'admin': return 'Панель управления';
      default: return 'Синхрон';
    }
  };

  useEffect(() => {
    document.documentElement.dataset.theme = darkTheme ? 'dark' : 'light';
    localStorage.setItem('synchron-theme', darkTheme ? 'dark' : 'light');
  }, [darkTheme]);

  useEffect(() => {
    const updateClock = () => {
      setCurrentTime(formatMSKTime());
      setCurrentDate(formatMSKDate());
    };

    const loadUnreadMessages = async () => {
      const { count, error } = await supabase
        .from('chat_messages')
        .select('id', { count: 'exact', head: true })
        .eq('receiver_id', user.id)
        .eq('read', false);

      if (error) {
        console.error('Ошибка загрузки общего счётчика сообщений:', error);
        return;
      }

      setUnreadMessages(count ?? 0);
    };

    const loadActiveTaskCount = async () => {
      const { count, error } = await supabase
        .from('tasks')
        .select('id', { count: 'exact', head: true })
        .eq('assignee_id', user.id)
        .eq('completed', false)
        .or('not_completed.is.null,not_completed.eq.false');

      if (error) {
        console.error('Ошибка загрузки счётчика активных задач:', error);
        return;
      }

      setActiveTaskCount(count ?? 0);
    };

    updateClock();
    void loadUnreadMessages();
    void loadActiveTaskCount();

    const clockTimer = setInterval(updateClock, 1000);

    const refreshTimer = setInterval(() => {
      void loadUnreadMessages();
      void loadActiveTaskCount();
    }, 3000);

    return () => {
      clearInterval(clockTimer);
      clearInterval(refreshTimer);
    };
  }, [user.id]);

  const getRoleLabel = (role: string) => {
    switch (role) {
      case 'director': return 'Управляющий';
      case 'admin': return 'Администратор';
      default: return 'Сотрудник';
    }
  };

  const getRoleColor = (role: string) => {
    switch (role) {
      case 'director': return 'bg-amber-100 text-amber-700 border-amber-300';
      case 'admin': return 'bg-purple-100 text-purple-700 border-purple-300';
      default: return 'bg-indigo-100 text-indigo-700 border-indigo-300';
    }
  };

  const getSectionBackground = (section: Section) => {
    switch (section) {
      case 'tasks': return 'bg-blue-50/60';
      case 'all-tasks': return 'bg-purple-50/60';
      case 'documents': return 'bg-emerald-50/60';
      case 'chat': return 'bg-teal-50/60';
      case 'calendar': return 'bg-amber-50/60';
      case 'admin': return 'bg-orange-50/60';
      default: return 'bg-blue-50/60';
    }
  };

  const mobileMenuItems: {
    id: Section | 'new-task';
    label: string;
    icon: string;
  }[] = [
    { id: 'tasks', label: 'Мои задачи', icon: '📋' },
    { id: 'new-task', label: 'Новая задача', icon: '➕' },
    { id: 'all-tasks', label: 'Все задачи', icon: '👥' },
    { id: 'documents', label: 'Документы и файлы', icon: '📁' },
    { id: 'chat', label: 'Чат', icon: '💬' },
    { id: 'calendar', label: 'Календарь', icon: '📅' },
    ...(canManage
      ? [{ id: 'admin' as Section, label: 'Управление', icon: '⚙️' }]
      : []),
  ];

  return (
    <div className="h-screen md:min-h-screen md:h-auto overflow-hidden md:overflow-visible flex decorative-bg relative">

      {/* Боковое меню компьютера */}
      <div className="hidden md:block">
        <Sidebar
          activeSection={activeSection}
          onSectionChange={handleSectionChange}
          onCreateTask={handleCreateTask}
          user={user}
          unreadMessages={unreadMessages}
          activeTaskCount={activeTaskCount}
        />
      </div>

      <div className={`flex-1 flex flex-col min-h-0 md:min-h-screen relative z-10 ${getSectionBackground(activeSection)} transition-colors duration-300`}>

        {/* МОБИЛЬНАЯ ГЛАВНАЯ */}
        {mobileHome && (
          <div className="md:hidden h-full min-h-0 overflow-y-auto px-4 py-5 flex flex-col">
            <div className="flex items-center justify-between mb-6">
              <div className="flex items-center gap-3">
                <img
                  src={`${import.meta.env.BASE_URL}logo.svg`}
                  alt="Логотип Синхрон"
                  className="w-16 h-16 rounded-2xl object-contain"
                />
                <div>
                  <h1 className="text-gray-800 font-bold text-2xl">
                    Синхрон
                  </h1>
                  <p className="text-gray-500 text-xs">
                    Управление задачами
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-1">
                <button
                  onClick={() => setDarkTheme((previous) => !previous)}
                  className="p-3 rounded-xl text-gray-600 hover:bg-gray-200/70 transition"
                  title={darkTheme ? 'Светлая тема' : 'Тёмная тема'}
                  aria-label="Переключить тему"
                >
                  {darkTheme ? (
                    <svg className="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                      <circle cx="12" cy="12" r="4" strokeWidth="2" />
                      <path strokeLinecap="round" strokeWidth="2" d="M12 2v2m0 16v2M4.93 4.93l1.42 1.42m11.3 11.3 1.42 1.42M2 12h2m16 0h2M4.93 19.07l1.42-1.42m11.3-11.3 1.42-1.42" />
                    </svg>
                  ) : (
                    <svg className="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M20.5 14.5A8.5 8.5 0 019.5 3.5a8.5 8.5 0 1011 11z" />
                    </svg>
                  )}
                </button>

                <button
                  onClick={onLogout}
                  className="p-3 rounded-xl text-gray-600 hover:text-red-500 hover:bg-gray-200/70 transition"
                  title="Выйти"
                  aria-label="Выйти из аккаунта"
                >
                  <svg className="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M17 16l4-4m0 0l-4-4m4 4H7m6 4v1a3 3 0 01-3 3H6a3 3 0 01-3-3V7a3 3 0 013-3h4a3 3 0 013 3v1" />
                  </svg>
                </button>
              </div>
            </div>

            {/* Аккаунт */}
            <div className="card-light rounded-2xl border border-gray-200 p-4 mb-6 shadow-sm">
              <div className="flex items-center gap-3">
                <div className="w-12 h-12 rounded-full bg-gradient-to-br from-indigo-400 to-purple-600 flex items-center justify-center text-white text-lg font-bold shadow-md">
                  {user.name.charAt(0)}
                </div>

                <div className="flex-1 min-w-0">
                  <p className="text-gray-800 font-semibold truncate">
                    {user.name}
                  </p>
                  <p className="text-gray-500 text-xs truncate">
                    {user.email}
                  </p>
                  <span className={`inline-block mt-1 text-xs px-2 py-0.5 rounded-full border ${getRoleColor(user.role)}`}>
                    {getRoleLabel(user.role)}
                  </span>
                </div>
              </div>

              <div className="flex justify-between items-center mt-4 pt-3 border-t border-gray-200">
                <span className="text-gray-500 text-xs">
                  {currentDate}
                </span>
                <span className="text-gray-600 text-xs font-medium">
                  МСК {currentTime}
                </span>
              </div>
            </div>

            {/* Мобильное меню */}
            <div className="mb-3">
              <h2 className="text-gray-800 font-bold text-lg">
                Разделы
              </h2>
              <p className="text-gray-500 text-xs mt-1">
                Выберите нужный раздел
              </p>
            </div>

            <nav className="flex flex-col gap-2 pb-5">
              {mobileMenuItems.map((item) => {
                const badgeCount =
                  item.id === 'tasks'
                    ? activeTaskCount
                    : item.id === 'chat'
                      ? unreadMessages
                      : 0;

                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() =>
                      item.id === 'new-task'
                        ? handleCreateTask()
                        : handleSectionChange(item.id)
                    }
                    className={`w-full flex items-center gap-4 p-4 rounded-2xl border transition-all duration-200 text-left active:scale-[0.98] ${
                      item.id === 'new-task'
                        ? 'card-light border-indigo-300 shadow-sm'
                        : 'card-light border-gray-200 hover:border-indigo-300 hover:shadow-sm'
                    }`}
                  >
                    <span className={`w-12 h-12 flex items-center justify-center rounded-xl text-2xl flex-shrink-0 ${
                      item.id === 'new-task'
                        ? 'bg-gradient-to-br from-indigo-500 to-purple-600 text-white'
                        : 'bg-indigo-50'
                    }`}>
                      {item.icon}
                    </span>

                    <span className="flex-1 min-w-0">
                      <span className="block text-gray-800 font-semibold text-sm">
                        {item.label}
                      </span>
                      {item.id === 'tasks' && (
                        <span className="block text-gray-500 text-xs mt-1">
                          Ваши текущие задачи
                        </span>
                      )}
                      {item.id === 'new-task' && (
                        <span className="block text-gray-500 text-xs mt-1">
                          Создать новую задачу
                        </span>
                      )}
                    </span>

                    {badgeCount > 0 && (
                      <span className="bg-gradient-to-r from-red-500 to-pink-500 text-white text-xs font-bold rounded-full min-w-6 h-6 px-1.5 flex items-center justify-center">
                        {badgeCount > 99 ? '99+' : badgeCount}
                      </span>
                    )}

                    <svg className="w-5 h-5 text-gray-400 flex-shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M9 5l7 7-7 7" />
                    </svg>
                  </button>
                );
              })}
            </nav>

            <div className="mt-auto pt-4 text-center">
              <p className="text-gray-400 text-xs">
                Синхрон · {currentDate}
              </p>
            </div>
          </div>
        )}

        {/* МОБИЛЬНАЯ ШАПКА РАЗДЕЛА */}
        {!mobileHome && (
          <header className="md:hidden fixed top-0 left-0 right-0 card-light border-b border-gray-200 px-3 py-3 flex items-center gap-3 z-50">
            <button
              onClick={handleMobileHome}
              className="p-2 rounded-xl text-indigo-600 hover:bg-indigo-50 transition"
              aria-label="На главную"
              title="На главную"
            >
              <svg className="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M15 19l-7-7 7-7" />
              </svg>
            </button>

            <div className="flex-1 min-w-0">
              <h2 className="text-gray-800 font-semibold text-base truncate">
                {getSectionTitle(activeSection)}
              </h2>
              <p className="text-gray-500 text-xs">
                {currentDate} · МСК {currentTime}
              </p>
            </div>

            <button
              onClick={() => setDarkTheme((previous) => !previous)}
              className="p-2 rounded-xl text-gray-600 hover:bg-gray-100 transition"
              title={darkTheme ? 'Светлая тема' : 'Тёмная тема'}
              aria-label="Переключить тему"
            >
              {darkTheme ? (
                <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <circle cx="12" cy="12" r="4" strokeWidth="2" />
                  <path strokeLinecap="round" strokeWidth="2" d="M12 2v2m0 16v2M4.93 4.93l1.42 1.42m11.3 11.3 1.42 1.42M2 12h2m16 0h2M4.93 19.07l-1.42-1.42m11.3-11.3 1.42-1.42" />
                </svg>
              ) : (
                <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M20.5 14.5A8.5 8.5 0 019.5 3.5a8.5 8.5 0 1011 11z" />
                </svg>
              )}
            </button>
          </header>
        )}

        {/* КОМПЬЮТЕРНАЯ ШАПКА — СОХРАНЕНА */}
        <header className="hidden md:flex card-light border-b border-gray-200 px-6 py-3 items-center justify-between sticky top-0 z-10">
          <div>
            <h2 className="text-gray-800 font-semibold text-lg capitalize">
              {getSectionTitle(activeSection)}
            </h2>
            <p className="text-gray-600 text-sm">
              {currentDate} • МСК {currentTime}
            </p>
          </div>

          <div className="flex items-center gap-4">
            <button
              onClick={() => setDarkTheme((previous) => !previous)}
              className="p-2 rounded-lg text-gray-600 hover:text-indigo-600 hover:bg-gray-100 transition"
              title={darkTheme ? 'Включить светлую тему' : 'Включить тёмную тему'}
            >
              {darkTheme ? (
                <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <circle cx="12" cy="12" r="4" strokeWidth="2" />
                  <path strokeLinecap="round" strokeWidth="2" d="M12 2v2m0 16v2M4.93 4.93l1.42 1.42m11.3 11.3 1.42 1.42M2 12h2m16 0h2M4.93 19.07l-1.42-1.42m11.3-11.3 1.42-1.42" />
                </svg>
              ) : (
                <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M20.5 14.5A8.5 8.5 0 019.5 3.5a8.5 8.5 0 1011 11z" />
                </svg>
              )}
            </button>

            <div className="hidden sm:flex items-center gap-2">
              <div className="text-right">
                <p className="text-gray-800 text-sm font-medium">
                  {user.name.split(' ').slice(0, 2).join(' ')}
                </p>
                <span className={`text-xs px-2 py-0.5 rounded-full border ${getRoleColor(user.role)}`}>
                  {getRoleLabel(user.role)}
                </span>
              </div>
            </div>

            <button
              onClick={onLogout}
              className="p-2 text-gray-600 hover:text-red-500 transition"
              title="Выйти"
            >
              <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 16l4-4m0 0l-4-4m4 4H7m6 4v1a3 3 0 01-3 3H6a3 3 0 01-3-3V7a3 3 0 013-3h4a3 3 0 013 3v1" />
              </svg>
            </button>
          </div>
        </header>

        {/* СОДЕРЖИМОЕ РАЗДЕЛОВ */}
        <main className={`flex-1 min-h-0 overflow-y-auto p-3 pt-[80px] md:pt-6 md:p-6 ${mobileHome ? 'hidden md:block' : 'block'}`}>
          {activeSection === 'tasks' && (
            <Tasks
              user={user}
              createTaskRequest={createTaskRequest}
              onCancelCreate={() => {
                if (window.matchMedia('(max-width: 767px)').matches) {
                  setMobileHome(true);
                }
              }}
            />
          )}

          {activeSection === 'all-tasks' && <AllTasks user={user} />}
          {activeSection === 'documents' && <Documents user={user} />}
          {activeSection === 'chat' && <Chat user={user} />}
          {activeSection === 'calendar' && <Calendar user={user} />}
          {activeSection === 'admin' && canManage && <AdminPanel user={user} />}
        </main>
      </div>
    </div>
  );
}
