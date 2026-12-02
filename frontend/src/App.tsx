import { useEffect, useState, type FormEvent, type ReactNode } from 'react'
import { ArrowDownToLine, ArrowLeft, ArrowRight, AudioLines, BookOpen, Check, ChevronRight, CircleHelp, Clock3, Headphones, Library, ListMusic, LockKeyhole, LogOut, Mic2, MoreHorizontal, Pencil, Plus, Search, ShieldCheck, Trash2, UploadCloud, Users, X } from 'lucide-react'

type Scholar = { id: number; name: string; bio: string }
type Collection = { id: number; scholar_id: number; title: string; description: string }
type Recording = { id: number; collection_id: number; title: string; description: string; topic: string; language: string; recorded_date: string; audio_url: string; published: boolean; downloadable: boolean; created_at: string }
type LibraryData = { scholars: Scholar[]; collections: Collection[]; recordings: Recording[] }
type Admin = { id: number; name: string; primary: boolean; active: boolean; scholar_ids: number[] }
type Audit = { id: number; actor: string; action: string; detail: string; created_at: string }
type Dialog = { kind: 'scholar'; scholar?: Scholar } | { kind: 'collection'; collection?: Collection } | { kind: 'recording'; recording?: Recording } | { kind: 'admin'; admin?: Admin } | { kind: 'pin'; pin: string; name: string } | null
type PendingAudio = { id: string; file: File; title: string; uploaded: boolean; error: string }

const emptyLibrary: LibraryData = { scholars: [], collections: [], recordings: [] }
const apiBase = (import.meta.env.VITE_API_URL || '').replace(/\/$/, '')

async function api<T>(path: string, init: RequestInit = {}): Promise<T> {
  const headers = new Headers(init.headers)
  if (init.body && !(init.body instanceof FormData)) headers.set('Content-Type', 'application/json')
  const response = await fetch(`${apiBase}${path}`, { ...init, headers, credentials: 'include' })
  if (!response.ok) {
    let message = `Request failed (${response.status})`
    try { const result = await response.json(); message = typeof result.detail === 'string' ? result.detail : message } catch { /* Response may not be JSON. */ }
    throw new Error(message)
  }
  return response.json() as Promise<T>
}

const json = (value: unknown) => JSON.stringify(value)
const audioUrl = (url: string) => url.startsWith('/') ? `${apiBase}${url}` : url

function Brand({ admin = false }: { admin?: boolean }) {
  return <a className="brand" href={admin ? '/admin' : '/'}><span className="brand-mark"><AudioLines size={21} strokeWidth={2} /></span><span className="brand-name">majlis<span>.</span><small>{admin ? 'ADMIN CONSOLE' : 'THE AUDIO LIBRARY'}</small></span></a>
}

function App() {
  return window.location.pathname.startsWith('/admin') ? <AdminApp /> : <PublicApp />
}

