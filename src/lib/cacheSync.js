/**
 * Put a saved item straight into the lists already on screen, instead of asking the server for the whole list again.
 *
 * Use it in a mutation's onSuccess with what the server sent back:
 *   upsertInLists(queryClient, ['skills'], res.data)       // created or edited item
 *   removeFromLists(queryClient, ['skills'], id)            // deleted item
 *
 * Rules, so a list never shows something wrong:
 *  - An item already in a list is replaced (merged) in every list under that key, whatever its filters.
 *  - A NEW item is added only to a list where it belongs: by default the list whose key is exactly `key`
 *    (no filters). Pass `addWhen(queryKey)` for a list that has filters, e.g. one per branch.
 *  - `removeWhen(queryKey)` drops the item from lists it no longer belongs on after an edit.
 *  - Every list under the key is also marked stale without a reload, so the next time a screen opens it the
 *    server's own order and totals are picked up.
 *
 * Lists here come back as { data: [ ...items ] }. Anything else (paged, grouped) is left alone.
 */
const isList = (q) => Array.isArray(q.state.data?.data)

const mapLists = (queryClient, key, fn) => {
  queryClient.setQueriesData({ queryKey: key, predicate: isList }, (old) => (old && Array.isArray(old.data) ? { ...old, data: fn(old.data) } : old))
  queryClient.invalidateQueries({ queryKey: key, refetchType: 'none' })
}

/** `fallback` fills fields the list has but a save response lacks (e.g. counts). */
export function upsertInLists(queryClient, key, item, { idField = 'id', fallback = {}, addWhen, removeWhen } = {}) {
  if (!item || item[idField] == null) return
  const canAdd = addWhen || ((k) => k.length === key.length)
  // The updater receives data only, so find which lists may take a new item through their keys.
  const addable = new Set(queryClient.getQueriesData({ queryKey: key, predicate: isList }).filter(([k]) => canAdd(k)).map(([k]) => JSON.stringify(k)))
  queryClient.getQueriesData({ queryKey: key, predicate: isList }).forEach(([k, old]) => {
    const rows = old.data
    // An edit can move an item off a filtered list (e.g. a machine given another branch).
    if (removeWhen?.(k)) return queryClient.setQueryData(k, { ...old, data: rows.filter((r) => r[idField] !== item[idField]) })
    const at = rows.findIndex((r) => r[idField] === item[idField])
    if (at < 0 && !addable.has(JSON.stringify(k))) return
    const data = at < 0 ? [...rows, { ...fallback, ...item }] : rows.map((r, i) => (i === at ? { ...r, ...item } : r))
    queryClient.setQueryData(k, { ...old, data })
  })
  queryClient.invalidateQueries({ queryKey: key, refetchType: 'none' })
}

export function removeFromLists(queryClient, key, id, { idField = 'id' } = {}) {
  mapLists(queryClient, key, (rows) => rows.filter((r) => r[idField] !== id))
}
