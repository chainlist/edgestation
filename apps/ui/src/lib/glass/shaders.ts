// The GLSL of the liquid glass. Coordinates are CSS pixels with a top-left origin, as in the DOM,
// so the glass lines up with the HTML on top of it.

/** One triangle that covers the whole view. `v_uv` goes from 0 to 1 across the view. */
export const FULLSCREEN_VERTEX = /* glsl */ `#version 300 es
out vec2 v_uv;
void main() {
	vec2 corner = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2);
	v_uv = corner;
	gl_Position = vec4(corner * 2.0 - 1.0, 0.0, 1.0);
}
`;

/**
 * One direction of a separable Gaussian blur: 9 taps from 5 samples, as the bilinear filter
 * averages pairs of texels. Run it across, then down. `u_swizzle` turns the BGRA pixels of the host
 * into RGB on the first pass.
 */
export const BLUR_FRAGMENT = /* glsl */ `#version 300 es
precision highp float;
uniform sampler2D u_source;
uniform vec2 u_step;
uniform bool u_swizzle;
in vec2 v_uv;
out vec4 outColor;

const float OFFSETS[3] = float[](0.0, 1.3846153846, 3.2307692308);
const float WEIGHTS[3] = float[](0.2270270270, 0.3162162162, 0.0702702703);

void main() {
	vec4 sum = texture(u_source, v_uv) * WEIGHTS[0];
	for (int i = 1; i < 3; i++) {
		vec2 offset = u_step * OFFSETS[i];
		sum += texture(u_source, v_uv + offset) * WEIGHTS[i];
		sum += texture(u_source, v_uv - offset) * WEIGHTS[i];
	}
	outColor = vec4(u_swizzle ? sum.bgr : sum.rgb, 1.0);
}
`;

/**
 * The glass itself, in one of two shapes. A notch hangs from the top edge of the view, joined to
 * it by two inward curves, with round bottom corners. Otherwise the glass is a rounded rectangle
 * (a pill when the radius is half its height) that floats a little below the top edge. It bends
 * the blurred picture behind it near its rim, tints it so that the text on it stays readable, and
 * catches light along its edge, over a soft shadow. `u_tone` goes from smoky glass for light text
 * (0) to milky glass for dark text (1). The output has premultiplied alpha.
 */
