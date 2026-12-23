import React from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AppProvider } from './lib/library.jsx';
import Layout from './components/Layout.jsx';
import HekomiChan from './components/hekomi-chan/HekomiChan.jsx';
import HomePage from './pages/HomePage.jsx';
import DiscoverPage from './pages/DiscoverPage.jsx';
import TitleDetailPage from './pages/TitleDetailPage.jsx';
import CalendarPage from './pages/CalendarPage.jsx';
import LibraryPage from './pages/LibraryPage.jsx';
import ReaderPage from './pages/ReaderPage.jsx';

export default function App() {
  return (
    <AppProvider>
      <BrowserRouter>
        <Layout>
          <Routes>
            <Route path="/" element={<HomePage />} />
            <Route path="/discover" element={<DiscoverPage />} />
            <Route path="/season/:seasonYear" element={<DiscoverPage />} />
            <Route path="/genre/:genreSlug" element={<DiscoverPage />} />
            <Route path="/calendar" element={<CalendarPage />} />
            <Route path="/library" element={<LibraryPage initialTab="anime" />} />
            {/* Legacy URL compatibility routes */}
            <Route path="/anime" element={<LibraryPage initialTab="anime" />} />
            <Route path="/manga" element={<LibraryPage initialTab="manga" />} />
            <Route path="/profile" element={<LibraryPage initialTab="anime" />} />
            <Route path="/anime/:idSlug" element={<TitleDetailPage mediaType="anime" />} />
            <Route path="/series/anime/:idSlug" element={<TitleDetailPage mediaType="anime" />} />
            <Route path="/manga/:id" element={<TitleDetailPage mediaType="manga" />} />
            <Route path="/read/:mangaId/:chapterId" element={<ReaderPage />} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </Layout>
        <HekomiChan />
      </BrowserRouter>
    </AppProvider>
  );
}
