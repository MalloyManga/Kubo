import { HttpError, isRecord } from './agent-handler.mjs'

const GITHUB_AUTHORIZE_URL = 'https://github.com/login/oauth/authorize'
const GITHUB_TOKEN_URL = 'https://github.com/login/oauth/access_token'
const GITHUB_GRAPHQL_URL = 'https://api.github.com/graphql'
const GITHUB_PR_SEARCH_URL = 'https://api.github.com/search/issues'
const STORAGE_PATH = 'integrations/github-owner.json'
const STATE_TTL_MS = 10 * 60 * 1000
const OWNER_COOKIE_NAME = 'kubo_demo_owner'
const OWNER_COOKIE_TTL_MS = 30 * 24 * 60 * 60 * 1000
const ALLOWED_LOGIN = 'MalloyManga'

function bytes(value) {
  return new TextEncoder().encode(value)
}

function base64url(value) {
  return btoa(String.fromCharCode(...value)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

async function hmac(value, secret) {
  const key = await crypto.subtle.importKey('raw', bytes(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign'])
  return base64url(new Uint8Array(await crypto.subtle.sign('HMAC', key, bytes(value))))
}

async function createState(secret) {
  const payload = base64url(bytes(JSON.stringify({ exp: Date.now() + STATE_TTL_MS, nonce: crypto.randomUUID() })))
  return `${payload}.${await hmac(payload, secret)}`
}

async function verifyState(state, secret) {
  if (typeof state !== 'string' || state.length > 2_000) return false
  const [payload, signature] = state.split('.')
  if (!payload || !signature || await hmac(payload, secret) !== signature) return false
  try {
    const normalized = payload.replace(/-/g, '+').replace(/_/g, '/')
    const padded = normalized + '='.repeat((4 - normalized.length % 4) % 4)
    const value = JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(padded), (char) => char.charCodeAt(0))))
    return isRecord(value) && Number.isFinite(value.exp) && value.exp > Date.now()
  } catch {
    return false
  }
}

function config(env) {
  const clientId = env.GITHUB_OAUTH_CLIENT_ID?.trim()
  const clientSecret = env.GITHUB_OAUTH_CLIENT_SECRET?.trim()
  const origin = env.APP_ORIGIN?.replace(/\/+$/, '')
  if (!clientId || !clientSecret || !origin) throw new HttpError('service_not_configured', 503)
  return { clientId, clientSecret, origin }
}

function redirect(url, setCookie) {
  return new Response(null, {
    status: 302,
    headers: {
      Location: url,
      'Cache-Control': 'no-store',
      ...(setCookie ? { 'Set-Cookie': setCookie } : {})
    }
  })
}

async function defaultStorage() {
  const storageModule = './_qoder/storage.mjs'
  const { storage } = await import(storageModule)
  return storage
}

async function readToken(storage) {
  try {
    const response = await storage.download(STORAGE_PATH)
    if (response.status === 404) return null
    if (!response.ok) throw new Error('storage_unavailable')
    const value = await response.json()
    if (!isRecord(value) || typeof value.accessToken !== 'string' || value.login !== ALLOWED_LOGIN) return null
    return value
  } catch (error) {
    if (error?.status === 404 || error?.code === 'not_found') return null
    throw new HttpError('storage_unavailable', 503)
  }
}

async function createOwnerCookie(secret, origin) {
  const payload = base64url(bytes(JSON.stringify({ login: ALLOWED_LOGIN, exp: Date.now() + OWNER_COOKIE_TTL_MS })))
  const signature = await hmac(payload, secret)
  const secure = origin.startsWith('https://') ? '; Secure' : ''
  return `${OWNER_COOKIE_NAME}=${payload}.${signature}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${Math.floor(OWNER_COOKIE_TTL_MS / 1000)}${secure}`
}

export async function isDemoOwnerRequest(request, secret) {
  if (!secret) return false
  const cookieHeader = request.headers.get('cookie') ?? ''
  const raw = cookieHeader.split(';').map((part) => part.trim()).find((part) => part.startsWith(`${OWNER_COOKIE_NAME}=`))?.slice(OWNER_COOKIE_NAME.length + 1)
  if (!raw) return false
  const [payload, signature] = raw.split('.')
  if (!payload || !signature || await hmac(payload, secret) !== signature) return false
  try {
    const normalized = payload.replace(/-/g, '+').replace(/_/g, '/')
    const padded = normalized + '='.repeat((4 - normalized.length % 4) % 4)
    const value = JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(padded), (char) => char.charCodeAt(0))))
    return isRecord(value) && value.login === ALLOWED_LOGIN && Number.isFinite(value.exp) && value.exp > Date.now()
  } catch {
    return false
  }
}

async function githubFetch(url, init, fetchImpl) {
  const response = await fetchImpl(url, {
    ...init,
    headers: {
      Accept: 'application/vnd.github+json',
      'X-GitHub-Api-Version': '2022-11-28',
      'User-Agent': 'Kubo-GitHub-Widget',
      ...init.headers
    },
    signal: AbortSignal.timeout(20_000)
  })
  if (!response.ok) throw new HttpError('github_upstream_error', 502)
  return response
}

