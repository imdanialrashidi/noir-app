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
  function clear() {
    change(reset)
    commit()
  }
</script>

<div class="slider">
  <button title="Reset" onclick={clear}>{label}</button><input
    aria-label={label}
    type="range"
    {min}
    {max}
    {step}
    {value}
    oninput={(e) => change(e.currentTarget.valueAsNumber)}
    onchange={commit}
    onpointerup={() => {
      if (Date.now() - last < 280) clear()
      last = Date.now()
    }}
    style:--pos={((value - min) * 100) / (max - min) + '%'}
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
