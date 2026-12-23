// The glass lens inside GlassSwitch, modelled on the iOS 26 tab bar. At rest
// there is only a plain pill. A press lifts it into a lens that bends, enlarges
// and tints the labels below. Safari cannot bend a page with backdrop-filter,
// so the labels are drawn into a texture and bent by WebGL in every browser.
// The falloff of the bend follows the «Tahoe Liquid Glass» component.
// Nothing here touches the browser while the module is loading.

const clamp = (n, lo, hi) => Math.min(hi, Math.max(lo, n))
const STEP = 1 / 240
// Room around the switch for the part of the lens that sticks out.
const PAD = 14

// Pure motion, in CSS pixels.
export function createLens() {
  const lens = {
    x: 0,
    y: 0,
    // Half of the pill at rest.
    hx: 0,
    hy: 0,
    round: Infinity, // corner radius of a button; by default the lens is a pill
    vx: 0,
    vy: 0,
    // 0 is the pill, 1 is the lens.
    lift: 0,
    vl: 0,
    // 0 when nothing is chosen.
    show: 0,
    target: { x: 0, y: 0, hx: 0, hy: 0, show: 0 },
    held: false,
    reduce: false,
  }
  const t = lens.target
  function snap() {
    Object.assign(lens, t, { vx: 0, vy: 0, vl: 0, lift: lens.held ? 1 : 0 })
  }
  // box: { x, y, w, h } of a button, or null when nothing is chosen.
  lens.aim = (box, { instant = false, held = false } = {}) => {
    lens.held = held && !!box
    if (box) {
      Object.assign(t, {
        x: box.x + box.w / 2,
        y: box.y + box.h / 2,
        hx: box.w / 2,
        hy: box.h / 2,
        show: 1,
      })
      // Appears in its place instead of flying in from an old one.
      if (lens.show < 0.05)
        Object.assign(lens, { x: t.x, y: t.y, hx: t.hx, hy: t.hy, vx: 0, vy: 0 })
    } else t.show = 0
    if (instant || lens.reduce) snap()
  }
  function tick(dt) {
    const away = Math.hypot(t.x - lens.x, t.y - lens.y)
    const up = t.show && (lens.held || away > t.hx * 0.3) ? 1 : 0
    // Tight under a finger, a little softer on the way to a button.
    const [k, c] = lens.held ? [620, 46] : [300, 29]
    lens.vx += (k * (t.x - lens.x) - c * lens.vx) * dt
    lens.vy += (k * (t.y - lens.y) - c * lens.vy) * dt
    lens.x += lens.vx * dt
    lens.y += lens.vy * dt
    lens.vl += ((up ? 480 : 300) * (up - lens.lift) - 34 * lens.vl) * dt
    lens.lift = clamp(lens.lift + lens.vl * dt, 0, 1.15)
    const ease = Math.min(1, dt * 16)
    for (const key of ['hx', 'hy', 'show']) lens[key] += (t[key] - lens[key]) * ease
    return (
      away < 0.2 &&
      Math.abs(lens.vx) + Math.abs(lens.vy) < 2 &&
      Math.abs(up - lens.lift) < 0.004 &&
      Math.abs(lens.vl) < 0.05 &&
      Math.abs(t.show - lens.show) < 0.01
    )
  }
  // Returns true while something still moves.
  lens.step = (passed) => {
    if (lens.reduce) {
      snap()
      return false
    }
    // A busy page draws rarely, and its first frame can carry a time before the
    // tap. Without a single inner step nobody knows whether the lens is calm.
    let left = Math.min(passed, 0.25),
      still = false
    while (left > 1e-6) {
      still = tick(Math.min(left, STEP))
      left -= STEP
    }
    if (still) snap()
    return !still
  }
  // The visible outline: the lens is larger and stretches along its way.
  lens.shape = () => {
    const { lift, hx, hy } = lens
    const grow = Math.min(10, Math.min(hx, hy) * 0.36) * lift
    const pull = (v) => Math.min(Math.abs(v) / 9000, 0.12) * lift
    const sx = 1 + pull(lens.vx) - pull(lens.vy) * 0.6,
      sy = 1 + pull(lens.vy) - pull(lens.vx) * 0.6
    const w = (hx + grow) * sx,
      h = (hy + grow) * sy
    return { x: lens.x, y: lens.y, hx: w, hy: h, r: Math.min(w, h, lens.round + grow * 0.5) }
  }
  return lens
}

