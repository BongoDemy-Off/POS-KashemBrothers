import { useState, useEffect } from 'react';
import { collection, query, getDocs, doc, updateDoc, addDoc } from 'firebase/firestore';
import { db } from '../firebase';
import { Search, UserCircle, CheckCircle, XCircle, Calendar, DollarSign, Loader2 } from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';

export default function HR() {
  const { t, currentLang } = useLanguage();
  const [users, setUsers] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  
  const [activeTab, setActiveTab] = useState<'staff' | 'attendance' | 'salary'>('staff');

  const fetchUsers = async () => {
    setLoading(true);
    try {
      const q = query(collection(db, 'users'));
      const snap = await getDocs(q);
      setUsers(snap.docs.map(d => ({ id: d.id, ...d.data() })));
    } catch (error) {
      console.error("Error fetching users:", error);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchUsers();
  }, []);

  const handleRoleUpdate = async (userId: string, newRole: string) => {
    try {
      await updateDoc(doc(db, 'users', userId), { role: newRole });
      fetchUsers();
    } catch (error) {
      console.error("Error updating role:", error);
      alert(t('failed_update_role'));
    }
  };

  const handleStatusUpdate = async (userId: string, newStatus: string) => {
    try {
      await updateDoc(doc(db, 'users', userId), { status: newStatus });
      fetchUsers();
    } catch (error) {
      console.error("Error updating status:", error);
      alert(t('failed_update_status'));
    }
  };

  const markAttendance = async (userId: string, userName: string, status: string) => {
    try {
      await addDoc(collection(db, 'attendance'), {
        userId,
        userName,
        date: new Date().toISOString(),
        status
      });
      const statusTranslated = t(status);
      alert(t('attendance_marked_success').replace('{status}', statusTranslated).replace('{name}', userName));
    } catch (error) {
      console.error("Error marking attendance:", error);
    }
  };

  const paySalary = async (userId: string, userName: string) => {
    const amount = prompt(t('enter_salary_amount').replace('{name}', userName));
    if (!amount || isNaN(Number(amount))) return;
    
    try {
      await addDoc(collection(db, 'salaries'), {
        userId,
        userName,
        month: new Date().toISOString().slice(0, 7), // YYYY-MM
        amount: Number(amount),
        paidDate: new Date().toISOString()
      });
      const formattedAmount = currentLang === 'bn' ? Number(amount).toLocaleString('bn-BD') : amount;
      alert(t('salary_paid_success').replace('{amount}', formattedAmount).replace('{name}', userName));
    } catch (error) {
      console.error("Error paying salary:", error);
    }
  };

  const filteredUsers = users.filter(u => 
    u.name?.toLowerCase().includes(searchQuery.toLowerCase()) || 
    u.email?.toLowerCase().includes(searchQuery.toLowerCase())
  );

  return (
    <div className="space-y-6">
      <div className="flex justify-between items-center">
        <h1 className="text-2xl font-bold text-gray-900 dark:text-white">{t('hr_management')}</h1>
      </div>

      <div className="flex gap-2 p-1 bg-white dark:bg-slate-800 rounded-xl shadow-sm border border-gray-100 dark:border-slate-700 w-fit">
        <button 
          className={`px-4 py-2 text-sm font-medium rounded-lg transition-colors ${activeTab === 'staff' ? 'bg-indigo-50 dark:bg-indigo-900/30 text-indigo-700 dark:text-indigo-400' : 'text-gray-600 dark:text-slate-400 hover:bg-gray-50 dark:hover:bg-slate-700'}`}
          onClick={() => setActiveTab('staff')}
        >
          {t('staff_directory')}
        </button>
        <button 
          className={`px-4 py-2 text-sm font-medium rounded-lg transition-colors ${activeTab === 'attendance' ? 'bg-indigo-50 dark:bg-indigo-900/30 text-indigo-700 dark:text-indigo-400' : 'text-gray-600 dark:text-slate-400 hover:bg-gray-50 dark:hover:bg-slate-700'}`}
          onClick={() => setActiveTab('attendance')}
        >
          {t('daily_attendance')}
        </button>
        <button 
          className={`px-4 py-2 text-sm font-medium rounded-lg transition-colors ${activeTab === 'salary' ? 'bg-indigo-50 dark:bg-indigo-900/30 text-indigo-700 dark:text-indigo-400' : 'text-gray-600 dark:text-slate-400 hover:bg-gray-50 dark:hover:bg-slate-700'}`}
          onClick={() => setActiveTab('salary')}
        >
          {t('salary_payment')}
        </button>
      </div>

      <div className="bg-white dark:bg-slate-800 rounded-2xl shadow-sm border border-gray-100 dark:border-slate-700 overflow-hidden hover:shadow-md transition-shadow">
        <div className="p-4 border-b border-gray-100 dark:border-slate-700">
          <div className="relative max-w-md">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 dark:text-slate-500" size={20} />
            <input 
              type="text"
              placeholder={t('search_staff')}
              className="w-full pl-10 pr-4 py-2 bg-gray-50 dark:bg-slate-700 border border-gray-200 dark:border-slate-600 rounded-lg focus:ring-2 focus:ring-indigo-500 outline-none dark:text-white"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
            />
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-slate-50 dark:bg-slate-900/50 text-gray-500 dark:text-slate-400 text-sm uppercase tracking-wider">
                <th className="p-4 font-medium">{t('staff_details')}</th>
                {activeTab === 'staff' && (
                  <>
                    <th className="p-4 font-medium">{t('role')}</th>
                    <th className="p-4 font-medium">{t('status')}</th>
                    <th className="p-4 font-medium text-right">{t('actions')}</th>
                  </>
                )}
                {activeTab === 'attendance' && (
                  <th className="p-4 font-medium text-right">{t('mark_attendance')}</th>
                )}
                {activeTab === 'salary' && (
                  <th className="p-4 font-medium text-right">{t('process_salary')}</th>
                )}
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100 dark:divide-slate-700">
              {loading ? (
                <tr>
                  <td colSpan={4} className="p-8 text-center text-gray-500">
                    <div className="flex flex-col items-center justify-center space-y-2">
                      <Loader2 className="w-8 h-8 animate-spin text-indigo-600" />
                      <span>{t('loading_staff')}</span>
                    </div>
                  </td>
                </tr>
              ) : filteredUsers.length === 0 ? (
                <tr>
                  <td colSpan={4} className="p-8 text-center text-gray-500">{t('no_staff_found')}</td>
                </tr>
              ) : (
                filteredUsers.map((user) => (
                  <tr key={user.id} className="hover:bg-indigo-50/40 dark:hover:bg-slate-700/50 transition-colors">
                    <td className="p-4">
                      <div className="flex items-center gap-3">
                        <div className="w-10 h-10 rounded-full bg-indigo-50 dark:bg-indigo-900/30 flex items-center justify-center text-indigo-600 dark:text-indigo-400">
                          <UserCircle size={24} />
                        </div>
                        <div>
                          <p className="font-medium text-gray-900 dark:text-white">{user.name}</p>
                          <p className="text-xs text-gray-500 dark:text-slate-400">{user.email}</p>
                        </div>
                      </div>
                    </td>
                    
                    {activeTab === 'staff' && (
                      <>
                        <td className="p-4">
                          <select 
                            className="p-1.5 bg-gray-50 dark:bg-slate-700 border border-gray-300 dark:border-slate-600 rounded-lg text-sm focus:ring-2 focus:ring-indigo-500 outline-none capitalize dark:text-white"
                            value={user.role}
                            onChange={(e) => handleRoleUpdate(user.id, e.target.value)}
                            disabled={user.email === 'bongodemy.official@gmail.com'}
                          >
                            <option value="pending">{t('pending')}</option>
                            <option value="salesman">{t('salesman')}</option>
                            <option value="godown">{t('godown_staff')}</option>
                            <option value="manager">{t('manager')}</option>
                            <option value="admin">{t('admin')}</option>
                          </select>
                        </td>
                        <td className="p-4">
                          <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium capitalize ${user.status === 'active' ? 'bg-green-50 dark:bg-green-900/20 text-green-700 dark:text-green-400' : 'bg-red-50 dark:bg-red-900/20 text-red-700 dark:text-red-400'}`}>
                            {user.status === 'active' ? <CheckCircle size={14} /> : <XCircle size={14} />}
                            {t(user.status)}
                          </span>
                        </td>
                        <td className="p-4 text-right">
                          <button 
                            onClick={() => handleStatusUpdate(user.id, user.status === 'active' ? 'inactive' : 'active')}
                            disabled={user.email === 'bongodemy.official@gmail.com'}
                            className={`px-3 py-1.5 text-sm font-medium rounded-lg transition-colors disabled:opacity-50 ${user.status === 'active' ? 'text-red-600 dark:text-red-400 bg-red-50 dark:bg-red-900/20 hover:bg-red-100 dark:hover:bg-red-900/30' : 'text-green-600 dark:text-green-400 bg-green-50 dark:bg-green-900/20 hover:bg-green-100 dark:hover:bg-green-900/30'}`}
                          >
                            {user.status === 'active' ? t('deactivate') : t('activate')}
                          </button>
                        </td>
                      </>
                    )}

                    {activeTab === 'attendance' && (
                      <td className="p-4 text-right">
                        <div className="flex justify-end gap-2">
                          <button onClick={() => markAttendance(user.id, user.name, 'present')} className="px-3 py-1.5 bg-green-50 dark:bg-green-900/20 text-green-700 dark:text-green-400 hover:bg-green-100 dark:hover:bg-green-900/30 rounded-lg text-sm font-medium">{t('present')}</button>
                          <button onClick={() => markAttendance(user.id, user.name, 'absent')} className="px-3 py-1.5 bg-red-50 dark:bg-red-900/20 text-red-700 dark:text-red-400 hover:bg-red-100 dark:hover:bg-red-900/30 rounded-lg text-sm font-medium">{t('absent')}</button>
                          <button onClick={() => markAttendance(user.id, user.name, 'leave')} className="px-3 py-1.5 bg-amber-50 dark:bg-amber-900/20 text-amber-700 dark:text-amber-400 hover:bg-amber-100 dark:hover:bg-amber-900/30 rounded-lg text-sm font-medium">{t('leave')}</button>
                        </div>
                      </td>
                    )}

                    {activeTab === 'salary' && (
                      <td className="p-4 text-right">
                        <button onClick={() => paySalary(user.id, user.name)} className="px-4 py-2 bg-indigo-50 dark:bg-indigo-900/30 text-indigo-700 dark:text-indigo-400 hover:bg-indigo-100 dark:hover:bg-indigo-900/40 rounded-lg text-sm font-medium flex items-center gap-2 ml-auto">
                          <DollarSign size={16} />
                          {t('pay_salary')}
                        </button>
                      </td>
                    )}
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
