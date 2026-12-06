import type { BlindtestFoundElement } from '../types'

const BADGES: { element: BlindtestFoundElement; letter: string; label: string }[] = [
  { element: 'title', letter: 'T', label: 'Titre' },
  { element: 'artist', letter: 'A', label: 'Artiste' },
]

interface FoundBadgesProps {
  found: readonly BlindtestFoundElement[]
}

/**
 * Ce qu'un joueur a trouvé sur la chanson en cours : une lettre encadrée pour
 * le titre, une pour l'artiste (retour utilisateur 2026-12-06). Les deux cases
 * restent en place, à peine visibles tant que rien n'est trouvé, pour que les
 * lignes du classement ne bougent pas.
 */
export default function FoundBadges({ found }: FoundBadgesProps) {
  const names = BADGES.filter(({ element }) => found.includes(element)).map(({ label }) => label)
  return (
    <span
      className="inline-flex gap-1"
      role="img"
      aria-label={names.length ? `${names.join(' et ')} trouvé${names.length > 1 ? 's' : ''}` : 'Rien trouvé'}
    >
      {BADGES.map(({ element, letter }) => {
        const isFound = found.includes(element)
        return (
          <span
            key={element}
            aria-hidden="true"
            data-found={isFound}
            className={`w-5 h-5 inline-flex items-center justify-center rounded border text-[11px] font-bold leading-none ${
              isFound ? 'border-success text-success bg-success/10' : 'border-border text-text-muted opacity-40'
            }`}
          >
            {letter}
          </span>
        )
      })}
    </span>
  )
}
