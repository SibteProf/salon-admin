import React from 'react';

import type { AuditLogRow, BookingRow, BusinessDocumentRow, ProfileRow, PromotionalBannerRow, ReviewRow, SalonReportRow, SalonRow } from '../../salon-spotter/src/lib/database.types';
import { isAdminSupabaseConfigured, supabase } from './supabase';

type AdminData = {
  profiles: ProfileRow[];
  salons: SalonRow[];
  documents: BusinessDocumentRow[];
  bookings: BookingRow[];
  reviews: ReviewRow[];
  reports: SalonReportRow[];
  banners: PromotionalBannerRow[];
  auditLogs: AuditLogRow[];
};

const emptyData: AdminData = {
  profiles: [],
  salons: [],
  documents: [],
  bookings: [],
  reviews: [],
  reports: [],
  banners: [],
  auditLogs: [],
};

function stat(label: string, value: number | string) {
  return (
    <article className="stat">
      <span>{label}</span>
      <strong>{value}</strong>
    </article>
  );
}

export default function App() {
  const [email, setEmail] = React.useState('admin@example.com');
  const [password, setPassword] = React.useState('Password123!');
  const [data, setData] = React.useState<AdminData>(emptyData);
  const [error, setError] = React.useState<string | null>(null);
  const [loading, setLoading] = React.useState(false);

  const loadData = React.useCallback(async () => {
    if (!isAdminSupabaseConfigured) return;
    setLoading(true);
    setError(null);
    try {
      const [profiles, salons, documents, bookings, reviews, reports, banners, auditLogs] = await Promise.all([
        supabase.from('profiles').select('*').order('created_at', { ascending: false }),
        supabase.from('salons').select('*').order('created_at', { ascending: false }),
        supabase.from('business_documents').select('*').order('uploaded_at', { ascending: false }),
        supabase.from('bookings').select('*').order('booking_date', { ascending: false }),
        supabase.from('reviews').select('*').order('created_at', { ascending: false }),
        supabase.from('salon_reports').select('*').order('created_at', { ascending: false }),
        supabase.from('promotional_banners').select('*').order('starts_at', { ascending: false }),
        supabase.from('audit_logs').select('*').order('created_at', { ascending: false }).limit(50),
      ]);

      const firstError = [profiles.error, salons.error, documents.error, bookings.error, reviews.error, reports.error, banners.error, auditLogs.error].find(Boolean);
      if (firstError) throw firstError;

      setData({
        profiles: profiles.data ?? [],
        salons: salons.data ?? [],
        documents: documents.data ?? [],
        bookings: bookings.data ?? [],
        reviews: reviews.data ?? [],
        reports: reports.data ?? [],
        banners: banners.data ?? [],
        auditLogs: auditLogs.data ?? [],
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load admin data.');
    } finally {
      setLoading(false);
    }
  }, []);

  React.useEffect(() => {
    loadData();
  }, [loadData]);

  const signIn = async () => {
    setError(null);
    const { error: signInError } = await supabase.auth.signInWithPassword({ email, password });
    if (signInError) {
      setError(signInError.message);
      return;
    }
    await loadData();
  };

  const approveSalon = async (salonId: string, status: 'approved' | 'rejected') => {
    const { error: rpcError } = await supabase.rpc('approve_or_reject_salon', {
      p_salon_id: salonId,
      p_status: status,
      p_reason: status === 'rejected' ? 'Business license or profile details need review.' : null,
    });
    if (rpcError) setError(rpcError.message);
    await loadData();
  };

  const removeReview = async (reviewId: string) => {
    const { error: rpcError } = await supabase.rpc('admin_remove_review', {
      p_review_id: reviewId,
      p_reason: 'Removed by admin moderation.',
    });
    if (rpcError) setError(rpcError.message);
    await loadData();
  };

  const updateUserStatus = async (userId: string, status: 'active' | 'suspended') => {
    const { error: updateError } = await supabase.from('profiles').update({ status }).eq('id', userId);
    if (updateError) setError(updateError.message);
    await loadData();
  };

  const updateReportStatus = async (reportId: string, status: 'resolved' | 'rejected') => {
    const { error: updateError } = await supabase
      .from('salon_reports')
      .update({ status, admin_notes: status === 'resolved' ? 'Resolved by admin.' : 'Rejected by admin.' })
      .eq('id', reportId);
    if (updateError) setError(updateError.message);
    await loadData();
  };

  const toggleFeatured = async (salon: SalonRow) => {
    const { error: updateError } = await supabase.from('salons').update({ is_featured: !salon.is_featured }).eq('id', salon.id);
    if (updateError) setError(updateError.message);
    await loadData();
  };

  const toggleBanner = async (banner: PromotionalBannerRow) => {
    const { error: updateError } = await supabase.from('promotional_banners').update({ is_active: !banner.is_active }).eq('id', banner.id);
    if (updateError) setError(updateError.message);
    await loadData();
  };

  return (
    <main>
      <header className="topbar">
        <div>
          <p className="eyebrow">LuxeSalon Admin</p>
          <h1>Operations dashboard</h1>
          <p>Approve salons, moderate reviews, resolve reports, manage banners, and inspect audit trails.</p>
        </div>
        <section className="login">
          <input value={email} onChange={(event) => setEmail(event.target.value)} placeholder="admin@example.com" />
          <input value={password} onChange={(event) => setPassword(event.target.value)} placeholder="Password" type="password" />
          <button onClick={signIn}>Sign in</button>
        </section>
      </header>

      {!isAdminSupabaseConfigured ? <div className="notice">Configure VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY to load live admin data.</div> : null}
      {error ? <div className="error">{error}</div> : null}
      {loading ? <div className="notice">Loading admin data...</div> : null}

      <section className="stats">
        {stat('Total users', data.profiles.length)}
        {stat('Total salons', data.salons.length)}
        {stat('Pending salons', data.salons.filter((salon) => salon.status === 'pending').length)}
        {stat('Total bookings', data.bookings.length)}
        {stat('Completed', data.bookings.filter((booking) => booking.status === 'completed').length)}
        {stat('Reports', data.reports.length)}
      </section>

      <section className="grid">
        <Panel title="Salon approvals">
          {data.salons.map((salon) => (
            <div className="row" key={salon.id}>
              <div>
                <strong>{salon.name}</strong>
                <span>{salon.city} - {salon.status} - {salon.is_featured ? 'featured' : 'standard'}</span>
              </div>
              <div className="actions">
                <button onClick={() => approveSalon(salon.id, 'approved')}>Approve</button>
                <button className="danger" onClick={() => approveSalon(salon.id, 'rejected')}>Reject</button>
                <button onClick={() => toggleFeatured(salon)}>{salon.is_featured ? 'Unfeature' : 'Feature'}</button>
              </div>
            </div>
          ))}
        </Panel>

        <Panel title="Users">
          {data.profiles.map((profile) => (
            <div className="row" key={profile.id}>
              <div>
                <strong>{profile.full_name || profile.id}</strong>
                <span>{profile.role} - {profile.status}</span>
              </div>
              <div className="actions">
                <button onClick={() => updateUserStatus(profile.id, 'active')}>Activate</button>
                <button className="danger" onClick={() => updateUserStatus(profile.id, 'suspended')}>Suspend</button>
              </div>
            </div>
          ))}
        </Panel>

        <Panel title="Business licenses">
          {data.documents.map((document) => (
            <div className="row" key={document.id}>
              <div>
                <strong>{document.document_type}</strong>
                <span>{document.status} - {document.file_url}</span>
              </div>
            </div>
          ))}
        </Panel>

        <Panel title="Reviews">
          {data.reviews.map((review) => (
            <div className="row" key={review.id}>
              <div>
                <strong>{review.rating} stars</strong>
                <span>{review.status} - {review.comment ?? 'No comment'}</span>
              </div>
              <button className="danger" onClick={() => removeReview(review.id)}>Remove</button>
            </div>
          ))}
        </Panel>

        <Panel title="Reports">
          {data.reports.map((report) => (
            <div className="row" key={report.id}>
              <div>
                <strong>{report.report_type}</strong>
                <span>{report.status} - {report.description}</span>
              </div>
              <div className="actions">
                <button onClick={() => updateReportStatus(report.id, 'resolved')}>Resolve</button>
                <button className="danger" onClick={() => updateReportStatus(report.id, 'rejected')}>Reject</button>
              </div>
            </div>
          ))}
        </Panel>

        <Panel title="Featured banners">
          {data.banners.map((banner) => (
            <div className="row" key={banner.id}>
              <div>
                <strong>{banner.title}</strong>
                <span>{banner.is_active ? 'Active' : 'Paused'} - {banner.target_url ?? 'No target'}</span>
              </div>
              <button onClick={() => toggleBanner(banner)}>{banner.is_active ? 'Pause' : 'Activate'}</button>
            </div>
          ))}
        </Panel>

        <Panel title="Bookings">
          {data.bookings.map((booking) => (
            <div className="row" key={booking.id}>
              <div>
                <strong>{booking.status}</strong>
                <span>{booking.booking_date} {booking.start_time} - {booking.end_time}</span>
              </div>
            </div>
          ))}
        </Panel>

        <Panel title="Audit log">
          {data.auditLogs.map((log) => (
            <div className="row" key={log.id}>
              <div>
                <strong>{log.action}</strong>
                <span>{log.entity_type} - {new Date(log.created_at).toLocaleString()}</span>
              </div>
            </div>
          ))}
        </Panel>
      </section>
    </main>
  );
}

function Panel({ title, children }: { title: string; children: React.ReactNode }) {
  const hasChildren = React.Children.count(children) > 0;
  
  return (
    <section className="panel">
      <h2>{title}</h2>
      <div className="panelBody">
        {hasChildren ? children : <div className="emptyState">No {title.toLowerCase()} found</div>}
      </div>
    </section>
  );
}
