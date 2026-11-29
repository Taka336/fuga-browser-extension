const FEED_URL = 'https://kanshi.page/works-feed.json'
const OFFLINE_FEED_URL = './offline-works.json'
const LAST_WORK_KEY = 'fuga-last-work-id'
const portraitMedia = window.matchMedia(
  '(max-width: 1200px) and (max-aspect-ratio: 3/4)',
)

const elements = {
  artwork: document.querySelector('#artwork'),
  title: document.querySelector('#work-title'),
  author: document.querySelector('#work-author'),
  poemView: document.querySelector('.poem-view'),
  poem: document.querySelector('#poem'),
  workLink: document.querySelector('#work-link'),
}

let currentWork

function chooseWork(works, excludedId) {
  const candidates = works.length > 1
    ? works.filter((work) => work.id !== excludedId)
    : works
  return candidates[Math.floor(Math.random() * candidates.length)]
}

function renderTitle(work) {
  const characters = Array.from(work.title)
  const breakAt = Number.isInteger(work.titleBreakAt)
    && work.titleBreakAt > 0
    && work.titleBreakAt < characters.length
    ? work.titleBreakAt
    : 0

  if (!breakAt) {
    elements.title.textContent = work.title
    return
  }

  const lineBreak = document.createElement('br')
  elements.title.replaceChildren(
    document.createTextNode(characters.slice(0, breakAt).join('')),
    lineBreak,
    document.createTextNode(characters.slice(breakAt).join('')),
  )
}

function renderWork(work) {
  currentWork = work
  renderTitle(work)
  elements.author.textContent = work.author

  const isBalancedLayout = [6, 8, 10].includes(work.lines.length)
  const linesPerRow = isBalancedLayout ? work.lines.length / 2 : 10
  const groups = work.lines.length > 10 || isBalancedLayout
    ? Array.from({ length: Math.ceil(work.lines.length / linesPerRow) }, (_, index) => (
        work.lines.slice(index * linesPerRow, (index + 1) * linesPerRow)
      ))
    : [work.lines]
  const breakBefore = isBalancedLayout
    ? [Math.ceil(work.lines.length / 2) + 1]
    : work.lines.length > 10
      ? [5, 9, 13, 17]
      : []

  elements.poem.classList.toggle('is-multirow', groups.length > 1)
  elements.poemView.classList.toggle('is-balanced-layout', isBalancedLayout)
  elements.poem.replaceChildren(...groups.flatMap((group, groupIndex) => {
    const lines = group.map((line, lineIndex) => {
      const absoluteIndex = groupIndex * linesPerRow + lineIndex + 1
      const paragraph = document.createElement('p')
      paragraph.className = `poem-line${breakBefore.includes(absoluteIndex) ? ' is-group-break' : ''}`
      paragraph.textContent = line
      return paragraph
    })

    if (groups.length === 1) return lines
    const row = document.createElement('div')
    row.className = 'poem-row'
    row.append(...lines)
    return [row]
  }))

  updateArtwork()
  elements.artwork.alt = work.imageAlt
  elements.workLink.href = `https://kanshi.page/works/${encodeURIComponent(work.id)}`
  elements.workLink.hidden = false
  document.title = `${work.title} — 漢詩のひととき`
}

function updateArtwork() {
  if (!currentWork) return
  const image = portraitMedia.matches
    ? currentWork.portraitImage ?? currentWork.image
    : currentWork.image
  if (elements.artwork.getAttribute('src') !== image) {
    elements.artwork.src = image
  }
}

function validateWorksFeed(feed) {
  if (feed?.version !== 1 || !Array.isArray(feed.works) || feed.works.length === 0) {
    throw new Error('作品一覧の形式が正しくありません')
  }

  const works = feed.works.filter((work) => (
    typeof work?.id === 'string'
    && typeof work?.title === 'string'
    && typeof work?.author === 'string'
    && typeof work?.image === 'string'
    && (
      work.portraitImage === undefined
      || (typeof work.portraitImage === 'string' && work.portraitImage.length > 0)
    )
    && typeof work?.imageAlt === 'string'
    && Array.isArray(work?.lines)
    && work.lines.length > 0
    && work.lines.length <= 10
    && work.lines.every((line) => typeof line === 'string')
  ))
  if (works.length === 0) throw new Error('表示できる作品がありません')
  return works
}

async function fetchWorks(url, options) {
  const response = await fetch(url, options)
  if (!response.ok) throw new Error(`作品一覧の取得に失敗しました (${response.status})`)
  return validateWorksFeed(await response.json())
}

async function loadWorks() {
  let works = []

  if (navigator.onLine) {
    try {
      works = await fetchWorks(FEED_URL, {
        cache: 'no-store',
        signal: AbortSignal.timeout(2500),
      })
    } catch (error) {
      console.info('オンライン作品フィードを利用できないため、同梱作品を表示します', error)
    }
  }

  if (works.length === 0) {
    try {
      works = await fetchWorks(OFFLINE_FEED_URL, { cache: 'force-cache' })
    } catch (error) {
      console.error('オフライン作品を読み込めませんでした', error)
      return
    }
  }

  const work = chooseWork(works, localStorage.getItem(LAST_WORK_KEY))
  renderWork(work)
  localStorage.setItem(LAST_WORK_KEY, work.id)
}

portraitMedia.addEventListener('change', updateArtwork)

loadWorks()