function PublicApp() {
  const [data, setData] = useState<LibraryData>(emptyLibrary)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [query, setQuery] = useState('')
  const [scholar, setScholar] = useState('all')
  const [topic, setTopic] = useState('all')
  const [active, setActive] = useState<Recording | null>(null)
  const [view, setView] = useState<'listen' | 'scholars' | 'collections'>('scholars')
  const [selectedScholarId, setSelectedScholarId] = useState<number | null>(null)
  const [selectedCollectionId, setSelectedCollectionId] = useState<number | null>(null)

  useEffect(() => { api<LibraryData>('/api/library').then(setData).catch((err: Error) => setError(err.message)).finally(() => setLoading(false)) }, [])
  const collectionFor = (id: number) => data.collections.find(item => item.id === id)
  const scholarFor = (id: number) => data.scholars.find(item => item.id === collectionFor(id)?.scholar_id)
  const topics = Array.from(new Set(data.recordings.map(item => item.topic).filter(Boolean))).sort()
  const recordings = data.recordings.filter(item => {
    const author = scholarFor(item.collection_id)
    const terms = `${item.title} ${item.topic} ${item.description} ${author?.name || ''} ${collectionFor(item.collection_id)?.title || ''}`.toLowerCase()
    return terms.includes(query.toLowerCase()) && (scholar === 'all' || String(author?.id) === scholar) && (topic === 'all' || item.topic === topic) && (selectedCollectionId === null || item.collection_id === selectedCollectionId)
  })
  if (selectedCollectionId !== null) recordings.sort((first, second) => first.title.localeCompare(second.title, undefined, { numeric: true, sensitivity: 'base' }))
  const collections = data.collections.filter(item => data.recordings.some(recording => recording.collection_id === item.id))
  const visibleCollections = selectedScholarId === null ? collections : collections.filter(item => item.scholar_id === selectedScholarId)
  const selectedScholar = data.scholars.find(item => item.id === selectedScholarId)
  const selectedCollection = collections.find(item => item.id === selectedCollectionId)

  return <div className="site-shell">
    <aside className="sidebar public-sidebar"><Brand /><div className="side-label">DISCOVER</div><nav className="side-nav">
      <button className={view === 'listen' ? 'active' : ''} onClick={() => { setSelectedScholarId(null); setSelectedCollectionId(null); setQuery(''); setScholar('all'); setTopic('all'); setView('listen') }}><Headphones size={18} /> Listen</button>
      <button className={view === 'scholars' ? 'active' : ''} onClick={() => { setSelectedScholarId(null); setSelectedCollectionId(null); setView('scholars') }}><Users size={18} /> Scholars</button>
      <button className={view === 'collections' ? 'active' : ''} onClick={() => { setSelectedScholarId(null); setSelectedCollectionId(null); setView('collections') }}><Library size={18} /> Collections</button>
    </nav><div className="sidebar-bottom"><div className="sidebar-note"><span className="note-icon"><BookOpen size={17} /></span><strong>Knowledge is a journey.</strong><p>Take a moment to listen and learn.</p></div><a href="/admin" className="admin-link"><LockKeyhole size={15} /> Admin sign in <ArrowRight size={14} /></a></div></aside>
    <div className="page-area"><header className="topbar"><div className="mobile-brand"><Brand /></div><div className="topbar-title">The library <ChevronRight size={14} /> <span>{view === 'listen' ? 'Listen' : view === 'scholars' ? 'Scholars' : 'Collections'}</span></div><a href="/admin" className="top-link">Admin portal <ArrowRight size={15} /></a></header>
      <main className="content public-content"><div className="welcome-row"><div><div className="eyebrow"><span /> A SPACE FOR BENEFICIAL KNOWLEDGE</div><h1>Listen. Learn. Reflect.</h1><p className="intro">A collection of lessons and reflections from our community's scholars, ready whenever you are.</p></div><div className="date-stamp"><span>COMMUNITY LIBRARY</span><strong>Knowledge, shared.</strong></div></div>
        <section className="feature"><div className="feature-copy"><span className="feature-kicker"><span /> THE MAJLIS COLLECTION</span><h2>Knowledge that stays<br />with you.</h2><p>Discover meaningful lessons, revisit familiar voices, and make space for learning in your day.</p><button className="feature-button" onClick={() => document.getElementById('browse')?.scrollIntoView({ behavior: 'smooth' })}>Explore the library <ArrowRight size={16} /></button></div><div className="feature-caption"><AudioLines size={17} /> A LIBRARY FOR OUR COMMUNITY</div></section>
        <section id="browse" className="browse-section"><div className="section-heading"><div><div className="eyebrow muted">EXPLORE THE LIBRARY</div><h2>{view === 'listen' ? selectedCollection?.title || 'All recordings' : view === 'scholars' ? 'Our scholars' : selectedScholar ? `${selectedScholar.name}'s collections` : 'Browse collections'}<span className="count">{view === 'listen' ? recordings.length : view === 'scholars' ? data.scholars.length : visibleCollections.length}</span></h2></div>{view === 'listen' && selectedCollection ? <button className="text-link" onClick={() => { setSelectedCollectionId(null); setQuery(''); setScholar('all'); setTopic('all'); setView('collections') }}><ArrowLeft size={16} /> Collections</button> : view === 'collections' && selectedScholar ? <button className="text-link" onClick={() => { setSelectedScholarId(null); setView('scholars') }}><ArrowLeft size={16} /> All scholars</button> : <div className="heading-meta"><span className="live-dot" /> UPDATED WITH CARE</div>}</div>
          {view === 'listen' && <><div className="filters"><label className="search-box"><Search size={17} /><input value={query} onChange={event => setQuery(event.target.value)} placeholder="Search lessons or scholars" aria-label="Search lessons or scholars" /></label><select value={scholar} onChange={event => setScholar(event.target.value)} aria-label="Filter by scholar"><option value="all">All scholars</option>{data.scholars.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}</select><select value={topic} onChange={event => setTopic(event.target.value)} aria-label="Filter by topic"><option value="all">All topics</option>{topics.map(item => <option key={item}>{item}</option>)}</select></div>
            {loading ? <Empty icon={<AudioLines />} title="Loading the library" text="Please wait a moment." /> : error ? <Empty icon={<CircleHelp />} title="The library is unavailable" text={error} /> : recordings.length === 0 ? <Empty icon={<Headphones />} title={data.recordings.length ? 'No lessons found' : 'The first lesson is on its way'} text={data.recordings.length ? 'Try another search or filter.' : 'Published recordings from our scholars will appear here.'} /> : <div className="recording-list"><div className="list-header"><span>LESSON</span><span>SCHOLAR</span><span>TOPIC</span><span /></div>{recordings.map((item, index) => <div className="recording-row" key={item.id}><button className="play-tile" title={`Play ${item.title}`} onClick={() => setActive(item)}><span>{String(index + 1).padStart(2, '0')}</span><AudioLines size={19} /></button><button className="recording-title" onClick={() => setActive(item)}><strong>{item.title}</strong><small>{collectionFor(item.collection_id)?.title || 'Collection'}</small></button><span className="row-scholar">{scholarFor(item.collection_id)?.name}</span><span className="topic-tag">{item.topic || 'Lesson'}</span><div className="row-actions">{item.downloadable && <a href={`${apiBase}/api/recordings/${item.id}/download`} title="Download recording" aria-label={`Download ${item.title}`}><ArrowDownToLine size={17} /></a>}<button title="Play recording" onClick={() => setActive(item)}><ChevronRight size={18} /></button></div></div>)}</div>}</>}
          {view !== 'listen' && loading && <Empty icon={<AudioLines />} title="Loading the library" text="Please wait a moment." />}
          {view !== 'listen' && !loading && error && <Empty icon={<CircleHelp />} title="The library is unavailable" text={error} />}
          {view === 'scholars' && !loading && !error && (data.scholars.length ? <div className="tile-grid">{data.scholars.map(item => <button className="browse-tile" key={item.id} onClick={() => { setSelectedScholarId(item.id); setSelectedCollectionId(null); setView('collections') }}><div className="avatar">{item.name.charAt(0).toUpperCase()}</div><div><strong>{item.name}</strong><p>{item.bio || 'Community scholar'}</p><small>{collections.filter(collection => collection.scholar_id === item.id).length} collections</small></div><ArrowRight size={18} /></button>)}</div> : <Empty icon={<Users />} title="Meet our scholars" text="Scholars will appear here as the library grows." />)}
          {view === 'collections' && !loading && !error && (visibleCollections.length ? <div className="tile-grid">{visibleCollections.map(item => <button className="browse-tile" key={item.id} onClick={() => { setSelectedScholarId(item.scholar_id); setSelectedCollectionId(item.id); setQuery(''); setScholar('all'); setTopic('all'); setView('listen') }}><div className="avatar collection-avatar"><BookOpen size={22} /></div><div><strong>{item.title}</strong><p>{data.scholars.find(s => s.id === item.scholar_id)?.name}</p><small>{data.recordings.filter(recording => recording.collection_id === item.id).length} recordings</small></div><ArrowRight size={18} /></button>)}</div> : <Empty icon={<Library />} title={selectedScholar ? 'No collections yet' : 'Collections are coming'} text={selectedScholar ? 'This scholar has no published recordings yet.' : 'Explore organized lessons from our scholars here.'} />)}
        </section><footer className="footer"><span>Made for learning, together.</span><span>MAJLIS AUDIO LIBRARY</span></footer>
      </main>
    </div>{active && <div className="player"><div className="player-art"><AudioLines size={21} /></div><div className="player-info"><strong>{active.title}</strong><span>{scholarFor(active.collection_id)?.name} · {collectionFor(active.collection_id)?.title}</span></div><audio key={active.id} controls autoPlay src={audioUrl(active.audio_url)} /><button className="icon-button" title="Close player" onClick={() => setActive(null)}><X size={18} /></button></div>}
  </div>
}

