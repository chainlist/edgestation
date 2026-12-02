import { describe, expect, it } from 'vitest';
import { showsOn } from './surfaces';

describe('showsOn', () => {
	it('shows every widget as a card', () => {
		expect(showsOn({}, 'card')).toBe(true);
		expect(showsOn({ ambient: false }, 'card')).toBe(true);
	});

	it('shows only widgets with ambient set in the pill', () => {
		expect(showsOn({}, 'pill')).toBe(false);
		expect(showsOn({ ambient: false }, 'pill')).toBe(false);
		expect(showsOn({ ambient: true }, 'pill')).toBe(true);
	});
});
