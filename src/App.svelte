<script lang="ts">
  import { onMount } from 'svelte'
  import { get, set, setMany, delMany, keys, clear } from 'idb-keyval'
  import {
    Settings2,
    ImagePlus,
    ArrowUpRight,
    LockKeyhole,
    ChevronLeft,
    Undo2,
    Redo2,
    Columns2,
    Maximize,
    Minimize,
    Layers,
    SlidersHorizontal,
    Crop,
    Frame as Studio,
    Heart,
    RotateCcw,
    RotateCw,
    FlipHorizontal2,
    FlipVertical2,
    Ellipsis,
    X,
    Share2,
    Download,
    Trash2,
    WandSparkles,
    Search,
    Plus,
    Eye,
    Info,
  } from '@lucide/svelte'
  import {
    hasGPU,
    invalidate,
    presets,
    controls,
    render,
    analyze,
    auto,
    resolve,
    type Scene,
    type Edit,
  } from './engine'
  import { native, pick, save, onBack } from './native'
  import {
    decode,
    compose,
    encode,
    download,
    dimensions,
    frame,
    formats,
    ratios,
    type Frame,
  } from './photo'
  import Slider from './Slider.svelte'

  const base = import.meta.env.BASE_URL
  const neutral = (): Edit => ({
    preset: -1,
    intensity: 100,
    adaptive: true,
    values: {},
  })
  const initial = () => ({
    edit: neutral(),
    profile: '',
    frames: { '': frame() } as Record<string, Frame>,
  })
  type Recipe = ReturnType<typeof initial>
  type Project = {
    id: string
    name: string
    date: number
    thumb: string
    data: Recipe
  }
  let project = $state<Project>(),
    recent = $state<Project[]>([]),
    data = $state(initial()),
    photo = $state.raw<HTMLImageElement>(),
    scene = $state.raw<Scene>()
  let edit = $derived(data.edit),
    f = $derived(data.frames[data.profile]),
    look = $derived(presets[edit.preset])
  let fixed = $derived(
      scene ? resolve({ ...edit, adaptive: false }, scene) : {},
    ),
    adjusted = $derived(scene ? resolve(edit, scene) : {})
  let history = $state<string[]>([]),
    cursor = $state(0),
    saved = $state(false)
  let prefs = $state({
    favorites: [] as number[],
    custom: [] as { name: string; edit: Edit }[],
    fa: false,
    quality: 95,
    copy: null as Edit | null,
  })

  let tool = $state('Looks'),
    group = $state('Light'),
    category = $state('All'),
    query = $state(''),
    search = $state(false)
  let sheet = $state(''),
    busy = $state(''),
    notice = $state(''),
    timer: ReturnType<typeof setTimeout>,
    picker = $state<HTMLInputElement>()
  let screen = $state<HTMLCanvasElement>(),
    before = $state(false),
    split = $state(false),
    divider = $state(50),
    full = $state(false),
    thumbs = $state<string[]>([])
  let size = $derived(
    photo ? dimensions(photo.width, photo.height, f, data.profile) : [1, 1],
  )
  let profile = $derived(Boolean(data.profile))
  let zoom = $state(1),
    x = $state(0),
    y = $state(0)
  let framing = $derived(tool === 'Crop' || tool === 'Studio')
  const tabs = [
    ['Looks', Layers],
    ['Adjust', SlidersHorizontal],
    ['Crop', Crop],
    ['Studio', Studio],
  ] as const
  const categories = [
    'All',
    'For you',
    'Favorites',
    'Saved',
    ...new Set(presets.map((p) => p.category)),
  ]
  const groups = [...new Set(controls.map((c) => c.group))]
  let filtered = $derived(
    presets
      .map((p, i) => ({ ...p, i }))
      .filter(
        (p) =>
          (category === 'All' ||
            category === p.category ||
            (category === 'For you' && scene?.recommended.includes(p.i)) ||
            (category === 'Favorites' && prefs.favorites.includes(p.i))) &&
          (p.name + ' ' + p.scenes).toLowerCase().includes(query.toLowerCase()),
      ),
  )
  function focusSheet(node: HTMLElement) {
    const previous = document.activeElement
    node.focus()
    return () => {
      if (previous instanceof HTMLElement)
        queueMicrotask(() => previous.focus())
    }
  }
  function say(msg: string) {
    notice = msg
    clearTimeout(timer)
    timer = setTimeout(() => (notice = ''), 4700)
  }
  function fail(e: unknown) {
    if (e instanceof Error && e.name === 'AbortError') return
    say(e instanceof Error ? e.message : 'Operation failed. Please retry.')
  }
  function prefsSave() {
    set('prefs', $state.snapshot(prefs)).catch(() =>
      say('Preferences could not be saved. Check local storage.'),
    )
  }
  async function refresh() {
    try {
      recent = (
        await Promise.all(
          (await keys())
            .filter((k) => String(k).startsWith('p:'))
            .map((k) => get<Project>(k)),
        )
      )
        .filter((p): p is Project => !!p)
        .sort((a, b) => b.date - a.date)
    } catch {
      say('Local storage unavailable. Export before closing.')
    }
  }
  function presetFile(blob: Blob, name: string) {
    if (native) save(blob, name, true).catch(fail)
    else download(blob, name)
  }
  $effect(() => {
    if (sheet !== 'Export') file = undefined
  })
  onMount(() => {
    refresh()
    get('prefs')
      .then((p) => {
        if (p) prefs = p
      })
      .catch(() => {})
    onBack(back)
    window.addEventListener('offline-error', () =>
      say('Offline setup failed. Reconnect and reload.'),
    )
  })
  function persist() {
    if (!project || !saved) return
    project.data = data
    project.date = Date.now()
    set('p:' + project.id, $state.snapshot(project)).catch(() => {
      saved = false
      say('Storage full. Export before closing.')
    })
  }
  function commit() {
    if (!profile) {
      const { turn, angle, h, v } = f
      for (const [key, value] of Object.entries(data.frames))
        if (key) Object.assign(value, { turn, angle, h, v })
    }
    const s = JSON.stringify(data)
    if (history[cursor] === s) return
    history = [...history.slice(0, cursor + 1), s].slice(-100)
    cursor = history.length - 1
    persist()
  }
  function restore(i: number) {
    if (history[i]) {
      cursor = i
      data = JSON.parse(history[i])
      persist()
    }
  }
  function resetView() {
    zoom = 1
    x = y = 0
  }
  function back() {
    if (busy) {
      if (busy === 'Rendering…') cancel()
      return
    }
    if (sheet) {
      sheet = ''
      return
    }
    if (full) {
      full = false
      return
    }
    if (photo) {
      if (!saved && !confirm('This project is not saved. Leave the editor?'))
        return
      persist()
      invalidate()
      file = undefined
      photo = undefined
      project = undefined
      scene = undefined
      refresh()
      return
    }
    return false
  }
  async function open(input?: Blob | Project) {
    if (busy) return
    notice = ''
    busy = 'Opening photo…'
    try {
      const existing = input && !(input instanceof Blob) ? input : null
      const stored = existing
        ? await get<Blob | { bytes: ArrayBuffer; type: string }>(
            'b:' + existing.id,
          )
        : null
      const blob = existing
        ? stored instanceof Blob
          ? stored
          : stored
            ? new Blob([stored.bytes], { type: stored.type })
            : null
        : input instanceof Blob
          ? input
          : await (await fetch(base + 'sample.jpg')).blob()
      if (!blob) throw Error('Source missing. Reopen the original photo.')
      const img = await decode(blob)
      const small = compose(img, frame(), img.width, img.height, 180)
      const analysis = analyze(
        compose(img, frame(), img.width, img.height, 512),
      )
      const row = existing ?? {
        id: crypto.randomUUID(),
        date: Date.now(),
        thumb: small.toDataURL('image/jpeg'),
        name:
          input instanceof File
            ? input.name
            : input
              ? 'Photo'
              : 'Mountain light',
        data: initial(),
      }
      data = structuredClone($state.snapshot(row.data))
      project = row
      saved = true
      if (!existing)
        try {
          const write = (source: Blob | { bytes: ArrayBuffer; type: string }) =>
            setMany([
              ['b:' + row.id, source],
              ['p:' + row.id, row],
            ])
          try {
            await write(blob)
          } catch (e) {
            // WebKit can reject Blob stores in ephemeral browsing contexts.
            if (e instanceof DOMException && e.name === 'QuotaExceededError')
              throw e
            await write({ bytes: await blob.arrayBuffer(), type: blob.type })
          }
        } catch {
          saved = false
          say('Storage unavailable. Export before closing.')
        }
      history = [JSON.stringify(data)]
      cursor = 0
      tool = 'Looks'
      category = 'All'
      search = false
      query = ''
      split = full = before = false
      resetView()
      scene = analysis
      photo = img
      thumbs = []
    } catch (e) {
      fail(e)
    } finally {
      busy = ''
    }
  }
  $effect(() => {
    const img = photo,
      analysis = scene
    if (!img || !analysis || tool !== 'Looks') return
    const small = compose(img, f, size[0], size[1], 160)
    const adaptive = edit.adaptive
    let i = 0,
      id = 0
    function next() {
      try {
        thumbs[i] = render(
          small,
          { ...neutral(), preset: i, adaptive },
          analysis!,
        ).toDataURL('image/jpeg', 0.88)
        if (++i < presets.length) id = requestAnimationFrame(next)
      } catch (e) {
        fail(e)
      }
    }
    id = requestAnimationFrame(next)
    return () => cancelAnimationFrame(id)
  })
  async function selectPhoto() {
    if (native) {
      try {
        await open(await pick())
      } catch (e) {
        fail(e)
      }
    } else picker?.click()
  }
  function applyAuto() {
    const corrections = auto(scene!)
    for (const [key, value] of Object.entries(corrections))
      edit.values[key] = +value.toFixed(key === 'exposure' ? 2 : 0)
    commit()
  }
  let interacting = $state(false),
    settle: ReturnType<typeof setTimeout>
  function interact() {
    interacting = true
    clearTimeout(settle)
    settle = setTimeout(() => (interacting = false), 160)
  }
  let source = $derived(
    photo
      ? compose(
          photo,
          f,
          size[0],
          size[1],
          hasGPU() ? (interacting ? 480 : 1200) : interacting ? 200 : 440,
        )
      : null,
  )
  $effect(() => {
    const c = screen,
      s = source,
      a = scene,
      params = $state.snapshot(edit),
      original = before,
      portion = split ? divider : 0
    if (!c || !s || !a) return
    const id = requestAnimationFrame(() => {
      try {
        const output = original ? s : render(s, params, a)
        if (c.width !== s.width || c.height !== s.height) {
          c.width = s.width
          c.height = s.height
        }
        const ctx = c.getContext('2d')!
        ctx.clearRect(0, 0, c.width, c.height)
        ctx.drawImage(output, 0, 0)
        if (portion) {
          const w = (s.width * portion) / 100
          ctx.clearRect(0, 0, w, s.height)
          ctx.drawImage(s, 0, 0, w, s.height, 0, 0, w, s.height)
        }
      } catch (e) {
        fail(e)
      }
    })
    return () => cancelAnimationFrame(id)
  })
  function changeTool(t: string) {
    tool = t
    resetView()
    split = false
    if (t === 'Crop' && profile) {
      data.profile = ''
      commit()
    }
    if (t === 'Studio' && !profile) chooseFormat('Tall post')
  }
  function chooseFormat(p: string) {
    const { turn, angle, h, v } = data.frames['']
    data.profile = p
    data.frames[p] ??= {
      ...frame(),
      turn,
      angle,
      h,
      v,
      x: scene!.focus[0],
      y: scene!.focus[1],
    }
    commit()
  }
  function apply(i: number) {
    edit.preset = i
    edit.intensity = 100
    commit()
  }
  function favorite() {
    const i = edit.preset
    prefs.favorites = prefs.favorites.includes(i)
      ? prefs.favorites.filter((n) => n !== i)
      : [...prefs.favorites, i]
    prefsSave()
  }
  function custom() {
    const name = prompt('Name this look')?.trim()
    if (name) {
      prefs.custom.push({ name, edit: $state.snapshot(edit) })
      prefsSave()
      category = 'Saved'
      tool = 'Looks'
      sheet = ''
    }
  }
  function loadRecipe(raw: string) {
    try {
      const r = JSON.parse(raw),
        values: Record<string, number> = {}
      const v = r.settings ?? r.values
      if (
        !v ||
        typeof v !== 'object' ||
        !controls.some((c) => Object.hasOwn(v, c.key))
      )
        throw Error()
      for (const c of controls)
        if (Object.hasOwn(v, c.key)) {
          if (
            !Number.isFinite(v[c.key]) ||
            v[c.key] < c.min ||
            v[c.key] > c.max
          )
            throw Error()
          values[c.key] = v[c.key]
        }
      data.edit = { ...neutral(), values }
      commit()
      sheet = ''
      say('Imported as adjustments')
    } catch {
      say('Invalid NOIR preset. Select a settings JSON file.')
    }
  }
  const pointers = new Map<number, [number, number]>()
  let draggingLine = false,
    start = 0,
    lastTap = 0,
    moved = false,
    hold: ReturnType<typeof setTimeout>
  function down(e: PointerEvent) {
    const el = e.currentTarget as HTMLElement
    el.setPointerCapture(e.pointerId)
    if (split && screen) {
      const bounds = screen.getBoundingClientRect()
      draggingLine =
        Math.abs(e.clientX - bounds.left - (bounds.width * divider) / 100) < 24
      if (draggingLine) return
    }
    pointers.set(e.pointerId, [e.clientX, e.clientY])
    start = Date.now()
    moved = pointers.size > 1
    clearTimeout(hold)
    if (!moved) hold = setTimeout(() => (before = true), 280)
  }
  const clamp = (v: number, min = 0, max = 1) => Math.max(min, Math.min(max, v))
  function move(e: PointerEvent) {
    if (draggingLine && screen) {
      const b = screen.getBoundingClientRect()
      divider = clamp(((e.clientX - b.left) / b.width) * 100, 0, 100)
      return
    }
    const p = pointers.get(e.pointerId)
    if (!p || !screen) return
    const dx = e.clientX - p[0],
      dy = e.clientY - p[1]
    if (!moved && Math.hypot(dx, dy) < 3) return
    moved = true
    clearTimeout(hold)
    if (framing) interact()
    const other = [...pointers.values()].find((q) => q !== p)
    const w = screen.clientWidth,
      h = screen.clientHeight
    if (other) {
      const dist = (x: number, y: number) =>
        Math.hypot(x - other[0], y - other[1]) || 1
      const factor = dist(e.clientX, e.clientY) / dist(...p)
      if (framing && !full) f.zoom = clamp(f.zoom * factor, 1, 6)
      else zoom = clamp(zoom * factor, 1, 8)
    } else if (framing && !full) {
      const a = (f.turn * Math.PI) / 2 + (f.angle * Math.PI) / 180,
        u = f.h ? -dx : dx,
        v = f.v ? -dy : dy
      f.x = clamp(f.x - (u * Math.cos(a) + v * Math.sin(a)) / w)
      f.y = clamp(f.y - (v * Math.cos(a) - u * Math.sin(a)) / h)
    } else {
      x = clamp(x + dx, (-w * (zoom - 1)) / 2, (w * (zoom - 1)) / 2)
      y = clamp(y + dy, (-h * (zoom - 1)) / 2, (h * (zoom - 1)) / 2)
    }
    p[0] = e.clientX
    p[1] = e.clientY
  }
  function up(e: PointerEvent) {
    if (draggingLine) {
      draggingLine = false
      return
    }
    pointers.delete(e.pointerId)
    clearTimeout(hold)
    before = false
    if (e.type === 'pointerup' && !moved && Date.now() - start < 260) {
      if (Date.now() - lastTap < 300) {
        if (zoom > 1) resetView()
        else zoom = 2
      }
      lastTap = Date.now()
    }
    if (!pointers.size) commit()
  }
  let type = $state('jpeg'),
    width = $state(0),
    height = $derived(Math.max(1, Math.round((width * size[1]) / size[0]))),
    file = $state.raw<Blob>(),
    preview = $state('')
  let invalid = $derived(
    !Number.isInteger(width) ||
      width < 1 ||
      width * height > 16000000 ||
      Math.max(width, height) > 4096,
  )
  let job = 0
  let stopWorker: (() => void) | undefined
  function processImage(source: HTMLCanvasElement) {
    const mime = 'image/' + type,
      quality = prefs.quality / 100
    if (
      !('transferControlToOffscreen' in HTMLCanvasElement.prototype) ||
      !globalThis.OffscreenCanvas?.prototype.convertToBlob
    )
      return encode(render(source, edit, scene!), mime, quality)
    return new Promise<Blob>((ok, fail) => {
      const worker = new Worker(
        new URL('./export.worker.ts', import.meta.url),
        { type: 'module' },
      )
      stopWorker = () => {
        worker.terminate()
        fail(new DOMException('Cancelled', 'AbortError'))
      }
      worker.onerror = () => fail(Error('Render failed. Try a smaller size.'))
      worker.onmessage = ({ data }) =>
        data.blob?.type === mime
          ? ok(data.blob)
          : fail(
              Error(data.error || 'Try another format or smaller dimensions.'),
            )
      const buffer = new OffscreenCanvas(source.width, source.height)
      buffer.getContext('2d')!.drawImage(source, 0, 0)
      const src = buffer.transferToImageBitmap()
      source.width = 0
      worker.postMessage(
        { src, scene, edit: $state.snapshot(edit), type: mime, quality },
        [src],
      )
    })
  }
  function cancel() {
    stopWorker?.()
    job++
    busy = ''
  }
  function exportSheet() {
    width = size[0]
    file = undefined
    sheet = 'Export'
  }
  $effect(() => {
    const blob = file
    if (!blob) {
      preview = ''
      return
    }
    const url = URL.createObjectURL(blob)
    preview = url
    return () => URL.revokeObjectURL(url)
  })
  async function prepare() {
    if (!photo || !scene || invalid) return
    const id = ++job
    busy = 'Rendering…'
    try {
      await new Promise((r) => setTimeout(r, 60))
      if (id !== job) return
      const src = compose(photo, f, width, height)
      const blob = await processImage(src)
      if (id === job) file = blob
    } catch (e) {
      fail(e)
    } finally {
      if (id === job) {
        stopWorker?.()
        stopWorker = undefined
        invalidate()
        busy = ''
      }
    }
  }
  async function deliver(share: boolean) {
    if (!file) return
    const name = 'NOIR-' + Date.now() + '.' + type
    try {
      busy = 'Saving…'
      if (native) await save(file, name, share)
      else if (share)
        await navigator.share({
          files: [new File([file], name, { type: file.type })],
        })
      else download(file, name)
      if (!share) say(native ? 'Saved to gallery' : 'Download started')
    } catch (e) {
      fail(e)
    } finally {
      busy = ''
    }
  }