// Where the lens goes under a finger: along the buttons, and a little past the
// last ones with growing resistance.
export function follow(boxes, x, y) {
  const centers = boxes.map((b) => [b.x + b.w / 2, b.y + b.h / 2])
  const bound = (value, list) => {
    const inside = clamp(value, Math.min(...list), Math.max(...list))
    const over = value - inside
    return inside + (Math.sign(over) * 9 * Math.abs(over)) / (Math.abs(over) + 40)
  }
  const cx = bound(x, centers.map((c) => c[0])),
    cy = bound(y, centers.map((c) => c[1]))
  let index = 0
  centers.forEach((c, i) => {
    const far = ([a, b]) => Math.hypot(a - cx, b - cy)
    if (far(c) < far(centers[index])) index = i
  })
  const { w, h } = boxes[index]
  return { index, box: { x: cx - w / 2, y: cy - h / 2, w, h } }
}

const VERT = 'attribute vec2 a;void main(){gl_Position=vec4(a,0.,1.);}'
const FRAG = `precision highp float;
uniform vec2 uRes;uniform float uDpr;uniform float uPad;uniform vec3 uBar;
uniform vec4 uLens;uniform float uR;uniform float uLift;uniform vec3 uInk;
uniform sampler2D uTex;
float box(vec2 p,vec2 b,float r){vec2 q=abs(p)-b+r;
 return length(max(q,0.))+min(max(q.x,q.y),0.)-r;}
float ink(vec2 p){vec2 uv=p/uBar.xy;
 vec2 in2=step(vec2(0.),uv)*step(uv,vec2(1.));
 return texture2D(uTex,uv).a*in2.x*in2.y;}
void main(){
 vec2 p=vec2(gl_FragCoord.x,uRes.y*uDpr-gl_FragCoord.y)/uDpr-uPad;
 vec2 l=p-uLens.xy;float d=box(l,uLens.zw,uR);
 float lift=clamp(uLift,0.,1.);
 float inside=1.-smoothstep(-.5,.5,d);
 float shadow=.12*lift*(1.-smoothstep(0.,9.,box(l-vec2(0.,2.),uLens.zw,uR)))*(1.-inside);
 if(inside<=0.){gl_FragColor=vec4(0.,0.,0.,shadow);return;}
 vec2 q=abs(l)-uLens.zw+uR;vec2 side=vec2(l.x<0.?-1.:1.,l.y<0.?-1.:1.);
 vec2 n=(q.x>0.&&q.y>0.)?normalize(q)*side:(q.x>q.y?vec2(side.x,0.):vec2(0.,side.y));
 // Full bend at the lip, none past the bezel.
 float bezel=min(uR*.46,18.);
 float depth=clamp(-d/bezel,0.,1.);
 float edge=1.-sqrt(depth*(2.-depth));
 vec2 base=uLens.xy+l/mix(1.,1.13,lift);
 // Labels cross the sides of the lens, so the sides bend more. A strong bend
 // above and below would only smear the label in the middle.
 float pull=lift*min(uR*.75,26.)*mix(.32,1.,n.x*n.x)*edge;
 // Colours bend differently, which makes the rainbow at the rim.
 vec3 text=vec3(ink(base-n*pull*.9),ink(base-n*pull),ink(base-n*pull*1.1));
 // Black letters squeezed at the lip look like dirt on a white lens.
 text*=1.-.85*smoothstep(.05,.4,edge)*lift;
 vec3 color=uInk*text;float a=max(text.r,max(text.g,text.b));
 // The part above and below the switch has no surface of its own.
 float out1=smoothstep(-1.,.5,box(p-uBar.xy*.5,uBar.xy*.5,uBar.z));
 float body=mix(.55*lift,.94,out1*lift);
 vec3 glass=vec3(1.);
 // Dark bands along the flat top and bottom, with coloured ends.
 float flat1=smoothstep(.8,1.,abs(n.y));
 vec3 at=vec3(depth*.86,depth,depth*1.16);
 vec3 band=smoothstep(vec3(.03),vec3(.1),at)*(1.-smoothstep(vec3(.2),vec3(.36),at))
  *flat1*lift;
 float bandA=max(band.r,max(band.g,band.b));
 vec3 bandC=vec3(bandA)-band*.55;
 vec3 c=glass*body;float ca=body;
 c=bandC*.3+c*(1.-bandA*.3);ca=bandA*.3+ca*(1.-bandA*.3);
 c=color+c*(1.-text);ca=a+ca*(1.-a);
 // A thin grey outline and light from above and below.
 float line=lift*(1.-smoothstep(.2,1.3,abs(d+.6)));
 c*=1.-line*.24;ca=line*.24+ca*(1.-line*.24);
 float shine=lift*(1.-smoothstep(.3,1.3,abs(d+1.7)))*(.07+.3*pow(abs(n.y),3.));
 c=vec3(shine)+c*(1.-shine);ca=shine+ca*(1.-shine);
 gl_FragColor=vec4(c,ca)*inside+vec4(0.,0.,0.,shadow);
}`

