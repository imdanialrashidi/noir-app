import { createStore, promisifyRequest, update } from 'idb-keyval'

// Keep the legacy store so migration and removal of the old keys are atomic.
// GitHub project sites can share an origin with unrelated apps.
const store = createStore('keyval-store', 'keyval')
const prefix = 'noir:mobile:'
export const prefKey = prefix + 'preferences'
export const projectKey = (id: string) => prefix + 'project:' + id
export const sourceKey = (id: string) => prefix + 'source:' + id
const range = (key: string) => IDBKeyRange.bound(key, key + '\uffff')

export function migrate() {
  return store('readwrite', (s) => {
    const pref = s.get('prefs')
    pref.onsuccess = () => {
      const p = pref.result
      if (
        p &&
        Array.isArray(p.favorites) &&
        Array.isArray(p.custom) &&
        typeof p.fa === 'boolean' &&
        typeof p.quality === 'number' &&
        'copy' in p
      ) {
        const current = s.getKey(prefKey)
        current.onsuccess = () => {
          if (current.result === undefined) {
            s.put(p, prefKey)
            s.delete('prefs')
          }
        }
      }
    }
    const cursor = s.openCursor(range('p:'))
    cursor.onsuccess = () => {
      const c = cursor.result
      if (!c) return
      const row = c.value
      if (
        /^p:[a-f0-9-]{36}$/.test(String(c.key)) &&
        c.key === 'p:' + row?.id &&
        row.data?.frames?.[''] &&
        row.data.edit?.values &&
        row.thumb?.startsWith?.('data:image/jpeg')
      ) {
        const id = row.id
        const check = s.getKey(projectKey(id))
        check.onsuccess = () => {
          if (check.result !== undefined) return
          const original = s.get('b:' + id)
          original.onsuccess = () => {
            if (original.result !== undefined) {
              s.put(original.result, sourceKey(id))
              s.delete('b:' + id)
            }
            s.put(row, projectKey(id))
            s.delete('p:' + id)
          }
        }
      }
      c.continue()
    }
    return promisifyRequest(s.transaction)
  })
}
export function projects<T>() {
  return store('readonly', (s) =>
    promisifyRequest<T[]>(s.getAll(range(projectKey('')))),
  )
}
export function clearNoir() {
  return store('readwrite', (s) => {
    s.delete(range(prefix))
    return promisifyRequest(s.transaction)
  })
}
export class EditConflict extends Error {}
export function writeEdit<T extends { id: string; date: number }>(
  row: T,
  expected: number,
) {
  return update<T>(
    projectKey(row.id),
    (current) => {
      if (!current || current.date !== expected)
        throw new EditConflict(
          'Project changed or was deleted in another window. Export this edit before closing.',
        )
      return row
    },
    store,
  )
}
