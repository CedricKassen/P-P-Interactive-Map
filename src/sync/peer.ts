import { Peer, type DataConnection, type PeerOptions } from 'peerjs'
import type { Channel, ChannelHandlers, Message } from './session'

/**
 * How the messages of a session travel: over WebRTC data channels, straight
 * from device to device. To find each other the devices need a meeting point,
 * the PeerJS server: each connects to it for the handshake, the host under a
 * name made of the session's code. Nothing of the data goes through it.
 *
 * Without `VITE_PEER_SERVER` that is the public server PeerJS runs. Set it to
 * the URL of one of your own (https://github.com/peers/peerjs-server), such as
 * `https://example.org:9000/myapp`, to use that instead.
 *
 * This file is loaded only when a session is started or joined.
 */

const PREFIX = 'pp-interactive-map-'

function peerOptions(): PeerOptions {
  const server = import.meta.env.VITE_PEER_SERVER as string | undefined
  if (!server) return {}
  const url = new URL(server)
  const secure = url.protocol === 'https:'
  return {
    host: url.hostname,
    port: url.port ? Number(url.port) : secure ? 443 : 80,
    path: url.pathname,
    secure,
  }
}

/** Both ends say something this often, so that each knows the other is still there. */
const BEAT = 4000
/** Nothing heard for this long: the other end is gone, whatever the connection claims. */
const SILENCE = 12000
const RETRY = 3000

/** Makes a channel of a connection once it opens. `onLost` is called once, however it ends. */
function wire(
  connection: DataConnection,
  connect: (channel: Channel) => ChannelHandlers,
  onLost: () => void,
): void {
  let handlers: ChannelHandlers | undefined
  let over = false
  let heard = Date.now()

  const lost = () => {
    if (over) return
    over = true
    clearInterval(beat)
    handlers?.closed()
    connection.close()
    onLost()
  }
  const beat = setInterval(() => {
    // Also true after this device slept: it then starts over with what the host has now.
    if (Date.now() - heard > SILENCE) lost()
    else if (connection.open) void connection.send('ping')
  }, BEAT)

  connection.on('open', () => {
    if (over) return
    heard = Date.now()
    handlers = connect({
      send: (message) => {
        // Text: it is cut into pieces and put together again whatever its size.
        if (connection.open) void connection.send(JSON.stringify(message))
      },
      close: lost,
    })
  })
  connection.on('data', (data) => {
    if (over || typeof data !== 'string') return
    heard = Date.now()
    if (data === 'ping') void connection.send('pong')
    else if (data !== 'pong') handlers?.receive(JSON.parse(data) as Message)
  })
  connection.on('close', lost)
  connection.on('error', lost)
}

export type HostTransport = { close(): void }

/**
 * Waits under the session's code for devices that want to join.
 * @param onStatus whether new devices can find the session right now. Those that are connected stay so either way.
 */
export function openHost(
  code: string,
  {
    connect,
    onStatus,
  }: {
    connect: (channel: Channel) => ChannelHandlers
    onStatus: (status: 'open' | 'offline') => void
  },
): HostTransport {
  let peer: Peer
  let closed = false
  let timer: ReturnType<typeof setTimeout> | undefined

  /** Whatever went wrong: look in a moment whether the meeting point has to be asked again. */
  const mend = () => {
    clearTimeout(timer)
    timer = setTimeout(() => {
      if (closed) return
      // Destroyed: for instance while the code is still taken by this device's page before a reload.
      if (peer.destroyed) start()
      else if (peer.disconnected) peer.reconnect()
    }, RETRY)
  }

  const start = () => {
    peer = new Peer(PREFIX + code, peerOptions())
    peer.on('open', () => onStatus('open'))
    peer.on('connection', (connection) => wire(connection, connect, () => undefined))
    peer.on('disconnected', () => {
      if (closed) return
      onStatus('offline')
      mend()
    })
    peer.on('error', () => {
      if (closed) return
      if (peer.destroyed || peer.disconnected) onStatus('offline')
      mend()
    })
  }
  start()

  return {
    close() {
      closed = true
      clearTimeout(timer)
      peer.destroy()
    },
  }
}

export type GuestTransport = {
  close(): void
  /** From now on a lost connection is looked for again instead of given up. */
  keepTrying(): void
}

export type JoinFailure = 'notFound' | 'failed'

/**
 * Connects to the host of the session with this code.
 * @param keepTrying start out looking again and again, for a session this device was in before.
 * @param onLost the connection is gone and is being looked for again.
 * @param onFailed it could not be made, and nothing more is tried.
 */
export function openGuest(
  code: string,
  {
    connect,
    onLost,
    onFailed,
    keepTrying = false,
  }: {
    connect: (channel: Channel) => ChannelHandlers
    onLost: () => void
    onFailed: (reason: JoinFailure) => void
    keepTrying?: boolean
  },
): GuestTransport {
  let peer: Peer | undefined
  let closed = false
  let timer: ReturnType<typeof setTimeout> | undefined

  const attempt = () => {
    const own = new Peer(peerOptions())
    peer = own
    let over = false
    let live = false

    const end = (reason: JoinFailure) => {
      if (over || closed) return
      over = true
      own.destroy()
      if (keepTrying) {
        onLost()
        timer = setTimeout(attempt, RETRY)
      } else {
        closed = true
        onFailed(reason)
      }
    }

    own.on('open', () => {
      const connection = own.connect(PREFIX + code, { reliable: true })
      wire(
        connection,
        (channel) => {
          live = true
          return connect(channel)
        },
        () => {
          live = false
          end('failed')
        },
      )
    })
    own.on('error', (error) => {
      // Once the devices talk to each other the meeting point is not needed any more.
      if (!live) end(error.type === 'peer-unavailable' ? 'notFound' : 'failed')
    })
  }
  attempt()

  return {
    close() {
      closed = true
      clearTimeout(timer)
      peer?.destroy()
    },
    keepTrying() {
      keepTrying = true
    },
  }
}
