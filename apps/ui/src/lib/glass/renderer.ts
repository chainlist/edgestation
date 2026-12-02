import { BLUR_FRAGMENT, FULLSCREEN_VERTEX, GLASS_FRAGMENT } from './shaders.ts';

/** What is behind the window, as pixels that cover the whole view. */
export interface BackdropFrame {
	width: number;
	height: number;
	pixels: Uint8Array;
	/** The order of the bytes of each pixel. The host sends BGRA. */
	order: 'bgra' | 'rgba';
}

/** The outline of the glass in CSS pixels, from the top-left corner of the view. */
export interface GlassShape {
	x: number;
	y: number;
	width: number;
	height: number;
	/** The radius of the corners. Half the height or more makes a pill. */
	radius: number;
	/**
	 * The radius of the inward curves that join a notch to the top edge of the view, one on each
	 * side, outside the shape. With 0, the shape floats as a rounded rectangle. Otherwise it hangs
	 * from the top edge, and only its bottom corners are round.
	 */
	ear: number;
	/** The strength of the shadow, from 0 (none) to 1. */
	shadow: number;
}

export interface GlassView {
	/** The size of the view in CSS pixels. */
	width: number;
	height: number;
	dpr: number;
}

export interface GlassOptions {
	/** Makes the glass almost opaque, for `prefers-reduced-transparency`. */
	solid: boolean;
	/**
	 * From smoky glass for light text (0) to milky glass for dark text (1). Values between blend
	 * the two while the tone changes.
	 */
	tone: number;
}

/**
 * The blur passes as (across, spread), with the spread in pixels of the picture for each tap. Two
 * rounds of the 9-tap kernel give a smooth frost of about 6 CSS pixels on a picture at half the
 * resolution.
 */
const BLUR_PASSES: [across: boolean, spread: number][] = [
	[true, 1.4],
	[false, 1.4],
	[true, 1.0],
	[false, 1.0]
];

interface Program {
	program: WebGLProgram;
	uniform(name: string): WebGLUniformLocation | null;
}

interface Target {
	texture: WebGLTexture;
	framebuffer: WebGLFramebuffer;
}

/**
 * Draws liquid glass on a WebGL2 canvas that covers the view: a blurred, bent and tinted picture
 * of what is behind the window, inside a rounded shape. The picture is blurred once when it
 * comes. Drawing the shape is a single pass, so it is cheap to draw on every animation frame.
 */
export class GlassRenderer {
	#canvas: HTMLCanvasElement;
	#gl: WebGL2RenderingContext;
	#blur: Program;
	#glass: Program;
	#vao: WebGLVertexArrayObject;
	#source: WebGLTexture;
	#targets: [Target, Target] | undefined;
	#size = { width: 0, height: 0 };
	#hasBackdrop = false;

	/** Throws when the web view has no WebGL2. */
	constructor(canvas: HTMLCanvasElement) {
		const gl = canvas.getContext('webgl2', {
			alpha: true,
			premultipliedAlpha: true,
			antialias: false,
			depth: false,
			stencil: false
		});
		if (!gl) throw new Error('WebGL2 is not available');
		this.#canvas = canvas;
		this.#gl = gl;
		this.#blur = createProgram(gl, BLUR_FRAGMENT);
		this.#glass = createProgram(gl, GLASS_FRAGMENT);
		this.#vao = gl.createVertexArray();
		this.#source = createTexture(gl);
	}

