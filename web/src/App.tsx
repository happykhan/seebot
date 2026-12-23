import { lazy, Suspense, useEffect, useState, useLayoutEffect } from 'react'
import { useLocation } from 'react-router-dom'
import { SeebotIcon } from './ui'
import { Guidance, Methods } from './Reference'
import { Resource } from './common'
import { Overview, Explore } from './Explore'
import { Software } from './Software'
import { dataRoot } from './dataset'
import { Study } from './Study'

const Usability = lazy(() => import('./Usability'))
const routes = ['Overview', 'Study', 'Usability', 'Explore', 'Software', 'Methods', 'Guidance']
function Reading({ guidance, children }: { guidance: boolean; children: React.ReactNode }) {
  const location = useLocation()
  const [titles, set] = useState<string[]>([])
  useEffect(() => {
    const headings = Array.from(document.querySelectorAll('.methods-page h2'))
    set(headings.map((h) => h.textContent ?? ''))
    const section = new URLSearchParams(location.search).get('section')
    if (section) headings[Number(section) - 1]?.scrollIntoView()
  }, [location])
  return (
    <div className="reading">
      <nav aria-label="On this page">
        {titles.map((s, i) => (
          <a key={s} href={`#/${guidance ? 'guidance' : 'methods'}?section=${i + 1}`}>
            {s}
          </a>
        ))}
      </nav>
      {children}
    </div>
  )
}
export default function App() {
  const { pathname } = useLocation()
  const [part = '', id, ...extra] = pathname.split('/').filter(Boolean)
  const page =
    ({ projects: 'software', about: 'guidance' } as Record<string, string>)[part] ?? (part || 'overview')
  const [dark, toggle] = useState(document.documentElement.dataset.theme === 'dark')
  useEffect(() => {
    const theme = dark ? 'dark' : 'light'
    document.documentElement.dataset.theme = theme
    try {
      localStorage.setItem('gx-theme', theme)
    } catch {
      /* in-memory theme */
    }
  }, [dark])
  useLayoutEffect(() => {
    if (page !== 'software' || id) window.scrollTo(0, 0)
    document.title = `Seebot · ${id ?? routes.find((r) => r.toLowerCase() === page) ?? 'Page not found'}`
  }, [pathname, page, id])
  const invalid =
    extra.length || (id && page !== 'software') || !routes.some((r) => r.toLowerCase() === page)
  return (
    <>
      <header className="top">
        <a className="brand" href="#/">
          <SeebotIcon />
          Seebot
        </a>
        <nav aria-label="Main">
          {routes.map((name, i) => (
            <a
              key={name}
              aria-current={name.toLowerCase() === page ? 'page' : undefined}
              href={i ? '#/' + name.toLowerCase() : '#/'}
            >
              {name}
            </a>
          ))}
        </nav>
        <button
          className="theme"
          aria-label={`Use ${dark ? 'light' : 'dark'} mode`}
          onClick={() => toggle(!dark)}
        >
          <svg
            width="20"
            height="20"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.8"
          >
            {dark ? (
              <>
                <circle cx="12" cy="12" r="4" />
                <path d="M12 1v4m0 14v4M1 12h4m14 0h4M4 4l3 3m10 10 3 3M4 20l3-3M17 7l3-3" />
              </>
            ) : (
              <path d="M21 14A9 9 0 0 1 10 3a9 9 0 1 0 11 11Z" />
            )}
          </svg>
        </button>
      </header>
      <main>
        {invalid ? (
          <p>
            Page not found. <a href="#/">Open overview</a>
          </p>
        ) : page === 'study' ? (
          <Study />
        ) : page === 'usability' ? (
          <Suspense fallback={<p role="status">Loading July observations…</p>}>
            <Usability />
          </Suspense>
        ) : page === 'guidance' ? (
          <Reading guidance>
            <Guidance />
          </Reading>
        ) : (
          <Resource>
            {(d) =>
              page === 'overview' ? (
                <Overview d={d} />
              ) : page === 'software' ? (
                <Software d={d} id={id} />
              ) : page === 'methods' ? (
                <Reading guidance={false}>
                  <Methods dataset={d} />
                </Reading>
              ) : (
                <Explore d={d} />
              )
            }
          </Resource>
        )}
      </main>
      <footer>
        <a href="#/methods">Methods and corrections</a>
        <a href={`${dataRoot}dataset.json`} download>
          Download July assessment dataset
        </a>
        <a href="https://github.com/happykhan/seebot">Source code</a>
      </footer>
    </>
  )
}
