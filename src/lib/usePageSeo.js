import { useEffect } from 'react';

function setMeta(attr, key, content) {
  if (!content) return;
  let el = document.querySelector(`meta[${attr}="${key}"]`);
  if (!el) {
    el = document.createElement('meta');
    el.setAttribute(attr, key);
    document.head.appendChild(el);
  }
  el.setAttribute('content', content);
}

function setCanonical(href) {
  if (!href) return;
  let el = document.querySelector('link[rel="canonical"]');
  if (!el) {
    el = document.createElement('link');
    el.setAttribute('rel', 'canonical');
    document.head.appendChild(el);
  }
  el.setAttribute('href', href);
}

/**
 * Keeps document.title, meta description, robots, OpenGraph title/description,
 * and canonical URL synchronized during client-side React Router navigation.
 */
export function usePageSeo({ title, description, canonicalPath, robots } = {}) {
  useEffect(() => {
    if (title) {
      document.title = title;
      setMeta('property', 'og:title', title);
      setMeta('name', 'twitter:title', title);
    }
    if (description) {
      setMeta('name', 'description', description);
      setMeta('property', 'og:description', description);
      setMeta('name', 'twitter:description', description);
    }
    if (robots) {
      setMeta('name', 'robots', robots);
    }
    if (canonicalPath && typeof window !== 'undefined') {
      const full = `${window.location.origin}${canonicalPath}`;
      setCanonical(full);
      setMeta('property', 'og:url', full);
    }
  }, [title, description, canonicalPath, robots]);
}
