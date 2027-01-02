import { lazy, Suspense, useState, useEffect, useCallback, useMemo } from 'react';
import { HashRouter, Navigate, Routes, Route, useLocation, useParams } from 'react-router-dom';
import * as authService from './services/authService';
import * as autoSyncService from './services/autoSyncService';
import * as instagramAuth from './services/instagramAuth';
import * as pictureCheckService from './services/pictureCheckService';
import * as starsService from './services/starsService';
import * as storage from './utils/storage';
import ErrorBoundary from './components/common/ErrorBoundary';
import Feedback, { askToConfirm, notify } from './components/common/feedback';
import ScrollKeeper from './components/common/ScrollKeeper';
import LoginPage from './components/LoginPage/LoginPage';
import LoadingPage from './components/LoadingPage/LoadingPage';
import Header from './components/Header/Header';
import CheckInReminder from './components/Header/CheckInReminder';
import CheckOutReminder from './components/Header/CheckOutReminder';
import { HeaderSlotContext } from './components/Header/headerSlot';
import StarManager from './components/StarManager/StarManager';
import * as galleryCache from './components/gallery/galleryCache';
import { SHOW_INSTAGRAM } from './features';

const GOOGLE_CLIENT_ID =
  process.env.REACT_APP_GOOGLE_CLIENT_ID ||
  '567189276629-9tkesauoqldd41mnr5gdeh0t2ii67432.apps.googleusercontent.com';

// The GIS script itself is loaded once by index.html; this only records which
// OAuth client the token requests should use.
authService.configure(GOOGLE_CLIENT_ID);

/**
 * Every page but Home is a separate file, so the first screen has less to
 * download and run. They are fetched once the app is idle (see `preloadPages`),
 * so opening one doesn't wait. A star's page is the videos page plus a little,
 * so those two share a file.
 */
const loadPage = {
  star: () => import(/* webpackChunkName: "videos" */ './components/StarDetails/StarDetails'),
  videos: () => import(/* webpackChunkName: "videos" */ './components/VideosPage/VideosPage'),
  category: () => import(/* webpackChunkName: "category" */ './components/CategoryPage/CategoryPage'),
  updates: () => import(/* webpackChunkName: "updates" */ './components/UpdatesPage/UpdatesPage'),
  youtube: () => import(/* webpackChunkName: "youtube" */ './components/youtube/youtube'),
  instagram: () => import(/* webpackChunkName: "instagram" */ './components/instagram/instagram'),
  gallery: () => import(/* webpackChunkName: "gallery" */ './components/gallery/gallery'),
  stats: () => import(/* webpackChunkName: "stats" */ './components/StatsPage/StatsPage'),
  diagnostics: () =>
    import(/* webpackChunkName: "diagnostics" */ './components/DiagnosticsPage/DiagnosticsPage'),
};
const StarDetails = lazy(loadPage.star);
const VideosPage = lazy(loadPage.videos);
const CategoryPage = lazy(loadPage.category);
const UpdatesPage = lazy(loadPage.updates);
const YoutubePage = lazy(loadPage.youtube);
const InstagramPage = lazy(loadPage.instagram);
const Gallery = lazy(loadPage.gallery);
const StatsPage = lazy(loadPage.stats);
const DiagnosticsPage = lazy(loadPage.diagnostics);

/** One that fails here is asked for again when the page is opened. */
const preloadPages = () =>
  Object.values(loadPage)
    .filter((load) => SHOW_INSTAGRAM || load !== loadPage.instagram)
    .forEach((load) => load().catch(() => {}));

/** Turn any thrown value into something worth showing a user. */
const describeError = (error, fallback) => {
  if (error?.name === 'AuthError') {
    return error.interactionRequired
      ? 'Your Google session has expired. Please sign in again.'
      : error.message;
  }
  return error?.message ? `${fallback}: ${error.message}` : fallback;
};

/**
 * Nothing stays signed in, the Instagram login included. The browser's copy
 * of the data goes too, so that whoever signs in here next doesn't find it,
 * unless some of it is not on Drive yet.
 */
const signOut = () => {
  autoSyncService.stopAndForget();
  galleryCache.clear();
  pictureCheckService.reset();
  instagramAuth.logOut();
  authService.signOut();
};

/**
 * An actor's page was at /star/<name> while actors were called stars. A link
 * or a bookmark from then still opens the page, at its address of now.
 */
const OldActorAddress = () => {
  const { starName } = useParams();
  const { search } = useLocation();
  return <Navigate to={`/actor/${encodeURIComponent(starName)}${search}`} replace />;
};

/** Shows a page's crash in its place, until another page is opened. */
const PageErrorBoundary = ({ children }) => (
  <ErrorBoundary resetKey={useLocation().pathname}>{children}</ErrorBoundary>
);