</script>

<svelte:window
  oninput={interact}
  onkeydown={(e) => {
    if (e.key === 'Escape') back()
    if (sheet || busy || e.target instanceof HTMLInputElement) return
    if (e.key === ' ' && !(e.target instanceof HTMLButtonElement)) {
      e.preventDefault()
      before = true
    }
    if ((e.ctrlKey || e.metaKey) && e.key === 'z')
      restore(cursor + (e.shiftKey ? 1 : -1))
  }}
  onkeyup={() => (before = false)}
  onblur={() => {
    before = false
    clearTimeout(hold)
  }}
/>
{#if !photo}
  <main class="home" inert={!!sheet || !!busy}>
    <header>
      <strong>NOIR</strong><button
        aria-label="Settings"
        onclick={() => (sheet = 'Settings')}
      >
        <Settings2 />
      </button>
    </header>
    <section class="welcome">
      <button class="sample" aria-label="Try sample" onclick={() => open()}>
        <img src={base + 'sample.jpg'} alt="A hiker at sunrise" /><span>
          Try sample <ArrowUpRight size={17} />
        </span>
      </button>
      <h1>Beautiful photographs.<br /><em>Effortlessly.</em></h1>
      <input
        hidden
        bind:this={picker}
        type="file"
        accept="image/*"
        onchange={(e) => {
          const file = e.currentTarget.files?.[0]
          if (file) open(file)
          e.currentTarget.value = ''
        }}
      />
      <button class="primary" onclick={selectPhoto}>
        <ImagePlus size={19} />Select Photo
      </button>
      <small><LockKeyhole size={13} /> Photos stay on this device</small>
    </section>
    {#if recent.length}<h3>Recent projects</h3>
      {#each recent as p}<div class="row">
          <button class="grow" onclick={() => open(p)}>
            <img class="mini" src={p.thumb} alt="" /><span>{p.name}</span>
          </button><button
            aria-label="Delete project"
            onclick={async () => {
              if (confirm('Delete this local project?'))
                try {
                  await delMany(['p:' + p.id, 'b:' + p.id])
                  refresh()
                } catch (e) {
                  fail(e)
                }
            }}
          >
            <Trash2 size={17} />
          </button>
        </div>{/each}
      <p>
        Browser storage can be cleared. Keep your originals and export finished
        photos.
      </p>{/if}
  </main>
{:else}
  <main inert={!!sheet || !!busy} class={['editor', { full }]}>
    <header>
      <button aria-label="Home" onclick={back}><ChevronLeft /></button>
      <strong>NOIR</strong>
      <div class="space"></div>
      <button
        aria-label="Undo"
        disabled={!cursor}
        onclick={() => restore(cursor - 1)}
      >
        <Undo2 />
      </button>
      <button
        aria-label="Redo"
        disabled={cursor === history.length - 1}
        onclick={() => restore(cursor + 1)}
      >
        <Redo2 />
      </button>
      <button aria-label="More" onclick={() => (sheet = 'Edit options')}>
        <Ellipsis />
      </button>
      <button class="white" onclick={exportSheet}>
        Export <ArrowUpRight size={16} />
      </button>
    </header>
    <div
      class="stage"
      role="application"
      aria-label="Photo preview"
      onpointerdown={down}
      onpointermove={move}
      onpointerup={up}
      onpointercancel={up}
      onwheel={(e) => {
        zoom = clamp(zoom - e.deltaY * 0.005, 1, 8)
        if (zoom === 1) resetView()
      }}
    >
      <div
        class="image"
        style:transform={'translate(' +
          x +
          'px,' +
          y +
          'px) scale(' +
          zoom +
          ')'}
        style:aspect-ratio={size.join('/')}
        style:width={'min(100cqw,' + (100 * size[0]) / size[1] + 'cqh)'}
      >
        <canvas bind:this={screen}></canvas>
        {#if framing && !full}<div
            class={['grid', { safe: profile }]}
          ></div>{/if}
        {#if split}<div class="line" style:left={divider + '%'}></div>{/if}
      </div>
      {#if before}<span class="badge">Original</span>{/if}
    </div>
    <div class="bar">
      <button
        class={{ active: split }}
        aria-label="Split comparison"
        onclick={() => {
          split = !split
          resetView()
        }}
      >
        <Columns2 size={18} />
      </button>
      {#if split}<input
          aria-label="Comparison"
          type="range"
          bind:value={divider}
        />
      {:else}<button
          aria-label="Original"
          onpointerdown={() => (before = true)}
          onpointerleave={() => (before = false)}
          onpointerup={() => (before = false)}
          onpointercancel={() => (before = false)}
        >
          <Eye size={19} />
        </button>
        <span>
          {before
            ? 'Original'
            : (look?.name ??
              (Object.keys(edit.values).length ? 'Custom' : 'Original'))}
        </span>
        {#if look}<button aria-label="Favorite" onclick={favorite}>
            <Heart
              size={18}
              fill={prefs.favorites.includes(edit.preset) ? 'white' : 'none'}
            />
          </button>{/if}
      {/if}
      <button
        aria-label="Fullscreen"
        onclick={() => {
          full = !full
          resetView()
        }}
      >
        {#if full}<Minimize size={18} />{:else}<Maximize size={18} />{/if}
      </button>
    </div>
    <section class="panel">
      {#if tool === 'Looks'}
        <div class="row">
          <button
            aria-label="Search"
            onclick={() => {
              search = !search
              query = ''
            }}
          >
            <Search size={16} />
          </button>
          {#if search}<input
              placeholder="Search looks"
              bind:value={query}
            />{:else}
            <div class="rail">
              {#each categories as c}<button
                  class={{ active: category === c }}
                  onclick={() => (category = c)}
                >
                  {c}
                </button>{/each}
            </div>{/if}
          <button aria-label="Save look" onclick={custom}>
            <Plus size={18} />
          </button>
        </div>
        <div class="rail looks">
          {#if category === 'Saved'}
            {#each prefs.custom as p}<button
                onclick={() => {
                  data.edit = $state.snapshot(p.edit)
                  commit()
                }}
              >
                {p.name}
              </button>{:else}<p>Tap + to save this look.</p>{/each}
          {:else}
            {#each filtered as p}
              <button
                class={['tile', { selected: edit.preset === p.i }]}
                onclick={() => apply(p.i)}
              >
                {#if thumbs[p.i]}<img src={thumbs[p.i]} alt="" />{:else}<i
                  ></i>{/if}{p.name}
              </button>
            {:else}<p>
                {category === 'Favorites'
                  ? 'Tap the heart on a look to keep it here.'
                  : 'No looks found'}
              </p>{/each}
          {/if}
        </div>
        {#if look}
          <div class="row">
            <Slider
              label="Intensity"
              value={edit.intensity}
              change={(v) => (edit.intensity = v)}
              {commit}
              reset={100}
            /><button
              aria-label="Look information"
              onclick={() => (sheet = 'Look details')}
            >
              <Info size={17} />
            </button>
          </div>
        {:else}<div class="hint">
            Choose a look · Hold photo to compare
          </div>{/if}
      {:else if tool === 'Adjust'}
        <div class="rail">
          <button onclick={applyAuto}>
            <WandSparkles size={16} />Auto
          </button>{#each groups as g}<button
              class={{ active: g === group }}
              onclick={() => (group = g)}
            >
              {g}
            </button>{/each}
        </div>
        {#key group}<div class="scroll">
            {#each controls.filter((c) => c.group === group) as c}
              <Slider
                {...c}
                value={+(edit.values[c.key] ?? 0).toFixed(2)}
                change={(v) => (edit.values[c.key] = v)}
                {commit}
              />
            {/each}
          </div>{/key}
      {:else}
        <div class="rail">
          {#each Object.entries(tool === 'Studio' ? formats : ratios) as [name, r]}
            <button
              class={{
                active: profile
                  ? data.profile === name
                  : f.free
                    ? name === 'Free'
                    : name !== 'Free' && f.ratio === r,
              }}
              onclick={() => {
                if (tool === 'Studio') chooseFormat(name)
                else {
                  f.free = name === 'Free'
                  f.ratio = f.free ? size[0] / size[1] : r
                  commit()
                }
              }}
            >
              {name}
            </button>
          {/each}
        </div>
        <div class="scroll">
          <div class="row even">
            {#if tool === 'Studio'}
              <button
                class={{ active: !f.fit }}
                onclick={() => {
                  f.fit = false
                  commit()
                }}
              >
                Fill
              </button><button
                class={{ active: f.fit }}
                onclick={() => {
                  f.fit = true
                  commit()
                }}
              >
                Fit
              </button><span>{size.join(' × ')}</span>
            {:else}
              <button
                aria-label="Rotate"
                onclick={() => {
                  f.turn = (f.turn + 1) % 4
                  commit()
                }}
              >
                <RotateCw />
              </button>
              <button
                aria-label="Flip horizontally"
                onclick={() => {
                  f.h = !f.h
                  commit()
                }}
              >
                <FlipHorizontal2 />
              </button>
              <button
                aria-label="Flip vertically"
                onclick={() => {
                  f.v = !f.v
                  commit()
                }}
              >
                <FlipVertical2 />
              </button>
            {/if}
            <button
              aria-label="Reset frame"
              onclick={() => {
                const { turn, angle, h, v } = data.frames['']
                data.frames[data.profile] = profile
                  ? { ...frame(), turn, angle, h, v }
                  : frame()
                commit()
              }}
            >
              <RotateCcw />
            </button>
          </div>
          <Slider
            label="Zoom"
            min={1}
            max={6}
            step={0.01}
            reset={1}
            value={+f.zoom.toFixed(2)}
            change={(v) => (f.zoom = v)}
            {commit}
          />
          {#if !profile}
            <Slider
              label="Straighten"
              min={-45}
              max={45}
              step={0.1}
              value={f.angle}
              change={(v) => (f.angle = v)}
              {commit}
            />
            <Slider
              label="Free ratio"
              min={0.2}
              max={4}
              step={0.01}
              reset={1}
              value={f.ratio || +(size[0] / size[1]).toFixed(2)}
              change={(v) => {
                f.free = true
                f.ratio = v
              }}
              {commit}
            />
          {:else}<div class="hint">
              Drag to position · Dashed area is safe
            </div>{/if}
        </div>
      {/if}
    </section>
    <nav>
      {#each tabs as [title, Icon]}<button
          class={{ active: tool === title }}
          onclick={() => changeTool(title)}
        >
          <Icon size={21} />{title}
        </button>{/each}
    </nav>
  </main>
{/if}
{#if sheet}
  <div class="shade">
    <div
      class="sheet"
      tabindex="-1"
      {@attach focusSheet}
      role="dialog"
      aria-label={sheet}
      aria-modal="true"
    >
      <header>
        <h3>{sheet}</h3>
        <button aria-label="Close" onclick={() => (sheet = '')}><X /></button>
      </header>
      {#if sheet === 'Settings'}
        {#if !native}<h4>Install NOIR</h4>
          <p>
            On iPhone, open in Safari and choose Share → Add to Home Screen. In
            Chrome, open the menu and choose Install app or Add to Home screen.
            Let the first visit finish loading before going offline.
          </p>{/if}
        <label>
          <input
            type="checkbox"
            bind:checked={prefs.fa}
            onchange={() => queueMicrotask(prefsSave)}
          /> Persian look guides · فارسی
        </label>
        <p>
          Photos and edits are stored locally. Clearing storage removes projects
          and saved looks.
        </p>
        <button
          onclick={async () => {
            if (confirm('Delete all projects, saved looks and preferences?'))
              try {
                await clear()
                location.reload()
              } catch (e) {
                fail(e)
              }
          }}
        >
          Clear all local data
        </button>
      {:else if sheet === 'Look details' && look}
        <h3>{look.name}</h3>
        <p>{look.description} · {look.scenes}</p>
        {#if prefs.fa}<p lang="fa" dir="rtl">{look.fa}</p>{/if}
        <label>
          <input
            type="checkbox"
            checked={edit.adaptive}
            onchange={() => {
              edit.adaptive = !edit.adaptive
              commit()
            }}
          /> Adaptive look
        </label>
        <p>
          Scene estimate · {scene?.tag}. Adapts the look to local color, noise
          and brightness.
        </p>
        {#if scene && edit.adaptive}
          {#each controls.filter((c) => Math.abs(fixed[c.key] - adjusted[c.key]) > 0.005) as c}
            <div class="row">
              {c.label}<span class="space"></span>{+fixed[c.key].toFixed(2)} → {+adjusted[
                c.key
              ].toFixed(2)}
            </div>
          {/each}
        {/if}
      {:else if sheet === 'Edit options'}
        <button
          onclick={() => {
            data = initial()
            commit()
            sheet = ''
            changeTool('Looks')
          }}
        >
          <RotateCcw />Reset edits
        </button>
        <button
          onclick={() => {
            prefs.copy = $state.snapshot(edit)
            prefsSave()
            sheet = ''
            say('Adjustments copied')
          }}
        >
          Copy adjustments
        </button>
        <button
          disabled={!prefs.copy}
          onclick={() => {
            data.edit = $state.snapshot(prefs.copy!)
            commit()
            sheet = ''
          }}
        >
          Paste adjustments
        </button>
        <button onclick={custom}>Save custom look</button>
        <button
          onclick={() =>
            presetFile(
              new Blob(
                [
                  JSON.stringify({
                    version: 1,
                    id: 'mobile-look',
                    name: 'Mobile look',
                    category: 'Custom',
                    description: 'NOIR Mobile',
                    scenes: '',
                    adaptive_limit: 0,
                    intensity: 100,
                    settings: resolve(edit, scene!),
                  }),
                ],
                { type: 'application/json' },
              ),
              'noir.json',
            )}
        >
          Export preset JSON
        </button>
        <label>
          Import preset JSON<input
            hidden
            type="file"
            accept=".json"
            onchange={async (e) => {
              const file = e.currentTarget.files?.[0]
              if (file && file.size < 100000) loadRecipe(await file.text())
              else say('Choose a small JSON preset')
            }}
          />
        </label>
        <p>
          {saved ? 'Saved locally' : 'Unsaved'} · {photo?.width} × {photo?.height}
        </p>
      {:else if sheet === 'Export'}
        {#if file}
          <img class="proof" src={preview} alt="Encoded preview" />
          <p>
            {width} × {height} · {type.toUpperCase()} · {(
              file.size / 1e6
            ).toFixed(2)} MB
          </p>
          <button class="primary" onclick={() => deliver(false)}>
            <Download />{native ? 'Save to gallery' : 'Download'}
          </button>
          {#if native || navigator.canShare?.( { files: [new File( [file], 'photo.' + type, { type: file.type } )] } )}<button
              onclick={() => deliver(true)}
            >
              <Share2 /> Share
            </button>{/if}
          <button onclick={() => (file = undefined)}>Change settings</button>
        {:else}
          <div class="rail">
            {#each ['jpeg', 'png', 'webp'] as t}<button
                class={{ active: type === t }}
                onclick={() => (type = t)}
              >
                {t.toUpperCase()}
              </button>{/each}
          </div>
          {#if type !== 'png'}<Slider
              label="Quality"
              min={1}
              value={prefs.quality}
              change={(v) => (prefs.quality = v)}
              commit={prefsSave}
              reset={95}
            />{/if}
          <label>
            Width <input type="number" bind:value={width} /> × {height} px
          </label>
          <button onclick={() => (width = size[0])}>
            {data.profile || 'Full size'} · {size.join(' × ')}
          </button>
          {#if invalid}<p>Use up to 16 MP and 4096 px per side.</p>
            <button
              onclick={() =>
                (width = Math.max(
                  1,
                  Math.floor(2048 * Math.min(1, size[0] / size[1])),
                ))}
            >
              Use 2048 px long edge
            </button>{/if}
          <p>sRGB · Metadata removed · Original unchanged</p>
          <button class="primary" disabled={invalid} onclick={prepare}>
            Prepare export
          </button>
        {/if}
      {/if}
    </div>
  </div>
{/if}
{#if busy}<div class="shade loading" role="status">
    {busy}{#if busy === 'Rendering…'}<button onclick={cancel}>
        Cancel
      </button>{/if}
  </div>{/if}
{#if notice}<div class="toast" role="alert">{notice}</div>{/if}
