export interface RenderMesh {
  id: string;
  texture: WebGLTexture;
  positions: Float32Array;
  uvs: Float32Array;
  indices: Uint16Array;
  wireIndices: Uint16Array;
  opacity: number;
  visible: boolean;
  clipTo?: string;
}

const VERT_SRC = `#version 300 es
precision highp float;
layout(location = 0) in vec2 aPos;
layout(location = 1) in vec2 aUv;

uniform vec2 uCanvasSize;
uniform vec2 uViewOffset;
uniform float uViewScale;
uniform vec2 uViewportSize;

out vec2 vUv;

void main() {
  vec2 centered = aPos - uCanvasSize * 0.5;
  vec2 vp = centered * uViewScale + uViewportSize * 0.5 + uViewOffset;
  vec2 ndc = (vp / uViewportSize) * 2.0 - 1.0;
  gl_Position = vec4(ndc.x, -ndc.y, 0.0, 1.0);
  vUv = aUv;
}
`;

const FRAG_SRC = `#version 300 es
precision highp float;
in vec2 vUv;
uniform sampler2D uTex;
uniform float uOpacity;
uniform int uMaskMode;

out vec4 outColor;

void main() {
  vec4 c = texture(uTex, vUv);
  if (uMaskMode == 1) {
    if (c.a < 0.25) discard;
    outColor = vec4(0.0);
    return;
  }
  outColor = vec4(c.rgb * uOpacity, c.a * uOpacity);
}
`;

const WIRE_FRAG_SRC = `#version 300 es
precision highp float;
uniform vec4 uWireColor;
out vec4 outColor;
void main() {
  outColor = uWireColor;
}
`;

function compileShader(gl: WebGL2RenderingContext, type: number, src: string): WebGLShader {
  const s = gl.createShader(type)!;
  gl.shaderSource(s, src);
  gl.compileShader(s);
  if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) {
    throw new Error('Shader compile error: ' + gl.getShaderInfoLog(s));
  }
  return s;
}

function createProgram(gl: WebGL2RenderingContext, vsSrc: string, fsSrc: string): WebGLProgram {
  const p = gl.createProgram()!;
  gl.attachShader(p, compileShader(gl, gl.VERTEX_SHADER, vsSrc));
  gl.attachShader(p, compileShader(gl, gl.FRAGMENT_SHADER, fsSrc));
  gl.linkProgram(p);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) {
    throw new Error('Program link error: ' + gl.getProgramInfoLog(p));
  }
  return p;
}

export class WebGL2ChibiRenderer {
  public gl: WebGL2RenderingContext;
  private mainProg: WebGLProgram;
  private wireProg: WebGLProgram;
  private vao: WebGLVertexArrayObject;
  private posBuf: WebGLBuffer;
  private uvBuf: WebGLBuffer;
  private idxBuf: WebGLBuffer;

  private uCanvasSize: WebGLUniformLocation;
  private uViewOffset: WebGLUniformLocation;
  private uViewScale: WebGLUniformLocation;
  private uViewportSize: WebGLUniformLocation;
  private uTex: WebGLUniformLocation;
  private uOpacity: WebGLUniformLocation;
  private uMaskMode: WebGLUniformLocation;

  private wCanvasSize: WebGLUniformLocation;
  private wViewOffset: WebGLUniformLocation;
  private wViewScale: WebGLUniformLocation;
  private wViewportSize: WebGLUniformLocation;
  private wColor: WebGLUniformLocation;

