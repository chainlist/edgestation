import { ICONS } from './icons.ts';

type IconName = keyof typeof ICONS;

/** The icons that change at night, and their night icon. */
const NIGHT: Partial<Record<IconName, IconName>> = { sun: 'moon', cloudSun: 'cloudMoon' };

/** The WMO weather codes that Open-Meteo sends, with the name and the day icon of each. */
const CODES: Record<number, [label: string, icon: IconName]> = {
	0: ['晴', 'sun'],
	1: ['晴间少云', 'sun'],
	2: ['局部多云', 'cloudSun'],
	3: ['阴', 'cloud'],
	45: ['雾', 'fog'],
	48: ['冻雾', 'fog'],
	51: ['小毛毛雨', 'drizzle'],
	53: ['毛毛雨', 'drizzle'],
	55: ['大毛毛雨', 'drizzle'],
	56: ['冻毛毛雨', 'drizzle'],
	57: ['冻毛毛雨', 'drizzle'],
	61: ['小雨', 'rain'],
	63: ['雨', 'rain'],
	65: ['大雨', 'rain'],
	66: ['冻雨', 'rain'],
	67: ['冻雨', 'rain'],
	71: ['小雪', 'snow'],
	73: ['雪', 'snow'],
	75: ['大雪', 'snow'],
	77: ['米雪', 'snow'],
	80: ['小阵雨', 'rain'],
	81: ['阵雨', 'rain'],
	82: ['强阵雨', 'rain'],
	85: ['阵雪', 'snow'],
	86: ['强阵雪', 'snow'],
	95: ['雷暴', 'storm'],
	96: ['雷暴伴冰雹', 'hail'],
	99: ['雷暴伴冰雹', 'hail']
};

/** Returns the name of weather `code` and the paths of its day or night icon. */
export function condition(code: number, day: boolean) {
	const [label, icon] = CODES[code] ?? ['未知', 'cloud'];
	return { label, paths: ICONS[day ? icon : (NIGHT[icon] ?? icon)] };
}
