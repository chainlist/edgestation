import { describe, expect, it } from 'vitest';
import { showsOn } from './surfaces';

describe('showsOn', () => {
	it('shows every widget as a card', () => {
		expect(showsOn({}, 'card')).toBe(true);
		expect(showsOn({ ambient: false }, 'card')).toBe(true);
	});

	it('shows only widgets with ambient set in closed Ambient', () => {
		expect(showsOn({}, 'ambient')).toBe(false);
		expect(showsOn({ ambient: false }, 'ambient')).toBe(false);
		expect(showsOn({ ambient: true }, 'ambient')).toBe(true);
	});
});
