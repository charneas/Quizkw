import type { BlindtestRevealPayload } from '../types'

interface OwnerRevealProps {
  reveal: BlindtestRevealPayload
  track: { title?: string; artist?: string } | null
  myPseudo: string
}

// Vrai signe moins : le trait d'union se lit mal à côté de la flèche.
function formatScore(value: number): string {
  return value < 0 ? `−${-value}` : String(value)
}

function deltaClass(delta: number): string {
  if (delta > 0) return 'bg-success/10 border-success text-success'
  if (delta < 0) return 'bg-danger/10 border-danger text-danger'
  return 'border-border text-text-muted'
}

/**
 * Fin de manche du mode "devine la playlist" : à qui était la musique, puis ce
 * que chaque joueur vient de gagner ou de perdre.
 */
export default function OwnerReveal({ reveal, track, myPseudo }: OwnerRevealProps) {
  const owners = (reveal.owner_pseudos ?? [reveal.owner_pseudo]).filter(Boolean)
  const song = [track?.title, track?.artist].filter(Boolean).join(' — ')

  return (
    <div className="space-y-4 lg:space-y-0 lg:grid lg:grid-cols-2 lg:gap-6 lg:items-start">
      <div role="status" className="card animate-fade-in text-center border-accent">
        <p className="text-text-muted mb-2">{owners.length > 1 ? 'Cette musique était à' : 'C’était la musique de'}</p>
        <p className="font-display font-semibold text-4xl text-accent break-words">
          {owners.length === 0
            ? 'Joueur inconnu'
            : owners.map((owner, index) => (
                <span key={owner}>
                  {index > 0 && (
                    <span className="text-text-muted text-2xl">{index === owners.length - 1 ? ' et ' : ', '}</span>
                  )}
                  <span>{owner}</span>
                </span>
              ))}
        </p>
        {song && <p className="text-text mt-3">{song}</p>}
      </div>

      <ul className="space-y-2">
        {Object.entries(reveal.scores)
          .sort(([, a], [, b]) => b - a)
          .map(([pseudo, score]) => {
            const delta = reveal.deltas?.[pseudo] ?? 0
            return (
              <li
                key={pseudo}
                className={`flex items-center justify-between gap-3 p-3 rounded-lg border bg-surface ${
                  pseudo === myPseudo ? 'border-brand' : 'border-border'
                }`}
              >
                <span className="min-w-0">
                  <span className="block font-medium text-text break-words">{pseudo}</span>
                  {owners.includes(pseudo) && <span className="block text-xs text-accent">sa musique</span>}
                </span>
                <span className="flex items-center gap-3 shrink-0">
                  <span
                    className={`animate-fade-in px-2 py-0.5 rounded border text-lg font-bold tabular-nums ${deltaClass(delta)}`}
                  >
                    {delta > 0 ? `+${delta}` : formatScore(delta)}
                  </span>
                  <span className="min-w-[4.5rem] text-right font-bold tabular-nums text-text">
                    {delta !== 0 && (
                      <span className="font-normal text-text-muted">{formatScore(score - delta)} → </span>
                    )}
                    {formatScore(score)}
                  </span>
                </span>
              </li>
            )
          })}
      </ul>
    </div>
  )
}
