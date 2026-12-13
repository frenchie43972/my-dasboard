import { describe, expect, it } from 'vitest'
import { applyOp, request, sortItems, withPending, type Item } from './ops'

const item = (id: string, text: string, done = false, created = 1): Item => ({ id, text, done, created, updated: created })

describe('shopping list changes', () => {
  it('applies each kind of change', () => {
    let l: Item[] = []
    l = applyOp(l, { kind: 'add', id: 'a', text: 'Milk', at: 1 })
    l = applyOp(l, { kind: 'add', id: 'a', text: 'Milk', at: 1 }) // sent twice: still one
    l = applyOp(l, { kind: 'add', id: 'b', text: 'Eggs', at: 2 })
    expect(l.map((i) => i.text)).toEqual(['Milk', 'Eggs'])
    l = applyOp(l, { kind: 'edit', id: 'a', text: 'Milk 2L' })
    l = applyOp(l, { kind: 'tick', id: 'a', done: true })
    expect(l[0]).toMatchObject({ text: 'Milk 2L', done: true })
    expect(applyOp(l, { kind: 'clearDone' }).map((i) => i.id)).toEqual(['b'])
    expect(applyOp(l, { kind: 'delete', id: 'b' }).map((i) => i.id)).toEqual(['a'])
  })

  it('shows unsent changes on top of the server list', () => {
    const server = [item('a', 'Milk'), item('b', 'Eggs')]
    const shown = withPending(server, [{ kind: 'delete', id: 'a' }, { kind: 'add', id: 'c', text: 'Rice', at: 5 }])
    expect(shown.map((i) => i.id)).toEqual(['b', 'c'])
    expect(server).toHaveLength(2) // server copy untouched
  })

  it('lists things to buy first, ticked last', () => {
    const s = sortItems([item('a', 'A', true, 1), item('b', 'B', false, 3), item('c', 'C', false, 2)])
    expect(s.map((i) => i.id)).toEqual(['c', 'b', 'a'])
  })

  it('maps changes to worker requests', () => {
    expect(request({ kind: 'tick', id: 'x', done: true })).toEqual({ method: 'PATCH', path: '/x', body: { done: true } })
    expect(request({ kind: 'clearDone' })).toEqual({ method: 'POST', path: '/clear-done' })
  })
})