function Empty({ icon, title, text }: { icon: ReactNode; title: string; text: string }) {
  return <div className="empty"><div className="empty-icon">{icon}</div><strong>{title}</strong><p>{text}</p></div>
}

function AdminApp() {
  const [user, setUser] = useState<Admin | null>(null)
  const [checking, setChecking] = useState(true)
  const [pin, setPin] = useState('')
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [data, setData] = useState<LibraryData>(emptyLibrary)
  const [admins, setAdmins] = useState<Admin[]>([])
  const [events, setEvents] = useState<Audit[]>([])
  const [tab, setTab] = useState<'overview' | 'scholars' | 'collections' | 'recordings' | 'admins' | 'activity'>('overview')
  const [dialog, setDialog] = useState<Dialog>(null)
  const [busy, setBusy] = useState(false)

  useEffect(() => { api<Admin>('/api/me').then(setUser).catch(() => {}).finally(() => setChecking(false)) }, [])
  async function refresh(current: Admin) {
    const library = await api<LibraryData>('/api/admin/library')
    setData(library)
    if (current.primary) {
      const [team, history] = await Promise.all([api<Admin[]>('/api/admin/admins'), api<Audit[]>('/api/admin/audit')])
      setAdmins(team); setEvents(history)
    }
  }
  useEffect(() => { if (user) refresh(user).catch((err: Error) => setError(err.message)) }, [user])
  async function run(action: () => Promise<void>, success?: string) {
    setBusy(true); setError(''); setNotice('')
    try { await action(); if (user) await refresh(user); if (success) setNotice(success) } catch (err) { if (user) await refresh(user).catch(() => {}); setError(err instanceof Error ? err.message : 'Something went wrong') } finally { setBusy(false) }
  }
  async function login(event: FormEvent) {
    event.preventDefault(); setBusy(true); setError('')
    try { setUser(await api<Admin>('/api/login', { method: 'POST', body: json({ pin }) })); setPin('') } catch (err) { setError(err instanceof Error ? err.message : 'Sign in failed') } finally { setBusy(false) }
  }
  async function logout() {
    setError('')
    try { await api('/api/logout', { method: 'POST' }); setUser(null) } catch (err) { setError(err instanceof Error ? err.message : 'Sign out failed') }
  }
  if (checking) return <div className="login-page"><p>Loading...</p></div>
  if (!user) return <div className="login-page"><div className="login-top"><Brand /><a href="/" className="text-link"><ArrowLeft size={15} /> Back to library</a></div><div className="login-wrap"><div className="login-icon"><LockKeyhole size={23} /></div><div className="eyebrow muted">MAJLIS ADMINISTRATION</div><h1>Welcome back.</h1><p>Enter your administrator PIN to continue.</p><form onSubmit={login}><label>Six-digit PIN<input autoFocus type="password" inputMode="numeric" autoComplete="off" pattern="[0-9]{6}" maxLength={6} value={pin} onChange={event => setPin(event.target.value.replace(/\D/g, ''))} placeholder="••••••" required /></label>{error && <div className="alert error">{error}</div>}<button className="button primary wide" disabled={busy}>{busy ? 'Signing in...' : 'Sign in'} <ArrowRight size={17} /></button></form><div className="login-foot"><ShieldCheck size={16} /> Access is restricted to authorized administrators.</div></div></div>

  const menus: { key: typeof tab; label: string; icon: ReactNode }[] = [{ key: 'overview', label: 'Overview', icon: <AudioLines size={18} /> }, { key: 'scholars', label: 'Scholars', icon: <Users size={18} /> }, { key: 'collections', label: 'Collections', icon: <Library size={18} /> }, { key: 'recordings', label: 'Recordings', icon: <ListMusic size={18} /> }, ...(user.primary ? [{ key: 'admins' as const, label: 'Administrators', icon: <ShieldCheck size={18} /> }, { key: 'activity' as const, label: 'Activity log', icon: <Clock3 size={18} /> }] : [])]
  const titles = { overview: 'Overview', scholars: 'Scholars', collections: 'Collections', recordings: 'Recordings', admins: 'Administrators', activity: 'Activity log' }
  const descriptions = { overview: 'A little overview of your library.', scholars: 'The voices behind the lessons.', collections: 'Organize lessons into collections.', recordings: 'Manage and publish audio lessons.', admins: 'Manage who can access the library.', activity: 'A record of administrative activity.' }
  const scholarName = (id: number) => data.scholars.find(item => item.id === id)?.name || 'Unknown scholar'
  const collectionName = (id: number) => data.collections.find(item => item.id === id)?.title || 'Unknown collection'
  const remove = (path: string, message: string) => { if (window.confirm(message)) void run(async () => { await api(path, { method: 'DELETE' }) }, 'Removed successfully.') }

  return <div className="site-shell admin-shell"><aside className="sidebar"><Brand admin /><div className="side-label">WORKSPACE</div><nav className="side-nav">{menus.map(item => <button key={item.key} className={tab === item.key ? 'active' : ''} onClick={() => setTab(item.key)}>{item.icon} {item.label}</button>)}</nav><div className="sidebar-bottom"><div className="account"><span className="account-avatar">{user.name.charAt(0).toUpperCase()}</span><div><strong>{user.name}</strong><small>{user.primary ? 'Primary admin' : 'Administrator'}</small></div><button title="Sign out" onClick={() => void logout()}><LogOut size={17} /></button></div></div></aside>
    <div className="page-area"><header className="topbar"><div className="mobile-brand"><Brand admin /></div><div className="topbar-title">Workspace <ChevronRight size={14} /> <span>{titles[tab]}</span></div><div className="header-actions"><a href="/" className="top-link">View library <ArrowRight size={15} /></a><button className="mobile-logout icon-button" title="Sign out" aria-label="Sign out" onClick={() => void logout()}><LogOut size={18} /></button></div></header><main className="content admin-content"><div className="admin-header"><div><div className="eyebrow muted">YOUR WORKSPACE</div><h1>{titles[tab]}<span className="heading-dot">.</span></h1><p>{descriptions[tab]}</p></div>{tab === 'scholars' && user.primary && <button className="button primary" onClick={() => setDialog({ kind: 'scholar' })}><Plus size={17} /> Add scholar</button>}{tab === 'collections' && <button className="button primary" onClick={() => setDialog({ kind: 'collection' })}><Plus size={17} /> Add collection</button>}{tab === 'recordings' && <button className="button primary" onClick={() => setDialog({ kind: 'recording' })}><UploadCloud size={17} /> Upload audio</button>}{tab === 'admins' && <button className="button primary" onClick={() => setDialog({ kind: 'admin' })}><Plus size={17} /> Add admin</button>}</div>
      {error && <div className="alert error" role="alert">{error}<button onClick={() => setError('')} aria-label="Dismiss"><X size={16} /></button></div>}{notice && <div className="alert success"><Check size={16} />{notice}<button onClick={() => setNotice('')} aria-label="Dismiss"><X size={16} /></button></div>}
      {tab === 'overview' && <><div className="stats-grid"><Stat icon={<Users size={19} />} label="SCHOLARS" value={data.scholars.length} accent="green" /><Stat icon={<Library size={19} />} label="COLLECTIONS" value={data.collections.length} accent="sand" /><Stat icon={<AudioLines size={19} />} label="RECORDINGS" value={data.recordings.length} accent="rose" /><Stat icon={<Check size={19} />} label="PUBLISHED" value={data.recordings.filter(item => item.published).length} accent="blue" /></div><OverviewLibrary data={data} edit={item => setDialog({ kind: 'recording', recording: item })} remove={item => remove(`/api/admin/recordings/${item.id}`, `Delete ${item.title}?`)} /><div className="quick-actions"><div><span className="quick-icon"><Plus size={18} /></span><strong>Ready to add a lesson?</strong><p>Bring another voice into your library.</p></div><button className="button light" onClick={() => setDialog({ kind: 'recording' })}>Upload audio <ArrowRight size={16} /></button></div></>}
      {tab === 'scholars' && (data.scholars.length ? <div className="admin-list">{data.scholars.map(item => <div className="admin-row" key={item.id}><div className="avatar small">{item.name.charAt(0).toUpperCase()}</div><div className="row-main"><strong>{item.name}</strong><small>{item.bio || 'No biography added'}</small></div><span className="row-secondary">{data.collections.filter(collection => collection.scholar_id === item.id).length} collections</span><button className="icon-button" title="Edit scholar" onClick={() => setDialog({ kind: 'scholar', scholar: item })}><Pencil size={16} /></button></div>)}</div> : <Empty icon={<Users />} title="No scholars yet" text="Add a scholar to begin organizing the library." />)}
      {tab === 'collections' && (data.collections.length ? <div className="admin-list">{data.collections.map(item => <div className="admin-row" key={item.id}><div className="avatar small collection-avatar"><BookOpen size={18} /></div><div className="row-main"><strong>{item.title}</strong><small>{scholarName(item.scholar_id)}</small></div><span className="row-secondary">{data.recordings.filter(recording => recording.collection_id === item.id).length} recordings</span><button className="icon-button" title="Edit collection" onClick={() => setDialog({ kind: 'collection', collection: item })}><Pencil size={16} /></button><button className="icon-button danger" title="Delete collection" onClick={() => remove(`/api/admin/collections/${item.id}`, `Delete ${item.title}?`)}><Trash2 size={16} /></button></div>)}</div> : <Empty icon={<Library />} title="No collections yet" text="Create a collection for a scholar to organize their lessons." />)}
      {tab === 'recordings' && (data.recordings.length ? <AdminRecordings recordings={data.recordings} collectionName={collectionName} edit={item => setDialog({ kind: 'recording', recording: item })} remove={item => remove(`/api/admin/recordings/${item.id}`, `Delete ${item.title} and its audio?`)} /> : <Empty icon={<Mic2 />} title="No recordings yet" text="Upload an MP3 to add the first lesson." />)}
      {tab === 'admins' && <div className="admin-list">{admins.map(item => <div className="admin-row" key={item.id}><div className="avatar small">{item.name.charAt(0).toUpperCase()}</div><div className="row-main"><strong>{item.name} {item.primary && <span className="status published">Primary</span>}</strong><small>{item.active ? item.primary ? 'All scholars' : `${item.scholar_ids.length} assigned scholars` : 'Disabled'}</small></div>{!item.primary && item.active && <><button className="button subtle" onClick={() => setDialog({ kind: 'admin', admin: item })}>Permissions</button><button className="button subtle" onClick={() => { if (window.confirm(`Reset PIN for ${item.name}?`)) void run(async () => { const result = await api<{ pin: string }>(`/api/admin/admins/${item.id}/reset-pin`, { method: 'POST' }); setDialog({ kind: 'pin', pin: result.pin, name: item.name }) }) }}>Reset PIN</button><button className="icon-button danger" title="Disable admin" onClick={() => { if (window.confirm(`Disable ${item.name}?`)) void run(async () => { await api(`/api/admin/admins/${item.id}/disable`, { method: 'POST' }) }, 'Admin disabled.') }}><X size={17} /></button></>}</div>)}</div>}
      {tab === 'activity' && (events.length ? <div className="admin-list">{events.map(item => <div className="admin-row" key={item.id}><div className="activity-icon"><Clock3 size={17} /></div><div className="row-main"><strong>{item.action.replaceAll('.', ' ')}</strong><small>{item.detail}</small></div><span className="row-secondary">{item.actor}<br />{new Date(`${item.created_at}Z`).toLocaleString()}</span></div>)}</div> : <Empty icon={<Clock3 />} title="No activity yet" text="Administrative actions will appear here." />)}
      <footer className="footer"><span>Made for learning, together.</span><span>MAJLIS ADMINISTRATION</span></footer>
    </main></div>{dialog && <AdminDialog dialog={dialog} data={data} busy={busy} error={error} close={() => { setDialog(null); setError('') }} submit={(action, message) => void run(action, message)} setDialog={setDialog} />}</div>
}

