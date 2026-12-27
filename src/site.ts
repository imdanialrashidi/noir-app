import {
  createIcons,
  Download,
  ArrowUpRight,
  LockKeyhole,
  ChevronsLeftRight,
  Layers,
  ArrowLeft,
  ArrowRight,
  SlidersHorizontal,
  Crop,
  X,
} from 'lucide'
createIcons({
  icons: {
    Download,
    ArrowUpRight,
    LockKeyhole,
    ChevronsLeftRight,
    Layers,
    ArrowLeft,
    ArrowRight,
    SlidersHorizontal,
    Crop,
    X,
  },
  nameAttr: 'data-icon',
})
const input = document.querySelector('input')!
input.oninput = () =>
  document.documentElement.style.setProperty('--split', input.value + '%')
document.querySelector<HTMLButtonElement>('#install')!.onclick = () =>
  document.querySelector('dialog')!.showModal()
const looks = [
  ['signature', 'NOIR Signature'],
  ['golden', 'Golden Hour'],
  ['mono', 'Editorial Black & White'],
]
let current = 0
document.querySelectorAll<HTMLButtonElement>('.pager button').forEach(
  (btn, i) =>
    (btn.onclick = () => {
      current = (current + (i ? 1 : 2)) % 3
      const [file, name] = looks[current]
      const photo = document.querySelector<HTMLImageElement>('#after')!
      photo.src = import.meta.env.BASE_URL + 'gallery/' + file + '.jpg'
      photo.alt = name + ' edit'
      document.querySelector('output')!.value = name
    }),
)
const link = document.querySelector<HTMLAnchorElement>('#apk')!
if (import.meta.env.VITE_SIGNED_APK) {
  link.hidden = false
  link.href = import.meta.env.VITE_SIGNED_APK
}
