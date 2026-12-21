// React로 옮긴 화면을 옛 코드에서 부르는 입구
import { mountReact } from './mount';
import { Settings, type SettingsOptions } from './Settings';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function mountSettings(box: Element, game: any, settings: any, options: SettingsOptions = {}): void {
  mountReact(box, <Settings game={game} settings={settings} options={options} />);
}
