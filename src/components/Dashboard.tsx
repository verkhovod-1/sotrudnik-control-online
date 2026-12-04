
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

type Section = 'tasks' | 'all-tasks' | 'documents' | 'chat' | 'calendar' | 'admin';

interface DashboardProps {
  user: User;
  onLogout: () => void;
}

export default function Dashboard({ user, onLogout }: DashboardProps) {
  const [activeSection, setActiveSection] = useState<Section>('tasks');
  const [createTaskRequest, setCreateTaskRequest] = useState(0);

  const [currentTime, setCurrentTime] = useState(formatMSKTime());
  const [currentDate, setCurrentDate] = useState(formatMSKDate());
  const [unreadMessages, setUnreadMessages] = useState(0);
  const [activeTaskCount, setActiveTaskCount] = useState(0);

  const [darkTheme, setDarkTheme] = useState(() => {
    return localStorage.getItem('synchron-theme') === 'dark';
  });

  const handleCreateTask = () => {
    setActiveSection('tasks');
    setCreateTaskRequest((previous) => previous + 1);
  };
const handleSectionChange = (section: Section) => {
  setActiveSection(section);

  if (section !== 'tasks') {
    setCreateTaskRequest(0);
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

  return (
    <div className="min-h-screen flex decorative-bg relative">
      <Sidebar
        activeSection={activeSection}
        onSectionChange={handleSectionChange}
        onCreateTask={handleCreateTask}
        user={user}
        unreadMessages={unreadMessages}
        activeTaskCount={activeTaskCount}
      />

      <div className={`flex-1 flex flex-col min-h-screen relative z-10 ${getSectionBackground(activeSection)} transition-colors duration-300`}>
        <header className="card-light border-b border-gray-200 px-6 py-3 flex items-center justify-between sticky top-0 z-10">
          <div>
            <h2 className="text-gray-800 font-semibold text-lg capitalize">
              {activeSection === 'tasks' && 'Мои задачи'}
              {activeSection === 'all-tasks' && 'Все задачи'}
              {activeSection === 'documents' && 'Документы и файлы'}
              {activeSection === 'chat' && 'Чат'}
              {activeSection === 'calendar' && 'Календарь'}
              {activeSection === 'admin' && 'Панель управления'}
            </h2>
            <p className="text-gray-600 text-sm">{currentDate} • МСК {currentTime}</p>
          </div>

          <div className="flex items-center gap-4">
            <button
              onClick={() => setDarkTheme(!darkTheme)}
              className="p-2 rounded-lg text-gray-600 hover:text-indigo-600 hover:bg-gray-100 transition"
              title={darkTheme ? 'Включить светлую тему' : 'Включить тёмную тему'}
            >
              {darkTheme ? (
                <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <circle cx="12" cy="12" r="4" strokeWidth="2" />
                  <path strokeLinecap="round" strokeWidth="2" d="M12 2v2m0 16v2M4.93 4.93l1.42 1.42m11.3 11.3 1.42 1.42M2 12h2m16 0h2M4.93 19.07l1.42-1.42m11.3-11.3 1.42-1.42" />
                </svg>
              ) : (
                <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M20.5 14.5A8.5 8.5 0 019.5 3.5a8.5 8.5 0 1011 11z" />
                </svg>
              )}
            </button>

            <div className="hidden sm:flex items-center gap-2">
              <div className="text-right">
                <p className="text-gray-800 text-sm font-medium">{user.name.split(' ').slice(0, 2).join(' ')}</p>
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

        <main className="flex-1 p-6 overflow-auto">
          {activeSection === 'tasks' && (
            <Tasks
              user={user}
              createTaskRequest={createTaskRequest}
            />
          )}
          {activeSection === 'all-tasks' && <AllTasks user={user} />}
          {activeSection === 'documents' && <Documents user={user} />}
          {activeSection === 'chat' && <Chat user={user} />}
          {activeSection === 'calendar' && <Calendar user={user} />}
          {activeSection === 'admin' && <AdminPanel user={user} />}
        </main>
      </div>
    </div>
  );
}