function Stat({ icon, label, value, accent }: { icon: ReactNode; label: string; value: number; accent: string }) { return <div className="stat"><div className={`stat-icon ${accent}`}>{icon}</div><div><span>{label}</span><strong>{String(value).padStart(2, '0')}</strong></div><MoreHorizontal size={17} /></div> }

function OverviewLibrary({ data, edit, remove }: { data: LibraryData; edit: (item: Recording) => void; remove: (item: Recording) => void }) {
  const [scholarId, setScholarId] = useState<number | null>(null)
  const [collectionId, setCollectionId] = useState<number | null>(null)
  const scholar = data.scholars.find(item => item.id === scholarId)
  const collection = data.collections.find(item => item.id === collectionId && item.scholar_id === scholar?.id)
  const collections = data.collections.filter(item => item.scholar_id === scholar?.id)
  const recordings = data.recordings.filter(item => item.collection_id === collection?.id).sort((first, second) => first.title.localeCompare(second.title, undefined, { numeric: true, sensitivity: 'base' }))

  return <section aria-label="Library overview">
    <div className="overview-heading"><div><div className="eyebrow muted">YOUR LIBRARY</div><h2>{collection ? collection.title : scholar ? scholar.name : 'Scholars'}</h2></div>{scholar && <button className="text-link" onClick={() => { if (collection) setCollectionId(null); else setScholarId(null) }}><ArrowLeft size={16} /> {collection ? 'Collections' : 'All scholars'}</button>}</div>
    {!scholar ? data.scholars.length ? <div className="admin-list">{data.scholars.map(item => <button type="button" className="admin-row overview-row" key={item.id} onClick={() => { setScholarId(item.id); setCollectionId(null) }}><div className="avatar small">{item.name.charAt(0).toUpperCase()}</div><div className="row-main"><strong>{item.name}</strong><small>{item.bio || 'Community scholar'}</small></div><span className="row-secondary">{data.collections.filter(entry => entry.scholar_id === item.id).length} collections</span><ChevronRight size={18} /></button>)}</div> : <Empty icon={<Users />} title="No scholars yet" text="Add a scholar to begin organizing the library." /> : !collection ? collections.length ? <div className="admin-list">{collections.map(item => <button type="button" className="admin-row overview-row" key={item.id} onClick={() => setCollectionId(item.id)}><div className="avatar small collection-avatar"><BookOpen size={18} /></div><div className="row-main"><strong>{item.title}</strong><small>{item.description || scholar.name}</small></div><span className="row-secondary">{data.recordings.filter(entry => entry.collection_id === item.id).length} recordings</span><ChevronRight size={18} /></button>)}</div> : <Empty icon={<Library />} title="No collections yet" text="This scholar does not have any collections." /> : recordings.length ? <AdminRecordings recordings={recordings} collectionName={() => collection.title} edit={edit} remove={remove} /> : <Empty icon={<Mic2 />} title="No recordings yet" text="This collection does not have any recordings." />}
  </section>
}

