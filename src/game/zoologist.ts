import zoologistData from '../../docs/raw/masterZoologist.json';

interface RawZoologistEntry {
  creature: string;
}

const creatures: string[] = (zoologistData as RawZoologistEntry[])
  .map((e) => e.creature)
  .filter(Boolean);

export function getZoologistCreatures(): string[] {
  return creatures;
}
