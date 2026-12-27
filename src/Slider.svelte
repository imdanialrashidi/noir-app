<script lang="ts">
  let {
    label,
    min = 0,
    max = 100,
    step = 1,
    value,
    change,
    commit,
    reset = 0,
  }: {
    label: string
    min?: number
    max?: number
    step?: number
    value: number
    change: (v: number) => void
    commit: () => void
    reset?: number
  } = $props()
  let last = 0
  let startX = 0
  let neutral = $derived(Math.max(min, 0))
  let progress = $derived(((value - min) * 100) / (max - min))
  let origin = $derived(((neutral - min) * 100) / (max - min))
  function clear() {
    change(reset)
    commit()
  }
</script>

<div class={['slider', { offset: min < 0, modified: value !== reset }]}>
  <button title="Reset" onclick={clear}>{label}</button><input
    aria-label={label}
    type="range"
    {min}
    {max}
    {step}
    {value}
    oninput={(e) => change(e.currentTarget.valueAsNumber)}
    onchange={commit}
    onpointerdown={(e) => (startX = e.clientX)}
    onpointerup={(e) => {
      if (Math.abs(e.clientX - startX) > 5) {
        last = 0
        return
      }
      if (Date.now() - last < 280) clear()
      last = Date.now()
    }}
    style:--from={Math.min(progress, origin) + '%'}
    style:--to={Math.max(progress, origin) + '%'}
  /><input
    aria-label={label + ' value'}
    type="number"
    {min}
    {max}
    {step}
    {value}
    onchange={(e) => {
      change(Math.max(min, Math.min(max, Number(e.currentTarget.value))))
      commit()
    }}
  />
</div>
