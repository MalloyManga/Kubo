import { describe, expect, it } from 'vitest'
import {
  getKuboActivityCopy,
  getNextRandomKuboActivityCopy,
  getRandomKuboActivityCopy
} from './kubo-activity-copy'

describe('Kubor activity copy', () => {
  it('provides the approved thinking phrases', () => {
    expect(getKuboActivityCopy('thinking', 0)).toBe('正在挖掘黑曜石…')
    expect(getKuboActivityCopy('thinking', 1)).toBe('正在浇筑地狱门…')
  })

  it('wraps the phrase index and ignores states without activity copy', () => {
    expect(getKuboActivityCopy('thinking', 6)).toBe('正在挖掘黑曜石…')
    expect(getKuboActivityCopy('idle')).toBe('')
  })

  it('picks a random phrase and avoids immediate repeats', () => {
    expect(getRandomKuboActivityCopy('thinking', () => 0)).toBe('正在挖掘黑曜石…')
    expect(getRandomKuboActivityCopy('thinking', () => 0.99)).toBe('正在收集散落的经验…')
    expect(getNextRandomKuboActivityCopy('thinking', '正在挖掘黑曜石…', () => 0)).not.toBe('正在挖掘黑曜石…')
  })
})
