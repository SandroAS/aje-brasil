import clsx from 'clsx'
import { useState } from 'react'
import { useNavigate } from 'react-router'
import type { StateWithReps } from '../lib/api'

/** Cartograma em grade: cada estado é uma "telha" posicionada aproximadamente na sua geografia. */
const GRID: Record<string, [number, number]> = {
  RR: [1, 0], AP: [3, 0],
  AM: [1, 1], PA: [2, 1], MA: [3, 1], CE: [4, 1], RN: [5, 1],
  AC: [0, 2], RO: [1, 2], MT: [2, 2], TO: [3, 2], PI: [4, 2], PB: [5, 2],
  MS: [1, 3], GO: [2, 3], DF: [3, 3], BA: [4, 3], PE: [5, 3], AL: [6, 3],
  SP: [2, 4], MG: [3, 4], ES: [4, 4], SE: [5, 4],
  PR: [2, 5], RJ: [3, 5],
  SC: [2, 6],
  RS: [1, 7],
}

const COLS = 7
const ROWS = 8

export function BrazilMap({ states, compact }: { states: StateWithReps[]; compact?: boolean }) {
  const nav = useNavigate()
  const [hover, setHover] = useState<StateWithReps | null>(null)
  const byUf = Object.fromEntries(states.map((s) => [s.uf, s]))

  return (
    <div className="relative">
      <div
        className="grid gap-1.5 sm:gap-2"
        style={{ gridTemplateColumns: `repeat(${COLS}, minmax(0, 1fr))`, gridTemplateRows: `repeat(${ROWS}, minmax(0, 1fr))` }}
        onMouseLeave={() => setHover(null)}
      >
        {Object.entries(GRID).map(([uf, [c, r]]) => {
          const s = byUf[uf]
          const active = (s?.representatives.length ?? 0) > 0
          return (
            <button
              key={uf}
              type="button"
              onClick={() => nav(`/estados/${uf.toLowerCase()}`)}
              onMouseEnter={() => s && setHover(s)}
              onFocus={() => s && setHover(s)}
              style={{ gridColumn: c + 1, gridRow: r + 1 }}
              className={clsx(
                'group relative flex aspect-square flex-col items-center justify-center rounded-xl text-center font-semibold transition duration-200 hover:z-10 hover:scale-110',
                compact ? 'text-[11px]' : 'text-xs sm:text-sm',
                active
                  ? 'bg-gradient-to-br from-gold-400 to-gold-600 text-ink-950 shadow-md shadow-gold-700/30'
                  : 'bg-white/10 text-white/70 ring-1 ring-white/15 hover:bg-white/20 hover:text-white',
                hover?.uf === uf && 'scale-110 ring-2 ring-white',
              )}
              aria-label={s?.name ?? uf}
            >
              {uf}
              {active && !compact && (
                <span className="absolute bottom-1 hidden size-1 rounded-full bg-ink-900/60 sm:block" />
              )}
            </button>
          )
        })}
      </div>

      {/* painel de detalhes */}
      <div className="pointer-events-none absolute bottom-0 right-0 w-[52%] sm:w-[48%]">
        <div
          className={clsx(
            'rounded-2xl bg-white/95 p-4 text-ink-900 shadow-2xl backdrop-blur transition duration-300',
            hover ? 'translate-y-0 opacity-100' : 'translate-y-2 opacity-0',
          )}
        >
          {hover && (
            <>
              <p className="eyebrow !text-[10px]">{hover.region}</p>
              <p className="font-serif text-lg leading-tight">{hover.name}</p>
              {hover.representatives.length > 0 ? (
                <ul className="mt-2 space-y-1">
                  {hover.representatives.slice(0, 3).map((r) => (
                    <li key={r.person_slug} className="text-xs leading-snug">
                      <span className="font-medium">{r.person_name}</span>
                      <span className="block text-slate-500">{r.title}</span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="mt-1 text-xs text-slate-500">Representação em formação</p>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  )
}
