import { createServer } from 'node:http'
import { createHandler } from '../functions/handler.mjs'

const handler = createHandler(process.env)
const port = Number(process.env.PORT ?? 8000)

createServer(async (request, response) => {
  try {
    const chunks = []
    for await (const chunk of request) chunks.push(chunk)
    const body = chunks.length ? Buffer.concat(chunks) : undefined
    const result = await handler(new Request(`http://127.0.0.1:${port}${request.url}`, {
      method: request.method,
      headers: request.headers,
      body
    }))
    response.writeHead(result.status, Object.fromEntries(result.headers))
    response.end(Buffer.from(await result.arrayBuffer()))
  } catch {
    response.writeHead(500, { 'Content-Type': 'application/json' })
    response.end(JSON.stringify({ error: 'internal_error' }))
  }
}).listen(port, '127.0.0.1', () => {
  console.log(`StudyLens function local server: http://127.0.0.1:${port}`)
})
