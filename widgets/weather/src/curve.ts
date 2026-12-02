/**
 * Returns an SVG path through `ys`, with one point for each x from 0. The path is a monotone
 * cubic curve (the Fritsch-Carlson method). It is smooth, and between two points it does not
 * go above or below them. So it shows no extremes that are not in the forecast.
 */
export function curve(ys: number[]) {
	const n = ys.length;
	const slopes = ys.slice(1).map((y, i) => y - ys[i]);
	const tangents = ys.map((_, i) => {
		if (i === 0) return slopes[0];
		if (i === n - 1) return slopes[n - 2];
		return slopes[i - 1] * slopes[i] <= 0 ? 0 : (slopes[i - 1] + slopes[i]) / 2;
	});
	for (let i = 0; i < n - 1; i++) {
		if (slopes[i] === 0) {
			tangents[i] = tangents[i + 1] = 0;
			continue;
		}
		const a = tangents[i] / slopes[i];
		const b = tangents[i + 1] / slopes[i];
		const length = Math.hypot(a, b);
		if (length > 3) {
			tangents[i] = (3 / length) * a * slopes[i];
			tangents[i + 1] = (3 / length) * b * slopes[i];
		}
	}
	const f = (v: number) => +v.toFixed(2);
	let path = `M0 ${f(ys[0])}`;
	for (let i = 0; i < n - 1; i++) {
		path +=
			`C${f(i + 1 / 3)} ${f(ys[i] + tangents[i] / 3)} ` +
			`${f(i + 2 / 3)} ${f(ys[i + 1] - tangents[i + 1] / 3)} ${i + 1} ${f(ys[i + 1])}`;
	}
	return path;
}