export const GLASS_FRAGMENT = /* glsl */ `#version 300 es
precision highp float;

uniform sampler2D u_backdrop;
uniform vec2 u_view;        // the view, CSS px
uniform float u_dpr;
uniform vec4 u_rect;        // x, y, width, height, CSS px
uniform float u_radius;
uniform float u_ear;        // the radius of the curves of a notch, 0 for a floating shape
uniform float u_shadow;     // 0 for no shadow, 1 for the full shadow
uniform bool u_hasBackdrop;
uniform bool u_solid;       // prefers-reduced-transparency
uniform float u_tone;       // 0 for smoky glass, 1 for milky glass
out vec4 outColor;

const vec3 LUMA = vec3(0.2126, 0.7152, 0.0722);
// Where the light comes from: up and to the left (y grows down).
const vec2 LIGHT = vec2(-0.5428, -0.8399);
// How far a notch reaches above the view, in CSS px, so that its top edge and its top corners,
// with the rim along them, never show.
const float ABOVE = 64.0;

// The signed distance to a rounded box centered at the origin: negative inside.
float roundedBox(vec2 p, vec2 halfSize, float radius) {
	vec2 q = abs(p) - halfSize + radius;
	return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - radius;
}

// The signed distance to the box from its corner low to its corner high.
float box(vec2 p, vec2 low, vec2 high) {
	return roundedBox(p - (low + high) * 0.5, (high - low) * 0.5, 0.0);
}

// The signed distance to the glass at a point of the view, in CSS px: negative inside. Without
// ears, a notch has no inward curves.
float glassDistance(vec2 css, bool ears) {
	vec2 low = u_rect.xy;
	vec2 high = u_rect.xy + u_rect.zw;
	float radius = min(u_radius, 0.5 * min(u_rect.z, u_rect.w));
	if (u_ear <= 0.0) {
		return roundedBox(css - (low + high) * 0.5, (high - low) * 0.5, radius);
	}
	// A notch reaches above the view, so only its bottom corners show.
	float top = low.y;
	low.y -= ABOVE;
	float body = roundedBox(css - (low + high) * 0.5, (high - low) * 0.5, radius);
	if (!ears) return body;
	// Each curve is a square beside the top of the body, less a disk at its far bottom corner, as
	// in the styles of the page. The square reaches into the body, so they leave no seam.
	float ear = u_ear;
	vec2 leftCenter = vec2(low.x - ear, top + ear);
	vec2 rightCenter = vec2(high.x + ear, top + ear);
	float left = max(
		box(css, vec2(low.x - ear, low.y), vec2(low.x + ear, top + ear)),
		ear - length(css - leftCenter)
	);
	float right = max(
		box(css, vec2(high.x - ear, low.y), vec2(high.x + ear, top + ear)),
		ear - length(css - rightCenter)
	);
	return min(body, min(left, right));
}

vec3 backdrop(vec2 css) {
	return texture(u_backdrop, css / u_view).rgb;
}

void main() {
	vec2 css = vec2(gl_FragCoord.x, u_view.y * u_dpr - gl_FragCoord.y) / u_dpr;
	vec2 halfSize = u_rect.zw * 0.5;
	vec2 center = u_rect.xy + halfSize;
	vec2 p = css - center;
	float d = glassDistance(css, true);

	float pixel = 1.0 / u_dpr;
	float coverage = 1.0 - smoothstep(-0.5 * pixel, 0.5 * pixel, d);

	// A soft shadow: the same shape a little lower, blurred by the smoothstep. A notch hangs from
	// the top edge, so its shadow fades out toward that edge, and its curves cast none: lower down,
	// they would leave a dark drop below each top corner.
	float shadowDistance = glassDistance(css - vec2(0.0, 6.0), false);
	float shadow = (1.0 - smoothstep(-8.0, 20.0, shadowDistance)) * 0.26 * u_shadow;
	if (u_ear > 0.0) shadow *= smoothstep(u_rect.y, u_rect.y + 3.0 * u_ear, css.y);

	if (coverage <= 0.0) {
		outColor = vec4(0.0, 0.0, 0.0, shadow);
		return;
	}

	// The outward normal of the rim, from the gradient of the distance.
	vec2 e = vec2(0.5, 0.0);
	vec2 normal = normalize(vec2(
		glassDistance(css + e.xy, true) - glassDistance(css - e.xy, true),
		glassDistance(css + e.yx, true) - glassDistance(css - e.yx, true)
	) + 1e-5);

	// 0 deep inside, 1 on the rim.
	float band = max(min(min(halfSize.x, halfSize.y), 20.0), 1.0);
	float rimness = clamp(1.0 + d / band, 0.0, 1.0);

	vec3 color;
	if (u_hasBackdrop) {
		// Near the rim, the glass bends light like the edge of a thick lens, and pulls in what lies
		// just past the edge. Red bends least and blue most, for a faint rainbow fringe.
		float bend = pow(rimness, 3.0) * band * 0.9;
		color = vec3(
			backdrop(css + normal * bend * 0.92).r,
			backdrop(css + normal * bend).g,
			backdrop(css + normal * bend * 1.08).b
		);

		// The tint keeps the text readable. Smoky glass darkens a brighter backdrop more, for light
		// text. Milky glass veils a dimmer backdrop more, for dark text. Ambient picks the tone
		// from the same brightness, so smoky glass rarely sees a bright backdrop, nor milky glass a
		// dim one.
		float brightness = (
			dot(backdrop(center), LUMA) +
			dot(backdrop(center + vec2(-0.35, 0.0) * u_rect.z), LUMA) +
			dot(backdrop(center + vec2(0.35, 0.0) * u_rect.z), LUMA) +
			dot(backdrop(center + vec2(0.0, -0.3) * u_rect.w), LUMA) +
			dot(backdrop(center + vec2(0.0, 0.3) * u_rect.w), LUMA)
		) / 5.0;
		vec3 smoky = mix(color, vec3(0.0), mix(0.22, 0.5, smoothstep(0.15, 0.7, brightness)));
		vec3 milky = mix(color, vec3(1.0), mix(0.5, 0.22, smoothstep(0.45, 0.95, brightness)));
		color = mix(smoky, milky, u_tone);

		// Glass deepens colors a little.
		color = mix(vec3(dot(color, LUMA)), color, 1.25);
	} else {
		// No picture yet, or none at all: plain smoked glass.
		color = vec3(0.11, 0.115, 0.13);
	}

	if (u_solid) {
		color = mix(color, mix(vec3(0.07, 0.075, 0.085), vec3(0.93, 0.935, 0.945), u_tone), 0.88);
	}

	// A thin bright edge, strongest where it faces the light, with a weaker reflection opposite.
	// A light edge does not show on milky glass, so there a faint dark line draws the outline,
	// lit only where it faces the light.
	float edge = 1.0 - smoothstep(0.0, 1.5, -d);
	float facing = max(dot(normal, LIGHT), 0.0);
	float opposite = max(dot(normal, -LIGHT), 0.0);
	float lit = 0.08 + 0.6 * pow(facing, 2.0) + 0.22 * pow(opposite, 2.0);
	float outlined = -0.16 + 0.3 * pow(facing, 2.0);
	color += edge * mix(lit, outlined, u_tone);

	// A glow toward the rim of smoky glass, a shade toward the rim of milky glass, and a faint
	// sheen on the upper half.
	color += pow(rimness, 3.0) * mix(0.07, -0.06, u_tone);
	color += smoothstep(halfSize.y, -halfSize.y, p.y) * 0.035;

	// Premultiplied color must not exceed its alpha, or the edge adds light to what is behind.
	color = clamp(color, 0.0, 1.0);
	outColor = vec4(color * coverage, coverage + shadow * (1.0 - coverage));
}
`;
