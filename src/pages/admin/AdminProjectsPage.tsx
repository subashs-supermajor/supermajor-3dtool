import React, { useState, useEffect, useMemo } from 'react';
import { Link } from 'react-router-dom';
import { useStore } from '../../state/store';
import { useAuth } from '../../context/AuthContext';
import { db, LiveProjectRecord } from '../../services/db/database';
import {
  FolderIcon,
  BoxIcon,
  PlusIcon,
  LinkIcon,
  CopyIcon,
  ExternalLinkIcon,
  SearchIcon,
  CheckCircleIcon,
  GridIcon,
  TableIcon,
  ChevronDownIcon,
} from '../../components/icons';
import { copyToClipboard } from '../../utils/clipboard';

export const AdminProjectsPage: React.FC = () => {
  const { currentUser } = useAuth();
  const { projects = [], models = [], budgets = {}, getAllModels, showToast } = useStore();
  const allModels = models.length > 0 ? models : getAllModels ? getAllModels() : [];

  const [liveProjects, setLiveProjects] = useState<LiveProjectRecord[]>(() => db.getLiveProjects());
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'LIVE' | 'DRAFT'>('ALL');
  const [categoryFilter, setCategoryFilter] = useState('ALL');
  const [viewMode, setViewMode] = useState<'table' | 'cards'>('table');
  const [copiedId, setCopiedId] = useState<string | null>(null);

  // Sync with global database updates
  const refreshProjects = () => {
    setLiveProjects(db.getLiveProjects());
  };

  useEffect(() => {
    refreshProjects();
    const handleUpdate = () => refreshProjects();
    window.addEventListener('sm_live_projects_updated', handleUpdate);
    window.addEventListener('storage', handleUpdate);
    return () => {
      window.removeEventListener('sm_live_projects_updated', handleUpdate);
      window.removeEventListener('storage', handleUpdate);
    };
  }, []);

  // Merge store projects and global live projects so everything is captured seamlessly
  const combinedProjects = useMemo(() => {
    const map = new Map<string, LiveProjectRecord>();

    // 1. Seed with global db live projects
    liveProjects.forEach((lp) => {
      map.set(lp.id, lp);
    });

    // 2. Incorporate current store projects (and capture any made live)
    projects.forEach((proj) => {
      const projModels = allModels.filter((m: any) => m.projectId === proj.id || m.pid === proj.id);
      const isLive = Boolean(
        proj.published ||
        proj.status === 'published' ||
        proj.publicUrl ||
        (proj.models && proj.models.some((m: any) => m.status === 'published'))
      );
      const existing = map.get(proj.id);

      const ownerUsername =
        proj.ownerUsername ||
        existing?.ownerUsername ||
        currentUser?.username ||
        currentUser?.email?.split('@')[0] ||
        'client';

      const publicUrl =
        proj.publicUrl ||
        existing?.publicUrl ||
        (isLive ? `/${ownerUsername}/${proj.projectSlug || proj.name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}` : '');

      map.set(proj.id, {
        id: proj.id,
        name: proj.name,
        desc: proj.desc || existing?.desc || '',
        category: proj.cat || existing?.category || 'Eyewear',
        ownerUsername,
        ownerName:
          existing?.ownerName ||
          (currentUser?.username === ownerUsername
            ? `${currentUser?.firstName || ''} ${currentUser?.lastName || ''}`.trim()
            : (ownerUsername === 'client' ? 'Sasikumar Raman (userclient)' : ownerUsername)),
        ownerEmail: existing?.ownerEmail || (currentUser?.username === ownerUsername ? currentUser?.email : `${ownerUsername}@supermajor.io`),
        ownerRole: existing?.ownerRole || (currentUser?.username === ownerUsername ? currentUser?.roleType : 'USER'),
        status: isLive ? 'Live' : (existing?.status || 'Draft'),
        publicUrl,
        modelsCount: projModels.length > 0 ? projModels.length : (existing?.modelsCount || 1),
        trianglesBudget: (budgets && budgets[proj.cat || 'Eyewear']) || existing?.trianglesBudget || 60000,
        publishedAt: proj.publishedAt || existing?.publishedAt || (isLive ? (proj.created || new Date().toISOString()) : undefined),
        updatedAt: proj.updatedAt || existing?.updatedAt || new Date().toISOString(),
        version: proj.publishedVersion || existing?.version || 'v1.0.0',
      });
    });

    return Array.from(map.values());
  }, [liveProjects, projects, allModels, budgets, currentUser]);

  // Filtered project list
  const filteredProjects = useMemo(() => {
    return combinedProjects.filter((item) => {
      // Search matches project name, username, description, or publicUrl
      const q = search.toLowerCase().trim();
      const isClientMatch =
        (q.includes('userclient') || q.includes('client')) &&
        (item.ownerUsername === 'client' ||
         (item.ownerEmail && item.ownerEmail.toLowerCase().includes('client')) ||
         (item.ownerName && item.ownerName.toLowerCase().includes('client')));

      const matchSearch =
        !q ||
        item.name.toLowerCase().includes(q) ||
        item.ownerUsername.toLowerCase().includes(q) ||
        (item.ownerName && item.ownerName.toLowerCase().includes(q)) ||
        (item.desc && item.desc.toLowerCase().includes(q)) ||
        item.publicUrl.toLowerCase().includes(q) ||
        isClientMatch;

      // Status filter
      const matchStatus =
        statusFilter === 'ALL' ||
        (statusFilter === 'LIVE' && item.status === 'Live') ||
        (statusFilter === 'DRAFT' && item.status === 'Draft');

      // Category filter
      const matchCategory = categoryFilter === 'ALL' || item.category.toLowerCase() === categoryFilter.toLowerCase();

      return matchSearch && matchStatus && matchCategory;
    });
  }, [combinedProjects, search, statusFilter, categoryFilter]);

  // Unique categories for filter dropdown
  const categories = useMemo(() => {
    const set = new Set<string>();
    combinedProjects.forEach((p) => {
      if (p.category) set.add(p.category);
    });
    return Array.from(set);
  }, [combinedProjects]);

  const liveCount = combinedProjects.filter((p) => p.status === 'Live').length;
  const totalAssetsCount = combinedProjects.reduce((acc, p) => acc + (p.modelsCount || 0), 0);
  const creatorsCount = new Set(combinedProjects.map((p) => p.ownerUsername)).size;

  const handleCopyLink = async (url: string, id: string, e?: React.MouseEvent) => {
    if (e) {
      e.preventDefault();
      e.stopPropagation();
    }
    const fullUrl = getFullDisplayUrl(url);
    await copyToClipboard(fullUrl);
    setCopiedId(id);
    showToast('Live project URL copied to clipboard');
    setTimeout(() => {
      setCopiedId(null);
    }, 2000);
  };

  const getFullDisplayUrl = (url: string) => {
    if (!url) return '';
    if (url.startsWith('http://') || url.startsWith('https://')) {
      try {
        const parsed = new URL(url);
        return `${window.location.origin}${parsed.pathname}${parsed.search}`;
      } catch {}
    }
    return `${window.location.origin}${url.startsWith('/') ? '' : '/'}${url}`;
  };

  return (
    <div className="admin-content-scroll">
      {/* Header */}
      <div className="phead" style={{ marginBottom: '20px' }}>
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '4px' }}>
            <span className="chip" style={{ background: 'var(--purple-bg)', color: 'var(--purple)', fontWeight: 600, fontSize: '11px' }}>
              3D ASSET GOVERNANCE
            </span>
            <span className="chip live">{liveCount} Live Published</span>
          </div>
          <h1>Workspace 3D Projects</h1>
          <div className="sub">
            All 3D projects made live with URL links across creators, admins, and workspace teams
          </div>
        </div>
        <div className="sp" />
      </div>

      {/* KPI Metric Tiles */}
      <div className="tiles" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', marginBottom: '20px' }}>
        <div className="tile">
          <div className="ti" style={{ background: 'var(--blue-bg)', color: 'var(--blue)' }}>
            <FolderIcon size={16} />
          </div>
          <div className="k">Total Projects</div>
          <div className="v">{combinedProjects.length}</div>
          <div className="m">Workspace collections</div>
        </div>

        <div className="tile">
          <div className="ti" style={{ background: 'var(--moss-bg)', color: 'var(--moss)' }}>
            <LinkIcon size={16} />
          </div>
          <div className="k">Live With URL Link</div>
          <div className="v">{liveCount}</div>
          <div className="m">Accessible via public link</div>
        </div>

        <div className="tile">
          <div className="ti" style={{ background: 'var(--ochre-bg)', color: 'var(--ochre)' }}>
            <BoxIcon size={16} />
          </div>
          <div className="k">Interactive 3D Assets</div>
          <div className="v">{totalAssetsCount}</div>
          <div className="m">Configured GLTF models</div>
        </div>

        <div className="tile">
          <div className="ti" style={{ background: 'var(--purple-bg)', color: 'var(--purple)' }}>
            <CheckCircleIcon size={16} />
          </div>
          <div className="k">Contributing Creators</div>
          <div className="v">{creatorsCount}</div>
          <div className="m">Team member accounts</div>
        </div>
      </div>

      {/* Control Bar */}
      <div className="card" style={{ padding: '16px', marginBottom: '16px' }}>
        <div style={{ display: 'flex', gap: '12px', flexWrap: 'wrap', alignItems: 'center' }}>
          {/* Search Input */}
          <div style={{ position: 'relative', flex: 1, minWidth: '260px' }}>
            <SearchIcon
              size={14}
              style={{
                position: 'absolute',
                left: '12px',
                top: '50%',
                transform: 'translateY(-50%)',
                color: 'var(--ink-3)',
              }}
            />
            <input
              type="search"
              placeholder="Search by project name, creator username, or live URL link…"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              style={{
                width: '100%',
                height: '36px',
                paddingLeft: '34px',
                paddingRight: '12px',
                border: '1px solid var(--line-2)',
                borderRadius: 'var(--r-sm)',
                background: 'var(--paper)',
                color: 'var(--ink)',
                fontSize: '13px',
              }}
            />
          </div>

          {/* Status Filter */}
          <div style={{ position: 'relative', display: 'inline-flex', alignItems: 'center' }}>
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as any)}
              title="Filter by status"
              style={{
                height: '36px',
                paddingLeft: '12px',
                paddingRight: '30px',
                border: '1px solid var(--line-2)',
                borderRadius: 'var(--r-sm)',
                background: 'var(--paper)',
                color: 'var(--ink)',
                fontSize: '13px',
                fontWeight: 500,
                cursor: 'pointer',
                appearance: 'none',
                WebkitAppearance: 'none',
                outline: 'none',
              }}
            >
              <option value="ALL">All Status</option>
              <option value="LIVE">Live</option>
              <option value="DRAFT">Draft</option>
            </select>
            <ChevronDownIcon
              size={12}
              style={{
                position: 'absolute',
                right: '10px',
                pointerEvents: 'none',
                color: 'var(--ink-2)',
              }}
            />
          </div>

          {/* Category Filter */}
          <div style={{ position: 'relative', display: 'inline-flex', alignItems: 'center' }}>
            <select
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
              title="Filter by category"
              style={{
                height: '36px',
                paddingLeft: '12px',
                paddingRight: '30px',
                border: '1px solid var(--line-2)',
                borderRadius: 'var(--r-sm)',
                background: 'var(--paper)',
                color: 'var(--ink)',
                fontSize: '13px',
                fontWeight: 500,
                cursor: 'pointer',
                appearance: 'none',
                WebkitAppearance: 'none',
                outline: 'none',
              }}
            >
              <option value="ALL">All Categories</option>
              {categories.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>
            <ChevronDownIcon
              size={12}
              style={{
                position: 'absolute',
                right: '10px',
                pointerEvents: 'none',
                color: 'var(--ink-2)',
              }}
            />
          </div>

          {/* View Toggle */}
          <div style={{ display: 'flex', border: '1px solid var(--line-2)', borderRadius: 'var(--r-sm)', overflow: 'hidden' }}>
            <button
              type="button"
              className={`btn btn-gh ${viewMode === 'table' ? 'active' : ''}`}
              style={{
                height: '34px',
                padding: '0 12px',
                fontSize: '12px',
                borderRadius: 0,
                background: viewMode === 'table' ? 'var(--sunken)' : 'transparent',
                fontWeight: viewMode === 'table' ? 600 : 400,
              }}
              onClick={() => setViewMode('table')}
            >
              <TableIcon size={13} />
            </button>
            <button
              type="button"
              className={`btn btn-gh ${viewMode === 'cards' ? 'active' : ''}`}
              style={{
                height: '34px',
                padding: '0 12px',
                fontSize: '12px',
                borderRadius: 0,
                background: viewMode === 'cards' ? 'var(--sunken)' : 'transparent',
                fontWeight: viewMode === 'cards' ? 600 : 400,
              }}
              onClick={() => setViewMode('cards')}
            >
              <GridIcon size={13} />
            </button>
          </div>
        </div>
      </div>

      {/* Main Content Area */}
      {viewMode === 'table' ? (
        <div className="card" style={{ padding: 0, overflow: 'hidden' }}>
          <div className="table-responsive">
            <table className="data-table">
              <thead>
                <tr>
                  <th style={{ minWidth: '220px' }}>Project</th>
                  <th style={{ minWidth: '180px' }}>Username / Creator</th>
                  <th style={{ minWidth: '110px' }}>Status</th>
                  <th style={{ minWidth: '320px' }}>Live URL Link</th>
                  <th style={{ minWidth: '140px' }}>Category &amp; Assets</th>
                  <th style={{ minWidth: '130px' }}>Published / Date</th>
                  <th style={{ minWidth: '140px', textAlign: 'right' }}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {filteredProjects.length === 0 ? (
                  <tr>
                    <td colSpan={7} style={{ textAlign: 'center', padding: '40px 20px', color: 'var(--ink-3)' }}>
                      <BoxIcon size={28} style={{ opacity: 0.3, marginBottom: '8px' }} />
                      <div style={{ fontSize: '14px', fontWeight: 500 }}>No projects found matching your criteria</div>
                      <div style={{ fontSize: '12px', marginTop: '4px' }}>Try adjusting your search query or filters.</div>
                    </td>
                  </tr>
                ) : (
                  filteredProjects.map((proj) => {
                    const isLive = proj.status === 'Live' && Boolean(proj.publicUrl);
                    const initials = proj.ownerUsername.slice(0, 2).toUpperCase();
                    const fullUrl = isLive ? getFullDisplayUrl(proj.publicUrl) : '';

                    return (
                      <tr key={proj.id}>
                        {/* Project Name & Description */}
                        <td>
                          <div style={{ display: 'flex', alignItems: 'flex-start', gap: '10px' }}>
                            <div
                              style={{
                                width: '32px',
                                height: '32px',
                                borderRadius: '6px',
                                background: 'var(--sunken)',
                                display: 'grid',
                                placeItems: 'center',
                                color: 'var(--ink)',
                                flexShrink: 0,
                                marginTop: '2px',
                              }}
                            >
                              <FolderIcon size={16} />
                            </div>
                            <div style={{ minWidth: 0 }}>
                              <div style={{ fontWeight: 600, fontSize: '13px', color: 'var(--ink)' }}>
                                {proj.name}
                              </div>
                              {proj.desc && (
                                <div
                                  style={{
                                    fontSize: '11.5px',
                                    color: 'var(--ink-3)',
                                    whiteSpace: 'nowrap',
                                    overflow: 'hidden',
                                    textOverflow: 'ellipsis',
                                    maxWidth: '260px',
                                    marginTop: '2px',
                                  }}
                                  title={proj.desc}
                                >
                                  {proj.desc}
                                </div>
                              )}
                            </div>
                          </div>
                        </td>

                        {/* Username & Creator */}
                        <td>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                            <div
                              style={{
                                width: '26px',
                                height: '26px',
                                borderRadius: '50%',
                                background: 'var(--ink)',
                                color: '#fff',
                                display: 'grid',
                                placeItems: 'center',
                                fontSize: '10.5px',
                                fontWeight: 600,
                                flexShrink: 0,
                              }}
                            >
                              {initials}
                            </div>
                            <div>
                              <div style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                                <span
                                  className="mono"
                                  style={{
                                    fontSize: '12px',
                                    fontWeight: 600,
                                    background: 'var(--sunken)',
                                    padding: '1px 6px',
                                    borderRadius: '4px',
                                    color: 'var(--ink)',
                                  }}
                                >
                                  @{proj.ownerUsername}
                                </span>
                              </div>
                              {proj.ownerName && proj.ownerName !== proj.ownerUsername && (
                                <div style={{ fontSize: '11px', color: 'var(--ink-3)', marginTop: '2px' }}>
                                  {proj.ownerName}
                                </div>
                              )}
                            </div>
                          </div>
                        </td>

                        {/* Status */}
                        <td>
                          {isLive ? (
                            <span
                              className="chip"
                              style={{
                                background: 'rgba(39, 174, 96, 0.12)',
                                color: '#27ae60',
                                border: '1px solid rgba(39, 174, 96, 0.25)',
                                fontWeight: 600,
                                fontSize: '11px',
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: '5px',
                              }}
                            >
                              <span
                                style={{
                                  width: '6px',
                                  height: '6px',
                                  borderRadius: '50%',
                                  background: '#27ae60',
                                  display: 'inline-block',
                                }}
                              />
                              Live
                            </span>
                          ) : (
                            <span
                              className="chip"
                              style={{
                                background: 'var(--sunken)',
                                color: 'var(--ink-3)',
                                fontSize: '11px',
                              }}
                            >
                              Draft
                            </span>
                          )}
                        </td>

                        {/* Live URL Link */}
                        <td>
                          {isLive ? (
                            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                              <a
                                href={fullUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                title={`Open live URL: ${fullUrl}`}
                                style={{
                                  display: 'inline-flex',
                                  alignItems: 'center',
                                  gap: '6px',
                                  fontSize: '12px',
                                  color: 'var(--blue)',
                                  textDecoration: 'none',
                                  maxWidth: '240px',
                                  whiteSpace: 'nowrap',
                                  overflow: 'hidden',
                                  textOverflow: 'ellipsis',
                                  background: 'rgba(44, 85, 232, 0.06)',
                                  padding: '4px 8px',
                                  borderRadius: '4px',
                                  border: '1px solid rgba(44, 85, 232, 0.15)',
                                }}
                              >
                                <LinkIcon size={12} style={{ flexShrink: 0 }} />
                                <span className="mono" style={{ overflow: 'hidden', textOverflow: 'ellipsis' }}>
                                  {proj.publicUrl}
                                </span>
                                <ExternalLinkIcon size={11} style={{ flexShrink: 0, opacity: 0.7 }} />
                              </a>

                              <button
                                type="button"
                                className="btn btn-gh"
                                title="Copy live URL link"
                                style={{
                                  width: '28px',
                                  height: '28px',
                                  padding: 0,
                                  display: 'grid',
                                  placeItems: 'center',
                                  borderRadius: 'var(--r-sm)',
                                  border: '1px solid var(--line-2)',
                                  color: copiedId === proj.id ? 'var(--green, #27ae60)' : 'var(--ink-2)',
                                }}
                                onClick={(e) => handleCopyLink(proj.publicUrl, proj.id, e)}
                              >
                                <CopyIcon size={13} />
                              </button>
                            </div>
                          ) : (
                            <span style={{ fontSize: '12px', color: 'var(--ink-3)', fontStyle: 'italic' }}>
                              Not published live yet
                            </span>
                          )}
                        </td>

                        {/* Category & Assets */}
                        <td>
                          <div style={{ fontSize: '12px', fontWeight: 500, color: 'var(--ink)' }}>
                            {proj.category}
                          </div>
                          <div style={{ fontSize: '11px', color: 'var(--ink-3)', marginTop: '2px' }}>
                            {proj.modelsCount} {proj.modelsCount === 1 ? 'model' : 'models'} &bull;{' '}
                            {(proj.trianglesBudget || 60000).toLocaleString()} tris
                          </div>
                        </td>

                        {/* Date */}
                        <td>
                          <div style={{ fontSize: '12px', color: 'var(--ink)' }}>
                            {proj.publishedAt
                              ? new Date(proj.publishedAt).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' })
                              : '—'}
                          </div>
                          {proj.version && (
                            <div className="mono" style={{ fontSize: '10.5px', color: 'var(--ink-3)', marginTop: '2px' }}>
                              {proj.version}
                            </div>
                          )}
                        </td>

                        {/* Actions */}
                        <td style={{ textAlign: 'right' }}>
                          <div style={{ display: 'inline-flex', gap: '6px', alignItems: 'center' }}>
                            {isLive && (
                              <a
                                href={fullUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="btn btn-sec"
                                style={{ height: '28px', fontSize: '11px', padding: '0 8px', gap: '4px' }}
                                title="Open live published link"
                              >
                                <ExternalLinkIcon size={12} />
                                <span>Live</span>
                              </a>
                            )}
                            <Link
                              to={`/projects?projectId=${encodeURIComponent(proj.id)}`}
                              className="btn btn-sec"
                              style={{ height: '28px', fontSize: '11px', padding: '0 8px', gap: '4px' }}
                              title="Open in 3D Studio"
                            >
                              <BoxIcon size={12} />
                              <span>Studio</span>
                            </Link>
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        /* Cards View */
        <div className="grid g3" style={{ gap: '16px' }}>
          {filteredProjects.map((proj) => {
            const isLive = proj.status === 'Live' && Boolean(proj.publicUrl);
            const fullUrl = isLive ? getFullDisplayUrl(proj.publicUrl) : '';
            const budgetNum = proj.trianglesBudget || 60000;

            return (
              <div key={proj.id} className="card" style={{ padding: '20px', display: 'flex', flexDirection: 'column' }}>
                <div style={{ display: 'flex', alignItems: 'flex-start', gap: '10px', marginBottom: '12px' }}>
                  <div
                    style={{
                      width: '36px',
                      height: '36px',
                      borderRadius: '8px',
                      background: 'var(--sunken)',
                      display: 'grid',
                      placeItems: 'center',
                      color: 'var(--ink)',
                      flexShrink: 0,
                    }}
                  >
                    <FolderIcon size={18} />
                  </div>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '6px' }}>
                      <h3
                        style={{
                          fontSize: '15px',
                          fontWeight: 600,
                          overflow: 'hidden',
                          textOverflow: 'ellipsis',
                          whiteSpace: 'nowrap',
                        }}
                      >
                        {proj.name}
                      </h3>
                      {isLive ? (
                        <span
                          className="chip"
                          style={{
                            background: 'rgba(39, 174, 96, 0.12)',
                            color: '#27ae60',
                            border: '1px solid rgba(39, 174, 96, 0.25)',
                            fontSize: '10.5px',
                            fontWeight: 600,
                            padding: '2px 6px',
                          }}
                        >
                          Live
                        </span>
                      ) : (
                        <span className="chip" style={{ fontSize: '10.5px' }}>
                          Draft
                        </span>
                      )}
                    </div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '6px', marginTop: '4px' }}>
                      <span className="mono" style={{ fontSize: '11px', fontWeight: 600, color: 'var(--ink)' }}>
                        @{proj.ownerUsername}
                      </span>
                      <span style={{ fontSize: '11px', color: 'var(--ink-3)' }}>&bull; {proj.category}</span>
                    </div>
                  </div>
                </div>

                <p style={{ fontSize: '12px', color: 'var(--ink-2)', marginBottom: '14px', lineHeight: 1.5, flex: 1 }}>
                  {proj.desc || `${proj.modelsCount} interactive 3D assets configured within ${budgetNum.toLocaleString()} tris budget.`}
                </p>

                {/* Live URL Link container on card */}
                {isLive ? (
                  <div
                    style={{
                      background: 'var(--sunken)',
                      padding: '8px 10px',
                      borderRadius: 'var(--r-sm)',
                      marginBottom: '14px',
                      border: '1px solid var(--line-2)',
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '6px' }}>
                      <a
                        href={fullUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        style={{
                          fontSize: '11.5px',
                          color: 'var(--blue)',
                          textDecoration: 'none',
                          overflow: 'hidden',
                          textOverflow: 'ellipsis',
                          whiteSpace: 'nowrap',
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '5px',
                        }}
                      >
                        <LinkIcon size={12} style={{ flexShrink: 0 }} />
                        <span className="mono" style={{ overflow: 'hidden', textOverflow: 'ellipsis' }}>
                          {proj.publicUrl}
                        </span>
                      </a>

                      <button
                        type="button"
                        className="btn btn-gh"
                        title="Copy live URL link"
                        style={{
                          padding: '2px 4px',
                          height: 'auto',
                          fontSize: '11px',
                          color: copiedId === proj.id ? 'var(--green, #27ae60)' : 'var(--ink-2)',
                        }}
                        onClick={(e) => handleCopyLink(proj.publicUrl, proj.id, e)}
                      >
                        <CopyIcon size={12} />
                      </button>
                    </div>
                  </div>
                ) : (
                  <div
                    style={{
                      padding: '8px 10px',
                      borderRadius: 'var(--r-sm)',
                      marginBottom: '14px',
                      fontSize: '11.5px',
                      color: 'var(--ink-3)',
                      background: 'var(--sunken)',
                      fontStyle: 'italic',
                    }}
                  >
                    No live URL link yet &bull; Publish in 3D Studio
                  </div>
                )}

                <div style={{ display: 'flex', gap: '8px' }}>
                  {isLive && (
                    <a
                      href={fullUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="btn btn-sec"
                      style={{ flex: 1, fontSize: '12px', justifyContent: 'center', gap: '6px' }}
                    >
                      <ExternalLinkIcon size={13} />
                      <span>View Live</span>
                    </a>
                  )}
                  <Link
                    to={`/projects?projectId=${encodeURIComponent(proj.id)}`}
                    className="btn btn-pri"
                    style={{ flex: 1, fontSize: '12px', justifyContent: 'center', gap: '6px' }}
                  >
                    <BoxIcon size={13} />
                    <span>Open Studio</span>
                  </Link>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
