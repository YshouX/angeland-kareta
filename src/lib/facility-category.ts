const types = {
  rooms: ['room', 'rooms', 'hut', 'huts', 'nipa hut', 'teepee room', 'room and hut', 'rooms and huts'],
  cottages: ['cottage', 'cottages', 'day tour cottage', 'day tour cottages', 'umbrella cottage'],
  events: ['pavilion', 'pavilions', 'events', 'pavilions and events'],
  camping: ['tent', 'tents', 'camping', 'camping tent', 'teepee tent', 'tent pitching'],
}

export function facilityCategory(type: string) {
  const normalized = type.toLowerCase().replace(/&/g, ' and ').replace(/[_-]+/g, ' ').trim().replace(/\s+/g, ' ')
  return (Object.keys(types) as (keyof typeof types)[]).find(category => types[category].includes(normalized)) ?? null
}
