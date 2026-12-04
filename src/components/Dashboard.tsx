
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

  const toggleTheme = () => {
    setDarkTheme((previous) => !previous);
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
    description: string;
    accent: string;
  }[] = [
    {
      id: 'tasks',
      label: 'Мои задачи',
      icon: '📋',
      description: 'Контроль текущих задач',
      accent: 'from-blue-500 to-cyan-400',
    },
    {
      id: 'new-task',
      label: 'Новая задача',
      icon: '✚',
      description: 'Создать и назначить задачу',
      accent: 'from-violet-500 to-fuchsia-500',
    },
    {
      id: 'all-tasks',
      label: 'Все задачи',
      icon: '👥',
      description: 'Общий список задач',
      accent: 'from-indigo-500 to-blue-500',
    },
    {
      id: 'documents',
      label: 'Документы и файлы',
      icon: '📁',
      description: 'Рабочие документы',
      accent: 'from-emerald-500 to-teal-400',
    },
    {
      id: 'chat',
      label: 'Чат',
      icon: '💬',
      description: 'Общение с командой',
      accent: 'from-cyan-500 to-blue-500',
    },
    {
      id: 'calendar',
      label: 'Календарь',
      icon: '📅',
      description: 'События и заметки',
      accent: 'from-amber-500 to-orange-400',
    },
    ...(canManage
      ? [{
          id: 'admin' as Section,
          label: 'Управление',
          icon: '⚙️',
          description: 'Настройки и сотрудники',
          accent: 'from-orange-500 to-red-400',
        }]
      : []),
  ];

  return (
    <div className="w-full min-w-0 max-w-full h-screen md:min-h-screen md:h-auto overflow-hidden md:overflow-visible flex decorative-bg relative">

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

      {/* Общий контейнер всех разделов */}
      <div className={`flex-1 min-w-0 w-full md:w-auto max-w-full flex flex-col min-h-0 md:min-h-screen relative z-10 overflow-x-hidden md:overflow-x-visible ${getSectionBackground(activeSection)} transition-colors duration-300`}>

        {/* МОБИЛЬНАЯ ГЛАВНАЯ */}
        {mobileHome && (
          <div className={`md:hidden h-full min-h-0 overflow-y-auto relative px-4 pt-5 pb-6 flex flex-col transition-colors duration-300 ${
            darkTheme
              ? 'bg-[#090d1b] text-white'
              : 'bg-slate-50 text-slate-900'
          }`}>

            {/* Декоративные свечения */}
            {darkTheme && (
              <>
                <div className="absolute top-[-100px] right-[-100px] w-72 h-72 rounded-full bg-blue-600/20 blur-[90px] pointer-events-none" />
                <div className="absolute top-[300px] left-[-120px] w-64 h-64 rounded-full bg-purple-600/15 blur-[90px] pointer-events-none" />
              </>
            )}

            {/* Логотип и кнопки */}
            <div className="relative z-10 flex items-center justify-between mb-6 flex-shrink-0">
              <div className="flex items-center gap-3 min-w-0">
                <div className={`w-14 h-14 rounded-2xl border flex items-center justify-center flex-shrink-0 ${
                  darkTheme
                    ? 'bg-gradient-to-br from-blue-500/30 to-purple-600/30 border-white/15'
                    : 'bg-gradient-to-br from-blue-100 to-purple-100 border-blue-200'
                }`}>
                  <img
                    src={`${import.meta.env.BASE_URL}logo.svg`}
                    alt="Логотип Синхрон"
                    className="w-11 h-11 object-contain"
                  />
                </div>

                <div>
                  <h1 className={`font-bold text-2xl tracking-wide ${
                    darkTheme ? 'text-white' : 'text-slate-900'
                  }`}>
                    Синхрон
                  </h1>
                  <p className={`text-[10px] uppercase tracking-[0.2em] ${
                    darkTheme ? 'text-blue-200/60' : 'text-blue-600/70'
                  }`}>
                    Управление задачами
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <button
                  onClick={toggleTheme}
                  className={`w-10 h-10 rounded-xl border flex items-center justify-center transition-colors ${
                    darkTheme
                      ? 'bg-white/[0.06] border-white/10 text-blue-100'
                      : 'bg-white border-slate-200 text-amber-600 shadow-sm'
                  }`}
                  title={darkTheme ? 'Светлая тема' : 'Тёмная тема'}
                  aria-label="Переключить тему"
                >
                  {darkTheme ? (
                    <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                      <circle cx="12" cy="12" r="4" strokeWidth="2" />
                      <path strokeLinecap="round" strokeWidth="2" d="M12 2v2m0 16v2M4.93 4.93l1.42 1.42m11.3 11.3l1.42 1.42M2 12h2m16 0h2M4.93 19.07l1.42-1.42m11.3-11.3l1.42-1.42" />
                    </svg>
                  ) : (
                    <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M20.5 14.5A8.5 8.5 0 019.5 3.5a8.5 8.5 0 1011 11z" />
                    </svg>
                  )}
                </button>

                <button
                  onClick={onLogout}
                  className={`w-10 h-10 rounded-xl border flex items-center justify-center transition-colors ${
                    darkTheme
                      ? 'bg-white/[0.06] border-white/10 text-white/60 hover:text-red-300'
                      : 'bg-white border-slate-200 text-slate-500 hover:text-red-500 shadow-sm'
                  }`}
                  title="Выйти"
                  aria-label="Выйти из аккаунта"
                >
                  <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M17 16l4-4m0 0l-4-4m4 4H7m6 4v1a3 3 0 01-3 3H6a3 3 0 01-3-3V7a3 3 0 013-3h4a3 3 0 013 3v1" />
                  </svg>
                </button>
              </div>
            </div>

            {/* Карточка аккаунта */}
            <div className={`relative z-10 mb-6 flex-shrink-0 min-h-[145px] h-auto rounded-2xl border p-4 shadow-xl transition-colors duration-300 ${
              darkTheme
                ? 'border-blue-300/20 bg-gradient-to-br from-[#1c2b4c] to-[#11172a] shadow-black/20'
                : 'border-blue-100 bg-white shadow-slate-200/70'
            }`}>
              <div className="flex items-center gap-3">
                <div className="w-14 h-14 rounded-2xl bg-gradient-to-br from-blue-500 to-violet-600 flex items-center justify-center text-white text-xl font-bold shadow-lg flex-shrink-0">
                  {user.name.charAt(0)}
                </div>

                <div className="flex-1 min-w-0">
                  <p className={`font-semibold text-base break-words ${
                    darkTheme ? 'text-white' : 'text-slate-900'
                  }`}>
                    {user.name}
                  </p>
                  <p className={`text-xs break-all mt-1 ${
                    darkTheme ? 'text-slate-400' : 'text-slate-500'
                  }`}>
                    {user.email}
                  </p>
                  <span className="inline-flex mt-2 text-[10px] font-semibold px-2.5 py-1 rounded-full bg-blue-400/10 text-blue-600 border border-blue-300/30">
                    {getRoleLabel(user.role)}
                  </span>
                </div>
              </div>

              <div className={`flex justify-between items-center mt-4 pt-3 border-t ${
                darkTheme ? 'border-white/10' : 'border-slate-100'
              }`}>
                <span className={`text-xs ${
                  darkTheme ? 'text-slate-400' : 'text-slate-500'
                }`}>
                  {currentDate}
                </span>
                <span className={`text-xs font-semibold tabular-nums ${
                  darkTheme ? 'text-blue-200' : 'text-blue-600'
                }`}>
                  МСК {currentTime}
                </span>
              </div>
            </div>

            {/* Статистика */}
            <div className="relative z-10 grid grid-cols-2 gap-3 mb-7 flex-shrink-0">
              <div className={`rounded-2xl border p-3.5 transition-colors ${
                darkTheme
                  ? 'border-blue-400/20 bg-blue-500/[0.09]'
                  : 'border-blue-100 bg-blue-50'
              }`}>
                <div className="flex items-center justify-between">
                  <span className={`text-xs ${
                    darkTheme ? 'text-blue-200/70' : 'text-blue-700'
                  }`}>
                    Активные задачи
                  </span>
                  <span className={`w-8 h-8 rounded-xl flex items-center justify-center ${
                    darkTheme ? 'bg-blue-400/15' : 'bg-blue-100'
                  }`}>
                    📋
                  </span>
                </div>
                <p className={`text-2xl font-bold mt-2 tabular-nums ${
                  darkTheme ? 'text-white' : 'text-slate-900'
                }`}>
                  {activeTaskCount}
                </p>
                <p className={`text-[10px] mt-1 ${
                  darkTheme ? 'text-blue-200/50' : 'text-blue-600/70'
                }`}>
                  Назначено вам
                </p>
              </div>

              <div className={`rounded-2xl border p-3.5 transition-colors ${
                darkTheme
                  ? 'border-purple-400/20 bg-purple-500/[0.09]'
                  : 'border-purple-100 bg-purple-50'
              }`}>
                <div className="flex items-center justify-between">
                  <span className={`text-xs ${
                    darkTheme ? 'text-purple-200/70' : 'text-purple-700'
                  }`}>
                    Сообщения
                  </span>
                  <span className={`w-8 h-8 rounded-xl flex items-center justify-center ${
                    darkTheme ? 'bg-purple-400/15' : 'bg-purple-100'
                  }`}>
                    💬
                  </span>
                </div>
                <p className={`text-2xl font-bold mt-2 tabular-nums ${
                  darkTheme ? 'text-white' : 'text-slate-900'
                }`}>
                  {unreadMessages}
                </p>
                <p className={`text-[10px] mt-1 ${
                  darkTheme ? 'text-purple-200/50' : 'text-purple-600/70'
                }`}>
                  Непрочитанные
                </p>
              </div>
            </div>

            {/* Рабочие разделы */}
            <div className="relative z-10 mb-3 flex-shrink-0">
              <h2 className={`text-lg font-bold ${
                darkTheme ? 'text-white' : 'text-slate-900'
              }`}>
                Разделы
              </h2>
            </div>

            <nav className="relative z-10 flex flex-col gap-2.5 pb-5">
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
                    className={`group relative w-full flex items-center gap-3.5 p-3 rounded-2xl border text-left transition-all duration-200 active:scale-[0.98] ${
                      darkTheme
                        ? 'border-white/[0.09] bg-gradient-to-r from-[#182139] to-[#11182a] shadow-lg shadow-black/10 hover:border-blue-400/30'
                        : 'border-slate-200 bg-white shadow-sm hover:border-blue-300 hover:bg-blue-50/50'
                    }`}
                  >
                    <span className={`w-12 h-12 flex items-center justify-center rounded-xl bg-gradient-to-br ${item.accent} shadow-lg text-xl flex-shrink-0`}>
                      {item.icon}
                    </span>

                    <span className="flex-1 min-w-0">
                      <span className={`block font-semibold text-sm ${
                        darkTheme ? 'text-slate-100' : 'text-slate-800'
                      }`}>
                        {item.label}
                      </span>
                      <span className={`block text-[11px] mt-1 truncate ${
                        darkTheme ? 'text-slate-500' : 'text-slate-500'
                      }`}>
                        {item.description}
                      </span>
                    </span>

                    {badgeCount > 0 && (
                      <span className="bg-gradient-to-r from-red-500 to-pink-500 text-white text-xs font-bold rounded-full min-w-6 h-6 px-1.5 flex items-center justify-center">
                        {badgeCount > 99 ? '99+' : badgeCount}
                      </span>
                    )}

                    <svg className={`w-5 h-5 transition flex-shrink-0 ${
                      darkTheme
                        ? 'text-slate-600 group-hover:text-blue-300'
                        : 'text-slate-400 group-hover:text-blue-500'
                    }`} fill="none" viewBox="0 0 24 24" stroke="currentColor">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.8" d="M9 5l7 7-7 7" />
                    </svg>
                  </button>
                );
              })}
            </nav>

            <div className={`relative z-10 mt-auto pt-3 border-t text-center ${
              darkTheme ? 'border-white/[0.07]' : 'border-slate-200'
            }`}>
              <p className={`text-[10px] tracking-wider ${
                darkTheme ? 'text-slate-600' : 'text-slate-400'
              }`}>
                СИНХРОН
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
              onClick={toggleTheme}
              className="p-2 rounded-xl text-gray-600 hover:bg-gray-100 transition"
              title={darkTheme ? 'Светлая тема' : 'Тёмная тема'}
              aria-label="Переключить тему"
            >
              {darkTheme ? (
                <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <circle cx="12" cy="12" r="4" strokeWidth="2" />
                  <path strokeLinecap="round" strokeWidth="2" d="M12 2v2m0 16v2M4.93 4.93l1.42 1.42m11.3 11.3l1.42 1.42M2 12h2m16 0h2M4.93 19.07l-1.42-1.42m11.3-11.3l1.42-1.42" />
                </svg>
              ) : (
                <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeWidth="2" d="M20.5 14.5A8.5 8.5 0 019.5 3.5a8.5 8.5 0 1011 11z" />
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
              onClick={toggleTheme}
              className="p-2 rounded-lg text-gray-600 hover:text-indigo-600 hover:bg-gray-100 transition"
              title={darkTheme ? 'Включить светлую тему' : 'Включить тёмную тему'}
            >
              {darkTheme ? (
                <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <circle cx="12" cy="12" r="4" strokeWidth="2" />
                  <path strokeLinecap="round" strokeWidth="2" d="M12 2v2m0 16v2M4.93 4.93l1.42 1.42m11.3 11.3l1.42 1.42M2 12h2m16 0h2M4.93 19.07l-1.42-1.42m11.3-11.3l1.42-1.42" />
                </svg>
              ) : (
                <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeWidth="2" d="M20.5 14.5A8.5 8.5 0 019.5 3.5a8.5 8.5 0 1011 11z" />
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
        <main className={`flex-1 min-h-0 min-w-0 w-full max-w-full overflow-y-auto overflow-x-hidden md:overflow-x-visible p-3 pt-[80px] md:pt-6 md:p-6 ${mobileHome ? 'hidden md:block' : 'block'}`}>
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