  constructor(public canvas: HTMLCanvasElement) {
    const gl = canvas.getContext('webgl2', {
      alpha: true,
      antialias: true,
      premultipliedAlpha: true,
      stencil: true,
      preserveDrawingBuffer: true,
    });
    if (!gl) throw new Error('WebGL2 is required.');
    this.gl = gl;

    this.mainProg = createProgram(gl, VERT_SRC, FRAG_SRC);
    this.wireProg = createProgram(gl, VERT_SRC, WIRE_FRAG_SRC);

    this.uCanvasSize = gl.getUniformLocation(this.mainProg, 'uCanvasSize')!;
    this.uViewOffset = gl.getUniformLocation(this.mainProg, 'uViewOffset')!;
    this.uViewScale = gl.getUniformLocation(this.mainProg, 'uViewScale')!;
    this.uViewportSize = gl.getUniformLocation(this.mainProg, 'uViewportSize')!;
    this.uTex = gl.getUniformLocation(this.mainProg, 'uTex')!;
    this.uOpacity = gl.getUniformLocation(this.mainProg, 'uOpacity')!;
    this.uMaskMode = gl.getUniformLocation(this.mainProg, 'uMaskMode')!;

    this.wCanvasSize = gl.getUniformLocation(this.wireProg, 'uCanvasSize')!;
    this.wViewOffset = gl.getUniformLocation(this.wireProg, 'uViewOffset')!;
    this.wViewScale = gl.getUniformLocation(this.wireProg, 'uViewScale')!;
    this.wViewportSize = gl.getUniformLocation(this.wireProg, 'uViewportSize')!;
    this.wColor = gl.getUniformLocation(this.wireProg, 'uWireColor')!;

    this.vao = gl.createVertexArray()!;
    this.posBuf = gl.createBuffer()!;
    this.uvBuf = gl.createBuffer()!;
    this.idxBuf = gl.createBuffer()!;

    gl.bindVertexArray(this.vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.posBuf);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.uvBuf);
    gl.enableVertexAttribArray(1);
    gl.vertexAttribPointer(1, 2, gl.FLOAT, false, 0, 0);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, this.idxBuf);
    gl.bindVertexArray(null);
  }

  public createTexture(img: HTMLImageElement): WebGLTexture {
    const gl = this.gl;
    const tex = gl.createTexture()!;
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, 1);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.bindTexture(gl.TEXTURE_2D, null);
    return tex;
  }

  public resize(cssW: number, cssH: number): void {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = Math.max(1, Math.floor(cssW * dpr));
    const h = Math.max(1, Math.floor(cssH * dpr));
    if (this.canvas.width !== w || this.canvas.height !== h) {
      this.canvas.width = w;
      this.canvas.height = h;
    }
    this.gl.viewport(0, 0, this.canvas.width, this.canvas.height);
  }

  private drawMesh(mesh: RenderMesh, wire = false): void {
    const gl = this.gl;
    gl.bindVertexArray(this.vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.posBuf);
    gl.bufferData(gl.ARRAY_BUFFER, mesh.positions, gl.DYNAMIC_DRAW);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.uvBuf);
    gl.bufferData(gl.ARRAY_BUFFER, mesh.uvs, gl.DYNAMIC_DRAW);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, this.idxBuf);
    if (wire) {
      gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, mesh.wireIndices, gl.DYNAMIC_DRAW);
      gl.drawElements(gl.LINES, mesh.wireIndices.length, gl.UNSIGNED_SHORT, 0);
    } else {
      gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, mesh.indices, gl.DYNAMIC_DRAW);
      gl.drawElements(gl.TRIANGLES, mesh.indices.length, gl.UNSIGNED_SHORT, 0);
    }
    gl.bindVertexArray(null);
  }

  public render(
    meshes: RenderMesh[],
    canvasW: number,
    canvasH: number,
    viewScale: number,
    viewOffsetX: number,
    viewOffsetY: number,
    showWireframe: boolean
  ): void {
    const gl = this.gl;
    const dpr = this.canvas.width / Math.max(1, this.canvas.clientWidth || this.canvas.width);
    const vpW = this.canvas.width;
    const vpH = this.canvas.height;
    const scaled = viewScale * dpr;
    const offX = viewOffsetX * dpr;
    const offY = viewOffsetY * dpr;

    gl.viewport(0, 0, vpW, vpH);
    gl.clearColor(0, 0, 0, 0);
    gl.clearStencil(0);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.STENCIL_BUFFER_BIT);

    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.disable(gl.DEPTH_TEST);

    gl.useProgram(this.mainProg);
    gl.uniform2f(this.uCanvasSize, canvasW, canvasH);
    gl.uniform2f(this.uViewOffset, offX, offY);
    gl.uniform1f(this.uViewScale, scaled);
    gl.uniform2f(this.uViewportSize, vpW, vpH);
    gl.uniform1i(this.uTex, 0);

    const byId = new Map<string, RenderMesh>();
    for (const m of meshes) byId.set(m.id, m);

    for (const mesh of meshes) {
      if (!mesh.visible || mesh.opacity <= 0.002) continue;

      if (mesh.clipTo) {
        const maskMesh = byId.get(mesh.clipTo);
        if (!maskMesh || !maskMesh.visible || maskMesh.opacity <= 0.002) continue;

        gl.enable(gl.STENCIL_TEST);
        gl.clear(gl.STENCIL_BUFFER_BIT);
        gl.stencilMask(0xff);
        gl.stencilFunc(gl.ALWAYS, 1, 0xff);
        gl.stencilOp(gl.KEEP, gl.KEEP, gl.REPLACE);
        gl.colorMask(false, false, false, false);

        gl.activeTexture(gl.TEXTURE0);
        gl.bindTexture(gl.TEXTURE_2D, maskMesh.texture);
        gl.uniform1i(this.uMaskMode, 1);
        gl.uniform1f(this.uOpacity, 1.0);
        this.drawMesh(maskMesh, false);

        gl.colorMask(true, true, true, true);
        gl.stencilMask(0x00);
        gl.stencilFunc(gl.EQUAL, 1, 0xff);
        gl.stencilOp(gl.KEEP, gl.KEEP, gl.KEEP);

        gl.bindTexture(gl.TEXTURE_2D, mesh.texture);
        gl.uniform1i(this.uMaskMode, 0);
        gl.uniform1f(this.uOpacity, mesh.opacity);
        this.drawMesh(mesh, false);

        gl.disable(gl.STENCIL_TEST);
      } else {
        gl.activeTexture(gl.TEXTURE0);
        gl.bindTexture(gl.TEXTURE_2D, mesh.texture);
        gl.uniform1i(this.uMaskMode, 0);
        gl.uniform1f(this.uOpacity, mesh.opacity);
        this.drawMesh(mesh, false);
      }
    }

    if (showWireframe) {
      gl.useProgram(this.wireProg);
      gl.uniform2f(this.wCanvasSize, canvasW, canvasH);
      gl.uniform2f(this.wViewOffset, offX, offY);
      gl.uniform1f(this.wViewScale, scaled);
      gl.uniform2f(this.wViewportSize, vpW, vpH);
      for (const mesh of meshes) {
        if (!mesh.visible || mesh.opacity <= 0.05) continue;
        if (mesh.id.includes('eye') || mesh.id.includes('mouth') || mesh.id.includes('blush')) {
          gl.uniform4f(this.wColor, 0.98, 0.48, 0.70, 0.5);
        } else if (mesh.id.includes('hair') || mesh.id === 'ahoge' || mesh.id === 'tail' || mesh.id.includes('ear')) {
          gl.uniform4f(this.wColor, 0.45, 0.80, 1.0, 0.45);
        } else {
          gl.uniform4f(this.wColor, 0.35, 0.95, 0.72, 0.38);
        }
        this.drawMesh(mesh, true);
      }
    }
  }
}
