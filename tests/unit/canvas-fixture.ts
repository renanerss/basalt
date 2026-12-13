import { createEmptyCanvas, type Box, type CanvasDocument, type CanvasEntity } from '../../src/domain/canvas'

export function makePerfCanvas(size: 10000 | 50000): CanvasDocument {
  const document = createEmptyCanvas()
  const total = size * 0.3
  function append(entity: CanvasEntity) {
    document.entities[entity.id] = entity
    document.order.push(entity.id)
  }
  function position(i: number): Box {
    const columns = size === 10000 ? 54 : 121
    return { x: i % columns * 144, y: Math.floor(i / columns) * 116, width: 126, height: 94 }
  }
  for (let i = 0; i < total; i++) {
    append({ id: 'a' + i, kind: 'connector',
      start: { itemId: 'n' + (i < 7 ? 0 : i), side: 'east' }, end: { itemId: 's' + i, side: 'west' } })
  }
  for (let i = 0; i < total; i++) {
    append({ id: 'n' + i, kind: 'note', box: position(i * 2), text: 'Nota ' + i + '\nRevisão 🧪' })
  }
  for (let i = 0; i < size - 2 - total * 2; i++) {
    append({ id: 's' + i, kind: 'shape', box: position(i < total ? i * 2 + 1 : total + i),
      shape: i % 2 ? 'ellipse' : 'rectangle' })
  }
  for (let i = 0; i < 2; i++) {
    const cardCount = size === 10000 ? 250 : 1000
    const columnIds = ['todo', 'doing', 'done']
    const columns = Object.fromEntries(columnIds.map((id, index) =>
      [id, { id, title: ['A fazer', 'Em andamento', 'Concluído'][index], cardIds: [] as string[] }]))
    const cards = Object.fromEntries(Array.from({ length: cardCount }, (_, index) => {
      const id = 'c' + index
      columns[columnIds[index % 3]].cardIds.push(id)
      return [id, { id, title: 'Cartão ' + index, description: 'Descrição ' + i }]
    }))
    append({ id: 'k' + i, kind: 'kanban', title: 'Kanban ' + (i + 1),
      box: { x: i * 820, y: -630, width: 720, height: 440 }, content: { columnIds, columns, cards } })
  }
  return document
}
