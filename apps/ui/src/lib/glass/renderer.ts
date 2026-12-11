import { BLUR_FRAGMENT, FULLSCREEN_VERTEX, GLASS_FRAGMENT } from './shaders.ts';

export interface BackdropFrame {
	width: number;
	height: number;
	pixels: Uint8Array;
	/** The host sends BGRA. */
	order: 'bgra' | 'rgba';
}

export interface GlassShape {
	x: number;
	y: number;
	width: number;
	height: number;
	radius: number;
	/** The radius of the curves that join a notch to the top edge. 0 makes a floating shape. */
	ear: number;
	shadow: number;
	/** CSS pixels. The glass bends what lies up to about this far past its edge. */
	rim: number;
	opacity: number;
}

export interface GlassView {
	width: number;
	height: number;
	dpr: number;
}

export interface GlassOptions {
	solid: boolean;
	/** 0 is smoky glass for light text, 1 is milky glass for dark text. */
	tone: number;
}

const BLUR_PASSES: [across: boolean, spread: number][] = [
	[true, 1.4],
	[false, 1.4],
	[true, 1.0],
	[false, 1.0]
];

/** CSS pixels: the 6 px offset of the shadow, its 20 px fade and a little room. */
const SHADOW_ROOM = 28;

interface Program {
	program: WebGLProgram;
	uniform(name: string): WebGLUniformLocation | null;
}

interface Target {
	texture: WebGLTexture;
	framebuffer: WebGLFramebuffer;
}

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

	render(shapes: GlassShape[], view: GlassView, options: GlassOptions): void {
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
		gl.uniform1i(glass.uniform('u_hasBackdrop'), this.#hasBackdrop ? 1 : 0);
		gl.uniform1i(glass.uniform('u_solid'), options.solid ? 1 : 0);
		gl.uniform1f(glass.uniform('u_tone'), options.tone);
		gl.enable(gl.SCISSOR_TEST);
		gl.enable(gl.BLEND);
		gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
		for (const shape of shapes) {
			const room = shape.shadow > 0 ? SHADOW_ROOM : 1;
			const left = Math.floor((shape.x - room - shape.ear) * view.dpr);
			const right = Math.ceil((shape.x + shape.width + room + shape.ear) * view.dpr);
			// The scissor box counts up from the bottom edge.
			const bottom = Math.floor(height - (shape.y + shape.height + room) * view.dpr);
			const top = Math.ceil(height - (shape.y - room) * view.dpr);
			gl.scissor(left, bottom, Math.max(0, right - left), Math.max(0, top - bottom));
			gl.uniform4f(glass.uniform('u_rect'), shape.x, shape.y, shape.width, shape.height);
			gl.uniform1f(glass.uniform('u_radius'), shape.radius);
			gl.uniform1f(glass.uniform('u_ear'), shape.ear);
			gl.uniform1f(glass.uniform('u_shadow'), shape.shadow);
			gl.uniform1f(glass.uniform('u_rim'), shape.rim);
			gl.uniform1f(glass.uniform('u_opacity'), shape.opacity);
			gl.drawArrays(gl.TRIANGLES, 0, 3);
		}
		gl.disable(gl.SCISSOR_TEST);
		gl.disable(gl.BLEND);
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