// Browsers allow only a few WebGL contexts, and a page shows several switches.
// One hidden canvas draws them all, each switch copies its own picture.
let shared
function renderer() {
  if (shared) return shared
  const canvas = document.createElement('canvas')
  shared = { canvas, gl: null, u: null, owner: null }
  const start = () => {
    shared.gl = shared.u = shared.owner = null
    const gl = canvas.getContext('webgl', {
      premultipliedAlpha: true,
      alpha: true,
      antialias: false,
    })
    if (!gl) return
    const program = gl.createProgram()
    for (const [type, source] of [
      [gl.VERTEX_SHADER, VERT],
      [gl.FRAGMENT_SHADER, FRAG],
    ]) {
      const shader = gl.createShader(type)
      gl.shaderSource(shader, source)
      gl.compileShader(shader)
      gl.attachShader(program, shader)
    }
    gl.linkProgram(program)
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return
    gl.useProgram(program)
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer())
    gl.bufferData(
      gl.ARRAY_BUFFER,
      new Float32Array([-1, -1, 3, -1, -1, 3]),
      gl.STATIC_DRAW,
    )
    const at = gl.getAttribLocation(program, 'a')
    gl.enableVertexAttribArray(at)
    gl.vertexAttribPointer(at, 2, gl.FLOAT, false, 0, 0)
    gl.bindTexture(gl.TEXTURE_2D, gl.createTexture())
    for (const [key, value] of [
      [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE],
      [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE],
      [gl.TEXTURE_MIN_FILTER, gl.LINEAR],
      [gl.TEXTURE_MAG_FILTER, gl.LINEAR],
    ])
      gl.texParameteri(gl.TEXTURE_2D, key, value)
    gl.enable(gl.SCISSOR_TEST)
    gl.clearColor(0, 0, 0, 0)
    const names = 'uRes uDpr uPad uBar uLens uR uLift uInk'.split(' ')
    shared.u = Object.fromEntries(
      names.map((name) => [name, gl.getUniformLocation(program, name)]),
    )
    shared.gl = gl
  }
  canvas.addEventListener('webglcontextlost', (e) => {
    e.preventDefault()
    shared.gl = null
  })
  canvas.addEventListener('webglcontextrestored', start)
  start()
  return shared
}

const density = () => Math.min(window.devicePixelRatio || 1, 3)

