import { useEffect, useState } from 'react'
import type { ReactNode } from 'react'
import { AppTitle } from './app/AppTitle.tsx'
import { navigate, useRoute } from './app/router.ts'
import type { RouteName } from './app/router.ts'
import { shortcutFor } from './app/shortcuts.ts'
import { useThemeEffect } from './app/theme.ts'
import { destinationById } from './app/tools.ts'
import { HelpOverlay } from './features/help/HelpOverlay.tsx'
import { SettingsView } from './features/settings/SettingsView.tsx'
import { UndoBar } from './features/undo/UndoBar.tsx'
import { useAudioSettings } from './hooks/useAudioSettings.ts'
import { DESKTOP_NAV, useMediaQuery } from './hooks/useMediaQuery.ts'
import { TickerProvider } from './hooks/useNow.tsx'
import { toggleFullscreen } from './lib/fullscreen.ts'
import { useDispatch, usePersisted, useStore } from './store/context.ts'
import { StoreProvider } from './store/StoreProvider.tsx'
import { Button } from './components/Button.tsx'
import { MobileNav } from './components/MobileNav.tsx'
import { SideNav } from './components/SideNav.tsx'
import { AlarmWatcher } from './tools/alarm/AlarmWatcher.tsx'
import { AlarmView } from './tools/alarm/AlarmView.tsx'
import { CalcView } from './tools/calc/CalcView.tsx'
import { CountdownView } from './tools/countdown/CountdownView.tsx'
import { CountdownWatcher } from './tools/countdown/CountdownWatcher.tsx'
import { DisplayView } from './tools/display/DisplayView.tsx'
import { IntervalView } from './tools/interval/IntervalView.tsx'
import { IntervalWatcher } from './tools/interval/IntervalWatcher.tsx'
import { MeetingView } from './tools/meeting/MeetingView.tsx'
import { MetronomeView } from './tools/metronome/MetronomeView.tsx'
import { StopwatchView } from './tools/stopwatch/StopwatchView.tsx'
import { WorldClockView } from './tools/world/WorldClockView.tsx'

/**
 * The shell: store and one shared clock underneath, the routed tool on top.
 * The countdown is the landing screen — the app opens on its main board — and
 * every other tool hangs off the navigation. Global concerns live here and
 * only here: theme, sound settings, keyboard shortcuts, the tab title, and
 * the two watchers — because an alarm and a finished countdown both have to
 * reach you wherever you happen to be standing in the app.
 */
export function App() {
  return (
    <StoreProvider>
      <TickerProvider>
        <Shell />
      </TickerProvider>
    </StoreProvider>
  )
}

/** One entry per route. A map, so adding a tool is one line, not one branch. */
const VIEWS: Record<Exclude<RouteName, 'display'>, () => ReactNode> = {
  countdown: () => <CountdownView />,
  stopwatch: () => <StopwatchView />,
  interval: () => <IntervalView />,
  metronome: () => <MetronomeView />,
  world: () => <WorldClockView />,
  meeting: () => <MeetingView />,
  calculator: () => <CalcView />,
  alarm: () => <AlarmView />,
  settings: () => <SettingsView />,
}

function Shell() {
  const route = useRoute()
  const { settings } = useStore()
  const dispatch = useDispatch()
  useThemeEffect(settings.theme)
  useAudioSettings(settings)

  // Exactly one navigation is mounted — see `useMediaQuery` for why CSS alone
  // will not do here.
  const desktop = useMediaQuery(DESKTOP_NAV)
  const [helpOpen, setHelpOpen] = useState(false)

  useEffect(() => {
    const onKey = (event: KeyboardEvent): void => {
      const shortcut = shortcutFor(event)
      if (shortcut === null) return
      // A ringing alarm puts the page out of reach, and so its shortcuts.
      if (document.querySelector('[aria-modal="true"]') !== null) return
      switch (shortcut.kind) {
        case 'navigate':
          navigate(shortcut.route)
          break
        case 'help':
          setHelpOpen((open) => !open)
          break
        case 'mute':
          dispatch({ type: 'settings/set', patch: { sound: !settings.sound } })
          break
        case 'fullscreen':
          toggleFullscreen()
          break
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [settings.sound, dispatch])

  return (
    <>
      {route === 'display' ? (
        <DisplayView />
      ) : (
        <>
          {desktop ? <SideNav route={route} /> : <MobileNav route={route} />}
          <ToolPage route={route} desktop={desktop} />
          <UndoBar desktop={desktop} />
        </>
      )}
      {helpOpen && <HelpOverlay onClose={() => setHelpOpen(false)} />}
      {/* The interval screen makes its own sounds; elsewhere this one does. */}
      {route !== 'interval' && <IntervalWatcher />}
      <CountdownWatcher />
      <AlarmWatcher />
      <AppTitle />
    </>
  )
}

function ToolPage({ route, desktop }: { route: RouteName; desktop: boolean }) {
  const destination = destinationById(route)
  const persisted = usePersisted()
  const { settings } = useStore()
  const dispatch = useDispatch()
  const view = route === 'display' ? null : VIEWS[route]()

  return (
    <main
      className={
        desktop
          ? 'min-h-dvh pb-16 pl-52'
          : 'min-h-dvh pt-[env(safe-area-inset-top)] pb-[calc(5rem+env(safe-area-inset-bottom))]'
      }
    >
      {/* The column centres in whatever the rail leaves, rather than hugging
          it — on a wide screen the old layout left the whole right half void. */}
      <div className={`mx-auto w-full max-w-3xl ${desktop ? 'px-8' : 'px-4'}`}>
        <header className="pt-6 pb-2">
          <h1 className="font-display text-2xl font-bold tracking-wide uppercase">
            {destination?.name}
          </h1>
          <p className="text-sm" style={{ color: 'var(--ink-2)' }}>
            {destination?.tagline}
          </p>
          {!persisted && (
            <p
              role="alert"
              className="mt-3 rounded-md border px-3 py-2 text-sm"
              style={{ borderColor: 'var(--accent)', color: 'var(--ink)' }}
            >
              Storage for this site is full or unavailable — your changes will be lost on reload.
            </p>
          )}
          {/* One stray M mutes everything, and a silent alarm is found out too late. */}
          {!settings.sound && route !== 'settings' && (
            <div className="mt-3 flex flex-wrap items-center gap-3 text-sm">
              <p>Sound is off — timers and alarms stay silent.</p>
              <Button onClick={() => dispatch({ type: 'settings/set', patch: { sound: true } })}>
                Turn sound on
              </Button>
            </div>
          )}
        </header>
        <section aria-label={`${destination?.name ?? 'Tool'} tool`} className="pt-4 pb-8">
          {view}
        </section>
      </div>
    </main>
  )
}
