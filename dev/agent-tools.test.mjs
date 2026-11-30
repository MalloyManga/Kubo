import assert from 'node:assert/strict'
import { test } from 'node:test'
import { executeToolCall, handleAgent, workspaceModelInput } from '../functions/agent-handler.mjs'

const cards = [
  { id: 'note-1', type: 'note', title: '笔记', x: 30, y: 30, width: 200, height: 150, noteText: '完整正文', summary: '摘要' },
  { id: 'link-1', type: 'link', title: '链接', x: 30, y: 200, width: 200, height: 150, linkUrl: 'https://example.com/news' },
  { id: 'image-1', type: 'image', title: '图片', x: 30, y: 370, width: 200, height: 150, imageDataUrl: 'data:image/png;base64,AAAA' },
  { id: 'outside', type: 'note', title: '外部', x: 0, y: 0, width: 100, height: 100, noteText: '秘密' }
]
const workspace = { region: { x: 0, y: 0, width: 300, height: 600 }, cards: structuredClone(cards) }
const call = (name, args) => executeToolCall({ id: 'call-1', type: 'function', function: { name, arguments: JSON.stringify(args) } }, workspace)

test('workspace prompt includes full text content but never image data', () => {
  const input = workspaceModelInput(workspace)
  assert.equal(input.cards[0].noteText, '完整正文')
  assert.equal(input.cards[1].linkUrl, 'https://example.com/news')
  assert.equal(input.cards[2].imageDataUrl, undefined)
  assert.equal(input.cards[2].hasImage, true)
  assert.equal(JSON.stringify(input).includes('data:image'), false)
})

test('explicit content read respects the workspace boundary', () => {
  const result = call('read_card_content', { cardId: 'note-1' })
  assert.equal(JSON.parse(result.tool.content).card.noteText, '完整正文')
  assert.throws(() => call('read_card_content', { cardId: 'outside' }), /card_not_found/)
  assert.throws(() => call('update_card', { cardId: 'outside', fields: { title: '泄漏' } }), /card_not_found/)
})

test('monitor_link activates the card and returns its URL', () => {
  const result = call('monitor_link', { cardId: 'link-1' })
  assert.deepEqual(JSON.parse(result.tool.content), { cardId: 'link-1', url: 'https://example.com/news' })
  assert.equal(result.event.url, 'https://example.com/news')
  assert.equal(workspace.cards[1].monitoringActive, true)
  assert.equal(workspace.cards[1].monitoringRequested, true)
  assert.throws(() => call('monitor_link', { cardId: 'note-1' }), /invalid_tool_arguments/)
})

test('image tool sends image data only to the vision request', async () => {
  const requests = []
  const fetchImpl = async (_url, init) => {
    requests.push(JSON.parse(init.body))
    if (requests.length === 1) {
      return new Response(JSON.stringify({ choices: [{ message: { content: null, tool_calls: [{
        id: 'image-read', type: 'function', function: { name: 'read_card_image', arguments: JSON.stringify({ cardId: 'image-1' }) }
      }] } }] }))
    }
    const isVision = requests.length === 2
    return new Response(JSON.stringify({ choices: [{ message: {
      content: JSON.stringify(isVision
        ? { text: '识别文字', summary: '图片摘要' }
        : { reply: '图片写着识别文字', memories: [], tasks: [], notification: null })
    } }] }))
  }
  const response = await handleAgent({
    message: '读取图片', locale: 'zh', workspace
  }, { fetchImpl, model: 'deepseek-flash', baseUrl: 'http://localhost:1234/v1', visionModel: 'deepseek-flash' })
  assert.equal(requests[0].messages[1].content.includes('data:image'), false)
  assert.equal(JSON.stringify(requests[1].messages).includes('data:image/png'), true)
  assert.equal(response.result.reply, '图片写着识别文字')
  assert.deepEqual(response.result.toolEvents.map(event => event.name), ['read_card_image'])
})

test('ordinary chat receives one primary reply without tool events', async () => {
  let calls = 0
  const fetchImpl = async () => {
    calls += 1
    return new Response(JSON.stringify({ choices: [{ message: { content: JSON.stringify({ reply: '你好', memories: [], tasks: [], notification: null }) } }] }))
  }
  const response = await handleAgent({ message: '你好', workspace }, { fetchImpl, model: 'deepseek-flash', baseUrl: 'http://localhost:1234/v1' })
  assert.equal(response.result.reply, '你好')
  assert.deepEqual(response.result.toolEvents, [])
  assert.equal(calls, 2)
})
