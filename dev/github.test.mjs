import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  handleGitHubData,
  handleGitHubOAuthCallback,
  handleGitHubOAuthStart,
  isDemoOwnerRequest
} from '../functions/github-handler.mjs'

const env = {
  APP_ORIGIN: 'https://kubo.test',
  GITHUB_OAUTH_CLIENT_ID: 'client-id',
  GITHUB_OAUTH_CLIENT_SECRET: 'client-secret'
}

function jsonResponse(value, status = 200) {
  return new Response(JSON.stringify(value), { status, headers: { 'Content-Type': 'application/json' } })
}

function createStorage() {
  const values = new Map()
  return {
    values,
    async upload(path, body, options) {
      values.set(path, { body: await new Response(body).text(), options })
    },
    async download(path) {
      const value = values.get(path)
      return value ? jsonResponse(JSON.parse(value.body)) : jsonResponse({}, 404)
    }
  }
}

// 2026-11-29: OAuth starts with read-only scope and a signed short-lived state.
test('OAuth start redirects to GitHub with read:user and signed state', async () => {
  const response = await handleGitHubOAuthStart({ env })
  assert.equal(response.status, 302)
  const location = new URL(response.headers.get('location'))
  assert.equal(location.origin, 'https://github.com')
  assert.equal(location.searchParams.get('client_id'), 'client-id')
  assert.equal(location.searchParams.get('scope'), 'read:user')
  assert.equal(location.searchParams.get('redirect_uri'), 'https://kubo.test/functions/v1/app/github/oauth/callback')
  assert.ok(location.searchParams.get('state')?.includes('.'))
})

// 2026-11-29: Non-owner GitHub accounts are rejected before any token is stored.
test('OAuth callback rejects a non-owner account without storing credentials', async () => {
  const start = await handleGitHubOAuthStart({ env })
  const state = new URL(start.headers.get('location')).searchParams.get('state')
  const storage = createStorage()
  const fetchImpl = async (url) => {
    if (url === 'https://github.com/login/oauth/access_token') return jsonResponse({ access_token: 'secret-token' })
    if (url === 'https://api.github.com/user') return jsonResponse({ login: 'someone-else' })
    throw new Error(`Unexpected URL: ${url}`)
  }
  const response = await handleGitHubOAuthCallback({
    url: new URL(`https://kubo.test/functions/v1/app/github/oauth/callback?code=code&state=${encodeURIComponent(state)}`),
    env,
    storage,
    fetchImpl
  })
  assert.equal(response.headers.get('location'), 'https://kubo.test/?github=denied')
  assert.equal(storage.values.size, 0)
})

// 2026-11-29: The approved owner token is stored only in server-side Storage.
test('OAuth callback stores the owner token and returns contribution and PR data', async () => {
  const start = await handleGitHubOAuthStart({ env })
  const state = new URL(start.headers.get('location')).searchParams.get('state')
  const storage = createStorage()
  const callbackFetch = async (url) => {
    if (url === 'https://github.com/login/oauth/access_token') return jsonResponse({ access_token: 'owner-token', token_type: 'bearer', scope: 'read:user' })
    if (url === 'https://api.github.com/user') return jsonResponse({ login: 'MalloyManga' })
    throw new Error(`Unexpected URL: ${url}`)
  }
  const callback = await handleGitHubOAuthCallback({
    url: new URL(`https://kubo.test/functions/v1/app/github/oauth/callback?code=code&state=${encodeURIComponent(state)}`),
    env,
    storage,
    fetchImpl: callbackFetch
  })
  assert.equal(callback.headers.get('location'), 'https://kubo.test/?github=connected')
  assert.equal(storage.values.size, 1)
  assert.equal(JSON.parse(storage.values.get('integrations/github-owner.json').body).accessToken, 'owner-token')
  const ownerCookie = callback.headers.get('set-cookie')?.split(';')[0]
  assert.ok(ownerCookie)
  assert.equal(await isDemoOwnerRequest(new Request('https://kubo.test', { headers: { cookie: ownerCookie } }), env.GITHUB_OAUTH_CLIENT_SECRET), true)
  assert.equal(await isDemoOwnerRequest(new Request('https://kubo.test', { headers: { cookie: ownerCookie } }), 'wrong-secret'), false)

  const dataFetch = async (url, init) => {
    if (url === 'https://api.github.com/graphql') {
      assert.equal(init.headers.Authorization, 'Bearer owner-token')
      return jsonResponse({
        data: {
          user: {
            contributionsCollection: {
              contributionCalendar: {
                totalContributions: 12,
                weeks: [{ contributionDays: [{ date: '2026-11-28', contributionCount: 3 }] }]
              }
            }
          }
        }
      })
    }
    if (url.startsWith('https://api.github.com/search/issues')) {
      return jsonResponse({
        total_count: 1,
        items: [{
          id: 1,
          title: 'Improve widget layout',
          html_url: 'https://github.com/MalloyManga/Kubo/pull/1',
          repository_url: 'https://api.github.com/repos/MalloyManga/Kubo',
          state: 'open',
          pull_request: { merged_at: null },
          updated_at: '2026-11-29T00:00:00Z'
        }]
      })
    }
    throw new Error(`Unexpected URL: ${url}`)
  }
  const data = await handleGitHubData({ storage, fetchImpl: dataFetch })
  assert.equal(data.githubConnected, true)
  assert.equal(data.githubUsername, 'MalloyManga')
  assert.equal(data.githubContributionCount, 12)
  assert.deepEqual(data.githubContributionDays, [{ date: '2026-11-28', count: 3 }])
  assert.equal(data.githubPullRequestCount, 1)
  assert.equal(data.githubPullRequests[0].repository, 'MalloyManga/Kubo')
})