// Icons are simple SVG shapes with a stroke. Drawing them here keeps the
// picture ready at once, without waiting for an image to load.
function outline(node) {
  const n = (name) => +node.getAttribute(name) || 0
  const path = new Path2D()
  switch (node.tagName) {
    case 'path':
      return new Path2D(node.getAttribute('d'))
    case 'circle':
      path.arc(n('cx'), n('cy'), n('r'), 0, 7)
      return path
    case 'line':
      path.moveTo(n('x1'), n('y1'))
      path.lineTo(n('x2'), n('y2'))
      return path
    case 'rect': {
      const [x, y, w, h] = ['x', 'y', 'width', 'height'].map(n)
      const r = Math.min(n('rx') || n('ry'), w / 2, h / 2)
      path.moveTo(x + r, y)
      path.arcTo(x + w, y, x + w, y + h, r)
      path.arcTo(x + w, y + h, x, y + h, r)
      path.arcTo(x, y + h, x, y, r)
      path.arcTo(x, y, x + w, y, r)
      path.closePath()
      return path
    }
    case 'polyline':
    case 'polygon': {
      const list = node.getAttribute('points').trim().split(/[\s,]+/)
      for (let i = 0; i < list.length; i += 2) path.lineTo(+list[i], +list[i + 1])
      if (node.tagName === 'polygon') path.closePath()
      return path
    }
  }
  return null
}
// place: turns a client rectangle into coordinates of the switch.
function drawLabels(ctx, items, place) {
  for (const item of items) {
    for (const svg of item.querySelectorAll('svg')) {
      const { x, y, w } = place(svg.getBoundingClientRect())
      ctx.save()
      ctx.translate(x, y)
      ctx.scale(w / 24, w / 24)
      ctx.lineWidth = +svg.getAttribute('stroke-width') || 2
      ctx.lineCap = ctx.lineJoin = 'round'
      for (const node of svg.querySelectorAll('*')) {
        const path = outline(node)
        if (path) ctx.stroke(path)
      }
      ctx.restore()
    }
    const walker = document.createTreeWalker(item, NodeFilter.SHOW_TEXT)
    const range = document.createRange()
    while (walker.nextNode()) {
      const node = walker.currentNode
      const css = getComputedStyle(node.parentElement)
      ctx.font = `${css.fontWeight} ${css.fontSize} ${css.fontFamily}`
      const m = ctx.measureText('A')
      const up = m.fontBoundingBoxAscent,
        down = m.fontBoundingBoxDescent
      // Letter by letter: canvas spacing is not available in every Safari.
      for (let i = 0; i < node.length; i++) {
        range.setStart(node, i)
        range.setEnd(node, i + 1)
        const { x, y, w, h } = place(range.getBoundingClientRect())
        if (w) ctx.fillText(node.data[i], x, y + (h - up - down) / 2 + up)
      }
    }
  }
}

// A hole of the lens in a label, so the real letters do not show through.
function hole({ x, y, hx, hy, r }, at) {
  const f = (n) => n.toFixed(2)
  const left = x - hx - at.x,
    top = y - hy - at.y,
    right = left + 2 * hx,
    bottom = top + 2 * hy
  const arc = (ax, ay) => `A${f(r)} ${f(r)} 0 0 1 ${f(ax)} ${f(ay)}`
  return (
    `path(evenodd,"M-99-99H${f(at.w + 99)}V${f(at.h + 99)}H-99Z` +
    `M${f(left + r)} ${f(top)}H${f(right - r)}${arc(right, top + r)}` +
    `V${f(bottom - r)}${arc(right - r, bottom)}H${f(left + r)}` +
    `${arc(left, bottom - r)}V${f(top + r)}${arc(left + r, top)}Z")`
  )
}