	/** Takes a new picture of what is behind the window, and blurs it. */
	setBackdrop(frame: BackdropFrame): void {
		const gl = this.#gl;
		const { width, height } = frame;
		if (width !== this.#size.width || height !== this.#size.height) this.#allocate(width, height);
		gl.bindTexture(gl.TEXTURE_2D, this.#source);
		gl.texSubImage2D(
			gl.TEXTURE_2D,
			0,
			0,
			0,
			width,
			height,
			gl.RGBA,
			gl.UNSIGNED_BYTE,
			frame.pixels
		);
		const targets = this.#targets;
		if (!targets) return;

		gl.useProgram(this.#blur.program);
		gl.bindVertexArray(this.#vao);
		gl.viewport(0, 0, width, height);
		gl.activeTexture(gl.TEXTURE0);
		gl.uniform1i(this.#blur.uniform('u_source'), 0);
		let input = this.#source;
		BLUR_PASSES.forEach(([across, spread], pass) => {
			const output = targets[pass % 2];
			gl.bindFramebuffer(gl.FRAMEBUFFER, output.framebuffer);
			gl.bindTexture(gl.TEXTURE_2D, input);
			gl.uniform2f(
				this.#blur.uniform('u_step'),
				across ? spread / width : 0,
				across ? 0 : spread / height
			);
			gl.uniform1i(this.#blur.uniform('u_swizzle'), pass === 0 && frame.order === 'bgra' ? 1 : 0);
			gl.drawArrays(gl.TRIANGLES, 0, 3);
			input = output.texture;
		});
		gl.bindFramebuffer(gl.FRAMEBUFFER, null);
		this.#hasBackdrop = true;
	}

	/** Draws the glass. Call it when the shape, the view or the picture changes. */
	render(shape: GlassShape, view: GlassView, options: GlassOptions): void {
		const gl = this.#gl;
		const width = Math.max(1, Math.round(view.width * view.dpr));
		const height = Math.max(1, Math.round(view.height * view.dpr));
		if (this.#canvas.width !== width || this.#canvas.height !== height) {
			this.#canvas.width = width;
			this.#canvas.height = height;
		}
		gl.bindFramebuffer(gl.FRAMEBUFFER, null);
		gl.viewport(0, 0, width, height);
		gl.clearColor(0, 0, 0, 0);
		gl.clear(gl.COLOR_BUFFER_BIT);

		const glass = this.#glass;
		gl.useProgram(glass.program);
		gl.bindVertexArray(this.#vao);
		gl.activeTexture(gl.TEXTURE0);
		gl.bindTexture(gl.TEXTURE_2D, this.#blurred() ?? this.#source);
		gl.uniform1i(glass.uniform('u_backdrop'), 0);
		gl.uniform2f(glass.uniform('u_view'), view.width, view.height);
		gl.uniform1f(glass.uniform('u_dpr'), view.dpr);
		gl.uniform4f(glass.uniform('u_rect'), shape.x, shape.y, shape.width, shape.height);
		gl.uniform1f(glass.uniform('u_radius'), shape.radius);
		gl.uniform1f(glass.uniform('u_ear'), shape.ear);
		gl.uniform1f(glass.uniform('u_shadow'), shape.shadow);
		gl.uniform1i(glass.uniform('u_hasBackdrop'), this.#hasBackdrop ? 1 : 0);
		gl.uniform1i(glass.uniform('u_solid'), options.solid ? 1 : 0);
		gl.uniform1f(glass.uniform('u_tone'), options.tone);
		gl.drawArrays(gl.TRIANGLES, 0, 3);
	}

	dispose(): void {
		const gl = this.#gl;
		for (const target of this.#targets ?? []) {
			gl.deleteFramebuffer(target.framebuffer);
			gl.deleteTexture(target.texture);
		}
		gl.deleteTexture(this.#source);
		gl.deleteProgram(this.#blur.program);
		gl.deleteProgram(this.#glass.program);
		gl.deleteVertexArray(this.#vao);
		gl.getExtension('WEBGL_lose_context')?.loseContext();
	}

	/** The texture with the result of the last blur pass. */
	#blurred(): WebGLTexture | undefined {
		return this.#targets?.[(BLUR_PASSES.length - 1) % 2]?.texture;
	}

	#allocate(width: number, height: number): void {
		const gl = this.#gl;
		this.#size = { width, height };
		this.#hasBackdrop = false;
		gl.bindTexture(gl.TEXTURE_2D, this.#source);
		gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, width, height, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
		for (const target of this.#targets ?? []) {
			gl.deleteFramebuffer(target.framebuffer);
			gl.deleteTexture(target.texture);
		}
		const target = (): Target => {
			const texture = createTexture(gl);
			gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, width, height, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
			const framebuffer = gl.createFramebuffer();
			gl.bindFramebuffer(gl.FRAMEBUFFER, framebuffer);
			gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, texture, 0);
			gl.bindFramebuffer(gl.FRAMEBUFFER, null);
			return { texture, framebuffer };
		};
		this.#targets = [target(), target()];
	}
}

function createTexture(gl: WebGL2RenderingContext): WebGLTexture {
	const texture = gl.createTexture();
	gl.bindTexture(gl.TEXTURE_2D, texture);
	gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
	gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
	gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
	gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
	return texture;
}

function createProgram(gl: WebGL2RenderingContext, fragmentSource: string): Program {
	const compile = (type: GLenum, source: string) => {
		const shader = gl.createShader(type);
		if (!shader) throw new Error('Could not create a shader');
		gl.shaderSource(shader, source);
		gl.compileShader(shader);
		if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
			throw new Error(`A shader did not compile: ${gl.getShaderInfoLog(shader) ?? ''}`);
		}
		return shader;
	};
	const program = gl.createProgram();
	const vertex = compile(gl.VERTEX_SHADER, FULLSCREEN_VERTEX);
	const fragment = compile(gl.FRAGMENT_SHADER, fragmentSource);
	gl.attachShader(program, vertex);
	gl.attachShader(program, fragment);
	gl.linkProgram(program);
	gl.deleteShader(vertex);
	gl.deleteShader(fragment);
	if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
		throw new Error(`A shader program did not link: ${gl.getProgramInfoLog(program) ?? ''}`);
	}
	// getUniformLocation on each frame adds up.
	const locations = new Map<string, WebGLUniformLocation | null>();
	return {
		program,
		uniform(name) {
			if (!locations.has(name)) locations.set(name, gl.getUniformLocation(program, name));
			return locations.get(name) ?? null;
		}
	};
}
