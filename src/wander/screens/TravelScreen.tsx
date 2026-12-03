import { AppShell, Tile } from '../ui';
import { travelTiles } from '../data';
export default function TravelScreen() {
  return <AppShell title="Book Travel"><div className="grid grid-cols-2 gap-5">{travelTiles.map((t) => <Tile key={t.t} href={t.url}>{t.t}</Tile>)}</div></AppShell>;
}
