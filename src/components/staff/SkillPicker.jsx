import { useState } from 'react'
import { X } from 'lucide-react'
import { Input } from '@/components/ui/input'
import { fuzzyMatch, fuzzyScore } from '@/lib/utils'

/** Type a skill, pick from a few suggestions with Enter (or a tap). Chosen skills show as chips. */
export default function SkillPicker({ skills, selectedIds, onToggle }) {
  const [text, setText] = useState('')
  const [active, setActive] = useState(0)

  const query = text.trim()
  const suggestions = query
    ? skills
      .filter((s) => !selectedIds.includes(s.id) && fuzzyMatch(s.name, query))
      .sort((a, b) => fuzzyScore(b.name, query) - fuzzyScore(a.name, query))
      .slice(0, 3)
    : []
  const chosen = skills.filter((s) => selectedIds.includes(s.id))

  const add = (skill) => {
    onToggle(skill.id)
    setText('')
    setActive(0)
  }

  const onKeyDown = (e) => {
    if (e.key === 'Enter') {
      e.preventDefault() // Enter adds a skill, it must not save the whole staff form
      if (suggestions[active]) add(suggestions[active])
    } else if (e.key === 'ArrowDown' && suggestions.length) {
      e.preventDefault()
      setActive((active + 1) % suggestions.length)
    } else if (e.key === 'ArrowUp' && suggestions.length) {
      e.preventDefault()
      setActive((active - 1 + suggestions.length) % suggestions.length)
    }
  }

  return (
    <div className="space-y-3">
      <div className="space-y-1">
        <Input
          aria-label="Add a skill"
          placeholder="Type a skill and press Enter"
          value={text}
          onChange={(e) => { setText(e.target.value); setActive(0) }}
          onKeyDown={onKeyDown}
        />
        {query && (
          <div className="rounded-md border bg-white text-sm shadow-sm">
            {suggestions.length === 0 ? (
              <p className="px-3 py-2 text-gray-500">No matching skill</p>
            ) : suggestions.map((s, i) => (
              <button
                key={s.id}
                type="button"
                onClick={() => add(s)}
                className={`block w-full px-3 py-2 text-left ${i === active ? 'bg-primary/10 text-primary' : 'hover:bg-gray-50'}`}
              >
                {s.name}
              </button>
            ))}
          </div>
        )}
      </div>
      <div className="flex flex-wrap gap-2">
        {chosen.map((s) => (
          <span key={s.id} className="inline-flex items-center gap-1 rounded-full bg-primary py-1 pl-3 pr-1 text-sm font-medium text-primary-foreground">
            {s.name}
            <button type="button" onClick={() => onToggle(s.id)} aria-label={`Remove ${s.name}`} className="rounded-full p-0.5 hover:bg-black/10">
              <X className="h-3.5 w-3.5" />
            </button>
          </span>
        ))}
      </div>
    </div>
  )
}
