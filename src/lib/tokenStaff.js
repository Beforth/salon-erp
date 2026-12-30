/** Who is on a row: what was picked, else whoever is on it now, else the next person in the queue. */
export const chosenFor = (row, picks) => (
  picks[row.slot]
    ? picks[row.slot].ids.filter((id) => row.options.some((o) => o.id === id))
    : row.current?.length ? row.current : row.ranked.slice(0, 1)
)

/** The people filled in without anyone choosing them: taking one off needs a reason. */
export const filledIn = (row) => row.current ?? row.ranked.slice(0, 1)

/** Who needs a reason for being added. A removal's reason also covers one person picked in their place. */
export function needsFor(row, chosen, removals = {}) {
  if (!row.current?.length) {
    const covered = Object.keys(removals).filter((id) => !chosen.includes(id)).length
    return overridesNeeded(row.ranked, chosen).slice(covered)
  }
  const removed = row.current.filter((id) => !chosen.includes(id))
  return chosen
    .filter((id) => !row.current.includes(id))
    .slice(removed.length)
    .map((id) => ({ chosen: id, suggested: row.current[0] }))
}

/** Same rule as the server: anyone outside the first N in the queue (N = how many are chosen) needs a reason. */
export function overridesNeeded(ranked, chosen) {
  const expected = ranked.slice(0, chosen.length)
  const skipped = expected.filter((id) => !chosen.includes(id))
  return chosen
    .filter((id) => !expected.includes(id))
    .map((id, i) => ({ chosen: id, suggested: skipped[i] || ranked[0] || null }))
}