export async function handleGitHubOAuthStart({ env }) {
  const { clientId, origin } = config(env)
  const state = await createState(env.GITHUB_OAUTH_CLIENT_SECRET)
  const url = new URL(GITHUB_AUTHORIZE_URL)
  url.searchParams.set('client_id', clientId)
  url.searchParams.set('redirect_uri', `${origin}/functions/v1/app/github/oauth/callback`)
  url.searchParams.set('scope', 'read:user')
  url.searchParams.set('state', state)
  url.searchParams.set('allow_signup', 'false')
  return redirect(url.href)
}

export async function handleGitHubOAuthCallback({ url, env, storage, fetchImpl = globalThis.fetch }) {
  const { clientId, clientSecret, origin } = config(env)
  if (!await verifyState(url.searchParams.get('state'), clientSecret)) return redirect(`${origin}/?github=invalid_state`)
  const code = url.searchParams.get('code')
  if (!code || code.length > 2_000) return redirect(`${origin}/?github=missing_code`)

  let token
  try {
    const response = await githubFetch(GITHUB_TOKEN_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ client_id: clientId, client_secret: clientSecret, code, redirect_uri: `${origin}/functions/v1/app/github/oauth/callback` })
    }, fetchImpl)
    token = await response.json()
  } catch {
    return redirect(`${origin}/?github=token_failed`)
  }
  if (!isRecord(token) || typeof token.access_token !== 'string') return redirect(`${origin}/?github=token_failed`)

  let profile
  try {
    profile = await (await githubFetch('https://api.github.com/user', {
      headers: { Authorization: `Bearer ${token.access_token}` }
    }, fetchImpl)).json()
  } catch {
    return redirect(`${origin}/?github=profile_failed`)
  }
  if (profile?.login?.toLowerCase() !== ALLOWED_LOGIN.toLowerCase()) return redirect(`${origin}/?github=denied`)

  try {
    const store = storage ?? await defaultStorage()
    await store.upload(STORAGE_PATH, bytes(JSON.stringify({
      accessToken: token.access_token,
      tokenType: token.token_type ?? 'bearer',
      scope: token.scope ?? '',
      login: profile.login,
      updatedAt: new Date().toISOString()
    })), { contentType: 'application/json', upsert: true })
  } catch {
    return redirect(`${origin}/?github=storage_failed`)
  }
  const ownerCookie = await createOwnerCookie(clientSecret, origin)
  return redirect(`${origin}/?github=connected`, ownerCookie)
}

export async function handleGitHubData({ storage, fetchImpl = globalThis.fetch }) {
  let token = null
  try {
    token = await readToken(storage ?? await defaultStorage())
  } catch (error) {
    if (error instanceof HttpError) throw error
    throw new HttpError('storage_unavailable', 503)
  }
  if (!token) {
    return {
      githubConnected: false,
      githubUsername: ALLOWED_LOGIN,
      githubContributionDays: [],
      githubContributionCount: 0,
      githubPullRequestCount: 0,
      githubPullRequests: []
    }
  }

  const headers = { Authorization: `Bearer ${token.accessToken}` }
  const query = `query($login: String!) {
    user(login: $login) {
      contributionsCollection {
        contributionCalendar {
          totalContributions
          weeks { contributionDays { date contributionCount } }
        }
      }
    }
  }`
  const [graphql, search] = await Promise.all([
    githubFetch(GITHUB_GRAPHQL_URL, {
      method: 'POST',
      headers: { ...headers, 'Content-Type': 'application/json' },
      body: JSON.stringify({ query, variables: { login: ALLOWED_LOGIN } })
    }, fetchImpl).then((response) => response.json()),
    githubFetch(`${GITHUB_PR_SEARCH_URL}?q=${encodeURIComponent(`is:pr involves:${ALLOWED_LOGIN}`)}&sort=updated&order=desc&per_page=20`, {
      headers
    }, fetchImpl).then((response) => response.json())
  ])

  const calendar = graphql?.data?.user?.contributionsCollection?.contributionCalendar
  const contributionDays = (calendar?.weeks ?? []).flatMap((week) => week.contributionDays ?? [])
    .map((day) => ({ date: day.date, count: Number(day.contributionCount) || 0 }))
    .slice(-365)
  const pullRequests = (search?.items ?? []).map((item) => {
    const repository = String(item.repository_url ?? '').split('/').slice(-2).join('/')
    return {
      id: String(item.id),
      title: String(item.title),
      url: String(item.html_url),
      repository,
      state: item.pull_request?.merged_at ? 'merged' : item.state === 'open' ? 'open' : 'closed',
      updatedAt: String(item.updated_at)
    }
  })
  return {
    githubConnected: true,
    githubUsername: ALLOWED_LOGIN,
    githubContributionDays: contributionDays,
    githubContributionCount: Number(calendar?.totalContributions) || contributionDays.reduce((total, day) => total + day.count, 0),
    githubPullRequestCount: Number(search?.total_count) || pullRequests.length,
    githubPullRequests: pullRequests,
    githubUpdatedAt: new Date().toISOString()
  }
}