function AdminRecordings({ recordings, collectionName, edit, remove }: { recordings: Recording[]; collectionName: (id: number) => string; edit: (item: Recording) => void; remove: (item: Recording) => void }) {
  return <div className="admin-list">{recordings.map(item => <div className="admin-row" key={item.id}><div className="avatar small audio-avatar"><AudioLines size={18} /></div><div className="row-main"><strong>{item.title}</strong><small>{collectionName(item.collection_id)}{item.topic ? ` · ${item.topic}` : ''}</small></div><span className={`status ${item.published ? 'published' : 'draft'}`}>{item.published ? 'Published' : 'Draft'}</span><button className="icon-button" title="Edit recording" onClick={() => edit(item)}><Pencil size={16} /></button><button className="icon-button danger" title="Delete recording" onClick={() => remove(item)}><Trash2 size={16} /></button></div>)}</div>
}

function AdminDialog({ dialog, data, busy, error, close, submit, setDialog }: { dialog: Exclude<Dialog, null>; data: LibraryData; busy: boolean; error: string; close: () => void; submit: (action: () => Promise<void>, message?: string) => void; setDialog: (dialog: Dialog) => void }) {
  const [selected, setSelected] = useState<number[]>(dialog.kind === 'admin' && dialog.admin ? dialog.admin.scholar_ids : [])
  const [formError, setFormError] = useState('')
  const [showPin, setShowPin] = useState(true)
  const [scholarSearch, setScholarSearch] = useState('')
  const [selectedScholar, setSelectedScholar] = useState('')
  const [collectionSearch, setCollectionSearch] = useState('')
  const [selectedCollection, setSelectedCollection] = useState('')
  const [pendingAudio, setPendingAudio] = useState<PendingAudio[]>([])
  const [createdCollection, setCreatedCollection] = useState<Collection | null>(null)
  const scholar = dialog.kind === 'scholar' ? dialog.scholar : undefined
  const collection = dialog.kind === 'collection' ? dialog.collection : undefined
  const recording = dialog.kind === 'recording' ? dialog.recording : undefined
  const admin = dialog.kind === 'admin' ? dialog.admin : undefined
  const title = dialog.kind === 'pin' ? 'Your new PIN' : dialog.kind === 'scholar' ? scholar ? 'Edit scholar' : 'Add scholar' : dialog.kind === 'collection' ? collection ? 'Edit collection' : 'Add collection' : dialog.kind === 'recording' ? recording ? 'Edit recording' : 'Upload recording' : admin ? 'Scholar permissions' : 'Add administrator'

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    const text = (name: string) => String(form.get(name) || '').trim()
    if (dialog.kind === 'scholar') submit(async () => { await api(scholar ? `/api/admin/scholars/${scholar.id}` : '/api/admin/scholars', { method: scholar ? 'PUT' : 'POST', body: json({ name: text('name'), bio: text('bio') }) }); close() }, 'Scholar saved.')
    if (dialog.kind === 'collection') {
      if (pendingAudio.some(item => !item.uploaded && !item.title.trim())) { setFormError('Give each recording a title.'); return }
      setFormError('')
      submit(async () => {
        if (collection) {
          await api(`/api/admin/collections/${collection.id}`, { method: 'PUT', body: json({ scholar_id: Number(text('scholar_id')), title: text('title'), description: text('description') }) })
          close()
          return
        }
        const target = createdCollection || await api<Collection>('/api/admin/collections', { method: 'POST', body: json({ scholar_id: Number(text('scholar_id')), title: text('title'), description: text('description') }) })
        setCreatedCollection(target)
        let failed = false
        for (const item of pendingAudio.filter(audio => !audio.uploaded)) {
          const upload = new FormData()
          upload.set('collection_id', String(target.id))
          upload.set('title', item.title.trim())
          upload.set('downloadable', 'true')
          upload.set('file', item.file)
          try {
            await api('/api/admin/recordings', { method: 'POST', body: upload })
            setPendingAudio(previous => previous.map(audio => audio.id === item.id ? { ...audio, uploaded: true, error: '' } : audio))
          } catch (err) {
            failed = true
            const message = err instanceof Error ? err.message : 'Upload failed'
            setPendingAudio(previous => previous.map(audio => audio.id === item.id ? { ...audio, error: message } : audio))
          }
        }
        if (failed) throw new Error('Collection created, but some recordings failed. Retry the failed files or close and review the collection.')
        close()
      }, 'Collection saved.')
    }
    if (dialog.kind === 'recording') {
      if (recording) submit(async () => { await api(`/api/admin/recordings/${recording.id}`, { method: 'PUT', body: json({ title: text('title'), description: text('description'), topic: text('topic'), language: text('language'), recorded_date: text('recorded_date'), published: form.has('published'), downloadable: form.has('downloadable') }) }); close() }, 'Recording saved.')
      else if (!data.collections.length) setFormError('Create a scholar and collection before uploading.')
      else if (!selectedCollection) setFormError('Choose a scholar and collection before uploading.')
      else submit(async () => { form.set('downloadable', form.has('downloadable') ? 'true' : 'false'); await api('/api/admin/recordings', { method: 'POST', body: form }); close() }, 'Recording uploaded as a draft.')
    }
    if (dialog.kind === 'admin') submit(async () => { if (admin) { await api(`/api/admin/admins/${admin.id}/permissions`, { method: 'PUT', body: json({ scholar_ids: selected }) }); close() } else { const result = await api<{ pin: string; admin: Admin }>('/api/admin/admins', { method: 'POST', body: json({ name: text('name'), scholar_ids: selected }) }); setDialog({ kind: 'pin', pin: result.pin, name: result.admin.name }) } }, admin ? 'Permissions saved.' : undefined)
  }
  return <div className="modal-backdrop" onMouseDown={event => { if (!busy && event.target === event.currentTarget) close() }}><div className="modal" role="dialog" aria-modal="true" aria-labelledby="dialog-title"><div className="modal-header"><div><div className="eyebrow muted">MAJLIS ADMINISTRATION</div><h2 id="dialog-title">{title}</h2></div><button className="icon-button" onClick={close} title="Close" disabled={busy}><X size={19} /></button></div>
    {dialog.kind === 'pin' ? <div className="pin-display"><p>Share this PIN privately with {dialog.name}. It will not be shown again.</p><button className="pin-code" title="Show or hide PIN" onClick={() => setShowPin(!showPin)}>{showPin ? dialog.pin : '••••••'}</button><button className="button primary wide" onClick={close}>Done</button></div> : <form onSubmit={onSubmit} className="modal-form">
      {dialog.kind === 'scholar' && <><label>Name<input name="name" defaultValue={scholar?.name} required maxLength={150} placeholder="Scholar's name" /></label><label>Biography <span>Optional</span><textarea name="bio" defaultValue={scholar?.bio} placeholder="A short introduction" /></label></>}
      {dialog.kind === 'collection' && <><label>Scholar<select name="scholar_id" defaultValue={collection?.scholar_id || ''} required disabled={!!collection || !!createdCollection || busy}><option value="">Select a scholar</option>{data.scholars.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}</select>{(collection || createdCollection) && <input type="hidden" name="scholar_id" value={(collection || createdCollection)?.scholar_id} />}</label><label>Collection title<input name="title" defaultValue={collection?.title} required maxLength={200} placeholder="e.g. Reflections on faith" readOnly={!!createdCollection} /></label><label>Description <span>Optional</span><textarea name="description" defaultValue={collection?.description} placeholder="What is this collection about?" readOnly={!!createdCollection} /></label>{!collection && <><label>MP3 recordings <span>Optional · 50 MB each</span><input type="file" accept="audio/mpeg,.mp3" multiple disabled={busy} onChange={event => { const files = Array.from(event.target.files || []); setPendingAudio(previous => [...previous, ...files.map(file => ({ id: crypto.randomUUID(), file, title: file.name.replace(/\.mp3$/i, '').slice(0, 200), uploaded: false, error: '' }))]); event.target.value = '' }} /></label>{pendingAudio.length > 0 && <div className="batch-list">{pendingAudio.map(item => <div className="batch-item" key={item.id}><label>Recording title<input value={item.title} maxLength={200} required disabled={busy || item.uploaded} onChange={event => setPendingAudio(previous => previous.map(audio => audio.id === item.id ? { ...audio, title: event.target.value } : audio))} /></label><div className="batch-meta"><span>{item.file.name}{item.uploaded ? ' · Uploaded as draft' : ''}</span>{!item.uploaded && <button type="button" className="icon-button danger" title={`Remove ${item.file.name}`} aria-label={`Remove ${item.file.name}`} disabled={busy} onClick={() => setPendingAudio(previous => previous.filter(audio => audio.id !== item.id))}><X size={16} /></button>}</div>{item.error && <div className="batch-error" role="alert">{item.error}</div>}</div>)}</div>}<p className="form-hint">Recordings are saved as drafts. Audio files may be accessible via their direct link before publication.</p></>}</>}
      {dialog.kind === 'recording' && <>{!recording && <><label>Scholar<input type="search" value={scholarSearch} onChange={event => { setScholarSearch(event.target.value); setSelectedScholar(''); setSelectedCollection(''); setCollectionSearch(''); setFormError('') }} placeholder="Search by scholar name" autoComplete="off" /></label>{!selectedScholar && <div className="search-results" aria-label="Matching scholars">{data.scholars.filter(item => item.name.toLowerCase().includes(scholarSearch.trim().toLowerCase())).map(item => <button type="button" key={item.id} onClick={() => { setSelectedScholar(String(item.id)); setScholarSearch(item.name); setSelectedCollection(''); setCollectionSearch('') }}>{item.name}</button>)}{!data.scholars.some(item => item.name.toLowerCase().includes(scholarSearch.trim().toLowerCase())) && <p>No scholars found.</p>}</div>}<label>Collection<input type="search" value={collectionSearch} onChange={event => { setCollectionSearch(event.target.value); setSelectedCollection(''); setFormError('') }} placeholder={selectedScholar ? 'Search by collection title' : 'Select a scholar first'} disabled={!selectedScholar} autoComplete="off" /></label>{selectedScholar && !selectedCollection && <div className="search-results" aria-label="Matching collections">{data.collections.filter(item => String(item.scholar_id) === selectedScholar && item.title.toLowerCase().includes(collectionSearch.trim().toLowerCase())).map(item => <button type="button" key={item.id} onClick={() => { setSelectedCollection(String(item.id)); setCollectionSearch(item.title); setFormError('') }}>{item.title}</button>)}{!data.collections.some(item => String(item.scholar_id) === selectedScholar && item.title.toLowerCase().includes(collectionSearch.trim().toLowerCase())) && <p>No collections found for this scholar.</p>}</div>}<input type="hidden" name="collection_id" value={selectedCollection} /></>}<label>Title<input name="title" defaultValue={recording?.title} required maxLength={200} placeholder="Lesson title" /></label><div className="form-grid"><label>Topic<input name="topic" defaultValue={recording?.topic} placeholder="e.g. Faith" /></label><label>Language<input name="language" defaultValue={recording?.language} placeholder="e.g. English" /></label></div><label>Recording date <span>Optional</span><input type="date" name="recorded_date" defaultValue={recording?.recorded_date} /></label><label>Description <span>Optional</span><textarea name="description" defaultValue={recording?.description} placeholder="A few words about this lesson" /></label>{!recording && <label>MP3 audio <span>Up to 50 MB</span><input name="file" type="file" accept="audio/mpeg,.mp3" required /></label>}<label className="check-label"><input type="checkbox" name="downloadable" defaultChecked={recording?.downloadable ?? true} /> Allow downloads</label>{recording && <label className="check-label"><input type="checkbox" name="published" defaultChecked={recording.published} /> Published in the library</label>}<p className="form-hint">Audio files may be accessible via their direct link even before publication.</p></>}
      {dialog.kind === 'admin' && <>{!admin && <label>Name<input name="name" required maxLength={100} placeholder="Administrator name" /></label>}<label>Scholars they can manage</label><div className="checks">{data.scholars.length ? data.scholars.map(item => <label className="check-label" key={item.id}><input type="checkbox" checked={selected.includes(item.id)} onChange={event => setSelected(event.target.checked ? [...selected, item.id] : selected.filter(id => id !== item.id))} /> {item.name}</label>) : <p>No scholars available yet.</p>}</div></>}
      {(formError || error) && <div className="alert error" role="alert">{formError || error}</div>}<div className="modal-actions"><button type="button" className="button light" onClick={close} disabled={busy}>{createdCollection ? 'Close' : 'Cancel'}</button><button className="button primary" disabled={busy}>{busy ? 'Saving...' : createdCollection ? 'Retry uploads' : dialog.kind === 'collection' && !collection ? pendingAudio.length ? 'Create and upload' : 'Create collection' : dialog.kind === 'recording' && !recording ? 'Upload audio' : dialog.kind === 'admin' && !admin ? 'Create admin' : 'Save changes'} <ArrowRight size={16} /></button></div>
    </form>}</div></div>
}

export default App