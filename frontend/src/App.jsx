import React, { useState, useEffect } from 'react';
import {
  FolderOpen, Search, UploadCloud, LogOut,
  FileText, Calendar, Tag, Plus, Download, Eye, Trash2,
  ChevronRight, BarChart3, Database, Shield, X, AlertCircle, CheckCircle2,
  FileSpreadsheet, FileArchive, ImageIcon, ChevronLeft, RefreshCw
} from 'lucide-react';

const API_BASE = 'http://192.168.70.18:8000';

export default function App() {
  // Global States
  const [token, setToken] = useState(localStorage.getItem('token') || '');
  const [user, setUser] = useState(null);

  const [currentPage, setCurrentPage] = useState('dashboard'); // dashboard, documents

  // Auth state
  const [usernameInput, setUsernameInput] = useState('');
  const [passwordInput, setPasswordInput] = useState('');
  const [authError, setAuthError] = useState('');
  const [authLoading, setAuthLoading] = useState(false);

  // Search & Filter States
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [docsPage, setDocsPage] = useState(1);
  const [docsLimit] = useState(10);

  // Data States
  const [documents, setDocuments] = useState([]);
  const [totalDocs, setTotalDocs] = useState(0);
  const [stats, setStats] = useState(null);
  const [dataLoading, setDataLoading] = useState(false);

  // Modals / Overlays
  const [isUploadOpen, setIsUploadOpen] = useState(false);
  const [previewDoc, setPreviewDoc] = useState(null);

  // Upload Form State
  const [uploadNomor, setUploadNomor] = useState('');
  const [uploadPerihal, setUploadPerihal] = useState('');
  const [uploadKategori, setUploadKategori] = useState('ND');
  const [uploadTanggal, setUploadTanggal] = useState(new Date().toISOString().split('T')[0]);
  const [uploadDeskripsi, setUploadDeskripsi] = useState('');
  const [uploadFile, setUploadFile] = useState(null);
  const [uploadLoading, setUploadLoading] = useState(false);
  const [uploadError, setUploadError] = useState('');
  const [uploadSuccess, setUploadSuccess] = useState(false);



  // Fetch current user details if token exists
  useEffect(() => {
    if (token) {
      localStorage.setItem('token', token);
      fetchUserInfo();
    } else {
      localStorage.removeItem('token');
      setUser(null);
    }
  }, [token]);

  // Fetch dashboard stats and initial documents
  useEffect(() => {
    if (user) {
      fetchDashboardStats();
      fetchDocuments();
    }
  }, [user, currentPage, docsPage, selectedCategory, startDate, endDate]);

  // Real-time search trigger
  useEffect(() => {
    if (user) {
      const delayDebounce = setTimeout(() => {
        setDocsPage(1);
        fetchDocuments();
      }, 300);
      return () => clearTimeout(delayDebounce);
    }
  }, [searchQuery]);

  const fetchUserInfo = async () => {
    try {
      const res = await fetch(`${API_BASE}/api/auth/me`, {
        headers: { 'Authorization': `Bearer ${token}` }
      });
      if (res.ok) {
        const data = await res.json();
        setUser(data);
      } else {
        handleLogout();
      }
    } catch (err) {
      handleLogout();
    }
  };

  const fetchDashboardStats = async () => {
    try {
      const res = await fetch(`${API_BASE}/api/dashboard/stats`, {
        headers: { 'Authorization': `Bearer ${token}` }
      });
      if (res.ok) {
        const data = await res.json();
        setStats(data);
      }
    } catch (err) {
      console.error("Failed to fetch dashboard stats", err);
    }
  };

  const fetchDocuments = async () => {
    if (!user) return;
    setDataLoading(true);
    try {
      const params = new URLSearchParams({
        page: docsPage,
        limit: docsLimit
      });
      if (searchQuery) params.append('q', searchQuery);
      if (selectedCategory) params.append('kategori', selectedCategory);
      if (startDate) params.append('tanggal_mulai', startDate);
      if (endDate) params.append('tanggal_akhir', endDate);

      const res = await fetch(`${API_BASE}/api/documents?${params.toString()}`, {
        headers: { 'Authorization': `Bearer ${token}` }
      });
      if (res.ok) {
        const data = await res.json();
        setDocuments(data.documents);
        setTotalDocs(data.total);
      }
    } catch (err) {
      console.error("Failed to fetch documents", err);
    } finally {
      setDataLoading(false);
    }
  };

  const handleLogin = async (e) => {
    e.preventDefault();
    if (!usernameInput || !passwordInput) return;
    setAuthLoading(true);
    setAuthError('');
    try {
      const res = await fetch(`${API_BASE}/api/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username: usernameInput, password: passwordInput })
      });
      if (res.ok) {
        const data = await res.json();
        setToken(data.access_token);
        setUsernameInput('');
        setPasswordInput('');
      } else {
        const errData = await res.json();
        setAuthError(errData.detail || 'Login failed. Please check credentials.');
      }
    } catch (err) {
      setAuthError('Connection error. Is backend running?');
    } finally {
      setAuthLoading(false);
    }
  };

  const handleLogout = () => {
    setToken('');
    setUser(null);
    localStorage.removeItem('token');
  };

  const handleUploadSubmit = async (e) => {
    e.preventDefault();
    if (!uploadNomor || !uploadPerihal || !uploadFile) {
      setUploadError('Please fill in all required fields and select a file.');
      return;
    }
    setUploadLoading(true);
    setUploadError('');
    setUploadSuccess(false);

    const formData = new FormData();
    formData.append('nomor', uploadNomor);
    formData.append('perihal', uploadPerihal);
    formData.append('kategori', uploadKategori);
    formData.append('tanggal', uploadTanggal);
    formData.append('deskripsi', uploadDeskripsi);
    formData.append('file', uploadFile);

    try {
      const res = await fetch(`${API_BASE}/api/documents`, {
        method: 'POST',
        headers: { 'Authorization': `Bearer ${token}` },
        body: formData
      });
      if (res.ok) {
        setUploadSuccess(true);
        // Reset form
        setUploadNomor('');
        setUploadPerihal('');
        setUploadDeskripsi('');
        setUploadFile(null);
        // Refresh data
        fetchDashboardStats();
        fetchDocuments();
        setTimeout(() => {
          setIsUploadOpen(false);
          setUploadSuccess(false);
        }, 1500);
      } else {
        const errData = await res.json();
        setUploadError(errData.detail || 'Upload failed.');
      }
    } catch (err) {
      setUploadError('Connection error.');
    } finally {
      setUploadLoading(false);
    }
  };

  const handleDeleteDoc = async (id) => {
    if (!window.confirm("Are you sure you want to delete this document permanently?")) return;
    try {
      const res = await fetch(`${API_BASE}/api/documents/${id}`, {
        method: 'DELETE',
        headers: { 'Authorization': `Bearer ${token}` }
      });
      if (res.ok) {
        fetchDashboardStats();
        fetchDocuments();
        if (previewDoc && previewDoc.id === id) {
          setPreviewDoc(null);
        }
      } else {
        const errData = await res.json();
        alert(errData.detail || 'Delete failed.');
      }
    } catch (err) {
      alert('Connection error.');
    }
  };

  // Helper for beautiful doc category styles (Enhanced High Contrast)
  const getCategoryBadge = (cat) => {
    const styles = {
      'Kontrak': 'bg-blue-50 text-blue-700 border border-blue-200 font-semibold shadow-sm',
      'Keuangan': 'bg-emerald-50 text-emerald-700 border border-emerald-200 font-semibold shadow-sm',
      'SK': 'bg-purple-50 text-purple-700 border border-purple-200 font-semibold shadow-sm',
      'MOU': 'bg-amber-50 text-amber-700 border border-amber-200 font-semibold shadow-sm',
    };
    return styles[cat] || 'bg-slate-100 text-slate-700 border border-slate-350 font-semibold shadow-sm';
  };

  // Helper for choosing premium icons based on file type
  const getFileIcon = (path) => {
    const ext = path.split('.').pop().toLowerCase();
    if (ext === 'pdf') return <FileText className="w-5 h-5 text-red-500" />;
    if (['docx', 'doc'].includes(ext)) return <FileText className="w-5 h-5 text-blue-500" />;
    if (['xlsx', 'xls'].includes(ext)) return <FileSpreadsheet className="w-5 h-5 text-emerald-500" />;
    if (['png', 'jpg', 'jpeg'].includes(ext)) return <ImageIcon className="w-5 h-5 text-violet-500" />;
    return <FileArchive className="w-5 h-5 text-slate-500" />;
  };

  // Render Login view
  if (!user) {
    return (
      <div className="flex min-h-screen items-center justify-center p-4">
        {/* Decorative Background Elements */}
        <div className="absolute top-1/4 left-1/4 w-72 h-72 bg-blue-400/20 rounded-full blur-3xl -z-10 animate-pulse"></div>
        <div className="absolute bottom-1/4 right-1/4 w-82 h-82 bg-purple-400/20 rounded-full blur-3xl -z-10 animate-pulse duration-4000"></div>

        <div className="w-full max-w-md glass-card rounded-3xl p-8 border border-white/20 relative overflow-hidden transition-all duration-300">
          <div className="text-center mb-8">
            <div className="inline-flex p-4 bg-gradient-to-tr from-blue-600 to-indigo-600 rounded-2xl text-white shadow-xl shadow-blue-500/20 mb-4 animate-bounce">
              <FolderOpen className="w-8 h-8" />
            </div>
            <h1 className="text-3xl font-extrabold tracking-tight">
              <span className="text-slate-900 ">Digital </span>
              <span className="bg-gradient-to-r from-blue-500 to-violet-500 bg-clip-text text-transparent">OPS</span>
            </h1>
            <p className="text-slate-700 mt-2 text-sm font-semibold">
              Sistem Pengarsipan Dokumen Digital Internal
            </p>
          </div>

          <form onSubmit={handleLogin} className="space-y-5">
            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-slate-700 mb-2">
                Username
              </label>
              <input
                type="text"
                className="w-full px-4 py-3 bg-white border border-slate-350 rounded-2xl focus:outline-none focus:ring-2 focus:ring-blue-500:ring-blue-400 transition-all text-slate-900 placeholder-slate-450 font-medium"
                placeholder="Enter your username..."
                value={usernameInput}
                onChange={(e) => setUsernameInput(e.target.value)}
                required
              />
            </div>

            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-slate-700 mb-2">
                Password
              </label>
              <input
                type="password"
                className="w-full px-4 py-3 bg-white border border-slate-350 rounded-2xl focus:outline-none focus:ring-2 focus:ring-blue-500:ring-blue-400 transition-all text-slate-900 placeholder-slate-450 font-medium"
                placeholder="••••••••"
                value={passwordInput}
                onChange={(e) => setPasswordInput(e.target.value)}
                required
              />
            </div>

            {authError && (
              <div className="flex items-center gap-2 p-3 bg-red-500/10 border border-red-500/20 text-red-500 text-sm rounded-xl">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{authError}</span>
              </div>
            )}

            <button
              type="submit"
              disabled={authLoading}
              className="w-full py-3.5 bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-700 hover:to-indigo-700 text-white font-semibold rounded-2xl transition-all duration-300 transform active:scale-[0.98] shadow-lg shadow-blue-500/20 hover:shadow-blue-500/30 flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
            >
              {authLoading ? 'Signing in...' : 'Sign In'}
              {!authLoading && <ChevronRight className="w-4 h-4" />}
            </button>
          </form>

          {/* Quick instructions to developer/user */}
          <div className="mt-8 pt-6 border-t border-slate-200 flex justify-between text-xs text-slate-400">
            <span>Admin: <strong className="text-slate-500">admin / admin123</strong></span>
            <span>Viewer: <strong className="text-slate-500">viewer / viewer123</strong></span>
          </div>
        </div>
      </div>
    );
  }

  // Render Full Application Layout once logged in
  return (
    <div className="flex min-h-screen">

      {/* Sidebar Navigation */}
      <aside className="w-72 glass border-r border-slate-200/50 p-6 flex flex-col justify-between hidden md:flex shrink-0">
        <div className="space-y-8">
          {/* Logo Brand */}
          <div className="flex items-center gap-3">
            <div className="p-3 bg-gradient-to-tr from-blue-600 to-indigo-600 rounded-2xl text-white shadow-lg shadow-blue-500/20">
              <FolderOpen className="w-6 h-6" />
            </div>
            <div>
              <h1 className="text-xl font-bold tracking-tight text-slate-900">
                Digital <span className="bg-gradient-to-r from-blue-500 to-violet-500 bg-clip-text text-transparent">OPS</span>
              </h1>
              <span className="text-[10px] uppercase tracking-wider font-bold text-slate-600 bg-slate-100 px-1.5 py-0.5 rounded border border-slate-200">Archive Portal</span>
            </div>
          </div>

          {/* Nav Items */}
          <nav className="space-y-2">
            <button
              onClick={() => { setCurrentPage('dashboard'); setDocsPage(1); }}
              className={`w-full flex items-center gap-3 px-4 py-3 rounded-2xl transition-all duration-200 font-bold text-sm cursor-pointer ${currentPage === 'dashboard'
                ? 'bg-blue-600 text-white shadow-lg shadow-blue-500/15'
                : 'text-slate-700 hover:text-blue-600:text-blue-400 hover:bg-slate-100:bg-slate-800'
                }`}
            >
              <BarChart3 className="w-5 h-5" />
              Dashboard
            </button>
            <button
              onClick={() => { setCurrentPage('documents'); setDocsPage(1); }}
              className={`w-full flex items-center gap-3 px-4 py-3 rounded-2xl transition-all duration-200 font-bold text-sm cursor-pointer ${currentPage === 'documents'
                ? 'bg-blue-600 text-white shadow-lg shadow-blue-500/15'
                : 'text-slate-700 hover:text-blue-600:text-blue-400 hover:bg-slate-100:bg-slate-800'
                }`}
            >
              <Database className="w-5 h-5" />
              Arsip Dokumen
            </button>
          </nav>
        </div>

        {/* Sidebar Footer User Details */}
        <div className="space-y-4 pt-6 border-t border-slate-200/50">
          <div className="flex items-center gap-3 px-2">
            <div className="w-10 h-10 rounded-full bg-gradient-to-tr from-blue-500 to-indigo-600 flex items-center justify-center text-white font-bold text-sm shadow">
              {user.username[0].toUpperCase()}
            </div>
            <div className="overflow-hidden">
              <h4 className="font-semibold text-sm truncate text-slate-900 capitalize">
                {user.username}
              </h4>
              <span className="inline-flex items-center gap-1 text-[10px] font-extrabold uppercase px-2 py-0.5 rounded bg-slate-200/80 text-slate-800 border border-slate-350">
                <Shield className="w-2.5 h-2.5" />
                {user.role}
              </span>
            </div>
          </div>
          <button
            onClick={handleLogout}
            className="w-full flex items-center gap-3 px-4 py-3 text-red-500 hover:bg-red-500/10 rounded-2xl transition-all font-medium text-sm cursor-pointer"
          >
            <LogOut className="w-5 h-5" />
            Logout
          </button>
        </div>
      </aside>

      {/* Main Panel */}
      <main className="flex-1 flex flex-col min-w-0 overflow-y-auto max-h-screen">

        {/* Global Toolbar Header */}
        <header className="glass border-b border-slate-200/50 px-6 py-4 flex items-center justify-between sticky top-0 z-10">
          <div className="flex items-center gap-3 md:hidden">
            <div className="p-2 bg-blue-600 rounded-xl text-white">
              <FolderOpen className="w-5 h-5" />
            </div>
            <h1 className="text-lg font-bold tracking-tight text-slate-900">
              Digital <span className="text-blue-500">OPS</span>
            </h1>
          </div>

          {/* Dashboard Title or Section */}
          <div className="hidden md:block">
            <h2 className="text-xl font-bold capitalize text-slate-900">
              {currentPage === 'dashboard' ? 'Welcome Back!' : 'Arsip Dokumen'}
            </h2>
            <p className="text-xs text-slate-700 mt-0.5 font-semibold">
              {currentPage === 'dashboard' ? 'Overview performa dan dokumen terkini.' : 'Kelola dan cari dokumen menggunakan filter pintar.'}
            </p>
          </div>

          <div className="flex items-center gap-4">

            {/* Admin Upload Button */}
            {user.role === 'admin' && (
              <button
                onClick={() => setIsUploadOpen(true)}
                className="px-4 py-2.5 bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-700 hover:to-indigo-700 text-white font-semibold rounded-xl text-sm transition-all duration-300 transform active:scale-95 shadow-md shadow-blue-500/10 flex items-center gap-2 cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                Upload Baru
              </button>
            )}

            {/* Logout Mobile */}
            <button
              onClick={handleLogout}
              className="p-2.5 bg-red-500/10 hover:bg-red-500/20 text-red-500 rounded-xl transition-all md:hidden cursor-pointer"
              title="Logout"
            >
              <LogOut className="w-5 h-5" />
            </button>
          </div>
        </header>

        {/* Content Body Container */}
        <div className="p-6 md:p-8 space-y-8 flex-1">

          {/* Mobile Bottom Navigation Bar (Responsive fallback) */}
          <div className="md:hidden flex gap-2 p-1.5 bg-slate-100 border border-slate-200/50 rounded-2xl mb-4">
            <button
              onClick={() => { setCurrentPage('dashboard'); setDocsPage(1); }}
              className={`flex-1 py-2.5 rounded-xl font-medium text-xs flex items-center justify-center gap-1.5 ${currentPage === 'dashboard' ? 'bg-blue-600 text-white shadow' : 'text-slate-400'
                }`}
            >
              <BarChart3 className="w-4 h-4" />
              Dashboard
            </button>
            <button
              onClick={() => { setCurrentPage('documents'); setDocsPage(1); }}
              className={`flex-1 py-2.5 rounded-xl font-medium text-xs flex items-center justify-center gap-1.5 ${currentPage === 'documents' ? 'bg-blue-600 text-white shadow' : 'text-slate-400'
                }`}
            >
              <Database className="w-4 h-4" />
              Arsip
            </button>
          </div>

          {/* VIEW: DASHBOARD */}
          {currentPage === 'dashboard' && (
            <div className="space-y-8">

              {/* Statistic Grids */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">

                {/* Stat 1: Total Documents */}
                <div className="glass-card rounded-3xl p-6 relative overflow-hidden group">
                  <div className="absolute top-0 right-0 p-8 opacity-5 group-hover:scale-110 transition-transform duration-300">
                    <Database className="w-24 h-24 text-blue-500" />
                  </div>
                  <span className="text-xs uppercase font-extrabold text-slate-700">
                    Total Dokumen
                  </span>
                  <h3 className="text-3xl font-extrabold text-slate-900 mt-2">
                    {stats ? stats.total_documents : 0}
                  </h3>
                  <div className="mt-4 flex items-center gap-1.5 text-xs text-blue-500">
                    <CheckCircle2 className="w-4 h-4" />
                    <span>Terindex di FTS5</span>
                  </div>
                </div>

                {/* Categories Stats */}
                {['Kontrak', 'Keuangan', 'SK', 'MOU'].map((cat, idx) => {
                  const colors = [
                    'text-blue-500 border-blue-500/10 bg-blue-500/5',
                    'text-emerald-500 border-emerald-500/10 bg-emerald-500/5',
                    'text-purple-500 border-purple-500/10 bg-purple-500/5',
                    'text-amber-500 border-amber-500/10 bg-amber-500/5',
                  ];
                  const count = stats && stats.category_counts ? (stats.category_counts[cat] || 0) : 0;
                  return (
                    <div key={cat} className="glass-card rounded-3xl p-6 relative overflow-hidden">
                      <span className="text-xs uppercase font-extrabold text-slate-700">
                        Arsip {cat}
                      </span>
                      <h3 className="text-3xl font-extrabold text-slate-900 mt-2">
                        {count}
                      </h3>
                      <div className={`mt-4 inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold border ${colors[idx % colors.length]}`}>
                        <Tag className="w-3 h-3" />
                        Kategori {cat}
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Dashboard Layout split (Quick Search & Recent Uploads) */}
              <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">

                {/* Column Left (Quick FTS Search) */}
                <div className="lg:col-span-2 space-y-6">
                  <div className="glass-card rounded-3xl p-6 md:p-8 space-y-6">
                    <h3 className="text-lg font-bold text-slate-900">
                      Pencarian Cepat Dokumen
                    </h3>
                    <div className="relative">
                      <Search className="w-5 h-5 text-slate-400 absolute left-4 top-1/2 -translate-y-1/2" />
                      <input
                        type="text"
                        placeholder="Cari nomor dokumen, perihal, atau kata kunci..."
                        className="w-full pl-12 pr-4 py-4 bg-slate-100/50 border border-slate-200 rounded-2xl focus:outline-none focus:ring-2 focus:ring-blue-500 transition-all text-slate-900 text-sm shadow-inner"
                        value={searchQuery}
                        onChange={(e) => {
                          setSearchQuery(e.target.value);
                          if (currentPage !== 'documents') {
                            setCurrentPage('documents');
                          }
                        }}
                      />
                    </div>
                    <div className="flex flex-wrap gap-2 text-xs text-slate-400">
                      <span>Rekomendasi Pencarian:</span>
                      <button onClick={() => { setSearchQuery('SPK'); setCurrentPage('documents'); }} className="px-2 py-0.5 bg-slate-100 hover:bg-slate-200:bg-slate-700 rounded text-slate-500 cursor-pointer">“SPK”</button>
                      <button onClick={() => { setSearchQuery('API Pembayaran'); setCurrentPage('documents'); }} className="px-2 py-0.5 bg-slate-100 hover:bg-slate-200:bg-slate-700 rounded text-slate-500 cursor-pointer">“API Pembayaran”</button>
                      <button onClick={() => { setSearchQuery('MOU'); setCurrentPage('documents'); }} className="px-2 py-0.5 bg-slate-100 hover:bg-slate-200:bg-slate-700 rounded text-slate-500 cursor-pointer">“MOU”</button>
                    </div>
                  </div>

                  {/* Dashboard Documents Preview list */}
                  <div className="glass-card rounded-3xl p-6 md:p-8 space-y-6">
                    <div className="flex items-center justify-between">
                      <h3 className="text-lg font-bold text-slate-900">
                        Dokumen Terbaru
                      </h3>
                      <button
                        onClick={() => setCurrentPage('documents')}
                        className="text-xs font-semibold text-blue-500 hover:underline cursor-pointer"
                      >
                        Lihat Semua Arsip
                      </button>
                    </div>

                    <div className="space-y-4">
                      {stats && stats.recent_documents.length > 0 ? (
                        stats.recent_documents.map((doc) => (
                          <div
                            key={doc.id}
                            className="flex items-center justify-between p-4 bg-slate-50/50 hover:bg-slate-100/50:bg-slate-800/30 border border-slate-100 rounded-2xl transition-all group"
                          >
                            <div className="flex items-center gap-3 min-w-0">
                              <div className="p-3 bg-white rounded-xl shadow-sm">
                                {getFileIcon(doc.file_path)}
                              </div>
                              <div className="min-w-0">
                                <h4 className="font-semibold text-sm text-slate-900 truncate">
                                  {doc.perihal}
                                </h4>
                                <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-700 mt-1 font-semibold">
                                  <span className="font-bold text-slate-900 shrink-0">{doc.nomor}</span>
                                  <span>•</span>
                                  <span className="shrink-0">{doc.tanggal}</span>
                                  <span>•</span>
                                  <span className={`px-2 py-0.5 rounded text-[10px] font-bold border shrink-0 ${getCategoryBadge(doc.kategori)}`}>
                                    {doc.kategori}
                                  </span>
                                </div>
                              </div>
                            </div>
                            <div className="flex items-center gap-2">
                              <button
                                onClick={() => setPreviewDoc(doc)}
                                className="p-2 hover:bg-white:bg-slate-800 rounded-lg text-slate-400 hover:text-blue-500 shadow-sm border border-transparent hover:border-slate-200/50:border-slate-700/50 transition-all cursor-pointer"
                                title="Preview"
                              >
                                <Eye className="w-4 h-4" />
                              </button>
                              <a
                                href={`${API_BASE}/api/documents/download/${doc.id}?token=${token}`}
                                download
                                className="p-2 hover:bg-white:bg-slate-800 rounded-lg text-slate-400 hover:text-emerald-500 shadow-sm border border-transparent hover:border-slate-200/50:border-slate-700/50 transition-all cursor-pointer"
                                title="Download"
                              >
                                <Download className="w-4 h-4" />
                              </a>
                            </div>
                          </div>
                        ))
                      ) : (
                        <div className="text-center py-8 text-slate-400">
                          Belum ada dokumen yang diunggah.
                        </div>
                      )}
                    </div>
                  </div>
                </div>

                {/* Column Right (Overview/Guidelines) */}
                <div className="space-y-6">
                  <div className="glass-card rounded-3xl p-6 space-y-4">
                    <h4 className="font-bold text-slate-900">Informasi Akun</h4>
                    <div className="space-y-3 text-sm text-slate-500">
                      <div className="flex justify-between border-b border-slate-100 pb-2">
                        <span>Username:</span>
                        <strong className="text-slate-800 capitalize">{user.username}</strong>
                      </div>
                      <div className="flex justify-between border-b border-slate-100 pb-2">
                        <span>Hak Akses:</span>
                        <strong className="text-slate-800 capitalize">{user.role}</strong>
                      </div>
                      <div className="flex justify-between pb-1">
                        <span>Uploader Akses:</span>
                        <span>{user.role === 'admin' ? '✅ Ya' : '❌ Tidak (Hanya View)'}</span>
                      </div>
                    </div>
                  </div>

                  <div className="glass-card rounded-3xl p-6 bg-gradient-to-tr from-blue-600/10 to-indigo-600/10 border border-blue-500/10 space-y-4">
                    <h4 className="font-bold text-blue-600 flex items-center gap-2">
                      <Shield className="w-5 h-5 animate-pulse" />
                      SQLite FTS5 Enabled
                    </h4>
                    <p className="text-xs text-slate-500 leading-relaxed">
                      Sistem Digital OPS dioptimalkan menggunakan database engine SQLite FTS5 terintegrasi. Pencarian dokumen mendukung prefix matching otomatis sehingga mempercepat pencarian arsip berskala ribuan dokumen secara real-time.
                    </p>
                  </div>
                </div>

              </div>

            </div>
          )}

          {/* VIEW: ARCHIVE DOCUMENTS LIST & SEARCH */}
          {currentPage === 'documents' && (
            <div className="space-y-6">

              {/* Filter Panel Grid */}
              <div className="glass-card rounded-3xl p-6 space-y-4">
                <div className="flex flex-col lg:flex-row gap-4">
                  {/* Search input inside filters */}
                  <div className="flex-1 relative">
                    <Search className="w-5 h-5 text-slate-400 absolute left-4 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      placeholder="Cari nomor atau perihal dokumen..."
                      className="w-full pl-12 pr-4 py-3 bg-slate-100/50 border border-slate-200 rounded-2xl focus:outline-none focus:ring-2 focus:ring-blue-500 transition-all text-slate-900 text-sm"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                    />
                  </div>

                  {/* Filter by Category */}
                  <div className="w-full lg:w-48">
                    <select
                      className="w-full px-4 py-3 bg-slate-100/50 border border-slate-200 rounded-2xl focus:outline-none focus:ring-2 focus:ring-blue-500 transition-all text-slate-900 text-sm cursor-pointer"
                      value={selectedCategory}
                      onChange={(e) => { setSelectedCategory(e.target.value); setDocsPage(1); }}
                    >
                      <option value="">Semua Kategori</option>
                      <option value="ND">Nota Dinas</option>
                      <option value="Surat Umum">Surat Umum</option>
                      <option value="SK">SK</option>
                    </select>
                  </div>

                  {/* Filter by Dates */}
                  <div className="flex items-center gap-2">
                    <input
                      type="date"
                      className="px-3 py-3 bg-slate-100/50 border border-slate-200 rounded-2xl focus:outline-none text-slate-900 text-sm"
                      value={startDate}
                      onChange={(e) => { setStartDate(e.target.value); setDocsPage(1); }}
                      title="Tanggal Mulai"
                    />
                    <span className="text-slate-400 text-xs">s/d</span>
                    <input
                      type="date"
                      className="px-3 py-3 bg-slate-100/50 border border-slate-200 rounded-2xl focus:outline-none text-slate-900 text-sm"
                      value={endDate}
                      onChange={(e) => { setEndDate(e.target.value); setDocsPage(1); }}
                      title="Tanggal Akhir"
                    />
                  </div>

                  {/* Reset Filters button */}
                  {(selectedCategory || startDate || endDate || searchQuery) && (
                    <button
                      onClick={() => {
                        setSelectedCategory('');
                        setStartDate('');
                        setEndDate('');
                        setSearchQuery('');
                        setDocsPage(1);
                      }}
                      className="px-4 py-3 bg-slate-100 hover:bg-slate-200:bg-slate-700 text-slate-600 text-sm font-semibold rounded-2xl flex items-center justify-center gap-2 cursor-pointer transition-all shrink-0"
                    >
                      <RefreshCw className="w-4 h-4" />
                      Reset
                    </button>
                  )}
                </div>
              </div>

              {/* Main Document Table */}
              <div className="glass-card rounded-3xl overflow-hidden border border-slate-200/40">
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="bg-slate-100/80 border-b-2 border-slate-300 text-slate-800 text-xs font-bold uppercase tracking-wider">
                        <th className="px-6 py-4.5">File</th>
                        <th className="px-6 py-4.5">Nomor Dokumen</th>
                        <th className="px-6 py-4.5">Perihal</th>
                        <th className="px-6 py-4.5">Kategori</th>
                        <th className="px-6 py-4.5">Tanggal Dokumen</th>
                        <th className="px-6 py-4.5 text-right">Aksi</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 text-sm">
                      {dataLoading ? (
                        <tr>
                          <td colSpan="6" className="text-center py-12 text-slate-400">
                            Loading data arsip...
                          </td>
                        </tr>
                      ) : documents.length > 0 ? (
                        documents.map((doc) => (
                          <tr key={doc.id} className="hover:bg-slate-50/40:bg-slate-800/10 transition-colors">
                            <td className="px-6 py-4">
                              <div className="p-2.5 bg-white rounded-xl shadow-sm border border-slate-100 inline-block">
                                {getFileIcon(doc.file_path)}
                              </div>
                            </td>
                            <td className="px-6 py-4 font-semibold text-slate-800">
                              {doc.nomor}
                            </td>
                            <td className="px-6 py-4 min-w-[200px]">
                              <div>
                                <h5 className="font-semibold text-slate-900">{doc.perihal}</h5>
                                {doc.metadata && doc.metadata.deskripsi && (
                                  <p className="text-xs text-slate-400 mt-0.5 truncate max-w-xs font-semibold">{doc.metadata.deskripsi}</p>
                                )}
                              </div>
                            </td>
                            <td className="px-6 py-4">
                              <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold border ${getCategoryBadge(doc.kategori)}`}>
                                {doc.kategori}
                              </span>
                            </td>
                            <td className="px-6 py-4 text-slate-700 font-semibold">
                              {doc.tanggal}
                            </td>
                            <td className="px-6 py-4 text-right">
                              <div className="flex items-center justify-end gap-2">
                                <button
                                  onClick={() => setPreviewDoc(doc)}
                                  className="p-2 hover:bg-white:bg-slate-800 rounded-lg text-slate-400 hover:text-blue-500 shadow-sm border border-transparent hover:border-slate-200/50:border-slate-700/50 transition-all cursor-pointer"
                                  title="Preview"
                                >
                                  <Eye className="w-4 h-4" />
                                </button>
                                <a
                                  href={`${API_BASE}/api/documents/download/${doc.id}?token=${token}`}
                                  download
                                  className="p-2 hover:bg-white:bg-slate-800 rounded-lg text-slate-400 hover:text-emerald-500 shadow-sm border border-transparent hover:border-slate-200/50:border-slate-700/50 transition-all cursor-pointer"
                                  title="Download"
                                >
                                  <Download className="w-4 h-4" />
                                </a>
                                {user.role === 'admin' && (
                                  <button
                                    onClick={() => handleDeleteDoc(doc.id)}
                                    className="p-2 hover:bg-white:bg-slate-800 rounded-lg text-slate-400 hover:text-red-500 shadow-sm border border-transparent hover:border-slate-200/50:border-slate-700/50 transition-all cursor-pointer"
                                    title="Delete"
                                  >
                                    <Trash2 className="w-4 h-4" />
                                  </button>
                                )}
                              </div>
                            </td>
                          </tr>
                        ))
                      ) : (
                        <tr>
                          <td colSpan="6" className="text-center py-12 text-slate-400">
                            Tidak ditemukan dokumen yang cocok dengan filter.
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>

                {/* Pagination footer */}
                {!dataLoading && totalDocs > docsLimit && (
                  <div className="flex items-center justify-between px-6 py-4.5 bg-slate-50/50 border-t border-slate-100">
                    <span className="text-xs text-slate-400">
                      Menampilkan <strong className="text-slate-650">{documents.length}</strong> dari <strong className="text-slate-650">{totalDocs}</strong> dokumen
                    </span>
                    <div className="flex items-center gap-1">
                      <button
                        onClick={() => setDocsPage(prev => Math.max(prev - 1, 1))}
                        disabled={docsPage === 1}
                        className="p-1.5 rounded-lg border border-slate-200 text-slate-500 hover:bg-white:bg-slate-800 disabled:opacity-40 transition-all cursor-pointer"
                      >
                        <ChevronLeft className="w-4 h-4" />
                      </button>
                      <span className="px-3 py-1 text-xs font-semibold bg-white border border-slate-200 rounded-lg text-slate-700">
                        {docsPage}
                      </span>
                      <button
                        onClick={() => setDocsPage(prev => (prev * docsLimit < totalDocs ? prev + 1 : prev))}
                        disabled={docsPage * docsLimit >= totalDocs}
                        className="p-1.5 rounded-lg border border-slate-200 text-slate-500 hover:bg-white:bg-slate-800 disabled:opacity-40 transition-all cursor-pointer"
                      >
                        <ChevronRight className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                )}
              </div>

            </div>
          )}

        </div>

      </main>

      {/* OVERLAY 1: POPUP UPLOAD MODAL (ADMIN ONLY) */}
      {isUploadOpen && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="w-full max-w-lg glass-card rounded-3xl p-6 md:p-8 border border-white/20 relative overflow-hidden transition-all">
            <button
              onClick={() => setIsUploadOpen(false)}
              className="absolute top-4 right-4 p-2 bg-slate-100 hover:bg-slate-200:bg-slate-700 rounded-full text-slate-400 hover:text-slate-650 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>

            <h3 className="text-xl font-bold text-slate-900 mb-6 flex items-center gap-2">
              <UploadCloud className="w-5 h-5 text-blue-500" />
              Upload Dokumen Baru
            </h3>

            <form onSubmit={handleUploadSubmit} className="space-y-4">

              {/* Grid 1: Nomor & Kategori */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold text-slate-750 mb-1.5">Nomor Dokumen *</label>
                  <input
                    type="text"
                    required
                    className="w-full px-3.5 py-2.5 bg-white border border-slate-350 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500 transition-all text-slate-900 text-sm font-medium"
                    placeholder="e.g. 005/SPK/2026"
                    value={uploadNomor}
                    onChange={(e) => setUploadNomor(e.target.value)}
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-750 mb-1.5">Kategori *</label>
                  <select
                    required
                    className="w-full px-3.5 py-2.5 bg-white border border-slate-350 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500 transition-all text-slate-900 text-sm cursor-pointer font-medium"
                    value={uploadKategori}
                    onChange={(e) => setUploadKategori(e.target.value)}
                  >
                    <option value="">Semua Kategori</option>
                    <option value="ND">Nota Dinas</option>
                    <option value="Surat Umum">Surat Umum</option>
                    <option value="SK">SK</option>
                  </select>
                </div>
              </div>

              {/* Field 2: Perihal */}
              <div>
                <label className="block text-xs font-bold text-slate-750 mb-1.5">Perihal Dokumen *</label>
                <input
                  type="text"
                  required
                  className="w-full px-3.5 py-2.5 bg-white border border-slate-350 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500 transition-all text-slate-900 text-sm font-medium"
                  placeholder="e.g. Pemasangan Instalasi Jaringan Internet Gedung"
                  value={uploadPerihal}
                  onChange={(e) => setUploadPerihal(e.target.value)}
                />
              </div>

              {/* Grid 3: Tanggal & File */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold text-slate-750 mb-1.5">Tanggal Dokumen *</label>
                  <input
                    type="date"
                    required
                    className="w-full px-3.5 py-2.5 bg-white border border-slate-350 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500 transition-all text-slate-900 text-sm font-medium"
                    value={uploadTanggal}
                    onChange={(e) => setUploadTanggal(e.target.value)}
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-750 mb-1.5">Pilih File *</label>
                  <input
                    type="file"
                    required
                    accept=".pdf,.docx,.xlsx,.png,.jpg,.jpeg"
                    className="w-full text-xs text-slate-500 file:mr-4 file:py-2 file:px-4 file:rounded-xl file:border-0 file:text-xs file:font-semibold file:bg-blue-500/10 file:text-blue-500 hover:file:bg-blue-500/20 cursor-pointer"
                    onChange={(e) => setUploadFile(e.target.files[0])}
                  />
                </div>
              </div>

              {/* Field 4: Deskripsi */}
              <div>
                <label className="block text-xs font-bold text-slate-750 mb-1.5">Deskripsi Dokumen (Opsional)</label>
                <textarea
                  className="w-full px-3.5 py-2 bg-white border border-slate-350 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500 transition-all text-slate-900 text-sm min-h-[80px] font-medium"
                  placeholder="Catatan atau detail ringkas perihal dokumen..."
                  value={uploadDeskripsi}
                  onChange={(e) => setUploadDeskripsi(e.target.value)}
                />
              </div>

              {uploadError && (
                <div className="flex items-center gap-2 p-3 bg-red-500/10 border border-red-500/20 text-red-500 text-xs rounded-xl">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{uploadError}</span>
                </div>
              )}

              {uploadSuccess && (
                <div className="flex items-center gap-2 p-3 bg-emerald-500/10 border border-emerald-500/20 text-emerald-500 text-xs rounded-xl">
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                  <span>Dokumen berhasil diunggah dan terindex!</span>
                </div>
              )}

              <button
                type="submit"
                disabled={uploadLoading}
                className="w-full py-3 bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-700 hover:to-indigo-700 text-white font-semibold rounded-xl text-sm transition-all duration-300 shadow-md shadow-blue-500/15 cursor-pointer disabled:opacity-50"
              >
                {uploadLoading ? 'Mengunggah Dokumen...' : 'Simpan & Index Dokumen'}
              </button>

            </form>
          </div>
        </div>
      )}

      {/* OVERLAY 2: POPUP PREVIEW DRAWER (IN-BROWSER PREVIEW) */}
      {previewDoc && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm z-50 flex items-center justify-end">
          <div className="w-full max-w-4xl h-full bg-white border-l border-slate-200/50 flex flex-col shadow-2xl relative animate-slide-in">

            {/* Preview Drawer Header */}
            <div className="p-4 border-b border-slate-200/50 flex items-center justify-between bg-slate-50/50">
              <div className="flex items-center gap-3 min-w-0">
                <div className="p-2 bg-white rounded-lg shadow-sm border border-slate-100">
                  {getFileIcon(previewDoc.file_path)}
                </div>
                <div className="min-w-0">
                  <h4 className="font-bold text-sm text-slate-900 truncate">
                    {previewDoc.perihal}
                  </h4>
                  <p className="text-[10px] text-slate-400 mt-0.5">
                    No: <span className="font-bold text-slate-500">{previewDoc.nomor}</span> • {previewDoc.tanggal}
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <a
                  href={`${API_BASE}/api/documents/download/${previewDoc.id}?token=${token}`}
                  download
                  className="px-3.5 py-1.5.5 bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-500 border border-emerald-500/10 rounded-xl text-xs font-semibold flex items-center gap-1.5 transition-all cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  Download
                </a>
                <button
                  onClick={() => setPreviewDoc(null)}
                  className="p-2 bg-slate-100 hover:bg-slate-200:bg-slate-700 rounded-xl text-slate-400 hover:text-slate-650 cursor-pointer transition-all"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Preview Document View Body */}
            <div className="flex-1 bg-slate-100 p-4 flex items-center justify-center overflow-auto relative">
              {/* Check if previewable inline (PDF or Images) */}
              {previewDoc.file_path.toLowerCase().endsWith('.pdf') ? (
                <iframe
                  src={`${API_BASE}/api/documents/preview/${previewDoc.id}?token=${token}#toolbar=0`}
                  className="w-full h-full rounded-2xl shadow-lg border border-slate-200/50"
                  title="PDF Document Preview"
                ></iframe>
              ) : ['.png', '.jpg', '.jpeg'].some(ext => previewDoc.file_path.toLowerCase().endsWith(ext)) ? (
                <div className="max-w-full max-h-full flex items-center justify-center p-4 bg-white rounded-2xl shadow-xl border border-slate-200/40">
                  <img
                    src={`${API_BASE}/static-storage/${previewDoc.file_path}`}
                    alt="Document Scan Preview"
                    className="max-w-full max-h-[70vh] object-contain rounded-lg"
                  />
                </div>
              ) : (
                <div className="glass-card max-w-md rounded-3xl p-8 border border-slate-200/50 text-center space-y-6">
                  <div className="p-4 bg-amber-500/10 text-amber-500 rounded-full inline-block">
                    <FileText className="w-12 h-12" />
                  </div>
                  <h4 className="text-lg font-bold text-slate-900">
                    Preview Tidak Tersedia
                  </h4>
                  <p className="text-xs text-slate-400 leading-relaxed">
                    Dokumen dengan ekstensi <strong>{previewDoc.file_path.split('.').pop().toUpperCase()}</strong> tidak mendukung preview inline langsung di browser. Silakan unduh dokumen untuk membacanya.
                  </p>
                  <a
                    href={`${API_BASE}/api/documents/download/${previewDoc.id}?token=${token}`}
                    download
                    className="w-full py-3.5 bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-700 hover:to-indigo-700 text-white font-semibold rounded-2xl transition-all inline-flex items-center justify-center gap-2 cursor-pointer shadow shadow-blue-500/10"
                  >
                    <Download className="w-4 h-4" />
                    Unduh File Asli
                  </a>
                </div>
              )}
            </div>

            {/* Document details sidebar/drawer-footer */}
            {previewDoc.metadata && (
              <div className="p-4 border-t border-slate-200/50 bg-slate-50/50 space-y-2">
                <h5 className="text-xs uppercase font-bold text-slate-400">Deskripsi/Catatan Dokumen</h5>
                <p className="text-xs text-slate-500 leading-relaxed font-medium">
                  {previewDoc.metadata.deskripsi || "Tidak ada deskripsi tambahan untuk dokumen ini."}
                </p>
                {previewDoc.metadata.uploader && (
                  <div className="flex items-center justify-between pt-2 text-[10px] text-slate-400">
                    <span>Diunggah oleh: <strong className="text-slate-500 capitalize">{previewDoc.metadata.uploader}</strong></span>
                    <span>Waktu: <strong>{new Date(previewDoc.created_at).toLocaleString('id-ID')}</strong></span>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      )}

    </div>
  );
}
