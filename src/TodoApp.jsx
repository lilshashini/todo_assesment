import React, { useState, useEffect } from 'react';
import { Trash2, Edit2, CheckCircle2, Circle, AlertCircle, Trophy, Target, Zap, TrendingUp } from 'lucide-react';
import { supabase } from './supabaseClient';

const TodoApp = () => {
  // User Management
  const [users, setUsers] = useState([]);
  const [selectedUserId, setSelectedUserId] = useState(null);
  const [newUserName, setNewUserName] = useState('');
  const [newUserEmail, setNewUserEmail] = useState('');

  // Tasks & Work Log
  const [tasks, setTasks] = useState([]);
  const [filter, setFilter] = useState('all');
  const [inputValue, setInputValue] = useState('');
  const [editingId, setEditingId] = useState(null);
  const [editingText, setEditingText] = useState('');
  const [selectedDate, setSelectedDate] = useState(new Date().toISOString().split('T')[0]);
  const [hoursWorked, setHoursWorked] = useState('0');
  const [notes, setNotes] = useState('');
  const [taskToDelete, setTaskToDelete] = useState(null);
  const [showWorkLogSuccess, setShowWorkLogSuccess] = useState(false);

  // Stats
  const [stats, setStats] = useState({
    total: 0,
    done: 0,
    inProgress: 0,
    streak: 0
  });
  const [leaderboard, setLeaderboard] = useState([]);
  const [showLeaderboard, setShowLeaderboard] = useState(false);

  const [loading, setLoading] = useState(false);

  // Load users on mount
  useEffect(() => {
    fetchUsers();
  }, []);

  // Load tasks when user or date changes
  useEffect(() => {
    if (selectedUserId) {
      fetchTasks();
      fetchStats();
      fetchLeaderboard();
    }
  }, [selectedUserId, selectedDate]);

  // ============= SUPABASE CALLS =============
  const fetchUsers = async () => {
    try {
      const { data, error } = await supabase
        .from('users')
        .select('*')
        .order('created_at', { ascending: true });

      if (error) throw error;

      setUsers(data || []);
      if (data && data.length > 0 && !selectedUserId) {
        setSelectedUserId(data[0].id);
      }
    } catch (error) {
      console.error('Error fetching users:', error);
    }
  };

  const createUser = async () => {
    if (!newUserName.trim() || !newUserEmail.trim()) return;

    try {
      const { data, error } = await supabase
        .from('users')
        .insert([{ name: newUserName, email: newUserEmail }])
        .select()
        .single();

      if (error) throw error;

      setUsers([...users, data]);
      setSelectedUserId(data.id);
      setStats({
        total: 0,
        done: 0,
        inProgress: 0,
        streak: 0
      });
      setNewUserName('');
      setNewUserEmail('');
    } catch (error) {
      console.error('Error creating user:', error);
      alert(`Error creating user: ${error.message}`);
    }
  };

  const fetchTasks = async () => {
    if (!selectedUserId) return;
    try {
      // Get work logs for the selected date
      const { data: workLogs, error: wlError } = await supabase
        .from('work_logs')
        .select('id')
        .eq('user_id', selectedUserId)
        .eq('date', selectedDate);

      if (wlError) throw wlError;

      if (!workLogs || workLogs.length === 0) {
        setTasks([]);
        return;
      }

      const workLogIds = workLogs.map(wl => wl.id);

      const { data, error } = await supabase
        .from('tasks')
        .select('*')
        .eq('user_id', selectedUserId)
        .in('work_log_id', workLogIds)
        .order('created_at', { ascending: true });

      if (error) throw error;

      setTasks(data || []);
    } catch (error) {
      console.error('Error fetching tasks:', error);
    }
  };

  const fetchStats = async () => {
    if (!selectedUserId) return;
    try {
      const today = new Date().toISOString().split('T')[0];

      // Get today's work log
      const { data: todayLogs } = await supabase
        .from('work_logs')
        .select('id')
        .eq('user_id', selectedUserId)
        .eq('date', today);

      let completed = 0;
      let total = 0;

      if (todayLogs && todayLogs.length > 0) {
        const logIds = todayLogs.map(l => l.id);
        const { data: todayTasks } = await supabase
          .from('tasks')
          .select('*')
          .in('work_log_id', logIds);

        if (todayTasks) {
          total = todayTasks.length;
          completed = todayTasks.filter(t => t.status === 'Finished').length;
        }
      }

      // Calculate streak
      const { data: allLogs } = await supabase
        .from('work_logs')
        .select('date, hours_worked')
        .eq('user_id', selectedUserId)
        .order('date', { ascending: false });

      const streak = calculateStreak(allLogs || []);

      setStats({
        total,
        done: completed,
        inProgress: total - completed,
        streak
      });
    } catch (error) {
      console.error('Error fetching stats:', error);
    }
  };

  const calculateStreak = (logs) => {
    if (!logs || logs.length === 0) return 0;

    let streak = 0;
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    for (const log of logs) {
      const logDate = new Date(log.date);
      logDate.setHours(0, 0, 0, 0);
      const diffDays = Math.round((today - logDate) / (1000 * 60 * 60 * 24));

      if (diffDays === streak && parseFloat(log.hours_worked) > 0) {
        streak++;
      } else {
        break;
      }
    }
    return streak;
  };

  const fetchLeaderboard = async () => {
    try {
      const today = new Date();
      const startOfWeek = new Date(today);
      startOfWeek.setDate(today.getDate() - today.getDay());
      const startDate = startOfWeek.toISOString().split('T')[0];

      const { data: allUsers } = await supabase
        .from('users')
        .select('*');

      if (!allUsers) return;

      const leaderboardData = [];

      for (const user of allUsers) {
        const { data: logs } = await supabase
          .from('work_logs')
          .select('hours_worked')
          .eq('user_id', user.id)
          .gte('date', startDate);

        const totalHours = (logs || []).reduce((sum, log) => sum + parseFloat(log.hours_worked), 0);

        leaderboardData.push({
          user_id: user.id,
          user_name: user.name,
          total_hours: totalHours,
          avatar: user.avatar_url
        });
      }

      leaderboardData.sort((a, b) => b.total_hours - a.total_hours);
      leaderboardData.forEach((entry, idx) => { entry.rank = idx + 1; });

      setLeaderboard(leaderboardData);
    } catch (error) {
      console.error('Error fetching leaderboard:', error);
    }
  };

  const getOrCreateWorkLog = async (userId, dateStr) => {
    if (!userId) return null;
    try {
      // Find existing work log for this date
      const { data: existing } = await supabase
        .from('work_logs')
        .select('*')
        .eq('user_id', userId)
        .eq('date', dateStr)
        .maybeSingle();

      if (existing) return existing;

      // Create new work log
      const { data, error } = await supabase
        .from('work_logs')
        .insert([{ user_id: userId, date: dateStr, hours_worked: 0, notes: '' }])
        .select()
        .single();

      if (error) throw error;
      return data;
    } catch (error) {
      console.error('Error with work log:', error);
      return null;
    }
  };

  const addTask = async () => {
    if (!inputValue.trim() || !selectedUserId) return;

    try {
      // Get or create work log for the selected date
      const workLog = await getOrCreateWorkLog(selectedUserId, selectedDate);
      if (!workLog) {
        alert('Failed to create work log');
        return;
      }

      const { data, error } = await supabase
        .from('tasks')
        .insert([{
          user_id: selectedUserId,
          work_log_id: workLog.id,
          task_name: inputValue,
          description: '',
          status: 'Started'
        }])
        .select()
        .single();

      if (error) throw error;

      setTasks([...tasks, data]);
      setInputValue('');
      await fetchStats();
    } catch (error) {
      console.error('Error adding task:', error);
      alert(`Error: ${error.message}`);
    }
  };

  const setTaskForDeletion = (id) => {
    setTaskToDelete(id);
  };

  const confirmDeleteTask = async () => {
    if (!taskToDelete) return;
    
    try {
      const { error } = await supabase
        .from('tasks')
        .delete()
        .eq('id', taskToDelete);

      if (error) throw error;

      setTasks(tasks.filter((t) => t.id !== taskToDelete));
      setTaskToDelete(null);
      await fetchStats();
    } catch (error) {
      console.error('Error deleting task:', error);
    }
  };

  const cancelDelete = () => {
    setTaskToDelete(null);
  };

  const updateTaskStatus = async (id, newStatus) => {
    try {
      const { data, error } = await supabase
        .from('tasks')
        .update({ status: newStatus, updated_at: new Date().toISOString() })
        .eq('id', id)
        .select()
        .single();

      if (error) throw error;

      setTasks(tasks.map((t) => (t.id === id ? data : t)));
      await fetchStats();
    } catch (error) {
      console.error('Error updating task:', error);
    }
  };

  const updateTask = async (id, newText) => {
    try {
      const { data, error } = await supabase
        .from('tasks')
        .update({ task_name: newText, updated_at: new Date().toISOString() })
        .eq('id', id)
        .select()
        .single();

      if (error) throw error;

      setTasks(tasks.map((t) => (t.id === id ? data : t)));
      setEditingId(null);
      setEditingText('');
    } catch (error) {
      console.error('Error updating task:', error);
    }
  };

  const saveWorkLog = async () => {
    if (!selectedUserId) return;
    try {
      // Check if work log exists for this date
      const { data: existing } = await supabase
        .from('work_logs')
        .select('*')
        .eq('user_id', selectedUserId)
        .eq('date', selectedDate)
        .maybeSingle();

      if (existing) {
        const { error } = await supabase
          .from('work_logs')
          .update({ hours_worked: hoursWorked || 0, notes: notes, updated_at: new Date().toISOString() })
          .eq('id', existing.id);
        if (error) throw error;
      } else {
        const { error } = await supabase
          .from('work_logs')
          .insert([{
            user_id: selectedUserId,
            date: selectedDate,
            hours_worked: hoursWorked || 0,
            notes: notes
          }]);
        if (error) throw error;
      }

      await fetchStats();
      setShowWorkLogSuccess(true);
      setTimeout(() => setShowWorkLogSuccess(false), 2000); // Auto close after 2 seconds
    } catch (error) {
      console.error('Error saving work log:', error);
    }
  };

  const cycleStatus = (id) => {
    const task = tasks.find((t) => t.id === id);
    if (!task) return;

    const statusCycle = {
      'Started': 'In Progress',
      'In Progress': 'Finished',
      'Finished': 'Started',
      'Pending': 'In Progress',
      'On Hold': 'Started'
    };
    const newStatus = statusCycle[task.status] || 'Started';
    updateTaskStatus(id, newStatus);
  };

  const startEdit = (task) => {
    setEditingId(task.id);
    setEditingText(task.task_name);
  };

  const handleEditKeyDown = (e, id) => {
    if (e.key === 'Enter') {
      updateTask(id, editingText);
    } else if (e.key === 'Escape') {
      setEditingId(null);
      setEditingText('');
    }
  };

  const getFilteredTasks = () => {
    if (filter === 'all') return tasks;
    return tasks.filter((task) => task.status === filter);
  };

  const filteredTasks = getFilteredTasks();
  const completionPercent = tasks.length === 0 ? 0 : Math.round((stats.done / tasks.length) * 100);

  const getStatusIcon = (status) => {
    switch (status) {
      case 'Finished':
      case 'Done':
        return <CheckCircle2 className="w-6 h-6 text-green-400" />;
      case 'In Progress':
      case 'Progress':
        return <AlertCircle className="w-6 h-6 text-amber-400" />;
      default:
        return <Circle className="w-6 h-6 text-pink-300" />;
    }
  };

  const getStatusBadge = (status) => {
    const badgeStyles = {
      'Started': 'bg-pink-100 text-pink-700 border border-pink-200',
      'Pending': 'bg-pink-100 text-pink-700 border border-pink-200',
      'On Hold': 'bg-purple-100 text-purple-700 border border-purple-200',
      'In Progress': 'bg-amber-100 text-amber-700 border border-amber-200',
      'Finished': 'bg-green-100 text-green-700 border border-green-200',
      'Done': 'bg-green-100 text-green-700 border border-green-200',
      'pending': 'bg-pink-100 text-pink-700 border border-pink-200',
      'progress': 'bg-amber-100 text-amber-700 border border-amber-200',
      'done': 'bg-green-100 text-green-700 border border-green-200',
    };
    return (
      <span className={`text-xs font-medium px-2 py-1 rounded-full ${badgeStyles[status] || badgeStyles['Started']}`}>
        {status}
      </span>
    );
  };

  const getTodayDate = () => {
    return new Date(selectedDate).toLocaleDateString('en-US', {
      weekday: 'long',
      year: 'numeric',
      month: 'long',
      day: 'numeric',
    });
  };

  return (
    <div
      className="min-h-screen w-full"
      style={{
        background: 'linear-gradient(135deg, #fce4f0 0%, #fff5f9 50%, #e6f3ff 100%)',
      }}
    >
      <div className="max-w-6xl mx-auto px-4 py-8">
        {/* HEADER */}
        <div className="mb-8">
          <div className="flex items-center justify-between mb-4">
            <div className="flex items-center gap-3">
              <h1 className="text-4xl font-bold" style={{ color: '#ff8fb3' }}>
                {selectedUserId && users.find(u => u.id === selectedUserId)
                  ? `${users.find(u => u.id === selectedUserId).name}'s Tasks`
                  : "Pip's Tasks"}
              </h1>
              <span className="text-4xl">🐾</span>
            </div>
            <button
              onClick={() => setShowLeaderboard(!showLeaderboard)}
              className="px-4 py-2 bg-white rounded-lg font-semibold text-gray-700 hover:bg-gray-100 flex items-center gap-2"
              style={{ boxShadow: '0 8px 24px rgba(255, 143, 179, 0.15)' }}
            >
              <Trophy className="w-5 h-5" style={{ color: '#ff8fb3' }} />
              Leaderboard
            </button>
          </div>
          <p className="text-gray-600 text-sm">{getTodayDate()}</p>
        </div>

        {/* USER SELECTOR */}
        <div className="mb-8 bg-white rounded-2xl p-4 shadow-lg" style={{
          boxShadow: '0 8px 24px rgba(255, 143, 179, 0.15)',
        }}>
          <div className="flex gap-3 items-end">
            <div className="flex-1">
              <label className="block text-sm font-semibold text-gray-700 mb-2">Select User</label>
              <select
                value={selectedUserId || ''}
                onChange={(e) => setSelectedUserId(e.target.value)}
                className="w-full px-4 py-2 rounded-lg border border-gray-200 focus:outline-none focus:ring-2 focus:ring-pink-300"
              >
                <option value="">Choose a user...</option>
                {users.map((user) => (
                  <option key={user.id} value={user.id}>
                    {user.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex-1">
              <label className="block text-sm font-semibold text-gray-700 mb-2">New User Name</label>
              <input
                type="text"
                value={newUserName}
                onChange={(e) => setNewUserName(e.target.value)}
                placeholder="Name"
                className="w-full px-4 py-2 rounded-lg border border-gray-200 focus:outline-none focus:ring-2 focus:ring-pink-300"
              />
            </div>

            <div className="flex-1">
              <label className="block text-sm font-semibold text-gray-700 mb-2">Email</label>
              <input
                type="email"
                value={newUserEmail}
                onChange={(e) => setNewUserEmail(e.target.value)}
                placeholder="Email"
                className="w-full px-4 py-2 rounded-lg border border-gray-200 focus:outline-none focus:ring-2 focus:ring-pink-300"
              />
            </div>

            <button
              onClick={createUser}
              className="px-6 py-2 rounded-lg font-semibold text-white transition-all duration-200 hover:shadow-lg hover:scale-105 active:scale-95"
              style={{
                background: 'linear-gradient(135deg, #ff8fb3, #fca5d0)',
                borderRadius: '12px',
              }}
            >
              Add User
            </button>
          </div>
        </div>

        {selectedUserId && (
          <>
            {/* STATS CARDS */}
            <div className="grid grid-cols-4 gap-4 mb-8">
              {[
                { label: 'Total', value: stats.total, color: '#ff8fb3', icon: Target },
                { label: 'Done', value: stats.done, color: '#4ade80', icon: CheckCircle2 },
                { label: 'In Progress', value: stats.inProgress, color: '#facc15', icon: AlertCircle },
                { label: 'Streak', value: stats.streak, color: '#f97316', icon: Zap },
              ].map((stat, idx) => {
                const Icon = stat.icon;
                return (
                  <div
                    key={idx}
                    className="bg-white rounded-2xl p-4 text-center shadow-lg"
                    style={{
                      boxShadow: '0 8px 24px rgba(255, 143, 179, 0.15)',
                    }}
                  >
                    <Icon className="w-6 h-6 mx-auto mb-2" style={{ color: stat.color }} />
                    <p className="text-gray-500 text-xs font-semibold uppercase mb-2">
                      {stat.label}
                    </p>
                    <p className="text-3xl font-bold" style={{ color: stat.color }}>
                      {stat.value}
                    </p>
                  </div>
                );
              })}
            </div>

            {/* PROGRESS BAR */}
            <div className="mb-8 bg-white rounded-2xl p-4 shadow-lg" style={{
              boxShadow: '0 8px 24px rgba(255, 143, 179, 0.15)',
            }}>
              <div className="flex justify-between items-center mb-2">
                <p className="text-sm font-semibold text-gray-700">Daily Progress</p>
                <p className="text-sm font-bold" style={{ color: '#ff8fb3' }}>
                  {completionPercent}%
                </p>
              </div>
              <div className="w-full bg-gray-200 rounded-full h-3 overflow-hidden">
                <div
                  className="h-full rounded-full transition-all duration-300"
                  style={{
                    width: `${completionPercent}%`,
                    background: 'linear-gradient(90deg, #ff8fb3, #fca5d0)',
                  }}
                />
              </div>
            </div>

            {/* WORK LOG & DATE */}
            <div className="mb-8 bg-white rounded-2xl p-4 shadow-lg" style={{
              boxShadow: '0 8px 24px rgba(255, 143, 179, 0.15)',
            }}>
              <div className="grid grid-cols-4 gap-2 mb-4">
                <div>
                  <label className="block text-sm font-semibold text-gray-700 mb-2">Date</label>
                  <input
                    type="date"
                    value={selectedDate}
                    onChange={(e) => setSelectedDate(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-gray-200 focus:outline-none focus:ring-2 focus:ring-pink-300"
                  />
                </div>

                <div>
                  <label className="block text-sm font-semibold text-gray-700 mb-2">Hours Worked</label>
                  <input
                    type="number"
                    min="0"
                    step="0.5"
                    value={hoursWorked}
                    onChange={(e) => setHoursWorked(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-gray-200 focus:outline-none focus:ring-2 focus:ring-pink-300"
                  />
                </div>

                <div>
                  <label className="block text-sm font-semibold text-gray-700 mb-2">Notes</label>
                  <input
                    type="text"
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    placeholder="Great day!"
                    className="w-full px-3 py-2 rounded-lg border border-gray-200 focus:outline-none focus:ring-2 focus:ring-pink-300"
                  />
                </div>

                <div className="flex items-end">
                  <button
                    onClick={saveWorkLog}
                    className="w-full px-4 py-2 rounded-lg font-semibold text-white transition-all duration-200 hover:shadow-lg hover:scale-105 active:scale-95"
                    style={{
                      background: 'linear-gradient(135deg, #ff8fb3, #fca5d0)',
                      borderRadius: '12px',
                    }}
                  >
                    Save Log
                  </button>
                </div>
              </div>
            </div>

            {/* ADD TASK */}
            <div className="mb-8 bg-white rounded-2xl p-4 shadow-lg" style={{
              boxShadow: '0 8px 24px rgba(255, 143, 179, 0.15)',
            }}>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={inputValue}
                  onChange={(e) => setInputValue(e.target.value)}
                  onKeyPress={(e) => e.key === 'Enter' && addTask()}
                  placeholder="Add a new task..."
                  className="flex-1 px-4 py-3 rounded-lg border border-gray-200 focus:outline-none focus:ring-2 focus:ring-pink-300"
                />
                <button
                  onClick={addTask}
                  className="px-6 py-3 rounded-lg font-semibold text-white transition-all duration-200 hover:shadow-lg hover:scale-105 active:scale-95"
                  style={{
                    background: 'linear-gradient(135deg, #ff8fb3, #fca5d0)',
                    borderRadius: '12px',
                  }}
                >
                  Add
                </button>
              </div>
            </div>

            {/* FILTER TABS */}
            <div className="mb-8 flex gap-2 flex-wrap">
              {['all', 'Started', 'In Progress', 'Finished'].map((tab) => (
                <button
                  key={tab}
                  onClick={() => setFilter(tab)}
                  className={`px-4 py-2 rounded-full font-semibold transition-all duration-200 ${
                    filter === tab
                      ? 'shadow-lg '
                      : 'bg-white text-gray-600 hover:bg-gray-100'
                  }`}
                  style={{
                    ...(filter === tab && {
                      background: 'linear-gradient(135deg, #ff8fb3, #fca5d0)',
                      color: 'white',
                      boxShadow: '0 8px 24px rgba(255, 143, 179, 0.3)',
                    }),
                    borderRadius: '24px',
                  }}
                >
                  {tab.charAt(0).toUpperCase() + tab.slice(1)}
                </button>
              ))}
            </div>

            {/* TASK LIST */}
            <div className="space-y-3">
              {filteredTasks.length === 0 ? (
                <div className="bg-white rounded-2xl p-8 text-center shadow-lg" style={{
                  boxShadow: '0 8px 24px rgba(255, 143, 179, 0.15)',
                }}>
                  <p className="text-gray-400 text-lg mb-2">✨ No tasks yet!</p>
                </div>
              ) : (
                filteredTasks.map((task) => (
                  <div
                    key={task.id}
                    className={`bg-white rounded-2xl p-4 shadow-lg flex items-center gap-4 group transition-all duration-200 ${
                      task.status === 'Finished' ? 'opacity-60' : ''
                    }`}
                    style={{
                      boxShadow: '0 8px 24px rgba(255, 143, 179, 0.15)',
                    }}
                  >
                    <button
                      onClick={() => cycleStatus(task.id)}
                      className="flex-shrink-0 hover:scale-110 transition-transform duration-200"
                    >
                      {getStatusIcon(task.status)}
                    </button>

                    <div className="flex-1">
                      {editingId === task.id ? (
                        <input
                          autoFocus
                          type="text"
                          value={editingText}
                          onChange={(e) => setEditingText(e.target.value)}
                          onKeyDown={(e) => handleEditKeyDown(e, task.id)}
                          onBlur={() => updateTask(task.id, editingText)}
                          className="w-full px-3 py-2 rounded-lg border border-pink-300 focus:outline-none focus:ring-2 focus:ring-pink-400"
                        />
                      ) : (
                        <span className={`text-gray-800 ${
                          task.status === 'Finished' ? 'line-through text-gray-400' : ''
                        }`}>
                          {task.task_name}
                        </span>
                      )}
                    </div>

                    <select
                      value={task.status}
                      onChange={(e) => updateTaskStatus(task.id, e.target.value)}
                      className="flex-shrink-0 px-3 py-1 rounded-lg border border-gray-300 text-sm font-medium cursor-pointer focus:outline-none focus:ring-2 focus:ring-pink-400"
                      style={{
                        backgroundColor: task.status === 'Started' ? '#fce4f0' : 
                                         task.status === 'In Progress' ? '#fef3c7' : 
                                         task.status === 'Finished' ? '#dcfce7' : '#f3f4f6'
                      }}
                    >
                      <option value="Started">▶️ Started</option>
                      <option value="In Progress">🔄 In Progress</option>
                      <option value="Finished">✓ Finished</option>
                    </select>

                    <button
                      onClick={() => startEdit(task)}
                      className="flex-shrink-0 text-gray-400 hover:text-blue-500 transition-colors duration-200"
                    >
                      <Edit2 className="w-5 h-5" />
                    </button>

                    <button
                      onClick={() => setTaskForDeletion(task.id)}
                      className="flex-shrink-0 text-gray-400 hover:text-red-500 transition-colors duration-200"
                    >
                      <Trash2 className="w-5 h-5" />
                    </button>
                  </div>
                ))
              )}
            </div>
          </>
        )}

        {/* LEADERBOARD MODAL */}
        {showLeaderboard && (
          <div className="fixed inset-0 bg-black/50 backdrop-blur-sm flex items-center justify-center z-50 p-4">
            <div className="bg-white rounded-2xl p-6 max-w-md w-full shadow-2xl">
              <div className="flex items-center gap-3 mb-4">
                <Trophy className="w-8 h-8" style={{ color: '#ff8fb3' }} />
                <h2 className="text-2xl font-bold text-gray-800">Weekly Leaderboard</h2>
              </div>

              <div className="space-y-2 max-h-96 overflow-y-auto">
                {leaderboard.map((entry) => (
                  <div key={entry.user_id} className="flex items-center justify-between p-3 bg-gray-50 rounded-lg">
                    <div className="flex items-center gap-3">
                      <span className="text-lg font-bold" style={{ color: '#ff8fb3' }}>
                        #{entry.rank}
                      </span>
                      <div>
                        <p className="font-semibold text-gray-800">{entry.user_name}</p>
                        <p className="text-sm text-gray-500">{entry.total_hours.toFixed(1)} hours</p>
                      </div>
                    </div>
                    <div className="text-right">
                      <p className="text-xl font-bold text-gray-800">{entry.total_hours.toFixed(0)}h</p>
                    </div>
                  </div>
                ))}
              </div>

              <button
                onClick={() => setShowLeaderboard(false)}
                className="w-full mt-4 px-4 py-2 rounded-lg font-semibold text-white transition-all duration-200 hover:shadow-lg hover:scale-105 active:scale-95"
                style={{
                  background: 'linear-gradient(135deg, #ff8fb3, #fca5d0)',
                }}
              >
                Close
              </button>
            </div>
          </div>
        )}

        {/* DELETE CONFIRMATION MODAL */}
        {taskToDelete && (
          <div className="fixed inset-0 bg-black/50 backdrop-blur-sm flex items-center justify-center z-50 p-4 animate-in fade-in duration-200">
            <div className="bg-white rounded-3xl p-6 max-w-sm w-full shadow-2xl transform transition-all scale-100">
              <div className="flex flex-col items-center text-center">
                <div className="w-16 h-16 bg-red-100 rounded-full flex items-center justify-center mb-4">
                  <Trash2 className="w-8 h-8 text-red-500" />
                </div>
                <h3 className="text-2xl font-bold text-gray-800 mb-2">Delete Task?</h3>
                <p className="text-gray-500 mb-6 font-medium">
                  Are you sure you want to delete this task? This action cannot be undone. 🐾
                </p>
                <div className="flex gap-3 w-full">
                  <button
                    onClick={cancelDelete}
                    className="flex-1 px-4 py-3 rounded-xl font-bold text-gray-600 bg-gray-100 hover:bg-gray-200 transition-all duration-200"
                  >
                    Cancel
                  </button>
                  <button
                    onClick={confirmDeleteTask}
                    className="flex-1 px-4 py-3 rounded-xl font-bold text-white transition-all duration-200 hover:shadow-lg active:scale-95"
                    style={{
                      background: 'linear-gradient(135deg, #ff4b4b, #ff7676)',
                      boxShadow: '0 8px 20px rgba(255, 75, 75, 0.3)',
                    }}
                  >
                    Delete Task
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* WORK LOG SUCCESS MODAL */}
        {showWorkLogSuccess && (
          <div className="fixed inset-0 bg-black/50 backdrop-blur-sm flex items-center justify-center z-50 p-4 animate-in fade-in duration-200">
            <div className="bg-white rounded-3xl p-6 max-w-sm w-full shadow-2xl transform transition-all scale-100">
              <div className="flex flex-col items-center text-center">
                <div className="w-16 h-16 bg-green-100 rounded-full flex items-center justify-center mb-4">
                  <CheckCircle2 className="w-8 h-8 text-green-500" />
                </div>
                <h3 className="text-2xl font-bold text-gray-800 mb-2">Saved!</h3>
                <p className="text-gray-500 font-medium">
                  Your work log has been successfully saved. Great job today! 🐾
                </p>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export default TodoApp;
