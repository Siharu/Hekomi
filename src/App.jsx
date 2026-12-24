import React, { Suspense, lazy } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AppProvider, useApp } from './lib/library.jsx';
import Layout from './components/Layout.jsx';
import HekomiChan from './components/hekomi-chan/HekomiChan.jsx';
import HomePage from './pages/HomePage.jsx';

const DiscoverPage = lazy(() => import('./pages/DiscoverPage.jsx'));
const TitleDetailPage = lazy(() => import('./pages/TitleDetailPage.jsx'));
const CalendarPage = lazy(() => import('./pages/CalendarPage.jsx'));
const LibraryPage = lazy(() => import('./pages/LibraryPage.jsx'));
const ProfilePage = lazy(() => import('./pages/ProfilePage.jsx'));
const ReaderPage = lazy(() => import('./pages/ReaderPage.jsx'));
const MoodPickerModal = lazy(() => import('./components/MoodPickerModal.jsx'));

function RouteFallback() {
  return (
    <div style={{ padding: '16px 0' }}>
      <div className="skeleton" style={{ height: 220, marginBottom: 20, borderRadius: 18 }} />
      <div className="poster-grid">
        {Array.from({ length: 6 }).map((_, i) => (
          <div key={i} className="skeleton" style={{ aspectRatio: '2 / 3', borderRadius: 12 }} />
        ))}
      </div>
    </div>
  );
}

function AppShell() {
  const { moodModalOpen, setMoodModalOpen } = useApp();

  return (
    <BrowserRouter>
      <Layout>
        <Suspense fallback={<RouteFallback />}>
          <Routes>
            <Route path="/" element={<HomePage />} />
            <Route path="/discover" element={<DiscoverPage />} />
            <Route path="/catalog/:catalogKind" element={<DiscoverPage />} />
            <Route path="/genres/:catalogKind/:genreSlug" element={<DiscoverPage />} />
            <Route path="/season/:seasonYear" element={<DiscoverPage />} />
            <Route path="/genre/:genreSlug" element={<DiscoverPage />} />
            <Route path="/calendar" element={<CalendarPage />} />
            <Route path="/library" element={<LibraryPage initialTab="anime" />} />
            <Route path="/profile" element={<ProfilePage />} />
            {/* Legacy URL compatibility routes */}
            <Route path="/anime" element={<LibraryPage initialTab="anime" />} />
            <Route path="/manga" element={<LibraryPage initialTab="manga" />} />
            <Route path="/anime/:idSlug" element={<TitleDetailPage mediaType="anime" />} />
            <Route path="/series/anime/:idSlug" element={<TitleDetailPage mediaType="anime" />} />
            <Route path="/manga/:id" element={<TitleDetailPage mediaType="manga" />} />
            <Route path="/series/manga/:id" element={<TitleDetailPage mediaType="manga" />} />
            <Route path="/read/:mangaId/:chapterId" element={<ReaderPage />} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </Suspense>
      </Layout>
      <HekomiChan />
      {moodModalOpen && (
        <Suspense fallback={null}>
          <MoodPickerModal onClose={() => setMoodModalOpen(false)} />
        </Suspense>
      )}
    </BrowserRouter>
  );
}

export default function App() {
  return (
    <AppProvider>
      <AppShell />
    </AppProvider>
  );
}
