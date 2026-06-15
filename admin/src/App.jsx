import { useEffect, useMemo, useState } from 'react';
import axios from 'axios';

const rawApi = import.meta.env.VITE_API_BASE_URL;
const trimmed = typeof rawApi === 'string' ? rawApi.trim() : '';

const API_BASE =
  trimmed !== ''
    ? trimmed.replace(/\/$/, '')
    : typeof rawApi === 'string'
      ? ''
      : 'http://localhost:4000';
const TOKEN_KEY = 'civic_admin_token';
const PAGE_SIZE = 10;

const api = axios.create({ baseURL: API_BASE });

let onUnauthorized = null;
api.interceptors.response.use(
  (response) => response,
  (error) => {
    if (error?.response?.status === 401 && onUnauthorized) {
      onUnauthorized();
    }
    return Promise.reject(error);
  },
);

function mediaUrl(p) {
  if (!p) return '';
  if (typeof p !== 'string') return '';
  if (p.startsWith('http://') || p.startsWith('https://')) return p;
  if (p.startsWith('data:')) return p;
  return `${API_BASE}${p.startsWith('/') ? '' : '/'}${p}`;
}

function formatAxiosError(err) {
  const payload = err?.response?.data;
  if (payload?.error) return payload.error;
  if (payload?.errors) return JSON.stringify(payload.errors);
  return err?.message || 'Request failed';
}

function formatDate(value) {
  if (!value) return '—';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleDateString(undefined, { day: '2-digit', month: 'short', year: 'numeric' });
}

function truncate(text, max = 60) {
  const s = String(text ?? '').trim();
  if (!s) return '—';
  return s.length > max ? `${s.slice(0, max)}…` : s;
}

function setToken(token) {
  if (token) {
    localStorage.setItem(TOKEN_KEY, token);
    api.defaults.headers.common.Authorization = `Bearer ${token}`;
  } else {
    localStorage.removeItem(TOKEN_KEY);
    delete api.defaults.headers.common.Authorization;
  }
}

function statusClass(status) {
  const s = String(status || '').toLowerCase();
  if (['resolved', 'completed'].includes(s)) return 'badge badge-success';
  if (['rejected'].includes(s)) return 'badge badge-danger';
  if (['in_progress', 'assigned'].includes(s)) return 'badge badge-warning';
  return 'badge badge-muted';
}

function usePagedList(items, page, query, matcher) {
  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return items;
    return items.filter((item) => matcher(item, q));
  }, [items, query, matcher]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages - 1);
  const pageItems = filtered.slice(safePage * PAGE_SIZE, safePage * PAGE_SIZE + PAGE_SIZE);

  return { filtered, pageItems, totalPages, safePage, total: filtered.length };
}

function Modal({ title, onClose, children, wide }) {
  return (
    <div className="modal-overlay" onClick={onClose} role="presentation">
      <div
        className={`modal${wide ? ' modal-wide' : ''}`}
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-label={title}
      >
        <div className="modal-header">
          <h3>{title}</h3>
          <button type="button" className="btn-ghost" onClick={onClose} aria-label="Close">
            ✕
          </button>
        </div>
        <div className="modal-body">{children}</div>
      </div>
    </div>
  );
}

function Pagination({ page, totalPages, total, onChange }) {
  if (total <= PAGE_SIZE) return null;
  return (
    <div className="pagination">
      <span>
        {total} item{total === 1 ? '' : 's'}
      </span>
      <div className="pagination-controls">
        <button type="button" className="btn-ghost" disabled={page <= 0} onClick={() => onChange(page - 1)}>
          Previous
        </button>
        <span>
          Page {page + 1} of {totalPages}
        </span>
        <button
          type="button"
          className="btn-ghost"
          disabled={page >= totalPages - 1}
          onClick={() => onChange(page + 1)}
        >
          Next
        </button>
      </div>
    </div>
  );
}

function ListToolbar({ query, onQueryChange, placeholder, action }) {
  return (
    <div className="toolbar">
      <input
        className="toolbar-search"
        value={query}
        onChange={(e) => onQueryChange(e.target.value)}
        placeholder={placeholder}
      />
      {action}
    </div>
  );
}