// items: () => the elements with an icon and a label, one inside each button.
export function createGlass({ root, view, pill, items }) {
  const lens = createLens()
  const motion = window.matchMedia('(prefers-reduced-motion: reduce)')
  const picture = document.createElement('canvas')
  let frame = 0,
    last = 0,
    live = false,
    size = { w: 0, h: 0, r: 0 },
    ink = [0.04, 0.04, 0.04],
    labels = []

  // The switch grows while it is held, but its own coordinates do not.
  const scale = () => root.getBoundingClientRect().width / root.offsetWidth || 1
  function placer() {
    const box = root.getBoundingClientRect(),
      s = scale()
    return (r) => ({
      x: (r.left - box.left) / s - root.clientLeft,
      y: (r.top - box.top) / s - root.clientTop,
      w: r.width / s,
      h: r.height / s,
    })
  }
  function shoot() {
    const { gl } = renderer()
    if (!gl || !size.w) return
    const place = placer(),
      dpr = density()
    labels = items().map((el) => ({ el, ...place(el.getBoundingClientRect()) }))
    picture.width = Math.round(size.w * dpr)
    picture.height = Math.round(size.h * dpr)
    const ctx = picture.getContext('2d')
    ctx.scale(dpr, dpr)
    ctx.fillStyle = ctx.strokeStyle = '#fff'
    drawLabels(ctx, items(), place)
    const hex = getComputedStyle(root).getPropertyValue('--glass-ink').trim()
    if (/^#[0-9a-f]{6}$/i.test(hex))
      ink = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
    shared.owner = null
  }
  function paint(shape) {
    const { gl, u, canvas } = renderer()
    if (!gl) return false
    const dpr = density()
    const width = size.w + PAD * 2,
      height = size.h + PAD * 2
    const w = Math.round(width * dpr),
      h = Math.round(height * dpr)
    if (canvas.width < w) canvas.width = w
    if (canvas.height < h) canvas.height = h
    if (view.width !== w || view.height !== h) {
      view.width = w
      view.height = h
    }
    if (shared.owner !== picture) {
      gl.texImage2D(
        gl.TEXTURE_2D,
        0,
        gl.RGBA,
        gl.RGBA,
        gl.UNSIGNED_BYTE,
        picture,
      )
      shared.owner = picture
    }
    gl.viewport(0, 0, w, h)
    gl.scissor(0, 0, w, h)
    gl.clear(gl.COLOR_BUFFER_BIT)
    gl.uniform2f(u.uRes, width, height)
    gl.uniform1f(u.uDpr, dpr)
    gl.uniform1f(u.uPad, PAD)
    gl.uniform3f(u.uBar, size.w, size.h, size.r)
    gl.uniform4f(u.uLens, shape.x, shape.y, shape.hx, shape.hy)
    gl.uniform1f(u.uR, shape.r)
    gl.uniform1f(u.uLift, lens.lift)
    gl.uniform3f(u.uInk, ...ink)
    gl.drawArrays(gl.TRIANGLES, 0, 3)
    const flat = view.getContext('2d')
    flat.clearRect(0, 0, w, h)
    // WebGL counts rows from the bottom of its canvas.
    flat.drawImage(canvas, 0, canvas.height - h, w, h, 0, 0, w, h)
    return true
  }
  function rest() {
    live = false
    root.removeAttribute('data-live')
    for (const { el } of labels) el.style.clipPath = ''
    view.getContext('2d')?.clearRect(0, 0, view.width, view.height)
  }
  function draw() {
    const shape = lens.shape()
    const glass = live && paint(shape)
    const { style } = pill
    style.width = 2 * shape.hx + 'px'
    style.height = 2 * shape.hy + 'px'
    style.borderRadius = shape.r + 'px'
    style.transform = `translate(${shape.x - shape.hx}px,${shape.y - shape.hy}px)`
    style.opacity = lens.show * (glass ? 1 - Math.min(lens.lift, 1) : 1)
    if (!glass) {
      if (live) rest()
      return
    }
    for (const at of labels) {
      const near =
        Math.abs(at.x + at.w / 2 - shape.x) < at.w / 2 + shape.hx &&
        Math.abs(at.y + at.h / 2 - shape.y) < at.h / 2 + shape.hy
      at.el.style.clipPath = near ? hole(shape, at) : ''
    }
  }
  function loop(now) {
    frame = 0
    const busy = lens.step(Math.max(now - last, 0) / 1000)
    last = now
    if (!busy && !lens.lift && live) rest()
    draw()
    if (busy) frame = requestAnimationFrame(loop)
  }
  function wake() {
    // The lens is needed only for a press or a way to another button.
    const { target: t } = lens
    const moves = Math.hypot(t.x - lens.x, t.y - lens.y) > 0.5
    if (!live && t.show && (lens.held || (moves && !lens.reduce)))
      if (renderer().gl) {
        live = true
        shoot()
        root.setAttribute('data-live', '')
      }
    if (frame) return
    last = performance.now()
    frame = requestAnimationFrame(loop)
  }
  const setMotion = () => {
    lens.reduce = motion.matches
  }
  function measure() {
    const { clientWidth: w, clientHeight: h } = root
    const changed = w !== size.w || h !== size.h
    const corner = parseFloat(getComputedStyle(root).borderTopLeftRadius) || 0
    const button = root.querySelector(':scope > button')
    if (button) lens.round = parseFloat(getComputedStyle(button).borderTopLeftRadius) || 0
    size = { w, h, r: Math.min(Math.max(corner - 1, 0), w / 2, h / 2) }
    view.style.width = w + PAD * 2 + 'px'
    view.style.height = h + PAD * 2 + 'px'
    view.style.left = view.style.top = -PAD + 'px'
    return changed
  }
  motion.addEventListener?.('change', setMotion)
  setMotion()
  measure()

  return {
    measure,
    local(e) {
      const { x, y } = placer()({ left: e.clientX, top: e.clientY })
      return [x, y]
    },
    aim(box, options) {
      lens.aim(box, options)
      if (options?.instant) {
        cancelAnimationFrame(frame)
        frame = 0
        rest()
        draw()
      } else wake()
    },
    // The labels changed while the lens is over them.
    refresh() {
      if (live) shoot()
    },
    destroy() {
      cancelAnimationFrame(frame)
      // A late event must not start the loop again.
      frame = -1
      rest()
      motion.removeEventListener?.('change', setMotion)
    },
  }
}
