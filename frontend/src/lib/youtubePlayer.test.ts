import { describe, it, expect, vi, afterEach } from 'vitest'
import { createHiddenPlayer, createReusablePlayer, type YouTubePlayer } from './youtubePlayer'

type PlayerOptions = {
  videoId: string
  events?: {
    onReady?: (e: { target: YouTubePlayer }) => void
    onError?: (e: { target: YouTubePlayer; data: number }) => void
  }
}

function fakePlayer() {
  return {
    playVideo: vi.fn(),
    loadVideoById: vi.fn(),
    stopVideo: vi.fn(),
    setVolume: vi.fn(),
    destroy: vi.fn(),
  }
}

// Installe une fausse API `YT` ; `ready()` déclenche `onReady` du dernier
// lecteur construit, pour contrôler le moment où la création se termine.
function installYT() {
  const target = fakePlayer()
  const constructed: PlayerOptions[] = []
  window.YT = {
    Player: class {
      constructor(_id: string, options: PlayerOptions) {
        constructed.push(options)
      }
    } as unknown as NonNullable<Window['YT']>['Player'],
  }
  const ready = async () => {
    constructed[constructed.length - 1].events?.onReady?.({ target: target as unknown as YouTubePlayer })
    await new Promise((resolve) => setTimeout(resolve, 0))
  }
  return { target, constructed, ready }
}

const flush = () => new Promise((resolve) => setTimeout(resolve, 0))

describe('createHiddenPlayer', () => {
  afterEach(() => {
    delete window.YT
  })

  it('résout le lecteur et remonte le code quand onError précède onReady', async () => {
    const target = { destroy: vi.fn() } as unknown as YouTubePlayer
    window.YT = {
      Player: class {
        constructor(_id: string, options: PlayerOptions) {
          options.events?.onError?.({ target, data: 150 })
        }
      } as unknown as NonNullable<Window['YT']>['Player'],
    }
    const onError = vi.fn()

    await expect(createHiddenPlayer('container', 'vid', 0, 100, onError)).resolves.toBe(target)

    expect(onError).toHaveBeenCalledWith(150)
  })
})

describe('createReusablePlayer', () => {
  afterEach(() => {
    delete window.YT
  })

  it("garde le même iframe d'un round à l'autre et change seulement de vidéo", async () => {
    const { target, constructed, ready } = installYT()
    const player = createReusablePlayer('container', 40)

    player.play('a', 10)
    await flush()
    await ready()
    player.stop()
    player.play('b', 25)

    expect(constructed).toHaveLength(1)
    expect(target.stopVideo).toHaveBeenCalledTimes(1)
    expect(target.loadVideoById).toHaveBeenCalledWith({ videoId: 'b', startSeconds: 25 })
  })

  it('applique la dernière demande faite pendant la création', async () => {
    const { target, constructed, ready } = installYT()
    const player = createReusablePlayer('container', 100)

    player.play('a', 0)
    player.play('b', 5)
    await flush()
    await ready()

    expect(constructed).toHaveLength(1)
    expect(target.loadVideoById).toHaveBeenCalledWith({ videoId: 'b', startSeconds: 5 })
  })

  it('reste muet si le round se termine avant que le lecteur soit prêt', async () => {
    const { target, ready } = installYT()
    const player = createReusablePlayer('container', 100)

    player.play('a', 0)
    player.stop()
    await flush()
    await ready()

    expect(target.stopVideo).toHaveBeenCalled()
  })

  it('détruit un lecteur dont la création finit après destroy', async () => {
    const { target, ready } = installYT()
    const player = createReusablePlayer('container', 100)

    player.play('a', 0)
    player.destroy()
    await flush()
    await ready()

    expect(target.destroy).toHaveBeenCalled()
    expect(target.loadVideoById).not.toHaveBeenCalled()
  })

  it('applique un changement de volume fait pendant la création', async () => {
    const { target, ready } = installYT()
    const player = createReusablePlayer('container', 100)

    player.play('a', 0)
    player.setVolume(30)
    await flush()
    await ready()

    expect(target.setVolume).toHaveBeenLastCalledWith(30)
  })
})