function App() {
  const [token, setTokenState] = useState(localStorage.getItem(TOKEN_KEY) || '');
  const [tab, setTab] = useState('complaints');
  const [error, setError] = useState('');

  const [mobile, setMobile] = useState('9999999999');
  const [password, setPassword] = useState('admin123');

  const [complaints, setComplaints] = useState([]);
  const [updates, setUpdates] = useState([]);
  const [users, setUsers] = useState([]);
  const [projects, setProjects] = useState([]);
  const [rep, setRep] = useState(null);
  const [loading, setLoading] = useState(false);

  const [complaintQuery, setComplaintQuery] = useState('');
  const [updateQuery, setUpdateQuery] = useState('');
  const [worksQuery, setWorksQuery] = useState('');
  const [profileQuery, setProfileQuery] = useState('');

  const [complaintPage, setComplaintPage] = useState(0);
  const [updatePage, setUpdatePage] = useState(0);
  const [worksPage, setWorksPage] = useState(0);
  const [profilePage, setProfilePage] = useState(0);

  const [complaintModal, setComplaintModal] = useState(null);
  const [updateModal, setUpdateModal] = useState(null);
  const [projectModal, setProjectModal] = useState(null);
  const [userModal, setUserModal] = useState(null);

  const emptyProject = {
    title: '',
    description: '',
    location_text: '',
    status: 'in_progress',
    progress_percent: 0,
    budget: '',
    contractor: '',
    start_date: '',
    expected_completion_date: '',
    image_url: '',
  };

  const emptyUpdate = { title: '', description: '', type: 'announcement' };

  function clearSession() {
    setToken('');
    setTokenState('');
    setComplaints([]);
    setUpdates([]);
    setUsers([]);
    setProjects([]);
    setRep(null);
    setError('');
  }

  useEffect(() => {
    onUnauthorized = clearSession;
    return () => {
      onUnauthorized = null;
    };
  }, []);

  useEffect(() => {
    if (token) {
      setToken(token);
      refreshAll();
    }
  }, [token]);

  useEffect(() => {
    setComplaintPage(0);
  }, [complaintQuery]);

  useEffect(() => {
    setUpdatePage(0);
  }, [updateQuery]);

  useEffect(() => {
    setWorksPage(0);
  }, [worksQuery]);

  useEffect(() => {
    setProfilePage(0);
  }, [profileQuery]);

  async function login(e) {
    e.preventDefault();
    setError('');
    try {
      const { data } = await api.post('/api/auth/login', { mobile, password });
      setTokenState(data.token);
    } catch (err) {
      setError(formatAxiosError(err));
    }
  }

  function logout() {
    clearSession();
  }

  async function refreshAll() {
    setLoading(true);
    setError('');
    try {
      const [cRes, uRes, usersRes, projectsRes, repRes] = await Promise.all([
        api.get('/api/complaints'),
        api.get('/api/updates'),
        api.get('/api/users'),
        api.get('/api/projects'),
        api.get('/api/representative'),
      ]);
      setComplaints(cRes.data.complaints || []);
      setUpdates(uRes.data.updates || []);
      setUsers(usersRes.data.users || []);
      setProjects(projectsRes.data.projects || []);
      setRep(repRes.data.representative || null);
    } catch (err) {
      setError(formatAxiosError(err));
    } finally {
      setLoading(false);
    }
  }

  async function updateComplaintStatus(id, status, assignedOfficerName) {
    try {
      setError('');
      await api.put(`/api/complaints/${id}/status`, {
        status,
        assigned_officer_name:
          assignedOfficerName != null && String(assignedOfficerName).trim()
            ? String(assignedOfficerName).trim()
            : null,
      });
      await refreshAll();
    } catch (err) {
      setError(formatAxiosError(err));
    }
  }

  async function createUpdate(payload) {
    try {
      setError('');
      await api.post('/api/updates', payload);
      setUpdateModal(null);
      await refreshAll();
    } catch (err) {
      setError(formatAxiosError(err));
    }
  }

  async function saveUpdate(row) {
    try {
      setError('');
      await api.put(`/api/updates/${row.id}`, row);
      setUpdateModal(null);
      await refreshAll();
    } catch (err) {
      setError(formatAxiosError(err));
    }
  }

  async function deleteUpdate(id) {
    if (!window.confirm('Delete this update?')) return;
    try {
      setError('');
      await api.delete(`/api/updates/${id}`);
      setUpdateModal(null);
      await refreshAll();
    } catch (err) {
      setError(formatAxiosError(err));
    }
  }

  async function saveUser(user) {
    try {
      setError('');
      await api.put(`/api/users/${user.id}`, user);
      setUserModal(null);
      await refreshAll();
    } catch (err) {
      setError(formatAxiosError(err));
    }
  }

  async function saveRep(e) {
    e.preventDefault();
    try {
      setError('');
      await api.put('/api/representative', rep);
      await refreshAll();
    } catch (err) {
      setError(formatAxiosError(err));
    }
  }

  async function uploadRepPhoto(file) {
    if (!file) return;
    try {
      setError('');
      const form = new FormData();
      form.append('photo', file);
      const { data } = await api.post('/api/representative/photo', form);
      setRep((prev) => (prev ? { ...prev, photo_url: data.photo_url } : prev));
      await refreshAll();
    } catch (err) {
      setError(formatAxiosError(err));
    }
  }

  async function createProject(payload) {
    try {
      setError('');
      await api.post('/api/projects', {
        ...payload,
        progress_percent: Number(payload.progress_percent) || 0,
      });
      setProjectModal(null);
      await refreshAll();
    } catch (err) {
      setError(formatAxiosError(err));
    }
  }

  async function saveProject(row) {
    try {
      setError('');
      await api.put(`/api/projects/${row.id}`, {
        ...row,
        progress_percent: Number(row.progress_percent) || 0,
      });
      setProjectModal(null);
      await refreshAll();
    } catch (err) {
      setError(formatAxiosError(err));
    }
  }

  async function deleteProject(id) {
    if (!window.confirm('Delete this work item?')) return;
    try {
      setError('');
      await api.delete(`/api/projects/${id}`);
      setProjectModal(null);
      await refreshAll();
    } catch (err) {
      setError(formatAxiosError(err));
    }
  }

  const stats = useMemo(
    () => ({
      complaints: complaints.length,
      pending: complaints.filter((c) => ['registered', 'assigned', 'in_progress'].includes(c.status)).length,
      users: users.length,
      updates: updates.length,
    }),
    [complaints, updates, users],
  );

  const complaintMatcher = (c, q) =>
    [c.complaint_no, c.title, c.description, c.status, c.assigned_officer_name, c.user?.full_name, c.user?.mobile]
      .some((v) => String(v ?? '').toLowerCase().includes(q));

  const updateMatcher = (u, q) =>
    [u.title, u.description, u.type].some((v) => String(v ?? '').toLowerCase().includes(q));

  const worksMatcher = (p, q) =>
    [p.title, p.description, p.location_text, p.status, p.contractor, p.budget]
      .some((v) => String(v ?? '').toLowerCase().includes(q));

  const profileMatcher = (u, q) =>
    [u.mobile, u.full_name, u.email, u.ward_no, u.city, u.role]
      .some((v) => String(v ?? '').toLowerCase().includes(q));

  const complaintsList = usePagedList(complaints, complaintPage, complaintQuery, complaintMatcher);
  const updatesList = usePagedList(updates, updatePage, updateQuery, updateMatcher);
  const worksList = usePagedList(projects, worksPage, worksQuery, worksMatcher);
  const profilesList = usePagedList(users, profilePage, profileQuery, profileMatcher);

  if (!token) {
    return (
      <main className="login-wrap">
        <form className="card login-card" onSubmit={login}>
          <h1>Civic Pulse CRM</h1>
          <p>Admin login</p>
          <label>Mobile</label>
          <input value={mobile} onChange={(e) => setMobile(e.target.value)} />
          <label>Password</label>
          <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} />
          <button type="submit">Login</button>
          {error ? <div className="error">{error}</div> : null}
        </form>
      </main>
    );
  }

  return (
    <main className="layout">
      <aside className="sidebar">
        <h2>Civic Pulse CRM</h2>
        <button className={tab === 'complaints' ? 'active' : ''} onClick={() => setTab('complaints')}>
          Complaints
        </button>
        <button className={tab === 'updates' ? 'active' : ''} onClick={() => setTab('updates')}>
          Updates
        </button>
        <button className={tab === 'works' ? 'active' : ''} onClick={() => setTab('works')}>
          Works
        </button>
        <button className={tab === 'profiles' ? 'active' : ''} onClick={() => setTab('profiles')}>
          Profiles
        </button>
        <button className={tab === 'representative' ? 'active' : ''} onClick={() => setTab('representative')}>
          Representative
        </button>
        <button onClick={logout}>Logout</button>
      </aside>

      <section className="content">
        <header className="stats">
          <div className="card">Complaints: {stats.complaints}</div>
          <div className="card">Pending: {stats.pending}</div>
          <div className="card">Users: {stats.users}</div>
          <div className="card">Updates: {stats.updates}</div>
        </header>

        {error ? <div className="error">{error}</div> : null}
        {loading ? <div className="card">Loading...</div> : null}

        {tab === 'complaints' ? (
          <div className="panel">
            <ListToolbar
              query={complaintQuery}
              onQueryChange={setComplaintQuery}
              placeholder="Search complaints…"
            />
            <div className="table-wrap card table-card">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>No.</th>
                    <th>Title</th>
                    <th>User</th>
                    <th>Status</th>
                    <th>Officer</th>
                    <th>Date</th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {complaintsList.pageItems.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="empty-cell">
                        No complaints found
                      </td>
                    </tr>
                  ) : (
                    complaintsList.pageItems.map((c) => (
                      <tr key={c.id}>
                        <td className="mono">{c.complaint_no}</td>
                        <td className="cell-title" title={c.title}>
                          {truncate(c.title, 40)}
                        </td>
                        <td>{c.user?.full_name || c.user?.mobile || '—'}</td>
                        <td>
                          <select
                            className="select-sm"
                            value={c.status}
                            onChange={(e) => updateComplaintStatus(c.id, e.target.value, c.assigned_officer_name)}
                          >
                            <option value="registered">registered</option>
                            <option value="assigned">assigned</option>
                            <option value="in_progress">in_progress</option>
                            <option value="resolved">resolved</option>
                            <option value="rejected">rejected</option>
                          </select>
                        </td>
                        <td>
                          <input
                            className="input-sm"
                            placeholder="Officer"
                            defaultValue={c.assigned_officer_name || ''}
                            onBlur={(e) => updateComplaintStatus(c.id, c.status, e.target.value)}
                          />
                        </td>
                        <td className="nowrap">{formatDate(c.created_at)}</td>
                        <td className="actions-cell">
                          <button type="button" className="btn-ghost" onClick={() => setComplaintModal(c)}>
                            View
                          </button>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
            <Pagination
              page={complaintsList.safePage}
              totalPages={complaintsList.totalPages}
              total={complaintsList.total}
              onChange={setComplaintPage}
            />
          </div>
        ) : null}

        {tab === 'updates' ? (
          <div className="panel">
            <ListToolbar
              query={updateQuery}
              onQueryChange={setUpdateQuery}
              placeholder="Search updates…"
              action={
                <button type="button" onClick={() => setUpdateModal({ ...emptyUpdate, _mode: 'create' })}>
                  + New update
                </button>
              }
            />
            <div className="table-wrap card table-card">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Title</th>
                    <th>Type</th>
                    <th>Description</th>
                    <th>Date</th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {updatesList.pageItems.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="empty-cell">
                        No updates found
                      </td>
                    </tr>
                  ) : (
                    updatesList.pageItems.map((u) => (
                      <tr key={u.id}>
                        <td className="cell-title" title={u.title}>
                          {truncate(u.title, 36)}
                        </td>
                        <td>
                          <span className="badge badge-muted">{u.type || '—'}</span>
                        </td>
                        <td title={u.description}>{truncate(u.description, 72)}</td>
                        <td className="nowrap">{formatDate(u.created_at)}</td>
                        <td className="actions-cell">
                          <button type="button" className="btn-ghost" onClick={() => setUpdateModal({ ...u, _mode: 'edit' })}>
                            Edit
                          </button>
                          <button type="button" className="btn-ghost danger-text" onClick={() => deleteUpdate(u.id)}>
                            Delete
                          </button>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
            <Pagination
              page={updatesList.safePage}
              totalPages={updatesList.totalPages}
              total={updatesList.total}
              onChange={setUpdatePage}
            />
          </div>
        ) : null}

        {tab === 'works' ? (
          <div className="panel">
            <ListToolbar
              query={worksQuery}
              onQueryChange={setWorksQuery}
              placeholder="Search works…"
              action={
                <button type="button" onClick={() => setProjectModal({ ...emptyProject, _mode: 'create' })}>
                  + New work
                </button>
              }
            />
            <div className="table-wrap card table-card">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Title</th>
                    <th>Location</th>
                    <th>Status</th>
                    <th>Progress</th>
                    <th>Contractor</th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {worksList.pageItems.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="empty-cell">
                        No works found
                      </td>
                    </tr>
                  ) : (
                    worksList.pageItems.map((p) => (
                      <tr key={p.id}>
                        <td className="cell-title" title={p.title}>
                          {truncate(p.title, 36)}
                        </td>
                        <td>{truncate(p.location_text, 28)}</td>
                        <td>
                          <span className={statusClass(p.status)}>{p.status || '—'}</span>
                        </td>
                        <td className="nowrap">{p.progress_percent ?? 0}%</td>
                        <td>{truncate(p.contractor, 24)}</td>
                        <td className="actions-cell">
                          <button type="button" className="btn-ghost" onClick={() => setProjectModal({ ...p, _mode: 'edit' })}>
                            Edit
                          </button>
                          <button type="button" className="btn-ghost danger-text" onClick={() => deleteProject(p.id)}>
                            Delete
                          </button>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
            <Pagination
              page={worksList.safePage}
              totalPages={worksList.totalPages}
              total={worksList.total}
              onChange={setWorksPage}
            />
          </div>
        ) : null}

        {tab === 'profiles' ? (
          <div className="panel">
            <ListToolbar
              query={profileQuery}
              onQueryChange={setProfileQuery}
              placeholder="Search users…"
            />
            <div className="table-wrap card table-card">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Mobile</th>
                    <th>Name</th>
                    <th>Email</th>
                    <th>Ward</th>
                    <th>Role</th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {profilesList.pageItems.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="empty-cell">
                        No users found
                      </td>
                    </tr>
                  ) : (
                    profilesList.pageItems.map((u) => (
                      <tr key={u.id}>
                        <td className="mono">{u.mobile}</td>
                        <td>{u.full_name || '—'}</td>
                        <td>{truncate(u.email, 28)}</td>
                        <td>{u.ward_no || '—'}</td>
                        <td>
                          <span className={u.role === 'admin' ? 'badge badge-warning' : 'badge badge-muted'}>
                            {u.role || 'citizen'}
                          </span>
                        </td>
                        <td className="actions-cell">
                          <button type="button" className="btn-ghost" onClick={() => setUserModal(u)}>
                            Edit
                          </button>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
            <Pagination
              page={profilesList.safePage}
              totalPages={profilesList.totalPages}
              total={profilesList.total}
              onChange={setProfilePage}
            />
          </div>
        ) : null}

        {tab === 'representative' && rep ? (
          <form className="card panel-form" onSubmit={saveRep}>
            <h3>Representative</h3>
            {rep.photo_url ? (
              <img
                src={mediaUrl(rep.photo_url)}
                alt=""
                className="rep-photo"
                onError={(e) => {
                  e.currentTarget.style.display = 'none';
                }}
              />
            ) : null}
            <div className="row">
              <input type="file" accept="image/*" onChange={(e) => uploadRepPhoto(e.target.files?.[0])} />
            </div>
            <input value={rep.name || ''} onChange={(e) => setRep((s) => ({ ...s, name: e.target.value }))} placeholder="Name" />
            <input value={rep.title || ''} onChange={(e) => setRep((s) => ({ ...s, title: e.target.value }))} placeholder="Title" />
            <textarea value={rep.bio || ''} onChange={(e) => setRep((s) => ({ ...s, bio: e.target.value }))} placeholder="Bio" />
            <textarea value={rep.vision || ''} onChange={(e) => setRep((s) => ({ ...s, vision: e.target.value }))} placeholder="Vision" />
            <input value={rep.email || ''} onChange={(e) => setRep((s) => ({ ...s, email: e.target.value }))} placeholder="Email" />
            <input value={rep.phone || ''} onChange={(e) => setRep((s) => ({ ...s, phone: e.target.value }))} placeholder="Phone" />
            <button type="submit">Save representative</button>
          </form>
        ) : null}
      </section>

      {complaintModal ? (
        <Modal title={`Complaint ${complaintModal.complaint_no}`} onClose={() => setComplaintModal(null)} wide>
          <ComplaintDetail
            complaint={complaintModal}
            onStatusChange={updateComplaintStatus}
            onClose={() => setComplaintModal(null)}
          />
        </Modal>
      ) : null}

      {updateModal ? (
        <Modal
          title={updateModal._mode === 'create' ? 'Create update' : 'Edit update'}
          onClose={() => setUpdateModal(null)}
        >
          <UpdateForm
            initial={updateModal}
            onSave={updateModal._mode === 'create' ? createUpdate : saveUpdate}
            onDelete={updateModal._mode === 'edit' ? () => deleteUpdate(updateModal.id) : null}
            onCancel={() => setUpdateModal(null)}
          />
        </Modal>
      ) : null}

      {projectModal ? (
        <Modal
          title={projectModal._mode === 'create' ? 'Create work' : 'Edit work'}
          onClose={() => setProjectModal(null)}
          wide
        >
          <ProjectForm
            initial={projectModal}
            onSave={projectModal._mode === 'create' ? createProject : saveProject}
            onDelete={projectModal._mode === 'edit' ? () => deleteProject(projectModal.id) : null}
            onCancel={() => setProjectModal(null)}
          />
        </Modal>
      ) : null}

      {userModal ? (
        <Modal title={`Edit user ${userModal.mobile}`} onClose={() => setUserModal(null)}>
          <UserForm initial={userModal} onSave={saveUser} onCancel={() => setUserModal(null)} />
        </Modal>
      ) : null}
    </main>
  );
}

function ComplaintDetail({ complaint, onStatusChange, onClose }) {
  const [status, setStatus] = useState(complaint.status);
  const [officer, setOfficer] = useState(complaint.assigned_officer_name || '');

  useEffect(() => {
    setStatus(complaint.status);
    setOfficer(complaint.assigned_officer_name || '');
  }, [complaint]);

  return (
    <div className="form-stack">
      <div>
        <strong>{complaint.title}</strong>
        <p className="muted">{complaint.description || 'No description'}</p>
      </div>
      <div className="detail-grid">
        <div>
          <span className="field-label">User</span>
          <div>{complaint.user?.full_name || complaint.user?.mobile || '—'}</div>
        </div>
        <div>
          <span className="field-label">Location</span>
          <div>{complaint.location_text || '—'}</div>
        </div>
        <div>
          <span className="field-label">Submitted</span>
          <div>{formatDate(complaint.created_at)}</div>
        </div>
      </div>
      {complaint.image_url ? (
        <img
          src={mediaUrl(complaint.image_url)}
          alt=""
          className="detail-image"
          onError={(e) => {
            e.currentTarget.style.display = 'none';
          }}
        />
      ) : null}
      <label>Status</label>
      <select value={status} onChange={(e) => setStatus(e.target.value)}>
        <option value="registered">registered</option>
        <option value="assigned">assigned</option>
        <option value="in_progress">in_progress</option>
        <option value="resolved">resolved</option>
        <option value="rejected">rejected</option>
      </select>
      <label>Assigned officer</label>
      <input value={officer} onChange={(e) => setOfficer(e.target.value)} placeholder="Officer name" />
      <div className="modal-actions">
        <button
          type="button"
          onClick={async () => {
            await onStatusChange(complaint.id, status, officer);
            onClose();
          }}
        >
          Save changes
        </button>
        <button type="button" className="btn-ghost" onClick={onClose}>
          Close
        </button>
      </div>
    </div>
  );
}

function UpdateForm({ initial, onSave, onDelete, onCancel }) {
  const [row, setRow] = useState(initial);
  useEffect(() => setRow(initial), [initial]);

  return (
    <form
      className="form-stack"
      onSubmit={(e) => {
        e.preventDefault();
        const { _mode, ...payload } = row;
        onSave(payload);
      }}
    >
      <label>Title</label>
      <input value={row.title || ''} onChange={(e) => setRow((s) => ({ ...s, title: e.target.value }))} required />
      <label>Description</label>
      <textarea
        value={row.description || ''}
        onChange={(e) => setRow((s) => ({ ...s, description: e.target.value }))}
      />
      <label>Type</label>
      <input value={row.type || ''} onChange={(e) => setRow((s) => ({ ...s, type: e.target.value }))} />
      <div className="modal-actions">
        <button type="submit">Save</button>
        {onDelete ? (
          <button type="button" className="danger" onClick={onDelete}>
            Delete
          </button>
        ) : null}
        <button type="button" className="btn-ghost" onClick={onCancel}>
          Cancel
        </button>
      </div>
    </form>
  );
}

function ProjectForm({ initial, onSave, onDelete, onCancel }) {
  const [row, setRow] = useState(initial);
  useEffect(() => setRow(initial), [initial]);

  return (
    <form
      className="form-stack"
      onSubmit={(e) => {
        e.preventDefault();
        const { _mode, ...payload } = row;
        onSave(payload);
      }}
    >
      <label>Title</label>
      <input value={row.title || ''} onChange={(e) => setRow((s) => ({ ...s, title: e.target.value }))} required />
      <label>Description</label>
      <textarea value={row.description || ''} onChange={(e) => setRow((s) => ({ ...s, description: e.target.value }))} />
      <label>Location</label>
      <input
        value={row.location_text || ''}
        onChange={(e) => setRow((s) => ({ ...s, location_text: e.target.value }))}
      />
      <div className="row">
        <div className="field-grow">
          <label>Status</label>
          <select value={row.status || 'in_progress'} onChange={(e) => setRow((s) => ({ ...s, status: e.target.value }))}>
            <option value="not_started">not_started</option>
            <option value="in_progress">in_progress</option>
            <option value="completed">completed</option>
          </select>
        </div>
        <div className="field-grow">
          <label>Progress %</label>
          <input
            type="number"
            min="0"
            max="100"
            value={row.progress_percent ?? 0}
            onChange={(e) => setRow((s) => ({ ...s, progress_percent: e.target.value }))}
          />
        </div>
      </div>
      <div className="row">
        <div className="field-grow">
          <label>Budget</label>
          <input value={row.budget || ''} onChange={(e) => setRow((s) => ({ ...s, budget: e.target.value }))} />
        </div>
        <div className="field-grow">
          <label>Contractor</label>
          <input value={row.contractor || ''} onChange={(e) => setRow((s) => ({ ...s, contractor: e.target.value }))} />
        </div>
      </div>
      <div className="row">
        <div className="field-grow">
          <label>Start date</label>
          <input value={row.start_date || ''} onChange={(e) => setRow((s) => ({ ...s, start_date: e.target.value }))} />
        </div>
        <div className="field-grow">
          <label>Expected completion</label>
          <input
            value={row.expected_completion_date || ''}
            onChange={(e) => setRow((s) => ({ ...s, expected_completion_date: e.target.value }))}
          />
        </div>
      </div>
      <label>Image URL</label>
      <input value={row.image_url || ''} onChange={(e) => setRow((s) => ({ ...s, image_url: e.target.value }))} />
      <div className="modal-actions">
        <button type="submit">Save</button>
        {onDelete ? (
          <button type="button" className="danger" onClick={onDelete}>
            Delete
          </button>
        ) : null}
        <button type="button" className="btn-ghost" onClick={onCancel}>
          Cancel
        </button>
      </div>
    </form>
  );
}

function UserForm({ initial, onSave, onCancel }) {
  const [row, setRow] = useState(initial);
  useEffect(() => setRow(initial), [initial]);

  return (
    <form
      className="form-stack"
      onSubmit={(e) => {
        e.preventDefault();
        onSave(row);
      }}
    >
      <label>Full name</label>
      <input value={row.full_name || ''} onChange={(e) => setRow((s) => ({ ...s, full_name: e.target.value }))} />
      <label>Email</label>
      <input value={row.email || ''} onChange={(e) => setRow((s) => ({ ...s, email: e.target.value }))} />
      <label>Ward</label>
      <input value={row.ward_no || ''} onChange={(e) => setRow((s) => ({ ...s, ward_no: e.target.value }))} />
      <label>City</label>
      <input value={row.city || ''} onChange={(e) => setRow((s) => ({ ...s, city: e.target.value }))} />
      <label>Role</label>
      <select value={row.role || 'citizen'} onChange={(e) => setRow((s) => ({ ...s, role: e.target.value }))}>
        <option value="citizen">citizen</option>
        <option value="admin">admin</option>
      </select>
      <div className="modal-actions">
        <button type="submit">Save profile</button>
        <button type="button" className="btn-ghost" onClick={onCancel}>
          Cancel
        </button>
      </div>
    </form>
  );
}

export default App;