const App = () => {
  // Coming back from an Instagram login, the address holds Facebook's answer.
  // It is taken out first, before the router below reads the address.
  const [instagramProblem] = useState(instagramAuth.finishLogin);
  useEffect(() => {
    if (instagramProblem) notify(instagramProblem, 'error');
  }, [instagramProblem]);

  const [accessToken, setAccessToken] = useState(() => authService.getAccessToken());
  /** What a Fetch or Sync from the menu is doing, while it runs. */
  const [busy, setBusy] = useState(null);
  const [stars, setStars] = useState(() => starsService.getStars());
  // Where pages put their own header buttons (see headerSlot.js).
  const [headerSlot, setHeaderSlot] = useState(null);
  const headerSlotValue = useMemo(() => ({ slot: headerSlot, setSlot: setHeaderSlot }), [headerSlot]);

  // The auth service owns the session; mirror it into React state so an
  // expired token that cannot be renewed silently drops us back to the login
  // screen instead of leaving a dead app on screen.
  useEffect(() => authService.subscribe(setAccessToken), []);

  // Keep the roster in step with every write to it, not just App's own: for
  // example, deleting a category also strips that tag from stars.
  useEffect(
    () =>
      storage.subscribe((key) => {
        if (key === storage.KEYS.STARS) setStars(starsService.getStars());
      }),
    []
  );

  // Sync with Drive automatically while signed in. Keyed on signed-in-ness,
  // not the token itself, so an hourly token renewal doesn't restart it.
  const isSignedIn = Boolean(accessToken);
  useEffect(() => {
    if (!isSignedIn) return undefined;

    autoSyncService.start();
    // Star pages render from this state, so mirror roster changes from Drive.
    const unsubscribe = autoSyncService.onRemoteChange(({ stars: remoteStars }) => {
      if (remoteStars) setStars(remoteStars);
    });
    return () => {
      unsubscribe();
      autoSyncService.stop();
    };
  }, [isSignedIn]);

  useEffect(() => {
    if (!isSignedIn) return undefined;
    // Safari has no requestIdleCallback.
    if (!window.requestIdleCallback) {
      const timer = setTimeout(preloadPages, 1500);
      return () => clearTimeout(timer);
    }
    const id = window.requestIdleCallback(preloadPages, { timeout: 4000 });
    return () => window.cancelIdleCallback(id);
  }, [isSignedIn]);

  const handleSignIn = useCallback(async () => {
    try {
      await authService.signIn();
    } catch (error) {
      // A user who simply closes the Google popup does not need an alert.
      if (error?.code !== 'popup_closed') {
        notify(describeError(error, 'Sign-in failed'), 'error');
      }
    }
  }, []);

  const handleSignOut = useCallback(async () => {
    // Upload anything still waiting first, so signing out never strands edits.
    // Only those edits: the other documents may be newer on Drive.
    if (autoSyncService.hasPendingChanges()) await autoSyncService.uploadPending().catch(() => {});

    if (autoSyncService.hasPendingChanges()) {
      askToConfirm({
        title: 'Sign out anyway?',
        message:
          "Some changes couldn't be uploaded to Drive yet. They stay in this browser, with the rest of your data, and upload the next time you sign in here.",
        confirmLabel: 'Sign out',
        onConfirm: signOut,
      });
      return;
    }
    signOut();
  }, []);

  const handleStarsUpdate = useCallback((newStars) => {
    if (!Array.isArray(newStars)) return;
    setStars(starsService.saveStars(newStars));
  }, []);

  // Pages follow what is fetched by themselves (see hooks/useRemoteRefresh.js),
  // so the one that is open stays as it is under the "Fetching" cover.
  const handleFetchData = useCallback(async () => {
    setBusy('Fetching from Drive…');
    try {
      const fetchedStars = await autoSyncService.fetchNow();
      if (fetchedStars) setStars(fetchedStars);
      notify('Fetched from Drive.');
    } catch (error) {
      console.error('Error fetching data from Drive:', error);
      notify(describeError(error, 'Failed to fetch data from Drive'), 'error');
    } finally {
      setBusy(null);
    }
  }, []);

  const handleSync = useCallback(() => {
    askToConfirm({
      title: 'Sync to Drive?',
      message: "This browser's data will replace the copy on Google Drive.",
      confirmLabel: 'Sync to Drive',
      tone: 'primary',
      onConfirm: async () => {
        setBusy('Syncing to Drive…');
        try {
          await autoSyncService.syncNow();
          notify('Synced to Drive.');
        } catch (error) {
          console.error('Error syncing to Drive:', error);
          notify(describeError(error, 'Failed to sync with Drive'), 'error');
        } finally {
          setBusy(null);
        }
      },
    });
  }, []);

  if (!accessToken) {
    return (
      <>
        <LoginPage handleAuth={handleSignIn} />
        <Feedback />
      </>
    );
  }

  return (
    <HashRouter>
      <HeaderSlotContext.Provider value={headerSlotValue}>
        <ScrollKeeper />
        {/* Nothing can be changed while all the data is being replaced. */}
        <div inert={Boolean(busy)}>
          <Header
            onSignOut={handleSignOut}
            onSync={handleSync}
            onFetchData={handleFetchData}
          />
          <PageErrorBoundary>
            <Suspense fallback={<div className="page-loading"><div className="spinner" /></div>}>
              <Routes>
                <Route
                  path="/"
                  element={
                    <StarManager
                      updateStarDetails={handleStarsUpdate}
                      stars={stars}
                    />
                  }
                />
                <Route
                  path="/actor/:starName"
                  element={<StarDetails stars={stars} onStarsUpdate={handleStarsUpdate} />}
                />
                <Route path="/star/:starName" element={<OldActorAddress />} />
                <Route path="/videos" element={<VideosPage starName="" />} />
                <Route path="/category" element={<CategoryPage />} />
                <Route path="/updates" element={<UpdatesPage />} />
                <Route path="/youtube" element={<YoutubePage />} />
                <Route path="/instagram" element={<InstagramPage />} />
                <Route path="/gallery" element={<Gallery />} />
                <Route path="/stats" element={<StatsPage />} />
                <Route
                  path="/diagnostics"
                  element={<DiagnosticsPage stars={stars} onStarsUpdate={handleStarsUpdate} />}
                />
              </Routes>
            </Suspense>
          </PageErrorBoundary>
        </div>
        {busy && <LoadingPage message={busy} />}
      </HeaderSlotContext.Provider>
      <CheckInReminder />
      <CheckOutReminder />
      <Feedback />
    </HashRouter>
  );
};

export default App;
